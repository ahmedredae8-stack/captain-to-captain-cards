import { memo, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { SeaEngine } from "@/components/SeaScene";
import { X } from "lucide-react";

import { fleetCatalog, hulls, type ShipPose, getEquippedShipCode } from "@/lib/fleetCatalog";
import { Anchor, Sailboat, Users, Coins, Swords, ShieldAlert, Hammer, Crosshair, Gem, Ship as ShipIcon } from "lucide-react";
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
import "@/styles/sea-fx.css";
import { SeaFxLayer } from "@/components/SeaFxLayer";
import { ShipConditionLayer, type ShipCondition } from "@/components/ShipConditionLayer";
import { StoreItemArt } from "@/components/StoreItemArt";
import { gemRepairCost, repairShipWithGems } from "@/lib/weather";

import { FleetCalibrator } from "@/components/FleetCalibrator";
import { Button } from "@/components/ui/button";
import { cachedLanes, defaultLanes, fetchLanes, type Lane } from "@/lib/fleetLayout";
import { fmt } from "@/lib/ships";
import { playSfx } from "@/lib/sound";
import { useArtworkMap } from "@/lib/artwork";
import { resolveShipArtwork } from "@/lib/shipArtwork";
import { FISH, CATCHES_UPDATED, fishForShip, fishImgStyle, fishPerTrip, netFreshness } from "@/lib/catches";
import { claimFishingTrip, oceanRaid, oceanStrike, sellShip, startFishingTrip } from "@/lib/economy";
import "@/styles/v11.css";
import catchArt from "@/assets/catch-return.jpg";
import { useLiveShips } from "@/lib/shipOverrides";
import {
  AT_SEA, BUSY, CANNON_DAMAGE, FACING_SHORE, REPAIR_GOLD_PER_HP,
  damageEnemyShipVerbose, effectiveHp, initOcean, repairOceanShip, setOceanShipState, settleState, shipFx,
  useNow, useOceanState, type OceanShip, type ShipState,
} from "@/lib/oceanState";

type FleetShip = { id: number; state: ShipState };
type RaidFx = { id: number; berth: number; src: string; loot: number; blocked: boolean; fx: number; fy: number; tx: number; ty: number; w: number; flip: boolean; steal: number };
/** زمن الإبحار للهدف وزمن العودة (ثوانٍ) */
const RAID_SAIL = 2.4;
/** مدة السرقة حسب قوة سفينة الغارة: الأقوى تنهب أسرع (المستوى 1 ≈ 12 ثانية، المستوى 10 ≈ 4 ثوانٍ) */
const raidStealSeconds = (tier: number | null | undefined) => Math.round(Math.max(4, 12.9 - (Number(tier) || 1) * 0.9));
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

/** مكان هيكل السفينة كما يرسمه محرك البحر فعلًا (بكسل داخل طبقة الأسطول): المنتصف، أعلى الهيكل، العرض والارتفاع */
type HullAnchor = { x: number; top: number; w: number; h: number };

function FishingFleetImpl({ themeId, themeName, seaEngine, playerId, onSpendGold, visitor }: FleetProps) {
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
  /** آخر سلاح استخدمه الزائر: زر الهجوم يطلقه فورًا بلمسة واحدة (undefined = لم يختر بعد) */
  const [lastWeapon, setLastWeapon] = useState<StoreItem | null | undefined>(undefined);
  const lastShot = useRef(0);
  const [strikeBanner, setStrikeBanner] = useState<{ id: number; item: StoreItem | null; name: string; ship: number } | null>(null);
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

  /** أماكن الهياكل المرسومة — تستخدمها الأزرار وشريط الصحة والضربات لتكون على السفينة نفسها بالضبط */
  const anchors = useRef<Record<string, HullAnchor>>({});
  /** حتى متى نعيد قياس مواضع السفن (أثناء الإبحار/الاستدارة أو بعد تغيير حجم الشاشة) */
  const measureUntil = useRef(0);
  useEffect(() => { measureUntil.current = performance.now() + 3400; }, [ships]);

  // Stream each hull's on-screen spot into the WebGL sea so it sinks into the waves.
  // أداء: قياس getBoundingClientRect كل إطار كان يجبر المتصفح على إعادة حساب الصفحة 60 مرة في الثانية؛
  // الآن نقيس فقط وقت الحركة أو تغيير الحجم، وباقي الوقت نعيد استخدام آخر قياس.
  useEffect(() => {
    if (!seaEngine) return;
    let raf = 0, last = performance.now();
    const turn = new Map<string, number>();
    type Box = { id: string; cx: number; cy: number; w: number; flipWant: number; visible: boolean };
    let boxes: Box[] = [];
    let geo: { ox: number; oy: number; sw: number; sh: number } | null = null;
    const host0 = layer.current;
    const ro = typeof ResizeObserver !== "undefined" && host0 ? new ResizeObserver(() => { measureUntil.current = performance.now() + 600; }) : null;
    if (ro && host0) ro.observe(host0);
    measureUntil.current = performance.now() + 3400;
    const measure = (host: HTMLDivElement, canvas: HTMLCanvasElement | null) => {
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const k = host.offsetWidth ? r.width / host.offsetWidth : 1;
      boxes = Array.from(host.querySelectorAll<HTMLElement>("[data-sea-ship]")).map((el) => {
        const b = el.getBoundingClientRect();
        return {
          id: el.dataset["seaShip"]!,
          cx: (b.left + b.width / 2 - r.left) / r.width,
          cy: (b.top + b.height * 0.72 - r.top) / r.height,
          w: b.width / r.width,
          flipWant: el.dataset["shipFlip"] === "1" ? 1 : 0,
          visible: el.dataset["shipWrecked"] !== "1",
        };
      });
      const sr = canvas?.getBoundingClientRect() ?? r;
      geo = { ox: (sr.left - r.left) / k, oy: (sr.top - r.top) / k, sw: sr.width / k, sh: sr.height / k };
      return true;
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const host = layer.current, eng = seaEngine.current;
      if (!host || !eng) return;
      const info = eng.getShips?.() ?? null;
      if (now < measureUntil.current || !boxes.length || !geo) {
        if (!measure(host, info?.canvas ?? null)) return;
      } else {
        // الحالة (استدارة/غرق) تُقرأ من data-attributes بدون إعادة حساب التخطيط
        for (const b of boxes) {
          const el = host.querySelector<HTMLElement>(`[data-sea-ship="${b.id}"]`);
          if (!el) { measureUntil.current = now + 400; continue; }
          b.flipWant = el.dataset["shipFlip"] === "1" ? 1 : 0;
          b.visible = el.dataset["shipWrecked"] !== "1";
        }
      }
      const list = boxes.map((b) => {
        let t = turn.get(b.id) ?? b.flipWant;
        t = b.flipWant > t ? Math.min(b.flipWant, t + dt / 0.82) : Math.max(b.flipWant, t - dt / 0.82);
        turn.set(b.id, t);
        return {
          id: b.id,
          visible: b.visible,
          src: seaHull,
          x: b.cx,
          y: b.cy,
          width: b.w * 0.92,
          squash: Math.max(0.08, Math.abs(Math.cos(Math.PI * t))),
          waterline: 0.86,
          flip: t > 0.5,
        };
      });
      eng.setShips(list);

      // تثبيت الأزرار وشريط الصحة على الهيكل المرسوم فعلًا (مع تمايل الموج)
      if (!info || !geo) return;
      const [IW, IH] = info.space;
      const sx = geo.sw / IW, sy = geo.sh / IH;
      for (const x of info.ships) {
        const wPx = x.w * IW, hPx = wPx * x.asp;
        const a: HullAnchor = {
          x: geo.ox + x.x * IW * sx,
          top: geo.oy + (x.y * IH - x.wl * hPx) * sy,
          w: wPx * sx,
          h: hPx * sy,
        };
        anchors.current[x.id] = a;
        const el = host.querySelector<HTMLElement>(`[data-ship-anchor="${x.id}"]`);
        if (el) {
          el.style.transform = `translate3d(${(a.x - a.w / 2).toFixed(1)}px, ${a.top.toFixed(1)}px, 0)`;
          el.style.width = `${a.w.toFixed(1)}px`;
          el.style.height = `${a.h.toFixed(1)}px`;
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); seaEngine.current?.setShips([]); };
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
  /** لحظة غرق كل سفينة ولحظة إصلاحها — لتشغيل تأثير التدمير/الإصلاح مرة واحدة في وقته */
  const wreckInfo = useRef<Record<number, { wreckedAt: number; repairAt: number; fromBroken: boolean; wasWrecked: boolean | null; seenRepair: number }>>({});
  useEffect(() => {
    if (!remote) return;
    const t = Date.now();
    remote.ships.forEach((s, index) => {
      const hit = s.hitAt ?? 0;
      const prev = seenHits.current[index];
      seenHits.current[index] = hit;
      // أول تحميل لا يشغّل الدرع؛ فقط الضربات الجديدة الحديثة
      if (prev !== undefined && hit > prev && t - hit < 8000) raiseShield(index);
      const w = (wreckInfo.current[index] ??= { wreckedAt: 0, repairAt: 0, fromBroken: false, wasWrecked: null, seenRepair: s.repairedAt ?? 0 });
      const wrecked = effectiveHp(s, t) <= 0;
      if (wrecked && w.wasWrecked === false) w.wreckedAt = hit && t - hit < 8000 ? hit : t; // غرقت الآن → انفجار وتفكك
      if (wrecked && w.wasWrecked === null) w.wreckedAt = 0;                              // كانت غارقة قبل الفتح
      const rep = s.repairedAt ?? 0;
      if (rep > w.seenRepair && t - rep < 8000) { w.repairAt = rep; w.fromBroken = !!w.wasWrecked; }
      w.seenRepair = Math.max(w.seenRepair, rep);
      w.wasWrecked = wrecked;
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
    const a = anchors.current[String(berth + 1)];
    if (seaEngine && a && a.w > 0) return { x: a.x, y: a.top + a.h * 0.5, w: a.w };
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
    launchStrike(berth, weapon, () => {
      flashHit(berth);
      pop(berth, dmg > 0 ? `-${fmt(dmg)}` : "🛡️");
      if (sunk) pop(berth, "💥");
    });
  };
  /** يطلق المقذوف فورًا (بدون انتظار الخادم) ويستدعي impact لحظة الاصطدام */
  const launchStrike = (berth: number, weapon: WeaponId, impact: () => void) => {
    const to = shipPoint(berth);
    const api = weapons.current;
    if (!to || !api) { impact(); return; }
    let done = false;
    const once = () => { if (!done) { done = true; impact(); } };
    void api.fire({ weapon, from: launchPoint(weapon), to, outcome: "hit", track: () => shipPoint(berth) ?? to, onImpact: once, onMissileImpact: (i) => { if (i === 0) once(); } }).then(once).catch(once);
    // أمان: لو لم يصل حدث الاصطدام
    window.setTimeout(once, 2600);
  };

  /** سفينة الغارة: تبحر من طرف الشاشة إلى سفينة العدو، تبقى بجانبها مدة السرقة (حسب قوتها)، ثم ترجع — يراها الجميع */
  const animateRaid = (berth: number, raiderShip: number, loot: number, blocked: boolean) => {
    const to = shipPoint(berth);
    const host = layer.current;
    const meta = fleetCatalog.find((x) => x.id === raiderShip) ?? fleetCatalog[0]!;
    // الغارة المصدودة: الحارس يطردها بعد ثانيتين
    const steal = blocked ? 2 : raidStealSeconds(meta.tier);
    if (!to || !host) { pop(berth, blocked ? "🛡️" : `🪙 ${fmt(loot)}`); return steal; }
    const src = resolveShipArtwork(artwork, meta.id, "idle", meta.hull);
    const fromLeft = to.x > host.offsetWidth / 2;
    const id = Date.now() + Math.random();
    const raid: RaidFx = {
      id, berth, src, loot, blocked, steal,
      fx: fromLeft ? -host.offsetWidth * 0.25 : host.offsetWidth * 1.25,
      fy: host.offsetHeight * 0.9,
