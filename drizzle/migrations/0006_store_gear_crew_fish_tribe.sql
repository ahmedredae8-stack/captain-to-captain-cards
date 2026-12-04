-- =====================================================================
-- 0006_store_gear_crew_fish_tribe.sql — عرش البحار
-- المتجر (50 منتج) + مخزن العتاد + الطاقم والحارس + المستوى 10 
-- + سمكة لكل سفينة + أسعار كل ساعة + التعفن + الهدايا + التنبيهات
-- + عداد الرسائل غير المقروءة + شات القبيلة
--
-- شغّله مرة واحدة: Supabase → SQL Editor → New query → الصق الملف كله → Run
-- يحتاج أن يكون 0005_real_economy.sql مشغّلًا قبله. آمن للتشغيل أكثر من مرة.
-- =====================================================================

DO $$ BEGIN
  IF to_regprocedure('public._my_player()') IS NULL OR to_regclass('public.player_ocean_state') IS NULL THEN
    RAISE EXCEPTION 'شغّل ملف 0005_real_economy.sql أولاً ثم أعد تشغيل هذا الملف';
  END IF;
END $$;

-- ---------- 1) المستوى العاشر في سوق السفن ----------
INSERT INTO public.ship_catalog (id, code, tier, price, upgrade_gems, trip_minutes, max_hp) VALUES
(68,'T10_01',10,50000,50,65,700),
(69,'T10_02',10,50000,50,67,700),
(70,'T10_03',10,50000,50,69,700),
(71,'T10_04',10,50000,50,71,700),
(72,'T10_05',10,50000,50,73,700),
(73,'T10_06',10,50000,50,75,700),
(74,'T10_07',10,50000,50,77,700),
(75,'T10_08',10,50000,50,79,700),
(76,'T10_09',10,50000,50,125,1500)
ON CONFLICT (id) DO UPDATE SET code = EXCLUDED.code, tier = EXCLUDED.tier, price = EXCLUDED.price,
  upgrade_gems = EXCLUDED.upgrade_gems, trip_minutes = EXCLUDED.trip_minutes, max_hp = EXCLUDED.max_hp;

-- إخفاء السفن العشوائية التي ظهرت بعد المستوى 9 (سفن مخصصة قديمة).
-- يحدث في أول تشغيل فقط، فأي سفينة ترفعها من الاستوديو بعد كذا لا تتأثر. الإخفاء قابل للتراجع من الاستوديو.
DO $$ BEGIN
  IF to_regclass('public.store_items') IS NULL THEN
    UPDATE public.players p
       SET owned_ships = ARRAY(SELECT x FROM unnest(p.owned_ships) x WHERE x <= 76)
     WHERE EXISTS (SELECT 1 FROM unnest(p.owned_ships) x WHERE x > 76);
    UPDATE public.players SET active_fleet = ARRAY[1,1,1] WHERE active_fleet IS NOT NULL AND active_fleet[1] > 76;
    UPDATE public.player_ocean_state SET ship_id = 1 WHERE ship_id > 76;
    UPDATE public.ship_overrides SET hidden = true WHERE product_id LIKE 'custom-ship-%';
  END IF;
END $$;

