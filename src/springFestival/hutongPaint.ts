/**
 * 胡同的画法：灰砖墙、筒瓦屋顶、红漆门楼，屋顶墙帽上都压着雪。布局见 hutong.ts，这里只照着画。
 *
 * 前后层次靠三件事：退后一进的墙颜色更淡、墙根更高；贴路沿的那块两侧画墀头（凸出的砖垛），
 * 并往后面那块墙上投一道影子；远景的古建筑剪影见 skyline.ts。
 */
import {
  COUPLETS,
  gateDoorRect,
  moduleBase,
  smallDoorRect,
  type GateModule,
  type HutongModule,
  type SmallDoorModule,
  seededRng,
} from './hutong';
import { drawHorizontalStrip, drawVerticalStrip } from './paint';

const GOLD = '#e9b949';
const SNOW = '#ffffff';
const SNOW_SHADE = '#dfe8f2';

/** 两种进深的墙色：退后一进的更淡，和贴路沿那块分得开 */
const BRICK = ['#959ba3', '#b6bcc3'] as const;
const BRICK_DARK = ['#7a8088', '#9ea4ac'] as const;
const TILE = ['#41464f', '#626873'] as const;
const TILE_LIGHT = ['#5a606a', '#787e89'] as const;

/**
 * 一条积雪：沿 [x0, x1] 铺在 y 上，上沿是一串起伏的圆包，下沿平。
 * 起伏由 seed 决定，同一块每帧都画在同一处，不会抖。
 */
export function drawSnowCap(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, thick: number, seed: number): void {
  const rng = seededRng(seed);
  ctx.fillStyle = SNOW;
  ctx.beginPath();
  ctx.moveTo(x0 - 1, y + 1);
  let x = x0 - 1;
  while (x < x1 + 1) {
    const step = 5 + rng() * 7;
    const nx = Math.min(x1 + 1, x + step);
    ctx.quadraticCurveTo((x + nx) / 2, y - thick * (0.7 + rng() * 0.6), nx, y - thick * 0.4);
    x = nx;
  }
  ctx.lineTo(x1 + 1, y + 1.5);
  ctx.closePath();
  ctx.fill();
  // 下沿一道浅蓝阴影，白雪压在浅色背景上才看得出来
  ctx.fillStyle = SNOW_SHADE;
  ctx.fillRect(x0 - 1, y + 0.5, x1 - x0 + 2, 1.2);
}

/** 檐口的冰凌：几根往下尖的小三角，长短不一 */
function drawIcicles(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, seed: number): void {
  const rng = seededRng(seed + 7);
  ctx.fillStyle = 'rgba(232, 242, 252, 0.95)';
  for (let x = x0 + 4 + rng() * 6; x < x1 - 3; x += 9 + rng() * 16) {
    const len = 2.5 + rng() * 4.5;
    ctx.beginPath();
    ctx.moveTo(x - 1.2, y);
    ctx.lineTo(x + 1.2, y);
    ctx.lineTo(x, y + len);
    ctx.closePath();
    ctx.fill();
  }
}

/** 灰砖墙：底色 + 错缝砖缝 + 下碱（墙根那截深色） */
export function drawWall(ctx: CanvasRenderingContext2D, x: number, top: number, w: number, base: number, depth: 0 | 1): void {
  const h = base - top;
  ctx.fillStyle = BRICK[depth];
  ctx.fillRect(x, top, w, h);
  const plinth = Math.min(11, h * 0.24);
  ctx.fillStyle = BRICK_DARK[depth];
  ctx.fillRect(x, base - plinth, w, plinth);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let y = base - 4.5, row = 0; y > top + 2; y -= 4.5, row++) {
    ctx.moveTo(x, y + 0.5);
    ctx.lineTo(x + w, y + 0.5);
    // 错缝：奇偶行的竖缝错开半块砖
    for (let bx = x + (row % 2 ? 5 : 0); bx < x + w; bx += 10) {
      ctx.moveTo(bx + 0.5, y);
      ctx.lineTo(bx + 0.5, y - 4.5);
    }
  }
  ctx.stroke();
}

/**
 * 筒瓦屋顶：一个两端起翘的梯形 + 竖向瓦垄 + 正脊，屋面上半截压着雪。
 * `ridge` 为真时屋脊两头画上翘的蝎子尾（门楼才有，院墙的墙帽没有）。
 */
