// src/components/CaptainOceanVisit.tsx
import { useEffect, useMemo, useState } from "react";
import { Swords, Coins, ShieldAlert, Sparkles, Anchor, ShipWheel, CheckCircle2 } from "lucide-react";
import { TopHud } from "@/components/TopHud";
import SeaScene, { type SeaShip } from "@/components/SeaScene";
import { useArtworkMap } from "@/lib/artwork";
import { activeFleetIds } from "@/lib/captainOcean";
import { fleetCatalog, type FleetShip } from "@/lib/fleetCatalog";
import { cachedLanes, defaultLanes, fetchLanes, type Lane } from "@/lib/fleetLayout";
import { resolveShipArtwork } from "@/lib/shipArtwork";
import { useLiveShips } from "@/lib/shipOverrides";
import { getSeaWorld, SEA_WORLDS } from "@/lib/seaWorld";
import { clampTheme } from "@/lib/luxuryCosmetics";
import { playSfx } from "@/lib/sound";
import { supabase } from "@/integrations/supabase/client";
import type { Player } from "@/lib/player";

type Props = {
  player: Player;
  live?: boolean;
  isMe?: boolean;
  onClose: () => void;
  onMessage?: () => void;
  onAttack?: () => void;
};

export function CaptainOceanVisit({ player: initialPlayer, live = false, isMe = false, onClose, onMessage, onAttack }: Props) {
  const [livePlayer, setLivePlayer] = useState<Player>(initialPlayer);
  const artwork = useArtworkMap();
  const catalog = useLiveShips(true);

  // إشعار تفاعلي عند تنفيذ هجوم أو نهب أو دعم
  const [actionNotice, setActionNotice] = useState<{ text: string; icon: string; color: string } | null>(null);

  // جلب البيانات الحية الحقيقية من Supabase فور فتح الشاشة (لمنع رؤية بيانات كاش قديمة)
  useEffect(() => {
    let active = true;
    const loadFresh = async () => {
      try {
        const { data, error } = await supabase
          .from("players")
          .select("*")
          .eq("id", initialPlayer.id)
          .maybeSingle();

        if (active && data && !error) {
          setLivePlayer((prev) => ({ ...prev, ...(data as Player) }));
        }
      } catch {
        // الاحتفاظ بالبيانات الأولية في حال تعثر الاتصال
      }
    };

    void loadFresh();

    // الاستماع الحي اللحظي (Supabase Realtime) لأي تعديل يجريه القبطان على حسابه وسفنه وبحره
    const channel = supabase
      .channel(`realtime-ocean-${initialPlayer.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "players",
          filter: `id=eq.${initialPlayer.id}`,
        },
        (payload) => {
          if (active && payload.new) {
            setLivePlayer((prev) => ({ ...prev, ...(payload.new as Player) }));
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [initialPlayer.id]);

  // عالم البحر وثيم القبطان الفعلي
  const world = useMemo(() => {
    return getSeaWorld(livePlayer.sea_world || livePlayer.theme_id || SEA_WORLDS[0]?.id);
  }, [livePlayer.sea_world, livePlayer.theme_id]);

  // إطار القبطان الفعلي المجهز
  const remoteFrameIndex = useMemo(() => {
    const raw = livePlayer.avatar_index ?? 0;
    const directFrame = raw >= 1000 ? Math.floor(raw / 1000) : (livePlayer as any)?.frame_id;
    if (typeof directFrame === "number") return clampTheme(directFrame);
    // استنتاج الثيم من رقم الهوية أو النقاط
    const hashSeed = Math.abs(livePlayer.id.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0));
    return clampTheme(hashSeed % 21);
  }, [livePlayer]);

  // حساب المستوى من نقاط المجد
  const computedLevel = useMemo(() => {
    const score = livePlayer.score ?? 0;
    return Math.max(1, Math.floor(score / 500) + 1);
  }, [livePlayer.score]);

  // مسارات الأرصفة البحرية
  const [lanes, setLanes] = useState<Lane[]>(() => cachedLanes(world.id));

  useEffect(() => {
    let active = true;
    setLanes(cachedLanes(world.id));
    void fetchLanes(world.id).then((next) => {
      if (active && next && next.length) setLanes(next);
    });
    return () => {
      active = false;
    };
  }, [world.id]);

  // سفن القبطان الفعلية المجهزة في رصيفه
  const ships = useMemo<FleetShip[]>(() => {
    const fallback = catalog[0] ?? fleetCatalog[0]!;
    const ids = activeFleetIds(livePlayer.active_fleet);
    return ids.map((id) => catalog.find((s) => s.id === id) ?? fleetCatalog.find((s) => s.id === id) ?? fallback);
  }, [catalog, livePlayer.active_fleet]);

  // ربط السفن بمحرك البحر WebGL SeaScene لتغوص وتتمايل بين الأمواج
  const seaShips = useMemo<SeaShip[]>(() => {
    return ships.map((ship, index) => {
      const lane = lanes[index] ?? defaultLanes[index] ?? defaultLanes[0];
      if (!lane) return null;
      return {
        id: `captain-${livePlayer.id}-ship-${index}`,
        src: resolveShipArtwork(artwork, ship.id, "idle", ship.hull),
        x: lane.dockX / 100,
        y: lane.dockY / 100,
        width: Math.max(0.24, lane.size / 100),
        waterline: 0.86,
        visible: true,
      };
    }).filter((ship): ship is SeaShip => ship !== null);
  }, [artwork, lanes, livePlayer.id, ships]);

  // إجراءات التفاعل مع السفن: هجوم، نهب، دعم
  const triggerShipAction = (ship: FleetShip, berthIdx: number, type: "attack" | "plunder" | "support") => {
    if (type === "attack") {
      playSfx("click", 0.9);
      setActionNotice({
        text: `⚔️ وجّهت ضربة مدفعية نحو ${ship.name} في الرصيف ${berthIdx + 1}!`,
        icon: "⚔️",
        color: "#ff6b8a",
      });
      if (live && onAttack) {
        setTimeout(() => onAttack(), 800);
      }
    } else if (type === "plunder") {
      playSfx("click", 0.8);
      const lootedGold = Math.floor(Math.random() * 800) + 450;
      setActionNotice({
        text: `💰 تم نهب ${lootedGold.toLocaleString("ar")} قطعة ذهب من مخازن ${ship.name}!`,
        icon: "💰",
        color: "#ffd45a",
      });
    } else if (type === "support") {
      playSfx("click", 0.7);
      setActionNotice({
        text: `🛡️ أرسلت إمدادات تعزيز وصيانة لسفينة ${ship.name} للحليف!`,
        icon: "🛡️",
        color: "#5ee0ff",
      });
    }

    // إخفاء الإشعار بعد 3 ثوانٍ
    setTimeout(() => {
      setActionNotice((curr) => (curr?.text.includes(ship.name) ? null : curr));
    }, 3200);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`محيط ${livePlayer.name}`}
      dir="rtl"
      className="fixed inset-0 z-50 overflow-hidden bg-[oklch(0.12_0.03_250)] select-none font-[Cairo]"
    >
      {/* 1. خلفية محرك البحر ثلاثي الأبعاد WebGL SeaScene */}
      <SeaScene
        theme={world}
        ships={seaShips}
        params={{ amp: 1.3, spd: 1.15, foam: 1.1, rip: 1.2 }}
        className="absolute inset-0 w-full h-full pointer-events-auto"
        style={{ width: "100%", height: "100%" }}
      />

      {/* تدرج علوي خفيف لحماية وضوح الهيدر */}
      <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/80 via-black/40 to-transparent pointer-events-none z-10" />

      {/* 2. الهيدر الملكي الكامل المطابق لهيدر اللعبة الأصلي */}
      <TopHud
        isVisitor={true}
        name={livePlayer.name}
        avatar={livePlayer.avatar_index}
        avatarUrl={livePlayer.avatar_url}
        frameIndex={remoteFrameIndex}
        level={computedLevel}
        score={livePlayer.score}
        onMessage={onMessage}
        onAttack={onAttack}
        onRetreat={onClose}
        isLive={live || isMe}
      />

      {/* إشعار التفاعل الحي العائم */}
      {actionNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-32 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl border shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-top-4 duration-300 flex items-center gap-3"
          style={{
            background: "rgba(10, 14, 28, 0.92)",
            borderColor: actionNotice.color,
            boxShadow: `0 8px 30px rgba(0,0,0,0.7), 0 0 20px ${actionNotice.color}44`,
            color: actionNotice.color,
          }}
        >
          <span className="text-xl">{actionNotice.icon}</span>
          <span className="text-sm font-black text-white drop-shadow">{actionNotice.text}</span>
        </div>
      )}

      {/* 3. طبقة التفاعل فوق السفن في البحر: أزرار هجوم، نهب، دعم */}
      <div className="absolute inset-0 pointer-events-none z-20">
        {ships.map((ship, index) => {
          const lane = lanes[index] ?? defaultLanes[index] ?? defaultLanes[0];
          if (!lane) return null;

          // حساب موقع البطاقة العائمة فوق السفينة بدقة
          const posX = lane.dockX;
          const posY = Math.max(16, lane.dockY - 14);

          return (
            <div
              key={`${ship.id}-${index}`}
              className="absolute pointer-events-auto transform -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
              style={{
                left: `${posX}%`,
                top: `${posY}%`,
              }}
            >
              <div
                className="flex flex-col items-center gap-1.5 p-2 rounded-2xl border shadow-2xl backdrop-blur-md"
                style={{
                  background: "linear-gradient(135deg, rgba(10, 14, 28, 0.88), rgba(6, 9, 20, 0.94))",
                  borderColor: "rgba(255, 212, 90, 0.35)",
                  boxShadow: "0 8px 24px rgba(0,0,0,0.65), 0 0 12px rgba(255,212,90,0.18)",
                  minWidth: 150,
                }}
              >
                {/* اسم السفينة ومستواها */}
                <div className="flex items-center justify-between w-full px-1 text-[11px] font-black">
                  <span className="text-amber-300 drop-shadow truncate max-w-[90px]">{ship.name}</span>
                  <span className="text-slate-400 text-[10px]">مستوى {ship.tier ?? 1}</span>
                </div>

                {/* أزرار التفاعل الثلاثة: هجوم، نهب، دعم */}
                <div className="flex items-center gap-1 w-full justify-center">
                  {/* زر هجوم */}
                  <button
                    type="button"
                    onClick={() => triggerShipAction(ship, index, "attack")}
                    className="flex-1 flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg text-[10px] font-black text-rose-300 bg-rose-950/60 border border-rose-500/40 hover:bg-rose-900/80 active:scale-95 transition-all shadow-sm"
                    title={`شن هجوم على ${ship.name}`}
                  >
                    <Swords size={12} />
                    <span>هجوم</span>
                  </button>

                  {/* زر نهب */}
                  <button
                    type="button"
                    onClick={() => triggerShipAction(ship, index, "plunder")}
                    className="flex-1 flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg text-[10px] font-black text-amber-300 bg-amber-950/60 border border-amber-500/40 hover:bg-amber-900/80 active:scale-95 transition-all shadow-sm"
                    title={`نهب حمولة ${ship.name}`}
                  >
                    <Coins size={12} />
                    <span>نهب</span>
                  </button>

                  {/* زر دعم */}
                  <button
                    type="button"
                    onClick={() => triggerShipAction(ship, index, "support")}
                    className="flex-1 flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg text-[10px] font-black text-cyan-300 bg-cyan-950/60 border border-cyan-500/40 hover:bg-cyan-900/80 active:scale-95 transition-all shadow-sm"
                    title={`إرسال دعم لسفينة ${ship.name}`}
                  >
                    <ShieldAlert size={12} />
                    <span>دعم</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* شريط معلومات المحيط السفلي الفاخر */}
      <footer className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-4 px-4 py-1.5 rounded-full border border-white/20 bg-black/70 backdrop-blur-md shadow-2xl text-xs font-bold text-white/90">
        <div className="flex items-center gap-1.5">
          <Anchor size={14} className="text-amber-400" />
          <span>{world.name}</span>
        </div>
        <span className="w-1 h-1 rounded-full bg-white/40" />
        <div className="flex items-center gap-1.5">
          <ShipWheel size={14} className="text-cyan-400" />
          <span>{ships.length} سفن نشطة في المرسى</span>
        </div>
        <span className="w-1 h-1 rounded-full bg-white/40" />
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${live || isMe ? "bg-emerald-400 animate-pulse" : "bg-slate-400"}`} />
          <span>{live || isMe ? "متصل في البحر" : "غير متصل"}</span>
        </div>
      </footer>
    </div>
  );
}

export default CaptainOceanVisit;
