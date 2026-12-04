import { useEffect, useState } from "react";
import { Bell, Crown, Fish, MessageCircle, Shield, Skull, Swords, Trophy, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { CaptainAvatar } from "@/components/GameSprite";
import { LiveDuels } from "@/components/LiveDuels";
import type { Player } from "@/lib/player";
import type { LobbyMeta } from "@/lib/duelNet";
import { getTheme } from "@/lib/themes";
import { FISH, loadInventory, CATCHES_UPDATED, fishImgStyle } from "@/lib/catches";
import { CATEGORY_LABEL, GEAR_SLOTS, SLOT_LABEL, STORE_ITEMS, isGear, itemById, type StoreItem } from "@/lib/storeCatalog";
import { equipGear, unequipGear, useGear } from "@/lib/gear";
import { markAlertsSeen } from "@/lib/unread";
import { useArtworkMap } from "@/lib/artwork";
import { StoreItemArt } from "@/components/StoreItemArt";
import "@/styles/game-systems.css";
import "@/styles/polish-v4.css";
import { THEME_COUNT, getTheme as getFrameTheme } from "@/lib/luxuryCosmetics";
import { CosmeticFrame } from "@/components/CosmeticFrame";

export type Ranking = "events" | "damage" | "fish" | "tribes" | "live";
const boards = [
  { id: "events" as const, label: "الفعاليات", icon: Trophy },
  { id: "damage" as const, label: "ملوك الضرر", icon: Swords },
  { id: "fish" as const, label: "ملوك الصيد", icon: Fish },
  { id: "tribes" as const, label: "ترتيب القبيلة في قتل الوحش", icon: Crown },
];

type TribeRow = { id: string; name: string; score: number };

/** لكل تصنيف عمود حقيقي خاص به في قاعدة البيانات. */
const ORDER: Record<"damage" | "fish", { col: string; unit: string }> = {
  damage: { col: "damage_dealt", unit: "ضرر" },
  fish: { col: "fish_caught", unit: "سمكة" },
};

export function RankingsWindow({ onPick, me, online = [], onRefresh: _onRefresh, initial = "events" }: {
  onPick?: (p: Player) => void;
  me?: Player | null;
  online?: LobbyMeta[];
  onRefresh?: () => Promise<void>;
  initial?: Ranking;
} = {}) {
  const [board, setBoard] = useState<Ranking>(initial);
  const [players, setPlayers] = useState<Player[]>([]);
  const [tribes, setTribes] = useState<TribeRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (board === "events" || board === "live") return;
    let alive = true;
    setLoading(true);
    const load = async () => {
      if (board === "tribes") {
        const { data } = await supabase.from("tribes").select("id,name,score").order("score", { ascending: false }).limit(30);
        if (alive) { setTribes((data ?? []) as TribeRow[]); setLoading(false); }
        return;
      }
      const { col } = ORDER[board];
      const { data, error } = await supabase.from("player_public_profiles").select("*").order(col as never, { ascending: false }).limit(30);
      const rows = !error && Array.isArray(data) ? (data.filter((p: any) => p?.id && p?.name) as unknown as Player[]) : [];
      if (alive) { setPlayers(rows); setLoading(false); }
    };
    void load();
    return () => { alive = false; };
  }, [board]);

  const valueOf = (p: Player) => {
    if (board === "damage") return `${(p.damage_dealt ?? 0).toLocaleString("ar")} ${ORDER.damage.unit}`;
    return `${(p.fish_caught ?? 0).toLocaleString("ar")} ${ORDER.fish.unit}`;
  };

  return <div className="dock-content">
    <nav className="dock-tabs dock-tabs-wrap" aria-label="تصنيفات اللاعبين">
      {boards.map(({ id, label, icon: Icon }) => <Button key={id} variant="ghost" className={board === id ? "dock-tab active" : "dock-tab"} onClick={() => setBoard(id)}><Icon size={16} />{label}</Button>)}
    </nav>
    {board === "events" || board === "live" ? <LiveDuels me={me ?? null} online={online} onPick={(p) => onPick?.(p)} /> : <>
      <div className="dock-section-heading"><Trophy size={20} /><strong>{boards.find((item) => item.id === board)?.label}</strong></div>
      {loading ? <p className="dock-loading">جارٍ تحميل الترتيب…</p>
        : board === "tribes" ? (tribes.length ? <ol className="ranking-list">
          {tribes.map((t, i) => <li key={t.id}>
            <b className="ranking-position">{String(i + 1).padStart(2, "0")}</b>
            <Crown size={28} className="ranking-avatar" />
            <strong>{t.name}</strong><span>{(t.score ?? 0).toLocaleString("ar")} نقطة</span>
          </li>)}
        </ol> : <EmptyState icon={Crown} title="لا توجد قبائل بعد" detail="أنشئ قبيلة من نافذة القبيلة وأكمل مهامها لتظهر هنا." />)
        : players.length ? <ol className="ranking-list">
          {players.map((p, i) => <li key={p.id} onClick={() => onPick?.(p)} style={{ cursor: onPick ? "pointer" : undefined }}>
            <b className="ranking-position">{String(i + 1).padStart(2, "0")}</b>
            <CaptainAvatar seed={p.avatar_index ?? 0} url={p.avatar_url} playerId={p.id} frameIndex={p.frame_index ?? undefined} className="ranking-avatar" />
            <strong>{p.name}</strong><span>{valueOf(p)}</span>
          </li>)}
        </ol> : <EmptyState icon={Trophy} title="لا توجد نتائج مسجلة بعد" detail="تظهر المراتب عند أول ضربة أو رحلة صيد." />}
    </>}
  </div>;
}

