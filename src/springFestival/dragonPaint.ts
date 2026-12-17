/**
 * 龙的画法。身体是一条沿脊线铺开的管子，叠上成排的鱼鳞、腹甲、一整条锯齿背鳍、
 * 带肘毛的四爪、火焰状尾鳍；龙头单独在本地坐标系里画。
 *
 * **「上」是哪一侧由龙头朝向统一决定**：按每节自己的法线判上下的话，龙身竖着走时
 * 背鳍会在两侧来回翻。整条龙共用一个 side，龙头朝左时整体上下镜像，龙始终是背朝天。
 */
import { segmentAngle, type Dragon, type Vec } from './dragon';

const RED = '#d42a20';
const RED_LIGHT = '#f0503a';
const RED_DARK = '#8f1812';
const GOLD = '#f2b533';
const GOLD_LIGHT = '#ffe08a';
const GOLD_DEEP = '#d9861a';
const BELLY = '#f7d98c';
const OUTLINE = '#6e100c';
/** 龙头按 1:1 画出来比身子细，整体放大 */
export const HEAD_SCALE = 0.95;
/** 爪、鳍、尾这些按像素写的尺寸跟着身子一起缩（身子半径从 16.5 缩到了 9.6） */
const K = 0.58;
/** 身体 S 形摆幅（像素） */
const S_WAVE = 6.5;

export interface DragonPose {
  /** 显示用的点（加了扭动偏移），[0] 是龙头 */
  points: Vec[];
  angles: number[];
  /** +1：背在屏幕上方的那一侧对应左法线；龙头朝左时为 -1 */
  side: 1 | -1;
}

/**
 * wiggle：被点身子后沿身体传过去的一道波，amp 1→0
 */
export function poseDragon(dragon: Dragon, time: number, wiggle: number): DragonPose {
  const side: 1 | -1 = Math.cos(dragon.heading) >= 0 ? 1 : -1;
  const n = dragon.segments.length;
  const points: Vec[] = [];
  // 停在龙珠跟前时身子起伏大一点：头不动、身子也不动的话像一张贴图
  const idle = 1 + 0.6 * (1 - Math.min(1, dragon.speed / 60));
  dragon.segments.forEach((seg, i) => {
    const a = segmentAngle(dragon, i);
    // 蜿蜒：一道从头往尾传的 S 形波，全身大约一个半波长。龙头不跟着摆，
    // 颈部渐入；身子直挺挺的就是一条鳄鱼
    const env = Math.min(1, Math.max(0, (i - 1) / 5)) * (1 - 0.35 * (i / n));
    const serpent = Math.sin(i * 0.34 - time * 3) * S_WAVE * env * idle;
    // 被点时再叠一道快而大的
    const kick = Math.sin(i * 0.6 - time * 14) * 9 * K * wiggle;
    const wave = serpent + kick;
    points.push({ x: seg.x + Math.sin(a) * wave, y: seg.y - Math.cos(a) * wave });
  });
  // 角度按摆过之后的点重算：鳞片、背鳍、腿要顺着 S 形走
  const angles = points.map((p, i) => (i === 0 ? dragon.heading : Math.atan2(points[i - 1].y - p.y, points[i - 1].x - p.x)));
  return { points, angles, side };
}

