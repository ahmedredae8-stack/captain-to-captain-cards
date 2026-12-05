export type SeaFxMode = "day" | "night" | "burned-day" | "burned-night";
export type SeaFxLayout = { w: number; h: number; dpr: number; s: number; ox: number; oy: number; u: number };
export function createSeaFx(opts: {
  backCanvas: HTMLCanvasElement;
  frontCanvas: HTMLCanvasElement;
  onThunder?: (e: { intensity: number }) => void;
  /** يُستدعى بعد رسم الطبقة الخلفية بوضع destination-out: ارسم فيه ما تريد مسحه (أماكن السفن). */
  occlude?: (ctx: CanvasRenderingContext2D, layout: SeaFxLayout) => void;
}): {
  setScene(config: unknown): Promise<void>;
  setMode(mode: SeaFxMode): void;
  setWeather(o: { rain?: number; lightning?: boolean | "now"; auto?: boolean }): void;
  setQuality(q: "low" | "high"): void;
  resize(): void;
  pause(): void;
  resume(): void;
  destroy(): void;
};