/** مخزن العتاد: كل ما اشتريته من المتجر (عدا السفن والطاقم) + التبديل بين العتاد النشط، والأسماك والإطارات والخلفية. */
export function InventoryWindow({ player }: { player: Player | null }) {
  const theme = getTheme(player?.theme_id ?? "");
  const [category, setCategory] = useState<string>("العتاد");
  const [fish, setFish] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const gear = useGear(player?.id);
  const art = useArtworkMap();
  const categories = ["العتاد", "الطاقم", "أسماك", "إطارات", "خلفيات"];
  useEffect(() => {
    const load = () => void loadInventory().then(setFish);
    load();
    window.addEventListener(CATCHES_UPDATED, load);
    return () => window.removeEventListener(CATCHES_UPDATED, load);
  }, [player?.id]);
  useEffect(() => { if (!msg) return; const t = window.setTimeout(() => setMsg(null), 2600); return () => window.clearTimeout(t); }, [msg]);

  if (!player) return <div className="dock-content"><EmptyState icon={Shield} title="سجل دخولك لعرض مخزنك" detail="المخزن مرتبط بحساب القبطان." /></div>;
  const ownedFrames = Array.from(new Set([0, ...((player.owned_frames ?? []) as number[])])).filter((i) => i >= 0 && i < THEME_COUNT);
  const fishRows = FISH.filter((f) => (fish[f.id] ?? 0) > 0);
  const ownedGear = STORE_ITEMS.filter((i) => isGear(i.category) && (gear.items[i.id] ?? 0) > 0);
  const ownedCrew = STORE_ITEMS.filter((i) => i.category === "crew" && (gear.items[i.id] ?? 0) > 0);

  const toggle = async (item: StoreItem) => {
    if (!isGear(item.category)) return;
    setBusy(item.id);
    const active = gear.loadout[item.category] === item.id;
    const r = active ? await unequipGear(item.category) : await equipGear(item.id);
    setBusy(null);
    setMsg(r.ok ? (active ? `أُزيل ${item.name}` : `✓ ${item.name} صار نشطًا`) : r.error);
  };

  return <div className="dock-content">
    <nav className="dock-tabs" aria-label="أقسام المخزن">{categories.map((item) => <Button key={item} variant="ghost" className={category === item ? "dock-tab active" : "dock-tab"} onClick={() => setCategory(item)}>{item}</Button>)}</nav>
    {msg && <p className="gear-note" role="status">{msg}</p>}
    {category === "العتاد" && <div className="gear">
      <div className="gear-slots">
        {GEAR_SLOTS.map((slot) => { const it = itemById(gear.loadout[slot]); return <div key={slot} className="gear-slot">
          <small>{SLOT_LABEL[slot]}</small>
          <span className="gear-thumb">{it ? <StoreItemArt item={it} art={art} /> : "—"}</span>
          <strong>{it?.name ?? "فارغ"}</strong>
        </div>; })}
      </div>
      {gear.loading ? <p className="dock-loading">جارٍ تحميل العتاد…</p> : ownedGear.length ? GEAR_SLOTS.map((slot) => {
        const list = ownedGear.filter((i) => i.category === slot);
        if (!list.length) return null;
        return <div key={slot}>
          <div className="dock-section-heading"><strong>{CATEGORY_LABEL[slot]}</strong></div>
          <div className="gear-list">{list.map((it) => { const on = gear.loadout[slot] === it.id; return <div key={it.id} className={on ? "gear-card on" : "gear-card"}>
            <span className="gear-thumb"><StoreItemArt item={it} art={art} /></span>
            <strong>{it.name}</strong><small>{it.desc}</small>
            <button type="button" className={on ? "gear-btn off" : "gear-btn"} disabled={busy === it.id} onClick={() => void toggle(it)}>{busy === it.id ? "..." : on ? "إزالة" : "تفعيل"}</button>
          </div>; })}</div>
        </div>;
      }) : <EmptyState icon={Swords} title="لا يوجد عتاد بعد" detail="اشترِ أسلحة ودروعًا وشباكًا ومبرّدات من المتجر وستظهر هنا للتبديل بينها." />}
      <p className="gear-note">السفن تُبدَّل من سوق السفن، والطاقم يتفعّل من زر «الطاقم» عند الضغط على أي سفينة في محيطك.</p>
    </div>}
    {category === "الطاقم" && (ownedCrew.length ? <div className="gear-list">
      {ownedCrew.map((it) => <div key={it.id} className="gear-card">
        <span className="gear-qty">×{gear.items[it.id]}</span>
        <span className="gear-thumb"><StoreItemArt item={it} art={art} /></span>
        <strong>{it.name}</strong><small>{it.desc}</small>
      </div>)}
    </div> : <EmptyState icon={Users} title="لا يوجد طاقم" detail="اشترِ الطاقم من المتجر ثم فعّله من زر الطاقم على السفينة." />)}
    {category === "إطارات" && <div style={{ display: "flex", flexWrap: "wrap", gap: 14, padding: 8 }}>
      {ownedFrames.map((i) => <div key={i} style={{ display: "grid", justifyItems: "center", gap: 4 }}>
        <CosmeticFrame themeIndex={i} size={72}><span /></CosmeticFrame>
        <small style={{ fontWeight: 800 }}>{getFrameTheme(i).n}{player.frame_index === i ? " ✓" : ""}</small>
      </div>)}
    </div>}
    {category === "أسماك" && (fishRows.length ? <ol className="ranking-list">
      {fishRows.map((f) => <li key={f.id}>
        <img src={f.img} alt="" className="ranking-avatar" style={fishImgStyle(f)} />
        <strong>{f.name}</strong><span>×{(fish[f.id] ?? 0).toLocaleString("ar")}</span>
      </li>)}
    </ol> : <EmptyState icon={Fish} title="لا يوجد سمك في مخزنك" detail="أرسل سفنك للصيد من أرصفة محيطك." />)}
    {category === "خلفيات" && <div className="inventory-world"><img src={theme.day.poster} alt="" /><div><strong>{theme.name}</strong><span>الخلفية الحالية</span></div></div>}
  </div>;
}

