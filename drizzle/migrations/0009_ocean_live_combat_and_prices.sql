-- ═══════════════════════════════════════════════════════════════════
-- 0009_ocean_live_combat_and_prices.sql
-- شغّله مرة واحدة في Supabase → SQL Editor (بعد 0005 حتى 0008).
-- 1) جدول ocean_fx: كل ضربة وغارة تُبث لحظياً لصاحب المحيط ولكل زائر.
-- 2) ocean_strike: هجوم بسلاح تملكه (أو المدفع الأساسي) — الضرر يُحسب في الخادم.
-- 3) ocean_raid: إرسال سفينة راسية من أسطولك لسرقة سفينة غارقة أو في رحلة صيد.
-- 4) دوال الأدمن لتعديل أسعار المنتجات والإطارات + أسعار متوازنة.
-- الملف آمن للتكرار (Idempotent).
-- ═══════════════════════════════════════════════════════════════════

-- ---------- 1) البث المرئي للضربات والغارات ----------
CREATE TABLE IF NOT EXISTS public.ocean_fx (
  id BIGSERIAL PRIMARY KEY,
  target_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('strike','raid','raid_blocked')),
  berth INTEGER NOT NULL,
  weapon TEXT,
  amount INTEGER NOT NULL DEFAULT 0,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ocean_fx_target_idx ON public.ocean_fx (target_id, created_at DESC);
ALTER TABLE public.ocean_fx ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ocean_fx_read ON public.ocean_fx;
CREATE POLICY ocean_fx_read ON public.ocean_fx FOR SELECT TO authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.ocean_fx FROM anon, authenticated;
GRANT SELECT ON public.ocean_fx TO authenticated;

-- أنواع تنبيهات جديدة للغارات
ALTER TABLE public.ocean_events DROP CONSTRAINT IF EXISTS ocean_events_kind_check;
ALTER TABLE public.ocean_events ADD CONSTRAINT ocean_events_kind_check
  CHECK (kind IN ('attack','sunk','plunder','support','duel_win','duel_loss','gift','guard_block','crew_sent','crew_repair','raid'));

-- ---------- 2) الهجوم بسلاح ----------
DROP FUNCTION IF EXISTS public.ocean_strike(uuid, uuid, integer, text);
CREATE OR REPLACE FUNCTION public.ocean_strike(_attacker UUID, _target UUID, _berth INTEGER, _item TEXT DEFAULT 'basic')
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE st RECORD; s JSONB; nowms BIGINT := public._now_ms(); hp INTEGER; dmg INTEGER; newhp INTEGER;
        armor INTEGER; shine INTEGER; wpower INTEGER := 0; wname TEXT := 'cannon'; have INTEGER;
