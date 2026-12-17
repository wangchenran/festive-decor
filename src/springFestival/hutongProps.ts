/**
 * 胡同里的小物件：石狮、门墩、院墙装饰、小铺，以及墙根下的杂物
 * （蜂窝煤垛、二八自行车、冬储大白菜、水缸、扫帚、扫起来的雪堆）。
 */
import { moduleBase, shopFront, type ShopModule, type StreetProp, type WallModule } from './hutong';
import { drawRoof, drawSnowCap, drawWall } from './hutongPaint';
import { CJK_FONT, CJK_SERIF, drawFu } from './paint';

const STONE = '#b8b3aa';
const STONE_DARK = '#8f8a82';
const SNOW = '#ffffff';

/** 石狮：蹲坐的正面像，大脑袋配一圈卷毛，头顶落一层雪。左边那只脚踩绣球 */
export function drawLion(
  ctx: CanvasRenderingContext2D,
  r: { x: number; y: number; w: number; h: number },
  withBall: boolean,
  bounce: number,
): void {
  const cx = r.x + r.w / 2;
  const base = r.y + r.h;
  const lift = Math.sin(bounce * Math.PI) * 5;
  ctx.fillStyle = STONE_DARK;
  ctx.fillRect(r.x, base - 4, r.w, 4); // 须弥座
  ctx.fillStyle = SNOW;
  ctx.fillRect(r.x, base - 4.5, r.w, 1.2);
  ctx.save();
  ctx.translate(0, -lift);
  ctx.fillStyle = STONE;
  ctx.beginPath(); // 身子
  ctx.moveTo(cx - 6, base - 4);
  ctx.quadraticCurveTo(cx - 7, base - 12, cx - 3.5, base - 13);
  ctx.lineTo(cx + 3.5, base - 13);
  ctx.quadraticCurveTo(cx + 7, base - 12, cx + 6, base - 4);
  ctx.closePath();
  ctx.fill();
  // 鬃毛卷：一圈小圆
  ctx.fillStyle = STONE_DARK;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 5.2, base - 15 + Math.sin(a) * 4.8, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = STONE;
  ctx.beginPath();
  ctx.arc(cx, base - 15, 4.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a4640'; // 眼、嘴
  ctx.fillRect(cx - 2.3, base - 16.6, 1.4, 1.4);
  ctx.fillRect(cx + 0.9, base - 16.6, 1.4, 1.4);
  ctx.fillRect(cx - 1.3, base - 13.6, 2.6, 0.9);
  if (withBall) {
    ctx.fillStyle = STONE_DARK;
    ctx.beginPath();
    ctx.arc(cx - 5, base - 6, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // 头顶的雪
  ctx.fillStyle = SNOW;
  ctx.beginPath();
  ctx.ellipse(cx, base - 20, 5.5, 2, 0, Math.PI, 0);
  ctx.fill();
  ctx.restore();
  // 过年给石狮系的红绸
  ctx.fillStyle = '#d0302a';
  ctx.fillRect(cx - 4.5, base - 12.5 - lift, 9, 1.8);
}

/** 门墩：抱鼓石，方座上立一面鼓，鼓顶一撮雪 */
export function drawDrumStone(ctx: CanvasRenderingContext2D, x: number, base: number): void {
  ctx.fillStyle = STONE_DARK;
  ctx.fillRect(x, base - 6, 14, 6);
  ctx.fillStyle = STONE;
  ctx.beginPath();
  ctx.arc(x + 7, base - 12, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = STONE_DARK;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(x + 7, base - 12, 3.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = SNOW;
  ctx.beginPath();
  ctx.ellipse(x + 7, base - 17.5, 4, 1.6, 0, Math.PI, 0);
  ctx.fill();
}

/** 院墙：墙帽 + 墙面上的花窗 / 福字 / 门牌 */
export function drawWallModule(ctx: CanvasRenderingContext2D, m: WallModule, groundY: number, seed: number): void {
  const base = moduleBase(m, groundY);
  const top = base - m.h;
  drawWall(ctx, m.x, top, m.w, base, m.setback);
  drawRoof(ctx, m.x, m.w, top + 1, 5, 2, false, m.setback, seed);
  const cy = top + m.h * 0.45;
  if (m.feature === 'window') {
    const r = Math.min(9, m.h * 0.2);
    const cx = m.x + m.w / 2;
    ctx.fillStyle = '#5e6268';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = '#c9ccd0';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let d = -r + 2.5; d < r; d += 3.5) {
      ctx.moveTo(cx + d, cy - r);
      ctx.lineTo(cx + d, cy + r);
      ctx.moveTo(cx - r, cy + d);
      ctx.lineTo(cx + r, cy + d);
    }
    ctx.stroke();
    ctx.restore();
    // 窗台上的一溜雪
    ctx.fillStyle = SNOW;
    ctx.beginPath();
    ctx.ellipse(cx, cy + r - 0.5, r * 0.75, 1.4, 0, Math.PI, 0);
    ctx.fill();
  } else if (m.feature === 'fu') {
    drawFu(ctx, m.x + m.w / 2, cy, 11);
  } else if (m.feature === 'plate') {
    // 蓝底白字门牌，钉在墙角偏上的位置
    const pw = 34;
    const px = m.x + m.w - pw - 8;
    const py = top + 8;
    ctx.fillStyle = '#1f4f9a';
    ctx.fillRect(px, py, pw, 9);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.6;
    ctx.strokeRect(px + 1, py + 1, pw - 2, 7);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 5px ${CJK_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.plate, px + pw / 2, py + 4.8);
  }
}

const SHOP_PLAQUE: Record<string, string> = { 茶: '茶馆', 酒: '酒铺', 面: '面馆', 糖: '糖铺', 饺: '饺子', 杂: '杂货' };

/** 小铺：木格子门脸、黑底金字匾、挑出去的幌子（swing 是被点后的摆动余量） */
export function drawShop(ctx: CanvasRenderingContext2D, m: ShopModule, groundY: number, time: number, swing: number, seed: number): void {
  const base = moduleBase(m, groundY);
  const top = base - m.h;
  drawWall(ctx, m.x, top, m.w, base, 0);
  drawRoof(ctx, m.x, m.w, top + 2, 11, 5, false, 0, seed);
  const f = shopFront(m, groundY);
  ctx.fillStyle = '#8a3b22'; // 红柱木门脸
  ctx.fillRect(f.x, f.y, f.w, f.h);
  // 门脸里透出暖光
  const panels = 4;
  const pw = (f.w - 8) / panels;
  for (let i = 0; i < panels; i++) {
    const px = f.x + 4 + i * pw;
    const g = ctx.createLinearGradient(0, f.y + 5, 0, base - 10);
    g.addColorStop(0, '#f6e3b0');
    g.addColorStop(1, '#efc77a');
    ctx.fillStyle = g;
    ctx.fillRect(px + 1, f.y + 5, pw - 2, f.h - 16);
    ctx.strokeStyle = '#8a3b22';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); // 步步锦窗格
    ctx.moveTo(px + pw / 2, f.y + 5);
    ctx.lineTo(px + pw / 2, f.y + f.h - 11);
    ctx.moveTo(px + 1, f.y + 5 + (f.h - 16) / 2);
    ctx.lineTo(px + pw - 1, f.y + 5 + (f.h - 16) / 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#6e3a1f'; // 柜台
  ctx.fillRect(f.x + 2, base - 10, f.w - 4, 10);
  ctx.fillStyle = '#1f1a17'; // 匾
  ctx.fillRect(m.x + m.w / 2 - 15, top + 3, 30, 10);
  ctx.strokeStyle = '#e9b949';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(m.x + m.w / 2 - 15 + 0.5, top + 3.5, 29, 9);
  ctx.fillStyle = '#f2c14e';
  ctx.font = `bold 7px ${CJK_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(SHOP_PLAQUE[m.sign] ?? m.sign, m.x + m.w / 2, top + 8.5);
  drawSnowCap(ctx, m.x + m.w / 2 - 15, m.x + m.w / 2 + 15, top + 3, 1.6, seed + 5);
  // 幌子：挑杆 + 一面布幌，风吹着轻摆
  const px = m.x + 7;
  const py = top + 14;
  ctx.strokeStyle = '#5b3f2c';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px - 9, py - 2);
  ctx.stroke();
  ctx.save();
  ctx.translate(px - 9, py - 2);
  ctx.rotate(Math.sin(time * 1.6) * 0.06 + Math.sin(swing * 14) * swing * 0.5);
  ctx.fillStyle = '#2f5aa8';
  ctx.fillRect(-4.5, 0, 9, 18);
  ctx.fillStyle = '#d0302a';
  ctx.fillRect(-4.5, 18, 9, 2.5);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 7px ${CJK_SERIF}`;
  ctx.fillText(m.sign, 0, 9);
  ctx.restore();
}

/** 墙根下的杂物。bump 是被点后的小抖动 */
export function drawStreetProp(ctx: CanvasRenderingContext2D, p: StreetProp, bump: number, time: number): void {
  const b = p.baseY;
  const jiggle = Math.sin(bump * 20) * bump * 1.5;
  ctx.save();
  ctx.translate(jiggle, 0);
  switch (p.kind) {
    case 'coal': {
      // 蜂窝煤垛：三层黑色圆饼，侧面一排小孔
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3 - (row === 2 ? 1 : 0); col++) {
          const x = p.x + col * 5.3 + (row === 2 ? 2.6 : 0);
          const y = b - 5 - row * 5;
          ctx.fillStyle = '#2b2b2d';
          ctx.fillRect(x, y, 5, 5);
          ctx.fillStyle = '#4a4a4e';
          ctx.fillRect(x + 1.2, y + 1.6, 0.9, 0.9);
          ctx.fillRect(x + 2.9, y + 1.6, 0.9, 0.9);
          ctx.fillRect(x + 2, y + 3, 0.9, 0.9);
        }
      }
      drawSnowCap(ctx, p.x + 2.6, p.x + 13, b - 15, 1.5, Math.round(p.x));
      break;
    }
    case 'bike': {
      // 二八自行车，靠墙停着：两个大轮、黑色三角车架、后座上搁一捆东西
      const r = 6.5;
      const w1 = { x: p.x + r, y: b - r };
      const w2 = { x: p.x + p.w - r, y: b - r };
      ctx.strokeStyle = '#2a2a2a';
      ctx.lineWidth = 1;
      for (const w of [w1, w2]) {
        ctx.beginPath();
        ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 0.4;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI;
          ctx.moveTo(w.x + Math.cos(a) * r, w.y + Math.sin(a) * r);
          ctx.lineTo(w.x - Math.cos(a) * r, w.y - Math.sin(a) * r);
        }
        ctx.stroke();
        ctx.lineWidth = 1;
      }
      const crank = { x: (w1.x + w2.x) / 2, y: b - r + 1 };
      const seat = { x: crank.x - 3, y: b - 17 };
      const head = { x: w2.x - 2, y: b - 17 };
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(w1.x, w1.y);
      ctx.lineTo(crank.x, crank.y);
      ctx.lineTo(seat.x, seat.y);
      ctx.lineTo(w1.x, w1.y);
      ctx.moveTo(seat.x, seat.y + 1);
      ctx.lineTo(head.x, head.y + 1);
      ctx.lineTo(crank.x, crank.y);
      ctx.moveTo(head.x, head.y);
      ctx.lineTo(w2.x, w2.y);
      ctx.moveTo(head.x, head.y);
      ctx.lineTo(head.x + 3, head.y - 2);
      ctx.stroke();
      ctx.fillStyle = '#5a3a24';
      ctx.fillRect(seat.x - 2.5, seat.y - 1.5, 5, 1.8);
      ctx.fillStyle = '#a8271f'; // 后座捆着的年货
      ctx.fillRect(w1.x - 3, b - 15, 7, 3);
      // 车铃，被点时闪一下
      ctx.fillStyle = bump > 0.3 ? '#ffe08a' : '#c0c4c8';
      ctx.beginPath();
      ctx.arc(head.x + 1.5, head.y - 2.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cabbage': {
      // 冬储大白菜：码成一垛，帮子白、叶子绿，上面盖着草帘子
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 4 - row; col++) {
          const x = p.x + 2.5 + col * 5 + row * 2.5;
          const y = b - 3 - row * 4.5;
          ctx.fillStyle = '#eef2d8';
          ctx.beginPath();
          ctx.ellipse(x, y, 3.2, 2.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#7fae4e';
          ctx.beginPath();
          ctx.ellipse(x + 1.6, y, 1.9, 2.3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = '#c9a66b'; // 草帘子
      ctx.fillRect(p.x + 3, b - 12, 14, 2);
      drawSnowCap(ctx, p.x + 3, p.x + 17, b - 12, 1.3, Math.round(p.x) + 1);
      break;
    }
    case 'jar': {
      // 水缸：口大底小，缸口结了一层冰
      ctx.fillStyle = '#6b4a34';
      ctx.beginPath();
      ctx.moveTo(p.x, b - 13);
      ctx.lineTo(p.x + p.w, b - 13);
      ctx.quadraticCurveTo(p.x + p.w + 1, b - 5, p.x + p.w - 3, b);
      ctx.lineTo(p.x + 3, b);
      ctx.quadraticCurveTo(p.x - 1, b - 5, p.x, b - 13);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(p.x + 3, b - 11, 1.5, 8);
      ctx.fillStyle = '#d8ecf8';
      ctx.beginPath();
      ctx.ellipse(p.x + p.w / 2, b - 13, p.w / 2, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'broom': {
      // 竹扫帚斜靠在墙上
      ctx.strokeStyle = '#a07a3c';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x + 6, b - 22);
      ctx.lineTo(p.x + 3, b - 7);
      ctx.stroke();
      ctx.fillStyle = '#c8a25a';
      ctx.beginPath();
      ctx.moveTo(p.x + 3.5, b - 9);
      ctx.lineTo(p.x - 1, b);
      ctx.lineTo(p.x + 8, b);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#a07a3c';
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        ctx.moveTo(p.x + 3.5, b - 8);
        ctx.lineTo(p.x + 0.5 + k * 2.2, b);
      }
      ctx.stroke();
      break;
    }
    case 'flowerBed': {
      // 砖砌花坛：一圈青砖沿，里面一排修剪齐整的冬青，上面压着雪
      const h = 7;
      ctx.fillStyle = '#8c8f94';
      ctx.fillRect(p.x, b - h, p.w, h);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(p.x, b - h / 2);
      ctx.lineTo(p.x + p.w, b - h / 2);
      for (let x = p.x + 5; x < p.x + p.w; x += 7) {
        ctx.moveTo(x, b - h);
        ctx.lineTo(x, b - h / 2);
        if (x + 3.5 >= p.x + p.w) continue; // 下一排错开半块，最后一道会落到花坛外面
        ctx.moveTo(x + 3.5, b - h / 2);
        ctx.lineTo(x + 3.5, b);
      }
      ctx.stroke();
      ctx.fillStyle = '#6f7378';
      ctx.fillRect(p.x - 1, b - h - 1.5, p.w + 2, 1.8);
      // 冬青：一溜圆鼓鼓的灌木
      const bumps = Math.max(2, Math.round(p.w / 9));
      for (let k = 0; k < bumps; k++) {
        const cx = p.x + 3 + ((p.w - 6) * (k + 0.5)) / bumps;
        ctx.fillStyle = k % 2 ? '#2f5e3a' : '#36693f';
        ctx.beginPath();
        ctx.arc(cx, b - h - 3.5, (p.w - 6) / bumps / 1.6 + 1.5, Math.PI, 0);
        ctx.fill();
      }
      drawSnowCap(ctx, p.x + 2, p.x + p.w - 2, b - h - 6.5, 1.6, Math.round(p.x) + 3);
      break;
    }
    case 'bonsai': {
      // 罗汉松盆景：青花方盆搁在石墩上，树干扭着往上，枝头一团团云片状的松针
      ctx.fillStyle = '#9a958c'; // 石墩
      ctx.fillRect(p.x + 3, b - 5, p.w - 6, 5);
      ctx.fillStyle = '#e8eef5'; // 青花盆
      ctx.beginPath();
      ctx.moveTo(p.x, b - 11);
      ctx.lineTo(p.x + p.w, b - 11);
      ctx.lineTo(p.x + p.w - 2, b - 5);
      ctx.lineTo(p.x + 2, b - 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#2f5aa8';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(p.x + 3, b - 10, p.w - 6, 3.5);
      ctx.beginPath();
      ctx.moveTo(p.x + 6, b - 8.2);
      ctx.quadraticCurveTo(p.x + p.w / 2, b - 10, p.x + p.w - 6, b - 8.2);
      ctx.stroke();
      // 树干：S 形扭一下
      ctx.strokeStyle = '#5b3f2c';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      const cx = p.x + p.w / 2;
      ctx.beginPath();
      ctx.moveTo(cx, b - 11);
      ctx.bezierCurveTo(cx - 5, b - 15, cx + 5, b - 18, cx - 1, b - 22);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + 1, b - 16.5);
      ctx.quadraticCurveTo(cx + 5, b - 17, cx + 7, b - 15);
      ctx.moveTo(cx - 2, b - 19);
      ctx.quadraticCurveTo(cx - 6, b - 20, cx - 8, b - 18);
      ctx.stroke();
      // 云片：三团扁圆的松针，上面一层薄雪
      for (const [dx, dy, rw] of [
        [7, -15.5, 4.5],
        [-8, -18.5, 4.5],
        [-1, -23.5, 5.5],
      ] as const) {
        ctx.fillStyle = '#2d5a36';
        ctx.beginPath();
        ctx.ellipse(cx + dx, b + dy, rw, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3e7347';
        ctx.beginPath();
        ctx.ellipse(cx + dx - 0.8, b + dy - 0.6, rw * 0.7, 1.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(cx + dx, b + dy - 1.6, rw * 0.75, 0.9, 0, Math.PI, 0);
        ctx.fill();
      }
      break;
    }
    case 'kumquat': {
      // 金桔盆栽：红陶盆、一团圆圆的绿树冠缀满金桔，系一条红绸（大吉大利）
      const cx = p.x + p.w / 2;
      ctx.fillStyle = '#a4472c';
      ctx.beginPath();
      ctx.moveTo(cx - 5.5, b - 7);
      ctx.lineTo(cx + 5.5, b - 7);
      ctx.lineTo(cx + 4, b);
      ctx.lineTo(cx - 4, b);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c25a3a';
      ctx.fillRect(cx - 6, b - 8, 12, 1.6);
      ctx.strokeStyle = '#5b3f2c';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, b - 8);
      ctx.lineTo(cx, b - 12);
      ctx.stroke();
      ctx.fillStyle = '#2f6a3a';
      ctx.beginPath();
      ctx.arc(cx, b - 15, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b7d45';
      ctx.beginPath();
      ctx.arc(cx - 1.5, b - 16.5, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5a623';
      for (const [dx, dy] of [
        [-3.5, -13],
        [3, -12.5],
        [0.5, -18],
        [4.2, -16.5],
        [-4, -17.5],
        [-0.5, -14.2],
      ]) {
        ctx.beginPath();
        ctx.arc(cx + dx, b + dy, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#d0302a'; // 红绸
      ctx.fillRect(cx - 1, b - 11.5, 2, 2);
      ctx.beginPath();
      ctx.moveTo(cx, b - 10.5);
      ctx.lineTo(cx + 3, b - 7.5 + Math.sin(time * 2 + p.x) * 0.6);
      ctx.lineTo(cx + 1.6, b - 7);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'narcissus': {
      // 水仙：一只浅口白瓷盆，几根细长的绿叶，顶上几朵白瓣黄心的花
      const cx = p.x + p.w / 2;
      ctx.fillStyle = '#f2f4f7';
      ctx.beginPath();
      ctx.ellipse(cx, b - 2.2, 6.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9aa4b0';
      ctx.lineWidth = 0.5;
      ctx.stroke();
      ctx.strokeStyle = '#4f8a4a';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (const [dx, h, lean] of [
        [-3, 8, -1.5],
        [-1, 10, -0.5],
        [1, 9.5, 0.8],
        [3, 7.5, 1.8],
      ]) {
        ctx.moveTo(cx + dx, b - 3.5);
        ctx.quadraticCurveTo(cx + dx, b - 3.5 - h * 0.6, cx + dx + lean, b - 3.5 - h);
      }
      ctx.stroke();
      for (const [dx, dy] of [
        [-1, -12.5],
        [2, -11.5],
      ]) {
        ctx.fillStyle = '#ffffff';
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + dx + Math.cos(a) * 1.2, b + dy + Math.sin(a) * 1.2, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f2b533';
        ctx.beginPath();
        ctx.arc(cx + dx, b + dy, 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    default: {
      // 扫起来的雪堆：两三个圆包叠在一起，带点灰（扫过路面的雪不是纯白），插一把小铲
      const peaks = Math.max(2, Math.round(p.w / 12));
      ctx.fillStyle = '#f3f6f9';
      ctx.beginPath();
      ctx.moveTo(p.x, b);
      for (let k = 0; k < peaks; k++) {
        const x0 = p.x + (p.w * k) / peaks;
        const x1 = p.x + (p.w * (k + 1)) / peaks;
        const h = 6 + ((k * 37 + Math.round(p.x)) % 4);
        ctx.quadraticCurveTo((x0 + x1) / 2, b - h * 1.7, x1, b - (k === peaks - 1 ? 0 : 2));
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(150, 160, 175, 0.35)';
      ctx.fillRect(p.x + 1, b - 1.5, p.w - 2, 1.5);
      if (Math.round(p.x) % 2 === 0) {
        ctx.strokeStyle = '#7a5a3a';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(p.x + p.w * 0.7, b - 6);
        ctx.lineTo(p.x + p.w * 0.8, b - 16);
        ctx.stroke();
        ctx.fillStyle = '#5a6068';
        ctx.fillRect(p.x + p.w * 0.66, b - 7, 4, 3);
      }
      // 雪堆上的一点反光，随时间轻闪
      ctx.fillStyle = `rgba(255, 255, 255, ${0.5 + Math.sin(time * 2 + p.x) * 0.3})`;
      ctx.fillRect(p.x + p.w * 0.35, b - 7, 1.2, 1.2);
      break;
    }
  }
  ctx.restore();
}
