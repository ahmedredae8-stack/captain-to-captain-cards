-- =====================================================================
-- 0005_real_economy.sql — اقتصاد حقيقي على الخادم لعرش البحار
-- شغّله مرة واحدة في Supabase: SQL Editor → New query → الصق الملف كله → Run
-- آمن للتشغيل أكثر من مرة (idempotent).
-- تعديل: أُضيف DROP FUNCTION IF EXISTS قبل كل دالة RPC لتفادي خطأ 42P13
-- (cannot change return type of existing function). لم يُحذف أي محتوى آخر.
-- =====================================================================

-- ---------- 0) أعمدة اللاعب: المحفظة، الخبرة، الإطارات، السفن، الإحصائيات ----------
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS sea_world     TEXT,
  ADD COLUMN IF NOT EXISTS active_fleet  INTEGER[],
  ADD COLUMN IF NOT EXISTS sea_params    JSONB,
  ADD COLUMN IF NOT EXISTS coins         BIGINT  NOT NULL DEFAULT 20000,
  ADD COLUMN IF NOT EXISTS gems          INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS xp            INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS frame_index   INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS owned_frames  INTEGER[] NOT NULL DEFAULT '{0}',
  ADD COLUMN IF NOT EXISTS owned_ships   INTEGER[] NOT NULL DEFAULT '{1}',
  ADD COLUMN IF NOT EXISTS damage_dealt  BIGINT  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fish_caught   BIGINT  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS duel_wins     INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS daily_streak  INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS daily_last    DATE;

DO $$ BEGIN
  ALTER TABLE public.players ADD CONSTRAINT players_wallet_non_negative CHECK (coins >= 0 AND gems >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.players ADD CONSTRAINT players_frame_range CHECK (frame_index BETWEEN 0 AND 20);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- المتصفح لا يستطيع تعديل الذهب/الجواهر/الممتلكات مباشرة — فقط عبر الدوال بالأسفل.
REVOKE INSERT, UPDATE ON public.players FROM anon, authenticated;
GRANT INSERT (name, username_norm, user_id, avatar_index) ON public.players TO authenticated;
GRANT UPDATE (name, theme_id, avatar_index, last_seen, avatar_url, sea_world, sea_params) ON public.players TO authenticated;

-- كل لاعب يقرأ صفّه فقط (محفظته). الباقون يرون الملف العام عبر player_public_profiles.
DROP POLICY IF EXISTS players_select ON public.players;
DROP POLICY IF EXISTS players_select_own ON public.players;
CREATE POLICY players_select_own ON public.players FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- ---------- 1) الملف العام الذي يراه باقي اللاعبين (بدون المحفظة) ----------
DROP VIEW IF EXISTS public.player_public_profiles CASCADE;
CREATE VIEW public.player_public_profiles WITH (security_barrier = true) AS
  SELECT id, name, theme_id, avatar_index, score, last_seen, created_at, avatar_url,
         sea_world, active_fleet, sea_params, frame_index, xp,
         (floor(sqrt(GREATEST(xp, 0) / 100.0)) + 1)::int AS level,
         damage_dealt, fish_caught, duel_wins
  FROM public.players;
REVOKE ALL ON public.player_public_profiles FROM PUBLIC, anon;
GRANT SELECT ON public.player_public_profiles TO authenticated;

-- ---------- 2) كتالوجات الأسعار على الخادم (المتصفح لا يحدد السعر) ----------
CREATE TABLE IF NOT EXISTS public.ship_catalog (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  tier INTEGER NOT NULL,
  price INTEGER NOT NULL,
  upgrade_gems INTEGER NOT NULL,
  trip_minutes INTEGER NOT NULL,
  max_hp INTEGER NOT NULL DEFAULT 1000
);
ALTER TABLE public.ship_catalog ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ship_catalog_read ON public.ship_catalog;
CREATE POLICY ship_catalog_read ON public.ship_catalog FOR SELECT TO anon, authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.ship_catalog FROM anon, authenticated;
GRANT SELECT ON public.ship_catalog TO anon, authenticated;

INSERT INTO public.ship_catalog (id, code, tier, price, upgrade_gems, trip_minutes, max_hp) VALUES
(1,'T01_01',1,0,5,20,1000),
(2,'T01_02',1,5000,5,22,1000),
(3,'T01_03',1,5000,5,24,1000),
(4,'T01_04',1,5000,5,26,1000),
(5,'T01_05',1,5000,5,28,1000),
(6,'T01_06',1,5000,5,30,1000),
(7,'T01_07',1,5000,5,32,1000),
(8,'T01_08',1,5000,5,34,1000),
(9,'T01_09',1,5000,5,36,1000),
(10,'T01_10',1,5000,5,35,150),
(11,'T02_01',2,10000,10,25,1000),
(12,'T02_02',2,10000,10,27,1000),
(13,'T02_03',2,10000,10,29,1000),
(14,'T02_04',2,10000,10,31,1000),
(15,'T02_05',2,10000,10,33,1000),
(16,'T02_06',2,10000,10,35,1000),
(17,'T02_07',2,10000,10,45,300),
(18,'T03_01',3,15000,15,30,210),
(19,'T03_02',3,15000,15,32,210),
(20,'T03_03',3,15000,15,34,210),
(21,'T03_04',3,15000,15,36,210),
(22,'T03_05',3,15000,15,38,210),
(23,'T03_06',3,15000,15,40,210),
(24,'T03_07',3,15000,15,55,450),
(25,'T04_01',4,20000,20,35,280),
(26,'T04_02',4,20000,20,37,280),
(27,'T04_03',4,20000,20,39,280),
(28,'T04_04',4,20000,20,41,280),
(29,'T04_05',4,20000,20,43,280),
(30,'T04_06',4,20000,20,45,280),
(31,'T04_07',4,20000,20,65,600),
(32,'T05_01',5,25000,25,40,350),
(33,'T05_02',5,25000,25,42,350),
(34,'T05_03',5,25000,25,44,350),
(35,'T05_04',5,25000,25,46,350),
(36,'T05_05',5,25000,25,48,350),
(37,'T05_06',5,25000,25,50,350),
(38,'T05_07',5,25000,25,75,750),
(39,'T06_01',6,30000,30,45,420),
(40,'T06_02',6,30000,30,47,420),
(41,'T06_03',6,30000,30,49,420),
(42,'T06_04',6,30000,30,51,420),
(43,'T06_05',6,30000,30,53,420),
(44,'T06_06',6,30000,30,55,420),
(45,'T06_07',6,30000,30,85,900),
(46,'T07_01',7,35000,35,50,490),
(47,'T07_02',7,35000,35,52,490),
(48,'T07_03',7,35000,35,54,490),
(49,'T07_04',7,35000,35,56,490),
(50,'T07_05',7,35000,35,58,490),
(51,'T07_06',7,35000,35,60,490),
(52,'T07_07',7,35000,35,95,1050),
(53,'T08_01',8,40000,40,55,560),
(54,'T08_02',8,40000,40,57,560),
(55,'T08_03',8,40000,40,59,560),
(56,'T08_04',8,40000,40,61,560),
(57,'T08_05',8,40000,40,63,560),
(58,'T08_06',8,40000,40,65,560),
(59,'T08_07',8,40000,40,105,1200),
(60,'T09_01',9,45000,45,60,630),
(61,'T09_02',9,45000,45,62,630),
(62,'T09_03',9,45000,45,64,630),
(63,'T09_04',9,45000,45,66,630),
(64,'T09_05',9,45000,45,68,630),
(65,'T09_06',9,45000,45,70,630),
(66,'T09_07',9,45000,45,72,630),
(67,'T09_08',9,45000,45,115,1350)
ON CONFLICT (id) DO UPDATE SET code = EXCLUDED.code, tier = EXCLUDED.tier, price = EXCLUDED.price,
  upgrade_gems = EXCLUDED.upgrade_gems, trip_minutes = EXCLUDED.trip_minutes, max_hp = EXCLUDED.max_hp;

