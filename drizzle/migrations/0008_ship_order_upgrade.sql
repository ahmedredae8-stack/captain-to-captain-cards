-- 0008_ship_order_upgrade.sql
-- ترتيب السفن الجديد وأسعارها ومسار الترقية:
--   السفينة 1 من المستوى 1 ← نفس السفينة في المستوى 2 ← ... ← المستوى 10، ثم السفينة 2 وهكذا، والزعماء في الآخر.
--   الترقية بالجواهر تنقلك لنفس السفينة في المستوى التالي (next_id) بدل السفينة التالية في الرقم.
-- آمن للتشغيل أكثر من مرة.

ALTER TABLE public.ship_catalog ADD COLUMN IF NOT EXISTS sort_order INTEGER;
ALTER TABLE public.ship_catalog ADD COLUMN IF NOT EXISTS next_id INTEGER;

UPDATE public.ship_catalog c
   SET sort_order = v.sort_order, price = v.price, upgrade_gems = v.upgrade_gems, next_id = v.next_id
  FROM (VALUES
(1,1,0,10,11),
(11,2,3500,20,18),
(18,3,5500,30,25),
(25,4,8000,40,32),
(32,5,10500,50,39),
(39,6,13000,60,46),
(46,7,15500,70,53),
(53,8,18000,80,60),
(60,9,21000,90,68),
(68,10,24000,100,NULL),
(2,11,26500,12,12),
(12,12,29500,22,19),
(19,13,32500,32,26),
(26,14,35500,42,33),
(33,15,38500,52,40),
(40,16,42000,62,47),
(47,17,45000,72,54),
(54,18,48000,82,61),
(61,19,51500,92,69),
(69,20,54500,102,NULL),
(3,21,58000,14,13),
(13,22,61000,24,20),
(20,23,64500,34,27),
(27,24,68000,44,34),
(34,25,71500,54,41),
(41,26,75000,64,48),
(48,27,78500,74,55),
(55,28,82000,84,62),
(62,29,85500,94,70),
(70,30,89000,104,NULL),
(4,31,92500,16,14),
(14,32,96000,26,21),
(21,33,99500,36,28),
(28,34,103000,46,35),
(35,35,107000,56,42),
(42,36,110500,66,49),
(49,37,114500,76,56),
(56,38,118000,86,63),
(63,39,121500,96,71),
(71,40,125500,106,NULL),
(5,41,129500,18,15),
(15,42,133000,28,22),
(22,43,137000,38,29),
(29,44,140500,48,36),
(36,45,144500,58,43),
(43,46,148500,68,50),
(50,47,152500,78,57),
(57,48,156000,88,64),
(64,49,160000,98,72),
(72,50,164000,108,NULL),
(6,51,168000,20,16),
(16,52,172000,30,23),
(23,53,176000,40,30),
(30,54,180000,50,37),
(37,55,184000,60,44),
(44,56,188000,70,51),
(51,57,192000,80,58),
(58,58,196000,90,65),
(65,59,200000,100,73),
(73,60,204000,110,NULL),
(7,61,208000,22,66),
(66,62,212500,102,74),
(74,63,216500,112,NULL),
(8,64,220500,24,75),
(75,65,224500,114,NULL),
(9,66,229000,26,NULL),
(10,67,233000,10,17),
(17,68,237000,20,24),
(24,69,241500,30,31),
(31,70,245500,40,38),
(38,71,250000,50,45),
(45,72,254000,60,52),
(52,73,258500,70,59),
(59,74,262500,80,67),
(67,75,267000,90,76),
(76,76,271000,100,NULL)
  ) AS v(id, sort_order, price, upgrade_gems, next_id)
 WHERE c.id = v.id;

DROP FUNCTION IF EXISTS public.upgrade_ship(integer);
CREATE OR REPLACE FUNCTION public.upgrade_ship(_ship_id INTEGER) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me UUID := public._my_player(); c RECORD; nxt INTEGER; cost INTEGER; p RECORD;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT * INTO c FROM public.ship_catalog WHERE id = _ship_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_upgradable'; END IF;
  nxt := c.next_id;
  IF nxt IS NULL OR NOT EXISTS (SELECT 1 FROM public.ship_catalog WHERE id = nxt) THEN RAISE EXCEPTION 'max_level'; END IF;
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

REVOKE ALL ON FUNCTION public.upgrade_ship(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upgrade_ship(integer) TO authenticated;
