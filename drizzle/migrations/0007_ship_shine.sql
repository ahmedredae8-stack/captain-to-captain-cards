-- ═══════════════════════════════════════════════════════════════════
-- 0007 — منتج «لمعة السفن» الذكية
--   • 3 منتجات لمعة في المتجر (البحّار / القبطان / الأسطورة)
--   • خانة عتاد جديدة «shine» تتبدل من مخزن العتاد، ويراها كل الزوار
--   • اللمعة تزيد صحة سفنك في المحيط 5% / 10% / 15% (يُحسب على الخادم في ocean_damage)
-- يتطلب تشغيل 0006 قبله. آمن للتشغيل أكثر من مرة.
-- ═══════════════════════════════════════════════════════════════════

-- 1) السماح بفئة وخانة «shine»
ALTER TABLE public.store_items DROP CONSTRAINT IF EXISTS store_items_category_check;
ALTER TABLE public.store_items ADD CONSTRAINT store_items_category_check
  CHECK (category IN ('weapon','armor','crew','net','cooler','gems','shine'));

ALTER TABLE public.player_loadout DROP CONSTRAINT IF EXISTS player_loadout_slot_check;
ALTER TABLE public.player_loadout ADD CONSTRAINT player_loadout_slot_check
  CHECK (slot IN ('weapon','armor','net','cooler','shine'));

-- 2) منتجات اللمعة (power = نسبة الصحة الإضافية)
INSERT INTO public.store_items (id, category, name, price, currency, power, hours, gems, role, sort) VALUES
('shine-sailor','shine','لمعة البحّار',250000,'coin',5,0,0,'shine',51),
('shine-captain','shine','لمعة القبطان',180,'gem',10,0,0,'shine',52),
('shine-legend','shine','لمعة الأسطورة',450,'gem',15,0,0,'shine',53)
ON CONFLICT (id) DO UPDATE SET category = EXCLUDED.category, name = EXCLUDED.name, price = EXCLUDED.price, currency = EXCLUDED.currency,
  power = EXCLUDED.power, hours = EXCLUDED.hours, gems = EXCLUDED.gems, role = EXCLUDED.role, sort = EXCLUDED.sort, hidden = false;

-- 3) الشراء: اللمعة تُشترى مرة واحدة وتتفعل فورًا
CREATE OR REPLACE FUNCTION public.buy_store_item(_item TEXT, _qty INTEGER DEFAULT 1) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); it RECORD; p RECORD; q INTEGER; cost BIGINT; have INTEGER;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT * INTO it FROM public.store_items WHERE id = _item AND NOT hidden;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown_item'; END IF;
  q := CASE WHEN it.category IN ('crew','gems') THEN LEAST(99, GREATEST(1, COALESCE(_qty, 1))) ELSE 1 END;
  cost := it.price::bigint * q;
  SELECT coins, gems INTO p FROM public.players WHERE id = me FOR UPDATE;
  IF it.currency = 'coin' AND p.coins < cost THEN RAISE EXCEPTION 'not_enough_gold'; END IF;
  IF it.currency = 'gem' AND p.gems < cost THEN RAISE EXCEPTION 'not_enough_gems'; END IF;
  IF it.category IN ('weapon','armor','net','cooler','shine') THEN
    SELECT qty INTO have FROM public.player_items WHERE player_id = me AND item_id = _item;
    IF COALESCE(have, 0) > 0 THEN RAISE EXCEPTION 'already_owned'; END IF;
  END IF;
  UPDATE public.players SET
    coins = coins - CASE WHEN it.currency = 'coin' THEN cost ELSE 0 END,
    gems  = gems  - CASE WHEN it.currency = 'gem'  THEN cost ELSE 0 END
              + CASE WHEN it.category = 'gems' THEN it.gems * q ELSE 0 END,
    xp = xp + 5
  WHERE id = me;
  IF it.category <> 'gems' THEN
    INSERT INTO public.player_items (player_id, item_id, qty) VALUES (me, _item, q)
    ON CONFLICT (player_id, item_id) DO UPDATE SET qty = public.player_items.qty + EXCLUDED.qty, updated_at = now();
  END IF;
  -- أول قطعة من كل نوع تُجهَّز تلقائيًا، واللمعة الجديدة تتفعل فورًا (ترقية)
  IF it.category = 'shine' THEN
    INSERT INTO public.player_loadout (player_id, slot, item_id) VALUES (me, 'shine', _item)
    ON CONFLICT (player_id, slot) DO UPDATE SET item_id = EXCLUDED.item_id;
  ELSIF it.category IN ('weapon','armor','net','cooler') THEN
    INSERT INTO public.player_loadout (player_id, slot, item_id) VALUES (me, it.category, _item) ON CONFLICT (player_id, slot) DO NOTHING;
  END IF;
  RETURN jsonb_build_object('item', _item, 'qty', q, 'gems', CASE WHEN it.category = 'gems' THEN it.gems * q ELSE 0 END);
END $$;

-- 4) التفعيل من مخزن العتاد يشمل اللمعة
CREATE OR REPLACE FUNCTION public.equip_gear(_item TEXT) RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); cat TEXT;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT s.category INTO cat FROM public.store_items s JOIN public.player_items pi ON pi.item_id = s.id
   WHERE s.id = _item AND pi.player_id = me AND pi.qty > 0;
  IF cat IS NULL THEN RAISE EXCEPTION 'not_owned'; END IF;
  IF cat NOT IN ('weapon','armor','net','cooler','shine') THEN RAISE EXCEPTION 'not_equippable'; END IF;
  INSERT INTO public.player_loadout (player_id, slot, item_id) VALUES (me, cat, _item)
  ON CONFLICT (player_id, slot) DO UPDATE SET item_id = EXCLUDED.item_id;
  RETURN _item;
END $$;

-- 5) الضرر في المحيط: الدرع يقلل الضرر، واللمعة تزيد التحمّل
CREATE OR REPLACE FUNCTION public.ocean_damage(_attacker UUID, _target UUID, _berth INTEGER, _amount INTEGER DEFAULT 120) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE st RECORD; s JSONB; nowms BIGINT := public._now_ms(); hp INTEGER; dmg INTEGER; newhp INTEGER; armor INTEGER; shine INTEGER;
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
  armor := LEAST(70, public._gear_power(_target, 'armor'));
  -- اللمعة تزيد صحة السفن: +5% / +10% / +15% = الضربة تُقسم على (1 + النسبة)
  shine := LEAST(30, GREATEST(0, public._gear_power(_target, 'shine')));
  dmg := GREATEST(1, round((120 + LEAST(300, public._gear_power(_attacker, 'weapon'))) * (1 - armor / 100.0) * 100.0 / (100 + shine))::int);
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

-- 6) الصلاحيات
DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.buy_store_item(text,integer)', 'public.equip_gear(text)', 'public.ocean_damage(uuid,uuid,integer,integer)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- 7) التحديث اللحظي للعتاد (لو لم يكن مفعّلاً)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.player_loadout;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;

-- تحقق: يجب أن ترى 3 منتجات لمعة و53 منتجًا إجمالاً
SELECT (SELECT count(*) FROM public.store_items WHERE category = 'shine') AS shine_items,
       (SELECT count(*) FROM public.store_items) AS store_items;