CREATE TABLE IF NOT EXISTS public.frame_catalog (
  id INTEGER PRIMARY KEY CHECK (id BETWEEN 0 AND 20),
  currency TEXT NOT NULL CHECK (currency IN ('free','gold','gems')),
  price INTEGER NOT NULL CHECK (price >= 0)
);
ALTER TABLE public.frame_catalog ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS frame_catalog_read ON public.frame_catalog;
CREATE POLICY frame_catalog_read ON public.frame_catalog FOR SELECT TO anon, authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.frame_catalog FROM anon, authenticated;
GRANT SELECT ON public.frame_catalog TO anon, authenticated;
INSERT INTO public.frame_catalog (id, currency, price) VALUES
(0,'free',0),(1,'gems',500),(2,'gold',220000),(3,'gold',180000),(4,'gold',70000),(5,'gold',80000),(6,'gems',600),(7,'gold',200000),(8,'gold',80000),(9,'gems',500),(10,'gems',600),(11,'gems',700),(12,'gold',180000),(13,'gold',200000),(14,'gold',80000),(15,'gold',180000),(16,'gold',70000),(17,'gold',80000),(18,'gems',600),(19,'gems',700),(20,'gems',400)
ON CONFLICT (id) DO UPDATE SET currency = EXCLUDED.currency, price = EXCLUDED.price;

CREATE TABLE IF NOT EXISTS public.fish_catalog (
  id TEXT PRIMARY KEY,
  base_price INTEGER NOT NULL,
  min_tier INTEGER NOT NULL,
  weight INTEGER NOT NULL
);
ALTER TABLE public.fish_catalog ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fish_catalog_read ON public.fish_catalog;
CREATE POLICY fish_catalog_read ON public.fish_catalog FOR SELECT TO anon, authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.fish_catalog FROM anon, authenticated;
GRANT SELECT ON public.fish_catalog TO anon, authenticated;
INSERT INTO public.fish_catalog (id, base_price, min_tier, weight) VALUES
  ('sardine', 12, 1, 50), ('mackerel', 34, 1, 25), ('tuna', 92, 3, 12),
  ('swordfish', 175, 5, 7), ('turtle', 214, 5, 4), ('pearl', 480, 7, 2)
ON CONFLICT (id) DO UPDATE SET base_price = EXCLUDED.base_price, min_tier = EXCLUDED.min_tier, weight = EXCLUDED.weight;

-- ---------- 3) أدوات مساعدة ----------
CREATE OR REPLACE FUNCTION public._now_ms() RETURNS BIGINT LANGUAGE sql STABLE
AS $$ SELECT (extract(epoch FROM clock_timestamp()) * 1000)::bigint $$;

CREATE OR REPLACE FUNCTION public._my_player() RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT id FROM public.players WHERE user_id = auth.uid() LIMIT 1 $$;

CREATE OR REPLACE FUNCTION public._require_owner(_player UUID) RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  IF _player IS NULL OR NOT EXISTS (SELECT 1 FROM public.players WHERE id = _player AND user_id = auth.uid()) THEN
    RAISE EXCEPTION 'not_owner' USING ERRCODE = '42501';
  END IF;
END $$;

-- الصحة الفعلية بعد التعافي التلقائي (2% من الصحة القصوى كل دقيقة) — نفس معادلة oceanState.ts
CREATE OR REPLACE FUNCTION public._eff_hp(_s JSONB, _now BIGINT) RETURNS INTEGER LANGUAGE sql IMMUTABLE
AS $$
  SELECT LEAST(
    COALESCE((_s->>'maxHp')::int, 1000),
    GREATEST(0, COALESCE((_s->>'hp')::int, 1000)
      + floor(COALESCE((_s->>'maxHp')::int, 1000) * 0.02 * GREATEST(0, _now - COALESCE((_s->>'hpAt')::bigint, _now)) / 60000.0)::int)
  )
$$;

-- سعر السمك يتغير كل ساعة (نفس السعر لكل اللاعبين) بين 80% و140% من السعر الأساسي
CREATE OR REPLACE FUNCTION public._fish_price(_fish TEXT, _at TIMESTAMPTZ) RETURNS NUMERIC LANGUAGE sql STABLE SET search_path = public
AS $$
  SELECT round(f.base_price * (0.8 + 0.6 * ((abs(hashtext(_fish || to_char(date_trunc('hour', _at), 'YYYYMMDDHH24'))) % 1000) / 1000.0)), 1)
  FROM public.fish_catalog f WHERE f.id = _fish
$$;

-- ---------- 4) المهام اليومية ----------
CREATE TABLE IF NOT EXISTS public.player_quests (
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  day DATE NOT NULL DEFAULT CURRENT_DATE,
  quest_id TEXT NOT NULL CHECK (quest_id IN ('catch','sell','attack','upgrade')),
  progress INTEGER NOT NULL DEFAULT 0,
  claimed BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (player_id, day, quest_id)
);
ALTER TABLE public.player_quests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS player_quests_read_own ON public.player_quests;
CREATE POLICY player_quests_read_own ON public.player_quests FOR SELECT TO authenticated USING (public.owns_player(player_id));
REVOKE INSERT, UPDATE, DELETE ON public.player_quests FROM anon, authenticated;
GRANT SELECT ON public.player_quests TO authenticated;