-- ---------- 2) سمكة واحدة لكل سفينة ----------
ALTER TABLE public.fish_catalog ADD COLUMN IF NOT EXISTS ship_id INTEGER;
ALTER TABLE public.fish_catalog ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 999;
ALTER TABLE public.fish_catalog ADD COLUMN IF NOT EXISTS name_ar TEXT;
INSERT INTO public.fish_catalog (id, base_price, min_tier, weight, ship_id, sort_order, name_ar) VALUES
('fish_t01_01',10,1,10,1,1,'سردين'),
('fish_t02_01',18,2,10,11,2,'قاروص'),
('fish_t03_01',30,3,10,18,3,'هامور'),
('fish_t04_01',50,4,10,25,4,'جمبري ملكي'),
('fish_t05_01',80,5,10,32,5,'أخطبوط عملاق'),
('fish_t06_01',125,6,10,39,6,'قرش الشعاب'),
('fish_t07_01',190,7,10,46,7,'أنقليس كهربائي'),
('fish_t08_01',280,8,10,53,8,'تنين البحر الأزرق'),
('fish_t09_01',400,9,10,60,9,'سمكة البلور'),
('fish_t10_01',560,10,10,68,10,'قرش العاصفة'),
('fish_t01_02',11,1,10,2,11,'أنشوجة'),
('fish_t02_02',19,2,10,12,12,'دنيس'),
('fish_t03_02',32,3,10,19,13,'سلمون'),
('fish_t04_02',54,4,10,26,14,'كابوريا زرقاء'),
('fish_t05_02',86,5,10,33,15,'سمكة الشمس'),
('fish_t06_02',135,6,10,40,16,'قرش المطرقة'),
('fish_t07_02',205,7,10,47,17,'سمكة الفانوس'),
('fish_t08_02',302,8,10,54,18,'قنديل البرق'),
('fish_t09_02',432,9,10,61,19,'محار اللؤلؤ الأسود'),
('fish_t10_02',605,10,10,69,20,'سمكة الياقوت'),
('fish_t01_03',12,1,10,3,21,'بلطي'),
('fish_t02_03',21,2,10,13,22,'بربوني'),
('fish_t03_03',35,3,10,20,23,'تراوت'),
('fish_t04_03',58,4,10,27,24,'حبار'),
('fish_t05_03',93,5,10,34,25,'راي لاسع'),
('fish_t06_03',145,6,10,41,26,'قرش النمر'),
('fish_t07_03',220,7,10,48,27,'حبار عملاق'),
('fish_t08_03',325,8,10,55,28,'كراكن الأعماق'),
('fish_t09_03',464,9,10,62,29,'سمكة التنين الذهبية'),
('fish_t10_03',650,10,10,70,30,'سمكة الزمرد'),
('fish_t01_04',12,1,10,4,31,'بوري'),
('fish_t02_04',22,2,10,14,32,'موسى'),
('fish_t03_04',37,3,10,21,33,'قد'),
('fish_t04_04',62,4,10,28,34,'تونة صفراء'),
('fish_t05_04',99,5,10,35,35,'سمكة الببغاء'),
('fish_t06_04',155,6,10,42,36,'سلحفاة خضراء'),
('fish_t07_04',236,7,10,49,37,'قرش أبيض كبير'),
('fish_t08_04',347,8,10,56,38,'سمكة اللهب النارية'),
('fish_t09_04',496,9,10,63,39,'حوت المحيط الملكي'),
('fish_t10_04',694,10,10,71,40,'حوت السماء'),
('fish_t01_05',13,1,10,5,41,'ماكريل'),
('fish_t02_05',24,2,10,15,42,'حريد'),
('fish_t03_05',40,3,10,22,43,'هلبوت'),
('fish_t04_05',66,4,10,29,44,'باراكودا'),
('fish_t05_05',106,5,10,36,45,'سمكة المهرج'),
('fish_t06_05',165,6,10,43,46,'دولفين فضي'),
('fish_t07_05',251,7,10,50,47,'مانتا عملاقة'),
('fish_t08_05',370,8,10,57,48,'حوت الجليد'),
('fish_t09_05',528,9,10,64,49,'ليفياثان الصغير'),
('fish_t10_05',739,10,10,72,50,'كراكن الإمبراطور'),
('fish_t01_06',14,1,10,6,51,'رنجة'),
('fish_t02_06',25,2,10,16,52,'سيجان'),
('fish_t03_06',42,3,10,23,53,'سلطان إبراهيم'),
('fish_t04_06',70,4,10,30,54,'أبو سيف'),
('fish_t05_06',112,5,10,37,55,'سمكة الأسد'),
('fish_t06_06',175,6,10,44,56,'حوت العنبر الصغير'),
('fish_t07_06',266,7,10,51,57,'كركند ذهبي'),
('fish_t08_06',392,8,10,58,58,'ثعبان الأعماق'),
('fish_t09_06',560,9,10,65,59,'سمكة النجم الساقط'),
('fish_t10_06',784,10,10,73,60,'سمكة العرش'),
('fish_t01_07',15,1,10,7,61,'سكمبري'),
('fish_t02_07',43,2,10,17,62,'لوت'),
('fish_t03_07',71,3,10,24,63,'مارلين أزرق'),
('fish_t04_07',118,4,10,31,64,'ثعبان البحر'),
('fish_t05_07',189,5,10,38,65,'سمكة القمر'),
('fish_t06_07',296,6,10,45,66,'سمكة الشبح'),
('fish_t07_07',450,7,10,52,67,'حورية الظلام'),
('fish_t08_07',663,8,10,59,68,'تنين المرجان'),
('fish_t09_07',592,9,10,66,69,'أفعى بوسيدون'),
('fish_t10_07',829,10,10,74,70,'ليفياثان الأسطوري'),
('fish_t01_08',16,1,10,8,71,'مرجان'),
('fish_t09_08',998,9,10,67,72,'تاج بوسيدون'),
('fish_t10_08',874,10,10,75,73,'فينيق البحار'),
('fish_t01_09',16,1,10,9,74,'شعور'),
('fish_t10_09',1469,10,10,76,75,'قلب المحيط'),
('fish_t01_10',28,1,10,10,76,'كنعد')
ON CONFLICT (id) DO UPDATE SET base_price = EXCLUDED.base_price, min_tier = EXCLUDED.min_tier, weight = EXCLUDED.weight,
  ship_id = EXCLUDED.ship_id, sort_order = EXCLUDED.sort_order, name_ar = EXCLUDED.name_ar;
-- الأسماك القديمة تبقى قابلة للبيع لمن يملكها، لكنها لم تعد تُصطاد
UPDATE public.fish_catalog SET ship_id = NULL WHERE id IN ('sardine','mackerel','tuna','swordfish','turtle','pearl');
CREATE UNIQUE INDEX IF NOT EXISTS fish_catalog_ship_uidx ON public.fish_catalog (ship_id) WHERE ship_id IS NOT NULL;

-- ---------- 3) أسعار السمك: تتغير كل ساعة صعودًا أو هبوطًا بين حدود ----------
CREATE TABLE IF NOT EXISTS public.fish_price_hours (
  fish_id TEXT NOT NULL REFERENCES public.fish_catalog(id) ON DELETE CASCADE,
  hour TIMESTAMPTZ NOT NULL,
  price NUMERIC(12,1) NOT NULL,
  PRIMARY KEY (fish_id, hour)
);
ALTER TABLE public.fish_price_hours ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fish_price_hours_read ON public.fish_price_hours;
CREATE POLICY fish_price_hours_read ON public.fish_price_hours FOR SELECT TO authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.fish_price_hours FROM anon, authenticated;
GRANT SELECT ON public.fish_price_hours TO authenticated;