export function drawRoof(
  ctx: CanvasRenderingContext2D,
  x: number,
  w: number,
  eaveY: number,
  depth: number,
  overhang: number,
  ridge: boolean,
  tone: 0 | 1,
  seed: number,
): void {
  const left = x - overhang;
  const right = x + w + overhang;
  const top = eaveY - depth;
  ctx.fillStyle = TILE[tone];
  ctx.beginPath();
  ctx.moveTo(left - 3, eaveY - 3); // 檐角起翘
  ctx.quadraticCurveTo(left + 4, eaveY, left + 10, eaveY);
  ctx.lineTo(right - 10, eaveY);
  ctx.quadraticCurveTo(right - 4, eaveY, right + 3, eaveY - 3);
  ctx.lineTo(right - depth * 0.5, top);
  ctx.lineTo(left + depth * 0.5, top);
  ctx.closePath();
  ctx.fill();
  if (depth >= 8) {
    // 瓦垄只在露出来的下半截画：上半截被雪盖住了
    ctx.strokeStyle = TILE_LIGHT[tone];
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let tx = left + 6; tx < right - 4; tx += 4.5) {
      ctx.moveTo(tx, eaveY - 1);
      ctx.lineTo(tx + (tx < (left + right) / 2 ? 0.6 : -0.6), eaveY - depth * 0.45);
    }
    ctx.stroke();
    // 屋面积雪：上沿贴着正脊，下沿起伏不齐，有几处垂得更低
    const rng = seededRng(seed);
    ctx.fillStyle = SNOW;
    ctx.beginPath();
    ctx.moveTo(left + depth * 0.5, top);
    ctx.lineTo(right - depth * 0.5, top);
    const slopeY = top + depth * 0.55;
    ctx.lineTo(right - depth * 0.25, slopeY);
    for (let sx = right - depth * 0.25; sx > left + depth * 0.25; ) {
      const step = 6 + rng() * 10;
      const nx = Math.max(left + depth * 0.25, sx - step);
      ctx.quadraticCurveTo((sx + nx) / 2, slopeY + 1.5 + rng() * depth * 0.25, nx, slopeY);
      sx = nx;
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(190, 205, 222, 0.5)';
    ctx.fillRect(left + depth * 0.5, top + 1, right - left - depth, 1);
  } else {
    // 墙帽太窄，整面都盖住
    ctx.fillStyle = SNOW;
    ctx.fillRect(left + depth * 0.5, top, right - left - depth, depth * 0.6);
  }
  // 檐口一排瓦当
  ctx.fillStyle = tone ? '#4c5159' : '#3a3e45';
  for (let tx = left + 7; tx < right - 5; tx += 4.5) {
    ctx.beginPath();
    ctx.arc(tx, eaveY - 0.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  drawIcicles(ctx, left + 8, right - 8, eaveY + 0.5, seed);
  // 正脊 + 脊上的雪
  ctx.fillStyle = tone ? '#4c5159' : '#383c43';
  ctx.fillRect(left + depth * 0.5 - 2, top - 3, right - left - depth + 4, 3.5);
  if (ridge) {
    for (const [ex, dir] of [
      [left + depth * 0.5 - 2, -1],
      [right - depth * 0.5 + 2, 1],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(ex, top + 1);
      ctx.quadraticCurveTo(ex + dir * 5, top - 1, ex + dir * 6, top - 8);
      ctx.lineTo(ex + dir * 2, top - 4);
      ctx.closePath();
      ctx.fill();
    }
  }
  drawSnowCap(ctx, left + depth * 0.5 - 1, right - depth * 0.5 + 1, top - 3, 3.2, seed + 3);
}

/** 门楼两侧的墀头：凸出墙面的砖垛，顶上一块雕花的戗檐 */
function drawPier(ctx: CanvasRenderingContext2D, x: number, top: number, base: number, w: number, seed: number): void {
  ctx.fillStyle = '#8e949b';
  ctx.fillRect(x, top, w, base - top);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(x + w - 1.5, top, 1.5, base - top);
  ctx.fillStyle = '#b2a893'; // 戗檐砖雕
  ctx.fillRect(x - 1, top, w + 2, 5);
  ctx.strokeStyle = '#7d7464';
  ctx.lineWidth = 0.6;
  ctx.strokeRect(x - 0.5, top + 0.5, w + 1, 4);
  drawSnowCap(ctx, x - 1.5, x + w + 1.5, top, 2.2, seed);
}

/**
 * 贴路沿那块投在相邻退后墙面上的影子：一道往外渐淡的竖条。
 * 没有它两块墙只是颜色不同，看不出谁在前
 */
export function drawCastShadow(ctx: CanvasRenderingContext2D, edgeX: number, top: number, base: number, dir: 1 | -1): void {
  const g = ctx.createLinearGradient(edgeX, 0, edgeX + dir * 12, 0);
  g.addColorStop(0, 'rgba(40, 46, 56, 0.34)');
  g.addColorStop(1, 'rgba(40, 46, 56, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(dir === 1 ? edgeX : edgeX - 12, top, 12, base - top);
}

/** 双扇门。open 0~1：两扇门往里转，露出院里暖黄的光和影壁 */
function drawDoubleDoor(
  ctx: CanvasRenderingContext2D,
  d: { x: number; y: number; w: number; h: number },
  open: number,
  lacquer: 'red' | 'black',
): void {
  ctx.fillStyle = '#4e2416'; // 门框
  ctx.fillRect(d.x - 2.5, d.y - 2.5, d.w + 5, d.h + 2.5);
  // 院里：暖光 + 一面灰影壁，上面一个福
  const glow = ctx.createLinearGradient(0, d.y, 0, d.y + d.h);
  glow.addColorStop(0, '#ffd98a');
  glow.addColorStop(1, '#e79a3c');
  ctx.fillStyle = glow;
  ctx.fillRect(d.x, d.y, d.w, d.h);
  ctx.fillStyle = '#b9b2a6';
  ctx.fillRect(d.x + d.w * 0.18, d.y + d.h * 0.28, d.w * 0.64, d.h * 0.72);
  ctx.fillStyle = '#d0302a';
  ctx.fillRect(d.x + d.w / 2 - 3, d.y + d.h * 0.45, 6, 6);

  const leafColor = lacquer === 'red' ? '#a8271f' : '#2a2422';
  const leaf = (d.w / 2) * (1 - 0.82 * open);
  for (const side of [0, 1]) {
    const lx = side === 0 ? d.x : d.x + d.w - leaf;
    const g = ctx.createLinearGradient(lx, 0, lx + leaf, 0);
    g.addColorStop(0, leafColor);
    g.addColorStop(1, lacquer === 'red' ? '#8e1f19' : '#1c1816');
    ctx.fillStyle = g;
    ctx.fillRect(lx, d.y, leaf, d.h);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(side === 0 ? lx + leaf - 0.8 : lx, d.y, 0.8, d.h);
    if (leaf > 7) {
      if (lacquer === 'red' && d.w > 30) {
        // 门钉：三排三列金钉
        ctx.fillStyle = GOLD;
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            ctx.beginPath();
            ctx.arc(lx + (leaf * (c + 1)) / 4, d.y + 6 + r * 5, 0.95, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        // 小门：一块倒贴的小福方
        ctx.save();
        ctx.translate(lx + leaf / 2, d.y + d.h * 0.32);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#d0302a';
        ctx.fillRect(-2.6, -2.6, 5.2, 5.2);
        ctx.restore();
      }
      // 门环
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(side === 0 ? lx + leaf - 3.5 : lx + 3.5, d.y + d.h * 0.55, 1.8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

export function drawGate(ctx: CanvasRenderingContext2D, m: GateModule, groundY: number, open: number, seed: number): void {
  const base = moduleBase(m, groundY);
  const top = base - m.h;
  drawWall(ctx, m.x, top, m.w, base, 0);
  const door = gateDoorRect(m, groundY);
  // 门楼比两侧墙高出一截，屋顶也更大
  drawRoof(ctx, m.x + 4, m.w - 8, top + 2, 14, 7, true, 0, seed);
  // 墀头立在门洞两侧
  drawPier(ctx, door.x - 30, top + 6, base, 6, seed + 11);
  drawPier(ctx, door.x + door.w + 24, top + 6, base, 6, seed + 12);
  // 门楣：两头各一颗门簪，横批贴在正中
  ctx.fillStyle = '#7a2a1a';
  ctx.fillRect(door.x - 5, door.y - 10, door.w + 10, 8);
  ctx.fillStyle = GOLD;
  for (const cx of [door.x - 1, door.x + door.w + 1]) {
    ctx.beginPath();
    ctx.arc(cx, door.y - 6, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  // 台阶（扫过的，台阶上没雪）
  ctx.fillStyle = '#b5b0a6';
  ctx.fillRect(door.x - 7, base - 3, door.w + 14, 3);
  ctx.fillStyle = '#a39d92';
  ctx.fillRect(door.x - 4, base - 5, door.w + 8, 2);
  drawDoubleDoor(ctx, door, open, 'red');
  const [upper, lower, banner] = COUPLETS[m.couplet];
  drawVerticalStrip(ctx, upper, door.x - 10, door.y + 2, 6, door.h - 7);
  drawVerticalStrip(ctx, lower, door.x + door.w + 4, door.y + 2, 6, door.h - 7);
  drawHorizontalStrip(ctx, banner, door.x + door.w / 2, door.y - 9.5, Math.min(30, door.w - 6), 7);
}

export function drawSmallDoor(ctx: CanvasRenderingContext2D, m: SmallDoorModule, groundY: number, open: number, seed: number): void {
  const base = moduleBase(m, groundY);
  const top = base - m.h;
  drawWall(ctx, m.x, top, m.w, base, m.setback);
  drawRoof(ctx, m.x + 2, m.w - 4, top + 1, 8, 4, false, m.setback, seed);
  const door = smallDoorRect(m, groundY);
  drawDoubleDoor(ctx, door, open, m.lacquer);
  const [upper, lower, banner] = COUPLETS[m.couplet];
  drawVerticalStrip(ctx, upper, door.x - 8, door.y + 2, 5, door.h - 5);
  drawVerticalStrip(ctx, lower, door.x + door.w + 3, door.y + 2, 5, door.h - 5);
  drawHorizontalStrip(ctx, banner, door.x + door.w / 2, door.y - 8, door.w + 4, 6);
}

export function isDoorModule(m: HutongModule): m is GateModule | SmallDoorModule {
  return m.kind === 'gate' || m.kind === 'smallDoor';
}
