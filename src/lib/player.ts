import { supabase } from "@/integrations/supabase/client";

export type Player = {
  id: string;
  name: string;
  theme_id: string;
  last_seen: string;
  created_at: string;
  avatar_index?: number;
  avatar_url?: string | null;
  score?: number;
  sea_world?: string | null;
  active_fleet?: number[] | null;
  coins?: number;
  gems?: number;
  /** الإطار المجهّز (0–20) — يراه باقي اللاعبين عند زيارة محيطك. */
  frame_index?: number | null;
  /** إعدادات أمواج البحر كما في استوديو البحر (amp, spd, foam...). */
  sea_params?: Record<string, number> | null;
  /* الحقول التالية يكتبها الخادم فقط (ملف 0005_real_economy.sql) */
  xp?: number;
  level?: number;
  owned_frames?: number[] | null;
  owned_ships?: number[] | null;
  damage_dealt?: number;
  fish_caught?: number;
  duel_wins?: number;
  daily_streak?: number;
  daily_last?: string | null;
};

export type Friendship = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted" | "declined";
  created_at: string;
};

export type Message = {
  id: string;
  sender_id: string;
  recipient_id: string | null;
  body: string;
  created_at: string;
};

const KEY = "island.player.id";

export function loadPlayerId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(KEY);
}

export function savePlayerId(id: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, id);
}

export function clearPlayer() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}

/** Fetch the stored player (or null when the row disappeared). */
export async function fetchPlayer(id: string): Promise<Player | null> {
  const { data } = await supabase.from("player_public_profiles").select("*").eq("id", id).maybeSingle();
  return (data as Player) ?? null;
}

/** Create a player with the chosen nickname (fails when taken). */
export async function createPlayer(name: string): Promise<{ player?: Player; error?: string }> {
  const clean = name.trim().replace(/\s+/g, " ");
  if (clean.length < 2 || clean.length > 20) return { error: "الاسم يجب أن يكون بين حرفين و20 حرفًا" };

  const { data, error } = await supabase
    .from("players")
    .insert({ name: clean })
    .select("*")
    .single();

  if (error) {
    return { error: error.code === "23505" ? "هذا الاسم محجوز، جرّب اسمًا آخر" : "تعذّر إنشاء اللاعب" };
  }
  savePlayerId((data as Player).id);
  return { player: data as Player };
}

export async function touchPresence(id: string) {
  await supabase.from("players").update({ last_seen: new Date().toISOString() }).eq("id", id);
}

export function isOnline(lastSeen: string) {
  return Date.now() - new Date(lastSeen).getTime() < 45_000;
}

export function initials(name: string) {
  return name.trim().slice(0, 2).toUpperCase();
}

export function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" });
}

/** Persist the player's chosen background to their account. */
export async function saveThemeToAccount(id: string, themeId: string) {
  await supabase.from("players").update({ theme_id: themeId }).eq("id", id);
}

/** Persist the captain's chosen default portrait. */
export async function saveAvatarToAccount(id: string, avatarIndex: number) {
  await supabase.from("players").update({ avatar_index: avatarIndex }).eq("id", id);
}

export async function saveAvatarUrl(id: string, url: string | null) {
  await supabase.from("players").update({ avatar_url: url } as never).eq("id", id);
}

export async function saveSeaWorldToAccount(id: string, worldId: string) {
  await supabase.from("players").update({ sea_world: worldId }).eq("id", id);
}

/**
 * الإطار المجهّز يُحفظ عبر الخادم (يتحقق أنك تملكه).
 * @deprecated استخدم equipFrameOnServer من economy.ts
 */
export async function saveFrameToAccount(_id: string, frameIndex: number) {
  const safe = Number.isInteger(frameIndex) && frameIndex >= 0 && frameIndex <= 20 ? frameIndex : 0;
  await supabase.rpc("equip_frame" as never, { _frame: safe } as never);
}

/** حفظ عالم البحر وإعدادات الأمواج معاً ليرى الزائر نفس بحرك بالضبط. */
export async function saveSeaLookToAccount(id: string, worldId: string, params: Record<string, unknown> | null | undefined) {
  const clean: Record<string, number> = {};
  for (const [k, v] of Object.entries(params ?? {})) if (typeof v === "number" && Number.isFinite(v)) clean[k] = v;
  await supabase.from("players").update({ sea_world: worldId, sea_params: clean } as never).eq("id", id);
}

/** السفينة المجهزة تُحفظ عبر الخادم (يتحقق أنك تملكها). */
export async function saveActiveFleetToAccount(_id: string, fleetIds: number[]) {
  const shipId = Number(fleetIds?.[0]);
  if (!Number.isInteger(shipId) || shipId <= 0) return;
  await supabase.rpc("equip_ship" as never, { _ship_id: shipId } as never);
}

/** شراء سفينة: السعر يحدده الخادم، والعميل يرسل رقم السفينة فقط. */
export async function buyShipOnAccount(_playerId: string, catalogId: number, _price?: number, _currency?: string) {
  const { data, error } = await supabase.rpc("buy_ship" as never, { _ship_id: catalogId } as never);
  return { data, error };
}