-- يولّد سعر كل ساعة ناقصة: السعر السابق ± حتى 15%، محصور بين 55% و170% من السعر الأساسي
CREATE OR REPLACE FUNCTION public._ensure_fish_prices() RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE cur TIMESTAMPTZ := date_trunc('hour', now()); f RECORD; last_hour TIMESTAMPTZ; last_price NUMERIC; h TIMESTAMPTZ; p NUMERIC;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.fish_catalog fc WHERE NOT EXISTS (
       SELECT 1 FROM public.fish_price_hours x WHERE x.fish_id = fc.id AND x.hour = cur)) THEN
    RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('tos_fish_prices'));
  FOR f IN SELECT id, base_price FROM public.fish_catalog LOOP
    SELECT hour, price INTO last_hour, last_price FROM public.fish_price_hours WHERE fish_id = f.id ORDER BY hour DESC LIMIT 1;
    IF last_hour IS NULL OR last_hour < cur - interval '24 hours' THEN
      last_hour := cur - interval '12 hours';
      last_price := f.base_price;
    END IF;
    h := last_hour + interval '1 hour';
    WHILE h <= cur LOOP
      p := last_price * (1 + (random() * 0.30 - 0.15));
      p := round(LEAST(f.base_price * 1.7, GREATEST(f.base_price * 0.55, p)), 1);
      INSERT INTO public.fish_price_hours (fish_id, hour, price) VALUES (f.id, h, p) ON CONFLICT DO NOTHING;
      last_price := p;
      h := h + interval '1 hour';
    END LOOP;
  END LOOP;
  DELETE FROM public.fish_price_hours WHERE hour < cur - interval '3 days';
END $$;

CREATE OR REPLACE FUNCTION public._fish_price(_fish TEXT, _at TIMESTAMPTZ) RETURNS NUMERIC LANGUAGE sql STABLE SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT price FROM public.fish_price_hours WHERE fish_id = _fish AND hour = date_trunc('hour', _at)),
    (SELECT base_price::numeric FROM public.fish_catalog WHERE id = _fish))
$$;

DROP FUNCTION IF EXISTS public.fish_market_prices();
CREATE OR REPLACE FUNCTION public.fish_market_prices() RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE out JSONB;
BEGIN
  PERFORM public._ensure_fish_prices();
  SELECT jsonb_object_agg(f.id, jsonb_build_object(
    'now', public._fish_price(f.id, now()),
    'base', f.base_price,
    'history', COALESCE((SELECT jsonb_agg(jsonb_build_object('at', x.hour, 'price', x.price) ORDER BY x.hour)
                FROM public.fish_price_hours x WHERE x.fish_id = f.id AND x.hour > date_trunc('hour', now()) - interval '12 hours'), '[]'::jsonb)))
  INTO out FROM public.fish_catalog f;
  RETURN COALESCE(out, '{}'::jsonb) || jsonb_build_object('_next_change_at', date_trunc('hour', now()) + interval '1 hour');
END $$;

-- ---------- 4) المتجر: 50 منتج غير السفن ----------
CREATE TABLE IF NOT EXISTS public.store_items (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('weapon','armor','crew','net','cooler','gems')),
  name TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  currency TEXT NOT NULL CHECK (currency IN ('coin','gem')),
  power INTEGER NOT NULL DEFAULT 0,
  hours INTEGER NOT NULL DEFAULT 0,
  gems INTEGER NOT NULL DEFAULT 0,
  role TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  hidden BOOLEAN NOT NULL DEFAULT false
);
ALTER TABLE public.store_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS store_items_read ON public.store_items;
CREATE POLICY store_items_read ON public.store_items FOR SELECT TO anon, authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.store_items FROM anon, authenticated;
GRANT SELECT ON public.store_items TO anon, authenticated;
INSERT INTO public.store_items (id, category, name, price, currency, power, hours, gems, role, sort) VALUES
('weapon-harpoon','weapon','رمح الصيد',2000,'coin',15,0,0,'weapon',1),
('weapon-cannon','weapon','مدفع بحري',6000,'coin',30,0,0,'weapon',2),
('weapon-shrapnel','weapon','قذيفة متشظية',12000,'coin',45,0,0,'weapon',3),
('weapon-mortar','weapon','هاون الأعماق',18000,'coin',60,0,0,'weapon',4),
('weapon-missile','weapon','صاروخ موجه',28000,'coin',80,0,0,'weapon',5),
('weapon-fire_barrel','weapon','برميل ناري',40000,'coin',100,0,0,'weapon',6),
('weapon-frost_shell','weapon','قذيفة جليدية',60000,'coin',120,0,0,'weapon',7),
('weapon-twin_cannon','weapon','مدفع مزدوج',90000,'coin',140,0,0,'weapon',8),
('weapon-torpedo','weapon','طوربيد مدمر',90,'gem',170,0,0,'weapon',9),
('weapon-vip_missile','weapon','صاروخ VIP',150,'gem',200,0,0,'weapon',10),
('weapon-dragon_cannon','weapon','مدفع التنين',250,'gem',240,0,0,'weapon',11),
('weapon-nuke','weapon','قنبلة ذرية',450,'gem',300,0,0,'weapon',12),
('armor-wood','armor','درع خشبي',3000,'coin',8,0,0,'armor',13),
('armor-leather','armor','درع جلدي',8000,'coin',12,0,0,'armor',14),
('armor-iron','armor','درع حديدي',15000,'coin',18,0,0,'armor',15),
('armor-bronze','armor','درع برونزي',30000,'coin',24,0,0,'armor',16),
('armor-steel','armor','درع فولاذي',60000,'coin',30,0,0,'armor',17),
('armor-gold','armor','درع ذهبي',120000,'coin',36,0,0,'armor',18),
('armor-ice','armor','درع الجليد',80,'gem',42,0,0,'armor',19),
('armor-flame','armor','درع اللهب',140,'gem',48,0,0,'armor',20),
('armor-storm','armor','درع البرق',220,'gem',55,0,0,'armor',21),
('armor-royal','armor','الحاجز الملكي',400,'gem',65,0,0,'armor',22),
('crew-sailor','crew','بحار',1500,'coin',10,5,0,'speed',23),
('crew-navigator','crew','ملّاح',6000,'coin',20,6,0,'speed',24),
('crew-luck','crew','حظ',4000,'coin',15,5,0,'luck',25),
('crew-guide','crew','مرشد',9000,'coin',25,8,0,'luck',26),
('crew-fisher-master','crew','شيخ الصيادين',45,'gem',40,8,0,'luck',27),
('crew-thief','crew','لص',18000,'coin',50,4,0,'thief',28),
('crew-guard','crew','حارس',25000,'coin',100,12,0,'guard',29),
('crew-guard-elite','crew','حارس النخبة',90,'gem',100,24,0,'guard',30),
('crew-fix-s','crew','مصلح صغير',2000,'coin',25,0,0,'repair',31),
('crew-fix-m','crew','مصلح متوسط',7500,'coin',50,0,0,'repair',32),
('crew-fix-l','crew','مصلح كبير',25000,'coin',80,0,0,'repair',33),
('crew-fix-legend','crew','مصلح أسطوري',150,'gem',100,0,0,'repair',34),
('net-cotton','net','شبكة قطن',8000,'coin',10,0,0,'net',35),
('net-nylon','net','شبكة نايلون',30000,'coin',20,0,0,'net',36),
('net-steel','net','شبكة فولاذية',90000,'coin',35,0,0,'net',37),
('net-golden','net','شبكة ذهبية',120,'gem',50,0,0,'net',38),
('net-poseidon','net','شبكة بوسيدون',300,'gem',80,0,0,'net',39),
('cooler-icebox','cooler','صندوق ثلج',10000,'coin',50,0,0,'cooler',40),
('cooler-wood','cooler','مبرّد خشبي',40000,'coin',100,0,0,'cooler',41),
('cooler-fridge','cooler','ثلاجة السفينة',90,'gem',200,0,0,'cooler',42),
('cooler-royal','cooler','غرفة تجميد ملكية',250,'gem',400,0,0,'cooler',43),
('gems-10','gems','10 جوهرة',25000,'coin',0,0,10,'gems',44),
('gems-30','gems','30 جوهرة',70000,'coin',0,0,30,'gems',45),
('gems-75','gems','75 جوهرة',170000,'coin',0,0,75,'gems',46),
('gems-150','gems','150 جوهرة',320000,'coin',0,0,150,'gems',47),
('gems-400','gems','400 جوهرة',800000,'coin',0,0,400,'gems',48),
('gems-1000','gems','1,000 جوهرة',1900000,'coin',0,0,1000,'gems',49),
('gems-2500','gems','2,500 جوهرة',4500000,'coin',0,0,2500,'gems',50)
ON CONFLICT (id) DO UPDATE SET category = EXCLUDED.category, name = EXCLUDED.name, price = EXCLUDED.price, currency = EXCLUDED.currency,
  power = EXCLUDED.power, hours = EXCLUDED.hours, gems = EXCLUDED.gems, role = EXCLUDED.role, sort = EXCLUDED.sort;

