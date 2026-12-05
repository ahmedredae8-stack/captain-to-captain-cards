/**
 * GemIcon — أيقونة الجوهرة الموحدة في كل اللعبة.
 *
 * ضع صورة الجوهرة هنا:  public/ui/gem.png   (PNG شفاف، 128×128 أو أكبر)
 * ولو حابب أيقونة للذهب أيضاً: public/ui/coin.png  واستخدم <CoinIcon />.
 *
 * إذا الصورة غير موجودة تظهر الإيموجي القديمة تلقائياً، فاللعبة لا تنكسر.
 * لتغيير المسار لاحقاً عدّل GEM_ICON_SRC فقط.
 */
import { useState, type CSSProperties } from "react";

export const GEM_ICON_SRC = "/ui/gem.png";
export const COIN_ICON_SRC = "/ui/coin.png";

function UiIcon({ src, fallback, size = "1.15em", style, className }: {
  src: string; fallback: string; size?: number | string; style?: CSSProperties | undefined; className?: string | undefined;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span aria-hidden="true" className={className} style={style}>{fallback}</span>;
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      onError={() => setFailed(true)}
      className={className}
      style={{ width: size, height: size, objectFit: "contain", display: "inline-block", verticalAlign: "-0.2em", ...style }}
    />
  );
}

export function GemIcon(props: { size?: number | string; style?: CSSProperties; className?: string }) {
  return <UiIcon src={GEM_ICON_SRC} fallback="💎" {...props} />;
}

export function CoinIcon(props: { size?: number | string; style?: CSSProperties; className?: string }) {
  return <UiIcon src={COIN_ICON_SRC} fallback="🪙" {...props} />;
}