function EmptyState({ icon: Icon, title, detail }: { icon: typeof Bell; title: string; detail: string }) {
  return <div className="dock-empty"><Icon size={40} strokeWidth={1.4} /><strong>{title}</strong><span>{detail}</span></div>;
}

type OceanEvent = { id: string; actor_id: string | null; kind: string; berth: number | null; amount: number; seen: boolean; created_at: string; meta?: string | null };
const EVENT_TEXT: Record<string, (name: string, e: OceanEvent) => string> = {
  attack: (n, e) => `${n} ضرب سفينتك ${(e.berth ?? 0) + 1} (-${e.amount})`,
  sunk: (n, e) => `${n} أغرق سفينتك ${(e.berth ?? 0) + 1}!`,
  plunder: (n, e) => `${n} نهب ${e.amount.toLocaleString("ar")} ذهب من سفينتك الغارقة`,
  support: (n, e) => `${n} أصلح سفينتك ${(e.berth ?? 0) + 1} (+${e.amount})`,
  duel_loss: (n) => `خسرت نزالاً ثنائياً أمام ${n}`,
  duel_win: (n) => `فزت في نزال ثنائي على ${n}`,
  gift: (n, e) => `🎁 ${n} أرسل لك هدية ${e.amount.toLocaleString("ar")} ذهب`,
  guard_block: (n, e) => `🛡️ حارسك منع ${n} من سرقة سفينتك ${(e.berth ?? 0) + 1}`,
  crew_sent: (n, e) => `${n} أرسل ${e.meta ?? "طاقمًا"} لحماية سفينتك ${(e.berth ?? 0) + 1} (${e.amount} ساعة)`,
  crew_repair: (n, e) => `${n} أرسل ${e.meta ?? "مُصلحًا"} وأصلح سفينتك ${(e.berth ?? 0) + 1} (+${e.amount})`,
};
const EVENT_ICON: Record<string, string> = { support: "🔧", crew_repair: "🔧", plunder: "💰", sunk: "💀", gift: "🎁", guard_block: "🛡️", crew_sent: "🛡️", duel_win: "🏆", duel_loss: "⚔️" };

