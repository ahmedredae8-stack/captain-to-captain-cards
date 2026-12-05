import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { SeaEngine } from "@/components/SeaScene";
import { X } from "lucide-react";

import { fleetCatalog, hulls, type ShipPose, getEquippedShipCode } from "@/lib/fleetCatalog";
import { Anchor, Sailboat, Users, Coins, Swords, ShieldAlert, Hammer, Crosshair, Ship as ShipIcon } from "lucide-react";
import WeaponsLayer, { type WeaponsApi, type WeaponId } from "@/fx/weapons/WeaponsLayer";
import "@/styles/ocean-actions.css";
import { CREW_ART, CREW_ART_MAP } from "@/lib/art";
import { STORE_ITEMS, CREW_FOR_OTHERS, ROLE_ICON, itemById, type StoreItem } from "@/lib/storeCatalog";
import { GEAR_UPDATED, hireCrew, timeLeftLabel, useCrewOn, useGear, usePlayerShine, type CrewAssignment } from "@/lib/gear";
import ShieldOverlay, { type ShieldState } from "@/shields/ShieldOverlay";
import { supabase } from "@/integrations/supabase/client";
import "@/styles/polish-v4.css";
import { FleetShineLayer, ShipShine } from "@/components/ShipShine";
import { analyzeShip, shineIntensity } from "@/lib/shipShine";
import "@/styles/game-systems.css";

import { FleetCalibrator } from "@/components/FleetCalibrator";
import { Button } from "@/components/ui/button";
import { cachedLanes, defaultLanes, fetchLanes, type Lane } from "@/lib/fleetLayout";
import { fmt } from "@/lib/ships";
import { playSfx } from "@/lib/sound";
import { useArtworkMap } from "@/lib/artwork";
import { resolveShipArtwork } from "@/lib/shipArtwork";
import { FISH, CATCHES_UPDATED, fishForShip, fishImgStyle } from "@/lib/catches";
import { claimFishingTrip, oceanRaid, oceanStrike, sellShip, startFishingTrip } from "@/lib/economy";
import catchArt from "@/assets/catch-return.jpg";
import { useLiveShips } from "@/lib/shipOverrides";
import {
  AT_SEA, BUSY, CANNON_DAMAGE, FACING_SHORE, REPAIR_GOLD_PER_HP,
  damageEnemyShipVerbose, effectiveHp, initOcean, repairOceanShip, setOceanShipState, settleState, shipFx,
  useNow, useOceanState, type OceanShip, type ShipState,
} from "@/lib/oceanState";

type FleetShip = { id: number; state: ShipState };
type RaidFx = { id: number; berth: number; src: string; loot: number; blocked: boolean; fx: number; fy: number; tx: number; ty: number; w: number; flip: boolean };
const WEAPON_IDS: WeaponId[] = ["cannon", "mortar", "missile", "torpedo", "fire_barrel", "frost_shell", "harpoon"];

/** وضع الزائر: نفس محيط القبطان بالضبط، لكن الأوامر هجوم/نهب/دعم. */
export type FleetVisitor = {
  targetId: string;
  attackerId: string | null;
  shipId: number;
  onNotice?: (text: string, tone: "attack" | "plunder" | "support" | "info") => void;
};
type ShipStyle = CSSProperties & {
  "--ship-x": string;
  "--ship-y": string;
  "--ship-size": string;
  "--ship-far-scale"?: string;
  "--ship-dx": string;
  "--ship-dy": string;
  "--ship-delay": string;
};

/** Three hulls of the first boat on the water, each on its own lane. */
const initialFleet: FleetShip[] = [
  { id: 1, state: "docked" },
  { id: 2, state: "docked" },
  { id: 3, state: "docked" },
];
const delays = ["0ms", "420ms", "860ms"];



/** States where the hull sits at the far end of its lane. */
const atSea = AT_SEA;
/** States where the bow points back toward the shore. */
const facingShore = FACING_SHORE;
const busyStates = BUSY;

type FleetProps = {
  themeId: string;
  themeName: string;
  seaEngine?: RefObject<SeaEngine | null>;
  /** حساب صاحب المحيط: تُحفظ حالة السفن وصحتها فيه ليراها الزوار. */
  playerId?: string | null | undefined;
  /** خصم ذهب الإصلاح الفوري؛ يرجع false إذا لم يكفِ الرصيد. */
  onSpendGold?: ((amount: number) => boolean) | undefined;
  visitor?: FleetVisitor | undefined;
};

