/**
 * shipConditionFx.ts — نفس رسومات حالة السفينة الموجودة في معاينة الأدمن
 * (public/ship-effects/index.html: دخان، نار، حطام، تفكك السفينة، ضوء الإصلاح الحلزوني)
 * منقولة كما هي، لكن بدل المتغيرات العامة كل دالة تأخذ وقت بداية التأثير وقوته،
 * فتُرسم فوق أي سفينة في أي محيط (محيطك أو محيط الخصم).
 *
 * كل الدوال ترسم داخل إطار صورة السفينة الكاملة (0..W × 0..H) — نفس إطار المعاينة.
 */
export type CondMode = "damaged" | "destroyed" | "repair";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smoothFx = (v: number) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };

/** نفس effectPower في المعاينة: يقوى التأثير مع مستوى السفينة. */
export function effectPower(tier: number | null | undefined, strength = 1.3) {
  const lv = clamp(Number(tier) || 1, 1, 10);
  return Math.min(2.25, (0.7 + lv * 0.03) * strength);
}

type C = CanvasRenderingContext2D;

/** دخان خلف السفينة — destroyed: كثيف وأسود، damaged: خفيف. */
export function drawSmokeBehind(ctx: C, W: number, H: number, now: number, power: number, startedAt: number, destroyed: boolean, amount = 1) {
  const elapsed = Math.max(0, (now - startedAt) / 1000);
  ctx.save(); ctx.globalCompositeOperation = "source-over";
  const count = Math.round((destroyed ? 27 : 12) * clamp(amount, 0.35, 1.4));
  for (let i = 0; i < count; i++) {
    const phase = (elapsed * (destroyed ? 0.23 : 0.17) + i * 0.071) % 1, lane = i % 5;
    const originX = W * (0.18 + lane * 0.16), drift = Math.sin(now * 0.0007 + i * 1.91) * W * (0.014 + phase * 0.025);
    const px = originX + drift, py = H * (0.82 - phase * (destroyed ? 0.48 : 0.34));
    const r = W * (0.014 + phase * (destroyed ? 0.06 : 0.036)), alpha = (1 - phase) * (destroyed ? 0.43 : 0.16 * amount) * Math.min(1.45, power);
    const g = ctx.createRadialGradient(px - r * 0.18, py - r * 0.2, 1, px, py, r);
    g.addColorStop(0, `rgba(179,169,152,${alpha})`); g.addColorStop(0.42, `rgba(112,112,108,${alpha * 0.82})`);
    g.addColorStop(0.78, `rgba(53,59,62,${alpha * 0.56})`); g.addColorStop(1, "rgba(37,45,50,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(px, py, r * 0.77, r * 1.22, Math.sin(now * 0.001 + i) * 0.16, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** ألسنة النار — sites اختياري لنار صغيرة على سفينة متضررة. */
export function drawFire(ctx: C, W: number, H: number, now: number, power: number, elapsed: number, sites = [0.27, 0.38, 0.49, 0.6, 0.71, 0.82], scale = 1) {
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = smoothFx(elapsed / 0.42); ctx.lineJoin = "round";
  for (let i = 0; i < sites.length; i++) {
    const x = W * sites[i]!, y = H * (0.805 + (i % 2) * 0.018), f = 0.72 + 0.28 * Math.sin(now * 0.012 + i * 2.3), h = H * (0.125 + power * 0.065) * f * scale;
    const s = scale;
    ctx.shadowColor = "#ff4b14"; ctx.shadowBlur = W * (0.027 + 0.018 * power) * s;
    const outer = ctx.createLinearGradient(0, y - h, 0, y + H * 0.012);
    outer.addColorStop(0, "rgba(255,246,173,.08)"); outer.addColorStop(0.3, "rgba(255,190,52,.86)"); outer.addColorStop(0.72, "rgba(255,81,20,.92)"); outer.addColorStop(1, "rgba(133,28,14,.15)");
    ctx.fillStyle = outer; ctx.beginPath(); ctx.moveTo(x - W * 0.032 * s, y);
    ctx.bezierCurveTo(x - W * 0.044 * s, y - h * 0.3, x - W * 0.014 * s, y - h * 0.56, x - W * 0.006 * s, y - h);
    ctx.bezierCurveTo(x + W * 0.01 * s, y - h * 0.69, x + W * 0.012 * s, y - h * 0.4, x + W * 0.038 * s, y); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = "rgba(255,246,190,.88)"; ctx.beginPath(); ctx.moveTo(x - W * 0.012 * s, y);
    ctx.quadraticCurveTo(x - W * 0.01 * s, y - h * 0.38, x + W * 0.004 * s, y - h * 0.65);
    ctx.quadraticCurveTo(x + W * 0.018 * s, y - h * 0.3, x + W * 0.014 * s, y); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** شظايا الخشب المتطايرة لحظة التدمير. */
export function drawDebris(ctx: C, W: number, H: number, elapsed: number) {
  ctx.save(); ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < 38; i++) {
    const age = elapsed - i * 0.034; if (age < 0 || age > 2.65) continue;
    const lane = i % 7, sx = W * (0.25 + lane * 0.082), sy = H * (0.775 + (i % 3) * 0.035), dir = i % 2 ? 1 : -1, vx = dir * W * (0.14 + (i % 5) * 0.025), vy = -H * (0.26 + (i % 4) * 0.055);
    const px = sx + vx * age, py = sy + vy * age + H * 0.11 * age * age, angle = age * (3.4 + (i % 4));
    const fade = age > 2 ? (2.65 - age) / 0.65 : 1, r = W * (0.011 + (i % 3) * 0.003);
    ctx.save(); ctx.translate(px, py); ctx.rotate(angle); ctx.globalAlpha = fade;
    ctx.fillStyle = i % 3 === 0 ? "#f3ae50" : i % 2 ? "#75462d" : "#b87a43";
    ctx.shadowColor = i % 3 === 0 ? "#ff9c38" : "transparent"; ctx.shadowBlur = i % 3 === 0 ? W * 0.006 : 0;
    ctx.beginPath(); ctx.moveTo(-r * 2, -r * 0.42); ctx.lineTo(r * 1.8, -r * 0.8); ctx.lineTo(r * 2.7, r * 0.1); ctx.lineTo(-r * 0.4, r * 0.65); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,199,112,.82)"; ctx.lineWidth = Math.max(1, W * 0.0013); ctx.stroke(); ctx.restore();
  }
  ctx.restore();
}

const PIECES = [
  { cx: 0.25, cy: 0.3, dx: -0.065, dy: -0.018, r: -0.045, poly: [[0, 0], [0.5, 0], [0.46, 0.13], [0.53, 0.23], [0.46, 0.32], [0.52, 0.41], [0.47, 0.5], [0.52, 0.59], [0.4, 0.61], [0.28, 0.58], [0.14, 0.61], [0, 0.59]] },
  { cx: 0.75, cy: 0.3, dx: 0.065, dy: -0.01, r: 0.05, poly: [[0.5, 0], [1, 0], [1, 0.59], [0.84, 0.61], [0.72, 0.58], [0.6, 0.61], [0.52, 0.59], [0.47, 0.5], [0.52, 0.41], [0.46, 0.32], [0.53, 0.23], [0.46, 0.13]] },
  { cx: 0.25, cy: 0.8, dx: -0.04, dy: 0.04, r: -0.035, poly: [[0, 0.59], [0.14, 0.61], [0.28, 0.58], [0.4, 0.61], [0.52, 0.59], [0.47, 0.71], [0.53, 0.8], [0.47, 0.88], [0.52, 1], [0, 1]] },
  { cx: 0.75, cy: 0.8, dx: 0.045, dy: 0.055, r: 0.045, poly: [[0.52, 0.59], [0.6, 0.61], [0.72, 0.58], [0.84, 0.61], [1, 0.59], [1, 1], [0.52, 1], [0.47, 0.88], [0.53, 0.8], [0.47, 0.71]] },
] as const;

/** السفينة تتشقق لأربع قطع تتباعد (img = صورة محروقة جاهزة بمقاس الإطار). */
export function drawBrokenShip(ctx: C, img: CanvasImageSource, W: number, H: number, p: number) {
  for (const piece of PIECES) {
    const cx = piece.cx * W, cy = piece.cy * H;
    ctx.save(); ctx.translate(cx + piece.dx * W * p, cy + piece.dy * H * p); ctx.rotate(piece.r * p); ctx.translate(-cx, -cy);
    ctx.beginPath(); piece.poly.forEach((pt, i) => { const px = pt[0] * W, py = pt[1] * H; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
    ctx.closePath(); ctx.clip(); ctx.drawImage(img, 0, 0, W, H); ctx.restore();
  }
}

/** وميض الاصطدام خلف السفينة (نصف ثانية). */
export function drawImpactGlow(ctx: C, W: number, H: number, now: number, startedAt: number) {
  const age = Math.max(0, (now - startedAt) / 1000); if (age > 0.5) return;
  const p = 1 - age / 0.5, x = W * 0.5, y = H * 0.79, r = W * (0.045 + age * 0.13), g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,248,204,${0.8 * p})`); g.addColorStop(0.24, `rgba(255,173,61,${0.65 * p})`); g.addColorStop(1, "rgba(255,84,23,0)");
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

/** شرر الجمر الصاعد فوق السفينة المدمرة. */
export function drawEmbers(ctx: C, W: number, H: number, now: number, power: number, elapsed: number, count = 30) {
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < count; i++) {
    const phase = (elapsed * 0.42 + i / count) % 1, lane = i % 6, px = W * (0.27 + lane * 0.09) + Math.sin(now * 0.002 + i) * W * (0.018 + phase * 0.03), py = H * (0.82 - phase * 0.42);
    const r = W * (0.0025 + 0.003 * (0.5 + 0.5 * Math.sin(now * 0.013 + i))), a = (1 - phase) * power * 0.72;
    ctx.shadowColor = "#ff9a42"; ctx.shadowBlur = r * 5; ctx.fillStyle = `rgba(255,197,96,${a})`; ctx.beginPath(); ctx.arc(px, py, r * 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawRepairSpiral(ctx: C, W: number, H: number, now: number, front: boolean, power: number, startedAt: number, fromBroken: boolean) {
  const elapsed = (now - startedAt) / 1000, delay = fromBroken ? 0.9 : 0.1, rise = smoothFx((elapsed - delay) / 1.78); if (rise < 0.01) return;
  const cx = W * 0.5, steps = Math.max(8, Math.floor(rise * 190)), activation = Math.min(0.95, (front ? 0.62 : 0.28) * power * (0.35 + 0.65 * rise));
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath();
  let drawing = false;
  for (let i = 0; i <= steps; i++) {
    const u = rise * i / steps, theta = u * Math.PI * 2 * 1.18 - now * 0.0019, isFront = Math.cos(theta) > 0;
    if (isFront !== front) { drawing = false; continue; }
    const rx = W * (0.13 + 0.24 * Math.sin(Math.PI * u)), px = cx + Math.sin(theta) * rx, py = H * (0.95 - 0.74 * u);
    if (!drawing) { ctx.moveTo(px, py); drawing = true; } else ctx.lineTo(px, py);
  }
  const grad = ctx.createLinearGradient(0, H * 0.95, 0, H * 0.21);
  grad.addColorStop(0, "rgba(255,231,174,.98)"); grad.addColorStop(0.42, "rgba(115,232,255,.98)"); grad.addColorStop(1, "rgba(255,223,154,.90)");
  ctx.globalAlpha = activation; ctx.strokeStyle = grad; ctx.lineWidth = W * (front ? 0.012 : 0.007);
  ctx.shadowColor = front ? "#86eaff" : "#f8d28c"; ctx.shadowBlur = W * (front ? 0.022 : 0.012); ctx.stroke();
  const u = rise, theta = u * Math.PI * 2 * 1.18 - now * 0.0019;
  if ((Math.cos(theta) > 0) === front) {
    const rx = W * (0.13 + 0.24 * Math.sin(Math.PI * u)), px = cx + Math.sin(theta) * rx, py = H * (0.95 - 0.74 * u), r = W * (front ? 0.027 : 0.016), g = ctx.createRadialGradient(px, py, 1, px, py, r);
    g.addColorStop(0, "rgba(255,255,241,.98)"); g.addColorStop(0.24, "rgba(255,221,145,.92)"); g.addColorStop(0.58, "rgba(100,226,255,.62)"); g.addColorStop(1, "rgba(89,215,255,0)");
    ctx.globalAlpha = front ? 0.95 : 0.55; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** ضوء الإصلاح خلف السفينة (المخروط + الحلزون الخلفي). */
export function drawRepairBehind(ctx: C, W: number, H: number, now: number, power: number, startedAt: number, fromBroken: boolean) {
  const cx = W * 0.5, sourceY = H * 0.965, shipY = H * 0.4, pulse = 0.78 + 0.22 * Math.sin(now * 0.0031), elapsed = (now - startedAt) / 1000;
  const activation = smoothFx((elapsed - (fromBroken ? 0.88 : 0)) / 0.38) * (1 - smoothFx((elapsed - 3.1) / 0.6));
  if (activation <= 0.001) return;
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const cone = ctx.createLinearGradient(0, shipY, 0, sourceY);
  cone.addColorStop(0, "rgba(255,230,169,0)"); cone.addColorStop(0.18, `rgba(119,224,255,${0.055 * power * activation})`);
  cone.addColorStop(0.42, `rgba(119,224,255,${0.2 * power * activation})`); cone.addColorStop(0.76, `rgba(255,205,107,${0.43 * power * pulse * activation})`);
  cone.addColorStop(1, `rgba(255,246,209,${0.78 * power * pulse * activation})`);
  ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(cx - W * 0.38, shipY); ctx.lineTo(cx + W * 0.38, shipY); ctx.lineTo(cx + W * 0.055, sourceY); ctx.lineTo(cx - W * 0.055, sourceY); ctx.closePath(); ctx.fill();
  const glow = ctx.createRadialGradient(cx, sourceY - H * 0.012, 1, cx, sourceY - H * 0.012, W * 0.25);
  glow.addColorStop(0, `rgba(255,252,226,${0.88 * power * pulse * activation})`); glow.addColorStop(0.18, `rgba(255,211,116,${0.56 * power * pulse * activation})`);
  glow.addColorStop(0.55, `rgba(99,221,255,${0.24 * power * pulse * activation})`); glow.addColorStop(1, "rgba(70,208,255,0)");
  ctx.fillStyle = glow; ctx.fillRect(cx - W * 0.27, sourceY - H * 0.2, W * 0.54, H * 0.22);
  ctx.restore();
  drawRepairSpiral(ctx, W, H, now, false, power, startedAt, fromBroken);
}

/** شرارات الإصلاح الصاعدة + الحلزون الأمامي. */
export function drawRepairFront(ctx: C, W: number, H: number, now: number, power: number, startedAt: number, fromBroken: boolean) {
  const elapsed = (now - startedAt) / 1000, delay = fromBroken ? 0.9 : 0, cx = W * 0.5;
  const ready = smoothFx((elapsed - delay) / 0.36) * (1 - smoothFx((elapsed - 3.1) / 0.6));
  if (ready <= 0.001) return;
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 52; i++) {
    const phase = (Math.max(0, elapsed - delay) * 0.34 + i / 52) % 1, spread = 0.018 + phase * 0.17, px = cx + Math.sin(now * 0.0018 + i * 2.17) * W * spread, py = H * (0.95 - phase * 0.56);
    const pulse = 0.62 + 0.38 * Math.sin(now * 0.008 + i * 1.31), r = W * (0.0032 + 0.0038 * pulse), alpha = Math.sin(Math.PI * phase) * power * (0.48 + 0.35 * pulse) * ready;
    if (alpha <= 0) continue;
    const g = ctx.createRadialGradient(px, py, 0, px, py, r * 3.6);
    g.addColorStop(0, `rgba(255,255,224,${Math.min(1, alpha)})`); g.addColorStop(0.28, `rgba(132,238,255,${Math.min(0.9, alpha * 0.85)})`); g.addColorStop(1, "rgba(79,216,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r * 3.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  drawRepairSpiral(ctx, W, H, now, true, power, startedAt, fromBroken);
}

/** مدة تأثير الإصلاح كاملاً بالمللي ثانية (نفس المعاينة). */
export const REPAIR_FX_MS = 3800;
