/**
 * 街边一堆放花的孩子（两三个）：一个蹲在地上拿香去点一只喷花，点着了赶紧跳开捂耳朵；
 * 旁边的孩子有的站着等、捂着耳朵，有的手里摇一根呲花（仙女棒）。喷花喷完冒一阵烟，
 * 过一会儿换一只新的再点。
 *
 * 不进行人那套（会走、会出画面）：他们是站在原地的一小景。坐标以脚底为原点、
 * 孩子面朝 +x，和 people.ts 一致。喷花的火星是按时间算出来的，不走粒子系统 ——
 * 只是街角一个小东西，不值得每帧往粒子池里塞几十个点。
 */
import { drawFigure, drawHat, SHOE, SKIN, shade, type Hat, type Walker } from './people';
import type { Rng } from './hutong';

export type KidRole = 'lighter' | 'watcher' | 'sparkler';

export interface FireworkKid {
  /** 相对喷花的横向位置（本地坐标，未乘孩子的缩放） */
  dx: number;
  role: KidRole;
  facing: 1 | -1;
  coat: string;
  hat: Hat;
  scarf: string;
}

export interface KidGroup {
  /** 喷花在地上的位置 */
  x: number;
  kids: FireworkKid[];
  /** 这一组的时间零点：各组错开，不会一起点 */
  t0: number;
}

/** 一轮：蹲下点 → 引信滋滋响 → 喷 → 冒烟 → 歇一会儿 */
export const KID_CYCLE = 10;
const LIGHT_AT = 1.8;
const SPRAY_AT = 2.6;
const SPRAY_END = 6.6;

export const KID_SCALE = 0.74;
/** 一组占的半宽（本地坐标），排布和命中都用它 */
export const KID_GROUP_HALF = 60;

const COATS = ['#c8281e', '#e0573a', '#2f5aa8', '#d0302a', '#3d6b4a', '#b5462a'];
const HATS: Hat[] = ['beanie', 'kidBuns', 'earflap', 'beanie'];
const SCARVES = ['#f2c14e', '#ffffff', '#e8453c', '#4ea8ff'];