export function FishingFleet({ themeId, themeName, seaEngine, playerId, onSpendGold, visitor }: FleetProps) {
  const layer = useRef<HTMLDivElement>(null);
  const artwork = useArtworkMap();
  const [ships, setShips] = useState(initialFleet);
  const [lanes, setLanes] = useState<Lane[]>(defaultLanes);
  const [assetsReady, setAssetsReady] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [crewFor, setCrewFor] = useState<number | null>(null);
  /** نافذة الأسلحة (هجوم) ونافذة الغارة (نهب) للزائر */
  const [weaponFor, setWeaponFor] = useState<number | null>(null);
  const [raidFor, setRaidFor] = useState<number | null>(null);
  const weapons = useRef<WeaponsApi>(null);
  /** سفن الغارات المرئية (يراها صاحب المحيط وكل زائر) */
  const [raids, setRaids] = useState<RaidFx[]>([]);
  /** وميض الضربة واهتزاز السفينة + إظهار شريط الصحة لحظة الإصابة */
  const [hitAt, setHitAt] = useState<Record<number, number>>({});
  const [sellFor, setSellFor] = useState<number | null>(null);
  /** Owner tool preview: which of the six hulls to show, poses and spray. */
  const [hullIndex, setHullIndex] = useState(0);
  const [spray, setSpray] = useState(true);
  const [poseOverride, setPoseOverride] = useState<ShipPose | null>(null);
  // تجهيز السفينة النشطة المملوكة للاعب وتحديثها فوراً عند التبديل أو الترقية
  const [equippedCode, setEquippedCode] = useState(() => getEquippedShipCode());

  useEffect(() => {
    const handleActiveChange = (e: any) => {
      const code = e?.detail?.code || getEquippedShipCode();
      setEquippedCode(code);
    };
    window.addEventListener("tos:active-ship-changed", handleActiveChange);
    return () => window.removeEventListener("tos:active-ship-changed", handleActiveChange);
  }, []);

  const liveCatalog = useLiveShips(true);
  const remote = useOceanState(visitor ? visitor.targetId : playerId);
  const now = useNow(2000);
  const [floats, setFloats] = useState<{ id: number; berth: number; text: string }[]>([]);
  const visitorShipId = visitor ? (remote?.ship_id ?? visitor.shipId) : null;
  const equippedShip = visitor
    ? (fleetCatalog.find((s) => s.id === visitorShipId) ?? (liveCatalog.find((s) => s.id === visitorShipId) as typeof fleetCatalog[number] | undefined) ?? fleetCatalog[0]!)
    : (fleetCatalog.find((s) => s.code === equippedCode) || fleetCatalog[0]!);
  const catalogId = equippedShip.id;
  const maxHp = equippedShip.shieldMax > 0 ? equippedShip.shieldMax : 1000;
  const bundledHull = equippedShip.hull;
  const activeHull = resolveShipArtwork(artwork, catalogId, "idle", bundledHull);
  const timers = useRef<number[]>([]);
  /** The sea always shows the first boat of the catalog, drawn inside the water by the engine. */
  const seaHull = bundledHull;

  // Stream each hull's on-screen spot into the WebGL sea so it sinks into the waves.
  useEffect(() => {
    if (!seaEngine) return;
    let raf = 0, last = performance.now();
    // Per-hull turn progress (0 = facing the sea, 1 = facing the shore): the hull narrows, mirrors, widens back.
    const turn = new Map<string, number>();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const host = layer.current, eng = seaEngine.current;
      if (!host || !eng) return;
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const list = Array.from(host.querySelectorAll<HTMLElement>("[data-sea-ship]")).map((el) => {
        const b = el.getBoundingClientRect();
        const id = el.dataset["seaShip"]!;
        const want = el.dataset["shipFlip"] === "1" ? 1 : 0;
        let t = turn.get(id) ?? want;
        t = want > t ? Math.min(want, t + dt / 0.82) : Math.max(want, t - dt / 0.82);
        turn.set(id, t);
        const squash = Math.max(0.08, Math.abs(Math.cos(Math.PI * t)));
        return {
          id,
          src: seaHull,
          x: (b.left + b.width / 2 - r.left) / r.width,
          y: (b.top + b.height * 0.72 - r.top) / r.height,
          width: (b.width / r.width) * 0.92,
          squash,
          waterline: 0.86,
          flip: t > 0.5,
        };
      });
      eng.setShips(list);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); seaEngine.current?.setShips([]); };
  }, [seaEngine, seaHull]);
  const [haul, setHaul] = useState<{ id: string; qty: number }[] | null>(null);
  const [haulSaved, setHaulSaved] = useState<boolean | null>(null);
  const [ownerNote, setOwnerNote] = useState<string | null>(null);
  const note = (text: string) => { setOwnerNote(text); window.setTimeout(() => setOwnerNote((t) => (t === text ? null : t)), 2600); };

  useEffect(() => {
    let active = true;
    const image = new Image();
    image.src = activeHull;
    void image.decode().catch(() => undefined).then(() => {
      if (active) setAssetsReady(true);
    });

    setLanes(cachedLanes(themeId));
    void fetchLanes(themeId).then((published) => {
      if (active) setLanes(published);
    });
    return () => {
      active = false;
      timers.current.forEach((timer) => window.clearTimeout(timer));
    };
  }, [themeId]);

  const update = (id: number, state: ShipState) => {
    setShips((current) => current.map((ship) => (ship.id === id ? { ...ship, state } : ship)));
    if (!visitor && playerId) void setOceanShipState(playerId, id - 1, state);
  };

  // صاحب المحيط: تجهيز سجل الأسطول في الحساب واستعادة حالة السفن بعد إعادة الفتح.
  useEffect(() => {
    if (visitor || !playerId) return;
    let active = true;
    void initOcean(playerId, catalogId, maxHp).then((saved) => {
      if (!active || !saved?.length) return;
      setShips((current) => current.map((ship, index) => {
        const s = saved[index];
        if (!s) return ship;
        // سفينة رحلتها لم تُستلم بعد تبقى في البحر حتى يستلم القبطان صيدها.
        const settled: ShipState = s.tripEndsAt ? "fishing" : settleState(s.state);
        if (settled !== s.state) void setOceanShipState(playerId, index, settled);
        return busyStates.includes(ship.state) ? ship : { ...ship, state: settled };
      }));
    });
    return () => { active = false; };
  }, [visitor, playerId, catalogId, maxHp]);

  // الزائر: حالة السفن تأتي مباشرة من حساب صاحب المحيط، فتتحرك وتستدير أمامه بنفس اللحظة.
  useEffect(() => {
    if (!visitor || !remote) return;
    setShips((current) => current.map((ship, index) => {
      const s = remote.ships[index];
      return s ? { ...ship, state: s.state } : ship;
    }));
  }, [visitor, remote]);

  const hpOf = (index: number): OceanShip | undefined => remote?.ships[index];
  // اللمعة الذكية: دائمة لمن فعّل منتج اللمعة، ولمعة قصيرة بعد الإصلاح لغيره، وتختفي مع الضرر
  const shineItem = usePlayerShine(visitor ? visitor.targetId : playerId);
  const shineLevel = shineIntensity(shineItem?.power);
  // كل مستوى سفن له لمعة خاصة به (ذهب، كريستال بنفسجي، جليد...)
  const shipTier = equippedShip.tier ?? null;
  const shineFor = (index: number): number => {
    const fx = shipFx(hpOf(index), now);
    if (fx === "damaged" || fx === "wrecked") return 0;
    if (shineLevel > 0) return fx === "recovering" ? shineLevel * 0.5 : shineLevel;
    return fx === "shine" ? 0.9 : 0;
  };
  /** الطاقم المفعّل على أرصفة هذا المحيط (حارس، مصلح، بحار، لص...) */
  const crewHere = useCrewOn(visitor ? visitor.targetId : playerId);
  const crewAt = (berth: number) => crewHere.filter((c) => c.berth === berth);
  const shipFish = fishForShip(catalogId);

  /** الدرع المجهّز لصاحب المحيط: يظهر فوق السفينة لحظة كل ضربة ثم يختفي حتى الضربة التالية. */
  const armorItem = useLoadoutItem(visitor ? visitor.targetId : playerId, "armor");
  const armorTier = armorItem ? (Math.min(5, Math.max(1, Number(armorItem.art) || 1)) as 1 | 2 | 3 | 4 | 5) : null;
  const [shieldAt, setShieldAt] = useState<Record<number, number>>({});
  /** حدود هيكل السفينة الفعلية داخل الصورة — الدرع يُقاس عليها فيحتوي السفن الطويلة والقصيرة بنفس الإحكام */
  const [hullBox, setHullBox] = useState<[number, number, number, number] | null>(null);
  useEffect(() => {
    let alive = true;
    void analyzeShip(activeHull, equippedShip.tier ?? null).then((p) => { if (alive) setHullBox(p?.bbox ?? null); }).catch(() => undefined);
    return () => { alive = false; };
  }, [activeHull, equippedShip.tier]);
  const seenHits = useRef<Record<number, number>>({});
  const raiseShield = (berth: number) => setShieldAt((m) => ({ ...m, [berth]: Date.now() }));
  useEffect(() => {
    if (!remote) return;
    remote.ships.forEach((s, index) => {
      const hit = s.hitAt ?? 0;
      const prev = seenHits.current[index];
      seenHits.current[index] = hit;
      // أول تحميل لا يشغّل الدرع؛ فقط الضربات الجديدة الحديثة
      if (prev !== undefined && hit > prev && Date.now() - hit < 8000) raiseShield(index);
    });
  }, [remote]);

  const pop = (berth: number, text: string) => {
    const id = Date.now() + Math.random();
    setFloats((f) => [...f, { id, berth, text }]);
    window.setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1400);
  };

  /* ───────── أدوات المقذوفات والغارات ───────── */
  /** مقياس المسرح: مواضع getBoundingClientRect مكبّرة، وطبقة الأسلحة بالبكسل الداخلي */
  const layerScale = () => {
    const el = layer.current;
    if (!el || !el.offsetWidth) return 1;
    const k = el.getBoundingClientRect().width / el.offsetWidth;
    return Number.isFinite(k) && k > 0 ? k : 1;
  };
  /** مركز هيكل السفينة داخل طبقة الأسطول (بكسل داخلي) — هنا تنزل الضربة بالضبط */
  const shipPoint = (berth: number) => {
    const host = layer.current;
    const el = host?.querySelector<HTMLElement>(`[data-sea-ship="${berth + 1}"] .ship-frame`) ?? host?.querySelector<HTMLElement>(`[data-sea-ship="${berth + 1}"]`);
    if (!host || !el) return null;
    const r = host.getBoundingClientRect(), b = el.getBoundingClientRect(), k = layerScale();
    return { x: (b.left + b.width / 2 - r.left) / k, y: (b.top + b.height * 0.55 - r.top) / k, w: b.width / k };
  };
  const launchPoint = (weapon: WeaponId) => {
    const host = layer.current;
    const w = host?.offsetWidth ?? 700, h = host?.offsetHeight ?? 1400;
    return weapon === "torpedo" ? { x: w * 0.5, y: h * 1.02 } : { x: w * 0.5, y: h * 0.99 };
  };
  const flashHit = (berth: number) => setHitAt((m) => ({ ...m, [berth]: Date.now() }));

  /** يرسم الضربة من أسفل الشاشة إلى السفينة، ويُظهر الضرر لحظة الاصطدام */
  const animateStrike = (berth: number, weapon: WeaponId, dmg: number, sunk: boolean) => {
    const to = shipPoint(berth);
    const api = weapons.current;
    const impact = () => {
      flashHit(berth);
      pop(berth, dmg > 0 ? `-${fmt(dmg)}` : "🛡️");
      if (sunk) pop(berth, "💥");
    };
    if (!to || !api) { impact(); return; }
    let done = false;
    const once = () => { if (!done) { done = true; impact(); } };
    void api.fire({ weapon, from: launchPoint(weapon), to, outcome: "hit", track: () => shipPoint(berth) ?? to, onImpact: once, onMissileImpact: (i) => { if (i === 0) once(); } }).then(once).catch(once);
    // أمان: لو لم يصل حدث الاصطدام
    window.setTimeout(once, 2600);
  };

  /** سفينة الغارة: تبحر من طرف الشاشة إلى سفينة العدو، تنهب، وترجع — يراها الجميع */
  const animateRaid = (berth: number, raiderShip: number, loot: number, blocked: boolean) => {
    const to = shipPoint(berth);
    const host = layer.current;
    if (!to || !host) { pop(berth, blocked ? "🛡️" : `🪙 ${fmt(loot)}`); return; }
    const meta = fleetCatalog.find((x) => x.id === raiderShip) ?? fleetCatalog[0]!;
    const src = resolveShipArtwork(artwork, meta.id, "idle", meta.hull);
    const fromLeft = to.x > host.offsetWidth / 2;
    const id = Date.now() + Math.random();
    const raid: RaidFx = {
      id, berth, src, loot, blocked,
      fx: fromLeft ? -host.offsetWidth * 0.25 : host.offsetWidth * 1.25,
      fy: host.offsetHeight * 0.9,
      tx: to.x + (fromLeft ? -to.w * 0.55 : to.w * 0.55),
      ty: to.y + to.w * 0.05,
      w: Math.max(90, to.w * 0.75),
      flip: !fromLeft,
    };
    setRaids((list) => [...list, raid]);
    window.setTimeout(() => { pop(berth, blocked ? "🛡️ صدّها الحارس" : loot > 0 ? `🪙 ${fmt(loot)}` : "خزنة فارغة"); if (blocked) flashHit(berth); }, 1900);
    window.setTimeout(() => setRaids((list) => list.filter((r) => r.id !== id)), 5200);
  };

  /** الأحداث المرئية لهذا المحيط من كل اللاعبين (ضربات وغارات) — لحظيًا عبر قاعدة البيانات */
  const fxTarget = visitor ? visitor.targetId : playerId;
  const fxMe = visitor ? visitor.attackerId : playerId;
  const fxHandlers = useRef({ animateStrike, animateRaid });
  fxHandlers.current = { animateStrike, animateRaid };
  useEffect(() => {
    if (!fxTarget) return;
    const ch = supabase
      .channel(`ocean-fx-${fxTarget}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes" as never, { event: "INSERT", schema: "public", table: "ocean_fx", filter: `target_id=eq.${fxTarget}` } as never,
        (payload: { new: { actor_id: string; kind: string; berth: number; weapon: string | null; amount: number; meta: { hp?: number; raider_ship?: number } } }) => {
          const e = payload.new;
          if (!e || (fxMe && e.actor_id === fxMe && visitor)) return; // ضرباتي أنا تُرسم فورًا محليًا
          if (e.kind === "strike") {
            const w = (WEAPON_IDS.includes(e.weapon as WeaponId) ? e.weapon : "cannon") as WeaponId;
            fxHandlers.current.animateStrike(e.berth, w, e.amount, (e.meta?.hp ?? 1) <= 0);
          } else {
            fxHandlers.current.animateRaid(e.berth, Number(e.meta?.raider_ship) || 1, e.amount, e.kind === "raid_blocked");
          }
        })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fxTarget, fxMe]);

  /** سفن الزائر نفسه (لاختيار سفينة الغارة) */
  const myOcean = useOceanState(visitor ? visitor.attackerId : null);
  const myGear = useGear(visitor ? visitor.attackerId : null);

  /** هل يمكن نهب سفينة العدو؟ فقط إذا كانت غارقة أو في رحلة صيد */
  const canRaid = (index: number) => {
    const s = hpOf(index);
    const st = ships[index]?.state ?? "docked";
    const sunk = s ? effectiveHp(s, now) <= 0 : false;
    return sunk || atSea.includes(st);
  };

  const fire = async (index: number, item: StoreItem | null) => {
    if (!visitor?.attackerId) return;
    setWeaponFor(null);
    const weapon = (item ? item.id.replace("weapon-", "") : "cannon") as WeaponId;
    const w: WeaponId = WEAPON_IDS.includes(weapon) ? weapon : "cannon";
    playSfx("click", 0.9);
    const r = await oceanStrike(visitor.attackerId, visitor.targetId, index, item ? item.id : "basic");
    if (!r.ok) { visitor.onNotice?.(r.error, "info"); return; }
    animateStrike(index, w, r.data.dmg, r.data.sunk);
    window.setTimeout(() => visitor.onNotice?.(r.data.sunk ? `💥 أغرقت السفينة ${index + 1}! صارت جاهزة للنهب` : `🎯 ${item?.name ?? "المدفع الأساسي"} أصاب السفينة ${index + 1} · -${fmt(r.data.dmg)} · الصحة ${fmt(r.data.hp)}`, "attack"), 900);
  };

  const raid = async (index: number, raider: number) => {
    if (!visitor?.attackerId) return;
    setRaidFor(null);
    playSfx("click", 0.8);
    const r = await oceanRaid(visitor.attackerId, visitor.targetId, index, raider);
    if (!r.ok) { visitor.onNotice?.(r.error, "info"); return; }
    animateRaid(index, r.data.raider_ship, r.data.loot, r.data.blocked);
    window.setTimeout(() => visitor.onNotice?.(
      r.data.blocked ? `🛡️ حارس السفينة ${index + 1} صدّ غارتك`
        : r.data.loot > 0 ? `🏴‍☠️ سفينتك نهبت ${fmt(r.data.loot)} ذهب من السفينة ${index + 1}` : "خزنة هذا القبطان فارغة",
      r.data.blocked ? "info" : "plunder"), 2000);
  };

  const visitorAct = (index: number, type: "attack" | "plunder" | "support") => {
    if (!visitor) return;
    setSelected(null);
    if (!visitor.attackerId) { visitor.onNotice?.("سجّل دخولك أولاً", "info"); return; }
    playSfx("click", 0.65);
    if (type === "attack") setWeaponFor(index + 1);
    else if (type === "plunder") setRaidFor(index + 1);
    else setCrewFor(index + 1); // الدعم = إرسال طاقم (حارس أو مصلح)
  };

  const repair = async (index: number) => {
    if (!playerId) return;
    setSelected(null);
    const s = hpOf(index);
    const missing = s ? s.maxHp - effectiveHp(s, Date.now()) : 0;
    if (missing <= 0) return;
    // الخادم يخصم الذهب ويصلح في عملية واحدة — لا يضيع ذهب إذا فشل الإصلاح.
    playSfx("click", 0.8);
    if (await repairOceanShip(playerId, index)) pop(index, "+" + String(missing));
    else { playSfx("click", 0.4); note(`الإصلاح يحتاج ${fmt(missing * REPAIR_GOLD_PER_HP)} ذهب`); }
  };

  const later = (callback: () => void, delay: number) => {
    timers.current.push(window.setTimeout(callback, delay));
  };

  const tripLeft = (index: number) => {
    const end = remote?.ships[index]?.tripEndsAt;
    return end ? Math.max(0, end - now) : 0;
  };
  const clock = (ms: number) => {
    const sec = Math.ceil(ms / 1000);
    const m = Math.floor(sec / 60), r = sec % 60;
    return m >= 60 ? `${Math.floor(m / 60)}س ${m % 60}د` : `${m}:${String(r).padStart(2, "0")}`;
  };

  const sail = async (ship: FleetShip) => {
    setSelected(null);
    playSfx("click", 0.55);
    const index = ship.id - 1;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-game-motion");
    if (ship.state === "docked") {
      if (!playerId) { note("سجّل دخولك لتبدأ الصيد"); return; }
      // الرحلة تُسجّل على الخادم أولاً (مدتها من كتالوج السفينة) ثم تتحرك السفينة.
      const r = await startFishingTrip(index);
      if (!r.ok) { note(r.error); return; }
      if (reducedMotion) {
        update(ship.id, "fishing");
        return;
      }
      update(ship.id, "sailingOut");
      later(() => update(ship.id, "turning"), 2300);
      later(() => update(ship.id, "casting"), 3150);
      later(() => update(ship.id, "fishing"), 4600);
      return;
    }
    if (ship.state === "fishing") {
      const left = tripLeft(index);
      if (left > 0) { note(`الشباك ما زالت في الماء — تعود بعد ${clock(left)}`); return; }
      const landed = async () => {
        const r = await claimFishingTrip(index);
        setShips((current) => current.map((x) => (x.id === ship.id ? { ...x, state: "docked" } : x)));
        if (!r.ok) { setHaulSaved(false); note(r.error); return; }
        setHaul(r.data);
        setHaulSaved(true);
        window.dispatchEvent(new Event(CATCHES_UPDATED));
        // "إشعارات عودة السفن" setting: flash the tab title when the hull returns.
        if (typeof localStorage !== "undefined" && localStorage.getItem("ib.notify") !== "off" && document.hidden) {
          document.title = "⚓ عاد القارب بالصيد! — عرش البحار";
          const restore = () => { document.title = "عرش البحار — Throne of Seas"; window.removeEventListener("focus", restore); };
          window.addEventListener("focus", restore);
        }
      };
      if (reducedMotion) { void landed(); return; }
      update(ship.id, "hauling");
      later(() => update(ship.id, "sailingHome"), 1500);
      later(() => void landed(), 3900);
    }
  };

  /** Owner tool preview: send every docked ship out on its new lane. */
  const testSail = () => {
    ships.forEach((ship, index) => {
      if (ship.state === "docked") later(() => void sail(ship), index * 260);
    });
  };

  return (
    <div ref={layer} className={`fleet-layer ${assetsReady ? "fleet-ready" : ""} ${seaEngine ? "fleet-in-sea" : ""}`} aria-label="أسطول الصيد" aria-busy={!assetsReady}>
      {ships.map((ship, index) => {
        if (ship.state === "sold") return null;
        const lane = lanes[index];
        if (!lane) return null;
        const busy = busyStates.includes(ship.state);
        const frame: ShipPose = poseOverride ?? (ship.state === "casting" ? "cast" : ship.state === "fishing" ? "submerged" : ship.state === "hauling" ? "haul" : "idle");
        const style: ShipStyle = {
          "--ship-x": `${lane.dockX}%`,
          "--ship-y": `${lane.dockY}%`,
          "--ship-size": String(lane.size),
          "--ship-dx": `calc(${(lane.fishX - lane.dockX).toFixed(2)} * var(--scene-w, 839.06px) / 100)`,
          "--ship-dy": `calc(${(lane.fishY - lane.dockY).toFixed(2)} * var(--scene-h, 1504px) / 100)`,
          "--ship-delay": delays[index] ?? "0ms",
          // كلما ابتعدت السفينة نحو الأفق (أعلى الشاشة) صغرت أكثر.
          "--ship-far-scale": Math.max(0.55, Math.min(1, 1 - Math.max(0, lane.dockY - lane.fishY) * 0.012)).toFixed(3),
        };
        const laneClasses = [
          "fleet-ship",
          `fleet-ship-${ship.state}`,
          atSea.includes(ship.state) ? "fleet-ship-at-sea" : "",
          ship.state === "sailingOut" || ship.state === "sailingHome" ? "fleet-ship-moving" : "",
        ].filter(Boolean).join(" ");
        return (
          <div key={ship.id} className={`${laneClasses}${(hitAt[index] ?? 0) > Date.now() - 650 ? " ship-hit" : ""}`} style={style} data-sea-ship={ship.id} data-ship-flip={facingShore.includes(ship.state) ? "1" : "0"}>
            {(() => {
              const s = hpOf(index);
              const fx = shipFx(s, now);
              // اللمعة القديمة (CSS) استُبدلت بمحرك اللمعة الذكية؛ هنا يبقى دخان الضرر وشرر التعافي فقط
              return fx === "normal" || fx === "shine" ? null : <span className={`ship-fx ship-fx-${fx}`} aria-hidden="true"><i /><i /><i /></span>;
            })()}
            {armorTier && shieldAt[index] && <FleetShield key={shieldAt[index]} tier={armorTier} flip={facingShore.includes(ship.state)} box={hullBox} />}
            {crewAt(index).length > 0 && (
              <span className="ship-crew-badges" aria-label="طاقم مفعّل">
                {crewAt(index).map((c) => <b key={c.id} className={c.role} title={`${STORE_ITEMS.find((i) => i.id === c.item_id)?.name ?? c.role} · ${timeLeftLabel(c.expires_at)}`}>{ROLE_ICON[c.role] ?? "👤"}</b>)}
              </span>
            )}
            {floats.filter((f) => f.berth === index).map((f) => (
              <span key={f.id} className={f.text.startsWith("+") ? "ship-float ship-float-heal" : "ship-float"}>{f.text}</span>
            ))}
            {(selected === ship.id && (visitor || !busy) || (hitAt[index] ?? 0) > now - 2600) && hpOf(index) && (() => {
              const s = hpOf(index)!;
              const hp = effectiveHp(s, now);
              const pct = Math.round((hp / (s.maxHp || 1)) * 100);
              return (
                <div className="ship-hp-plate" aria-label={`صحة السفينة ${hp} من ${s.maxHp}`}>
                  <b>{hp}<small>/{s.maxHp}</small></b>
                  <span><i style={{ width: `${pct}%` }} className={pct < 35 ? "low" : pct < 100 ? "mid" : ""} /></span>
                </div>
              );
            })()}
            {selected === ship.id && visitor && (
              <div className="ship-actions ship-actions-lux" role="menu" aria-label={`أوامر سفينة العدو ${ship.id}`}>
                <button type="button" role="menuitem" className="lux-orb lux-orb-attack" onClick={() => visitorAct(index, "attack")} title="هجوم — اختر سلاحك">
                  <i><Swords /></i>
                  <span>هجوم</span>
                </button>
                {canRaid(index) && (
                  <button type="button" role="menuitem" className="lux-orb lux-orb-raid" onClick={() => visitorAct(index, "plunder")} title="سرقة — أرسل سفينة من أسطولك">
                    <i><Coins /></i>
                    <span>سرقة</span>
                  </button>
                )}
                <button type="button" role="menuitem" className="lux-orb lux-orb-support" onClick={() => visitorAct(index, "support")} title="دعم — أرسل حارسًا أو مصلحًا">
                  <i><ShieldAlert /></i>
                  <span>دعم</span>
                </button>
              </div>
            )}
            {selected === ship.id && !visitor && !busy && (
              <div className="ship-actions" role="menu" aria-label={`أوامر السفينة ${ship.id}`}>
                <button type="button" role="menuitem" className="ship-orb ship-orb-sail" onClick={() => void sail(ship)} title={ship.state === "docked" ? "الذهاب للصيد" : "العودة للميناء"}>
                  <i>{ship.state === "docked" ? <Sailboat /> : <Anchor />}</i>
                  <span>{ship.state === "docked" ? "إبحار" : tripLeft(index) > 0 ? clock(tripLeft(index)) : "استلام"}</span>
                </button>
                <button type="button" role="menuitem" className="ship-orb ship-orb-crew" onClick={() => { setSelected(null); setCrewFor(ship.id); playSfx("click", 0.65); }} title="تفقد الطاقم">
                  <i><Users /></i>
                  <span>الطاقم</span>
                </button>
                {catalogId !== 1 && ship.state === "docked" && (
                  <button type="button" role="menuitem" className="ship-orb ship-orb-sell" onClick={() => { setSelected(null); setSellFor(ship.id); playSfx("click", 0.65); }} title="بيع السفينة">
                    <i><Coins /></i>
                    <span>بيع</span>
                  </button>
                )}
                {(() => { const s = hpOf(index); const missing = s ? s.maxHp - effectiveHp(s, now) : 0; return missing > 0 ? (
                  <button type="button" role="menuitem" className="ship-orb ship-orb-repair" onClick={() => void repair(index)} title={`إصلاح فوري بـ ${fmt(missing * REPAIR_GOLD_PER_HP)} ذهب`}>
                    <i><Hammer /></i>
                    <span>إصلاح {fmt(missing * REPAIR_GOLD_PER_HP)}</span>
                  </button>
                ) : null; })()}
              </div>
            )}
            <Button
              variant="ghost"
              className="ship-hitbox"
              disabled={busy && !visitor}
              aria-label={`السفينة ${ship.id}${busy ? " تتحرك" : ""}`}
              onClick={() => {
                const opening = selected !== ship.id;
                setSelected(opening ? ship.id : null);
                // إظهار الدرع المجهّز لحظة اختيار السفينة (للقبطان وللزائر) — ليعرف الجميع أنها محمية
                if (opening && armorTier) raiseShield(index);
                playSfx("click", 0.6);
              }}
            >
              <span className={`ship-flip ${facingShore.includes(ship.state) ? "ship-flip-turned" : ""}`} aria-hidden="true">
                <span className="ship-bob">
                  <img
                    src={resolveShipArtwork(artwork, catalogId, frame, bundledHull)}
                    className="ship-frame ship-frame-active"
                    alt=""
                    width={1024}
                    height={640}
                    draggable={false}
                  />
                  {!seaEngine && shineFor(index) > 0 && (
                    <ShipShine src={resolveShipArtwork(artwork, catalogId, frame, bundledHull)} intensity={shineFor(index)} tier={shipTier} />
                  )}
                </span>
              </span>
              <span className="sr-only">سفينة الصيد {ship.id}</span>
              {ship.state === "fishing" && <span className="fishing-ripple" />}
              {!visitor && ship.state === "fishing" && remote?.ships[index]?.tripEndsAt && (
                <span style={{ position: "absolute", top: "-14%", left: "50%", transform: "translateX(-50%)", padding: "2px 10px", borderRadius: 99, fontSize: 12, fontWeight: 900, whiteSpace: "nowrap", color: tripLeft(index) > 0 ? "#e0f2fe" : "#052e16", background: tripLeft(index) > 0 ? "rgba(8,47,73,.85)" : "linear-gradient(#86efac,#22c55e)", border: "1px solid rgba(255,255,255,.5)", pointerEvents: "none" }}>
                  {tripLeft(index) > 0 ? `⏳ ${clock(tripLeft(index))}` : "🐟 جاهز للاستلام"}
                </span>
              )}
            </Button>
          </div>
        );
      })}

      {seaEngine && (
        <FleetShineLayer
          engine={seaEngine}
          ships={Object.fromEntries(ships.map((ship, index) => [String(ship.id), { intensity: ship.state === "sold" ? 0 : shineFor(index), tier: shipTier }]))}
        />
      )}

      {!visitor && <FleetCalibrator
        lanes={lanes}
        onChange={setLanes}
        onTest={testSail}
        themeId={themeId}
        themeName={themeName}
        hullIndex={hullIndex}
        onHullChange={setHullIndex}
        spray={spray}
        onSprayChange={setSpray}
        pose={poseOverride}
        onPoseChange={setPoseOverride}
      />}

      <div className="ocean-weapons" aria-hidden="true"><WeaponsLayer ref={weapons} /></div>
      {raids.map((r) => (
        <span
          key={r.id}
          className={`ocean-raider${r.blocked ? " blocked" : ""}`}
          aria-hidden="true"
          style={{ "--fx": `${r.fx}px`, "--fy": `${r.fy}px`, "--tx": `${r.tx}px`, "--ty": `${r.ty}px`, "--rw": `${r.w}px` } as CSSProperties}
        >
          <img src={r.src} alt="" style={r.flip ? { transform: "scaleX(-1)" } : undefined} draggable={false} />
          <b className="ocean-raider-flag">🏴‍☠️</b>
          {!r.blocked && r.loot > 0 && <em className="ocean-raider-coins"><i>🪙</i><i>🪙</i><i>🪙</i></em>}
        </span>
      ))}

      {weaponFor !== null && visitor && (
        <WeaponPicker
          shipNo={weaponFor}
          owned={myGear.items}
          art={artwork}
          onPick={(item) => void fire(weaponFor - 1, item)}
          onClose={() => setWeaponFor(null)}
        />
      )}
      {raidFor !== null && visitor && (
        <RaidPicker
          shipNo={raidFor}
          mine={myOcean?.ships ?? []}
          myShipId={myOcean?.ship_id ?? 1}
          art={artwork}
          now={now}
          onPick={(berth) => void raid(raidFor - 1, berth)}
          onClose={() => setRaidFor(null)}
        />
      )}

      {crewFor !== null && (
        <CrewPanel
          shipId={crewFor}
          ownerId={visitor ? visitor.attackerId : (playerId ?? null)}
          targetId={visitor ? visitor.targetId : null}
          active={crewAt(crewFor - 1)}
          fishName={shipFish?.name}
          onDone={(text) => { if (visitor) visitor.onNotice?.(text, "support"); else note(text); }}
          onClose={() => setCrewFor(null)}
        />
      )}
      {sellFor !== null && (
        <div className="fleet-modal" role="dialog" aria-modal="true" aria-label="بيع السفينة" onClick={() => setSellFor(null)}>
          <section className="sell-panel" dir="rtl" onClick={(event) => event.stopPropagation()}>
            <img src={activeHull} alt="" width={1024} height={640} />
            <h2>بيع السفينة؟</h2>
            <p>ستحصل على {fmt(Math.floor((liveCatalog.find((x) => x.id === catalogId)?.price ?? equippedShip.price) / 2))} عملة ذهبية (نصف سعرها)، وتعود سفينة البداية لأرصفتك.</p>
            <div>
              <Button variant="destructive" onClick={() => { const id = catalogId; setSellFor(null); playSfx("click", 0.8); void sellShip(id).then((r) => note(r.ok ? `بِعت السفينة مقابل ${fmt(r.data)} ذهب` : r.error)); }}>تأكيد البيع</Button>
              <Button variant="secondary" onClick={() => setSellFor(null)}>إلغاء</Button>
            </div>
          </section>
        </div>
      )}
      {ownerNote && !visitor && (
        <div role="status" style={{ position: "absolute", left: "50%", bottom: "16%", transform: "translateX(-50%)", zIndex: 30, padding: "8px 18px", borderRadius: 14, fontWeight: 900, fontSize: 14, color: "#fff", background: "rgba(10,14,28,.9)", border: "1.5px solid rgba(255,215,122,.6)", pointerEvents: "none", whiteSpace: "nowrap" }}>{ownerNote}</div>
      )}
      {haul && (
        <div className="fleet-modal" role="dialog" aria-modal="true" aria-label="نتيجة الصيد" onClick={() => setHaul(null)}>
          <section className="tos-haul" dir="rtl" onClick={(e) => e.stopPropagation()}>
            <img className="tos-haul-art" src={catchArt} alt="القارب عاد بالصيد إلى الشاطئ" width={1024} height={640} />
            <h2>عاد القارب بالصيد!</h2>
            <ul>
              {haul.map((h) => { const f = FISH.find((x) => x.id === h.id) ?? FISH[0]!; return <li key={h.id}><img src={f.img} alt="" style={fishImgStyle(f)} /><strong>{f.name}</strong><span>×{h.qty}</span></li>; })}
            </ul>
            <p>{haulSaved === false ? "سجّل دخولك لحفظ صيدك في سوق السمك" : "أُضيف الصيد إلى سوق السمك"}</p>
            <button type="button" className="tos-btn" onClick={() => setHaul(null)}>استلام</button>
          </section>
        </div>
      )}
    </div>
  );
}

/**
 * غرفة الطاقم: تفعيل طاقم اشتريته من المتجر على هذه السفينة.
 * - على سفنك: كل الأنواع (بحار، حظ، لص، حارس، مصلح).
 * - على سفينة قبطان آخر: الحارس والمصلح فقط (هدية دعم).
 */
function CrewPanel({ shipId, ownerId, targetId, active, fishName, onDone, onClose }: {
  shipId: number;
  ownerId: string | null;
  targetId: string | null;
  active: CrewAssignment[];
  fishName?: string | undefined;
  onDone: (text: string) => void;
  onClose: () => void;
}) {
  const art = useArtworkMap();
  const gear = useGear(ownerId);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const forOther = !!targetId;
  const list = STORE_ITEMS.filter((i) => i.category === "crew" && (!forOther || CREW_FOR_OTHERS.includes(i.role as never)));

  const activate = async (item: StoreItem) => {
    setBusy(item.id); setMsg(null);
    const r = await hireCrew(item.id, targetId, shipId - 1);
    setBusy(null);
    if (!r.ok) { setMsg(r.error); return; }
    playSfx("click", 0.8);
    const text = r.data.role === "repair"
      ? `🔧 ${item.name} أصلح السفينة ${shipId} (+${r.data.healed ?? 0})`
      : `${ROLE_ICON[r.data.role] ?? "✓"} ${item.name} يعمل على السفينة ${shipId}${forOther ? " عند صديقك" : ""}`;
    onDone(text);
    onClose();
  };

  return (
    <div className="daily-overlay crew-overlay" role="dialog" aria-modal="true" aria-label={`طاقم السفينة ${shipId}`} onClick={onClose} dir="rtl" style={{ pointerEvents: "auto" }}>
      <div className="daily-panel crew-war" onClick={(event) => event.stopPropagation()}>
        <button type="button" aria-label="إغلاق" onClick={onClose} className="tos-x"><X className="h-4 w-4" /></button>
        <header className="daily-head">
          <span className="daily-kicker">{forOther ? "دعم قبطان صديق" : `نداء الحرب · السفينة ${shipId}`}</span>
          <h2 className="daily-title">غرفة الطاقم</h2>
          <div className="daily-streak"><b>{active.length}</b><span>{fishName && !forOther ? `بحار على السطح · تصطاد ${fishName}` : "بحار على السطح"}</span></div>
        </header>
        {active.length > 0 && (
          <div className="crew-active">
            {active.map((c) => (
              <span key={c.id} className="crew-chip">{ROLE_ICON[c.role] ?? "👤"} {STORE_ITEMS.find((i) => i.id === c.item_id)?.name ?? c.role} · {timeLeftLabel(c.expires_at)}</span>
            ))}
          </div>
        )}
        {msg && <p className="gate-note" role="alert">{msg}</p>}
        <ul className="crew-war-list">
          {list.map((item, index) => {
            const have = gear.items[item.id] ?? 0;
            const on = active.some((c) => c.item_id === item.id);
            return (
              <li key={item.id} className={on ? "crew-war-card on" : "crew-war-card"} style={{ animationDelay: `${index * 70}ms` }}>
                <span className="crew-war-photo"><img src={art[`store:${item.id}:idle`] || CREW_ART_MAP[item.art] || CREW_ART[index % CREW_ART.length]} alt="" /></span>
                <strong>{ROLE_ICON[item.role]} {item.name}</strong>
                <small>{item.desc}</small>
                <span className="crew-war-meta">{item.hours ? `${item.hours} ساعة` : "فوري"} · {have > 0 ? `عندك ×${have}` : `${fmt(item.price)} ${item.currency === "gem" ? "💎" : "🪙"}`}</span>
                <button type="button" className="tos-btn crew-war-btn" disabled={have <= 0 || busy !== null} onClick={() => void activate(item)}>
                  {busy === item.id ? "..." : have > 0 ? (forOther ? "إرسال" : on ? "تمديد ⚔" : "جنّده") : "من المتجر"}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** يقرأ منتجاً مجهّزاً لقبطان (مثل الدرع) ويتحدث لحظياً عند تغييره. */
function useLoadoutItem(playerId: string | null | undefined, slot: string) {
  const [itemId, setItemId] = useState<string | null>(null);
  useEffect(() => {
    if (!playerId) { setItemId(null); return; }
    let alive = true;
    const db = supabase as unknown as { from: (t: string) => any };
    const load = async () => {
      const { data } = await db.from("player_loadout").select("item_id").eq("player_id", playerId).eq("slot", slot).maybeSingle();
      if (alive) setItemId((data as { item_id?: string } | null)?.item_id ?? null);
    };
    void load();
    const onUpdate = () => void load();
    window.addEventListener(GEAR_UPDATED, onUpdate);
    const ch = supabase
      .channel(`loadout-${slot}-${playerId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "player_loadout", filter: `player_id=eq.${playerId}` } as never, onUpdate)
      .subscribe();
    return () => { alive = false; window.removeEventListener(GEAR_UPDATED, onUpdate); void supabase.removeChannel(ch); };
  }, [playerId, slot]);
  return itemById(itemId) ?? null;
}

