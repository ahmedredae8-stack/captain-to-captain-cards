-- 0011_identity_admins_tier11.sql
-- 1) سفن المستوى 11 «أساطير البحار» في سوق السفن + مسار الترقية من المستوى 10.
-- 2) معرّف قبطان فريد داخل اللعبة (رقم يبدأ من 100001) لكل الحسابات القديمة والجديدة.
-- 3) تغيير اسم القبطان بأمان (فريد + مرة كل 24 ساعة) بدون ما يضيع دخول الحسابات القديمة.
-- 4) دخول جوجل والبريد: معلومات الحساب (البريد وطريقة الدخول) للقبطان نفسه فقط.
-- 5) تعيين/إزالة أدمن آخر من داخل استوديو الإدارة.
-- الحسابات الموجودة لا تتغير. آمن للتشغيل أكثر من مرة.

-- ---------- 1) المستوى 11 ----------
INSERT INTO public.ship_catalog (id, code, tier, price, upgrade_gems, trip_minutes, max_hp) VALUES
(77,'T11_01',11,300000,0,82,800),
(78,'T11_02',11,315000,0,84,800),
(79,'T11_03',11,330000,0,86,800),
(80,'T11_04',11,345000,0,88,800),
(81,'T11_05',11,360000,0,90,800),
(82,'T11_06',11,375000,0,92,800),
(83,'T11_07',11,390000,0,94,800),
(84,'T11_08',11,405000,0,96,800),
(85,'T11_09',11,420000,0,98,850),
(86,'T11_10',11,450000,0,130,1700)
ON CONFLICT (id) DO UPDATE SET code = EXCLUDED.code, tier = EXCLUDED.tier, price = EXCLUDED.price,
  upgrade_gems = EXCLUDED.upgrade_gems, trip_minutes = EXCLUDED.trip_minutes, max_hp = EXCLUDED.max_hp;

UPDATE public.ship_catalog SET sort_order = 76 + (id - 76), next_id = NULL WHERE id BETWEEN 77 AND 86;
-- سفن المستوى 10 تترقى بالجواهر إلى نظيرتها في المستوى 11
UPDATE public.ship_catalog c SET next_id = v.nxt, upgrade_gems = GREATEST(c.upgrade_gems, 120)
  FROM (VALUES (68,77),(69,78),(70,79),(71,80),(72,81),(73,82),(74,83),(75,84),(76,85)) AS v(id, nxt)
 WHERE c.id = v.id;

-- ---------- 2) معرّف القبطان الفريد ----------
CREATE SEQUENCE IF NOT EXISTS public.captain_code_seq START 100001;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS captain_code BIGINT;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS name_changed_at TIMESTAMPTZ;

WITH base AS (SELECT COALESCE(MAX(captain_code), 100000) AS m FROM public.players),
     o AS (SELECT id, row_number() OVER (ORDER BY created_at, id) AS rn FROM public.players WHERE captain_code IS NULL)
UPDATE public.players p SET captain_code = base.m + o.rn FROM o, base WHERE p.id = o.id;

SELECT setval('public.captain_code_seq', GREATEST(100001, COALESCE((SELECT MAX(captain_code) FROM public.players), 100000) + 1), false);
ALTER TABLE public.players ALTER COLUMN captain_code SET DEFAULT nextval('public.captain_code_seq');
ALTER TABLE public.players ALTER COLUMN captain_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS players_captain_code_key ON public.players (captain_code);

-- ---------- 3) تغيير الاسم ----------
-- الاسم لا يتغير إلا من خلال الدالة (حتى يبقى فريدًا ومتوافقًا مع username_norm)
REVOKE UPDATE (name) ON public.players FROM authenticated;

CREATE OR REPLACE FUNCTION public.rename_captain(_name TEXT) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me UUID := public._my_player();
  clean TEXT := btrim(regexp_replace(COALESCE(_name, ''), '\s+', ' ', 'g'));
  norm TEXT;
  last TIMESTAMPTZ;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF char_length(clean) < 3 OR char_length(clean) > 16 OR clean ~ '[<>"''`;\\/@#%&*(){}=+|^$~!?,.:\[\]-]' THEN
    RAISE EXCEPTION 'bad_name';
  END IF;
  norm := lower(clean);
  SELECT name_changed_at INTO last FROM public.players WHERE id = me FOR UPDATE;
  IF last IS NOT NULL AND last > now() - interval '24 hours' THEN RAISE EXCEPTION 'name_cooldown'; END IF;
  IF EXISTS (SELECT 1 FROM public.players WHERE username_norm = norm AND id <> me) THEN RAISE EXCEPTION 'name_taken'; END IF;
  UPDATE public.players SET name = clean, username_norm = norm, name_changed_at = now() WHERE id = me;
  RETURN clean;