CREATE OR REPLACE FUNCTION public._quest_goal(_q TEXT) RETURNS INTEGER LANGUAGE sql IMMUTABLE
AS $$ SELECT CASE _q WHEN 'catch' THEN 5 WHEN 'sell' THEN 3 WHEN 'attack' THEN 3 WHEN 'upgrade' THEN 1 ELSE 0 END $$;
CREATE OR REPLACE FUNCTION public._quest_gems(_q TEXT) RETURNS INTEGER LANGUAGE sql IMMUTABLE
AS $$ SELECT CASE _q WHEN 'catch' THEN 15 WHEN 'sell' THEN 20 WHEN 'attack' THEN 25 WHEN 'upgrade' THEN 40 ELSE 0 END $$;

CREATE OR REPLACE FUNCTION public._bump_quest(_player UUID, _q TEXT, _by INTEGER DEFAULT 1) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  INSERT INTO public.player_quests (player_id, day, quest_id, progress)
  VALUES (_player, CURRENT_DATE, _q, LEAST(public._quest_goal(_q), _by))
  ON CONFLICT (player_id, day, quest_id)
  DO UPDATE SET progress = LEAST(public._quest_goal(_q), public.player_quests.progress + _by);
END $$;

DROP FUNCTION IF EXISTS public.claim_quest(text);
CREATE OR REPLACE FUNCTION public.claim_quest(_quest TEXT) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); reward INTEGER;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  UPDATE public.player_quests SET claimed = true
   WHERE player_id = me AND day = CURRENT_DATE AND quest_id = _quest AND NOT claimed AND progress >= public._quest_goal(_quest);
  IF NOT FOUND THEN RETURN 0; END IF;
  reward := public._quest_gems(_quest);
  UPDATE public.players SET gems = gems + reward, xp = xp + 30 WHERE id = me;
  RETURN reward;
END $$;

-- ---------- 5) المكافأة اليومية ----------
DROP FUNCTION IF EXISTS public.claim_daily_reward();
CREATE OR REPLACE FUNCTION public.claim_daily_reward() RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); p RECORD; s INTEGER; c INTEGER; g INTEGER;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT daily_streak, daily_last INTO p FROM public.players WHERE id = me FOR UPDATE;
  IF p.daily_last = CURRENT_DATE THEN
    RETURN jsonb_build_object('claimed', false, 'streak', p.daily_streak);
  END IF;
  s := CASE WHEN p.daily_last = CURRENT_DATE - 1 AND p.daily_streak < 7 THEN p.daily_streak + 1 ELSE 1 END;
  c := CASE s WHEN 1 THEN 5000 WHEN 2 THEN 10000 WHEN 4 THEN 25000 WHEN 7 THEN 50000 ELSE 0 END;
  g := CASE s WHEN 3 THEN 15 WHEN 5 THEN 40 WHEN 6 THEN 60 WHEN 7 THEN 150 ELSE 0 END;
  UPDATE public.players SET daily_streak = s, daily_last = CURRENT_DATE, coins = coins + c, gems = gems + g, xp = xp + 10 WHERE id = me;
  RETURN jsonb_build_object('claimed', true, 'streak', s, 'coins', c, 'gems', g);
END $$;

-- ---------- 6) الإطارات ----------
DROP FUNCTION IF EXISTS public.buy_frame(integer);
CREATE OR REPLACE FUNCTION public.buy_frame(_frame INTEGER) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); f RECORD; p RECORD;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT * INTO f FROM public.frame_catalog WHERE id = _frame;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown_frame'; END IF;
  SELECT coins, gems, owned_frames INTO p FROM public.players WHERE id = me FOR UPDATE;
  IF _frame = ANY (p.owned_frames) THEN RAISE EXCEPTION 'already_owned'; END IF;
  IF f.currency = 'gold' AND p.coins < f.price THEN RAISE EXCEPTION 'not_enough_gold'; END IF;
  IF f.currency = 'gems' AND p.gems < f.price THEN RAISE EXCEPTION 'not_enough_gems'; END IF;
  UPDATE public.players SET
    coins = coins - CASE WHEN f.currency = 'gold' THEN f.price ELSE 0 END,
    gems  = gems  - CASE WHEN f.currency = 'gems' THEN f.price ELSE 0 END,
    owned_frames = array_append(owned_frames, _frame),
    frame_index = _frame
  WHERE id = me;
  RETURN jsonb_build_object('frame', _frame);
END $$;

DROP FUNCTION IF EXISTS public.equip_frame(integer);
CREATE OR REPLACE FUNCTION public.equip_frame(_frame INTEGER) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  UPDATE public.players SET frame_index = _frame WHERE id = me AND (_frame = 0 OR _frame = ANY (owned_frames));
  IF NOT FOUND THEN RAISE EXCEPTION 'not_owned'; END IF;
  RETURN _frame;
END $$;

-- ---------- 7) حالة المحيط الحية (صحة السفن وأماكنها ورحلات الصيد) ----------
CREATE TABLE IF NOT EXISTS public.player_ocean_state (
  player_id UUID PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  ship_id INTEGER NOT NULL DEFAULT 1,
  ships JSONB NOT NULL DEFAULT '[]'::jsonb,
  profile_rev TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.player_ocean_state ADD COLUMN IF NOT EXISTS profile_rev TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.player_ocean_state ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ocean_state_read ON public.player_ocean_state;
CREATE POLICY ocean_state_read ON public.player_ocean_state FOR SELECT TO authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.player_ocean_state FROM anon, authenticated;
GRANT SELECT ON public.player_ocean_state TO authenticated;

CREATE TABLE IF NOT EXISTS public.ocean_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('attack','sunk','plunder','support','duel_win','duel_loss')),
  berth INTEGER,
  amount INTEGER NOT NULL DEFAULT 0,
  seen BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ocean_events_target_idx ON public.ocean_events (target_id, created_at DESC);
ALTER TABLE public.ocean_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ocean_events_read_own ON public.ocean_events;
CREATE POLICY ocean_events_read_own ON public.ocean_events FOR SELECT TO authenticated USING (public.owns_player(target_id));
REVOKE INSERT, UPDATE, DELETE ON public.ocean_events FROM anon, authenticated;
GRANT SELECT ON public.ocean_events TO authenticated;

