import { CAT_MAX_HEIGHT, CAT_POSES, type CatPose, drawCat } from './cat';

/**
 * 春节主题的弹窗装饰画法：照故宫宫墙的样子，弹窗上沿立一截赭红宫墙，墙顶是积雪的
 * 旧金色琉璃瓦檐；两头是起翘的翼角，戗脊上蹲着
 * 走兽，角梁头套着套兽、下面各挂一盏红灯笼；墙头上待着一只橘猫。纯绘制，不碰 DOM。
 *
 * 画布比弹窗大一圈：往上探 RISE、左右各探 BLEED、往下探 HANG，弹窗左上角在画布的 (BLEED, RISE)。
 * 宫墙往弹窗里压 WALL_DIP 像素，盖住弹窗上沿的圆角：墙下沿是直的而弹窗是圆角的话，
 * 两个角上会各漏出一小块背景，墙看着像浮在弹窗上。除此之外伸进弹窗高度范围的只有
 * 挂在左右边外的灯笼，碰不到标题和关闭按钮，所以不需要量标题位置来避让。
 */

/** 宫墙在弹窗上沿以上露出的高度 */
const WALL_HEIGHT = 14;
/** 宫墙往弹窗里压多深：盖住弹窗上沿的圆角，墙和弹窗才连成一体 */
export const WALL_DIP = 8;
/** 檐口（瓦当中心）比墙顶高多少：瓦当和滴水正好压在墙顶上，檐下投一道影子 */
const EAVE_OVER_WALL = 4;
/** 瓦面高度（正脊下沿到檐口） */
const FACE_HEIGHT = 19;
/** 正脊高度 */
const RIDGE_HEIGHT = 8;
/** 脊上积雪 + 两头正吻翘起的高度，取大的那个 */
const RIDGE_TOP = 8;
/** 猫的缩放 */
const CAT_SCALE = 1;

export const RISE = WALL_HEIGHT + EAVE_OVER_WALL + FACE_HEIGHT + RIDGE_HEIGHT + RIDGE_TOP + Math.ceil(CAT_MAX_HEIGHT * CAT_SCALE);
export const BLEED = 44;
/** 画布在弹窗上沿以下还要多高（灯笼垂下来的最低点） */
export const HANG = 40;

/** 墙帽超出宫墙左右的长度（翘角的尖在这里） */
const OVERHANG = 30;
/** 瓦垄间距 */
const TILE_STEP = 28;
/** 筒瓦宽度 */
const TUBE_W = 14;
/** 檐口两端起翘的长度和高度 */
const LIFT_LEN = 44;
const LIFT_HEIGHT = 13;

/**
 * 配色：和屏幕底部胡同场景用同一种画法 —— 平涂、干净、同色系的深一档代替描边。
 * 早先压暗成旧金色、加深褐描边和雨渍，单看有年头，但和底下平涂的胡同摆在一起像两套画风，
 * 而且整体发褐，看着是古铜色。琉璃瓦取场景里那个金（GOLD #e9b949）的同一色相，
 * 红墙取场景大门的红（#d0302a）往下压一点。
 */
const C = {
  outline: '#b8862f',
  tileHi: '#f8dc8c',
  tileMid: '#eec05a',
  tileLo: '#d29d3e',
  tileGroove: '#dba849',
  grooveLow: '#c8913a',
  drip: '#d9a443',
  tileFaceHi: '#f6d27a',
  tileFaceLo: '#d6a145',
  tileLine: 'rgba(160, 108, 30, 0.45)',
  wallTop: '#a8352c',
  wallMid: '#c4443a',
  wallLow: '#bd4036',
  wood: '#7a3a24',
};

export interface EaveGeometry {
  /** 宫墙上沿 */
  wall: number;
  /** 檐口（瓦当中心）所在的 y */
  base: number;
  /** 屋面上沿（正脊下沿） */
  face: number;
  /** 正脊上沿 */
  ridge: number;
  left: number;
  right: number;
}

export function eaveGeometry(width: number): EaveGeometry {
  const wall = RISE - WALL_HEIGHT;
  const base = wall - EAVE_OVER_WALL;
  const face = base - FACE_HEIGHT;
  return { wall, base, face, ridge: face - RIDGE_HEIGHT, left: BLEED - OVERHANG, right: BLEED + width + OVERHANG };
}