/** 用相邻点的中点做二次曲线，折线变平滑。first 为真时先 moveTo 起点，否则 lineTo 接上 */
function smoothThrough(ctx: CanvasRenderingContext2D, pts: Vec[], first: boolean): void {
  if (pts.length === 0) return;
  if (first) ctx.moveTo(pts[0].x, pts[0].y);
  else ctx.lineTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

/** 背的方向（屏幕上通常朝上） */
function up(pose: DragonPose, i: number): Vec {
  const a = pose.angles[i];
  return { x: Math.sin(a) * pose.side, y: -Math.cos(a) * pose.side };
}

/** 沿身体方向往前（朝龙头）的单位向量 */
function fwd(pose: DragonPose, i: number): Vec {
  const a = pose.angles[i];
  return { x: Math.cos(a), y: Math.sin(a) };
}

/** 离脊线 k 倍半径处的点。k>0 在背侧，k<0 在腹侧 */
function offset(pose: DragonPose, radii: number[], i: number, k: number): Vec {
  const p = pose.points[i];
  const u = up(pose, i);
  return { x: p.x + u.x * radii[i] * k, y: p.y + u.y * radii[i] * k };
}

/**
 * 一条火焰状的毛（肘毛、鬃毛、尾鳍都用）：从根部出发、弯着往外，末端尖。
 * 用两条贝塞尔夹出一片，比单根线有体积
 */
function flameTuft(
  ctx: CanvasRenderingContext2D,
  root: Vec,
  angle: number,
  length: number,
  width: number,
  curl: number,
  fill: string,
): void {
  const tip = { x: root.x + Math.cos(angle) * length, y: root.y + Math.sin(angle) * length };
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const mid = { x: (root.x + tip.x) / 2 + nx * curl, y: (root.y + tip.y) / 2 + ny * curl };
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(root.x + nx * width, root.y + ny * width);
  ctx.quadraticCurveTo(mid.x + nx * width * 0.6, mid.y + ny * width * 0.6, tip.x, tip.y);
  ctx.quadraticCurveTo(mid.x - nx * width * 0.6, mid.y - ny * width * 0.6, root.x - nx * width, root.y - ny * width);
  ctx.closePath();
  ctx.fill();
}

/** 一段渐细的肢体：a 端宽 wa、b 端宽 wb，两头圆 */
function taperedLimb(ctx: CanvasRenderingContext2D, a: Vec, b: Vec, wa: number, wb: number): void {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  ctx.beginPath();
  ctx.moveTo(a.x + nx * wa, a.y + ny * wa);
  ctx.lineTo(b.x + nx * wb, b.y + ny * wb);
  ctx.arc(b.x, b.y, wb, ang + Math.PI / 2, ang - Math.PI / 2, true);
  ctx.lineTo(a.x - nx * wa, a.y - ny * wa);
  ctx.arc(a.x, a.y, wa, ang - Math.PI / 2, ang + Math.PI / 2, true);
  ctx.closePath();
}

/**
 * 龙爪：粗壮的上臂往后下方收到肘，前臂往前探，四根弯钩爪张开像鹰爪；
 * 肘后飘一撮火焰毛。far 为真画远侧那只（压暗）
 */
function drawLeg(ctx: CanvasRenderingContext2D, pose: DragonPose, radii: number[], i: number, time: number, far: boolean): void {
  const r = radii[i];
  const u = up(pose, i);
  const f = fwd(pose, i);
  const phase = time * 4 + i * 0.7 + (far ? Math.PI : 0);
  const stroke = Math.sin(phase);
  const hip = offset(pose, radii, i, -0.25);
  const reach = r * 1.25 + 3 * K;
  const elbow = {
    x: hip.x - u.x * reach - f.x * (r * 0.7 - stroke * r * 0.3),
    y: hip.y - u.y * reach - f.y * (r * 0.7 - stroke * r * 0.3),
  };
  const wrist = {
    x: elbow.x + f.x * (r * 1.3 + stroke * r * 0.25) - u.x * r * 0.25,
    y: elbow.y + f.y * (r * 1.3 + stroke * r * 0.25) - u.y * r * 0.25,
  };
  const color = far ? RED_DARK : RED;
  // 肘后的火焰毛先画，压在腿后面
  const back = Math.atan2(-f.y, -f.x);
  for (let k = 0; k < 3; k++) {
    flameTuft(
      ctx,
      elbow,
      back + (k - 1) * 0.4 - u.y * 0 + Math.sin(time * 6 + k) * 0.12,
      r * (1.1 - k * 0.15),
      r * 0.22,
      r * 0.25 * pose.side,
      far ? '#c97a1a' : k === 1 ? GOLD_LIGHT : GOLD,
    );
  }
  ctx.fillStyle = color;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.8;
  taperedLimb(ctx, hip, elbow, r * 0.32, r * 0.22);
  ctx.fill();
  ctx.stroke();
  taperedLimb(ctx, elbow, wrist, r * 0.22, r * 0.17);
  ctx.fill();
  ctx.stroke();
  // 前臂内侧一条金色腹甲
  ctx.strokeStyle = far ? '#c99a52' : BELLY;
  ctx.lineWidth = r * 0.1;
  ctx.beginPath();
  ctx.moveTo(elbow.x - u.x * r * 0.22, elbow.y - u.y * r * 0.22);
  ctx.lineTo(wrist.x - u.x * r * 0.18, wrist.y - u.y * r * 0.18);
  ctx.stroke();
  // 四根钩爪：张开成扇，每根先往前再往下钩
  ctx.strokeStyle = far ? '#c9952a' : GOLD;
  const grip = 0.6 + Math.max(0, stroke) * 0.4;
  const fa = Math.atan2(f.y, f.x);
  for (let k = 0; k < 4; k++) {
    const a = fa + (k - 1.5) * 0.5 * grip - pose.side * 0.35;
    const c1 = { x: wrist.x + Math.cos(a) * r * 0.55, y: wrist.y + Math.sin(a) * r * 0.55 };
    const c2 = { x: c1.x + Math.cos(a + 1.1 * pose.side) * r * 0.4, y: c1.y + Math.sin(a + 1.1 * pose.side) * r * 0.4 };
    ctx.lineWidth = r * 0.2;
    ctx.beginPath();
    ctx.moveTo(wrist.x, wrist.y);
    ctx.quadraticCurveTo(c1.x, c1.y, c2.x, c2.y);
    ctx.stroke();
  }
}

/** 尾鳍：一大把往后甩的火焰，随时间翻卷 */
function drawTailFin(ctx: CanvasRenderingContext2D, pose: DragonPose, time: number): void {
  const n = pose.points.length;
  const tail = pose.points[n - 1];
  const back = pose.angles[n - 1] + Math.PI;
  const colors = [GOLD_DEEP, GOLD, GOLD_LIGHT, GOLD, GOLD_DEEP];
  for (let k = 0; k < 5; k++) {
    const spread = (k - 2) * 0.32;
    const flick = Math.sin(time * 6 + k * 0.9) * 0.16;
    flameTuft(ctx, tail, back + spread + flick, (20 - Math.abs(k - 2) * 3) * K * 1.35, 3.4 * K, ((k - 2) * 2 + Math.sin(time * 4 + k) * 2) * K, colors[k]);
  }
}

/**
 * 背鳍：一串往尾巴方向弯的火焰尖，大小交替、越往尾越小。
 * 一样大的直三角一排排过去像鳄鱼背，像锯子
 */
function drawDorsalFin(ctx: CanvasRenderingContext2D, pose: DragonPose, radii: number[], time: number): void {
  const n = pose.points.length;
  const start = 3;
  const end = n - 3;
  ctx.beginPath();
  const first = offset(pose, radii, start, 0.6);
  ctx.moveTo(first.x, first.y);
  for (let i = start; i < end; i++) {
    const p = pose.points[i];
    const u = up(pose, i);
    const f = fwd(pose, i);
    const r = radii[i];
    const h = (i % 2 ? 0.75 : 0.42) * r + 1.2 * K + Math.sin(time * 4 - i * 0.5) * 0.4;
    // 鳍尖往尾巴那边倒，弯一下，像一簇火苗
    const tip = { x: p.x + u.x * (r + h) - f.x * r * 0.75, y: p.y + u.y * (r + h) - f.y * r * 0.75 };
    const ctrl = { x: p.x + u.x * (r + h * 0.6) + f.x * r * 0.15, y: p.y + u.y * (r + h * 0.6) + f.y * r * 0.15 };
    ctx.quadraticCurveTo(ctrl.x, ctrl.y, tip.x, tip.y);
    const nb = offset(pose, radii, i + 1, 0.6);
    const back = { x: p.x + u.x * r * 0.95 - f.x * r * 0.55, y: p.y + u.y * r * 0.95 - f.y * r * 0.55 };
    ctx.quadraticCurveTo(back.x, back.y, nb.x, nb.y);
  }
  for (let i = end; i >= start; i--) {
    const q = offset(pose, radii, i, 0.2);
    ctx.lineTo(q.x, q.y);
  }
  ctx.closePath();
  const head = pose.points[start];
  const tail = pose.points[end];
  const g = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
  g.addColorStop(0, GOLD_LIGHT);
  g.addColorStop(0.5, GOLD);
  g.addColorStop(1, GOLD_DEEP);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(160, 90, 10, 0.7)';
  ctx.lineWidth = 0.6;
  ctx.stroke();
}

export function drawDragonBody(ctx: CanvasRenderingContext2D, pose: DragonPose, radii: number[], time: number): void {
  const n = pose.points.length;
  const legs = [5, Math.round(n * 0.55)];
  for (const i of legs) drawLeg(ctx, pose, radii, i, time, true);
  drawTailFin(ctx, pose, time);
  drawDorsalFin(ctx, pose, radii, time);

  // 身体：一条连续的管子。逐节画圆的话尾巴那段会变成一串珠子，像毛毛虫
  const top: Vec[] = [];
  const bottom: Vec[] = [];
  for (let i = 0; i < n; i++) {
    top.push(offset(pose, radii, i, 1));
    bottom.push(offset(pose, radii, i, -1));
  }
  const tail = pose.points[n - 1];
  const ta = pose.angles[n - 1];
  const tip = { x: tail.x - Math.cos(ta) * 6 * K, y: tail.y - Math.sin(ta) * 6 * K };
  const outline = () => {
    ctx.beginPath();
    smoothThrough(ctx, top, true);
    ctx.lineTo(tip.x, tip.y);
    smoothThrough(ctx, bottom.slice().reverse(), false);
    ctx.closePath();
  };
  outline();
  ctx.fillStyle = RED;
  ctx.fill();
  ctx.save();
  ctx.clip();

  // 鱼鳞：两排错开、互相压住的弧，只描边不填色。逐片填色加金边的话，
  // 这么小画出来是一个个「c」字
  for (let i = n - 2; i >= 1; i--) {
    const r = radii[i];
    const f = fwd(pose, i);
    const a = Math.atan2(f.y, f.x);
    const sr = Math.max(1.6, r * 0.42);
    for (const k of i % 2 ? [0.55, -0.05] : [0.25]) {
      const c = offset(pose, radii, i, k);
      ctx.strokeStyle = 'rgba(110, 16, 12, 0.5)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(c.x, c.y, sr, a + Math.PI * 0.55, a + Math.PI * 1.45);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 190, 150, 0.55)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.arc(c.x + f.x * 0.7, c.y + f.y * 0.7, sr, a + Math.PI * 0.7, a + Math.PI * 1.05);
      ctx.stroke();
    }
  }
  // 腹甲：下侧一条浅黄带，一节一道横纹
  const beltTop: Vec[] = [];
  for (let i = 0; i < n; i++) beltTop.push(offset(pose, radii, i, -0.4));
  ctx.beginPath();
  smoothThrough(ctx, beltTop, true);
  ctx.lineTo(tip.x, tip.y);
  smoothThrough(ctx, bottom.slice().reverse(), false);
  ctx.closePath();
  const bellyG = ctx.createLinearGradient(pose.points[0].x, pose.points[0].y, tail.x, tail.y);
  bellyG.addColorStop(0, '#fbe4a6');
  bellyG.addColorStop(1, BELLY);
  ctx.fillStyle = bellyG;
  ctx.fill();
  ctx.strokeStyle = 'rgba(176, 122, 18, 0.6)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (let i = 1; i < n - 1; i++) {
    const a = offset(pose, radii, i, -0.4);
    const b = offset(pose, radii, i, -1);
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo((a.x + b.x) / 2 - fwd(pose, i).x * 1.5, (a.y + b.y) / 2 - fwd(pose, i).y * 1.5, b.x, b.y);
  }
  ctx.stroke();
  // 明暗：背上一道高光、腹侧一道暗影，管子才有圆的体积
  ctx.strokeStyle = 'rgba(255, 170, 140, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  smoothThrough(
    ctx,
    pose.points.map((_, i) => offset(pose, radii, i, 0.78)),
    true,
  );
  ctx.stroke();
  ctx.strokeStyle = 'rgba(110, 16, 12, 0.35)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  smoothThrough(
    ctx,
    pose.points.map((_, i) => offset(pose, radii, i, -0.3)),
    true,
  );
  ctx.stroke();
  ctx.restore();
  outline();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  for (const i of legs) drawLeg(ctx, pose, radii, i, time, false);
}

