import { useEffect, useRef } from "react";
import { createSeaScene, type SeaShipsInfo } from "./seaScene";
export type SeaTheme = { id: string; name?: string; bg: string; mask: string; sky?: [number, number, number]; sun?: [number, number, number]; foam?: number };
export type SeaShip = { id: string; src: string; x: number; y: number; width?: number; waterline?: number; visible?: boolean; squash?: number; flip?: boolean };
export type SeaParams = { amp?: number; spd?: number; ref?: number; sun?: number; foam?: number; rip?: number; paused?: boolean };
export type SeaEngine = {
  setShips: (s: SeaShip[]) => void;
  /** مكان وزاوية كل سفينة في آخر إطار (تستخدمه طبقة اللمعة وتأثيرات الضرر). */
  getShips?: () => SeaShipsInfo | null;
  /**
   * يبدّل خلفية البحر لنسخة أخرى من نفس المجلد (نهار/ليل/محروق).
   * file = اسم الملف داخل مجلد البحر مثل "bg-burned-night.jpg"، أو null للخلفية الأصلية.
   */
  setBackground?: (file: string | null) => void;
  /** البحر المعروض الآن (يستخدمه محرك التأثيرات ليعرف إعدادات أي بحر يحمّل). */
  getTheme?: () => SeaTheme | null;
};
type Props = {
  theme: SeaTheme;
  ships?: SeaShip[];
  params?: SeaParams;
  className?: string;
  style?: React.CSSProperties;
  /** Receives the live engine so callers can stream ship positions every frame. */
  onEngine?: (e: SeaEngine | null) => void;
};

/** مسار نسخة الخلفية داخل نفس مجلد البحر. */
const variantBg = (theme: SeaTheme, file: string | null) => {
  if (!file) return theme.bg;
  const dir = theme.bg.slice(0, theme.bg.lastIndexOf("/") + 1);
  return dir + file;
};

export default function SeaScene({ theme, ships, params, className, style, onEngine }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const raw = useRef<ReturnType<typeof createSeaScene> | null>(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const variant = useRef<string | null>(null);
  const applied = useRef("");

  const apply = () => {
    const t = themeRef.current;
    const bg = variantBg(t, variant.current);
    const key = `${t.id}|${bg}|${t.mask}`;
    if (key === applied.current) return;
    applied.current = key;
    raw.current?.setScene({ ...t, bg });
  };

  useEffect(() => {
    raw.current = createSeaScene(ref.current!, { params });
    const api: SeaEngine = {
      setShips: (s) => raw.current?.setShips(s),
      getShips: () => raw.current?.getShips() ?? null,
      setBackground: (file) => { variant.current = file; apply(); },
      getTheme: () => themeRef.current,
    };
    onEngine?.(api);
    return () => { onEngine?.(null); raw.current?.destroy(); raw.current = null; applied.current = ""; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // عند تغيير البحر نحافظ على نسخة الخلفية الحالية (ليل/محروق) — محرك التأثيرات يحدّثها إن لم تكن موجودة في البحر الجديد
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { apply(); }, [theme.id, theme.bg, theme.mask]);
  useEffect(() => { if (ships) raw.current?.setShips(ships); }, [JSON.stringify(ships ?? null)]);
  useEffect(() => { raw.current?.setParams(params || {}); }, [JSON.stringify(params || {})]);
  return <canvas ref={ref} className={className} style={{ width: "100%", aspectRatio: "1080 / 1935", display: "block", ...style }} />;
}
