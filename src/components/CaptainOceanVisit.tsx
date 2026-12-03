// src/components/CaptainOceanVisit.tsx
// محيط القبطان كما يراه الزائر — نسخة طبق الأصل وحيّة:
// نفس المسرح، نفس الإطار، نفس عالم البحر وأمواج استوديو البحر، نفس السفن وأماكنها وحالتها وصحتها لحظة بلحظة.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Anchor, ShipWheel } from "lucide-react";
import { TopHud } from "@/components/TopHud";
import SeaScene, { type SeaEngine, type SeaParams } from "@/components/SeaScene";
import { FishingFleet } from "@/components/FishingFleet";
import { useOceanState } from "@/lib/oceanState";
import { activeFleetIds } from "@/lib/captainOcean";
import { getSeaWorld, SEA_WORLDS } from "@/lib/seaWorld";
import { clampTheme } from "@/lib/luxuryCosmetics";
import { defaultTheme, getTheme } from "@/lib/themes";
import { useStageScale } from "@/hooks/useStageScale";
import { supabase } from "@/integrations/supabase/client";
import type { Player } from "@/lib/player";

type Props = {
  player: Player;
  /** حساب الزائر نفسه (للهجوم الحقيقي على السفن). */
  meId?: string | null | undefined;
  live?: boolean;
  isMe?: boolean;
  onClose: () => void;
  onMessage?: (() => void) | undefined;
  onAttack?: (() => void) | undefined;
};

/** نفس أمواج البحر الافتراضية في محيطك عندما لا يحفظ القبطان إعدادات استوديو. */
const HOME_DEFAULT_SEA: SeaParams = { amp: 1.7, spd: 1.5, ref: 1.4, sun: 1, foam: 1.2, rip: 1.4 };

function cleanParams(raw: unknown): SeaParams | null {
  if (!raw || typeof raw !== "object") return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
  return Object.keys(out).length ? (out as SeaParams) : null;
}

const TONE: Record<string, { icon: string; color: string }> = {
  attack: { icon: "⚔️", color: "#ff6b8a" },
  plunder: { icon: "💰", color: "#ffd45a" },
  support: { icon: "🛡️", color: "#5ee0ff" },
  info: { icon: "⚓", color: "#d4a24a" },
};

