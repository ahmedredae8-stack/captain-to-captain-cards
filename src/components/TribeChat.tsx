/**
 * TribeChat.tsx — دردشة القبيلة الخاصة (لحظية).
 * كل رسالة: صورة القبطان داخل إطاره المشترى + فقاعة بثيم نفس الإطار + الاسم والرتبة والوقت.
 * يعتمد على جدول tribe_messages (RLS: أعضاء القبيلة فقط) ودوال src/lib/tribes.ts.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MessagesSquare, Send } from "lucide-react";
import { CaptainAvatar } from "@/components/GameSprite";
import { CosmeticChatBubble } from "@/components/CosmeticChatBubble";
import { primeFrame, usePlayerFrame } from "@/lib/frameCache";
import { useEquippedFrame } from "@/lib/equippedFrame";
import { timeLabel } from "@/lib/player";
import { playSfx } from "@/lib/sound";
import { listTribeMessages, rankLabel, sendTribeMessage, subscribeTribeMessages, type MemberRow, type TribeMessage } from "@/lib/tribes";
import "@/styles/tribe-chat.css";

const QUICK = ["⚔️ هجوم!", "🛡️ دافعوا!", "🏴‍☠️ غارة الآن", "👍 تم", "🎣 رايح أصطاد", "🔥 أحسنتم"];

type Me = { id: string; name: string; avatar_index?: number | null | undefined; avatar_url?: string | null | undefined };

export function TribeChat({ tribeId, tribeName, me, members }: { tribeId: string; tribeName: string; me: Me; members: MemberRow[] }) {
  const [list, setList] = useState<TribeMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const myFrame = useEquippedFrame();

  const byId = useMemo(() => new Map(members.map((m) => [m.player_id, m])), [members]);
  useEffect(() => { members.forEach((m) => primeFrame(m.player_id, m.players?.frame_index ?? undefined)); }, [members]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void listTribeMessages(tribeId).then((rows) => { if (alive) { setList(rows); setLoading(false); } });
    const stop = subscribeTribeMessages(tribeId, (m) => {
      setList((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m].slice(-150)));
      if (m.sender_id !== me.id) playSfx("click", 0.35);
    });
    return () => { alive = false; stop(); };
  }, [tribeId, me.id]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [list.length]);

  const send = async (body: string) => {
    const msg = body.trim();
    if (!msg || sending) return;
    setSending(true);
    setError(null);
    const r = await sendTribeMessage(tribeId, me.id, msg);
    setSending(false);
    if (r.error) { setError(r.error); return; }
    setText("");
    playSfx("click", 0.6);
  };

  return (
    <section className="tribe-chat" aria-label="دردشة القبيلة">
      <header className="tribe-chat-head">
        <MessagesSquare className="h-4 w-4" />
        <strong>ديوان {tribeName}</strong>
        <span>{members.length} عضو</span>
      </header>
      <div ref={scroller} className="tribe-chat-list" role="log" aria-live="polite">
        {loading ? (
          <div className="tribe-chat-empty"><Loader2 className="h-5 w-5 animate-spin" /></div>
        ) : list.length === 0 ? (
          <div className="tribe-chat-empty">لا رسائل بعد — ابدأ نداء القبيلة ⚓</div>
        ) : (
          list.map((m) => {
            const mine = m.sender_id === me.id;
            const member = byId.get(m.sender_id);
            return (
              <ChatRow
                key={m.id}
                mine={mine}
                senderId={m.sender_id}
                myFrame={myFrame}
                name={mine ? me.name : member?.players?.name ?? "قبطان"}
                rank={member ? rankLabel[member.rank] ?? member.rank : ""}
                avatarIndex={mine ? me.avatar_index ?? 0 : member?.players?.avatar_index ?? 0}
                avatarUrl={mine ? me.avatar_url : member?.players?.avatar_url}
                body={m.body}
                time={timeLabel(m.created_at)}
              />
            );
          })
        )}
      </div>
      <div className="tribe-chat-quick">
        {QUICK.map((q) => (
          <button key={q} type="button" onClick={() => void send(q)} disabled={sending}>{q}</button>
        ))}
      </div>
      {error && <p className="tribe-chat-error" role="alert">{error}</p>}
      <form className="tribe-chat-input" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="اكتب رسالة لقبيلتك…" aria-label="رسالة القبيلة" />
        <button type="submit" disabled={sending || !text.trim()} aria-label="إرسال">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </form>
    </section>
  );
}

function ChatRow({ mine, senderId, myFrame, name, rank, avatarIndex, avatarUrl, body, time }: {
  mine: boolean; senderId: string; myFrame: number; name: string; rank: string;
  avatarIndex: number; avatarUrl?: string | null | undefined; body: string; time: string;
}) {
  const theirFrame = usePlayerFrame(mine ? null : senderId);
  const frame = mine ? myFrame : theirFrame;
  return (
    <div className={`tribe-chat-row${mine ? " mine" : ""}`}>
      <CosmeticChatBubble
        themeIndex={frame}
        name={rank ? `${name} · ${rank}` : name}
        text={body}
        time={time}
        mine={mine}
        avatar={<span className="tribe-chat-avatar"><CaptainAvatar seed={avatarIndex} url={avatarUrl} frameIndex={frame} size={46} className="tribe-photo" /></span>}
      />
      {mine && <span className="tribe-chat-avatar"><CaptainAvatar seed={avatarIndex} url={avatarUrl} frameIndex={frame} size={46} className="tribe-photo" /></span>}
    </div>
  );
}