-- ما يملكه اللاعب من المتجر (كل شيء ما عدا السفن)
CREATE TABLE IF NOT EXISTS public.player_items (
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES public.store_items(id) ON DELETE CASCADE,
  qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, item_id)
);
ALTER TABLE public.player_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS player_items_read_own ON public.player_items;
CREATE POLICY player_items_read_own ON public.player_items FOR SELECT TO authenticated USING (public.owns_player(player_id));
REVOKE INSERT, UPDATE, DELETE ON public.player_items FROM anon, authenticated;
GRANT SELECT ON public.player_items TO authenticated;

-- العتاد النشط: سلاح واحد، درع واحد، شبكة واحدة، مبرّد واحد
CREATE TABLE IF NOT EXISTS public.player_loadout (
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK (slot IN ('weapon','armor','net','cooler')),
  item_id TEXT NOT NULL REFERENCES public.store_items(id) ON DELETE CASCADE,
  PRIMARY KEY (player_id, slot)
);
ALTER TABLE public.player_loadout ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS player_loadout_read ON public.player_loadout;
CREATE POLICY player_loadout_read ON public.player_loadout FOR SELECT TO authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.player_loadout FROM anon, authenticated;
GRANT SELECT ON public.player_loadout TO authenticated;

-- الطاقم المفعّل على رصيف سفينة (في محيطك أو محيط صديق)
CREATE TABLE IF NOT EXISTS public.crew_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id TEXT NOT NULL REFERENCES public.store_items(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  power INTEGER NOT NULL DEFAULT 0,
  owner_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  target_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  berth INTEGER NOT NULL CHECK (berth BETWEEN 0 AND 2),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS crew_assignments_target_idx ON public.crew_assignments (target_id, berth, expires_at);
ALTER TABLE public.crew_assignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_assignments_read ON public.crew_assignments;
CREATE POLICY crew_assignments_read ON public.crew_assignments FOR SELECT TO authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.crew_assignments FROM anon, authenticated;
GRANT SELECT ON public.crew_assignments TO authenticated;

CREATE OR REPLACE FUNCTION public._crew_power(_target UUID, _berth INTEGER, _role TEXT) RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT COALESCE(max(power), 0)::int FROM public.crew_assignments
      WHERE target_id = _target AND role = _role AND expires_at > now() AND (_berth IS NULL OR berth = _berth) $$;

CREATE OR REPLACE FUNCTION public._gear_power(_player UUID, _slot TEXT) RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT COALESCE((SELECT s.power FROM public.player_loadout l JOIN public.store_items s ON s.id = l.item_id
      WHERE l.player_id = _player AND l.slot = _slot), 0)::int $$;

-- ---------- 5) التنبيهات: أنواع جديدة (هدية، حارس صدّ سرقة، طاقم وصلك) ----------
ALTER TABLE public.ocean_events ADD COLUMN IF NOT EXISTS meta TEXT;
ALTER TABLE public.ocean_events DROP CONSTRAINT IF EXISTS ocean_events_kind_check;
ALTER TABLE public.ocean_events ADD CONSTRAINT ocean_events_kind_check
  CHECK (kind IN ('attack','sunk','plunder','support','duel_win','duel_loss','gift','guard_block','crew_sent','crew_repair'));

