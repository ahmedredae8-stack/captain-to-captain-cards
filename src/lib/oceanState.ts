// src/lib/oceanState.ts
// حالة الأسطول الحية: مكان كل سفينة وحالتها وصحتها، محفوظة في قاعدة البيانات ومبثوثة مباشرة للزوار.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type ShipState = "docked" | "sailingOut" | "turning" | "casting" | "fishing" | "hauling" | "sailingHome" | "sold";
export type ShipFx = "normal" | "shine" | "recovering" | "damaged" | "wrecked";

export type OceanShip = {
  berth: number;
  state: ShipState;
  at: number;
  hp: number;
  maxHp: number;
  hpAt: number;
  repairedAt?: number;
  hitAt?: number;
  /** نهاية رحلة الصيد الحالية (ms) — يحددها الخادم. */
  tripEndsAt?: number | null;
  tripStartedAt?: number | null;
};

export type OceanState = { player_id: string; ship_id: number; ships: OceanShip[]; updated_at: string; profile_rev?: string };

/** التعافي التلقائي: 2% من الصحة القصوى كل دقيقة (نفس معادلة قاعدة البيانات). */
export const REGEN_PER_MIN = 0.02;
/** تكلفة الإصلاح الفوري بالذهب لكل نقطة صحة مفقودة. */
export const REPAIR_GOLD_PER_HP = 5;
/** ضرر ضربة المدفع الواحدة على سفينة العدو. */
export const CANNON_DAMAGE = 120;

/** الحالات التي تكون فيها السفينة في نهاية مسارها داخل البحر. */
export const AT_SEA: ShipState[] = ["sailingOut", "turning", "casting", "fishing", "hauling"];
/** الحالات التي تكون فيها مقدمة السفينة مستديرة نحو الشاطئ. */
export const FACING_SHORE: ShipState[] = ["turning", "casting", "fishing", "hauling", "sailingHome"];
export const BUSY: ShipState[] = ["sailingOut", "turning", "casting", "hauling", "sailingHome"];

/** السفينة الغارقة تبقى غارقة (والجزيرة محترقة إذا غرقت الثلاث) 10 دقائق قبل أن يبدأ التعافي التلقائي — أو حتى تُصلح. */
export const WRECK_HOLD_MS = 10 * 60_000;

export function effectiveHp(s: Pick<OceanShip, "hp" | "maxHp" | "hpAt">, now = Date.now()): number {
  const max = s.maxHp || 1000;
  const from = (s.hpAt || now) + ((s.hp ?? max) <= 0 ? WRECK_HOLD_MS : 0);
  const gained = Math.floor((max * REGEN_PER_MIN * Math.max(0, now - from)) / 60000);
  return Math.max(0, Math.min(max, (s.hp ?? max) + gained));
}

export function shipFx(s: OceanShip | undefined, now = Date.now()): ShipFx {
  if (!s) return "normal";
  const hp = effectiveHp(s, now);
  const ratio = hp / (s.maxHp || 1000);
  if (hp <= 0) return "wrecked";
  if (ratio < 0.35) return "damaged";
  if (ratio < 1) return "recovering";
  if (s.repairedAt && now - s.repairedAt < 90_000) return "shine";
  return "normal";
}

/** عند إعادة فتح اللعبة: السفينة التي كانت في منتصف حركة تُكمل حركتها فوراً. */
export function settleState(state: ShipState): ShipState {
  if (state === "sailingOut" || state === "turning" || state === "casting") return "fishing";
  if (state === "hauling" || state === "sailingHome") return "docked";
  return state;
}

function cleanShips(raw: unknown): OceanShip[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 3).map((r, i) => {
    const o = (r ?? {}) as Record<string, unknown>;
    const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
    const now = Date.now();
    return {
      berth: i,
      state: (typeof o["state"] === "string" ? o["state"] : "docked") as ShipState,
      at: num(o["at"], now),
      hp: num(o["hp"], 1000),
      maxHp: num(o["maxHp"], 1000),
      hpAt: num(o["hpAt"], now),
      repairedAt: num(o["repairedAt"], 0),
      hitAt: num(o["hitAt"], 0),
      tripEndsAt: typeof o["tripEndsAt"] === "number" ? (o["tripEndsAt"] as number) : null,
      tripStartedAt: typeof o["tripStartedAt"] === "number" ? (o["tripStartedAt"] as number) : null,
    };
  });
}