BEGIN
  PERFORM public._require_owner(_attacker);
  IF _attacker = _target THEN RAISE EXCEPTION 'cannot_attack_self'; END IF;
  IF _berth NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'bad_berth'; END IF;
  IF COALESCE(_item, 'basic') <> 'basic' THEN
    SELECT s2.power INTO wpower FROM public.store_items s2 WHERE s2.id = _item AND s2.category = 'weapon';
    IF wpower IS NULL THEN RAISE EXCEPTION 'unknown_item'; END IF;
    SELECT qty INTO have FROM public.player_items WHERE player_id = _attacker AND item_id = _item;
    IF COALESCE(have, 0) < 1 THEN RAISE EXCEPTION 'weapon_not_owned'; END IF;
    wname := replace(_item, 'weapon-', '');
  END IF;
  IF NOT public._cooldown_ok(_attacker, _target, 'attack', interval '2 seconds') THEN RAISE EXCEPTION 'cooldown'; END IF;
  SELECT * INTO st FROM public.player_ocean_state WHERE player_id = _target FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'target_ocean_not_ready'; END IF;
  s := st.ships->_berth;
  IF s IS NULL THEN RAISE EXCEPTION 'target_ocean_not_ready'; END IF;
  hp := public._eff_hp(s, nowms);
  IF hp <= 0 THEN RAISE EXCEPTION 'target_sunk'; END IF;
  armor := LEAST(70, public._gear_power(_target, 'armor'));
  shine := LEAST(30, GREATEST(0, public._gear_power(_target, 'shine')));
  dmg := GREATEST(1, round((120 + LEAST(300, wpower)) * (1 - armor / 100.0) * 100.0 / (100 + shine))::int);
  newhp := GREATEST(0, hp - dmg);
  UPDATE public.player_ocean_state
     SET ships = jsonb_set(ships, ARRAY[_berth::text], s || jsonb_build_object('hp', newhp, 'hpAt', nowms, 'hitAt', nowms)), updated_at = now()
   WHERE player_id = _target;
  UPDATE public.players SET damage_dealt = damage_dealt + (hp - newhp), xp = xp + 5,
         score = score + CASE WHEN newhp = 0 THEN 25 ELSE 2 END WHERE id = _attacker;
  INSERT INTO public.ocean_events (target_id, actor_id, kind, berth, amount)
  VALUES (_target, _attacker, CASE WHEN newhp = 0 THEN 'sunk' ELSE 'attack' END, _berth, hp - newhp);
  INSERT INTO public.ocean_fx (target_id, actor_id, kind, berth, weapon, amount, meta)
  VALUES (_target, _attacker, 'strike', _berth, wname, hp - newhp, jsonb_build_object('hp', newhp));
  DELETE FROM public.ocean_fx WHERE target_id = _target AND created_at < now() - interval '10 minutes';
  PERFORM public._bump_quest(_attacker, 'attack', 1);
  RETURN jsonb_build_object('dmg', hp - newhp, 'hp', newhp, 'sunk', newhp = 0, 'weapon', wname);
END $$;

-- ---------- 3) السرقة بسفينة من أسطولك ----------
DROP FUNCTION IF EXISTS public.ocean_raid(uuid, uuid, integer, integer);
CREATE OR REPLACE FUNCTION public.ocean_raid(_attacker UUID, _target UUID, _berth INTEGER, _raider_berth INTEGER)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE ts JSONB; ms RECORD; rs JSONB; nowms BIGINT := public._now_ms(); sunk BOOLEAN; tstate TEXT; rstate TEXT;
        thief INTEGER; loot BIGINT; pct NUMERIC; cap BIGINT;
