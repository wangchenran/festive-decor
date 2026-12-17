/**
 * 远景：前排院墙后面隔很远才立一座古建筑（故宫角楼、大殿，塔、鼓楼、城门楼、牌楼），
 * 中间大段留白。连成一排的房子缩小后又密又齐，和前排的门抢眼；
 * 稀疏的剪影 + 往上渐隐，天际线才能化进页面的白底里。
 *
 * 画法上只用一套淡灰蓝的颜色，细节靠深浅两档区分；渐隐由场景在离屏画布上做。
 * 例外是故宫的两座：屋顶用褪了色的琉璃黄、宫墙用褪了色的红，一眼认得出是紫禁城，
 * 也和弹窗上那道宫墙屋檐呼应。颜色压得很淡，远看仍是同一层雾里的剪影。
 */
import type { Rng } from './hutong';

export type LandmarkKind = 'cornerTower' | 'palaceHall' | 'pagoda' | 'tower' | 'gateTower' | 'pailou';

export interface Landmark {
  kind: LandmarkKind;
  /** 中轴线 */
  x: number;
  seed: number;
}

/**
 * 远景整体放大的倍数：下面各函数按 1:1 写，画的时候统一乘它。
 * 远景画在龙后面（龙从远处的塔前游过），所以它高出前排屋顶不碍事
 */
export const SKYLINE_SCALE = 1.6;

/** 各类的总高（顶点到路面，已乘 SKYLINE_SCALE） */
export const LANDMARK_HEIGHT: Record<LandmarkKind, number> = {
  cornerTower: 72 * SKYLINE_SCALE,
  palaceHall: 56 * SKYLINE_SCALE,
  pagoda: 75 * SKYLINE_SCALE,
  tower: 70 * SKYLINE_SCALE,
  gateTower: 62 * SKYLINE_SCALE,
  pailou: 58 * SKYLINE_SCALE,
};

/** 最高那座的高度 */
export const SKYLINE_MAX_HEIGHT = Math.max(...Object.values(LANDMARK_HEIGHT));

/** 各类的半宽（已乘 SKYLINE_SCALE），用于排布时不重叠 */
const HALF_WIDTH: Record<LandmarkKind, number> = {
  cornerTower: 32 * SKYLINE_SCALE,
  palaceHall: 42 * SKYLINE_SCALE,
  pagoda: 13 * SKYLINE_SCALE,
  tower: 30 * SKYLINE_SCALE,
  gateTower: 42 * SKYLINE_SCALE,
  pailou: 58 * SKYLINE_SCALE,
};

/** 高的放在画面最边上压住一角，中间只放矮的：高的立在正中、两头平平的，构图是散的 */
export const TALL: LandmarkKind[] = ['cornerTower', 'pagoda', 'tower'];
const LOW: LandmarkKind[] = ['palaceHall', 'gateTower', 'pailou'];

/** 横向的一段 [左, 右] */
export type Span = [number, number];

/** 远景古建筑各自占的横向范围，外扩 margin：中景、老树都要让开它们，叠在一起就乱 */
export function landmarkSpans(skyline: Landmark[], margin: number): Span[] {
  return skyline.map((l) => [l.x - HALF_WIDTH[l.kind] - margin, l.x + HALF_WIDTH[l.kind] + margin]);
}

/** [a, b] 与哪一段重叠；不重叠返回 null */
export function firstOverlap(spans: Span[], a: number, b: number): Span | null {
  return spans.find(([l, r]) => a < r && b > l) ?? null;
}

/** 相邻两座之间的最小留白（本地坐标） */
export const LANDMARK_MIN_GAP = 240;

/**
 * @param visibleLeft 侧边栏右沿（本地坐标）：高建筑放左边时要让开它，不然被挡住
 */