CREATE TABLE IF NOT EXISTS public.action_cooldowns (
  actor_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  target_id UUID NOT NULL,
  kind TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_id, target_id, kind)
);
ALTER TABLE public.action_cooldowns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.action_cooldowns FROM anon, authenticated;

-- يرجع true ويسجّل الوقت إذا انتهت مدة الانتظار، وإلا false
CREATE OR REPLACE FUNCTION public._cooldown_ok(_actor UUID, _target UUID, _kind TEXT, _wait INTERVAL) RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  INSERT INTO public.action_cooldowns (actor_id, target_id, kind, at) VALUES (_actor, _target, _kind, now())
  ON CONFLICT (actor_id, target_id, kind) DO UPDATE SET at = now()
  WHERE public.action_cooldowns.at <= now() - _wait;
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public._ship_max_hp(_ship INTEGER) RETURNS INTEGER LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT COALESCE((SELECT max_hp FROM public.ship_catalog WHERE id = _ship), 1000) $$;

CREATE OR REPLACE FUNCTION public._ship_trip_minutes(_ship INTEGER) RETURNS INTEGER LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT COALESCE(
  (SELECT trip_minutes FROM public.ship_catalog WHERE id = _ship),
  (SELECT GREATEST(1, COALESCE((o.description::jsonb->>'tripSeconds')::int, 120) / 60)
     FROM public.ship_overrides o WHERE o.product_id = 'custom-ship-' || _ship AND o.description LIKE '{%'),
  2) $$;

CREATE OR REPLACE FUNCTION public._ship_tier(_ship INTEGER) RETURNS INTEGER LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT COALESCE(
  (SELECT tier FROM public.ship_catalog WHERE id = _ship),
  (SELECT COALESCE((o.description::jsonb->>'tier')::int, 1) FROM public.ship_overrides o WHERE o.product_id = 'custom-ship-' || _ship AND o.description LIKE '{%'),
  1) $$;

-- يجهّز سجل الأسطول (3 أرصفة لنفس السفينة المجهزة) ويرجع حالة السفن
DROP FUNCTION IF EXISTS public.ocean_init(uuid, integer, integer);
CREATE OR REPLACE FUNCTION public.ocean_init(_player UUID, _ship_id INTEGER, _max_hp INTEGER DEFAULT NULL) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE owned INTEGER[]; ship INTEGER; mx INTEGER; nowms BIGINT := public._now_ms(); st RECORD; out JSONB := '[]'::jsonb; s JSONB; i INTEGER;
BEGIN
  PERFORM public._require_owner(_player);
  SELECT owned_ships INTO owned FROM public.players WHERE id = _player;
  ship := CASE WHEN _ship_id = ANY (owned) THEN _ship_id ELSE COALESCE(owned[1], 1) END;
  mx := public._ship_max_hp(ship);
  SELECT * INTO st FROM public.player_ocean_state WHERE player_id = _player FOR UPDATE;
  IF NOT FOUND THEN
    FOR i IN 0..2 LOOP
      out := out || jsonb_build_array(jsonb_build_object('berth', i, 'state', 'docked', 'at', nowms, 'hp', mx, 'maxHp', mx, 'hpAt', nowms, 'repairedAt', 0, 'hitAt', 0));
    END LOOP;
    INSERT INTO public.player_ocean_state (player_id, ship_id, ships) VALUES (_player, ship, out);
    RETURN out;
  END IF;
  IF st.ship_id = ship AND jsonb_array_length(st.ships) = 3 THEN RETURN st.ships; END IF;
  FOR i IN 0..2 LOOP
    s := COALESCE(st.ships->i, jsonb_build_object('berth', i, 'state', 'docked', 'at', nowms, 'hp', mx, 'maxHp', mx, 'hpAt', nowms));
    s := s || jsonb_build_object('berth', i, 'maxHp', mx,
      'hp', round(mx * public._eff_hp(s, nowms)::numeric / GREATEST(1, COALESCE((s->>'maxHp')::int, 1000)))::int, 'hpAt', nowms);
    out := out || jsonb_build_array(s);
  END LOOP;
  UPDATE public.player_ocean_state SET ship_id = ship, ships = out, updated_at = now() WHERE player_id = _player;
  RETURN out;
END $$;

-- حالات الحركة فقط (لا تغيّر الصحة ولا تنهي رحلة صيد)
DROP FUNCTION IF EXISTS public.ocean_set_state(uuid, integer, text);
CREATE OR REPLACE FUNCTION public.ocean_set_state(_player UUID, _berth INTEGER, _state TEXT) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE s JSONB;
BEGIN
  PERFORM public._require_owner(_player);
  IF _berth NOT BETWEEN 0 AND 2 OR _state NOT IN ('docked','sailingOut','turning','casting','fishing','hauling','sailingHome') THEN RETURN; END IF;
  SELECT ships->_berth INTO s FROM public.player_ocean_state WHERE player_id = _player FOR UPDATE;
  IF s IS NULL THEN RETURN; END IF;
  -- لا يمكن إرجاع سفينة للرصيف قبل استلام صيدها
  IF _state = 'docked' AND (s->>'tripEndsAt') IS NOT NULL THEN RETURN; END IF;
  -- لا إبحار بدون رحلة صيد مسجلة على الخادم
  IF _state IN ('sailingOut','turning','casting','fishing') AND (s->>'tripEndsAt') IS NULL THEN RETURN; END IF;
  UPDATE public.player_ocean_state
     SET ships = jsonb_set(ships, ARRAY[_berth::text], s || jsonb_build_object('state', _state, 'at', public._now_ms())), updated_at = now()
   WHERE player_id = _player;
END $$;

-- بدء رحلة صيد حقيقية: مدتها من كتالوج السفينة
DROP FUNCTION IF EXISTS public.start_fishing_trip(integer);
CREATE OR REPLACE FUNCTION public.start_fishing_trip(_berth INTEGER) RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); st RECORD; s JSONB; nowms BIGINT := public._now_ms(); ends BIGINT;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF _berth NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'bad_berth'; END IF;
  SELECT * INTO st FROM public.player_ocean_state WHERE player_id = me FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ocean_not_ready'; END IF;
  s := st.ships->_berth;
  IF (s->>'tripEndsAt') IS NOT NULL THEN RETURN (s->>'tripEndsAt')::bigint; END IF;
  IF public._eff_hp(s, nowms) <= 0 THEN RAISE EXCEPTION 'ship_wrecked'; END IF;
  ends := nowms + public._ship_trip_minutes(st.ship_id)::bigint * 60000;
  UPDATE public.player_ocean_state
     SET ships = jsonb_set(ships, ARRAY[_berth::text], s || jsonb_build_object('state', 'sailingOut', 'at', nowms, 'tripStartedAt', nowms, 'tripEndsAt', ends)), updated_at = now()
   WHERE player_id = me;
  RETURN ends;
