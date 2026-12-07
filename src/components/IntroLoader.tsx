import { useEffect, useRef, useState } from "react";

import { playSfx } from "@/lib/sound";
import introArt from "@/assets/intro-epic.jpg";
import { CAPTAINS } from "@/lib/art";
import { artworkSnapshot, isVideoPath, primeArtwork } from "@/lib/artwork";
import { preloadSeaImage } from "@/components/seaScene";

const STAGES = [
  "تجهيز الأسطول والمدافع",
  "جلب سفن وتأثيرات السحابة",
  "صلي علي النبي",
  "رسم خرائط ومياه المحيط",
  "تحميل قمرة القيادة والعتاد",
  "رفع راية المعركة",
];

/**
 * صور الواجهة التي تظهر فور فتح اللعبة (أزرار الشريط السفلي + صور القباطنة).
 * لم نعد نحمّل كل مجلد assets (127 صورة ≈ 31MB) — كان هذا يخنق الإنترنت فتتأخر
 * الصور المهمة نفسها (البحر والسفينة والأزرار) وتظهر فارغة بعد المقدمة.
 * باقي الصور (المتجر، السمك، السفن الأخرى) تُحمّل عند فتح نافذتها.
 */
const UI_IMAGES = [
  ...(Object.values(import.meta.glob("@/assets/dock3/*.{png,jpg,jpeg,webp}", { eager: true, import: "default" })) as string[]),
  ...CAPTAINS,
].filter(Boolean);

/** أقصى عدد تنزيلات في نفس الوقت — الهاتف يحمّل أسرع حين لا تتزاحم الطلبات */
const PARALLEL = 6;
/** أقل مدة للمقدمة (لتظهر الشعار والموسيقى) وأقصى مدة قبل الفتح مهما حدث */
const MIN_TIME = 1800;
const MAX_TIME = 14000;

function preloadImage(src: string): Promise<void> {
  return new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if ("decode" in img) img.decode().then(() => resolve(), () => resolve());
      else resolve();
    };
    img.onerror = () => resolve();
    img.src = src;
  });
}

/** طابور تحميل بتوازي محدود، كل عنصر يزيد العداد عند انتهائه (نجاحًا أو فشلًا). */
function runQueue(tasks: (() => Promise<unknown>)[], onEach: () => void, alive: () => boolean): Promise<void> {
  let i = 0;
  const worker = async () => {
    while (alive() && i < tasks.length) {
      const t = tasks[i++]!;
      try { await t(); } catch { /* skip broken asset */ }
      if (alive()) onEach();
    }
  };
  return Promise.all(Array.from({ length: Math.min(PARALLEL, tasks.length) }, worker)).then(() => undefined);
}

/**
 * شاشة المقدمة: لا تُفتح اللعبة إلا بعد أن تكون جاهزة فعلًا:
 *   1) حساب اللاعب محمّل (ready)
 *   2) صورة البحر وقناعه وسفينة اللاعب داخل كاش محرك البحر (critical)
 *   3) صور الأدمن (السفن، الأزرار، المنتجات) جاهزة بروابط ثابتة مشتركة
 *   4) أزرار الواجهة السفلية وصور القباطنة
 */