export function buildSkyline(rng: Rng, width: number, visibleLeft = 0): Landmark[] {
  const out: Landmark[] = [];
  // 一半的机会是故宫角楼：它是这套远景里最能点题的一座
  const tall = rng() < 0.5 ? 'cornerTower' : TALL[1 + Math.floor(rng() * (TALL.length - 1))];
  const onRight = rng() < 0.5;
  const edgeX = onRight
    ? width - HALF_WIDTH[tall] - 24 - rng() * 40
    : visibleLeft + HALF_WIDTH[tall] + 24 + rng() * 40;
  out.push({ kind: tall, x: edgeX, seed: Math.floor(rng() * 100000) });

  // 矮的洗一遍轮着用：纯随机常常连着两座一样的
  const order = LOW.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // 中间那段：从左往右摆，碰到高建筑那一侧就停
  const left = onRight ? 0 : edgeX + HALF_WIDTH[tall] + LANDMARK_MIN_GAP;
  const right = onRight ? edgeX - HALF_WIDTH[tall] - LANDMARK_MIN_GAP : width + 40;
  let k = 0;
  let x = left + (onRight ? 80 + rng() * 220 : rng() * 160);
  while (true) {
    const kind = order[k % order.length];
    x += HALF_WIDTH[kind];
    if (x + HALF_WIDTH[kind] > right) break;
    out.push({ kind, x, seed: Math.floor(rng() * 100000) });
    x += HALF_WIDTH[kind] + LANDMARK_MIN_GAP + rng() * 260;
    k++;
  }
  return out.sort((a, b) => a.x - b.x);
}

const BODY = '#c6cdd6';
const DARK = '#a7b1be';
const ROOF = '#8e99a8';
const SNOW = '#f7f9fb';
/** 柱子、门洞带一点褪了色的红，远景也有年味 */
const RED = '#cf9a90';
/** 故宫的琉璃黄、宫墙红，都褪到和远景同一层雾里 */
const PALACE_ROOF = '#d7c08a';
const PALACE_WALL = '#d6a69c';

/**
 * 歇山 / 庑殿式的一层屋顶：檐口两角上翘，顶上压一道雪
 */
function roof(ctx: CanvasRenderingContext2D, cx: number, eaveY: number, hw: number, h: number, color = ROOF): void {
  const curl = Math.min(3, hw * 0.12);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - hw - curl, eaveY - curl);
  ctx.quadraticCurveTo(cx - hw + curl, eaveY + 0.6, cx - hw * 0.55, eaveY);
  ctx.lineTo(cx + hw * 0.55, eaveY);
  ctx.quadraticCurveTo(cx + hw - curl, eaveY + 0.6, cx + hw + curl, eaveY - curl);
  ctx.quadraticCurveTo(cx + hw * 0.55, eaveY - h * 0.4, cx + hw * 0.32, eaveY - h);
  ctx.lineTo(cx - hw * 0.32, eaveY - h);
  ctx.quadraticCurveTo(cx - hw * 0.55, eaveY - h * 0.4, cx - hw - curl, eaveY - curl);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = SNOW;
  ctx.lineWidth = Math.max(0.8, h * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.62, eaveY - h * 0.55);
  ctx.quadraticCurveTo(cx - hw * 0.4, eaveY - h * 0.85, cx - hw * 0.3, eaveY - h + 0.4);
  ctx.lineTo(cx + hw * 0.3, eaveY - h + 0.4);
  ctx.quadraticCurveTo(cx + hw * 0.4, eaveY - h * 0.85, cx + hw * 0.62, eaveY - h * 0.55);
  ctx.stroke();
}

/** 一排柱子 + 柱间格扇 */
function hall(ctx: CanvasRenderingContext2D, cx: number, top: number, bottom: number, hw: number, bays: number): void {
  ctx.fillStyle = BODY;
  ctx.fillRect(cx - hw, top, hw * 2, bottom - top);
  ctx.fillStyle = RED;
  for (let i = 0; i <= bays; i++) ctx.fillRect(cx - hw + (i * hw * 2) / bays - 0.7, top, 1.4, bottom - top);
  ctx.fillStyle = DARK;
  ctx.fillRect(cx - hw, top, hw * 2, 1.2);
}

