/**
 * 墙后的树：柿子树（柿柿如意）、腊梅（黄）、红梅、松柏、老槐树（枝上一个喜鹊窝）。
 * 冬天都是落了叶的枝条（松柏除外），枝上压雪。
 *
 * 枝条结构按 seed 生成一次缓存起来，每帧只按摇晃量平移，不重新随机。
 */
import { seededRng, type Tree } from './hutong';

export interface Branch {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  /** 离树干的「高度」0~1，越往梢摇得越厉害 */
  reach: number;
}

export interface TreeShape {
  branches: Branch[];
  /** 枝梢：开花、挂果、压雪都落在这些点附近 */
  tips: Array<{ x: number; y: number }>;
}

export interface TreeState {
  shake: number;
  /** 柿子：每个枝梢一个，被摇下来后多久长回去，0 表示挂着 */
  fruitRegrow: number[];
  /** 松柏上的积雪 0~1，被摇掉后慢慢落回来 */
  snow: number;
  /** 老槐树的喜鹊在不在窝里 */
  birdHome: boolean;
  birdBackIn: number;
}

export function createTreeState(tree: Tree, shape: TreeShape): TreeState {
  return {
    shake: 0,
    fruitRegrow: shape.tips.map(() => 0),
    snow: 1,
    birdHome: tree.kind === 'locust',
    birdBackIn: 0,
  };
}

/** 各树种的枝形：主枝几根、张开多大、弯折多厉害、梢头下垂多少 */
const HABIT: Record<string, { limbs: number; spread: number; jitter: number; droop: number; trunk: number }> = {
  // 柿子树：树冠开张，枝条横展、梢头略垂（挂着果）
  persimmon: { limbs: 4, spread: 1.05, jitter: 0.22, droop: 0.18, trunk: 3.6 },
  // 腊梅：丛生，枝条细而直立
  wintersweet: { limbs: 5, spread: 0.6, jitter: 0.14, droop: 0, trunk: 2.6 },
  // 红梅：枝干虬曲，一折一折地往外长，是梅的样子
  plum: { limbs: 4, spread: 0.85, jitter: 0.42, droop: 0.05, trunk: 3.2 },
  // 老槐树：粗干、枝条四散横伸
  locust: { limbs: 4, spread: 1.15, jitter: 0.3, droop: 0.08, trunk: 4.4 },
};

/**
 * 生成枝条：一根略弯的主干；主枝从主干**不同高度**左右交替长出（全从一点分叉的话
 * 看着像鹿角），每根主枝分几段、每段转一点角度，沿途再分出小枝；越往外越细。
 */
