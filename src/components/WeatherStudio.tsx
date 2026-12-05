/**
 * WeatherStudio — تحكم الأدمن بالمطر والبرق لكل اللاعبين.
 *  • إيقاف: سماء صافية دائماً.
 *  • تشغيل: مطر مستمر بالشدة المختارة.
 *  • عشوائي: المطر يبدأ ويتوقف وحده أثناء اللعب بشدة متغيرة.
 * يحفظ في الخادم (admin_set_weather — ملف 0010) والخادم يتحقق أن الحساب أدمن.
 */
import { useEffect, useState } from "react";
import { CloudLightning, CloudRain, Loader2, Shuffle, Sun } from "lucide-react";
import { adminSetWeather, loadWeather, DEFAULT_WEATHER, type Weather, type WeatherMode } from "@/lib/weather";

const MODES: { id: WeatherMode; label: string; hint: string; icon: typeof Sun }[] = [
  { id: "off", label: "صافي", hint: "بدون مطر", icon: Sun },
  { id: "on", label: "مطر الآن", hint: "مطر مستمر لكل اللاعبين", icon: CloudRain },
  { id: "auto", label: "عشوائي", hint: "يمطر ويتوقف وحده أثناء اللعب", icon: Shuffle },
];

export function WeatherStudio() {
  const [w, setW] = useState<Weather>(DEFAULT_WEATHER);
  const [saved, setSaved] = useState<Weather>(DEFAULT_WEATHER);
  const [state, setState] = useState<"idle" | "saving" | "ok" | string>("idle");

  useEffect(() => { void loadWeather().then((v) => { setW(v); setSaved(v); }); }, []);
  const dirty = w.mode !== saved.mode || w.rain !== saved.rain || w.lightning !== saved.lightning;

  const save = async () => {
    setState("saving");
    const r = await adminSetWeather(w);
    if (!r.ok) { setState(r.error); return; }
    setSaved(r.data); setW(r.data); setState("ok");
    window.setTimeout(() => setState("idle"), 1800);
  };

  return (
    <section className="weather-studio" dir="rtl">
      <p className="price-note">الطقس يظهر لكل اللاعبين في محيطاتهم فوراً بعد الحفظ.</p>
      <div className="weather-modes">
        {MODES.map((m) => {
          const Icon = m.icon;
          return (
            <button key={m.id} type="button" className={w.mode === m.id ? "on" : ""} onClick={() => setW({ ...w, mode: m.id })}>
              <Icon size={26} />
              <strong>{m.label}</strong>
              <small>{m.hint}</small>
            </button>
          );
        })}
      </div>
      <label className="weather-row">
        <span>شدة المطر <b>{Math.round(w.rain * 100)}%</b></span>
        <input type="range" min={0.1} max={1} step={0.05} value={w.rain} disabled={w.mode !== "on"} onChange={(e) => setW({ ...w, rain: Number(e.target.value) })} />
      </label>
      <label className="weather-row weather-check">
        <input type="checkbox" checked={w.lightning} onChange={(e) => setW({ ...w, lightning: e.target.checked })} />
        <CloudLightning size={18} /> برق ورعد أثناء المطر القوي
      </label>
      <button type="button" className="tos-btn weather-save" disabled={!dirty || state === "saving"} onClick={() => void save()}>
        {state === "saving" ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "ok" ? "تم الحفظ ✓" : "حفظ الطقس"}
      </button>
      {state !== "idle" && state !== "saving" && state !== "ok" && <p className="gate-note" role="alert">{state}</p>}
    </section>
  );
}