/** 台基 / 城台，正中一个拱门 */
function platform(ctx: CanvasRenderingContext2D, cx: number, top: number, base: number, hw: number, arch: number): void {
  ctx.fillStyle = DARK;
  ctx.beginPath();
  ctx.moveTo(cx - hw - 2, base);
  ctx.lineTo(cx - hw, top);
  ctx.lineTo(cx + hw, top);
  ctx.lineTo(cx + hw + 2, base);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = SNOW;
  ctx.fillRect(cx - hw - 0.5, top - 1, hw * 2 + 1, 1.4);
  if (arch > 0) {
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.moveTo(cx - arch, base);
    ctx.lineTo(cx - arch, base - arch * 1.4);
    ctx.arc(cx, base - arch * 1.4, arch, Math.PI, 0);
    ctx.lineTo(cx + arch, base);
    ctx.closePath();
    ctx.fill();
  }
}

/** 密檐塔：须弥座 + 塔身 + 十一层逐层收分的密檐 + 塔刹 */
function drawPagoda(ctx: CanvasRenderingContext2D, cx: number, g: number): void {
  platform(ctx, cx, g - 12, g, 11, 0);
  ctx.fillStyle = BODY;
  ctx.fillRect(cx - 6.5, g - 30, 13, 18);
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.arc(cx, g - 21, 2.4, Math.PI, 0);
  ctx.lineTo(cx + 2.4, g - 16);
  ctx.lineTo(cx - 2.4, g - 16);
  ctx.closePath();
  ctx.fill();
  const tiers = 10;
  let y = g - 30;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    // 收分：中下段几乎不收，越往上收得越快，塔身才有那道柔和的弧线
    const hw = 12.5 - 6 * t * t - 1.5 * t;
    ctx.fillStyle = ROOF;
    ctx.beginPath();
    ctx.moveTo(cx - hw - 1.2, y - 1.2);
    ctx.quadraticCurveTo(cx - hw, y + 0.3, cx - hw * 0.7, y);
    ctx.lineTo(cx + hw * 0.7, y);
    ctx.quadraticCurveTo(cx + hw, y + 0.3, cx + hw + 1.2, y - 1.2);
    ctx.lineTo(cx + hw * 0.62, y - 2.2);
    ctx.lineTo(cx - hw * 0.62, y - 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = SNOW;
    ctx.fillRect(cx - hw * 0.6, y - 2.6, hw * 1.2, 0.9);
    ctx.fillStyle = BODY;
    ctx.fillRect(cx - hw * 0.5, y - 3.6, hw, 1.4);
    y -= 3.6;
  }
  // 塔刹：宝珠 + 两重相轮
  ctx.fillStyle = ROOF;
  ctx.fillRect(cx - 0.6, y - 7, 1.2, 7);
  ctx.fillRect(cx - 2.4, y - 3, 4.8, 1);
  ctx.fillRect(cx - 1.8, y - 5, 3.6, 0.9);
  ctx.beginPath();
  ctx.arc(cx, y - 7.4, 1.3, 0, Math.PI * 2);
  ctx.fill();
}

/** 鼓楼：高城台 + 重檐 */
function drawTower(ctx: CanvasRenderingContext2D, cx: number, g: number): void {
  platform(ctx, cx, g - 32, g, 26, 5);
  hall(ctx, cx, g - 44, g - 32, 19, 5);
  roof(ctx, cx, g - 43, 25, 6);
  hall(ctx, cx, g - 55, g - 48, 13, 3);
  roof(ctx, cx, g - 54, 20, 15);
}

/** 城门楼：宽城台，上面一座面阔五间的门楼，城台上沿一排垛口 */
function drawGateTower(ctx: CanvasRenderingContext2D, cx: number, g: number): void {
  platform(ctx, cx, g - 30, g, 38, 6);
  ctx.fillStyle = DARK;
  for (let x = cx - 38; x < cx + 36; x += 5) ctx.fillRect(x, g - 32.5, 3, 2.5);
  hall(ctx, cx, g - 43, g - 31, 24, 5);
  roof(ctx, cx, g - 42, 31, 19);
}

/**
 * 牌楼：三间四柱，中间那间的楼顶最高，下面一块匾；立在街口，两侧各挨一座矮房子。
 * 单独一座的话，被前排院墙挡住下半截后只剩一截楼顶浮在墙头上，两边一空就显得突兀。
 * 柱间有大小两道额枋夹花板、雀替、柱脚夹杆石；正中不挂灯笼：灯笼的高度正好
 * 落在前排墙头上，被切掉半个更扎眼
 */