/**
 * الدرع فوق السفينة عند الضربة:
 * ينزل من فوق لتحت حتى يغطي السفينة كاملة، يتلقى الضربة، ثم يرتفع من تحت لفوق ويختفي حتى الضربة التالية.
 */
/** يحسب مقاس وموضع قبة الدرع من حدود الهيكل (bbox نسبي لصورة 1024×640) */
function shieldFit(box: [number, number, number, number] | null) {
  if (!box) return { width: "150%", style: undefined as CSSProperties | undefined };
  const [bx, by, bw, bh] = box;
  const FRAME_AR = 640 / 1024;           // ارتفاع/عرض صورة السفينة
  const byWidth = (bw * 1.14) / 0.68;    // عرض القبة = 68% من عرض الدرع
  const byHeight = (bh * FRAME_AR * 1.12) / 0.31; // ارتفاع القبة ≈ 31% من عرض الدرع
  const w = Math.min(2.6, Math.max(1.05, byWidth, byHeight));
  const cx = bx + bw / 2;
  const bottom = Math.min(1, by + bh * 0.96);
  return { width: `${(w * 100).toFixed(1)}%`, style: { left: `${(cx * 100).toFixed(1)}%`, top: `${(bottom * 100).toFixed(1)}%`, transform: "translate(-50%,-77%)" } as CSSProperties };
}