END $$;

-- استلام الصيد بعد انتهاء الرحلة: السمك يُحفظ في catches ويظهر في سوق السمك
DROP FUNCTION IF EXISTS public.claim_fishing_trip(integer);
CREATE OR REPLACE FUNCTION public.claim_fishing_trip(_berth INTEGER) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); uid UUID := auth.uid(); st RECORD; s JSONB; nowms BIGINT := public._now_ms();
        tier INTEGER; kinds INTEGER; k INTEGER; pick TEXT; qty INTEGER; total INTEGER := 0; haul JSONB := '{}'::jsonb; out JSONB := '[]'::jsonb; key TEXT;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT * INTO st FROM public.player_ocean_state WHERE player_id = me FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ocean_not_ready'; END IF;
  s := st.ships->_berth;
  IF s IS NULL OR (s->>'tripEndsAt') IS NULL THEN RAISE EXCEPTION 'no_trip'; END IF;
  IF (s->>'tripEndsAt')::bigint > nowms THEN RAISE EXCEPTION 'trip_not_finished'; END IF;
  tier := public._ship_tier(st.ship_id);
  kinds := 1 + floor(random() * 3)::int;
  FOR k IN 1..kinds LOOP
    SELECT f.id INTO pick FROM public.fish_catalog f WHERE f.min_tier <= tier
     ORDER BY -ln(GREATEST(random(), 1e-9)) / f.weight LIMIT 1;
    qty := ceil((3 + random() * 8) * (1 + tier * 0.5))::int;
    haul := jsonb_set(haul, ARRAY[pick], to_jsonb(COALESCE((haul->>pick)::int, 0) + qty));
  END LOOP;
  FOR key IN SELECT jsonb_object_keys(haul) LOOP
    qty := (haul->>key)::int;
    INSERT INTO public.catches (user_id, fish_id, qty) VALUES (uid, key, qty);
    total := total + qty;
    out := out || jsonb_build_array(jsonb_build_object('id', key, 'qty', qty));
  END LOOP;
  UPDATE public.player_ocean_state
     SET ships = jsonb_set(ships, ARRAY[_berth::text], (s - 'tripEndsAt' - 'tripStartedAt') || jsonb_build_object('state', 'docked', 'at', nowms)), updated_at = now()
   WHERE player_id = me;
  UPDATE public.players SET fish_caught = fish_caught + total, xp = xp + 20 WHERE id = me;
  PERFORM public._bump_quest(me, 'catch', 1);
  RETURN out;
END $$;

-- هجوم الزائر على سفينة: الضرر محدود على الخادم مع مهلة بين الضربات
DROP FUNCTION IF EXISTS public.ocean_damage(uuid, uuid, integer, integer);
CREATE OR REPLACE FUNCTION public.ocean_damage(_attacker UUID, _target UUID, _berth INTEGER, _amount INTEGER DEFAULT 120) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE st RECORD; s JSONB; nowms BIGINT := public._now_ms(); hp INTEGER; dmg INTEGER := LEAST(120, GREATEST(1, COALESCE(_amount, 120))); newhp INTEGER;
BEGIN
  PERFORM public._require_owner(_attacker);
  IF _attacker = _target THEN RAISE EXCEPTION 'cannot_attack_self'; END IF;
  IF _berth NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'bad_berth'; END IF;
  IF NOT public._cooldown_ok(_attacker, _target, 'attack', interval '2 seconds') THEN RAISE EXCEPTION 'cooldown'; END IF;
  SELECT * INTO st FROM public.player_ocean_state WHERE player_id = _target FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'target_ocean_not_ready'; END IF;
  s := st.ships->_berth;
  hp := public._eff_hp(s, nowms);
  IF hp <= 0 THEN RETURN 0; END IF;
  newhp := GREATEST(0, hp - dmg);
  UPDATE public.player_ocean_state
     SET ships = jsonb_set(ships, ARRAY[_berth::text], s || jsonb_build_object('hp', newhp, 'hpAt', nowms, 'hitAt', nowms)), updated_at = now()
   WHERE player_id = _target;
  UPDATE public.players SET damage_dealt = damage_dealt + (hp - newhp), xp = xp + 5,
         score = score + CASE WHEN newhp = 0 THEN 25 ELSE 2 END WHERE id = _attacker;
  INSERT INTO public.ocean_events (target_id, actor_id, kind, berth, amount)
  VALUES (_target, _attacker, CASE WHEN newhp = 0 THEN 'sunk' ELSE 'attack' END, _berth, hp - newhp);
  PERFORM public._bump_quest(_attacker, 'attack', 1);
  RETURN newhp;
END $$;

-- النهب: فقط من سفينة مُغرقة (صحتها 0) — يسرق 3% من ذهب الضحية بحد أقصى 5000، مرة كل 30 دقيقة لنفس الضحية
DROP FUNCTION IF EXISTS public.ocean_plunder(uuid, uuid, integer);
CREATE OR REPLACE FUNCTION public.ocean_plunder(_attacker UUID, _target UUID, _berth INTEGER) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE s JSONB; loot BIGINT;
BEGIN
  PERFORM public._require_owner(_attacker);
  IF _attacker = _target THEN RAISE EXCEPTION 'cannot_plunder_self'; END IF;
  SELECT ships->_berth INTO s FROM public.player_ocean_state WHERE player_id = _target;
  IF s IS NULL THEN RAISE EXCEPTION 'target_ocean_not_ready'; END IF;
  IF public._eff_hp(s, public._now_ms()) > 0 THEN RAISE EXCEPTION 'ship_not_sunk'; END IF;
  IF NOT public._cooldown_ok(_attacker, _target, 'plunder', interval '30 minutes') THEN RAISE EXCEPTION 'cooldown'; END IF;
  SELECT LEAST(5000, floor(coins * 0.03))::bigint INTO loot FROM public.players WHERE id = _target FOR UPDATE;
  IF loot <= 0 THEN RETURN 0; END IF;
  UPDATE public.players SET coins = coins - loot WHERE id = _target;
  UPDATE public.players SET coins = coins + loot, xp = xp + 15 WHERE id = _attacker;
  INSERT INTO public.ocean_events (target_id, actor_id, kind, berth, amount) VALUES (_target, _attacker, 'plunder', _berth, loot);
  RETURN loot::int;
END $$;

