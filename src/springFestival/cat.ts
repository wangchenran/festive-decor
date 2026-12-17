/**
 * 屋脊上的橘猫（橘白相间，故宫猫那种圆滚滚的样子）。纯绘制。
 *
 * 每次打开弹窗随机一种姿态，坐标原点是猫在屋脊上的落脚点中心，y 向上为负。
 * 默认朝左（头在左），flip 时水平镜像。
 */

export type CatPose = 'loaf' | 'sit' | 'sleep' | 'lie';
export const CAT_POSES: readonly CatPose[] = ['loaf', 'sit', 'sleep', 'lie'];

/** 各姿态最高点离落脚点多高（含耳朵抖动），用来定画布往上要探多少 */
export const CAT_MAX_HEIGHT = 40;

const FUR = '#f1a04c';
const FUR_LIGHT = '#f8bc72';
const FUR_SHADE = '#d9802f';
const STRIPE = '#c4652a';
const WHITE = '#fff7ec';
const PINK = '#f0a69c';
const INK = '#3d2a1c';

type Ctx = CanvasRenderingContext2D;

/** 0→1→0 的平滑脉冲：每 period 秒里从 start 开始持续 len 秒 */
function pulse(time: number, period: number, start: number, len: number): number {
  const t = (((time - start) % period) + period) % period;
  if (t > len) return 0;
  return Math.sin((t / len) * Math.PI);
}

function furGradient(ctx: Ctx, top: number, bottom: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, FUR_LIGHT);
  g.addColorStop(0.55, FUR);
  g.addColorStop(1, FUR_SHADE);
  return g;
}

/** 一条带环纹的尾巴：沿给定的二次曲线描三遍，底色 + 环纹 + 亮边 */
function tail(ctx: Ctx, pts: number[], width: number): void {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 4) ctx.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]);
  ctx.strokeStyle = FUR;
  ctx.lineWidth = width;
  ctx.stroke();
  // 环纹用平头细条：圆头的虚线段会鼓成一节一节的圆疙瘩，整条尾巴看着像一串香肠
  ctx.lineCap = 'butt';
  ctx.setLineDash([1.1, 3.2]);
  ctx.strokeStyle = 'rgba(196, 101, 42, 0.55)';
  ctx.lineWidth = width * 0.86;
  ctx.stroke();
  ctx.setLineDash([]);
  // 背上一道亮边，让尾巴有圆柱的体积感
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(248, 188, 114, 0.7)';
  ctx.lineWidth = width * 0.3;
  ctx.stroke();
}

type Eyes = 'open' | 'sleepy' | 'closed';

/**
 * 猫头。r 是头的半径；turn 在 -1..1，脸往左/右偏（五官整体平移，耳朵跟着略移）。
 */
