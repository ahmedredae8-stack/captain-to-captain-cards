-- 0012_fixed_catch_and_net_rot.sql
-- 1) السفينة تعود بعدد سمك ثابت ومعروف حسب مستواها (بدل رقم عشوائي):
--      المستوى 1 = 11 · 2 = 14 · 3 = 16 · 4 = 18 · 5 = 20 · 6 = 23 · 7 = 25 · 8 = 27 · 9 = 29 · 10 = 32 · 11 = 34
--    ثم تُضاف مكافأة الطاقم (الحظ) + الشبكة من المتجر كنسبة مئوية (حد أقصى +200%).
-- 2) تعفن السمك داخل السفينة: عمر السمك يبدأ لحظة امتلاء الشبكة (نهاية الرحلة)، لا لحظة الاستلام.
--    طازج 6 ساعات ثم يتعفن تدريجيًا حتى يفسد تمامًا عند 48 ساعة (المبرّد يطيل المدة). اترك السفينة بلا استلام ⇒ يخسر الصيد قيمته.
-- 3) فرق ساعة الهاتف عن الخادم حتى 20 ثانية لا يمنع الاستلام (كان يسبب «السفينة لا ترجع»).
-- آمن للتشغيل أكثر من مرة.

CREATE OR REPLACE FUNCTION public._fish_per_trip(_tier INTEGER) RETURNS INTEGER LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT round(9 * (1 + GREATEST(1, COALESCE(_tier, 1)) * 0.25))::int $$;

REVOKE ALL ON FUNCTION public._fish_per_trip(integer) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.claim_fishing_trip(integer);
CREATE OR REPLACE FUNCTION public.claim_fishing_trip(_berth INTEGER) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); uid UUID := auth.uid(); st RECORD; s JSONB; nowms BIGINT := public._now_ms();
        tier INTEGER; pick TEXT; qty INTEGER; bonus INTEGER; ends BIGINT; caught TIMESTAMPTZ; cooler INTEGER; fresh NUMERIC;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF _berth NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'bad_berth'; END IF;
  SELECT * INTO st FROM public.player_ocean_state WHERE player_id = me FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ocean_not_ready'; END IF;
  s := st.ships->_berth;
  IF s IS NULL OR (s->>'tripEndsAt') IS NULL THEN RAISE EXCEPTION 'no_trip'; END IF;
  ends := (s->>'tripEndsAt')::bigint;
  IF ends > nowms + 20000 THEN RAISE EXCEPTION 'trip_not_finished'; END IF;

  tier := public._ship_tier(st.ship_id);
  SELECT id INTO pick FROM public.fish_catalog WHERE ship_id = st.ship_id;
  IF pick IS NULL THEN
    SELECT id INTO pick FROM public.fish_catalog WHERE ship_id IS NOT NULL AND min_tier <= tier ORDER BY min_tier DESC, sort_order LIMIT 1;
  END IF;
  IF pick IS NULL THEN pick := 'sardine'; END IF;

  bonus := LEAST(200, public._crew_power(me, _berth, 'luck') + public._gear_power(me, 'net'));
  qty := round(public._fish_per_trip(tier) * (1 + bonus / 100.0))::int;

  -- عمر السمك يبدأ عند امتلاء الشبكة
  caught := to_timestamp(LEAST(ends, nowms) / 1000.0);
  cooler := public._gear_power(me, 'cooler');
  fresh := public._fish_quality(caught, cooler);
  IF fresh <= 0 THEN qty := 0; END IF;

  IF qty > 0 THEN
    INSERT INTO public.catches (user_id, fish_id, qty, created_at) VALUES (uid, pick, qty, caught);
  END IF;

  UPDATE public.player_ocean_state
     SET ships = jsonb_set(ships, ARRAY[_berth::text], (s - 'tripEndsAt' - 'tripStartedAt') || jsonb_build_object('state', 'docked', 'at', nowms)), updated_at = now()
   WHERE player_id = me;
  UPDATE public.players SET fish_caught = fish_caught + qty, xp = xp + 20 WHERE id = me;
  PERFORM public._bump_quest(me, 'catch', 1);
  RETURN jsonb_build_array(jsonb_build_object('id', pick, 'qty', qty, 'fresh', round(fresh * 100), 'base', public._fish_per_trip(tier), 'bonus', bonus));
END $$;

REVOKE ALL ON FUNCTION public.claim_fishing_trip(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_fishing_trip(integer) TO authenticated;
