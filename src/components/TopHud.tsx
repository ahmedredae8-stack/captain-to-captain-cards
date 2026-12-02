// src/components/TopHud.tsx
import React, { useEffect, useState, useMemo, type ReactNode } from "react";
import { clampTheme, getTheme, type LuxuryTheme } from "@/lib/luxuryCosmetics";
import { useEquippedFrame } from "@/lib/equippedFrame";
import { CosmeticFrame } from "@/components/CosmeticFrame";
import { CAPTAINS } from "@/lib/art";

export type TopUpKind = "gold" | "ruby" | "diamond";

type Props = {
  name?: string;
  title?: string;
  avatar?: number | undefined;
  avatarUrl?: string | null | undefined;
  avatarNode?: ReactNode;
  level?: number;
  xpPct?: number;
  rank?: string;
  score?: number;
  coins?: number;
  rubies?: number;
  diamonds?: number;
  gold?: number;
  ruby?: number;
  diamond?: number;
  fishFound?: number;
  fishTotal?: number;
  frameIndex?: number;
  onAvatarClick?: () => void;
  onGiftClick?: () => void;
  onTopUp?: (kind: TopUpKind) => void;
  onOpenStore?: () => void;
  onOpenFrameShop?: () => void;
  onOpenRewards?: () => void;
  hasReward?: boolean;
  hasNewGift?: boolean;
  /* نمط الزيارة لمحيط قبطان آخر */
  isVisitor?: boolean;
  onMessage?: () => void;
  onRetreat?: () => void;
  onAttack?: () => void;
  isLive?: boolean;
};

const fmt = (n: number) => n.toLocaleString("en-US");