function head(ctx: Ctx, x: number, y: number, r: number, eyes: Eyes, turn: number, earTwitch: number): void {
  const t = turn * r * 0.22;
  // 耳朵
  for (const s of [-1, 1]) {
    const twitch = s === -1 ? earTwitch : 0;
    const bx = x + s * r * 0.62 + t * 0.4;
    ctx.fillStyle = FUR;
    ctx.beginPath();
    // 坐标都按 s 镜像：左耳是右耳的镜像，耳尖朝外
    ctx.moveTo(bx - s * r * 0.42, y - r * 0.55);
    ctx.quadraticCurveTo(bx + s * r * 0.05, y - r * 1.55 - twitch, bx + s * r * 0.28, y - r * 1.5 - twitch);
    ctx.quadraticCurveTo(bx + s * r * 0.45, y - r * 1.0, bx + s * r * 0.42, y - r * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PINK;
    ctx.beginPath();
    ctx.moveTo(bx - s * r * 0.22, y - r * 0.7);
    ctx.quadraticCurveTo(bx + s * r * 0.08, y - r * 1.3 - twitch, bx + s * r * 0.22, y - r * 1.28 - twitch);
    ctx.quadraticCurveTo(bx + s * r * 0.3, y - r * 0.95, bx + s * r * 0.22, y - r * 0.72);
    ctx.closePath();
    ctx.fill();
  }
  // 脸盘：上窄下宽，两腮鼓出来
  ctx.fillStyle = furGradient(ctx, y - r, y + r);
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.92);
  ctx.bezierCurveTo(x + r * 0.95, y - r * 0.92, x + r * 1.32, y + r * 0.1, x + r * 1.12, y + r * 0.5);
  ctx.bezierCurveTo(x + r * 0.9, y + r * 0.95, x - r * 0.9, y + r * 0.95, x - r * 1.12, y + r * 0.5);
  ctx.bezierCurveTo(x - r * 1.32, y + r * 0.1, x - r * 0.95, y - r * 0.92, x, y - r * 0.92);
  ctx.fill();
  // 白嘴套 + 鼻梁上一道白
  const cx = x + t;
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.moveTo(cx, y - r * 0.15);
  ctx.quadraticCurveTo(cx + r * 0.2, y + r * 0.15, cx + r * 0.55, y + r * 0.32);
  ctx.quadraticCurveTo(cx + r * 0.7, y + r * 0.82, cx, y + r * 0.82);
  ctx.quadraticCurveTo(cx - r * 0.7, y + r * 0.82, cx - r * 0.55, y + r * 0.32);
  ctx.quadraticCurveTo(cx - r * 0.2, y + r * 0.15, cx, y - r * 0.15);
  ctx.fill();
  // 额头的 M 纹、两腮各两道
  ctx.strokeStyle = STRIPE;
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.11;
  ctx.beginPath();
  for (const k of [-0.28, 0, 0.28]) {
    ctx.moveTo(cx + k * r, y - r * 0.85);
    ctx.lineTo(cx + k * r * 0.8, y - r * 0.5 + Math.abs(k) * r * 0.3);
  }
  for (const s of [-1, 1]) {
    for (const k of [0, 0.22]) {
      ctx.moveTo(x + s * r * 1.18, y + r * (0.05 + k));
      ctx.lineTo(x + s * r * 0.85, y + r * (0.1 + k));
    }
  }
  ctx.stroke();
  // 眼睛
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = r * 0.12;
  for (const s of [-1, 1]) {
    const ex = cx + s * r * 0.42;
    const ey = y - r * 0.08;
    ctx.beginPath();
    if (eyes === 'open') {
      ctx.ellipse(ex, ey, r * 0.15, r * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + r * 0.05, ey - r * 0.07, r * 0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
    } else if (eyes === 'sleepy') {
      // 眯成一条往下弯的缝：心满意足打盹的样子
      ctx.moveTo(ex - r * 0.2, ey - r * 0.02);
      ctx.quadraticCurveTo(ex, ey + r * 0.12, ex + r * 0.2, ey - r * 0.02);
      ctx.stroke();
    } else {
      ctx.moveTo(ex - r * 0.2, ey + r * 0.04);
      ctx.quadraticCurveTo(ex, ey - r * 0.08, ex + r * 0.2, ey + r * 0.04);
      ctx.stroke();
    }
  }
  // 鼻子、嘴
  ctx.fillStyle = PINK;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.12, y + r * 0.2);
  ctx.lineTo(cx + r * 0.12, y + r * 0.2);
  ctx.lineTo(cx, y + r * 0.33);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(110, 70, 50, 0.7)';
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.18, y + r * 0.42);
  ctx.quadraticCurveTo(cx - r * 0.08, y + r * 0.5, cx, y + r * 0.36);
  ctx.quadraticCurveTo(cx + r * 0.08, y + r * 0.5, cx + r * 0.18, y + r * 0.42);
  ctx.stroke();
  // 胡须
  ctx.strokeStyle = 'rgba(150, 120, 100, 0.55)';
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  for (const s of [-1, 1]) {
    const bx = cx + s * r * 0.45;
    ctx.moveTo(bx, y + r * 0.38);
    ctx.lineTo(bx + s * r * 0.95, y + r * 0.22);
    ctx.moveTo(bx, y + r * 0.48);
    ctx.lineTo(bx + s * r * 0.95, y + r * 0.52);
  }
  ctx.stroke();
}

/** 背上的几道虎斑：沿身子上沿往下的短弧 */
function backStripes(ctx: Ctx, xs: number[], top: (x: number) => number, len: number, width: number): void {
  ctx.strokeStyle = STRIPE;
  ctx.lineCap = 'round';
  ctx.lineWidth = width;
  ctx.beginPath();
  for (const x of xs) {
    const y = top(x);
    ctx.moveTo(x - 0.8, y + 0.6);
    ctx.quadraticCurveTo(x + 1.2, y + len * 0.5, x, y + len);
  }
  ctx.stroke();
}