-- ---------- 6) دوال المتجر والعتاد ----------
DROP FUNCTION IF EXISTS public.buy_store_item(text, integer);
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
  IF it.category IN ('weapon','armor','net','cooler') THEN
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
  -- أول قطعة من كل نوع تُجهَّز تلقائيًا
  IF it.category IN ('weapon','armor','net','cooler') THEN
    INSERT INTO public.player_loadout (player_id, slot, item_id) VALUES (me, it.category, _item) ON CONFLICT (player_id, slot) DO NOTHING;
  END IF;
  RETURN jsonb_build_object('item', _item, 'qty', q, 'gems', CASE WHEN it.category = 'gems' THEN it.gems * q ELSE 0 END);
END $$;

DROP FUNCTION IF EXISTS public.equip_gear(text);
CREATE OR REPLACE FUNCTION public.equip_gear(_item TEXT) RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); cat TEXT;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT s.category INTO cat FROM public.store_items s JOIN public.player_items pi ON pi.item_id = s.id
   WHERE s.id = _item AND pi.player_id = me AND pi.qty > 0;
  IF cat IS NULL THEN RAISE EXCEPTION 'not_owned'; END IF;
  IF cat NOT IN ('weapon','armor','net','cooler') THEN RAISE EXCEPTION 'not_equippable'; END IF;
  INSERT INTO public.player_loadout (player_id, slot, item_id) VALUES (me, cat, _item)
  ON CONFLICT (player_id, slot) DO UPDATE SET item_id = EXCLUDED.item_id;
  RETURN _item;
END $$;

DROP FUNCTION IF EXISTS public.unequip_gear(text);
CREATE OR REPLACE FUNCTION public.unequip_gear(_slot TEXT) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  DELETE FROM public.player_loadout WHERE player_id = me AND slot = _slot;
END $$;

-- تفعيل طاقم على رصيف: لسفنك، أو حارس/مصلح لسفن قبطان آخر
DROP FUNCTION IF EXISTS public.hire_crew(text, uuid, integer);
CREATE OR REPLACE FUNCTION public.hire_crew(_item TEXT, _target UUID, _berth INTEGER) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); it RECORD; have INTEGER; s JSONB; nowms BIGINT := public._now_ms(); hp INTEGER; mx INTEGER; newhp INTEGER; ends TIMESTAMPTZ; cur RECORD;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF _berth NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'bad_berth'; END IF;
  SELECT * INTO it FROM public.store_items WHERE id = _item AND category = 'crew';
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown_item'; END IF;
  _target := COALESCE(_target, me);
  IF _target <> me AND it.role NOT IN ('guard','repair') THEN RAISE EXCEPTION 'crew_self_only'; END IF;
  SELECT qty INTO have FROM public.player_items WHERE player_id = me AND item_id = _item FOR UPDATE;
  IF COALESCE(have, 0) < 1 THEN RAISE EXCEPTION 'no_crew'; END IF;
  SELECT ships->_berth INTO s FROM public.player_ocean_state WHERE player_id = _target FOR UPDATE;
  IF s IS NULL THEN
    IF _target = me THEN RAISE EXCEPTION 'ocean_not_ready'; ELSE RAISE EXCEPTION 'target_ocean_not_ready'; END IF;
  END IF;

  IF it.role = 'repair' THEN
    hp := public._eff_hp(s, nowms); mx := COALESCE((s->>'maxHp')::int, 1000);
    IF hp >= mx THEN RAISE EXCEPTION 'ship_full_hp'; END IF;
    newhp := LEAST(mx, hp + ceil((mx - hp) * it.power / 100.0)::int);
    UPDATE public.player_ocean_state
       SET ships = jsonb_set(ships, ARRAY[_berth::text], s || jsonb_build_object('hp', newhp, 'hpAt', nowms, 'repairedAt', nowms)), updated_at = now()
     WHERE player_id = _target;
    UPDATE public.player_items SET qty = qty - 1, updated_at = now() WHERE player_id = me AND item_id = _item;
    IF _target <> me THEN
      INSERT INTO public.ocean_events (target_id, actor_id, kind, berth, amount, meta) VALUES (_target, me, 'crew_repair', _berth, newhp - hp, it.name);
    END IF;
    RETURN jsonb_build_object('role', 'repair', 'hp', newhp, 'healed', newhp - hp);
  END IF;

  -- نفس الطاقم على نفس الرصيف: تمديد المدة بدل التكرار
  SELECT * INTO cur FROM public.crew_assignments
   WHERE target_id = _target AND berth = _berth AND role = it.role AND expires_at > now()
   ORDER BY expires_at DESC LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    ends := cur.expires_at + make_interval(hours => it.hours);
    UPDATE public.crew_assignments SET expires_at = ends, power = GREATEST(cur.power, it.power), item_id = it.id WHERE id = cur.id;
  ELSE
    ends := now() + make_interval(hours => it.hours);
    INSERT INTO public.crew_assignments (item_id, role, power, owner_id, target_id, berth, expires_at)
    VALUES (it.id, it.role, it.power, me, _target, _berth, ends);
  END IF;
  DELETE FROM public.crew_assignments WHERE target_id = _target AND expires_at < now() - interval '1 day';
  UPDATE public.player_items SET qty = qty - 1, updated_at = now() WHERE player_id = me AND item_id = _item;
  IF _target <> me THEN
    INSERT INTO public.ocean_events (target_id, actor_id, kind, berth, amount, meta) VALUES (_target, me, 'crew_sent', _berth, it.hours, it.name);
  END IF;
  RETURN jsonb_build_object('role', it.role, 'expires_at', ends);