BEGIN
  PERFORM public._require_owner(_attacker);
  IF _attacker = _target THEN RAISE EXCEPTION 'cannot_plunder_self'; END IF;
  IF _berth NOT BETWEEN 0 AND 2 OR _raider_berth NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'bad_berth'; END IF;

  SELECT ships->_berth INTO ts FROM public.player_ocean_state WHERE player_id = _target;
  IF ts IS NULL THEN RAISE EXCEPTION 'target_ocean_not_ready'; END IF;
  sunk := public._eff_hp(ts, nowms) <= 0;
  tstate := COALESCE(ts->>'state', 'docked');
  IF NOT sunk AND tstate NOT IN ('sailingOut','turning','casting','fishing','hauling') AND (ts->>'tripEndsAt') IS NULL THEN
    RAISE EXCEPTION 'raid_not_allowed';
  END IF;

  SELECT * INTO ms FROM public.player_ocean_state WHERE player_id = _attacker;
  IF NOT FOUND THEN RAISE EXCEPTION 'ocean_not_ready'; END IF;
  rs := ms.ships->_raider_berth;
  rstate := COALESCE(rs->>'state', 'docked');
  IF rs IS NULL OR rstate <> 'docked' OR (rs->>'tripEndsAt') IS NOT NULL OR public._eff_hp(rs, nowms) <= 0 THEN
    RAISE EXCEPTION 'raider_not_ready';
  END IF;

  -- الحارس يصد الغارة (وتظهر الغارة المصدودة للجميع)
  IF public._crew_power(_target, _berth, 'guard') > 0 THEN
    IF NOT public._cooldown_ok(_attacker, _target, 'raid_try', interval '20 seconds') THEN RAISE EXCEPTION 'cooldown'; END IF;
    INSERT INTO public.ocean_events (target_id, actor_id, kind, berth, amount) VALUES (_target, _attacker, 'guard_block', _berth, 0);
    INSERT INTO public.ocean_fx (target_id, actor_id, kind, berth, amount, meta)
    VALUES (_target, _attacker, 'raid_blocked', _berth, 0, jsonb_build_object('raider_ship', ms.ship_id));
    RETURN jsonb_build_object('raider_ship', ms.ship_id, 'loot', 0, 'blocked', true);
  END IF;

  IF NOT public._cooldown_ok(_attacker, _target, 'raid', interval '10 minutes') THEN RAISE EXCEPTION 'cooldown'; END IF;
  thief := LEAST(100, public._crew_power(_attacker, NULL, 'thief'));
  -- الغارقة: 3% حتى 5000 · في رحلة صيد: 1.5% حتى 2500 (اللص يزيد حتى الضعف)
  pct := CASE WHEN sunk THEN 0.03 ELSE 0.015 END;
  cap := CASE WHEN sunk THEN 5000 ELSE 2500 END;
  SELECT LEAST(cap * (1 + thief / 100.0), floor(coins * pct * (1 + thief / 100.0)))::bigint INTO loot
    FROM public.players WHERE id = _target FOR UPDATE;
  loot := GREATEST(0, COALESCE(loot, 0));
  IF loot > 0 THEN
    UPDATE public.players SET coins = coins - loot WHERE id = _target;
    UPDATE public.players SET coins = coins + loot, xp = xp + 15 WHERE id = _attacker;
  END IF;
  INSERT INTO public.ocean_events (target_id, actor_id, kind, berth, amount) VALUES (_target, _attacker, 'raid', _berth, loot);
  INSERT INTO public.ocean_fx (target_id, actor_id, kind, berth, amount, meta)
  VALUES (_target, _attacker, 'raid', _berth, loot, jsonb_build_object('raider_ship', ms.ship_id));
  DELETE FROM public.ocean_fx WHERE target_id = _target AND created_at < now() - interval '10 minutes';
  RETURN jsonb_build_object('raider_ship', ms.ship_id, 'loot', loot, 'blocked', false);
END $$;

-- ---------- 4) الأدمن: تعديل الأسعار ----------
CREATE OR REPLACE FUNCTION public._require_admin() RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin') THEN
    RAISE EXCEPTION 'not_admin';
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.admin_set_store_item(text, integer, text, boolean);
CREATE OR REPLACE FUNCTION public.admin_set_store_item(_id TEXT, _price INTEGER, _currency TEXT, _hidden BOOLEAN)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  PERFORM public._require_admin();
  IF _price IS NULL OR _price < 0 OR _price > 100000000 THEN RAISE EXCEPTION 'bad_price'; END IF;
  IF _currency NOT IN ('coin','gem') THEN RAISE EXCEPTION 'bad_currency'; END IF;
  UPDATE public.store_items SET price = _price, currency = _currency, hidden = COALESCE(_hidden, false) WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown_item'; END IF;
  RETURN _id;
END $$;

DROP FUNCTION IF EXISTS public.admin_set_frame_price(integer, text, integer);
CREATE OR REPLACE FUNCTION public.admin_set_frame_price(_frame INTEGER, _currency TEXT, _price INTEGER)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  PERFORM public._require_admin();
  IF _frame NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'unknown_frame'; END IF;
  IF _currency NOT IN ('gold','gems') THEN RAISE EXCEPTION 'bad_currency'; END IF;
  IF _price IS NULL OR _price < 0 OR _price > 100000000 THEN RAISE EXCEPTION 'bad_price'; END IF;
  INSERT INTO public.frame_catalog (id, currency, price) VALUES (_frame, _currency, _price)
  ON CONFLICT (id) DO UPDATE SET currency = EXCLUDED.currency, price = EXCLUDED.price;
  RETURN _frame;