/** 平时眯着眼，隔几秒睁开看一眼、眨一下 */
function dozyEyes(time: number): Eyes {
  if (pulse(time, 6.5, 3.2, 1.4) > 0) return pulse(time, 6.5, 3.85, 0.14) > 0 ? 'closed' : 'open';
  return 'sleepy';
}

/** 揣手趴着：面包状，尾巴绕到身前 */
function drawLoaf(ctx: Ctx, time: number): void {
  const body = (top: number) => {
    ctx.fillStyle = furGradient(ctx, top, 0);
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(13, 0);
    ctx.quadraticCurveTo(19, 0, 18.5, -6.5);
    ctx.quadraticCurveTo(17, top, 3, top);
    ctx.quadraticCurveTo(-10, top, -13, -8);
    ctx.quadraticCurveTo(-14, 0, -11, 0);
    ctx.fill();
  };
  body(-17);
  backStripes(ctx, [3, 7.5, 11.5], (x) => -16.8 + (x - 3) * 0.28, 7, 1.5);
  // 胸口一片白，两只前爪揣在下面只露个尖
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.ellipse(-8, -4.5, 5.5, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-10.5, -0.6, 2.6, 1.3, 0, 0, Math.PI * 2);
  ctx.ellipse(-5.6, -0.6, 2.6, 1.3, 0, 0, Math.PI * 2);
  ctx.fill();
  tail(ctx, [17, -3, 20, 1.2, 12, 1.2, 4, 1.2, -1, 0.6], 3.8);
  head(ctx, -8.5, -18, 8.2, dozyEyes(time), -0.25, pulse(time, 7.3, 1.1, 0.3) * 1.6);
}

