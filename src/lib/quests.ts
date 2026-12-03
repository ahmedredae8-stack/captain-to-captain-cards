import { FISH_ART, ACTION_ART } from "@/lib/art";
import { supabase } from "@/integrations/supabase/client";

/**
 * المهام اليومية: التقدم يسجله الخادم تلقائياً عند الفعل الحقيقي
 * (استلام رحلة صيد، بيع سمك، ضربة على محيط قبطان، ترقية سفينة)،
 * والجائزة تُضاف للجواهر في حسابك عند الاستلام. تتجدد كل يوم (UTC).
 */
export type QuestId = "catch" | "sell" | "attack" | "upgrade";

export type Quest = {
  id: QuestId;
  title: string;
  hint: string;
  goal: number;
  gems: number;
  icon: string;
};

export const QUESTS: Quest[] = [
  { id: "catch", title: "استلم 5 رحلات صيد", hint: "أرسل سفنك من الأرصفة واستلم صيدها", goal: 5, gems: 15, icon: ACTION_ART.sail },
  { id: "sell", title: "بِع 3 دفعات صيد", hint: "بِع صيدك في سوق السمك", goal: 3, gems: 20, icon: FISH_ART.tuna },
  { id: "attack", title: "اضرب 3 سفن أعداء", hint: "زر محيط قبطان من سجل القراصنة واضغط هجوم", goal: 3, gems: 25, icon: ACTION_ART.crew },
  { id: "upgrade", title: "طوّر سفينة واحدة", hint: "ارفع مستوى سفينتك من سوق السفن", goal: 1, gems: 40, icon: ACTION_ART.sell },
];

export type QuestState = { progress: Record<QuestId, number>; claimed: QuestId[] };

const empty = (): QuestState => ({ progress: { catch: 0, sell: 0, attack: 0, upgrade: 0 }, claimed: [] });

/** يقرأ تقدم اليوم من الخادم. */
export async function loadQuests(playerId: string | null | undefined): Promise<QuestState> {
  if (!playerId) return empty();
  const day = new Date().toISOString().slice(0, 10);
  const { data } = await supabase
    .from("player_quests" as never)
    .select("quest_id,progress,claimed")
    .eq("player_id", playerId)
    .eq("day", day);
  const s = empty();
  for (const row of (data ?? []) as { quest_id: QuestId; progress: number; claimed: boolean }[]) {
    if (row.quest_id in s.progress) s.progress[row.quest_id] = row.progress;
    if (row.claimed) s.claimed.push(row.quest_id);
  }
  return s;
}

export const isDone = (s: QuestState, q: Quest) => (s.progress[q.id] ?? 0) >= q.goal;
