import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ShieldAlert, Sparkles, Image, Users, Tag, CloudRain, Crown, Trash2 } from "lucide-react";
import "@/styles/v11.css";
import { PriceStudio } from "@/components/PriceStudio";
import { WeatherStudio } from "@/components/WeatherStudio";
import "@/styles/sea-fx.css";
import "@/styles/ocean-actions.css";
import { ArtworkStudio } from "@/components/ArtworkStudio";
import { ShipPackageStudio } from "@/components/ShipPackageStudio";
import { isArtworkAdmin } from "@/lib/artwork";
import { AiAccessRequests } from "@/components/AiAccessRequests";
import { Button } from "@/components/ui/button";
import { listAdmins, setAdmin, type AdminRow } from "@/lib/auth";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "استوديو الوضعيات وتطوير السفن — عرش البحار" },
      { name: "description", content: "رفع وضعيات السفن وتحديث الحزم والمؤثرات للمشرفين." },
      { property: "og:title", content: "استوديو الإدارة — عرش البحار" },
      { property: "og:description", content: "إدارة صور ومؤثرات السفن." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  ssr: false,
  component: AdminPage,
});

function AdminPage() {
  const [ok, setOk] = useState<boolean | null>(null);
  const [tab, setTab] = useState<"package" | "poses" | "prices" | "weather" | "requests" | "admins">("package");

  useEffect(() => {
    void isArtworkAdmin()
      .then(setOk)
      .catch(() => setOk(false));
  }, []);

  return (
    <main className="social-page" dir="rtl">
      <div className="social-wrap">
        <header className="social-titlebar">
          <Link to="/" className="icon-control" aria-label="رجوع">
            <ArrowRight />
          </Link>
          <div>
            <span>للمشرفين</span>
            <h1>استوديو الإدارة وتطوير السفن</h1>
          </div>
        </header>

        {ok === null ? (
          <p className="dock-loading">جارٍ التحقق من الصلاحيات…</p>
        ) : ok ? (
          <>
            {/* أزرار التبديل بين أقسام الإدارة */}
            <div style={{ display: "flex", gap: 10, margin: "16px 0", flexWrap: "wrap" }}>
              <Button
                variant={tab === "package" ? "default" : "secondary"}
                onClick={() => setTab("package")}
                style={tab === "package" ? { background: "linear-gradient(135deg, #f4d18a, #d5a344)", color: "#231604", fontWeight: 700 } : {}}
              >
                <Sparkles size={16} style={{ marginLeft: 6 }} /> حزم السفن والمؤثرات
              </Button>
              <Button
                variant={tab === "poses" ? "default" : "secondary"}
                onClick={() => setTab("poses")}
              >
                <Image size={16} style={{ marginLeft: 6 }} /> استوديو الوضعيات الفردية
              </Button>
              <Button
                variant={tab === "prices" ? "default" : "secondary"}
                onClick={() => setTab("prices")}
              >
                <Tag size={16} style={{ marginLeft: 6 }} /> أسعار المنتجات والإطارات
              </Button>
              <Button
                variant={tab === "weather" ? "default" : "secondary"}
                onClick={() => setTab("weather")}
              >
                <CloudRain size={16} style={{ marginLeft: 6 }} /> الطقس والمطر
              </Button>
              <Button
                variant={tab === "requests" ? "default" : "secondary"}
                onClick={() => setTab("requests")}
              >
                <Users size={16} style={{ marginLeft: 6 }} /> طلبات الوصول
              </Button>
              <Button
                variant={tab === "admins" ? "default" : "secondary"}
                onClick={() => setTab("admins")}
              >
                <Crown size={16} style={{ marginLeft: 6 }} /> المشرفون
              </Button>
            </div>

            {tab === "package" && <ShipPackageStudio />}
            {tab === "poses" && <ArtworkStudio />}
            {tab === "prices" && <PriceStudio />}
            {tab === "weather" && <WeatherStudio />}
            {tab === "requests" && <AiAccessRequests />}
            {tab === "admins" && <AdminRoles />}
          </>
        ) : (
          <div className="dock-empty">
            <ShieldAlert size={40} />
            <strong>هذه الصفحة للمشرفين فقط</strong>
            <span>سجّل الدخول بحساب لديه صلاحية الإدارة.</span>
          </div>
        )}
      </div>
    </main>
  );
}

/** إضافة أدمن آخر أو إزالته — بمعرّف القبطان (الرقم في الإعدادات) أو اسمه بالضبط. */
function AdminRoles() {
  const [rows, setRows] = useState<AdminRow[] | null>(null);
  const [who, setWho] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => void listAdmins().then(setRows);
  useEffect(load, []);
  const run = async (target: string, make: boolean) => {
    if (!target.trim() || busy) return;
    if (!make && !window.confirm("إزالة صلاحية الأدمن من هذا القبطان؟")) return;
    setBusy(true);
    const r = await setAdmin(target, make);
    setBusy(false);
    setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: make ? `صار «${r.name}» أدمن` : `أُزيلت صلاحية «${r.name}»` });
    if (!r.error) { setWho(""); load(); }
  };
  return (
    <section className="admin-roles dock-content">
      <div className="dock-section-heading"><Crown size={20} /><strong>المشرفون</strong></div>
      <p className="admin-roles-note">اكتب معرّف القبطان (يظهر له في الإعدادات، مثل 100002) أو اسمه بالضبط، ثم اضغط «اجعله أدمن».</p>
      <form className="admin-roles-form" onSubmit={(e) => { e.preventDefault(); void run(who, true); }}>
        <input value={who} onChange={(e) => setWho(e.target.value)} dir="auto" placeholder="معرّف القبطان أو اسمه" aria-label="معرّف القبطان أو اسمه" />
        <Button type="submit" disabled={busy || !who.trim()}><Crown size={16} style={{ marginLeft: 6 }} /> اجعله أدمن</Button>
      </form>
      {msg && <p className={msg.ok ? "admin-roles-msg ok" : "admin-roles-msg"}>{msg.text}</p>}
      <ul className="admin-roles-list">
        {rows === null ? <li className="dock-loading">جارٍ التحميل…</li> : rows.map((r) => (
          <li key={r.user_id}>
            <Crown size={16} />
            <b>{r.name}</b>
            <small dir="ltr">#{r.captain_code ?? "—"}</small>
            {r.is_me ? <em>أنت</em> : r.captain_code ? <button type="button" onClick={() => void run(String(r.captain_code), false)} aria-label={`إزالة ${r.name}`}><Trash2 size={15} /></button> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