export function buildTreeShape(tree: Tree): TreeShape {
  const rng = seededRng(tree.seed);
  const branches: Branch[] = [];
  const tips: Array<{ x: number; y: number }> = [];
  if (tree.kind === 'pine') return { branches, tips };
  const habit = HABIT[tree.kind];
  const top = { x: tree.x + (rng() - 0.5) * 5, y: tree.cy + tree.r * 0.15 };
  const trunkLen = tree.baseY - top.y;
  // 主干分三段画，中间往一侧弯一点
  const bend = (rng() - 0.5) * 5;
  const trunkPts = [0, 0.35, 0.7, 1].map((t) => ({
    x: tree.x + (top.x - tree.x) * t + Math.sin(t * Math.PI) * bend,
    y: tree.baseY - trunkLen * t,
  }));
  for (let i = 0; i < 3; i++) {
    branches.push({
      x0: trunkPts[i].x,
      y0: trunkPts[i].y,
      x1: trunkPts[i + 1].x,
      y1: trunkPts[i + 1].y,
      width: habit.trunk * (1 - i * 0.18),
      reach: 0,
    });
  }
  const trunkAt = (t: number) => {
    const k = Math.min(2, Math.floor(t * 3));
    const local = t * 3 - k;
    const a = trunkPts[k];
    const b = trunkPts[k + 1];
    return { x: a.x + (b.x - a.x) * local, y: a.y + (b.y - a.y) * local };
  };

  /** 一根分段的枝：每段转 jitter 以内的角度、受 droop 往下压一点，返回梢头 */
  const limb = (x: number, y: number, angle: number, length: number, width: number, segments: number, twigs: number) => {
    let a = angle;
    let px = x;
    let py = y;
    const step = length / segments;
    for (let k = 0; k < segments; k++) {
      a += (rng() - 0.5) * habit.jitter * 2;
      // 往下压：角度朝 +y 方向偏
      a += habit.droop * Math.cos(a) * Math.sign(Math.cos(a)) * 0.35 * (k / segments);
      const nx = px + Math.cos(a) * step;
      const ny = py + Math.sin(a) * step;
      const w = Math.max(0.5, width * (1 - (k + 1) / (segments + 1)));
      const reach = Math.min(1, Math.hypot(nx - top.x, ny - top.y) / tree.r);
      branches.push({ x0: px, y0: py, x1: nx, y1: ny, width: w, reach });
      // 沿途分小枝：从第 1 段往后，左右交替
      if (twigs > 0 && k >= 1 && rng() < 0.9) {
        const side = (k + Math.round(rng())) % 2 ? 1 : -1;
        limb(nx, ny, a + side * (0.45 + rng() * 0.45), length * (0.3 + rng() * 0.18), w * 0.7, 2, twigs - 1);
      }
      px = nx;
      py = ny;
    }
    tips.push({ x: px, y: py });
    // 梢头再岔出两三根短细枝，冬天的树冠才有那种毛茸茸的一圈
    if (twigs === 0) {
      for (let k = 0; k < 2; k++) {
        const ta = a + (k ? 1 : -1) * (0.35 + rng() * 0.4);
        const len = 2 + rng() * 2.5;
        branches.push({ x0: px, y0: py, x1: px + Math.cos(ta) * len, y1: py + Math.sin(ta) * len, width: 0.5, reach: 1 });
      }
    }
  };

  for (let i = 0; i < habit.limbs; i++) {
    const side = i % 2 ? 1 : -1;
    // 越靠上的主枝越短、越立
    const t = 0.55 + (i / habit.limbs) * 0.45;
    const origin = trunkAt(t);
    const lean = habit.spread * (0.45 + rng() * 0.55) * (1 - (i / habit.limbs) * 0.35);
    const angle = -Math.PI / 2 + side * lean;
    const length = tree.r * (0.75 + rng() * 0.25) * (1 - (i / habit.limbs) * 0.25);
    limb(origin.x, origin.y, angle, length, habit.trunk * 0.62, 4, 2);
  }
  // 主干顶上再续一根，树冠中间才不空
  limb(top.x, top.y, -Math.PI / 2 + (rng() - 0.5) * 0.4, tree.r * 0.6, habit.trunk * 0.5, 3, 1);
  return { branches, tips };
}

function swayOf(reach: number, shake: number, time: number, x: number): number {
  return (Math.sin(shake * 20) * shake * 3 + Math.sin(time * 1.1 + x * 0.03) * 0.4) * reach;
}

function drawBranches(ctx: CanvasRenderingContext2D, shape: TreeShape, state: TreeState, time: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (const b of shape.branches) {
    const s0 = swayOf(Math.max(0, b.reach - 0.25), state.shake, time, b.x0);
    const s1 = swayOf(b.reach, state.shake, time, b.x0);
    ctx.lineWidth = b.width;
    ctx.beginPath();
    ctx.moveTo(b.x0 + s0, b.y0);
    ctx.lineTo(b.x1 + s1, b.y1);
    ctx.stroke();
  }
  // 雪只积在偏平的粗枝上面，薄薄一层；竖着的枝挂不住雪，画上去像一道白线
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  for (const b of shape.branches) {
    if (b.width < 1.2 || b.reach === 0) continue;
    const dx = b.x1 - b.x0;
    const dy = b.y1 - b.y0;
    if (Math.abs(dy) > Math.abs(dx) * 0.9) continue;
    const s0 = swayOf(Math.max(0, b.reach - 0.25), state.shake, time, b.x0);
    const s1 = swayOf(b.reach, state.shake, time, b.x0);
    ctx.lineWidth = Math.min(1.1, b.width * 0.45);
    ctx.beginPath();
    ctx.moveTo(b.x0 + dx * 0.15 + s0 + (s1 - s0) * 0.15, b.y0 + dy * 0.15 - b.width * 0.55);
    ctx.lineTo(b.x0 + dx * 0.8 + s0 + (s1 - s0) * 0.8, b.y0 + dy * 0.8 - b.width * 0.55);
    ctx.stroke();
  }
}