function FleetShield({ tier, flip, box }: { tier: 1 | 2 | 3 | 4 | 5; flip: boolean; box?: [number, number, number, number] | null }) {
  const [state, setState] = useState<ShieldState>("spawn");
  const [trigger, setTrigger] = useState(0);
  const [phase, setPhase] = useState<"down" | "up" | "gone">("down");
  useEffect(() => {
    const a = window.setTimeout(() => { setState(tier === 5 ? "reflect" : "hit"); setTrigger((n) => n + 1); }, 420);
    const b = window.setTimeout(() => setPhase("up"), 2100);
    const c = window.setTimeout(() => setPhase("gone"), 2800);
    // صوت ارتداد الدرع (ضع ملف الصوت في public/sfx/shield-deflect.mp3)
    try { const au = new Audio("/sfx/shield-deflect.mp3"); au.volume = 0.6; void au.play().catch(() => undefined); } catch { /* بلا صوت */ }
    return () => { window.clearTimeout(a); window.clearTimeout(b); window.clearTimeout(c); };
  }, [tier]);
  if (phase === "gone") return null;
  return (
    <span className={`fleet-shield shield-veil ${phase === "down" ? "shield-veil-down" : "shield-veil-up"}`} style={flip ? { transform: "scaleX(-1)" } : undefined} aria-hidden="true">
      {(() => { const fit = shieldFit(box ?? null); return <ShieldOverlay tier={tier} state={state} trigger={trigger} impact={{ x: 250, y: 110 }} width={fit.width} {...(fit.style ? { style: fit.style } : {})} />; })()}
    </span>
  );
}

