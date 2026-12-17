/**
 * 屏幕底部积雪的深度模型：把底边切成等宽列，每列记一个雪深。
 *
 * 纯逻辑、不碰 canvas —— 雪花落点加厚、铲车铲过变薄这两件事都只是改这个数组，
 * 渲染只负责把数组画成一条雪面曲线。这样积雪规则可以单独测（见 __tests__）。
 */

/** 列宽。6px 够细，铲出来的边沿不会有明显锯齿 */
export const COLUMN_WIDTH = 6;
/** 单列雪深上限。再厚就会盖住页面内容了 */
export const MAX_DEPTH = 72;
/** 铲过之后残留的薄薄一层，不铲到 0：地面光秃秃反而不像雪地 */
export const PLOWED_DEPTH = 4;

export type Rng = () => number;

export interface SnowField {
  columnWidth: number;
  /** 动态层：雪花落下加厚、铲车铲过变薄 */
  depths: Float32Array;
  /** 背景静态层（由远及近），只提供「层层白雪」的轮廓，不参与模拟 */
  backLayers: Float32Array[];
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function columnCount(width: number): number {
  return Math.max(2, Math.ceil(width / COLUMN_WIDTH) + 1);
}

/**
 * 不规则起伏的雪堆轮廓：三条随机周期的正弦叠加 + 逐列抖动。
 * 单用随机数会毛刺太多，单用一条正弦又太规整，像波浪不像雪堆。
 */
function profile(count: number, min: number, span: number, rng: Rng): Float32Array {
  const waves = [0, 1, 2].map(() => ({
    len: 120 + rng() * 320,
    amp: 0.2 + rng() * 0.5,
    phase: rng() * Math.PI * 2,
  }));
  const total = waves.reduce((sum, w) => sum + w.amp, 0);
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = i * COLUMN_WIDTH;
    let v = 0;
    for (const w of waves) {
      v += w.amp * (0.5 + 0.5 * Math.sin((x / w.len) * Math.PI * 2 + w.phase));
    }
    out[i] = clamp(min + (v / total) * span + rng() * 3, 0, MAX_DEPTH);
  }
  return out;
}
export function createSnowField(width: number, rng: Rng = Math.random): SnowField {
  const count = columnCount(width);
  const field: SnowField = {
    columnWidth: COLUMN_WIDTH,
    depths: profile(count, 6, 16, rng),
    // 后面的层更高，于是前层薄的地方会露出后层的边 —— 这就是「层层」的观感
    backLayers: [profile(count, 16, 26, rng), profile(count, 10, 20, rng)],
  };
  relax(field.depths, 2);
  return field;
}

/** 窗口尺寸变化：列宽不变，所以只需保留重叠部分，新增的列顺着边缘延伸 */
export function resizeSnowField(field: SnowField, width: number, rng: Rng = Math.random): SnowField {
  const count = columnCount(width);
  const extend = (src: Float32Array): Float32Array => {
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      out[i] =
        i < src.length
          ? src[i]
          : clamp(src[src.length - 1] + (rng() - 0.5) * 4, 0, MAX_DEPTH);
    }
    return out;
  };
  return {
    columnWidth: field.columnWidth,
    depths: extend(field.depths),
    backLayers: field.backLayers.map(extend),
  };
}

function indexAt(field: SnowField, x: number): number {
  return clamp(Math.round(x / field.columnWidth), 0, field.depths.length - 1);
}

export function depthAt(field: SnowField, x: number): number {
  return field.depths[indexAt(field, x)];
}

/**
 * 一段范围内的平均雪深。车和雪球共用这一个值当「地面」：
 * 取最大值的话，底盘下任何一处落雪都会把整车顶起一下，而雪球按自己位置取深度，
 * 两者立刻错位 —— 车浮在半空、球陷在地里。平均值还能顺带压掉单列的突变。
 */
export function averageDepthBetween(field: SnowField, from: number, to: number): number {
  const lo = indexAt(field, Math.min(from, to));
  const hi = indexAt(field, Math.max(from, to));
  let sum = 0;
  for (let i = lo; i <= hi; i++) sum += field.depths[i];
  return sum / (hi - lo + 1);
}

/** 一段范围内的最大雪深 */
export function maxDepthBetween(field: SnowField, from: number, to: number): number {
  const lo = indexAt(field, Math.min(from, to));
  const hi = indexAt(field, Math.max(from, to));
  let max = 0;
  for (let i = lo; i <= hi; i++) max = Math.max(max, field.depths[i]);
  return max;
}
/** 一片雪花落地：落点那列加厚，向两侧分一点，避免落点堆成针尖 */
export function addSnowAt(field: SnowField, x: number, amount: number): void {
  const center = indexAt(field, x);
  const weights: Array<[number, number]> = [
    [center - 1, 0.25],
    [center, 0.5],
    [center + 1, 0.25],
  ];
  for (const [i, w] of weights) {
    if (i < 0 || i >= field.depths.length) continue;
    field.depths[i] = clamp(field.depths[i] + amount * w, 0, MAX_DEPTH);
  }
}

/**
 * 铲车铲过 [from, to]：这段降到 residual，返回铲下来的雪量。
 * 返回值交给 dumpSnow 堆到铲斗前方 —— 雪是被推走而不是消失的。
 */
export function plowStrip(
  field: SnowField,
  from: number,
  to: number,
  residual: number = PLOWED_DEPTH,
): number {
  const lo = indexAt(field, Math.min(from, to));
  const hi = indexAt(field, Math.max(from, to));
  let removed = 0;
  for (let i = lo; i <= hi; i++) {
    if (field.depths[i] > residual) {
      removed += field.depths[i] - residual;
      field.depths[i] = residual;
    }
  }
  return removed;
}

/**
 * 把雪卸到一段范围里，均摊。两种雪都丢掉而不是挤到边上：
 * - 超过单列上限的
 * - 落在屏幕外的（铲车在折返点把雪推出画面，范围照原宽度均摊，界外那份不要）
 *
 * 不丢的话边缘列会被反复堆到上限，屏幕左右各立起一道齐腰高的雪墙。
 */
export function dumpSnow(field: SnowField, from: number, to: number, amount: number): void {
  const cw = field.columnWidth;
  const lo = Math.round(Math.min(from, to) / cw);
  const hi = Math.round(Math.max(from, to) / cw);
  const each = amount / (hi - lo + 1);
  for (let i = lo; i <= hi; i++) {
    if (i < 0 || i >= field.depths.length) continue;
    field.depths[i] = clamp(field.depths[i] + each, 0, MAX_DEPTH);
  }
}

/**
 * 松弛：雪会自己塌，不会维持尖刺。也用来磨平铲斗留下的直角边。
 *
 * 首尾两列也要塌（邻居取自身兜底）。跳过它们的话屏幕最边上那列只增不减 ——
 * 铲车在那里掉头，铲不到又反复接雪，几分钟后就顶到上限立成一道墙。
 */
export function relax(depths: Float32Array, passes = 1, strength = 0.25): void {
  const last = depths.length - 1;
  for (let p = 0; p < passes; p++) {
    const prev = depths.slice();
    for (let i = 0; i <= last; i++) {
      const avg = (prev[Math.max(0, i - 1)] + prev[Math.min(last, i + 1)]) / 2;
      depths[i] = clamp(prev[i] + (avg - prev[i]) * strength, 0, MAX_DEPTH);
    }
  }
}