export function CaptainOceanVisit({ player: initialPlayer, meId, live = false, isMe = false, onClose, onMessage, onAttack }: Props) {
  const stageHost = useStageScale();
  const seaEngine = useRef<SeaEngine | null>(null);
  const [livePlayer, setLivePlayer] = useState<Player>(initialPlayer);
  // أي تغيير يعمله القبطان (إطار، سفينة، بحر، اسم) يغيّر profile_rev فيُعاد جلب ملفه فوراً.
  const ocean = useOceanState(initialPlayer.id);
  const profileRev = ocean?.profile_rev ?? "";
  const [notice, setNotice] = useState<{ text: string; tone: string } | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);

  // البيانات العامة للقبطان من player_public_profiles (جدول players لا يسمح بقراءة حسابات الآخرين).
  useEffect(() => {
    let active = true;
    const load = async () => {
      const { data } = await supabase.from("player_public_profiles").select("*").eq("id", initialPlayer.id).maybeSingle();
      if (active && data) setLivePlayer((prev) => ({ ...prev, ...(data as unknown as Player) }));
    };
    void load();
    const t = window.setInterval(() => { if (!document.hidden) void load(); }, 15_000);
    return () => { active = false; window.clearInterval(t); };
  }, [initialPlayer.id, profileRev]);

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  // النافذة تُرسم مباشرة داخل body (خارج مسرح محيطك المكبَّر بـ transform)
  // حتى لا تظهر حافة محيطك من تحت محيط القبطان. ننتظر التحميل على المتصفح (SSR).
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prevOverflow; };
  }, []);

  // عالم البحر وأمواجه كما حفظها القبطان في استوديو البحر.
  const world = useMemo(() => getSeaWorld(livePlayer.sea_world || SEA_WORLDS[0]?.id), [livePlayer.sea_world]);
  const seaParams = useMemo<SeaParams>(() => cleanParams(livePlayer.sea_params) ?? HOME_DEFAULT_SEA, [livePlayer.sea_params]);
  // الإطار المجهّز الفعلي المحفوظ في حسابه.
  const frameIndex = clampTheme(typeof livePlayer.frame_index === "number" ? livePlayer.frame_index : 0);
  const computedLevel = typeof livePlayer.level === "number" ? livePlayer.level : Math.floor(Math.sqrt(Math.max(0, livePlayer.xp ?? 0) / 100)) + 1;
  // أرصفة السفن تتبع خلفية القبطان (theme_id) تماماً كما في محيطه.
  const laneTheme = getTheme(livePlayer.theme_id || defaultTheme.id);
  const shipId = ocean?.ship_id ?? activeFleetIds(livePlayer.active_fleet)[0] ?? 1;

  const showNotice = (text: string, tone: string) => {
    setNotice({ text, tone });
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2800);
  };
  const tone = TONE[notice?.tone ?? "info"] ?? TONE["info"]!;

  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`محيط ${livePlayer.name}`}
      dir="rtl"
      className="fixed inset-0 select-none overflow-hidden"
      style={{ zIndex: 9999, background: "oklch(0.15 0.04 250)", isolation: "isolate" }}
    >
      <div className="game-root" ref={stageHost}>
        <img src={world.thumb} alt="" aria-hidden="true" className="stage-backdrop" />
        <main className="game-stage relative overflow-hidden bg-[oklch(0.15_0.04_250)]">
          <div className="scene-stage">
            <SeaScene theme={world} params={seaParams} onEngine={(e) => (seaEngine.current = e)} className="scene-video scene-sea" style={{ aspectRatio: "auto", width: "100%", height: "100%" }} />
            <FishingFleet
              themeId={laneTheme.id}
              themeName={laneTheme.name}
              seaEngine={seaEngine}
              visitor={{ targetId: livePlayer.id, attackerId: isMe ? null : (meId ?? null), shipId, onNotice: showNotice }}
            />
          </div>

          <div className="absolute inset-x-0 top-0 z-10 px-1 pt-[max(0.35rem,env(safe-area-inset-top))]">
            <TopHud
              isVisitor={true}
              name={livePlayer.name}
              avatar={livePlayer.avatar_index ?? 0}
              avatarUrl={livePlayer.avatar_url ?? null}
              frameIndex={frameIndex}
              level={computedLevel}
              score={livePlayer.score ?? 0}
              {...(onMessage ? { onMessage } : {})}
              {...(onAttack ? { onAttack } : {})}
              onRetreat={onClose}
              isLive={live || isMe}
            />
          </div>

          {notice && (
            <div role="status" aria-live="polite" className="absolute left-1/2 top-40 z-30 flex -translate-x-1/2 items-center gap-3 rounded-2xl border px-5 py-2.5 shadow-2xl backdrop-blur-xl" style={{ background: "rgba(10,14,28,0.92)", borderColor: tone.color, color: tone.color }}>
              <span className="text-xl">{tone.icon}</span>
              <span className="text-sm font-black text-white">{notice.text}</span>
            </div>
          )}

          <footer className="absolute bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-4 rounded-full border border-white/20 bg-black/70 px-4 py-1.5 text-xs font-bold text-white/90 backdrop-blur-md">
            <div className="flex items-center gap-1.5"><Anchor size={14} className="text-amber-400" /><span>{world.name}</span></div>
            <span className="h-1 w-1 rounded-full bg-white/40" />
            <div className="flex items-center gap-1.5"><ShipWheel size={14} className="text-cyan-400" /><span>أسطول حي</span></div>
            <span className="h-1 w-1 rounded-full bg-white/40" />
            <div className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${live || isMe ? "animate-pulse bg-emerald-400" : "bg-slate-400"}`} /><span>{live || isMe ? "متصل" : "غير متصل"}</span></div>
          </footer>
        </main>
      </div>
    </div>,
    document.body,
  );
}

export default CaptainOceanVisit;