END $$;

-- ---------- 5) أسعار متوازنة (تطابق src/data/store.json) ----------
UPDATE public.store_items s SET price = v.price, currency = v.currency
FROM (VALUES
('weapon-harpoon',1500,'coin'),
('weapon-cannon',5000,'coin'),
('weapon-mortar',12000,'coin'),
('weapon-missile',22000,'coin'),
('weapon-fire_barrel',35000,'coin'),
('weapon-frost_shell',50000,'coin'),
('weapon-torpedo',60,'gem'),
('armor-wood',2500,'coin'),
('armor-leather',6000,'coin'),
('armor-iron',12000,'coin'),
('armor-bronze',22000,'coin'),
('armor-steel',40000,'coin'),
('armor-gold',75000,'coin'),
('armor-ice',50,'gem'),
('armor-flame',90,'gem'),
('armor-storm',140,'gem'),
('armor-royal',250,'gem'),
('crew-sailor',1200,'coin'),
('crew-navigator',4500,'coin'),
('crew-luck',3000,'coin'),
('crew-guide',7000,'coin'),
('crew-fisher-master',30,'gem'),
('crew-thief',12000,'coin'),
('crew-guard',15000,'coin'),
('crew-guard-elite',60,'gem'),
('crew-fix-s',1500,'coin'),
('crew-fix-m',5000,'coin'),
('crew-fix-l',15000,'coin'),
('crew-fix-legend',90,'gem'),
('net-cotton',6000,'coin'),
('net-nylon',20000,'coin'),
('net-steel',55000,'coin'),
('net-golden',80,'gem'),
('net-poseidon',200,'gem'),
('cooler-icebox',7000,'coin'),
('cooler-wood',25000,'coin'),
('cooler-fridge',60,'gem'),
('cooler-royal',160,'gem'),
('gems-10',20000,'coin'),
('gems-30',57000,'coin'),
('gems-75',135000,'coin'),
('gems-150',255000,'coin'),
('gems-400',640000,'coin'),
('gems-1000',1500000,'coin'),
('gems-2500',3500000,'coin'),
('shine-sailor',60000,'coin'),
('shine-captain',120,'gem'),
('shine-legend',300,'gem')
) AS v(id, price, currency)
WHERE s.id = v.id;

INSERT INTO public.frame_catalog (id, currency, price) VALUES
(0,'free',0),(1,'gems',175),(2,'gold',95000),(3,'gold',75000),(4,'gold',30000),(5,'gold',35000),(6,'gems',200),(7,'gold',85000),(8,'gold',35000),(9,'gems',175),(10,'gems',200),(11,'gems',225),(12,'gold',75000),(13,'gold',85000),(14,'gold',35000),(15,'gold',75000),(16,'gold',30000),(17,'gold',35000),(18,'gems',200),(19,'gems',225),(20,'gems',150)
ON CONFLICT (id) DO UPDATE SET currency = EXCLUDED.currency, price = EXCLUDED.price;

-- ---------- 6) الصلاحيات ----------
DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.ocean_strike(uuid,uuid,integer,text)', 'public.ocean_raid(uuid,uuid,integer,integer)',
    'public.admin_set_store_item(text,integer,text,boolean)', 'public.admin_set_frame_price(integer,text,integer)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
  REVOKE ALL ON FUNCTION public._require_admin() FROM PUBLIC, anon, authenticated;
END $$;

-- ---------- 7) التحديث اللحظي ----------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['ocean_fx','store_items','frame_catalog','player_ocean_state'] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
    END;
  END LOOP;
END $$;

-- تحقق سريع
SELECT (SELECT count(*) FROM pg_proc WHERE proname IN ('ocean_strike','ocean_raid','admin_set_store_item','admin_set_frame_price')) AS new_functions,
       (SELECT count(*) FROM public.store_items) AS store_items;