function pick<T>(rng: Rng, list: readonly T[]): T {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

function makeKid(rng: Rng, dx: number, role: KidRole, facing: 1 | -1): FireworkKid {
  return { dx, role, facing, coat: pick(rng, COATS), hat: pick(rng, HATS), scarf: pick(rng, SCARVES) };
}

/**
 * 一组孩子怎么站：点火的蹲在喷花左边或右边；另外一两个各自随机站在喷花的左边或右边，
 * 同一边的往外排开。都面朝喷花。点火的点着后往外跳开，所以同一边最近的那个要再站远一点
 */
export function arrangeKids(rng: Rng): FireworkKid[] {
  const lighterSide: 1 | -1 = rng() < 0.5 ? 1 : -1;
  const kids = [makeKid(rng, lighterSide * 9, 'lighter', (-lighterSide) as 1 | -1)];
  const others = 1 + Math.floor(rng() * 2);
  const roles: KidRole[] = rng() < 0.5 ? ['watcher', 'sparkler'] : ['sparkler', 'watcher'];
  const used: Record<string, number> = { '1': 0, '-1': 0 };
  for (let k = 0; k < others; k++) {
    const side: 1 | -1 = rng() < 0.5 ? 1 : -1;
    const n = used[String(side)]++;
    const near = side === lighterSide ? 32 : 18;
    kids.push(makeKid(rng, side * (near + n * 16 + rng() * 4), roles[k], (-side) as 1 | -1));
  }
  return kids;
}

/**
 * 整条胡同只摆一组：多了街上就闹哄哄的，跟舞狮一样同屏只有一份。
 * 只放在整段院墙前面，不挡大门、铺面（那是能点的地方，被孩子挡住就点不到了）。
 * 没有够宽的院墙就不摆。
 *
 * @param walls 院墙的横向范围
 */
export function buildKidGroup(rng: Rng, width: number, visibleLeft: number, walls: Array<[number, number]>): KidGroup | null {
  const spots = walls.filter(([l, r]) => r - l >= KID_GROUP_HALF * 2 + 8 && l >= visibleLeft + 10 && r <= width - 10);
  if (spots.length === 0) return null;
  const [l, r] = spots[Math.min(spots.length - 1, Math.floor(rng() * spots.length))];
  const x = l + KID_GROUP_HALF + 4 + rng() * (r - l - KID_GROUP_HALF * 2 - 8);
  return { x, kids: arrangeKids(rng), t0: rng() * KID_CYCLE };
}

/** 这一组此刻在一轮里的哪一秒 */
export function groupClock(g: KidGroup, time: number): number {
  return (((time - g.t0) % KID_CYCLE) + KID_CYCLE) % KID_CYCLE;
}

/** 点一下：直接跳到「点着了」，引信马上滋滋响 */
export function igniteGroup(g: KidGroup, time: number): void {
  const t = groupClock(g, time);
  if (t >= LIGHT_AT && t < SPRAY_END) return; // 正在喷，不打断
  g.t0 = time - LIGHT_AT;
}

/** 正在喷花（给场景放声音、判断要不要冒火星用） */
export function isSpraying(g: KidGroup, time: number): boolean {
  const t = groupClock(g, time);
  return t >= SPRAY_AT && t < SPRAY_END;
}

export function kidGroupBounds(g: KidGroup, groundY: number) {
  const h = 40 * KID_SCALE;
  return { x: g.x - KID_GROUP_HALF, y: groundY - h, w: KID_GROUP_HALF * 2, h };
}

/** 一个假的 Walker，借 people.ts 那套身体来画站着的孩子 */
function asWalker(k: FireworkKid, phase: number): Walker {
  return { kind: 'firecracker', x: 0, dir: 1, speed: 0, phase, scale: 1, coat: k.coat, hop: 0, say: null, sayFor: 0, seed: 0 };
}

/**
 * 蹲着的孩子：屁股坐在脚后跟上，身子往前探，一只手伸出去拿香点喷花。
 * reach 0..1：手往前伸的程度；点着后整个人往后一缩。
 */
function drawSquatter(ctx: CanvasRenderingContext2D, k: FireworkKid, reach: number, time: number): void {
  const pants = '#2d2a33';
  const lean = reach * 2.5;
  // 后脚、前脚
  ctx.fillStyle = SHOE;
  ctx.fillRect(-4, -1.6, 3.8, 1.6);
  ctx.fillRect(1, -1.6, 4, 1.6);
  // 腿：膝盖顶在胸前
  ctx.strokeStyle = pants;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-2.5, -6);
  ctx.lineTo(3.5, -10);
  ctx.lineTo(3, -1);
  ctx.stroke();
  // 棉袄：圆滚滚一团，往前探
  ctx.fillStyle = k.coat;
  ctx.beginPath();
  ctx.moveTo(-5, -5);
  ctx.quadraticCurveTo(-6.5, -13, -1 + lean, -19);
  ctx.quadraticCurveTo(4 + lean, -19.5, 5 + lean, -14);
  ctx.quadraticCurveTo(5.5, -8, 2, -5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = shade(k.coat);
  ctx.fillRect(-4.6, -6, 7, 1.1);
  ctx.fillStyle = k.scarf;
  ctx.fillRect(-1.5 + lean, -20, 5.8, 2);
  // 头
  ctx.save();
  ctx.translate(1.8 + lean, -23.5);
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(0, 0, 4.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(232, 96, 80, 0.45)';
  ctx.beginPath();
  ctx.arc(2.2, 1.3, 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2420';
  ctx.fillRect(2.1, -1, 1, 1.2);
  ctx.translate(-0.8, 29.5);
  drawHat(ctx, k.hat);
  ctx.restore();
  // 伸出去的手 + 一根香，香头一点红光
  const hx = 7 + reach * 4;
  const hy = -11 + reach * 3;
  ctx.strokeStyle = k.coat;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(2 + lean, -16);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(hx, hy, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a5a3a';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(hx + 5, hy + 4);
  ctx.stroke();
  const ember = 0.6 + Math.sin(time * 9) * 0.3;
  ctx.fillStyle = `rgba(255, 110, 50, ${ember})`;
  ctx.beginPath();
  ctx.arc(hx + 5, hy + 4, 1, 0, Math.PI * 2);
  ctx.fill();
}

/** 呲花：一根细铁丝，顶上一团星星点点的金火，随手一圈圈地摇 */
function drawSparkler(ctx: CanvasRenderingContext2D, hand: [number, number], time: number): void {
  const a = -1.1 + Math.sin(time * 3.2) * 0.5;
  const len = 10;
  const tx = hand[0] + Math.cos(a) * len;
  const ty = hand[1] + Math.sin(a) * len;
  ctx.strokeStyle = '#6b6b6b';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(hand[0], hand[1]);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  const glow = ctx.createRadialGradient(tx, ty, 0.3, tx, ty, 6);
  glow.addColorStop(0, 'rgba(255, 240, 180, 0.9)');
  glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(tx, ty, 6, 0, Math.PI * 2);
  ctx.fill();
  // 火星：每 0.07 秒换一组方向，像在噼啪地迸
  const tick = Math.floor(time / 0.07);
  ctx.strokeStyle = '#ffe38a';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const r = Math.sin(tick * 12.9898 + i * 78.233) * 43758.5453;
    const u = r - Math.floor(r);
    const ang = u * Math.PI * 2;
    const l = 2.5 + ((u * 7) % 1) * 3.5;
    ctx.moveTo(tx + Math.cos(ang) * 1.2, ty + Math.sin(ang) * 1.2);
    ctx.lineTo(tx + Math.cos(ang) * l, ty + Math.sin(ang) * l);
  }
  ctx.stroke();
}

/** 地上的喷花：一只红纸筒，喷的时候一束金火往上窜、往两边落 */
function drawFountain(ctx: CanvasRenderingContext2D, t: number, time: number): void {
  // 纸筒
  ctx.fillStyle = '#c8281e';
  ctx.fillRect(-2.6, -6, 5.2, 6);
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(-2.6, -4.4, 5.2, 1);
  ctx.fillStyle = '#3a2a20';
  ctx.fillRect(-2.6, -6.6, 5.2, 0.8);
  // 引信：点着后滋滋冒火星往下烧
  if (t >= LIGHT_AT && t < SPRAY_AT) {
    const u = (t - LIGHT_AT) / (SPRAY_AT - LIGHT_AT);
    const fx = 2.6 + (1 - u) * 3;
    const fy = -2 - (1 - u) * 2;
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(2.6, -3);
    ctx.lineTo(fx, fy);
    ctx.stroke();
    ctx.fillStyle = '#ffe38a';
    for (let i = 0; i < 4; i++) {
      const a = time * 30 + i * 1.7;
      ctx.fillRect(fx + Math.cos(a) * 1.6, fy + Math.sin(a) * 1.6, 0.7, 0.7);
    }
  } else if (t < LIGHT_AT) {
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(2.6, -3);
    ctx.lineTo(5.6, -5);
    ctx.stroke();
  }
  if (t >= SPRAY_AT && t < SPRAY_END) {
    const fade = Math.min(1, (t - SPRAY_AT) / 0.3, (SPRAY_END - t) / 0.6);
    // 地上一圈暖光
    const glow = ctx.createRadialGradient(0, -8, 1, 0, -8, 26);
    glow.addColorStop(0, `rgba(255, 220, 140, ${0.55 * fade})`);
    glow.addColorStop(1, 'rgba(255, 200, 100, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -8, 26, 0, Math.PI * 2);
    ctx.fill();
    // 火星：每颗沿抛物线飞 0.9 秒，按出生时刻错开
    const n = 56;
    const life = 1;
    for (let i = 0; i < n; i++) {
      const born = Math.floor((time - (i / n) * life) / life) * life + (i / n) * life;
      const age = (time - born) / life;
      const r = Math.sin(born * 91.7 + i * 12.3) * 43758.5453;
      const u = r - Math.floor(r);
      const ang = -Math.PI / 2 + (u - 0.5) * 0.9;
      const v = (46 + ((u * 13) % 1) * 22) * fade;
      const s = age * life;
      const x = Math.cos(ang) * v * s;
      const y = -6 + Math.sin(ang) * v * s + 0.5 * 70 * s * s;
      if (y > 0) continue;
      // 每颗火星拖一小截尾巴，顺着它此刻的速度方向
      const vx = Math.cos(ang) * v;
      const vy = Math.sin(ang) * v + 70 * s;
      ctx.globalAlpha = (1 - age * 0.8) * fade;
      ctx.strokeStyle = age < 0.35 ? '#fffbe6' : age < 0.7 ? '#ffd45a' : '#ff8a3a';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - vx * 0.045, y - vy * 0.045);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // 喷完冒一阵烟
  if (t >= SPRAY_END - 0.4 && t < SPRAY_END + 2.4) {
    const u = (t - (SPRAY_END - 0.4)) / 2.8;
    ctx.fillStyle = `rgba(200, 200, 205, ${0.45 * (1 - u)})`;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(Math.sin(i * 2 + u * 3) * 3, -8 - u * 18 - i * 4, 3 + u * 5 + i, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawKidGroup(ctx: CanvasRenderingContext2D, g: KidGroup, groundY: number, time: number): void {
  const t = groupClock(g, time);
  const lit = t >= LIGHT_AT;
  const spraying = t >= SPRAY_AT && t < SPRAY_END;
  // 喷完那一会儿喷花不在了（换新的之前）
  const hasFountain = t < SPRAY_END + 1.6;
  ctx.save();
  ctx.translate(g.x, groundY);
  ctx.scale(KID_SCALE, KID_SCALE);
  // 地上的影子
  ctx.fillStyle = 'rgba(60, 60, 70, 0.16)';
  for (const k of g.kids) {
    ctx.beginPath();
    ctx.ellipse(k.dx, 0, 6, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const k of g.kids) {
    ctx.save();
    // 点着后点火的那个往后一跳
    const back = k.role === 'lighter' && lit ? Math.min(1, (t - LIGHT_AT) / 0.35) : 0;
    const jump = k.role === 'lighter' ? Math.sin(Math.min(1, back) * Math.PI) * 5 : 0;
    ctx.translate(k.dx - k.facing * back * 8, -jump);
    ctx.scale(k.facing, 1);
    if (k.role === 'lighter' && !lit) {
      drawSquatter(ctx, k, (Math.sin(t * 2.2) + 1) / 2, time);
    } else if (k.role === 'sparkler') {
      // 摇着呲花，喷的时候另一只手也举起来
      const hand: [number, number] = [6, -18 + Math.sin(time * 3.2) * 1.5];
      drawFigure(ctx, asWalker(k, time * 2), { hat: k.hat, scarf: k.scarf, stride: 0, front: hand, back: spraying ? [-3, -36] : [-3, -14] });
      drawSparkler(ctx, hand, time + k.dx);
    } else {
      // 等着的、跳开的：点着之后都捂耳朵，喷起来就蹦着拍手
      const cheer = spraying && t > SPRAY_AT + 1.2;
      const clap = Math.sin(time * 10) * 1.5;
      const front: [number, number] = cheer ? [4 + clap, -34] : lit ? [3.8, -29.5] : [4, -15];
      const backH: [number, number] = cheer ? [-1 - clap, -35] : lit ? [-1.8, -29.5] : [-3, -15];
      const hopY = cheer ? Math.abs(Math.sin(time * 5 + k.dx)) * 2 : 0;
      ctx.translate(0, -hopY);
      drawFigure(ctx, asWalker(k, 0), { hat: k.hat, scarf: k.scarf, stride: 0, front, back: backH });
    }
    ctx.restore();
  }
  if (hasFountain) drawFountain(ctx, t, time);
  ctx.restore();
}