function drawPailou(ctx: CanvasRenderingContext2D, cx: number, g: number): void {
  // 街口两侧的房子：先画，压在牌楼后面
  for (const s of [-1, 1]) {
    const hx = cx + s * 40;
    hall(ctx, hx, g - 30, g, 15, 3);
    roof(ctx, hx, g - 30, 18, 8);
  }
  const posts = [-24, -9, 9, 24];
  ctx.fillStyle = RED;
  for (const px of posts) ctx.fillRect(cx + px - 1.4, g - 38, 2.8, 38);
  // 夹杆石：柱脚两侧一对石块，顶上压雪
  for (const px of posts) {
    ctx.fillStyle = DARK;
    ctx.fillRect(cx + px - 3.2, g - 13, 6.4, 13);
    ctx.fillStyle = SNOW;
    ctx.fillRect(cx + px - 3.4, g - 14, 6.8, 1.4);
  }
  // 大额枋 + 小额枋，中间嵌花板
  ctx.fillStyle = DARK;
  ctx.fillRect(cx - 25, g - 38, 50, 2.4);
  ctx.fillRect(cx - 25, g - 31.5, 50, 1.6);
  ctx.fillStyle = BODY;
  ctx.fillRect(cx - 25, g - 35.6, 50, 4.1);
  // 花板上每间一块淡红的心子，比一排红竖条安静
  ctx.fillStyle = RED;
  for (const [l, r] of [
    [-24, -9],
    [-9, 9],
    [9, 24],
  ]) {
    ctx.fillRect(cx + l + 3, g - 34.6, r - l - 6, 2);
  }
  // 雀替：小额枋下、柱子两侧往里收的三角托
  ctx.fillStyle = DARK;
  for (const px of posts) {
    for (const s of [-1, 1]) {
      if ((px === -24 && s === -1) || (px === 24 && s === 1)) continue;
      ctx.beginPath();
      ctx.moveTo(cx + px + s * 1.4, g - 29.9);
      ctx.lineTo(cx + px + s * 5.5, g - 29.9);
      ctx.quadraticCurveTo(cx + px + s * 2.6, g - 28.6, cx + px + s * 1.4, g - 26);
      ctx.closePath();
      ctx.fill();
    }
  }
  // 匾 + 三座楼顶
  ctx.fillStyle = DARK;
  ctx.fillRect(cx - 9, g - 44, 18, 6);
  ctx.fillStyle = BODY;
  ctx.fillRect(cx - 6, g - 43, 12, 4);
  roof(ctx, cx - 16.5, g - 38, 9.5, 7);
  roof(ctx, cx + 16.5, g - 38, 9.5, 7);
  roof(ctx, cx, g - 44, 12.5, 11);
}

/** 歇山顶正面的山花：屋顶上一个带雪边的小三角，角楼层层叠叠的样子全靠它 */
function gable(ctx: CanvasRenderingContext2D, cx: number, baseY: number, hw: number, h: number): void {
  ctx.fillStyle = PALACE_ROOF;
  ctx.beginPath();
  ctx.moveTo(cx - hw, baseY);
  ctx.lineTo(cx, baseY - h);
  ctx.lineTo(cx + hw, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALACE_WALL;
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.55, baseY - 0.4);
  ctx.lineTo(cx, baseY - h * 0.6);
  ctx.lineTo(cx + hw * 0.55, baseY - 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = SNOW;
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.85, baseY - h * 0.15);
  ctx.lineTo(cx, baseY - h);
  ctx.lineTo(cx + hw * 0.85, baseY - h * 0.15);
  ctx.stroke();
}

/**
 * 故宫角楼：立在紫禁城城墙转角上，九梁十八柱、三重檐，每一层都从四面伸出歇山山花，
 * 顶上十字脊托一颗鎏金宝顶。远看就是一层层往上收、四面都是小三角的那个轮廓。
 */
