export type SeaShipTransform = {
  id: string;
  src: string;
  flip: boolean;
  /** الجزء المقصوص من صورة السفينة (0..1): x, y, w, h */
  region: [number, number, number, number];
  /** مركز خط الماء داخل قماش البحر (0..1) */
  x: number;
  y: number;
  /** عرض السفينة كنسبة من عرض مساحة البحر */
  w: number;
  /** الارتفاع / العرض */
  asp: number;
  /** موضع خط الماء من أعلى السفينة (0..1) */
  wl: number;
  /** ميل السفينة مع الموج (راديان) */
  angle: number;
};

export type SeaShipsInfo = { canvas: HTMLCanvasElement; space: [number, number]; ships: SeaShipTransform[] };

export function createSeaScene(canvas: HTMLCanvasElement, opt?: { params?: object | undefined }): {
  setScene(t: unknown): void;
  setShips(s: unknown): void;
  setParams(p: unknown): void;
  getShips(): SeaShipsInfo | null;
  destroy(): void;
};