END $$;

-- ---------- 7) الهدايا ----------
CREATE TABLE IF NOT EXISTS public.gift_log (
  sender_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  target_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gift_log_sender_idx ON public.gift_log (sender_id, at DESC);
ALTER TABLE public.gift_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gift_log FROM anon, authenticated;

DROP FUNCTION IF EXISTS public.send_gift(uuid, integer);
CREATE OR REPLACE FUNCTION public.send_gift(_target UUID, _amount INTEGER) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); wallet BIGINT;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF _target IS NULL OR _target = me THEN RAISE EXCEPTION 'cannot_gift_self'; END IF;
  IF _amount NOT IN (1000, 5000, 10000, 50000) THEN RAISE EXCEPTION 'bad_qty'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.players WHERE id = _target) THEN RAISE EXCEPTION 'unknown_player'; END IF;
  IF (SELECT count(*) FROM public.gift_log WHERE sender_id = me AND at > now() - interval '1 day') >= 5 THEN RAISE EXCEPTION 'gift_limit'; END IF;
  SELECT coins INTO wallet FROM public.players WHERE id = me FOR UPDATE;
  IF wallet < _amount THEN RAISE EXCEPTION 'not_enough_gold'; END IF;
  UPDATE public.players SET coins = coins - _amount WHERE id = me;
  UPDATE public.players SET coins = coins + _amount WHERE id = _target;
  INSERT INTO public.gift_log (sender_id, target_id, amount) VALUES (me, _target, _amount);
  INSERT INTO public.ocean_events (target_id, actor_id, kind, amount, meta) VALUES (_target, me, 'gift', _amount, 'gold');
  RETURN _amount;
END $$;

-- ---------- 8) الصيد: سمكة السفينة + الطاقم + الشبكة ----------
DROP FUNCTION IF EXISTS public.start_fishing_trip(integer);
CREATE OR REPLACE FUNCTION public.start_fishing_trip(_berth INTEGER) RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); st RECORD; s JSONB; nowms BIGINT := public._now_ms(); ends BIGINT; speed INTEGER;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF _berth NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'bad_berth'; END IF;
  SELECT * INTO st FROM public.player_ocean_state WHERE player_id = me FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ocean_not_ready'; END IF;
  s := st.ships->_berth;
  IF (s->>'tripEndsAt') IS NOT NULL THEN RETURN (s->>'tripEndsAt')::bigint; END IF;
  IF public._eff_hp(s, nowms) <= 0 THEN RAISE EXCEPTION 'ship_wrecked'; END IF;
  speed := LEAST(50, public._crew_power(me, _berth, 'speed'));
  ends := nowms + round(public._ship_trip_minutes(st.ship_id) * 60000 * (1 - speed / 100.0))::bigint;
  UPDATE public.player_ocean_state
     SET ships = jsonb_set(ships, ARRAY[_berth::text], s || jsonb_build_object('state', 'sailingOut', 'at', nowms, 'tripStartedAt', nowms, 'tripEndsAt', ends)), updated_at = now()
   WHERE player_id = me;
  RETURN ends;
END $$;

DROP FUNCTION IF EXISTS public.claim_fishing_trip(integer);
CREATE OR REPLACE FUNCTION public.claim_fishing_trip(_berth INTEGER) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); uid UUID := auth.uid(); st RECORD; s JSONB; nowms BIGINT := public._now_ms();
        tier INTEGER; pick TEXT; qty INTEGER; bonus INTEGER;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT * INTO st FROM public.player_ocean_state WHERE player_id = me FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ocean_not_ready'; END IF;
  s := st.ships->_berth;
  IF s IS NULL OR (s->>'tripEndsAt') IS NULL THEN RAISE EXCEPTION 'no_trip'; END IF;
  IF (s->>'tripEndsAt')::bigint > nowms THEN RAISE EXCEPTION 'trip_not_finished'; END IF;
  tier := public._ship_tier(st.ship_id);
  SELECT id INTO pick FROM public.fish_catalog WHERE ship_id = st.ship_id;
  IF pick IS NULL THEN
    SELECT id INTO pick FROM public.fish_catalog WHERE ship_id IS NOT NULL AND min_tier <= tier ORDER BY min_tier DESC, sort_order LIMIT 1;
  END IF;
  IF pick IS NULL THEN pick := 'sardine'; END IF;
  bonus := LEAST(200, public._crew_power(me, _berth, 'luck') + public._gear_power(me, 'net'));
  qty := ceil((4 + random() * 6) * (1 + tier * 0.25) * (1 + bonus / 100.0))::int;
  INSERT INTO public.catches (user_id, fish_id, qty) VALUES (uid, pick, qty);
  UPDATE public.player_ocean_state
     SET ships = jsonb_set(ships, ARRAY[_berth::text], (s - 'tripEndsAt' - 'tripStartedAt') || jsonb_build_object('state', 'docked', 'at', nowms)), updated_at = now()
   WHERE player_id = me;
  UPDATE public.players SET fish_caught = fish_caught + qty, xp = xp + 20 WHERE id = me;
  PERFORM public._bump_quest(me, 'catch', 1);
  RETURN jsonb_build_array(jsonb_build_object('id', pick, 'qty', qty));
END $$;