function drawCornerTower(ctx: CanvasRenderingContext2D, cx: number, g: number): void {
  // 城墙：褪色的宫墙红，墙顶一道琉璃瓦帽 + 雪
  ctx.fillStyle = PALACE_WALL;
  ctx.beginPath();
  ctx.moveTo(cx - 32, g);
  ctx.lineTo(cx - 30, g - 22);
  ctx.lineTo(cx + 30, g - 22);
  ctx.lineTo(cx + 32, g);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALACE_ROOF;
  ctx.fillRect(cx - 31.5, g - 24.5, 63, 2.6);
  ctx.fillStyle = SNOW;
  ctx.fillRect(cx - 31.5, g - 25.4, 63, 1.1);
  // 白石台基
  ctx.fillStyle = BODY;
  ctx.fillRect(cx - 22, g - 27.5, 44, 3);
  // 一层：墙身 + 宽檐 + 三面山花
  hall(ctx, cx, g - 35, g - 27.5, 18, 5);
  roof(ctx, cx, g - 34, 26, 6, PALACE_ROOF);
  gable(ctx, cx - 13, g - 36.5, 5, 5);
  gable(ctx, cx + 13, g - 36.5, 5, 5);
  // 二层
  hall(ctx, cx, g - 44, g - 38, 12, 3);
  roof(ctx, cx, g - 43, 19, 6, PALACE_ROOF);
  gable(ctx, cx - 8, g - 45.5, 4.4, 4.6);
  gable(ctx, cx + 8, g - 45.5, 4.4, 4.6);
  // 三层：十字脊，正面一个大山花
  hall(ctx, cx, g - 52, g - 47, 7, 2);
  roof(ctx, cx, g - 51, 13, 7, PALACE_ROOF);
  gable(ctx, cx, g - 54, 6.5, 8);
  // 鎏金宝顶
  ctx.fillStyle = PALACE_ROOF;
  ctx.fillRect(cx - 0.6, g - 66, 1.2, 4);
  ctx.beginPath();
  ctx.arc(cx, g - 66.6, 1.7, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 故宫大殿（太和殿那样）：三层白石须弥座，面阔九间，重檐庑殿顶 —— 正脊长而平，
 * 两头一对鸱吻。比城门楼更宽更稳，屋顶是琉璃黄而不是灰瓦。
 */
function drawPalaceHall(ctx: CanvasRenderingContext2D, cx: number, g: number): void {
  // 三层台基，层层收进，每层上沿一道雪
  const tiers: Array<[number, number]> = [
    [40, 4.2],
    [36, 4],
    [32, 3.8],
  ];
  let y = g;
  for (const [hw, h] of tiers) {
    ctx.fillStyle = BODY;
    ctx.fillRect(cx - hw, y - h, hw * 2, h);
    ctx.fillStyle = DARK;
    ctx.fillRect(cx - hw, y - 0.9, hw * 2, 0.9);
    ctx.fillStyle = SNOW;
    ctx.fillRect(cx - hw - 0.3, y - h - 0.7, hw * 2 + 0.6, 1);
    y -= h;
  }
  // 正中一道御路台阶
  ctx.fillStyle = DARK;
  ctx.fillRect(cx - 4, g - 12, 8, 12);
  ctx.fillStyle = BODY;
  for (let k = 1; k < 6; k++) ctx.fillRect(cx - 4, g - k * 2, 8, 0.6);
  // 殿身：九间，柱子是褪色的红
  hall(ctx, cx, g - 28, y, 27, 9);
  // 下檐
  roof(ctx, cx, g - 27, 35, 5, PALACE_ROOF);
  hall(ctx, cx, g - 35, g - 31.5, 23, 7);
  // 上檐庑殿顶：正脊长而平
  ctx.fillStyle = PALACE_ROOF;
  ctx.beginPath();
  ctx.moveTo(cx - 33, g - 36.5);
  ctx.quadraticCurveTo(cx - 27, g - 34.4, cx - 20, g - 34.6);
  ctx.lineTo(cx + 20, g - 34.6);
  ctx.quadraticCurveTo(cx + 27, g - 34.4, cx + 33, g - 36.5);
  ctx.quadraticCurveTo(cx + 22, g - 40, cx + 16, g - 47);
  ctx.lineTo(cx - 16, g - 47);
  ctx.quadraticCurveTo(cx - 22, g - 40, cx - 33, g - 36.5);
  ctx.closePath();
  ctx.fill();
  // 正脊 + 两头鸱吻
  ctx.fillRect(cx - 17, g - 48.6, 34, 1.8);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * 15.5, g - 48.6);
    ctx.quadraticCurveTo(cx + s * 18.5, g - 50, cx + s * 17, g - 53);
    ctx.quadraticCurveTo(cx + s * 15.5, g - 51.5, cx + s * 14.6, g - 48.6);
    ctx.closePath();
    ctx.fill();
  }
  // 雪：脊上一线，屋面上半截一层
  ctx.strokeStyle = SNOW;
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cx - 16.5, g - 48.8);
  ctx.lineTo(cx + 16.5, g - 48.8);
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - 21, g - 42.5);
  ctx.quadraticCurveTo(cx - 18, g - 45.5, cx - 15.5, g - 46.6);
  ctx.lineTo(cx + 15.5, g - 46.6);
  ctx.quadraticCurveTo(cx + 18, g - 45.5, cx + 21, g - 42.5);
  ctx.stroke();
}