/** 一朵五瓣小花 */
function blossom(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, petal: string, heart: string): void {
  ctx.fillStyle = petal;
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = heart;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.35, 0, Math.PI * 2);
  ctx.fill();
}

/** 喜鹊：黑头黑背、白肚、长尾，站着或飞着（flap 驱动翅膀） */
export function drawMagpie(ctx: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1, flap: number | null): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.fillStyle = '#1d2433';
  ctx.beginPath(); // 长尾
  ctx.moveTo(-3, 0);
  ctx.lineTo(-10, flap === null ? 3 : 1);
  ctx.lineTo(-9.5, flap === null ? 4.2 : 2.2);
  ctx.lineTo(-2.5, 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath(); // 身子
  ctx.ellipse(0, 0, 3.8, 2.4, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(0.6, 0.9, 2.2, 1.3, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d2433';
  ctx.beginPath(); // 头
  ctx.arc(3.4, -1.6, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e9b949';
  ctx.beginPath(); // 嘴
  ctx.moveTo(4.9, -1.8);
  ctx.lineTo(6.3, -1.4);
  ctx.lineTo(4.9, -1.1);
  ctx.fill();
  // 翅膀：站着时收拢（一道白斑），飞起来上下扇
  ctx.fillStyle = '#2a3550';
  ctx.beginPath();
  if (flap === null) {
    ctx.ellipse(-0.5, -0.4, 2.6, 1.2, -0.25, 0, Math.PI * 2);
  } else {
    const lift = Math.sin(flap) * 5;
    ctx.moveTo(-1.5, -0.5);
    ctx.quadraticCurveTo(0, -1 - lift, 2, -0.5);
    ctx.closePath();
    ctx.moveTo(-1.5, -0.5);
    ctx.lineTo(-0.5, -1 - lift);
    ctx.lineTo(1.5, -1 - lift * 0.9);
    ctx.lineTo(2, -0.5);
  }
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-1.2, -0.8, 1.6, 0.6);
  ctx.restore();
}

/** 老槐树上喜鹊窝的位置：取最高那根主枝的分叉处 */
export function nestPoint(shape: TreeShape): { x: number; y: number } {
  let best = shape.branches[1] ?? shape.branches[0];
  for (const b of shape.branches) if (b.width >= 2 && b.y1 < best.y1) best = b;
  return { x: best.x1, y: best.y1 };
}

export function drawTree(ctx: CanvasRenderingContext2D, tree: Tree, shape: TreeShape, state: TreeState, time: number): void {
  switch (tree.kind) {
    case 'pine':
      drawPine(ctx, tree, state, time);
      return;
    case 'persimmon': {
      drawBranches(ctx, shape, state, time, '#5b3f2c');
      shape.tips.forEach((t, i) => {
        if (state.fruitRegrow[i] > 0 || i % 2) return; // 一半枝梢挂果，挂满了像假的
        const sx = swayOf(1, state.shake, time, tree.x);
        ctx.fillStyle = '#f08a24';
        ctx.beginPath();
        ctx.ellipse(t.x + sx, t.y + 2.2, 2.3, 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffb35c';
        ctx.fillRect(t.x + sx - 1, t.y + 1.1, 0.9, 0.9);
        ctx.fillStyle = '#3d6b2a';
        ctx.fillRect(t.x + sx - 1.1, t.y - 0.3, 2.2, 0.9);
      });
      return;
    }
    case 'wintersweet':
    case 'plum': {
      const yellow = tree.kind === 'wintersweet';
      drawBranches(ctx, shape, state, time, yellow ? '#4a3626' : '#3e2a22');
      const rng = seededRng(tree.seed + 99);
      // 花开在枝梢和枝条中段，不只是梢头
      for (const b of shape.branches) {
        // 疏一点才看得见枝：梅花是一枝上疏疏落落几朵，不是一团花球
        if (b.reach < 0.35 || rng() > (b.width < 1 ? 0.55 : 0.3)) continue;
        const t = 0.4 + rng() * 0.6;
        const sx = swayOf(b.reach, state.shake, time, b.x0);
        const x = b.x0 + (b.x1 - b.x0) * t + sx;
        const y = b.y0 + (b.y1 - b.y0) * t;
        if (yellow) blossom(ctx, x, y, 1.8, '#f7c948', '#9a5a12');
        else blossom(ctx, x, y, 1.9, '#e8455a', '#ffd666');
      }
      return;
    }
    default: {
      drawBranches(ctx, shape, state, time, '#4f4238');
      const nest = nestPoint(shape);
      const sx = swayOf(0.7, state.shake, time, tree.x);
      // 喜鹊窝：一团乱枝
      ctx.fillStyle = '#5b4632';
      ctx.beginPath();
      ctx.ellipse(nest.x + sx, nest.y + 1, 5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a6046';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let k = -4; k <= 4; k += 2) {
        ctx.moveTo(nest.x + sx + k, nest.y - 1.5);
        ctx.lineTo(nest.x + sx + k * 0.6 + 2, nest.y + 3.5);
      }
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(nest.x + sx, nest.y - 1.4, 4.6, 1.5, 0, Math.PI, 0);
      ctx.fill();
      if (state.birdHome) drawMagpie(ctx, nest.x + sx + 2, nest.y - 4.5, 1, null);
      return;
    }
  }
}

/** 松柏：四层塔形树冠，每层下沿是锯齿状的针叶，上沿压雪；摇一下雪就掉了，过一阵落回来 */
function drawPine(ctx: CanvasRenderingContext2D, tree: Tree, state: TreeState, time: number): void {
  ctx.fillStyle = '#5b3f2c';
  ctx.fillRect(tree.x - 1.8, tree.cy + tree.r * 0.4, 3.6, tree.baseY - tree.cy - tree.r * 0.4);
  const layers = 4;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const sway = swayOf(0.3 + t * 0.7, state.shake, time, tree.x);
    const w = tree.r * (0.95 - t * 0.55);
    const bottom = tree.cy + tree.r * 0.6 - i * tree.r * 0.42;
    const top = bottom - tree.r * 0.62;
    ctx.fillStyle = ['#1f4a2c', '#255433', '#2b5e3a', '#316842'][i];
    ctx.beginPath();
    ctx.moveTo(tree.x + sway, top);
    ctx.lineTo(tree.x + w + sway * 0.5, bottom);
    // 下沿的针叶锯齿
    const teeth = 5 + (layers - i);
    for (let k = teeth; k >= 0; k--) {
      const x = tree.x - w + (2 * w * k) / teeth + sway * 0.5;
      ctx.lineTo(x, bottom + (k % 2 ? 2.2 : 0));
    }
    ctx.closePath();
    ctx.fill();
    if (state.snow > 0.05) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.95 * state.snow})`;
      ctx.beginPath();
      ctx.moveTo(tree.x + sway, top + 1);
      ctx.lineTo(tree.x + w * 0.55 + sway * 0.6, top + (bottom - top) * 0.55);
      ctx.quadraticCurveTo(tree.x + w * 0.2 + sway * 0.6, top + (bottom - top) * 0.45, tree.x + sway * 0.6, top + (bottom - top) * 0.62);
      ctx.quadraticCurveTo(tree.x - w * 0.25 + sway * 0.6, top + (bottom - top) * 0.45, tree.x - w * 0.55 + sway * 0.6, top + (bottom - top) * 0.55);
      ctx.closePath();
      ctx.fill();
    }
  }
}
