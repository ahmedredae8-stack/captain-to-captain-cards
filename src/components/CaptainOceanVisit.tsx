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
import { sendGift } from "@/lib/gear";
import { fmt } from "@/lib/ships";
import "@/styles/game-systems.css";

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
  const [giftOpen, setGiftOpen] = useState(false);
