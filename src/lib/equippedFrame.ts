/**
 * equippedFrame.ts — الإطارات المملوكة والمجهّزة تُقرأ من حساب اللاعب في Supabase
 * (players.owned_frames و players.frame_index). لم يعد هناك أي حفظ في localStorage،
 * لذلك ما تراه أنت هو نفسه ما يراه باقي اللاعبين، وعلى أي جهاز.
 */
import { useSyncExternalStore } from "react";
import { clampTheme } from "./luxuryCosmetics";
import { getPlayerSnapshot, patchPlayer, subscribePlayerStore } from "@/hooks/usePlayer";
import { buyFrame, equipFrameOnServer, type RpcResult } from "@/lib/economy";

type Snap = { equipped: number; owned: number[] };

const EMPTY: Snap = { equipped: 0, owned: [0] };
let lastPlayer: unknown = undefined;
let lastSnap: Snap = EMPTY;

function getSnap(): Snap {
  const p = getPlayerSnapshot();
  if (p === lastPlayer) return lastSnap;
  lastPlayer = p;
  if (!p) {
    lastSnap = EMPTY;
    return lastSnap;
  }
  const owned = Array.from(new Set([0, ...((p.owned_frames ?? []) as number[]).map(clampTheme)]));
  const eq = clampTheme(p.frame_index ?? 0);
  lastSnap = { equipped: owned.includes(eq) ? eq : 0, owned };
  return lastSnap;
}

/** شراء إطار من الخادم (يخصم السعر ويجهّزه). */
export async function purchaseFrame(i: number): Promise<RpcResult<{ frame: number }>> {
  return buyFrame(clampTheme(i));
}

/** @deprecated الإطار يُمنح فقط عبر purchaseFrame بعد الدفع على الخادم. */
export const grantFrame = (_i: number) => undefined;

/** تجهيز إطار تملكه — يُحفظ في حسابك ويظهر للجميع فوراً. */
export const equipFrame = async (i: number): Promise<RpcResult<number>> => {
  const k = clampTheme(i);
  const snap = getSnap();
  if (!snap.owned.includes(k)) return { ok: false, error: "لا تملك هذا الإطار" };
  if (snap.equipped === k) return { ok: true, data: k };
  const before = snap.equipped;
  patchPlayer({ frame_index: k });
  const r = await equipFrameOnServer(k);
  if (!r.ok) patchPlayer({ frame_index: before });
  return r;
};

export const getEquippedFrame = () => getSnap().equipped;

const getServerSnap = (): Snap => EMPTY;
export const useFrameState = (): Snap => useSyncExternalStore(subscribePlayerStore, getSnap, getServerSnap);
/** رقم الإطار المجهّز حالياً للاعب الحالي */
export const useEquippedFrame = (): number => useFrameState().equipped;
