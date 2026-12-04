import { useEffect, useRef } from "react";

/**
 * يبقي ساحة اللعب الثابتة (704×1504) متناسبة مع الشاشة:
 * السفن والشريط العلوي والرصيف والنوافذ تكبر وتصغر معًا فلا يتغير مكان أي شيء فوق البحر.
 *
 * تحسينات الوضوح والملاءمة:
 *  - على الجوالات التي تقارب نسبة التصميم (فرق ≤ 4.5%) تملأ الساحة الشاشة بالكامل بدل الأشرطة السوداء،
 *    والقص الناتج لا يتجاوز ~2% من كل جانب (بعيد عن الأزرار).
 *  - المقياس يُقرّب بحيث يصبح عرض الساحة رقمًا صحيحًا من البكسلات فلا تظهر النصوص والصور ضبابية.
 *  - يضيف صنف حسب نوع الشاشة (stage-phone / stage-wide) ليستخدمه CSS في تكبير النصوص على الشاشات الصغيرة.
 */
export function useStageScale(designWidth = 704, designHeight = 1504) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;

    const fit = () => {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      const contain = Math.min(w / designWidth, h / designHeight);
      const cover = Math.max(w / designWidth, h / designHeight);
      let scale = cover / contain <= 1.045 ? cover : contain;
      // عرض صحيح بالبكسل الفعلي للجهاز = حواف ونصوص أوضح
      const dpr = window.devicePixelRatio || 1;
      scale = Math.round(designWidth * scale * dpr) / (designWidth * dpr);
      if (!Number.isFinite(scale) || scale <= 0) return;
      host.style.setProperty("--stage-scale", String(scale));
      host.style.setProperty("--stage-px", `${Math.round(designWidth * scale)}px`);
      const wide = w / h > 1.05;
      host.classList.toggle("stage-wide", wide);
      host.classList.toggle("stage-phone", !wide && w < 520);
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
    };
  }, [designWidth, designHeight]);

  return ref;
}
