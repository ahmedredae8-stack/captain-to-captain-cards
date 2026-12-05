/**
 * economy.ts — كل عمليات المال والممتلكات تمر من هنا إلى دوال Supabase (RPC).
 * المتصفح لا يكتب الذهب أو الجواهر أو الممتلكات بنفسه أبداً؛ الخادم يتحقق ويخصم ويمنح في عملية واحدة.
 * يتطلب ملفات SQL في drizzle/migrations من 0005 حتى 0009 (0009 = الهجوم والسرقة الحية والأسعار).
 */
import { supabase } from "@/integrations/supabase/client";
import { globalRefresh } from "@/hooks/usePlayer";
import type { Player } from "@/lib/player";

export type RpcResult<T> = { ok: true; data: T } | { ok: false; error: string };

const MESSAGES: Record<string, string> = {
  not_signed_in: "سجّل الدخول أولاً",
  not_owner: "هذا ليس حسابك",
  not_enough_gold: "رصيدك من الذهب لا يكفي",
  not_enough_gems: "رصيدك من الجواهر لا يكفي",
  already_owned: "تملكه بالفعل",
  not_owned: "لا تملك هذا العنصر",
  unknown_frame: "إطار غير معروف",
  unknown_ship: "هذه السفينة غير متاحة للبيع",
  not_upgradable: "هذه السفينة لا تُرقّى",
  max_level: "وصلت لأعلى مستوى",
  starter_ship: "سفينة البداية لا تُباع",
  fleet_at_sea: "أسطولك في رحلة صيد — انتظر رجوعه أولاً",
  ocean_not_ready: "محيطك لم يجهز بعد، حاول بعد لحظة",
  target_ocean_not_ready: "محيط هذا القبطان لم يجهز بعد",
  ship_wrecked: "السفينة غارقة — أصلحها أولاً",
  no_trip: "لا توجد رحلة صيد",
  trip_not_finished: "الرحلة لم تنتهِ بعد",
  cooldown: "انتظر قليلاً قبل المحاولة مرة أخرى",
  cannot_attack_self: "لا يمكنك مهاجمة نفسك",
  cannot_plunder_self: "لا يمكنك نهب نفسك",
  ship_not_sunk: "النهب متاح فقط بعد إغراق السفينة",
  use_repair: "استخدم الإصلاح لسفنك",
  not_enough_fish: "لا تملك هذه الكمية",
  unknown_fish: "سمك غير معروف",
  bad_qty: "كمية غير صحيحة",
  bad_berth: "رصيف غير صحيح",
  unknown_item: "هذا المنتج غير متاح",
  not_equippable: "هذا العنصر لا يُجهَّز",
  no_crew: "لا تملك هذا الطاقم — اشتره من المتجر أولاً",
  crew_self_only: "هذا الطاقم يعمل على سفنك فقط — للأصدقاء أرسل حارسًا أو مصلحًا",
  ship_full_hp: "السفينة سليمة بالكامل",
  cannot_gift_self: "لا يمكنك إهداء نفسك",
  gift_limit: "وصلت للحد اليومي للهدايا (5 هدايا)",
  unknown_player: "هذا القبطان غير موجود",
  guarded: "حارس يحمي هذه السفينة من السرقة",
  raid_not_allowed: "السرقة متاحة فقط إذا كانت السفينة غارقة أو في رحلة صيد",
  raider_not_ready: "سفينة الغارة يجب أن تكون راسية في ميناءك وسليمة",
  weapon_not_owned: "لا تملك هذا السلاح — اشتره من المتجر",
  target_sunk: "هذه السفينة غارقة بالفعل — جرّب السرقة",
  not_admin: "هذه العملية للمشرفين فقط",
  bad_price: "سعر غير صحيح",
  bad_currency: "عملة غير صحيحة",
};

/** يحوّل خطأ الخادم لرسالة عربية مفهومة. */
export function economyError(error: unknown): string {
  const raw = String((error as { message?: string } | null)?.message ?? error ?? "");
  for (const key of Object.keys(MESSAGES)) if (raw.includes(key)) return MESSAGES[key]!;
  if (raw.includes("Could not find the function") || raw.includes("PGRST202")) {
    return "قاعدة البيانات تحتاج تحديث: شغّل ملف 0009_ocean_live_combat_and_prices.sql في Supabase";
  }
  return "تعذّرت العملية، حاول مرة أخرى";
}

async function call<T>(fn: string, args: Record<string, unknown> = {}, refresh = true): Promise<RpcResult<T>> {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) return { ok: false, error: economyError(error) };
  if (refresh) void globalRefresh();
  return { ok: true, data: data as T };
}

/* ---------------- المستوى والخبرة ---------------- */
export function levelFromXp(xp: number | null | undefined) {
  const x = Math.max(0, Number(xp) || 0);
  const level = Math.floor(Math.sqrt(x / 100)) + 1;
  const start = 100 * (level - 1) ** 2;
  const next = 100 * level ** 2;
  return { level, pct: Math.round(((x - start) / (next - start)) * 100), toNext: next - x };
}