function cleanState(row: unknown): OceanState | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  return {
    player_id: String(r["player_id"] ?? ""),
    ship_id: typeof r["ship_id"] === "number" ? r["ship_id"] : 1,
    ships: cleanShips(r["ships"]),
    updated_at: String(r["updated_at"] ?? ""),
    profile_rev: String(r["profile_rev"] ?? ""),
  };
}

const db = supabase as unknown as {
  from: (t: string) => any;
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  channel: typeof supabase.channel;
  removeChannel: typeof supabase.removeChannel;
};

export async function loadOceanState(playerId: string): Promise<OceanState | null> {
  const { data } = await db.from("player_ocean_state").select("*").eq("player_id", playerId).maybeSingle();
  return cleanState(data);
}

export async function initOcean(playerId: string, shipId: number, maxHp: number): Promise<OceanShip[] | null> {
  const { data, error } = await db.rpc("ocean_init", { _player: playerId, _ship_id: shipId, _max_hp: Math.round(maxHp) });
  if (error) return null;
  return cleanShips(data);
}

export async function setOceanShipState(playerId: string, berth: number, state: ShipState) {
  await db.rpc("ocean_set_state", { _player: playerId, _berth: berth, _state: state });
}

export async function damageEnemyShip(attackerId: string, targetId: string, berth: number, amount = CANNON_DAMAGE): Promise<number | null> {
  const { data, error } = await db.rpc("ocean_damage", { _attacker: attackerId, _target: targetId, _berth: berth, _amount: amount });
  if (error) return null;
  return typeof data === "number" ? data : null;
}

/** إصلاح فوري: الخادم يخصم الذهب ويصلح في نفس العملية (لا خصم بدون إصلاح). */
export async function repairOceanShip(playerId: string, berth: number): Promise<boolean> {
  const { error } = await db.rpc("ocean_repair", { _player: playerId, _berth: berth });
  if (!error) { const { globalRefresh } = await import("@/hooks/usePlayer"); void globalRefresh(); }
  return !error;
}

/** آخر خطأ من الهجوم لعرض سبب واضح (مهلة/غارقة...). */
export async function damageEnemyShipVerbose(attackerId: string, targetId: string, berth: number, amount = CANNON_DAMAGE): Promise<{ hp: number | null; error?: string }> {
  const { data, error } = await db.rpc("ocean_damage", { _attacker: attackerId, _target: targetId, _berth: berth, _amount: amount });
  if (error) { const { economyError } = await import("@/lib/economy"); return { hp: null, error: economyError(error) }; }
  return { hp: typeof data === "number" ? data : null };
}

/** يتابع حالة أسطول لاعب مباشرة (Realtime) مع تحديث احتياطي كل 10 ثوانٍ. */
export function useOceanState(playerId: string | null | undefined) {
  const [state, setState] = useState<OceanState | null>(null);
  useEffect(() => {
    if (!playerId) { setState(null); return; }
    let active = true;
    const load = async () => { const s = await loadOceanState(playerId); if (active) setState(s); };
    void load();
    const ch = db
      .channel(`ocean-${playerId}-${Math.random().toString(36).slice(2, 8)}`)
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "player_ocean_state", filter: `player_id=eq.${playerId}` } as never, (payload: { new?: unknown }) => {
        const next = cleanState(payload?.new);
        if (active && next && next.player_id) setState(next);
      })
      .subscribe();
    const t = window.setInterval(() => { if (!document.hidden) void load(); }, 10_000);
    return () => { active = false; window.clearInterval(t); void db.removeChannel(ch); };
  }, [playerId]);
  return state;
}

/** ساعة خفيفة لإعادة حساب الصحة والتأثيرات أثناء التعافي. */
export function useNow(intervalMs = 2000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), intervalMs); return () => window.clearInterval(t); }, [intervalMs]);
  return now;
}