function useOceanEvents(kinds?: string[], markSeen = false) {
  const [rows, setRows] = useState<OceanEvent[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [people, setPeople] = useState<Record<string, Player>>({});
  useEffect(() => {
    let alive = true;
    const load = async () => {
      let q = supabase.from("ocean_events" as never).select("*").order("created_at", { ascending: false }).limit(50);
      if (kinds) q = q.in("kind", kinds);
      const { data } = await q;
      const list = (data ?? []) as OceanEvent[];
      const ids = [...new Set(list.map((e) => e.actor_id).filter(Boolean))] as string[];
      const nm: Record<string, string> = {};
      const pp: Record<string, Player> = {};
      if (ids.length) {
        // الملف العام كامل: الاسم والصورة والإطار المجهّز، لنعرض القبطان كما يراه الجميع.
        const { data: ps } = await supabase.from("player_public_profiles").select("*").in("id", ids);
        for (const p of (ps ?? []) as unknown as Player[]) { if (!p?.id) continue; nm[p.id] = p.name; pp[p.id] = p; }
      }
      if (alive) { setRows(list); setNames(nm); setPeople(pp); }
    };
    void load();
    const ch = supabase.channel(`ocean-events-${Date.now()}`)
      .on("postgres_changes" as never, { event: "INSERT", schema: "public", table: "ocean_events" } as never, () => void load())
      .subscribe();
    if (markSeen) void markAlertsSeen();
    return () => { alive = false; void supabase.removeChannel(ch); };
  }, []);
  return { rows, names, people };
}

/** أحداث عدائية: يظهر معها زر «هجوم» لزيارة محيط القبطان والرد عليه. */
const HOSTILE = new Set(["attack", "sunk", "plunder", "duel_loss"]);

function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "الآن";
  if (m < 60) return `قبل ${m} د`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} س`;
  return new Date(iso).toLocaleDateString("ar", { day: "numeric", month: "short" });
}

/** التنبيهات: كل هجوم ونهب ودعم وقع فعلاً على محيطك، لحظياً — مع صورة القبطان وإطاره وأزرار الرد. */
export function AlertsWindow({ onVisit, onChat }: { onVisit?: (p: Player) => void; onChat?: (p: Player) => void } = {}) {
  const { rows, people } = useOceanEvents(undefined, true);
  return <div className="dock-content"><div className="dock-section-heading"><Bell size={20} /><strong>سجل التنبيهات</strong></div>
    {rows === null ? <p className="dock-loading">جارٍ التحميل…</p> : rows.length ? <ol className="alert-list">
      {rows.map((e, index) => {
        const who = e.actor_id ? people[e.actor_id] : undefined;
        const name = who?.name ?? "قبطان مجهول";
        const hostile = HOSTILE.has(e.kind);
        return <li key={e.id} className={`alert-card ${hostile ? "alert-hostile" : "alert-friendly"} ${e.seen ? "" : "alert-new"}`} style={{ animationDelay: `${Math.min(index, 12) * 45}ms` }}>
          <span className="alert-avatar">
            <CaptainAvatar seed={who?.avatar_index ?? 0} url={who?.avatar_url ?? null} playerId={e.actor_id} frameIndex={typeof who?.frame_index === "number" ? who.frame_index : undefined} size={62} />
            <b className="alert-kind" aria-hidden="true">{EVENT_ICON[e.kind] ?? "⚔️"}</b>
          </span>
          <span className="alert-body">
            <strong className="alert-name" title={name}>{name}</strong>
            <span className="alert-text">{(EVENT_TEXT[e.kind] ?? ((n: string) => n))(name, e)}</span>
            <small className="alert-time">{ago(e.created_at)}</small>
          </span>
          {who && (onVisit || onChat) && <span className="alert-actions">
            {onVisit && <button type="button" className="tos-btn alert-btn" onClick={() => onVisit(who)}>
              <Swords size={15} />{hostile ? "هجوم" : "زيارة"}
            </button>}
            {onChat && <button type="button" className="tos-btn tos-btn-ghost alert-btn" onClick={() => onChat(who)}>
              <MessageCircle size={15} />محادثة
            </button>}
          </span>}
        </li>;
      })}
    </ol> : <EmptyState icon={Bell} title="لا توجد تنبيهات حالياً" detail="تظهر هنا الهجمات والسرقات والهدايا والطاقم المرسل لك عندما تقع فعلاً." />}
  </div>;
}

/** الأعداء: من هاجم أو نهب محيطك. */
export function EnemiesWindow() {
  const { rows, names } = useOceanEvents(["attack", "sunk", "plunder"]);
  const tally = new Map<string, number>();
  for (const e of rows ?? []) if (e.actor_id) tally.set(e.actor_id, (tally.get(e.actor_id) ?? 0) + 1);
  return <div className="dock-content"><div className="dock-section-heading"><Skull size={20} /><strong>قائمة الأعداء</strong></div>
    {tally.size ? <ol className="ranking-list">
      {[...tally].sort((a, b) => b[1] - a[1]).map(([id, n]) => <li key={id}>
        <CaptainAvatar playerId={id} className="ranking-avatar" />
        <strong>{names[id] ?? "قبطان"}</strong><span>{n} هجوم</span>
      </li>)}
    </ol> : <EmptyState icon={Users} title="قائمة الأعداء فارغة" detail="يظهر هنا اللاعبون المرتبطون بهجمات مسجلة عليك." />}
  </div>;
}