/**
 * 龙头（侧脸）。本地坐标：+x 朝前，-y 朝上，长约 40，画完整体乘 HEAD_SCALE。
 * 中国龙的头要点：长吻、上翘的蒜头鼻、眼睛压在隆起的眉骨下、鹿角往后、
 * 两根长须从鼻侧往前甩出再飘到脑后（不能横在脸上）、下巴一把须髯、脑后一大蓬鬃。
 * mouth 0~1 张嘴程度
 */
export function drawDragonHead(ctx: CanvasRenderingContext2D, pose: DragonPose, heading: number, time: number, mouth: number): void {
  const p = pose.points[0];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(heading);
  ctx.scale(HEAD_SCALE, HEAD_SCALE * pose.side);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 长须：先画，压在脸后面。从鼻侧出发往前上方甩，再绕到头顶后方，末端随风摆
  for (const [phase, lift] of [
    [0, 0],
    [1.9, 5],
  ]) {
    const sway = Math.sin(time * 2.4 + phase);
    const pts: Vec[] = [];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      // 参数曲线：前半段往前上，后半段往后飘；t 越大摆得越开
      const x = 27 + 10 * Math.sin(t * Math.PI * 0.9) - 62 * t * t;
      const y = -4 - lift * t - 20 * t + Math.sin(t * Math.PI * 2.2 - time * 3 + phase) * 4 * t + sway * 3 * t * t;
      pts.push({ x, y });
    }
    ctx.strokeStyle = GOLD;
    for (let k = 0; k < pts.length - 1; k++) {
      ctx.lineWidth = 1.6 * (1 - k / pts.length) + 0.35;
      ctx.beginPath();
      ctx.moveTo(pts[k].x, pts[k].y);
      ctx.lineTo(pts[k + 1].x, pts[k + 1].y);
      ctx.stroke();
    }
  }

  // 鬃毛：脑后一大蓬往后飘的火焰，上下两层，外暗里亮
  const maneColors = [GOLD_DEEP, '#f59a23', GOLD, GOLD_LIGHT, GOLD, '#f59a23', GOLD_DEEP, GOLD];
  for (let k = 0; k < 8; k++) {
    const wave = Math.sin(time * 4.5 + k * 0.9) * 0.14;
    const root = { x: -6 + (k % 2) * 2, y: -11 + k * 2.2 };
    flameTuft(ctx, root, Math.PI + 0.55 - k * 0.16 + wave, 17 + (k % 3) * 5, 2.8, 3.5 - k * 0.5, maneColors[k]);
  }

  // 龙角：鹿角，从额后往后上方长，主干上分两叉；深金描边、浅金填
  for (const [w, color] of [
    [3.6, '#8a5a10'],
    [2.1, GOLD_LIGHT],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(-1, -12);
    ctx.bezierCurveTo(-5, -19, -11, -23, -21, -24);
    ctx.moveTo(-8, -20.5);
    ctx.quadraticCurveTo(-8, -26, -5, -29);
    ctx.moveTo(-15, -23.2);
    ctx.quadraticCurveTo(-17, -27, -15.5, -30);
    ctx.stroke();
  }

  // 下颌：绕嘴角铰点往下张，下面挂一把须髯
  ctx.save();
  ctx.translate(1, 2.5);
  ctx.rotate(mouth * 0.5);
  for (let k = 0; k < 4; k++) {
    flameTuft(ctx, { x: 3 + k * 4, y: 6.5 }, Math.PI * 0.68 + k * 0.07 + Math.sin(time * 4 + k) * 0.12, 11 - k * 1.5, 1.8, -2.5, k % 2 ? GOLD_LIGHT : GOLD);
  }
  ctx.fillStyle = '#6e100c'; // 口腔
  ctx.beginPath();
  ctx.moveTo(-3, -1);
  ctx.lineTo(24, -1.5);
  ctx.lineTo(22, 2.5);
  ctx.lineTo(-3, 3.5);
  ctx.fill();
  if (mouth > 0.1) {
    ctx.fillStyle = '#e8607a'; // 舌头往前卷
    ctx.beginPath();
    ctx.moveTo(2, 1);
    ctx.quadraticCurveTo(18, -1, 27 + mouth * 3, -2 - mouth * 3);
    ctx.quadraticCurveTo(18, 2.6, 2, 2.6);
    ctx.fill();
  }
  ctx.fillStyle = RED;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-7, 0.5);
  ctx.lineTo(23, 1);
  ctx.quadraticCurveTo(25.5, 3.5, 22, 5.2);
  ctx.quadraticCurveTo(8, 8, -6, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = BELLY;
  ctx.beginPath();
  ctx.moveTo(-5, 5.4);
  ctx.quadraticCurveTo(8, 7.6, 21, 5);
  ctx.lineTo(20, 3.8);
  ctx.quadraticCurveTo(8, 5.8, -5, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff'; // 下牙 + 下獠牙
  for (let t = 8; t < 21; t += 3.4) {
    ctx.beginPath();
    ctx.moveTo(t, 1.2);
    ctx.lineTo(t + 0.9, -0.8 - mouth);
    ctx.lineTo(t + 1.8, 1.2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(20.5, 1.2);
  ctx.lineTo(21.8, -3.5 - mouth * 1.5);
  ctx.lineTo(23, 1);
  ctx.fill();
  ctx.restore();

  // 上颚与脑袋：后脑圆、眉骨隆起、长吻中段微凹、鼻头上翘成一个蒜头
  const headG = ctx.createLinearGradient(0, -16, 0, 4);
  headG.addColorStop(0, RED_LIGHT);
  headG.addColorStop(1, RED);
  ctx.fillStyle = headG;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-9, 4);
  ctx.quadraticCurveTo(-13, -7, -5, -12); // 后脑
  ctx.quadraticCurveTo(1, -15, 6, -14.5); // 头顶
  ctx.quadraticCurveTo(11, -14.5, 12, -10.5); // 眉骨
  ctx.quadraticCurveTo(17, -8.5, 21, -9); // 吻部微凹
  ctx.quadraticCurveTo(24, -13.5, 28.5, -12); // 蒜头鼻上沿
  ctx.quadraticCurveTo(32.5, -10, 31, -5.5); // 鼻尖
  ctx.quadraticCurveTo(30, -2, 27, -1.2); // 上唇
  ctx.quadraticCurveTo(26, 2.6, 23, 2.6);
  ctx.lineTo(-2, 3.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 鼻梁到额头一道金色鳞脊
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(4, -14);
  ctx.quadraticCurveTo(12, -12.5, 14, -9.6);
  ctx.quadraticCurveTo(19, -8, 22, -9.4);
  ctx.stroke();
  // 鼻孔：蒜头鼻上一个卷
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(28, -7.5, 1.8, Math.PI * 0.2, Math.PI * 1.6);
  ctx.stroke();
  // 上牙 + 上獠牙
  ctx.fillStyle = '#ffffff';
  for (let t = 8; t < 24; t += 3.4) {
    ctx.beginPath();
    ctx.moveTo(t, 2.8);
    ctx.lineTo(t + 0.9, 4.8 + mouth * 0.6);
    ctx.lineTo(t + 1.8, 2.8);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(24, 2.4);
  ctx.lineTo(25.4, 7.5 + mouth * 1.5);
  ctx.lineTo(26.6, 1.6);
  ctx.fill();
  // 腮：嘴角后面一片卷起来的金色火焰鳍
  for (let k = 0; k < 3; k++) {
    flameTuft(ctx, { x: -2, y: 1 + k * 1.4 }, Math.PI * 0.82 + k * 0.14 + Math.sin(time * 5 + k) * 0.1, 12 - k * 2.5, 2, 2.5, k === 0 ? GOLD_LIGHT : GOLD);
  }
  // 眼睛：压在眉骨下，金虹膜、竖瞳、一点高光；眉骨上一撮往后飘的火焰眉
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(7.5, -8.2, 3.6, 2.7, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(8.6, -8.2, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a0d08';
  ctx.beginPath();
  ctx.ellipse(8.9, -8.2, 0.8, 1.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9.3, -9.6, 0.8, 0.8);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.ellipse(7.5, -8.2, 3.6, 2.7, -0.1, 0, Math.PI * 2);
  ctx.stroke();
  // 眉骨的阴影压住眼睛上缘，眼神才凶
  ctx.strokeStyle = RED_DARK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(3.5, -11);
  ctx.quadraticCurveTo(8, -12.4, 11.6, -10.2);
  ctx.stroke();
  for (let k = 0; k < 3; k++) {
    flameTuft(ctx, { x: 10 - k * 3, y: -11.5 - k * 0.5 }, Math.PI + 0.45 + k * 0.12 + Math.sin(time * 6 + k) * 0.08, 8 + k * 1.5, 1.4, 1.6, k === 1 ? GOLD_LIGHT : GOLD);
  }
  ctx.restore();
}

/** 火焰龙珠：白金色的珠子，外面一圈旋转的火舌 */
export function drawPearl(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number, flare: number, held: boolean): void {
  const haloR = r * 2.6 + flare * 26 + (held ? 8 : 0) + Math.sin(time * 5) * 2;
  const halo = ctx.createRadialGradient(x, y, 2, x, y, haloR);
  halo.addColorStop(0, 'rgba(255, 224, 138, 0.75)');
  halo.addColorStop(1, 'rgba(255, 180, 60, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, haloR, 0, Math.PI * 2);
  ctx.fill();
  // 火舌：一圈往外卷的火焰，整体缓慢旋转
  for (let k = 0; k < 7; k++) {
    const a = time * 1.6 + (k / 7) * Math.PI * 2;
    const len = r * (0.9 + Math.sin(time * 7 + k * 1.3) * 0.25);
    flameTuft(ctx, { x: x + Math.cos(a) * r * 0.7, y: y + Math.sin(a) * r * 0.7 }, a + 0.5, len, r * 0.3, r * 0.3, k % 2 ? '#ff8a3a' : '#ffb84a');
  }
  const ball = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 0.5, x, y, r);
  ball.addColorStop(0, '#ffffff');
  ball.addColorStop(0.45, '#fff1c2');
  ball.addColorStop(1, '#f2b533');
  ctx.fillStyle = ball;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // 珠里一缕旋转的光纹
  ctx.strokeStyle = 'rgba(217, 134, 26, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.55, time * 2, time * 2 + Math.PI * 1.1);
  ctx.stroke();
}