export function drawSkyline(ctx: CanvasRenderingContext2D, skyline: Landmark[], groundY: number): void {
  for (const l of skyline) {
    ctx.save();
    ctx.translate(l.x, groundY);
    ctx.scale(SKYLINE_SCALE, SKYLINE_SCALE);
    switch (l.kind) {
      case 'cornerTower':
        drawCornerTower(ctx, 0, 0);
        break;
      case 'palaceHall':
        drawPalaceHall(ctx, 0, 0);
        break;
      case 'pagoda':
        drawPagoda(ctx, 0, 0);
        break;
      case 'tower':
        drawTower(ctx, 0, 0);
        break;
      case 'gateTower':
        drawGateTower(ctx, 0, 0);
        break;
      default:
        drawPailou(ctx, 0, 0);
        break;
    }
    ctx.restore();
  }
}

/** 院子里的老树：光秃秃的枝丫剪影，从院墙后面探出来 */
export interface YardTree {
  x: number;
  h: number;
  seed: number;
}

/** 老树树冠的半宽，用于避让 */
export const YARD_TREE_HALF = 34;

/** blocked：要让开的范围（远景古建筑、中景房屋），撞上了就挪到它右边 */
export function buildYardTrees(rng: Rng, width: number, blocked: Span[] = []): YardTree[] {
  const out: YardTree[] = [];
  let x = 60 + rng() * 200;
  while (x < width + 40) {
    const hit = firstOverlap(blocked, x - YARD_TREE_HALF, x + YARD_TREE_HALF);
    if (hit) {
      x = hit[1] + YARD_TREE_HALF + 1;
      continue;
    }
    out.push({ x, h: Math.round(56 + rng() * 14), seed: Math.floor(rng() * 100000) });
    x += 300 + rng() * 260;
  }
  return out;
}

const TREE = '#949eab';

/** 枝丫往上分叉、越分越细，梢头略往外撇；一律用直线段，远看就是一团疏枝 */
export function drawYardTrees(ctx: CanvasRenderingContext2D, trees: YardTree[], groundY: number): void {
  ctx.strokeStyle = TREE;
  ctx.lineCap = 'round';
  for (const t of trees) {
    let s = t.seed;
    const rng = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
      const x1 = x + Math.cos(a) * len;
      const y1 = y + Math.sin(a) * len;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      if (depth === 0) return;
      const forks = depth > 2 ? 2 : 2 + (rng() < 0.4 ? 1 : 0);
      for (let k = 0; k < forks; k++) {
        const spread = (k - (forks - 1) / 2) * (0.5 + rng() * 0.3);
        branch(x1, y1, a + spread + (rng() - 0.5) * 0.3, len * (0.68 + rng() * 0.12), w * 0.66, depth - 1);
      }
    };
    // 树干的下段藏在前排院墙后面，从墙头附近起画就够
    branch(t.x, groundY - 30, -Math.PI / 2 + (rng() - 0.5) * 0.2, t.h * 0.3, 3, 4);
  }
}