-- الدعم: إصلاح 200 نقطة من سفينة صديق، مرة كل دقيقة لنفس القبطان
DROP FUNCTION IF EXISTS public.ocean_support(uuid, uuid, integer);
CREATE OR REPLACE FUNCTION public.ocean_support(_helper UUID, _target UUID, _berth INTEGER) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE s JSONB; nowms BIGINT := public._now_ms(); hp INTEGER; mx INTEGER; newhp INTEGER;
BEGIN
  PERFORM public._require_owner(_helper);
  IF _helper = _target THEN RAISE EXCEPTION 'use_repair'; END IF;
  SELECT ships->_berth INTO s FROM public.player_ocean_state WHERE player_id = _target FOR UPDATE;
  IF s IS NULL THEN RAISE EXCEPTION 'target_ocean_not_ready'; END IF;
  hp := public._eff_hp(s, nowms); mx := COALESCE((s->>'maxHp')::int, 1000);
  IF hp >= mx THEN RETURN hp; END IF;
  IF NOT public._cooldown_ok(_helper, _target, 'support', interval '60 seconds') THEN RAISE EXCEPTION 'cooldown'; END IF;
  newhp := LEAST(mx, hp + 200);
  UPDATE public.player_ocean_state
     SET ships = jsonb_set(ships, ARRAY[_berth::text], s || jsonb_build_object('hp', newhp, 'hpAt', nowms, 'repairedAt', nowms)), updated_at = now()
   WHERE player_id = _target;
  UPDATE public.players SET xp = xp + 10 WHERE id = _helper;
  INSERT INTO public.ocean_events (target_id, actor_id, kind, berth, amount) VALUES (_target, _helper, 'support', _berth, newhp - hp);
  RETURN newhp;
END $$;

-- الإصلاح الفوري: 5 ذهب لكل نقطة صحة مفقودة — الخصم والإصلاح في نفس العملية
DROP FUNCTION IF EXISTS public.ocean_repair(uuid, integer);
CREATE OR REPLACE FUNCTION public.ocean_repair(_player UUID, _berth INTEGER) RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE s JSONB; nowms BIGINT := public._now_ms(); hp INTEGER; mx INTEGER; cost BIGINT; wallet BIGINT;
BEGIN
  PERFORM public._require_owner(_player);
  SELECT ships->_berth INTO s FROM public.player_ocean_state WHERE player_id = _player FOR UPDATE;
  IF s IS NULL THEN RAISE EXCEPTION 'ocean_not_ready'; END IF;
  hp := public._eff_hp(s, nowms); mx := COALESCE((s->>'maxHp')::int, 1000);
  IF hp >= mx THEN RETURN 0; END IF;
  cost := (mx - hp)::bigint * 5;
  SELECT coins INTO wallet FROM public.players WHERE id = _player FOR UPDATE;
  IF wallet < cost THEN RAISE EXCEPTION 'not_enough_gold'; END IF;
  UPDATE public.players SET coins = coins - cost WHERE id = _player;
  UPDATE public.player_ocean_state
     SET ships = jsonb_set(ships, ARRAY[_berth::text], s || jsonb_build_object('hp', mx, 'hpAt', nowms, 'repairedAt', nowms)), updated_at = now()
   WHERE player_id = _player;
  RETURN cost;
END $$;

DROP FUNCTION IF EXISTS public.mark_ocean_events_seen();
CREATE OR REPLACE FUNCTION public.mark_ocean_events_seen() RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$ UPDATE public.ocean_events SET seen = true WHERE target_id = public._my_player() AND NOT seen $$;

-- ---------- 8) السفن: شراء، تجهيز، ترقية، بيع ----------
DROP FUNCTION IF EXISTS public._ship_price(integer);
CREATE OR REPLACE FUNCTION public._ship_price(_ship INTEGER, OUT price INTEGER, OUT currency TEXT, OUT hidden BOOLEAN) LANGUAGE plpgsql STABLE SET search_path = public
AS $$
DECLARE o RECORD; c RECORD;
BEGIN
  SELECT * INTO c FROM public.ship_catalog WHERE id = _ship;
  IF FOUND THEN
    SELECT * INTO o FROM public.ship_overrides WHERE product_id = 'ship-' || _ship;
    price := COALESCE(o.price, c.price); currency := 'coin'; hidden := COALESCE(o.hidden, false);
    RETURN;
  END IF;
  SELECT * INTO o FROM public.ship_overrides WHERE product_id = 'custom-ship-' || _ship;
  IF NOT FOUND THEN price := NULL; RETURN; END IF;
  price := COALESCE(o.price, 50000);
  currency := CASE WHEN o.description LIKE '{%' AND (o.description::jsonb->>'currency') = 'gem' THEN 'gem' ELSE 'coin' END;
  hidden := o.hidden;
END $$;

DROP FUNCTION IF EXISTS public._equip_ship_internal(uuid, integer);
CREATE OR REPLACE FUNCTION public._equip_ship_internal(_player UUID, _ship INTEGER) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE st RECORD; mx INTEGER := public._ship_max_hp(_ship); nowms BIGINT := public._now_ms(); out JSONB := '[]'::jsonb; s JSONB; i INTEGER;
BEGIN
  UPDATE public.players SET active_fleet = ARRAY[_ship, _ship, _ship] WHERE id = _player;
  SELECT * INTO st FROM public.player_ocean_state WHERE player_id = _player FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  FOR i IN 0..2 LOOP
    s := COALESCE(st.ships->i, '{}'::jsonb);
    s := s || jsonb_build_object('berth', i, 'maxHp', mx,
      'hp', round(mx * public._eff_hp(s, nowms)::numeric / GREATEST(1, COALESCE((s->>'maxHp')::int, 1000)))::int, 'hpAt', nowms);
    out := out || jsonb_build_array(s);
  END LOOP;
  UPDATE public.player_ocean_state SET ship_id = _ship, ships = out, updated_at = now() WHERE player_id = _player;
END $$;