-- ---------- 9) التعفن: 100% أول 6 ساعات ثم ينزل حتى يتعفن تمامًا عند 48 ساعة (المبرّد يطيل المدة) ----------
CREATE OR REPLACE FUNCTION public._fish_quality(_caught TIMESTAMPTZ, _cooler INTEGER) RETURNS NUMERIC LANGUAGE sql IMMUTABLE
AS $$
  SELECT GREATEST(0, LEAST(1,
    1 - GREATEST(0, extract(epoch FROM (now() - _caught)) / 3600.0 / (1 + _cooler / 100.0) - 6) / 42.0))::numeric
$$;

DROP FUNCTION IF EXISTS public.my_fish_stock();
CREATE OR REPLACE FUNCTION public.my_fish_stock() RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); uid UUID := auth.uid(); cooler INTEGER; rotten INTEGER; out JSONB;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  cooler := public._gear_power(me, 'cooler');
  WITH gone AS (
    DELETE FROM public.catches WHERE user_id = uid AND public._fish_quality(created_at, cooler) <= 0 RETURNING qty
  ) SELECT COALESCE(sum(qty), 0) INTO rotten FROM gone;
  SELECT COALESCE(jsonb_object_agg(fish_id, jsonb_build_object('qty', q, 'quality', round(wq * 100), 'oldest', oldest)), '{}'::jsonb) INTO out
  FROM (
    SELECT fish_id, sum(qty) AS q, sum(qty * public._fish_quality(created_at, cooler)) / NULLIF(sum(qty), 0) AS wq, min(created_at) AS oldest
    FROM public.catches WHERE user_id = uid GROUP BY fish_id
  ) t;
  RETURN jsonb_build_object('stock', out, 'rotten', rotten, 'cooler', cooler);
END $$;

-- بيع ذري: الأقدم أولاً، والسعر × نسبة الطزاجة لكل دفعة
DROP FUNCTION IF EXISTS public.sell_fish(text, integer);
CREATE OR REPLACE FUNCTION public.sell_fish(_fish_id TEXT, _qty INTEGER) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); uid UUID := auth.uid(); have INTEGER; price NUMERIC; gain NUMERIC := 0; left_qty INTEGER; r RECORD; take INTEGER; cooler INTEGER; ql NUMERIC;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF _qty IS NULL OR _qty <= 0 THEN RAISE EXCEPTION 'bad_qty'; END IF;
  PERFORM public._ensure_fish_prices();
  price := public._fish_price(_fish_id, now());
  IF price IS NULL THEN RAISE EXCEPTION 'unknown_fish'; END IF;
  cooler := public._gear_power(me, 'cooler');
  DELETE FROM public.catches WHERE user_id = uid AND fish_id = _fish_id AND public._fish_quality(created_at, cooler) <= 0;
  SELECT COALESCE(sum(qty), 0) INTO have FROM public.catches WHERE user_id = uid AND fish_id = _fish_id;
  IF have < _qty THEN RAISE EXCEPTION 'not_enough_fish'; END IF;
  left_qty := _qty;
  FOR r IN SELECT id, qty, created_at FROM public.catches WHERE user_id = uid AND fish_id = _fish_id ORDER BY created_at ASC FOR UPDATE LOOP
    EXIT WHEN left_qty <= 0;
    take := LEAST(left_qty, r.qty);
    ql := public._fish_quality(r.created_at, cooler);
    gain := gain + take * price * ql;
    IF take = r.qty THEN DELETE FROM public.catches WHERE id = r.id;
    ELSE UPDATE public.catches SET qty = qty - take WHERE id = r.id; END IF;
    left_qty := left_qty - take;
  END LOOP;
  UPDATE public.players SET coins = coins + round(gain)::bigint, xp = xp + 10 WHERE id = me;
  PERFORM public._bump_quest(me, 'sell', 1);
  RETURN jsonb_build_object('gain', round(gain)::bigint, 'price', price);
END $$;

-- ---------- 10) القتال في المحيط: السلاح يزيد الضرر والدرع يقلله ----------
DROP FUNCTION IF EXISTS public.ocean_damage(uuid, uuid, integer, integer);
CREATE OR REPLACE FUNCTION public.ocean_damage(_attacker UUID, _target UUID, _berth INTEGER, _amount INTEGER DEFAULT 120) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE st RECORD; s JSONB; nowms BIGINT := public._now_ms(); hp INTEGER; dmg INTEGER; newhp INTEGER; armor INTEGER;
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
  dmg := GREATEST(1, round((120 + LEAST(300, public._gear_power(_attacker, 'weapon'))) * (1 - armor / 100.0))::int);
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

-- النهب: الحارس يمنعه تمامًا (يرجع -1 ويصلك تنبيه)، واللص يزيد الغنيمة
DROP FUNCTION IF EXISTS public.ocean_plunder(uuid, uuid, integer);
CREATE OR REPLACE FUNCTION public.ocean_plunder(_attacker UUID, _target UUID, _berth INTEGER) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE s JSONB; loot BIGINT; thief INTEGER;
BEGIN
  PERFORM public._require_owner(_attacker);
  IF _attacker = _target THEN RAISE EXCEPTION 'cannot_plunder_self'; END IF;
  IF _berth NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'bad_berth'; END IF;
  SELECT ships->_berth INTO s FROM public.player_ocean_state WHERE player_id = _target;
  IF s IS NULL THEN RAISE EXCEPTION 'target_ocean_not_ready'; END IF;
  IF public._eff_hp(s, public._now_ms()) > 0 THEN RAISE EXCEPTION 'ship_not_sunk'; END IF;
  IF public._crew_power(_target, _berth, 'guard') > 0 THEN
    IF public._cooldown_ok(_attacker, _target, 'guard_block', interval '30 seconds') THEN
      INSERT INTO public.ocean_events (target_id, actor_id, kind, berth, amount) VALUES (_target, _attacker, 'guard_block', _berth, 0);
    END IF;
    RETURN -1;
  END IF;
  IF NOT public._cooldown_ok(_attacker, _target, 'plunder', interval '30 minutes') THEN RAISE EXCEPTION 'cooldown'; END IF;
  thief := LEAST(100, public._crew_power(_attacker, NULL, 'thief'));
  SELECT LEAST(5000 * (1 + thief / 100.0), floor(coins * 0.03 * (1 + thief / 100.0)))::bigint INTO loot FROM public.players WHERE id = _target FOR UPDATE;
  IF loot <= 0 THEN RETURN 0; END IF;
  UPDATE public.players SET coins = coins - loot WHERE id = _target;
  UPDATE public.players SET coins = coins + loot, xp = xp + 15 WHERE id = _attacker;
  INSERT INTO public.ocean_events (target_id, actor_id, kind, berth, amount) VALUES (_target, _attacker, 'plunder', _berth, loot);
  RETURN loot::int;