export const walletOf = (p: Player | null | undefined) => ({
  gold: Math.max(0, Number(p?.coins) || 0),
  gems: Math.max(0, Number(p?.gems) || 0),
});

/* ---------------- الإطارات ---------------- */
export const buyFrame = (frame: number) => call<{ frame: number }>("buy_frame", { _frame: frame });
export const equipFrameOnServer = (frame: number) => call<number>("equip_frame", { _frame: frame });

/* ---------------- السفن ---------------- */
export const buyShip = (shipId: number) => call<{ ship: number }>("buy_ship", { _ship_id: shipId });
export const equipShip = (shipId: number) => call<number>("equip_ship", { _ship_id: shipId });
export const upgradeShip = (shipId: number) => call<number>("upgrade_ship", { _ship_id: shipId });
export const sellShip = (shipId: number) => call<number>("sell_ship", { _ship_id: shipId });

export function ownsShip(p: Player | null | undefined, shipId: number) {
  return shipId === 1 || (Array.isArray(p?.owned_ships) && p!.owned_ships!.includes(shipId));
}
export function equippedShipId(p: Player | null | undefined) {
  const id = Array.isArray(p?.active_fleet) ? Number(p!.active_fleet![0]) : NaN;
  return Number.isInteger(id) && id > 0 ? id : 1;
}

/* ---------------- الصيد وسوق السمك ---------------- */
export const startFishingTrip = (berth: number) => call<number>("start_fishing_trip", { _berth: berth }, false);
export const claimFishingTrip = (berth: number) => call<{ id: string; qty: number }[]>("claim_fishing_trip", { _berth: berth });
export const sellFish = (fishId: string, qty: number) => call<{ gain: number; price: number }>("sell_fish", { _fish_id: fishId, _qty: qty });

export type FishPrices = Record<string, { now: number; base?: number; history: { at: string; price: number }[] }>;
export const fishMarketPrices = () => call<FishPrices>("fish_market_prices", {}, false);

/* ---------------- المكافآت والمهام ---------------- */
export const claimDailyReward = () =>
  call<{ claimed: boolean; streak: number; coins?: number; gems?: number }>("claim_daily_reward");
export const claimQuest = (questId: string) => call<number>("claim_quest", { _quest: questId });

export function canClaimDaily(p: Player | null | undefined) {
  if (!p) return false;
  const today = new Date().toISOString().slice(0, 10);
  return (p.daily_last ?? "") !== today;
}

/* ---------------- المحيط: نهب ودعم ---------------- */
/** يرجع الغنيمة، أو -1 إذا كان حارس يحمي السفينة. */
export const plunderShip = (me: string, target: string, berth: number) =>
  call<number>("ocean_plunder", { _attacker: me, _target: target, _berth: berth });
export const supportShip = (me: string, target: string, berth: number) =>
  call<number>("ocean_support", { _helper: me, _target: target, _berth: berth }, false);

/* ---------------- القتال الثنائي ---------------- */
export const recordDuelResult = (foeId: string, won: boolean) =>
  call<{ rewarded: boolean; coins?: number }>("record_duel_result", { _foe: foeId, _won: won });

/* ---------------- المحيط الحي: هجوم بسلاح وسرقة بسفينة ---------------- */
export type StrikeResult = { dmg: number; hp: number; sunk: boolean; weapon: string };
/** هجوم على سفينة في محيط قبطان آخر. _item = "basic" للمدفع الأساسي المجاني أو معرّف سلاح تملكه. */
export const oceanStrike = (me: string, target: string, berth: number, item: string) =>
  call<StrikeResult>("ocean_strike", { _attacker: me, _target: target, _berth: berth, _item: item });

export type RaidResult = { raider_ship: number; loot: number; blocked: boolean };
/** يرسل سفينة راسية من أسطولك (raiderBerth) لتسرق سفينة العدو الغارقة أو التي في رحلة صيد. */
export const oceanRaid = (me: string, target: string, berth: number, raiderBerth: number) =>
  call<RaidResult>("ocean_raid", { _attacker: me, _target: target, _berth: berth, _raider_berth: raiderBerth });

/* ---------------- الإدارة: الأسعار ---------------- */
export type AdminStoreItemPatch = { id: string; price: number; currency: "coin" | "gem"; hidden: boolean };
export const adminSetStoreItem = (p: AdminStoreItemPatch) =>
  call<string>("admin_set_store_item", { _id: p.id, _price: p.price, _currency: p.currency, _hidden: p.hidden }, false);
export const adminSetFramePrice = (frame: number, currency: "free" | "gold" | "gems", price: number) =>
  call<number>("admin_set_frame_price", { _frame: frame, _currency: currency, _price: price }, false);
