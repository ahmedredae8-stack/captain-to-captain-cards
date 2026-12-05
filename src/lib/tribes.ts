import { supabase } from "@/integrations/supabase/client";

export type Tribe = {
  id: string;
  name: string;
  emblem: string;
  motto: string;
  score: number;
  owner_id: string;
  created_at: string;
};

export type TribeMember = {
  id: string;
  tribe_id: string;
  player_id: string;
  rank: string;
  contribution: number;
  created_at: string;
};

export type MemberRow = TribeMember & { players: { name: string; avatar_index: number; avatar_url?: string | null; frame_index?: number | null } | null };

export const RANKS = ["member", "officer", "leader"] as const;
export type Rank = (typeof RANKS)[number];

export const rankLabel: Record<string, string> = {
  member: "بحّار",
  officer: "ضابط",
  leader: "قائد",
};

export const EMBLEMS = [
  { id: "skull", src: "/__l5e/assets-v1/402ed8cd-d4cd-4291-a942-cdb84abbe4c1/skull.png" },
  { id: "ship", src: "/__l5e/assets-v1/39653550-1f4f-42f0-86c5-d0f656b3b796/cat-ship.png" },
  { id: "chest", src: "/__l5e/assets-v1/772930b6-6633-4188-a545-3c2c59c65536/chest.png" },
  { id: "gem", src: "/__l5e/assets-v1/a7998f4c-5c5e-48cc-8287-befdc38e3ba7/gem.png" },
];

export function emblemSrc(id: string) {
  return EMBLEMS.find((e) => e.id === id)?.src ?? EMBLEMS[0]!.src;
}

export async function listTribes(): Promise<Tribe[]> {
  const { data } = await supabase.from("tribes").select("*").order("score", { ascending: false }).limit(50);
  return (data as Tribe[]) ?? [];
}

export async function myMembership(playerId: string): Promise<TribeMember | null> {
  const { data } = await supabase.from("tribe_members").select("*").eq("player_id", playerId).maybeSingle();
  return (data as TribeMember) ?? null;
}

export async function listMembers(tribeId: string): Promise<MemberRow[]> {
  const { data } = await supabase
    .from("tribe_members")
    .select("*")
    .eq("tribe_id", tribeId)
    .order("contribution", { ascending: false });
  const members = data ?? [];
  if (!members.length) return [];
  // frame_index موجود في العرض العام منذ ملف 0005 (الأنواع المولّدة أقدم منه)
  const { data: profiles } = (await (supabase as unknown as { from: (t: string) => any })
    .from("player_public_profiles")
    .select("id,name,avatar_index,avatar_url,frame_index")
    .in("id", members.map((member) => member.player_id))) as {
    data: { id: string; name: string | null; avatar_index: number | null; avatar_url: string | null; frame_index: number | null }[] | null;
  };
  const byId = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  return members.map((member) => ({
    ...member,
    players: byId.get(member.player_id)
      ? {
          name: byId.get(member.player_id)!.name ?? "",
          avatar_index: byId.get(member.player_id)!.avatar_index ?? 0,
          avatar_url: (byId.get(member.player_id) as { avatar_url?: string | null }).avatar_url ?? null,
          frame_index: (byId.get(member.player_id) as { frame_index?: number | null }).frame_index ?? null,
        }
      : null,
  })) as MemberRow[];
}

export async function createTribe(playerId: string, name: string, emblem: string, motto: string) {
  const clean = name.trim().replace(/\s+/g, " ");
  if (clean.length < 3 || clean.length > 20) return { error: "اسم القبيلة بين 3 و20 حرفًا" };
  const { data, error } = await supabase
    .from("tribes")
    .insert({ name: clean, emblem, motto: motto.slice(0, 80), owner_id: playerId })
    .select("*")
    .single();
  if (error || !data) return { error: "هذا الاسم محجوز، جرّب اسمًا آخر" };
  const tribe = data as Tribe;
  const { error: joinError } = await supabase
    .from("tribe_members")
    .insert({ tribe_id: tribe.id, player_id: playerId, rank: "leader" });
  if (joinError) return { error: "أنت عضو في قبيلة بالفعل" };
  return { tribe };
}

export async function joinTribe(playerId: string, tribeId: string) {
  const { error } = await supabase.from("tribe_members").insert({ tribe_id: tribeId, player_id: playerId });
  return error ? { error: "أنت عضو في قبيلة بالفعل" } : {};
}

export async function leaveTribe(playerId: string) {
  await supabase.from("tribe_members").delete().eq("player_id", playerId);
}

export async function promoteMember(memberId: string, rank: Rank) {
  await supabase.from("tribe_members").update({ rank }).eq("id", memberId);
}

export async function claimTribeQuest(playerId: string, questId: string): Promise<number> {
  const { data, error } = await supabase.rpc("claim_tribe_quest", {
    _player_id: playerId,
    _quest_id: questId,
  });
  return error ? 0 : (data ?? 0);
}

/** Daily tribe quests — progress is contributed by playing the bay. */
export const TRIBE_QUESTS = [
  { id: "catch", label: "اصطياد 20 سمكة للقبيلة", reward: 60 },
  { id: "sell", label: "بيع بضاعة بـ 5000 عملة", reward: 90 },
  { id: "sail", label: "3 رحلات إبحار جماعية", reward: 120 },
] as const;

/* ---------------- دردشة القبيلة الخاصة ----------------
 * جدول tribe_messages: لا يقرأه ولا يكتب فيه إلا أعضاء القبيلة (RLS في ملف 0006).
 */
export type TribeMessage = { id: string; tribe_id: string; sender_id: string; body: string; created_at: string };

export async function listTribeMessages(tribeId: string): Promise<TribeMessage[]> {
  const { data } = await (supabase as unknown as { from: (t: string) => any })
    .from("tribe_messages").select("*").eq("tribe_id", tribeId).order("created_at", { ascending: false }).limit(100);
  return ((data ?? []) as TribeMessage[]).reverse();
}

export async function sendTribeMessage(tribeId: string, senderId: string, body: string) {
  const text = body.trim().slice(0, 500);
  if (!text) return { error: "اكتب رسالة" };
  const { error } = await (supabase as unknown as { from: (t: string) => any })
    .from("tribe_messages").insert({ tribe_id: tribeId, sender_id: senderId, body: text });
  return error ? { error: "تعذّر الإرسال — تأكد أنك ما زلت عضوًا في القبيلة" } : {};
}

/** اشتراك لحظي برسائل القبيلة (كل الـ callbacks قبل subscribe). */
export function subscribeTribeMessages(tribeId: string, onMessage: (m: TribeMessage) => void) {
  const ch = supabase
    .channel(`tribe-chat-${tribeId}-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes" as never, { event: "INSERT", schema: "public", table: "tribe_messages", filter: `tribe_id=eq.${tribeId}` } as never, (payload: { new: TribeMessage }) => onMessage(payload.new))
    .subscribe();
  return () => { void supabase.removeChannel(ch); };
}

export async function kickMember(memberId: string) {
  const { error } = await supabase.from("tribe_members").delete().eq("id", memberId);
  return !error;
}
