import React, { useMemo } from "react";
import { clampTheme, frameSVG, LUXURY_THEMES } from "@/lib/luxuryCosmetics";

type Props = {
  themeId?: string;
  themeIndex?: number;
  size?: number;
  className?: string;
  pulse?: boolean;
  children?: React.ReactNode;
};

export function CosmeticFrame({
  themeIndex = 0,
  size = 64,
  className = "",
  pulse = true,
  children,
}: Props) {
  const activeIndex = clampTheme(themeIndex);
  const theme = LUXURY_THEMES[activeIndex] ?? LUXURY_THEMES[0];
  const svgMarkup = useMemo(() => frameSVG(activeIndex), [activeIndex]);

  // Avatar diameter precisely matches the 136/200 ratio of the SVG frame cutout (68%)
  const innerAvatarSize = Math.round(size * 0.68);

  return (
    <div
      className={`relative inline-flex items-center justify-center flex-none ${pulse ? "cosmetic-pulse-sync" : ""} ${className}`}
      style={{
        width: size,
        height: size,
        ["--frame-glow" as any]: theme.gl || "rgba(255, 215, 0, 0.5)",
      }}
    >
      {/* Avatar Content (Center - Synchronized with Frame) */}
      <div
        className="relative z-10 overflow-hidden rounded-full flex items-center justify-center bg-transparent"
        style={{ width: `${innerAvatarSize}px`, height: `${innerAvatarSize}px` }}
      >
        {children}
      </div>

      {/* Complete Animated 21-theme SVG Frame Overlay */}
      <div
        className="absolute inset-0 pointer-events-none z-20 overflow-visible"
        style={{ width: size, height: size }}
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
    </div>
  );
}

export function AvatarPlaceholder() {
  return (
    <span style={{ position: "relative", display: "block", width: "100%", height: "100%", background: "linear-gradient(#4a4580,#27234e)" }}>
      <span style={{ position: "absolute", left: "35%", top: "20%", width: "30%", height: "30%", borderRadius: "50%", background: "#9a94d6" }} />
      <span style={{ position: "absolute", left: "18%", top: "57%", width: "64%", height: "50%", borderRadius: "50% 50% 0 0", background: "#9a94d6" }} />
    </span>
  );
}