END $$;

-- ---------- 11) الرسائل غير المقروءة ----------
DO $$
BEGIN
  -- أول مرة فقط: الرسائل القديمة تُعتبر مقروءة حتى لا يظهر عدد ضخم
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='messages' AND column_name='read_at') THEN
    ALTER TABLE public.messages ADD COLUMN read_at TIMESTAMPTZ;
    UPDATE public.messages SET read_at = created_at WHERE recipient_id IS NOT NULL;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS messages_unread_idx ON public.messages (recipient_id, sender_id) WHERE read_at IS NULL;

DROP FUNCTION IF EXISTS public.unread_message_counts();
CREATE OR REPLACE FUNCTION public.unread_message_counts() RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(jsonb_object_agg(sender_id, n), '{}'::jsonb)
  FROM (SELECT sender_id, count(*) AS n FROM public.messages
        WHERE recipient_id = public._my_player() AND read_at IS NULL GROUP BY sender_id) t
$$;

DROP FUNCTION IF EXISTS public.mark_thread_read(uuid);
CREATE OR REPLACE FUNCTION public.mark_thread_read(_peer UUID) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE n INTEGER;
BEGIN
  UPDATE public.messages SET read_at = now()
   WHERE recipient_id = public._my_player() AND sender_id = _peer AND read_at IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

DROP FUNCTION IF EXISTS public.unseen_alerts_count();
CREATE OR REPLACE FUNCTION public.unseen_alerts_count() RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT count(*)::int FROM public.ocean_events WHERE target_id = public._my_player() AND NOT seen AND kind <> 'duel_win' $$;

-- ---------- 12) شات القبيلة (أعضاء القبيلة فقط) ----------
CREATE TABLE IF NOT EXISTS public.tribe_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tribe_id UUID NOT NULL REFERENCES public.tribes(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tribe_messages_tribe_idx ON public.tribe_messages (tribe_id, created_at DESC);
ALTER TABLE public.tribe_messages ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_tribe_member(_tribe UUID) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.tribe_members tm JOIN public.players p ON p.id = tm.player_id
                     WHERE tm.tribe_id = _tribe AND p.user_id = auth.uid()) $$;

DROP POLICY IF EXISTS tribe_messages_read ON public.tribe_messages;
CREATE POLICY tribe_messages_read ON public.tribe_messages FOR SELECT TO authenticated USING (public.is_tribe_member(tribe_id));
DROP POLICY IF EXISTS tribe_messages_insert ON public.tribe_messages;
CREATE POLICY tribe_messages_insert ON public.tribe_messages FOR INSERT TO authenticated
  WITH CHECK (public.owns_player(sender_id) AND public.is_tribe_member(tribe_id));
DROP POLICY IF EXISTS tribe_messages_delete_own ON public.tribe_messages;
CREATE POLICY tribe_messages_delete_own ON public.tribe_messages FOR DELETE TO authenticated USING (public.owns_player(sender_id));
REVOKE UPDATE ON public.tribe_messages FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.tribe_messages TO authenticated;

-- ---------- 13) صلاحيات الدوال ----------
DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public._ensure_fish_prices()', 'public._fish_price(text,timestamptz)', 'public._crew_power(uuid,integer,text)',
    'public._gear_power(uuid,text)', 'public._fish_quality(timestamptz,integer)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY[
    'public.fish_market_prices()', 'public.buy_store_item(text,integer)', 'public.equip_gear(text)', 'public.unequip_gear(text)',
    'public.hire_crew(text,uuid,integer)', 'public.send_gift(uuid,integer)', 'public.start_fishing_trip(integer)',
    'public.claim_fishing_trip(integer)', 'public.my_fish_stock()', 'public.sell_fish(text,integer)',
    'public.ocean_damage(uuid,uuid,integer,integer)', 'public.ocean_plunder(uuid,uuid,integer)',
    'public.unread_message_counts()', 'public.mark_thread_read(uuid)', 'public.unseen_alerts_count()',
    'public.is_tribe_member(uuid)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ---------- 14) التحديث اللحظي ----------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['ocean_events', 'player_items', 'player_loadout', 'crew_assignments', 'tribe_messages', 'messages', 'catches'] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
    END;
  END LOOP;
END $$;

-- توليد أسعار الساعة الحالية مباشرة
SELECT public._ensure_fish_prices();

-- تحقق سريع (يجب أن ترى 76 سفينة، 76 سمكة سفن، 50 منتج)
SELECT (SELECT count(*) FROM public.ship_catalog) AS ships,
       (SELECT count(*) FROM public.fish_catalog WHERE ship_id IS NOT NULL) AS ship_fish,
       (SELECT count(*) FROM public.store_items) AS store_items;
