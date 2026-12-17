/**
 * 檐下的灯笼：一根绳吊着，钟摆式晃动；点一下亮起来，过一阵自己熄掉。
 */
import type { LanternSpot } from './hutong';

export const LANTERN_RX = 7;
export const LANTERN_RY = 8;
/** 点亮后多久自己熄。不熄的话点满一轮就没得玩了 */
export const LIT_SECONDS = 50;

export interface Lantern {
  spot: LanternSpot;
  /** 摆角（弧度）与角速度 */
  angle: number;
  omega: number;
  /** 0 = 灭，1 = 全亮；点亮/熄灭都渐变 */
  glow: number;
  lit: boolean;
  litFor: number;
  /** 点亮瞬间的闪光，1→0 */
  flash: number;
}

export function createLanterns(spots: LanternSpot[]): Lantern[] {
  return spots.map((spot) => ({
    spot,
    angle: (Math.random() - 0.5) * 0.1,
    omega: 0,
    glow: 0,
    lit: false,
    litFor: 0,
    flash: 0,
  }));
}

/** 灯笼中心（随摆角移动），命中判定和绘制共用 */
export function lanternCenter(l: Lantern): { x: number; y: number } {
  const len = l.spot.drop + LANTERN_RY + 2;
  return { x: l.spot.x + Math.sin(l.angle) * len, y: l.spot.y + Math.cos(l.angle) * len };
}

/**
 * 阻尼摆。`wind` 是一点持续的微风：完全静止的灯笼看着像贴图。
 */
export function stepLantern(l: Lantern, dt: number, time: number): void {
  const wind = Math.sin(time * 0.7 + l.spot.x * 0.05) * 0.4;
  const accel = -9 * Math.sin(l.angle) - 1.6 * l.omega + wind;
  l.omega += accel * dt;
  l.angle += l.omega * dt;
  l.angle = Math.max(-0.9, Math.min(0.9, l.angle));
  if (l.lit) {
    l.litFor -= dt;
    if (l.litFor <= 0) l.lit = false;
  }
  const target = l.lit ? 1 : 0;
  // 亮得快、灭得慢，像烛火燃尽
  l.glow += (target - l.glow) * Math.min(1, dt * (l.lit ? 6 : 0.8));
  l.flash = Math.max(0, l.flash - dt * 2.2);
}

export function nudgeLantern(l: Lantern, strength: number): void {
  l.omega += strength;
}

/** 点亮；已经亮着的就续命并晃一下 */
export function lightLantern(l: Lantern): boolean {
  const wasLit = l.lit;
  l.lit = true;
  l.litFor = LIT_SECONDS + Math.random() * 15;
  l.flash = 1;
  l.omega += (Math.random() < 0.5 ? -1 : 1) * 2.4;
  return !wasLit;
}

export function drawLantern(ctx: CanvasRenderingContext2D, l: Lantern, time: number): void {
  const { x: hx, y: hy } = l.spot;
  const c = lanternCenter(l);
  const g = l.glow;
  // 光晕画在最底下，亮着才有
  if (g > 0.02) {
    const flicker = 1 + Math.sin(time * 13 + hx) * 0.04 + Math.sin(time * 7.3 + hy) * 0.03;
    const halo = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, 26 * flicker + l.flash * 16);
    halo.addColorStop(0, `rgba(255, 190, 90, ${0.55 * g})`);
    halo.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 26 * flicker + l.flash * 16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#3a2a20';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(c.x - Math.sin(l.angle) * LANTERN_RY, c.y - Math.cos(l.angle) * LANTERN_RY);
  ctx.stroke();

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(-l.angle);
  // 灯身：灭着是暗红，亮了从里往外透出橙黄
  const body = ctx.createRadialGradient(-1.5, -1, 1, 0, 0, LANTERN_RX + 2);
  body.addColorStop(0, mix('#8f2219', '#ffe07a', g));
  body.addColorStop(0.6, mix('#7d1d16', '#f2582b', g));
  body.addColorStop(1, mix('#5c140f', '#c8281e', g));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, LANTERN_RX, LANTERN_RY - 1, 0, 0, Math.PI * 2);
  ctx.fill();
  // 竖向骨架
  ctx.strokeStyle = `rgba(60, 10, 5, ${0.35 - g * 0.15})`;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.ellipse(0, 0, LANTERN_RX * 0.55, LANTERN_RY - 1, 0, 0, Math.PI * 2);
  ctx.moveTo(0, -LANTERN_RY + 1);
  ctx.lineTo(0, LANTERN_RY - 1);
  ctx.stroke();
  // 上下金色灯檐
  ctx.fillStyle = '#e9b949';
  ctx.fillRect(-3.5, -LANTERN_RY, 7, 2.2);
  ctx.fillRect(-3.5, LANTERN_RY - 2.2, 7, 2.2);
  // 流苏
  ctx.strokeStyle = '#e8453c';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -1.5; i <= 1.5; i += 1) {
    ctx.moveTo(i, LANTERN_RY);
    ctx.lineTo(i * 1.4 + Math.sin(time * 3 + hx) * 0.6, LANTERN_RY + 6);
  }
  ctx.stroke();
  ctx.restore();
}

/** 两个 #rrggbb 按 t 插值。灯笼亮度是连续的，不能只在两种颜色间切 */
export function mix(a: string, b: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const out = pa.map((v, i) => Math.round(v + (pb[i] - v) * k));
  return `rgb(${out[0]}, ${out[1]}, ${out[2]})`;
}