DROP FUNCTION IF EXISTS public.buy_ship(UUID, INTEGER, INTEGER, TEXT);
DROP FUNCTION IF EXISTS public.buy_ship(integer);
CREATE OR REPLACE FUNCTION public.buy_ship(_ship_id INTEGER) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); pr RECORD; p RECORD;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT * INTO pr FROM public._ship_price(_ship_id);
  IF pr.price IS NULL OR pr.hidden THEN RAISE EXCEPTION 'unknown_ship'; END IF;
  SELECT coins, gems, owned_ships INTO p FROM public.players WHERE id = me FOR UPDATE;
  IF _ship_id = ANY (p.owned_ships) THEN RAISE EXCEPTION 'already_owned'; END IF;
  IF pr.currency = 'coin' AND p.coins < pr.price THEN RAISE EXCEPTION 'not_enough_gold'; END IF;
  IF pr.currency = 'gem' AND p.gems < pr.price THEN RAISE EXCEPTION 'not_enough_gems'; END IF;
  UPDATE public.players SET
    coins = coins - CASE WHEN pr.currency = 'coin' THEN pr.price ELSE 0 END,
    gems  = gems  - CASE WHEN pr.currency = 'gem'  THEN pr.price ELSE 0 END,
    owned_ships = array_append(owned_ships, _ship_id), xp = xp + 40
  WHERE id = me;
  PERFORM public._equip_ship_internal(me, _ship_id);
  RETURN jsonb_build_object('ship', _ship_id);
END $$;

DROP FUNCTION IF EXISTS public.equip_ship(integer);
CREATE OR REPLACE FUNCTION public.equip_ship(_ship_id INTEGER) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.players WHERE id = me AND _ship_id = ANY (owned_ships)) THEN RAISE EXCEPTION 'not_owned'; END IF;
  IF EXISTS (SELECT 1 FROM public.player_ocean_state o, jsonb_array_elements(o.ships) AS e(v) WHERE o.player_id = me AND e.v->>'tripEndsAt' IS NOT NULL) THEN
    RAISE EXCEPTION 'fleet_at_sea';
  END IF;
  PERFORM public._equip_ship_internal(me, _ship_id);
  RETURN _ship_id;
END $$;

DROP FUNCTION IF EXISTS public.upgrade_ship(integer);
CREATE OR REPLACE FUNCTION public.upgrade_ship(_ship_id INTEGER) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); c RECORD; nxt INTEGER; cost INTEGER; p RECORD;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT * INTO c FROM public.ship_catalog WHERE id = _ship_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_upgradable'; END IF;
  SELECT id INTO nxt FROM public.ship_catalog WHERE id = _ship_id + 1;
  IF nxt IS NULL THEN RAISE EXCEPTION 'max_level'; END IF;
  cost := GREATEST(1, c.upgrade_gems);
  SELECT gems, owned_ships INTO p FROM public.players WHERE id = me FOR UPDATE;
  IF NOT (_ship_id = ANY (p.owned_ships)) THEN RAISE EXCEPTION 'not_owned'; END IF;
  IF nxt = ANY (p.owned_ships) THEN PERFORM public._equip_ship_internal(me, nxt); RETURN nxt; END IF;
  IF p.gems < cost THEN RAISE EXCEPTION 'not_enough_gems'; END IF;
  UPDATE public.players SET gems = gems - cost, owned_ships = array_append(owned_ships, nxt), xp = xp + 50 WHERE id = me;
  PERFORM public._equip_ship_internal(me, nxt);
  PERFORM public._bump_quest(me, 'upgrade', 1);
  RETURN nxt;
END $$;

-- بيع سفينة: نصف سعرها ذهباً. سفينة البداية (1) لا تُباع.
DROP FUNCTION IF EXISTS public.sell_ship(integer);
CREATE OR REPLACE FUNCTION public.sell_ship(_ship_id INTEGER) RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); pr RECORD; refund BIGINT; fleet INTEGER[];
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF _ship_id = 1 THEN RAISE EXCEPTION 'starter_ship'; END IF;
  SELECT * INTO pr FROM public._ship_price(_ship_id);
  SELECT active_fleet INTO fleet FROM public.players WHERE id = me AND _ship_id = ANY (owned_ships) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_owned'; END IF;
  IF fleet IS NOT NULL AND _ship_id = ANY (fleet) AND EXISTS (
    SELECT 1 FROM public.player_ocean_state o, jsonb_array_elements(o.ships) AS e(v) WHERE o.player_id = me AND e.v->>'tripEndsAt' IS NOT NULL) THEN
    RAISE EXCEPTION 'fleet_at_sea';
  END IF;
  refund := CASE WHEN COALESCE(pr.currency, 'coin') = 'coin' THEN floor(COALESCE(pr.price, 0) / 2.0) ELSE 0 END;
  UPDATE public.players SET owned_ships = array_remove(owned_ships, _ship_id), coins = coins + refund WHERE id = me;
  IF fleet IS NULL OR _ship_id = ANY (fleet) THEN PERFORM public._equip_ship_internal(me, 1); END IF;
  RETURN refund;
END $$;

-- ---------- 9) سوق السمك: بيع ذري بسعر الخادم ----------
DROP FUNCTION IF EXISTS public.fish_market_prices();
CREATE OR REPLACE FUNCTION public.fish_market_prices() RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_object_agg(f.id, jsonb_build_object(
    'now', public._fish_price(f.id, now()),
    'history', (SELECT jsonb_agg(jsonb_build_object('at', h, 'price', public._fish_price(f.id, h)) ORDER BY h)
                FROM generate_series(date_trunc('hour', now()) - interval '11 hours', date_trunc('hour', now()), interval '1 hour') h)))
  FROM public.fish_catalog f
$$;

DROP FUNCTION IF EXISTS public.sell_fish(text, integer);
CREATE OR REPLACE FUNCTION public.sell_fish(_fish_id TEXT, _qty INTEGER) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); uid UUID := auth.uid(); have INTEGER; price NUMERIC; gain BIGINT;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF _qty IS NULL OR _qty <= 0 THEN RAISE EXCEPTION 'bad_qty'; END IF;
  price := public._fish_price(_fish_id, now());
  IF price IS NULL THEN RAISE EXCEPTION 'unknown_fish'; END IF;
  PERFORM 1 FROM public.catches WHERE user_id = uid AND fish_id = _fish_id FOR UPDATE;
  SELECT COALESCE(sum(qty), 0) INTO have FROM public.catches WHERE user_id = uid AND fish_id = _fish_id;
  IF have < _qty THEN RAISE EXCEPTION 'not_enough_fish'; END IF;
  DELETE FROM public.catches WHERE user_id = uid AND fish_id = _fish_id;
  IF have - _qty > 0 THEN INSERT INTO public.catches (user_id, fish_id, qty) VALUES (uid, _fish_id, have - _qty); END IF;
  gain := round(_qty * price);
  UPDATE public.players SET coins = coins + gain, xp = xp + 10 WHERE id = me;
  PERFORM public._bump_quest(me, 'sell', 1);
  RETURN jsonb_build_object('gain', gain, 'price', price);
END $$;

