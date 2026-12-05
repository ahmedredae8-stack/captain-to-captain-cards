-- ═══════════════════════════════════════════════════════════════════
-- 0010_weather_and_gem_repair.sql
-- شغّله مرة واحدة في Supabase → SQL Editor (بعد 0005 حتى 0009).
-- 1) game_settings: إعدادات عامة للعبة يقرأها كل اللاعبين لحظياً (أولها: الطقس/المطر).
-- 2) admin_set_weather: الأدمن فقط يغيّر المطر (إيقاف / تشغيل دائم / عشوائي) والبرق والشدة.
-- 3) ocean_repair_gems: إصلاح فوري لسفينتك بالجواهر — الخادم يحسب السعر ويخصم ويصلح في عملية واحدة.
-- الملف آمن للتكرار (Idempotent).
-- ═══════════════════════════════════════════════════════════════════

-- ---------- 1) إعدادات اللعبة العامة ----------
CREATE TABLE IF NOT EXISTS public.game_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.game_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS game_settings_read ON public.game_settings;
CREATE POLICY game_settings_read ON public.game_settings FOR SELECT TO anon, authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.game_settings FROM anon, authenticated;
GRANT SELECT ON public.game_settings TO anon, authenticated;

INSERT INTO public.game_settings (key, value)
VALUES ('weather', '{"mode":"off","rain":0.7,"lightning":true}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- ---------- 2) الأدمن: الطقس ----------
DROP FUNCTION IF EXISTS public.admin_set_weather(text, numeric, boolean);
CREATE OR REPLACE FUNCTION public.admin_set_weather(_mode TEXT, _rain NUMERIC, _lightning BOOLEAN)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v JSONB;
BEGIN
  PERFORM public._require_admin();
  IF _mode NOT IN ('off', 'on', 'auto') THEN RAISE EXCEPTION 'bad_weather_mode'; END IF;
  v := jsonb_build_object(
    'mode', _mode,
    'rain', LEAST(1, GREATEST(0.1, COALESCE(_rain, 0.7))),
    'lightning', COALESCE(_lightning, true),
    'by', auth.uid(),
    'at', public._now_ms()
  );
  INSERT INTO public.game_settings (key, value, updated_at) VALUES ('weather', v, now())
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
  RETURN v;
END $$;

-- ---------- 3) إصلاح السفينة بالجواهر ----------
-- السعر: جوهرة لكل 10% من الصحة الناقصة (أقل شيء جوهرة، سفينة غارقة بالكامل = 10 جواهر).
DROP FUNCTION IF EXISTS public.ocean_repair_gems(uuid, integer);
CREATE OR REPLACE FUNCTION public.ocean_repair_gems(_player UUID, _berth INTEGER)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE s JSONB; nowms BIGINT := public._now_ms(); hp INTEGER; mx INTEGER; cost INTEGER; wallet INTEGER;
BEGIN
  PERFORM public._require_owner(_player);
  IF _berth NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'bad_berth'; END IF;
  SELECT ships->_berth INTO s FROM public.player_ocean_state WHERE player_id = _player FOR UPDATE;
  IF s IS NULL THEN RAISE EXCEPTION 'ocean_not_ready'; END IF;
  hp := public._eff_hp(s, nowms); mx := COALESCE((s->>'maxHp')::int, 1000);
  IF hp >= mx THEN RAISE EXCEPTION 'ship_full_hp'; END IF;
  cost := GREATEST(1, ceil(((mx - hp)::numeric / GREATEST(1, mx)) * 10)::int);
  SELECT gems INTO wallet FROM public.players WHERE id = _player FOR UPDATE;
  IF COALESCE(wallet, 0) < cost THEN RAISE EXCEPTION 'not_enough_gems'; END IF;
  UPDATE public.players SET gems = gems - cost WHERE id = _player;
  UPDATE public.player_ocean_state
     SET ships = jsonb_set(ships, ARRAY[_berth::text], s || jsonb_build_object('hp', mx, 'hpAt', nowms, 'repairedAt', nowms)), updated_at = now()
   WHERE player_id = _player;
  RETURN cost;
END $$;

-- ---------- الصلاحيات ----------
REVOKE ALL ON FUNCTION public.admin_set_weather(text, numeric, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_weather(text, numeric, boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.ocean_repair_gems(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ocean_repair_gems(uuid, integer) TO authenticated;

-- ---------- التحديث اللحظي ----------
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.game_settings;
  EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
  END;
END $$;

-- ---------- 4) السفينة الغارقة تبقى غارقة 10 دقائق ----------
-- قبل هذا التعديل كانت الغارقة تتعافى بعد دقيقة واحدة فقط (2% كل دقيقة)، فلا يظهر الغرق ولا احتراق الجزيرة.
-- الآن: إذا وصلت الصحة إلى 0 يبدأ التعافي التلقائي بعد 10 دقائق، أو فوراً عند الإصلاح بالذهب/الجواهر.
-- (نفس المعادلة في src/lib/oceanState.ts → effectiveHp و WRECK_HOLD_MS)
CREATE OR REPLACE FUNCTION public._eff_hp(_s JSONB, _now BIGINT) RETURNS INTEGER LANGUAGE sql IMMUTABLE
AS $$
  SELECT LEAST(
    COALESCE((_s->>'maxHp')::int, 1000),
    GREATEST(0, COALESCE((_s->>'hp')::int, 1000)
      + floor(COALESCE((_s->>'maxHp')::int, 1000) * 0.02 * GREATEST(0,
          _now - COALESCE((_s->>'hpAt')::bigint, _now)
          - CASE WHEN COALESCE((_s->>'hp')::int, 1000) <= 0 THEN 600000 ELSE 0 END
        ) / 60000.0)::int)
  )
$$;