/** 每次打开弹窗随机的那部分：猫的姿态、在脊上的位置、朝向，以及积雪的起伏 */
export interface EaveVariant {
  pose: CatPose;
  /** 猫在弹窗宽度上的相对位置 */
  at: number;
  flip: boolean;
  /** 积雪下沿起伏的相位 */
  snowPhase: number;
}

export function pickVariant(rng: () => number = Math.random): EaveVariant {
  const v: EaveVariant = {
    pose: CAT_POSES[Math.floor(rng() * CAT_POSES.length) % CAT_POSES.length],
    at: 0.2 + rng() * 0.6,
    flip: rng() < 0.5,
    snowPhase: rng() * 100,
  };
  return v;
}

/**
 * 红灯笼：挂钩在 (x, y)。扁圆灯身 + 上下金顶、竹骨、一层暖光，下面金珠 + 红穗子。
 * 穗子比灯身晚半拍摆动。
 */
function drawLantern(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, phase: number): void {
  const swing = Math.sin(time * 1.25 + phase) * 0.05;
  const rx = 12;
  const ry = 10;
  const rope = 6;
  const capH = 3.2;
  const cy = rope + capH + ry - 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(swing);
  ctx.strokeStyle = '#7a4a1c';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, rope);
  ctx.stroke();
  // 暖光
  const glow = ctx.createRadialGradient(0, cy, rx * 0.6, 0, cy, rx + 3);
  glow.addColorStop(0, 'rgba(255, 120, 70, 0.28)');
  glow.addColorStop(1, 'rgba(255, 120, 70, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, cy, rx + 3, 0, Math.PI * 2);
  ctx.fill();
  // 灯身
  const body = ctx.createRadialGradient(-rx * 0.35, cy - ry * 0.35, 1, 0, cy, rx * 1.1);
  body.addColorStop(0, '#ff8a5c');
  body.addColorStop(0.5, '#e43d2c');
  body.addColorStop(1, '#a8211a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // 竹骨
  ctx.strokeStyle = 'rgba(120, 18, 12, 0.4)';
  ctx.lineWidth = 0.7;
  for (const k of [0.3, 0.62, 0.9]) {
    ctx.beginPath();
    ctx.ellipse(0, cy, rx * k, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, cy - ry);
  ctx.lineTo(0, cy + ry);
  ctx.stroke();
  // 高光
  ctx.fillStyle = 'rgba(255, 225, 200, 0.28)';
  ctx.beginPath();
  ctx.ellipse(-rx * 0.42, cy - ry * 0.25, rx * 0.18, ry * 0.45, 0.25, 0, Math.PI * 2);
  ctx.fill();
  // 上下金顶
  const gold = ctx.createLinearGradient(-6, 0, 6, 0);
  gold.addColorStop(0, '#b98328');
  gold.addColorStop(0.4, '#f2c75c');
  gold.addColorStop(1, '#a8731f');
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.moveTo(-6, rope + capH);
  ctx.lineTo(-4.5, rope);
  ctx.lineTo(4.5, rope);
  ctx.lineTo(6, rope + capH);
  ctx.closePath();
  ctx.fill();
  const bottom = cy + ry - 1;
  ctx.beginPath();
  ctx.moveTo(-6, bottom);
  ctx.lineTo(6, bottom);
  ctx.lineTo(4.5, bottom + capH);
  ctx.lineTo(-4.5, bottom + capH);
  ctx.closePath();
  ctx.fill();
  // 金珠 + 穗子
  const knot = bottom + capH + 2;
  ctx.fillStyle = '#e9b84e';
  ctx.beginPath();
  ctx.arc(0, knot, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, knot + 1.5);
  ctx.rotate(Math.sin(time * 1.25 + phase - 0.8) * 0.07);
  ctx.fillStyle = '#d9a640';
  ctx.fillRect(-2, 0, 4, 2.4);
  ctx.strokeStyle = '#cf2a26';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let k = -4; k <= 4; k++) {
    ctx.moveTo(k * 0.45, 2.4);
    ctx.lineTo(k * 0.8, 15);
  }
  ctx.stroke();
  ctx.restore();
}
/** 檐口在 x 处的高度：中段平直，离两端 LIFT_LEN 内逐渐起翘（翼角） */
function eaveY(g: EaveGeometry, x: number): number {
  const d = Math.min(x - g.left, g.right - x);
  const k = Math.max(0, 1 - d / LIFT_LEN);
  return g.base - LIFT_HEIGHT * k * k;
}

/** 确定性的「随机」：同一个 x 每帧取到同一个值，釉色斑驳不会闪 */
function noise(x: number, phase = 0): number {
  const v = Math.sin(x * 12.9898 + phase * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * 一截赭红宫墙：上接屋檐，下压进弹窗 WALL_DIP 像素盖住圆角。墙脚堆一道雪，
 * 雪的白和弹窗的白连成一片，墙和弹窗之间没有一条红白硬边。
 */
function drawWall(ctx: CanvasRenderingContext2D, g: EaveGeometry, width: number, phase: number): void {
  const bottom = RISE + WALL_DIP;
  const grad = ctx.createLinearGradient(0, g.wall, 0, bottom);
  grad.addColorStop(0, C.wallTop);
  grad.addColorStop(0.35, C.wallMid);
  grad.addColorStop(1, C.wallLow);
  ctx.fillStyle = grad;
  ctx.fillRect(BLEED, g.wall, width, bottom - g.wall);
  // 斑驳的老墙皮：深浅不一的竖块。只用比墙色略深/略浅的红，不能掺灰白：
  // 墙只露十来像素高，一块浅色竖块看着就是一道白条
  for (let x = BLEED + 8, i = 0; x < BLEED + width - 14; i++) {
    const w = 12 + noise(i, phase) * 34;
    ctx.fillStyle = noise(i + 0.5, phase) > 0.5 ? 'rgba(220, 100, 84, 0.14)' : 'rgba(120, 30, 22, 0.1)';
    ctx.fillRect(x, g.wall + 2, Math.min(w, BLEED + width - 14 - x), bottom - g.wall - 2);
    x += w + 10 + noise(i + 0.25, phase) * 40;
  }
  // 屋檐投在墙上的影子
  const shadow = ctx.createLinearGradient(0, g.wall, 0, g.wall + 8);
  shadow.addColorStop(0, 'rgba(90, 20, 12, 0.35)');
  shadow.addColorStop(1, 'rgba(90, 20, 12, 0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(BLEED, g.wall, width, 8);
  // 墙脚一道积雪：上沿起伏、下沿直接融进弹窗的白底
  const drift = bottom - 6;
  ctx.beginPath();
  ctx.moveTo(BLEED, bottom + 1);
  ctx.lineTo(BLEED, drift + 2);
  const step = 22;
  for (let x = BLEED, i = 0; x < BLEED + width; i++) {
    const nx = Math.min(BLEED + width, x + step);
    const h = 1.5 + ((Math.sin(i * 1.9 + phase) + Math.sin(i * 0.7 + phase * 0.6)) / 2 + 1) * 1.6;
    ctx.bezierCurveTo(x + step * 0.25, drift - h, nx - step * 0.25, drift - h, nx, drift + 1);
    x = nx;
  }
  ctx.lineTo(BLEED + width, bottom + 1);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // 只描上沿：雪堆投在墙上的一线淡影，下沿不描，跟弹窗连成一片
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(120, 50, 40, 0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(BLEED, bottom - 1, width, 2);
}

/** 瓦面的外形：上沿平，下沿两头翘起成尖 */
function faceOutline(ctx: CanvasRenderingContext2D, g: EaveGeometry): void {
  const { left, right, face } = g;
  const faceL = left + 20;
  const faceR = right - 20;
  ctx.beginPath();
  ctx.moveTo(faceL, face);
  ctx.lineTo(faceR, face);
  ctx.quadraticCurveTo(right - 8, face + 3, right + 2, eaveY(g, right) - 3);
  for (let x = right; x >= left; x -= 2) ctx.lineTo(x, eaveY(g, x));
  ctx.lineTo(left - 2, eaveY(g, left) - 3);
  ctx.quadraticCurveTo(left + 8, face + 3, faceL, face);
  ctx.closePath();
}

/** 筒瓦的横坐标：从中间往两边对称排开 */
function tileColumns(g: EaveGeometry): number[] {
  const mid = (g.left + g.right) / 2;
  const cols: number[] = [];
  for (let x = mid - Math.floor((mid - g.left - 14) / TILE_STEP) * TILE_STEP; x <= g.right - 14; x += TILE_STEP) cols.push(x);
  return cols;
}

/** 琉璃瓦面：板瓦沟 + 筒瓦（釉色逐垄有深浅）+ 檐口雨渍 + 瓦当滴水 */
function drawTiles(ctx: CanvasRenderingContext2D, g: EaveGeometry, phase: number): void {
  const { right, face, base } = g;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  faceOutline(ctx, g);
  const grad = ctx.createLinearGradient(0, face, 0, base);
  grad.addColorStop(0, C.tileGroove);
  grad.addColorStop(1, C.grooveLow);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = C.outline;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const cols = tileColumns(g);

  ctx.save();
  faceOutline(ctx, g);
  ctx.clip();
  // 板瓦沟里一层层叠压的弧线
  ctx.strokeStyle = C.tileLine;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (const x of cols) {
    const cx = x + TILE_STEP / 2;
    for (let y = face + 6; y < eaveY(g, cx) - 3; y += 6) {
      ctx.moveTo(cx - 5, y);
      ctx.quadraticCurveTo(cx, y + 2, cx + 5, y);
    }
  }
  ctx.stroke();
  // 筒瓦：每垄釉色略有深浅，下半截压一层雨渍
  for (const x of cols) {
    const bottom = eaveY(g, x);
    const n = noise(x, phase);
    const tube = ctx.createLinearGradient(x - TUBE_W / 2, 0, x + TUBE_W / 2, 0);
    tube.addColorStop(0, C.tileHi);
    tube.addColorStop(0.35, C.tileMid);
    tube.addColorStop(1, C.tileLo);
    ctx.fillStyle = tube;
    ctx.beginPath();
    ctx.rect(x - TUBE_W / 2, face - 2, TUBE_W, bottom - face + 2);
    ctx.fill();
    // 逐垄一点点深浅，平涂里留一丝手绘感；不加雨渍，那会让整片发褐
    if (n > 0.6) {
      ctx.fillStyle = `rgba(190, 130, 40, ${(n - 0.6) * 0.35})`;
      ctx.fill();
    }
    ctx.strokeStyle = C.outline;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    // 一节一节的接缝
    ctx.strokeStyle = C.tileLine;
    ctx.beginPath();
    for (let y = face + 8; y < bottom - 4; y += 8) {
      ctx.moveTo(x - TUBE_W / 2, y);
      ctx.quadraticCurveTo(x, y + 2.2, x + TUBE_W / 2, y);
    }
    ctx.stroke();
    // 釉面上一道柔和的反光
    ctx.strokeStyle = 'rgba(255, 246, 210, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - TUBE_W / 2 + 3, face + 3);
    ctx.lineTo(x - TUBE_W / 2 + 3, bottom - 6);
    ctx.stroke();
  }
  ctx.restore();

  // 檐口：板瓦头是下垂的如意形滴水，筒瓦头是圆瓦当（当心一个凸起的寿纹圆）
  for (const x of cols) {
    const cx = x + TILE_STEP / 2;
    if (cx > right - 22) continue;
    const y = eaveY(g, cx);
    ctx.beginPath();
    ctx.moveTo(cx - 7, y - 1);
    ctx.quadraticCurveTo(cx - 5, y + 3, cx - 2, y + 3.4);
    ctx.lineTo(cx, y + 7);
    ctx.lineTo(cx + 2, y + 3.4);
    ctx.quadraticCurveTo(cx + 5, y + 3, cx + 7, y - 1);
    ctx.closePath();
    ctx.fillStyle = C.drip;
    ctx.fill();
    ctx.strokeStyle = C.outline;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  for (const x of cols) {
    const y = eaveY(g, x);
    const r = 6.8;
    const face = ctx.createRadialGradient(x - 2, y - 2, 0.5, x, y, r);
    face.addColorStop(0, C.tileFaceHi);
    face.addColorStop(1, C.tileFaceLo);
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = C.outline;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 240, 190, 0.9)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(x, y, r - 2, 0, Math.PI * 2);
    ctx.stroke();
    // 寿纹：一个圆里交错的两笔
    ctx.beginPath();
    ctx.moveTo(x - 2, y - 1.2);
    ctx.lineTo(x + 2, y - 1.2);
    ctx.moveTo(x - 2, y + 1.2);
    ctx.lineTo(x + 2, y + 1.2);
    ctx.moveTo(x, y - 2.6);
    ctx.lineTo(x, y + 2.6);
    ctx.stroke();
  }
}

/** 正吻：脊两头往里卷的鸱吻，背上插一柄剑把。s=-1 左端、1 右端 */
function drawFinial(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * 1.2, 1.2);
  // 剑把
  ctx.fillStyle = C.tileLo;
  ctx.fillRect(-1.2, -17, 2.4, 6);
  ctx.strokeStyle = C.outline;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(-1.2, -17, 2.4, 6);
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(4, 0);
  ctx.quadraticCurveTo(7, -4, 5, -10);
  ctx.quadraticCurveTo(3.5, -14.5, -1, -14);
  ctx.quadraticCurveTo(-5, -13.5, -4.5, -10);
  ctx.quadraticCurveTo(-1, -11.5, 0.5, -9);
  ctx.quadraticCurveTo(1.5, -5, -6, -4);
  ctx.closePath();
  const grad = ctx.createLinearGradient(-6, -14, 6, 0);
  grad.addColorStop(0, C.tileHi);
  grad.addColorStop(1, C.tileLo);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = C.outline;
  ctx.lineWidth = 1;
  ctx.stroke();
  // 吻上的鳞纹和眼
  ctx.strokeStyle = C.tileLine;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(1.5, -5, 1.6, Math.PI, Math.PI * 2);
  ctx.arc(-1.8, -3, 1.6, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = C.outline;
  ctx.beginPath();
  ctx.arc(2.6, -10.5, 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 正脊：两层线脚的长条 + 两头正吻 */
function drawRidge(ctx: CanvasRenderingContext2D, g: EaveGeometry): void {
  const rl = g.left + 24;
  const rr = g.right - 24;
  const { ridge, face } = g;
  const grad = ctx.createLinearGradient(0, ridge, 0, face);
  grad.addColorStop(0, C.tileHi);
  grad.addColorStop(0.5, C.tileMid);
  grad.addColorStop(1, C.tileLo);
  ctx.fillStyle = grad;
  ctx.strokeStyle = C.outline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(rl, ridge, rr - rl, face - ridge);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = C.tileLine;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(rl, ridge + 3.4);
  ctx.lineTo(rr, ridge + 3.4);
  ctx.moveTo(rl, face - 2.4);
  ctx.lineTo(rr, face - 2.4);
  ctx.stroke();
  drawFinial(ctx, rl + 2, ridge + 1, -1);
  drawFinial(ctx, rr - 2, ridge + 1, 1);
}

/** 屋脊上蹲着的一只小走兽：圆身子、昂着头、一撮尾巴，侧影朝外 */
function drawBeast(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, s: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * size, size);
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.quadraticCurveTo(-1.1, -0.9, -0.4, -1.1);
  ctx.quadraticCurveTo(-0.5, -1.9, 0.1, -2);
  ctx.quadraticCurveTo(0.8, -2, 0.85, -1.4);
  ctx.lineTo(1.1, -1.25);
  ctx.lineTo(0.8, -0.95);
  ctx.quadraticCurveTo(0.9, -0.4, 0.8, 0);
  ctx.closePath();
  ctx.fillStyle = C.tileMid;
  ctx.fill();
  ctx.strokeStyle = C.outline;
  ctx.lineWidth = 0.9 / size;
  ctx.stroke();
  ctx.restore();
}

/**
 * 翼角：屋檐两头起翘的角。从墙顶两头伸出一根角梁，梁头套着琉璃套兽，下面挂灯笼；
 * 瓦面翘起的那条边是戗脊，脊上蹲两只走兽（地方小，蹲多了挤成一团看不出是兽）。
 * s=-1 左端、1 右端。返回灯笼挂点
 */
function drawCorner(ctx: CanvasRenderingContext2D, g: EaveGeometry, width: number, s: number): { x: number; y: number } {
  const wallEdge = s < 0 ? BLEED : BLEED + width;
  const tipX = s < 0 ? g.left + 6 : g.right - 6;
  const tipY = eaveY(g, tipX) + 5;
  const rootX = wallEdge + s * 2;
  const rootY = g.wall + 3;
  // 角梁：根部粗、梁头细，赭木色，上沿一道金线
  const ang = Math.atan2(tipY - rootY, tipX - rootX);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const w0 = 2.8;
  const w1 = 2.2;
  ctx.beginPath();
  ctx.moveTo(rootX + nx * w0, rootY + ny * w0);
  ctx.lineTo(tipX + nx * w1, tipY + ny * w1);
  ctx.lineTo(tipX - nx * w1, tipY - ny * w1);
  ctx.lineTo(rootX - nx * w0, rootY - ny * w0);
  ctx.closePath();
  ctx.fillStyle = C.wood;
  ctx.fill();
  ctx.strokeStyle = 'rgba(201, 164, 86, 0.7)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  // 套兽：套在角梁头上的琉璃兽头，张着嘴朝外
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.scale(s, 1);
  ctx.beginPath();
  ctx.moveTo(-3, -3.5);
  ctx.quadraticCurveTo(1, -5.5, 4.5, -3);
  ctx.quadraticCurveTo(6.5, -1.5, 5.5, 0);
  ctx.lineTo(3.2, -0.2);
  ctx.lineTo(5, 1.6);
  ctx.quadraticCurveTo(2, 4.5, -3, 3.5);
  ctx.closePath();
  const beast = ctx.createLinearGradient(0, -5, 0, 4);
  beast.addColorStop(0, C.tileHi);
  beast.addColorStop(1, C.tileLo);
  ctx.fillStyle = beast;
  ctx.fill();
  ctx.strokeStyle = C.outline;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.fillStyle = C.outline;
  ctx.beginPath();
  ctx.arc(2.2, -2.4, 0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 戗脊：沿瓦面翘起的那条边，从屋面上沿一直到翼角尖
  const topX = s < 0 ? g.left + 20 : g.right - 20;
  const endX = s < 0 ? g.left - 2 : g.right + 2;
  const endY = eaveY(g, s < 0 ? g.left : g.right) - 3;
  const ctrlX = s < 0 ? g.left + 8 : g.right - 8;
  const ctrlY = g.face + 3;
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.outline;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(topX, g.face - 1);
  ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
  ctx.stroke();
  ctx.strokeStyle = C.tileMid;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 236, 180, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 走兽，越往外越小
  const at = (t: number) => {
    const u = 1 - t;
    return {
      x: u * u * topX + 2 * u * t * ctrlX + t * t * endX,
      y: u * u * (g.face - 1) + 2 * u * t * ctrlY + t * t * endY,
    };
  };
  [0.34, 0.68].forEach((t, i) => {
    const p = at(t);
    drawBeast(ctx, p.x, p.y - 1.2, 3.1 - i * 0.4, s);
  });
  return { x: tipX, y: tipY + 3 };
}

/** 雪：正脊上一条、瓦面上半截一层（下沿在瓦垄间垂成一个个圆弧） */
function drawSnow(ctx: CanvasRenderingContext2D, g: EaveGeometry, phase: number): void {
  const { left, right, face, ridge } = g;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(150, 160, 178, 0.7)';
  ctx.lineWidth = 1;
  const rl = left + 26;
  const rr = right - 26;
  ctx.beginPath();
  ctx.moveTo(rl, ridge + 1.5);
  ctx.bezierCurveTo(rl + 6, ridge - 5.5, rr - 6, ridge - 5.5, rr, ridge + 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const faceL = left + 22;
  const faceR = right - 22;
  ctx.beginPath();
  ctx.moveTo(faceL, face - 0.5);
  ctx.lineTo(faceR, face - 0.5);
  const step = TILE_STEP / 2;
  let x = faceR;
  let i = 0;
  while (x > faceL) {
    const nx = Math.max(faceL, x - step);
    const dip = 2.5 + ((Math.sin(i * 1.7 + phase) + Math.sin(i * 0.63 + phase * 1.3)) / 2 + 1) * 2.4;
    ctx.bezierCurveTo(x, face + dip + 3, nx, face + dip + 3, nx, face + 1.5);
    x = nx;
    i++;
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
/** 整个装饰：宫墙、琉璃瓦、正脊、两头翼角、雪、猫、灯笼 */
export function drawEave(ctx: CanvasRenderingContext2D, width: number, time: number, variant: EaveVariant): void {
  const g = eaveGeometry(width);
  drawWall(ctx, g, width, variant.snowPhase);
  drawTiles(ctx, g, variant.snowPhase);
  drawRidge(ctx, g);
  drawSnow(ctx, g, variant.snowPhase);
  const hookL = drawCorner(ctx, g, width, -1);
  const hookR = drawCorner(ctx, g, width, 1);
  drawCat(ctx, variant.pose, BLEED + width * variant.at, g.ridge - 2, time, variant.flip, CAT_SCALE);
  // 灯笼挂在两头角梁的套兽下
  drawLantern(ctx, hookL.x, hookL.y, time, 0);
  drawLantern(ctx, hookR.x, hookR.y, time, 1.7);
}