/**
 * نافذة الأسلحة: المدفع الأساسي مجاني دائمًا + كل سلاح تملكه من المتجر.
 * الضرر الحقيقي يحسبه الخادم من قوة السلاح − درع الخصم.
 */
function WeaponPicker({ shipNo, owned, art, onPick, onClose }: {
  shipNo: number;
  owned: Record<string, number>;
  art: Record<string, string>;
  onPick: (item: StoreItem | null) => void;
  onClose: () => void;
}) {
  const list = STORE_ITEMS.filter((i) => i.category === "weapon");
  return (
    <div className="lux-overlay" role="dialog" aria-modal="true" aria-label="اختر سلاحك" onClick={onClose} dir="rtl">
      <section className="lux-panel lux-panel-war" onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="إغلاق" onClick={onClose} className="lux-x"><X className="h-4 w-4" /></button>
        <header className="lux-head">
          <span className="lux-kicker"><Crosshair size={14} /> الهدف: السفينة {shipNo}</span>
          <h2>اختر سلاحك</h2>
        </header>
        <ul className="lux-grid">
          <li style={{ animationDelay: "0ms" }}>
            <button type="button" className="lux-card" onClick={() => onPick(null)}>
              <span className="lux-card-art"><img src={art["store:weapon-cannon:idle"] || "/store-items/weapon-cannon.png"} alt="" onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = "hidden"; }} /></span>
              <strong>المدفع الأساسي</strong>
              <small>مجاني · ضرر 120</small>
            </button>
          </li>
          {list.map((item, i) => {
            const have = owned[item.id] ?? 0;
            return (
              <li key={item.id} style={{ animationDelay: `${(i + 1) * 45}ms` }}>
                <button type="button" className={`lux-card${have > 0 ? "" : " locked"}`} disabled={have <= 0} onClick={() => onPick(item)}>
                  <span className="lux-card-art"><img src={art[`store:${item.id}:idle`] || `/store-items/${item.id}.png`} alt="" onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = "hidden"; }} /></span>
                  <strong>{item.name}</strong>
                  <small>{have > 0 ? `قوة +${item.power}` : "اشتره من المتجر"}</small>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/**
 * نافذة السرقة: اختر سفينة راسية من أسطولك لترسلها تنهب سفينة العدو.
 * الغارة تظهر في محيط العدو له ولأي زائر يمر لحظتها.
 */
function RaidPicker({ shipNo, mine, myShipId, art, now, onPick, onClose }: {
  shipNo: number;
  mine: OceanShip[];
  myShipId: number;
  art: Record<string, string>;
  now: number;
  onPick: (berth: number) => void;
  onClose: () => void;
}) {
  const meta = fleetCatalog.find((x) => x.id === myShipId) ?? fleetCatalog[0]!;
  const src = resolveShipArtwork(art, meta.id, "idle", meta.hull);
  return (
    <div className="lux-overlay" role="dialog" aria-modal="true" aria-label="اختر سفينة الغارة" onClick={onClose} dir="rtl">
      <section className="lux-panel lux-panel-raid" onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="إغلاق" onClick={onClose} className="lux-x"><X className="h-4 w-4" /></button>
        <header className="lux-head">
          <span className="lux-kicker"><ShipIcon size={14} /> غارة على السفينة {shipNo}</span>
          <h2>أرسل سفينة للسرقة</h2>
          <p>السفينة يجب أن تكون راسية في ميناءك وسليمة. الحارس يصد الغارة.</p>
        </header>
        {mine.length === 0 ? (
          <p className="lux-empty">افتح محيطك مرة واحدة أولًا حتى تجهز سفنك</p>
        ) : (
          <ul className="lux-grid lux-grid-3">
            {mine.slice(0, 3).map((s, berth) => {
              const hp = effectiveHp(s, now);
              const ready = (s.state ?? "docked") === "docked" && hp > 0;
              const why = hp <= 0 ? "غارقة" : (s.state ?? "docked") !== "docked" ? "في البحر" : `الصحة ${fmt(hp)}`;
              return (
                <li key={berth} style={{ animationDelay: `${berth * 70}ms` }}>
                  <button type="button" className={`lux-card${ready ? "" : " locked"}`} disabled={!ready} onClick={() => onPick(berth)}>
                    <span className="lux-card-art lux-card-ship"><img src={src} alt="" /></span>
                    <strong>سفينتك {berth + 1}</strong>
                    <small>{why}</small>
                    <span className="lux-hp"><i style={{ width: `${Math.round((hp / (s.maxHp || 1)) * 100)}%` }} /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
