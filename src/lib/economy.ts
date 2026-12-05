٠/**
 * economy.ts — كل عمليات المال والممتلكات تمر من هنا إلى دوال Supabase (RPC).
 * المتصفح لا يكتب الذهب أو الجواهر أو الممتلكات بنفسه أبداً؛ الخادم يتحقق ويخصم ويمنح في عملية واحدة.
 * يتطلب تشغيل ملف SQL: supabase/migrations/0005_real_economy.sql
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
  raid_not_allowed: "النهب متاح فقط لسفينة غارقة أو في رحلة صيد",
  raider_not_ready: "سفينتك المختارة يجب أن تكون راسية في الميناء وسليمة",
  not_admin: "هذه العملية للمشرفين فقط",
  bad_price: "سعر غير صحيح",
  bad_currency: "عملة غير صحيحة",
  item_not_found: "المنتج غير موجود",
  ship_not_found: "السفينة غير موجودة",
  gems_need_coins: "باقات الجواهر تُباع بالعملات فقط",
};

/** يحوّل خطأ الخادم لرسالة عربية مفهومة. */
export function economyError(error: unknown): string {
  const raw = String((error as { message?: string } | null)?.message ?? error ?? "");
