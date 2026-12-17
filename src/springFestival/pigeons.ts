/**
 * 鸽群：隔一阵从胡同上空盘旋着飞过去一小群，飞走了天上又空下来。
 * 用胡同的本地坐标，跟远景一起缩放。
 */

export interface Pigeon {
  /** 相对鸽群中心的偏移 */
  dx: number;
  dy: number;
  phase: number;
}

export interface Flock {
  x: number;
  y: number;
  dir: 1 | -1;
  speed: number;
  /** 起飞后经过的时间，驱动盘旋 */
  t: number;
  birds: Pigeon[];
}

export function createFlock(fromX: number, y: number, dir: 1 | -1): Flock {
  const n = 5 + Math.floor(Math.random() * 4);
  const birds: Pigeon[] = [];
  for (let i = 0; i < n; i++) {
    birds.push({ dx: (Math.random() - 0.5) * 46, dy: (Math.random() - 0.5) * 18, phase: Math.random() * Math.PI * 2 });
  }
  return { x: fromX, y, dir, speed: 55 + Math.random() * 20, t: 0, birds };
}

export function updateFlock(flock: Flock, dt: number): void {
  flock.t += dt;
  flock.x += flock.dir * flock.speed * dt;
}

/** 盘旋：整群绕着一个往前移的圆心兜大圈，所以有时会往回飞一小段 */
function birdPosition(flock: Flock, b: Pigeon): { x: number; y: number; vx: number } {
  const w = 0.9;
  const a = flock.t * w + b.phase * 0.08;
  const x = flock.x + Math.cos(a) * 26 * flock.dir + b.dx;
  const y = flock.y + Math.sin(a) * 9 + b.dy + Math.sin(flock.t * 3 + b.phase) * 1.2;
  const vx = flock.dir * flock.speed - Math.sin(a) * 26 * w * flock.dir;
  return { x, y, vx };
}

/** 每只鸽子一个小身子 + 两片扇动的翅膀，远看就是一个个扑腾的「v」 */
export function drawPigeons(ctx: CanvasRenderingContext2D, flock: Flock | null, time: number): void {
  if (!flock) return;
  ctx.strokeStyle = '#4e5662';
  ctx.fillStyle = '#4e5662';
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.2;
  for (const b of flock.birds) {
    const p = birdPosition(flock, b);
    const face = p.vx >= 0 ? 1 : -1;
    const flap = Math.sin(time * 14 + b.phase);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 2.6, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.x - face * 0.8 - 4.6, p.y - 3.6 * flap);
    ctx.lineTo(p.x - face * 0.8, p.y);
    ctx.lineTo(p.x - face * 0.8 + 4.6, p.y - 3.6 * flap);
    ctx.stroke();
  }
}

/** 整群都离开了 [left, right] 这一段 */
export function flockGone(flock: Flock, left: number, right: number): boolean {
  return flock.dir === 1 ? flock.x - 60 > right : flock.x + 60 < left;
}