END $$;
REVOKE ALL ON FUNCTION public.rename_captain(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rename_captain(TEXT) TO authenticated;

-- الدخول بالاسم بعد تغييره: يرجع عنوان الدخول الداخلي (captain-…@islandbay.local) فقط — لا يكشف أي بريد حقيقي أبدًا
CREATE OR REPLACE FUNCTION public.captain_login_key(_name TEXT) RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
  SELECT u.email::text
    FROM public.players p JOIN auth.users u ON u.id = p.user_id
   WHERE p.username_norm = lower(btrim(regexp_replace(COALESCE(_name, ''), '\s+', ' ', 'g')))
     AND u.email LIKE 'captain-%@islandbay.local'
   LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.captain_login_key(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.captain_login_key(TEXT) TO anon, authenticated;


-- هل الاسم متاح؟ (لنافذة إنشاء الحساب قبل إنشاء حساب الدخول)
CREATE OR REPLACE FUNCTION public.captain_name_free(_name TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.players WHERE username_norm = lower(btrim(regexp_replace(COALESCE(_name, ''), '\s+', ' ', 'g'))))
$$;
REVOKE ALL ON FUNCTION public.captain_name_free(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.captain_name_free(TEXT) TO anon, authenticated;

-- ---------- 4) هوية القبطان (له وحده) ----------
DROP FUNCTION IF EXISTS public.my_identity();
CREATE OR REPLACE FUNCTION public.my_identity()
RETURNS TABLE (captain_code BIGINT, email TEXT, providers TEXT[], name_changed_at TIMESTAMPTZ, is_admin BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
  SELECT p.captain_code,
         CASE WHEN u.email LIKE '%@islandbay.local' THEN NULL ELSE u.email::text END,
         COALESCE(ARRAY(SELECT jsonb_array_elements_text(u.raw_app_meta_data -> 'providers')), ARRAY['email']),
         p.name_changed_at,
         EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id AND r.role = 'admin')
    FROM public.players p JOIN auth.users u ON u.id = p.user_id
   WHERE p.user_id = auth.uid()
   LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.my_identity() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_identity() TO authenticated;

-- ---------- 5) إدارة الأدمن ----------
DROP FUNCTION IF EXISTS public.admin_list_admins();
CREATE OR REPLACE FUNCTION public.admin_list_admins()
RETURNS TABLE (user_id UUID, name TEXT, captain_code BIGINT, is_me BOOLEAN)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_roles.user_id = auth.uid() AND role = 'admin') THEN RAISE EXCEPTION 'not_admin'; END IF;
  RETURN QUERY
    SELECT r.user_id, COALESCE(p.name, 'حساب بلا قبطان'), p.captain_code, r.user_id = auth.uid()
      FROM public.user_roles r LEFT JOIN public.players p ON p.user_id = r.user_id
     WHERE r.role = 'admin'
     ORDER BY p.captain_code NULLS LAST;
END $$;
REVOKE ALL ON FUNCTION public.admin_list_admins() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_admins() TO authenticated;

-- _who: معرّف القبطان (رقم) أو اسمه بالضبط
CREATE OR REPLACE FUNCTION public.admin_set_admin(_who TEXT, _make BOOLEAN) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target RECORD; who TEXT := btrim(COALESCE(_who, ''));
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin') THEN RAISE EXCEPTION 'not_admin'; END IF;
  IF who ~ '^[0-9]{4,12}$' THEN
    SELECT user_id, name INTO target FROM public.players WHERE captain_code = who::bigint;
  ELSE
    SELECT user_id, name INTO target FROM public.players WHERE username_norm = lower(regexp_replace(who, '\s+', ' ', 'g'));
  END IF;
  IF target.user_id IS NULL THEN RAISE EXCEPTION 'captain_not_found'; END IF;
  IF _make THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (target.user_id, 'admin') ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    IF target.user_id = auth.uid() THEN RAISE EXCEPTION 'cannot_remove_self'; END IF;
    DELETE FROM public.user_roles WHERE user_id = target.user_id AND role = 'admin';
  END IF;
  RETURN target.name;
END $$;
REVOKE ALL ON FUNCTION public.admin_set_admin(TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_admin(TEXT, BOOLEAN) TO authenticated;

-- تحقق سريع
SELECT (SELECT count(*) FROM public.ship_catalog WHERE tier = 11) AS tier11_ships,
       (SELECT count(*) FROM public.players WHERE captain_code IS NULL) AS players_without_code,
       (SELECT min(captain_code) FROM public.players) AS first_code;