/** 端坐：正面，尾巴绕在前爪上、尾尖一翘一翘，隔一阵扭头左右看 */
function drawSit(ctx: Ctx, time: number): void {
  ctx.fillStyle = furGradient(ctx, -22, 0);
  // 后腿两团
  ctx.beginPath();
  ctx.ellipse(-7, -5, 5.5, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(7, -5, 5.5, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.quadraticCurveTo(-11.5, -13, -6, -21);
  ctx.quadraticCurveTo(0, -24.5, 6, -21);
  ctx.quadraticCurveTo(11.5, -13, 9, 0);
  ctx.closePath();
  ctx.fill();
  // 侧身的虎斑
  ctx.strokeStyle = STRIPE;
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const s of [-1, 1]) {
    for (const y of [-15, -11, -7]) {
      ctx.moveTo(s * 9.6, y);
      ctx.quadraticCurveTo(s * 7.5, y + 0.8, s * 6.6, y + 2.4);
    }
  }
  ctx.stroke();
  // 白胸口、两条前腿、白爪
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.ellipse(0, -13, 4.6, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = FUR;
  ctx.fillRect(-4.2, -10, 3, 9);
  ctx.fillRect(1.2, -10, 3, 9);
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.ellipse(-2.7, -1, 2.4, 1.5, 0, 0, Math.PI * 2);
  ctx.ellipse(2.7, -1, 2.4, 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const flick = pulse(time, 3.4, 0.5, 0.9);
  tail(ctx, [9, -2, 13, 1.5, 3, 1.5, -6, 1.5, -10 - flick * 1.5, -2 - flick * 3], 3.6);
  // 每 7 秒扭头往一边看一会儿，左右交替
  const side = Math.floor(time / 7) % 2 === 0 ? 1 : -1;
  const turn = side * pulse(time, 7, 2, 2.4) * 0.9;
  const blink = pulse(time, 4.1, 1.3, 0.15) > 0;
  head(ctx, turn * 1.2, -24.5, 8.4, blink ? 'closed' : 'open', turn, pulse(time, 5.3, 4, 0.3) * 1.6);
}

/** 蜷成一团睡觉：尾巴盖着鼻子，身子随呼吸起伏，头上飘 z */
function drawSleep(ctx: Ctx, time: number, flip: boolean): void {
  const breath = 1 + Math.sin(time * 1.7) * 0.035;
  ctx.save();
  ctx.scale(1, breath);
  ctx.fillStyle = furGradient(ctx, -17, 0);
  ctx.beginPath();
  ctx.ellipse(1, -7.5, 15.5, 7.8, 0, Math.PI, 0);
  ctx.lineTo(16.5, -1);
  ctx.quadraticCurveTo(16, 0, 13, 0);
  ctx.lineTo(-11, 0);
  ctx.quadraticCurveTo(-15, 0, -14.5, -7.5);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(8, -9, 8, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  backStripes(ctx, [-2, 2.5, 7, 11.5], (x) => -15.6 + Math.abs(x - 3) * 0.12, 6, 1.5);
  ctx.restore();
  // 头侧着枕在前爪上
  ctx.save();
  ctx.translate(-9, -6.5);
  ctx.rotate(-0.28);
  head(ctx, 0, 0, 7.4, 'closed', -0.3, 0);
  ctx.restore();
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.ellipse(-12.5, -0.9, 3, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
  tail(ctx, [15, -2.5, 15, 1.5, 4, 1.4, -6, 1.3, -12, -2], 4);
  // 三个 z 依次往右上飘，渐隐
  ctx.fillStyle = '#8d9aae';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 3; i++) {
    const p = (time / 3.6 + i / 3) % 1;
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.8;
    ctx.font = `bold ${4.5 + p * 3.5}px sans-serif`;
    // 镜像时字也会被翻过来（z 变成 s），单独翻回去
    ctx.save();
    ctx.translate(-4 + p * 9, -15 - p * 14);
    if (flip) ctx.scale(-1, 1);
    ctx.fillText('z', 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** 趴在脊上：胖胖的一坨顺着屋脊摊开（瘦了不好看），，一只前爪耷拉在屋面上晃，尾巴从另一头垂下来摆 */
function drawLie(ctx: Ctx, time: number): void {
  const swing = Math.sin(time * 1.1);
  tail(ctx, [21, -4, 27, -1, 26, 7, 25 + swing * 1.2, 13, 21.5 + swing * 3, 17], 3.8);
  // 圆滚滚的一大坨：背高高拱起，肚子压在脊上往两边摊开一点
  const breath = Math.sin(time * 1.6) * 0.4;
  ctx.fillStyle = FUR_SHADE;
  ctx.beginPath();
  ctx.ellipse(5, 0.4, 15, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = furGradient(ctx, -16, 1);
  ctx.beginPath();
  ctx.moveTo(-13, 1);
  ctx.lineTo(18, 1);
  ctx.quadraticCurveTo(25, 1, 24, -7);
  ctx.quadraticCurveTo(21.5, -16 - breath, 8, -16 - breath);
  ctx.quadraticCurveTo(-6, -16.5 - breath, -11.5, -11);
  ctx.quadraticCurveTo(-16, -4, -13, 1);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(15.5, -7.5, 8.5, 8 + breath * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  backStripes(ctx, [1, 6, 11, 16], () => -15.6 - breath, 7, 1.6);
  ctx.fillStyle = WHITE;
  // 耷拉下去的那只前爪：从肩膀挂过脊沿
  const paw = Math.sin(time * 0.9 + 1) * 0.9;
  ctx.strokeStyle = FUR;
  ctx.lineCap = 'round';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(-8, -2);
  ctx.quadraticCurveTo(-8.5, 3, -9 + paw, 8);
  ctx.stroke();
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.ellipse(-9 + paw, 9, 2.5, 1.9, 0, 0, Math.PI * 2);
  ctx.fill();
  // 另一只前爪平放在脊上
  ctx.beginPath();
  ctx.ellipse(-16, -1, 3.4, 1.7, 0, 0, Math.PI * 2);
  ctx.fill();
  head(ctx, -12.5, -13.5, 8.6, dozyEyes(time + 2), -0.35, pulse(time, 6.1, 2.5, 0.3) * 1.6);
}

const DRAWERS: Record<CatPose, (ctx: Ctx, time: number, flip: boolean) => void> = {
  loaf: drawLoaf,
  sit: drawSit,
  sleep: drawSleep,
  lie: drawLie,
};

export function drawCat(ctx: Ctx, pose: CatPose, x: number, y: number, time: number, flip: boolean, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -scale : scale, scale);
  ctx.lineJoin = 'round';
  DRAWERS[pose](ctx, time, flip);
  ctx.restore();
}