function LuxuryCapsule({
  icon,
  value,
  color,
  label,
  onPlus,
  isAction,
  onClick,
  badge,
  disabled,
}: {
  icon: string;
  value?: number;
  color: string;
  label: string;
  onPlus?: (() => void) | undefined;
  isAction?: boolean;
  onClick?: (() => void) | undefined;
  badge?: boolean;
  disabled?: boolean;
}) {
  return (
    <div
      onClick={disabled ? undefined : onClick}
      role={isAction && !disabled ? "button" : undefined}
      tabIndex={isAction && !disabled ? 0 : undefined}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        height: 38,
        padding: onPlus ? "0 6px 0 10px" : "0 12px",
        borderRadius: 14,
        border: `1.5px solid ${color}`,
        color,
        background: "rgba(10, 14, 28, 0.85)",
        boxShadow: `inset 0 0 10px rgba(255,255,255,.06), 0 4px 14px rgba(0,0,0,0.5), 0 0 8px ${color}33`,
        backdropFilter: "blur(10px)",
        WebkitBackdropFilter: "blur(10px)",
        cursor: isAction && !disabled ? "pointer" : "default",
        opacity: disabled ? 0.6 : 1,
        position: "relative",
        transition: "all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)",
      }}
      className={isAction && !disabled ? "hover:scale-105 active:scale-95 cursor-pointer" : ""}
    >
      <span style={{ fontSize: 16 }} aria-hidden="true">
        {icon}
      </span>
      {typeof value === "number" ? (
        <span style={{ fontSize: 13, fontWeight: 900, minWidth: 36, color: "#fff" }}>
          {fmt(value)}
        </span>
      ) : (
        <span style={{ fontSize: 13, fontWeight: 900, color: "#fff", whiteSpace: "nowrap" }}>
          {label}
        </span>
      )}
      {onPlus && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlus();
          }}
          aria-label={`شحن ${label}`}
          style={{
            width: 22,
            height: 22,
            borderRadius: "50%",
            border: 0,
            cursor: "pointer",
            font: "900 15px/1 inherit",
            color: "#10131f",
            background: `linear-gradient(#fff,${color})`,
            boxShadow: `0 2px 6px rgba(0,0,0,0.4), 0 0 8px ${color}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          +
        </button>
      )}
      {badge && (
        <span className="absolute -top-1 -right-1 flex h-3 w-3 pointer-events-none">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500 border border-white" />
        </span>
      )}
    </div>
  );
}

export function TopHud({
  name = "القبطان",
  avatar = 0,
  avatarUrl = null,
  avatarNode,
  level = 1,
  xpPct,
  score,
  coins,
  rubies,
  diamonds,
  gold,
  ruby,
  diamond,
  fishFound,
  fishTotal,
  frameIndex: propFrameIndex,
  onAvatarClick,
  onGiftClick,
  onTopUp,
  onOpenStore,
  onOpenRewards,
  hasReward = true,
  hasNewGift,
  isVisitor = false,
  onMessage,
  onRetreat,
  onAttack,
  isLive = false,
}: Props) {
  const equippedHookIndex = useEquippedFrame();
  const [frameIndex, setFrameIndex] = useState<number>(() => propFrameIndex ?? equippedHookIndex);

  useEffect(() => {
    if (typeof propFrameIndex === "number") {
      setFrameIndex(propFrameIndex);
    } else {
      setFrameIndex(equippedHookIndex);
    }
  }, [propFrameIndex, equippedHookIndex]);

  useEffect(() => {
    if (isVisitor) return;
    const handler = (e: any) => {
      if (typeof e?.detail?.index === "number") {
        setFrameIndex(e.detail.index);
      }
    };
    window.addEventListener("c2c:frame_changed", handler);
    return () => window.removeEventListener("c2c:frame_changed", handler);
  }, [isVisitor]);

  const activeIndex = clampTheme(frameIndex);
  const theme: LuxuryTheme = useMemo(() => getTheme(activeIndex), [activeIndex]);

  const resolvedGold = gold ?? coins ?? 100000;
  const resolvedRuby = ruby ?? rubies ?? 500;
  const resolvedDiamond = diamond ?? diamonds ?? 150;
  const showGiftBadge = hasNewGift ?? hasReward;

  const normalizedPct = typeof xpPct === "number" ? Math.min(100, Math.max(0, xpPct)) : 65;
  const resolvedAvatarSrc = avatarUrl || CAPTAINS[Math.abs(avatar) % CAPTAINS.length];

  return (
    <header
      dir="rtl"
      className="fixed top-2 left-0 right-0 z-40 px-2 sm:px-6 py-1 select-none pointer-events-none font-[Cairo]"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 pointer-events-auto">
        {/* الوحدة الموحدة: إطار الصورة الكبير وبجانبه صفا الموارد والاسم المهيب */}
        <div className="flex items-center gap-3 sm:gap-4 flex-1 max-w-3xl">
          {/* 1. إطار صورة القبطان الكبير والمستقل بكامل حركاته وتوهجه */}
          <div
            className={`relative transition-transform ${isVisitor ? "" : "cursor-pointer hover:scale-105 active:scale-95"} flex-none`}
            onClick={isVisitor ? undefined : (onAvatarClick || onOpenStore)}
            title={isVisitor ? `قبطان المحيط: ${name}` : "إعدادات الحساب والمتجر"}
          >
            <CosmeticFrame themeIndex={activeIndex} size={96} pulse={true}>
              {avatarNode ?? (
                <img
                  src={resolvedAvatarSrc}
                  alt={name}
                  draggable={false}
                  className="w-full h-full object-cover rounded-full"
                />
              )}
            </CosmeticFrame>

            {/* شارة المستوى على طرف الإطار */}
            <span
              className="absolute -bottom-1 -left-1 px-2 py-0.5 text-[11px] font-black rounded-full border border-white/60 shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${theme.f[0]}, ${theme.f[1]})`,
                color: theme.p[2] || "#000",
                boxShadow: `0 2px 8px rgba(0,0,0,0.6), 0 0 10px ${theme.gl}`,
              }}
            >
              Lv {level}
            </span>
          </div>

          {/* 2. الكتلة المجاورة للإطار: مقسومة صفين يملآن ارتفاع الإطار بالكامل */}
          <div className="flex flex-col justify-between h-[96px] py-1 flex-1 min-w-0">
            {/* الصف العلوي: أزرار الموارد للمالك، أو أزرار التفاعل (مراسلة، تحدي، انسحاب) للزائر */}
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              {isVisitor ? (
                <>
                  {onMessage && (
                    <LuxuryCapsule
                      icon="💬"
                      color="#5ee0ff"
                      label="مراسلة"
                      isAction
                      onClick={onMessage}
                    />
                  )}
                  {onAttack && (
                    <LuxuryCapsule
                      icon="⚔️"
                      color={isLive ? "#ff6b8a" : "#64748b"}
                      label={isLive ? "تحدٍ للنزال" : "غير متصل"}
                      isAction={isLive}
                      disabled={!isLive}
                      onClick={isLive ? onAttack : undefined}
                    />
                  )}
                  {onRetreat && (
                    <LuxuryCapsule
                      icon="🚪"
                      color="#ffd45a"
                      label="انسحاب"
                      isAction
                      onClick={onRetreat}
                    />
                  )}
                </>
              ) : (
                <>
                  <LuxuryCapsule
                    icon="🪙"
                    value={resolvedGold}
                    color="#ffd45a"
                    label="الذهب"
                    onPlus={onTopUp ? () => onTopUp("gold") : onOpenStore}
                  />
                  <LuxuryCapsule
                    icon="♦️"
                    value={resolvedRuby}
                    color="#ff6b8a"
                    label="الياقوت"
                    onPlus={onTopUp ? () => onTopUp("ruby") : onOpenStore}
                  />
                  <LuxuryCapsule
                    icon="💎"
                    value={resolvedDiamond}
                    color="#5ee0ff"
                    label="الألماس"
                    onPlus={onTopUp ? () => onTopUp("diamond") : onOpenStore}
                  />
                  <LuxuryCapsule
                    icon="🎁"
                    color="#fbbf24"
                    label="المكافأة"
                    isAction
                    badge={showGiftBadge}
                    onClick={onGiftClick || onOpenRewards}
                  />
                  {typeof fishFound === "number" && typeof fishTotal === "number" && (
                    <div
                      title="الأسماك المكتشفة"
                      className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-black text-white"
                      style={{
                        background: "rgba(10, 14, 28, 0.85)",
                        borderColor: "rgba(255, 255, 255, 0.3)",
                      }}
                    >
                      <span aria-hidden="true">🐟</span>
                      <span>{fishFound}/{fishTotal}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* الصف السفلي: لوحة الاسم الكبيرة الفخمة الممتدة بعرض الموارد لتعكس إطار الثيم */}
            <div
              className="flex items-center justify-between gap-3 px-3.5 py-1.5 rounded-xl border shadow-xl backdrop-blur-md transition-all duration-300"
              style={{
                background: `linear-gradient(135deg, rgba(14, 18, 38, 0.9), rgba(6, 9, 20, 0.95))`,
                borderColor: theme.bd,
                boxShadow: `0 6px 20px rgba(0,0,0,0.65), 0 0 16px ${theme.gl}, inset 0 1px 0 rgba(255,255,255,0.15)`,
              }}
            >
              {/* يمين اللوحة: الرتبة واسم القبطان البارز */}
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="px-2 py-0.5 text-[11px] font-black rounded-md shadow-sm shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${theme.p[0]}, ${theme.p[1]})`,
                    color: theme.p[2] || "#000",
                    border: `1px solid ${theme.bd}`,
                  }}
                >
                  {theme.r}
                </span>
                <span className="text-white font-black text-sm sm:text-base tracking-wide truncate drop-shadow-md">
                  {name}
                </span>
              </div>

              {/* يسار اللوحة: شريط الخبرة أو المجد */}
              <div className="flex items-center gap-2 shrink-0">
                {typeof score === "number" ? (
                  <span className="text-[11px] sm:text-xs font-black text-amber-300 drop-shadow">
                    🏆 {score.toLocaleString("ar")} مجد
                  </span>
                ) : (
                  <>
                    <div className="w-16 sm:w-28 h-2 rounded-full bg-black/60 overflow-hidden border border-white/20">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${normalizedPct}%`,
                          background: `linear-gradient(90deg, ${theme.f[0]}, ${theme.f[1]})`,
                          boxShadow: `0 0 8px ${theme.gl}`,
                        }}
                      />
                    </div>
                    <span className="text-[10px] sm:text-xs font-black text-white/90">
                      {Math.round(normalizedPct)}% XP
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

export default TopHud;