export function IntroLoader({ ready = true, critical = [], onDone }: { ready?: boolean; critical?: (string | null | undefined)[]; onDone: () => void }) {
  const [progress, setProgress] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const started = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const criticalRef = useRef(critical);
  criticalRef.current = critical;
  const readyRef = useRef(ready);
  readyRef.current = ready;

  // يعمل مرة واحدة فقط (كان يعيد التحميل من الصفر كلما تغيّر ready)
  useEffect(() => {
    let alive = true;
    const isAlive = () => alive;
    const t0 = performance.now();
    let total = 1;
    let loaded = 0;
    let gameAssetsDone = false;
    let finished = false;
    const bump = () => { loaded++; };

    // المرحلة 1: الواجهة + صور الأدمن (تبدأ فورًا بالتوازي مع تحميل الحساب)
    total += UI_IMAGES.length;
    const uiDone = runQueue(UI_IMAGES.map((u) => () => preloadImage(u)), bump, isAlive);
    const cloudDone = primeArtwork().then(() => {
      if (!alive) return;
      const snap = artworkSnapshot();
      const urls = [...new Set(Object.values(snap.map))].filter((u) => !isVideoPath(u.split("?")[0] ?? u));
      total += urls.length;
      return runQueue(urls.map((u) => () => preloadImage(u)), bump, isAlive);
    }).catch(() => undefined);

    // المرحلة 2: بعد معرفة حساب اللاعب ⇒ بحره وسفينته داخل كاش محرك البحر نفسه
    const waitReady = new Promise<void>((resolve) => {
      const check = () => { if (!alive) return resolve(); if (readyRef.current) resolve(); else window.setTimeout(check, 60); };
      check();
    });
    const seaDone = waitReady.then(() => {
      if (!alive) return;
      const list = [...new Set(criticalRef.current.filter((s): s is string => Boolean(s)))];
      total += list.length;
      return runQueue(list.map((u) => () => preloadSeaImage(u)), bump, isAlive);
    });

    void Promise.all([uiDone, cloudDone, seaDone]).then(() => { loaded = total; gameAssetsDone = true; });

    const finish = () => {
      if (finished || !alive) return;
      finished = true;
      setProgress(100);
      setLeaving(true);
      window.setTimeout(() => { if (alive) doneRef.current(); }, 450);
    };

    let raf = 0;
    const tick = () => {
      if (!alive) return;
      const elapsed = performance.now() - t0;
      const assetRatio = Math.min(1, loaded / Math.max(1, total));
      const timeRatio = Math.min(1, elapsed / MIN_TIME);
      const real = gameAssetsDone && readyRef.current ? assetRatio : Math.min(assetRatio, 0.92);
      setProgress(Math.min(real, timeRatio) * 100);
      if ((gameAssetsDone && readyRef.current && timeRatio >= 1) || elapsed > MAX_TIME) { finish(); return; }
      raf = window.setTimeout(tick, 80) as unknown as number; // 12 تحديث/ث تكفي للعداد (بدل 60)
    };
    tick();

    return () => { alive = false; window.clearTimeout(raf); };
  }, []);

  // تشغيل الموسيقى التصويرية فور أول تفاعل
  useEffect(() => {
    const fire = () => {
      if (started.current) return;
      started.current = true;
      playSfx("intro", 0.9);
    };
    fire();
    window.addEventListener("pointerdown", fire, { once: true });
    return () => window.removeEventListener("pointerdown", fire);
  }, []);

  const stage = Math.min(STAGES.length - 1, Math.floor((progress / 100) * STAGES.length));

  return (
    <div className={`tos-intro ${leaving ? "out" : ""}`} role="status" aria-live="polite" aria-label="جاري تحميل اللعبة">
      <img src={introArt} alt="عرش إله البحار وأسطول يشق الموج العاصف" width={1088} height={1920} className="tos-intro-art" fetchPriority="high" />
      <div className="tos-intro-rays" aria-hidden="true" />
      <div className="tos-intro-top" dir="rtl">
        <span className="tos-intro-badge">الموسم الأول</span>
        <h1 className="tos-intro-title"><span>عرش</span><b>البحار</b></h1>
        <p>من يحكم الموج… يحكم العالم</p>
      </div>
      <div className="tos-intro-bottom" dir="rtl">
        <div className="tos-intro-ring" style={{ "--p": `${progress * 3.6}deg` } as React.CSSProperties}>
          <span>{Math.round(progress)}<small>%</small></span>
        </div>
        <div className="tos-intro-status">
          <strong>{STAGES[stage]}</strong>
          <ol className="tos-intro-steps" aria-hidden="true">
            {STAGES.map((s, i) => (
              <li key={s} className={i < stage ? "done" : i === stage ? "now" : ""} />
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