-- السمك يدخل المخزن فقط من رحلات الصيد، ويخرج فقط بالبيع
ALTER TABLE public.catches DROP CONSTRAINT IF EXISTS catches_qty_check;
REVOKE INSERT, UPDATE, DELETE ON public.catches FROM anon, authenticated;
GRANT SELECT ON public.catches TO authenticated;

-- ---------- 10) مكافأة القتال الثنائي (حد يومي لمنع الاستغلال) ----------
CREATE TABLE IF NOT EXISTS public.duel_rewards (
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  foe_id UUID NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS duel_rewards_player_idx ON public.duel_rewards (player_id, at DESC);
ALTER TABLE public.duel_rewards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.duel_rewards FROM anon, authenticated;

DROP FUNCTION IF EXISTS public.record_duel_result(uuid, boolean);
CREATE OR REPLACE FUNCTION public.record_duel_result(_foe UUID, _won BOOLEAN) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF NOT _won OR _foe = me THEN RETURN jsonb_build_object('rewarded', false); END IF;
  IF (SELECT count(*) FROM public.duel_rewards WHERE player_id = me AND at > now() - interval '1 day') >= 10
     OR EXISTS (SELECT 1 FROM public.duel_rewards WHERE player_id = me AND foe_id = _foe AND at > now() - interval '10 minutes') THEN
    RETURN jsonb_build_object('rewarded', false);
  END IF;
  INSERT INTO public.duel_rewards (player_id, foe_id) VALUES (me, _foe);
  UPDATE public.players SET coins = coins + 1500, xp = xp + 100, score = score + 30, duel_wins = duel_wins + 1 WHERE id = me;
  INSERT INTO public.ocean_events (target_id, actor_id, kind, amount) VALUES (_foe, me, 'duel_loss', 0);
  RETURN jsonb_build_object('rewarded', true, 'coins', 1500, 'xp', 100, 'score', 30);
END $$;

-- ---------- 11) مهام القبيلة (كانت الدالة غير موجودة في القاعدة) ----------
CREATE TABLE IF NOT EXISTS public.tribe_quest_claims (
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  quest_id TEXT NOT NULL CHECK (quest_id IN ('catch','sell','sail')),
  claimed_on DATE NOT NULL DEFAULT CURRENT_DATE,
  PRIMARY KEY (player_id, quest_id, claimed_on)
);
ALTER TABLE public.tribe_quest_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tribe_quest_claims FROM anon, authenticated;

DROP FUNCTION IF EXISTS public.claim_tribe_quest(uuid, text);
CREATE OR REPLACE FUNCTION public.claim_tribe_quest(_player_id UUID, _quest_id TEXT) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE reward INTEGER; target_tribe_id UUID;
BEGIN
  reward := CASE _quest_id WHEN 'catch' THEN 60 WHEN 'sell' THEN 90 WHEN 'sail' THEN 120 ELSE 0 END;
  IF reward = 0 THEN RETURN 0; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.players p WHERE p.id = _player_id AND p.user_id = auth.uid()) THEN RETURN 0; END IF;
  SELECT tm.tribe_id INTO target_tribe_id FROM public.tribe_members tm WHERE tm.player_id = _player_id;
  IF target_tribe_id IS NULL THEN RETURN 0; END IF;
  INSERT INTO public.tribe_quest_claims (player_id, quest_id) VALUES (_player_id, _quest_id) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN 0; END IF;
  UPDATE public.tribe_members SET contribution = contribution + reward WHERE player_id = _player_id;
  UPDATE public.tribes SET score = score + reward WHERE id = target_tribe_id;
  RETURN reward;
END $$;

-- ---------- 12) بث مباشر للزائر: أي تغيير في مظهر القبطان يُعلن عبر player_ocean_state ----------
CREATE OR REPLACE FUNCTION public._touch_profile_rev() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  IF (NEW.frame_index, NEW.sea_world, NEW.sea_params, NEW.active_fleet, NEW.name, NEW.avatar_index, NEW.avatar_url, NEW.theme_id, NEW.xp, NEW.score)
     IS DISTINCT FROM
     (OLD.frame_index, OLD.sea_world, OLD.sea_params, OLD.active_fleet, OLD.name, OLD.avatar_index, OLD.avatar_url, OLD.theme_id, OLD.xp, OLD.score) THEN
    UPDATE public.player_ocean_state SET profile_rev = now() WHERE player_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS players_touch_profile_rev ON public.players;
CREATE TRIGGER players_touch_profile_rev AFTER UPDATE ON public.players FOR EACH ROW EXECUTE FUNCTION public._touch_profile_rev();

-- ---------- 13) صلاحيات الدوال ----------
DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public._now_ms()', 'public._my_player()', 'public._require_owner(uuid)', 'public._eff_hp(jsonb,bigint)',
    'public._fish_price(text,timestamptz)', 'public._quest_goal(text)', 'public._quest_gems(text)',
    'public._bump_quest(uuid,text,integer)', 'public._cooldown_ok(uuid,uuid,text,interval)',
    'public._ship_max_hp(integer)', 'public._ship_trip_minutes(integer)', 'public._ship_tier(integer)',
    'public._ship_price(integer)', 'public._equip_ship_internal(uuid,integer)', 'public._touch_profile_rev()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY[
    'public.claim_quest(text)', 'public.claim_daily_reward()', 'public.buy_frame(integer)', 'public.equip_frame(integer)',
    'public.ocean_init(uuid,integer,integer)', 'public.ocean_set_state(uuid,integer,text)',
    'public.start_fishing_trip(integer)', 'public.claim_fishing_trip(integer)',
    'public.ocean_damage(uuid,uuid,integer,integer)', 'public.ocean_plunder(uuid,uuid,integer)',
    'public.ocean_support(uuid,uuid,integer)', 'public.ocean_repair(uuid,integer)', 'public.mark_ocean_events_seen()',
    'public.buy_ship(integer)', 'public.equip_ship(integer)', 'public.upgrade_ship(integer)', 'public.sell_ship(integer)',
    'public.fish_market_prices()', 'public.sell_fish(text,integer)', 'public.record_duel_result(uuid,boolean)',
    'public.claim_tribe_quest(uuid,text)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ---------- 14) التحديث اللحظي ----------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['players', 'player_ocean_state', 'ocean_events', 'player_quests'] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
    END;
  END LOOP;
END $$;

-- ---------- 15) تجهيز محيط اللاعبين الحاليين ----------
UPDATE public.players SET active_fleet = ARRAY[1,1,1] WHERE active_fleet IS NULL OR NOT (active_fleet[1] = ANY (owned_ships));
