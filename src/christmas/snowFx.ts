/**
 * 弹窗积雪上的动态效果：檐口落雪、冰凌滴水、阳光掠过雪面。
 *
 * 只做模拟（位置、时间、状态），不碰 canvas —— 绘制在 `snowFxPainter.ts`。
 * 拆开是为了能测：这些效果出问题时页面上只表现为「看着不对」，比如雪从半空冒出来、
 * 水珠不在冰凌尖上、阳光一直不停地扫，tsc 和 build 都查不出。
 *
 * 节奏是这一层最要紧的东西：四种效果叠在一起很容易显得乱、抢正文的注意力。
 * 所以每种都是**大部分时间静止、偶尔动一下**，而且彼此错开：
 * - 落雪：每隔 6~12 秒抖落一小撮，一路落到弹窗下边框上碎开
 * - 滴水：每根冰凌各自等 16~30 秒才凝一滴，弹窗内部的一路落到弹窗下边框上溅开
 * - 阳光：每 14 秒扫过一次，只占其中 3.6 秒
 */
import { BLEED, DRAPE_HEIGHT, RISE, type Icicle } from './snowDrape';

/** 动态层画布至少比积雪画布往下多出这么多：檐角水珠要掉到雪底沿以下 */
export const FX_EXTRA_BELOW = 34;
/**
 * 落到底边框的最大下落距离（弹窗上沿往下）。超高的弹窗本来就要滚动才看得到底边，
 * 画布按整个弹窗高度开的话，2 倍屏上一张动态层就是几十 MB
 */
export const MAX_FALL = 1600;
/** 底边框之下再留一点给溅开的水花与碎雪 */
const BELOW_FLOOR = 10;

/**
 * 动态层画布高度（CSS 像素），按弹窗高度定：落雪和水珠要一路掉到弹窗的下边框。
 * 画布原点与积雪画布相同（弹窗上沿之上 RISE 处）
 */
export function fxHeight(modalHeight: number): number {
  return Math.max(DRAPE_HEIGHT + FX_EXTRA_BELOW, RISE + Math.min(modalHeight, MAX_FALL) + BELOW_FLOOR);
}

/** 雪落定的动画时长。动态效果要等它结束才开始，不然雪还在半空就开始掉渣 */
export const SETTLE_SECONDS = 0.9;

const CRUMB_GRAVITY = 160;
/**
 * 碎雪的终端速度。原先 38px/s、一秒多就化掉，是「飘」；现在要落到底边框，
 * 照那个速度 400px 高的弹窗得飘十秒，所以按一小团雪的分量往下坠
 */
const CRUMB_TERMINAL = 150;
const DROP_GRAVITY = 420;
const SPLASH_GRAVITY = 300;
/** 雪沫从崩开到化掉的时长 */
export const PUFF_LIFE = 0.6;

export const SWEEP_PERIOD = 14;
export const SWEEP_ACTIVE = 3.6;
/** 光带半宽（CSS 像素） */
export const SWEEP_HALF_WIDTH = 70;

export interface Crumb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  phase: number;
}

/** 碎雪砸到底边框后崩开的雪沫 */
export interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
}

export interface SplashDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
}

export type DropPhase = 'idle' | 'grow' | 'fall' | 'splash';

export interface Drop {
  icicle: Icicle;
  phase: DropPhase;
  /** 在当前阶段里已经过了多久 */
  t: number;
  /** idle 阶段要等多久 / grow 阶段要长多久 */
  wait: number;
  grow: number;
  /** 水珠长满时的半径 */
  rMax: number;
  /** 当前半径与位置（grow / fall 阶段有效） */
  r: number;
  x: number;
  y: number;
  vy: number;
  /** 落到这个 y 就溅开（弹窗下边框）；檐角那两根在弹窗外，为 Infinity，一路落出画布 */
  floorY: number;
  splash: SplashDot[];
}

export interface FxState {
  time: number;
  crumbs: Crumb[];
  puffs: Puff[];
  drops: Drop[];
  /** 光带中心的 x（画布坐标）；不在扫的时候为 null */
  sweepX: number | null;
}

export interface FxParams {
  modalWidth: number;
  /** 每一列 CSS 像素的雪底沿 y，见 DrapeImage.bottoms */
  bottoms: Float32Array;
  icicles: Icicle[];
  seed: number;
  /** 弹窗高度（CSS 像素）。落雪和水珠落到它的下边框上 */
  modalHeight: number;
}
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SnowFx {
  readonly state: FxState = { time: 0, crumbs: [], puffs: [], drops: [], sweepX: null };
  private readonly rng: () => number;
  private nextCrumbAt: number;
  /** 有雪的列（弹窗范围内），落雪只从这些地方抖落 */
  private readonly snowColumns: number[];
  private modalHeight: number;

  constructor(private readonly params: FxParams) {
    this.modalHeight = params.modalHeight;
    this.rng = mulberry32(params.seed ^ 0x68e31da4);
    this.snowColumns = [];
    for (let x = BLEED; x < BLEED + params.modalWidth; x++) {
      if (Number.isFinite(params.bottoms[x])) this.snowColumns.push(x);
    }
    this.nextCrumbAt = SETTLE_SECONDS + 0.8 + this.rng() * 2;
    this.state.drops = params.icicles.map((icicle) => this.newDrop(icicle, true));
  }

  /** 弹窗内容变高变矮（切 Tab、异步加载）时更新落点，不重新生成雪形 */
  setModalHeight(height: number): void {
    this.modalHeight = height;
    for (const drop of this.state.drops) {
      if (Number.isFinite(drop.floorY)) drop.floorY = this.floorY;
    }
  }

  /** 弹窗下边框（画布坐标）。落点压在边框里侧 2px，看着是砸在边上而不是悬在边外 */
  get floorY(): number {
    return RISE + Math.min(this.modalHeight, MAX_FALL) - 2;
  }

  /** 当前该用的画布高度，见 fxHeight */
  get height(): number {
    return fxHeight(this.modalHeight);
  }

  private newDrop(icicle: Icicle, first: boolean): Drop {
    const rng = this.rng;
    // 弹窗内的冰凌一路落到弹窗下边框上溅开；檐角那两根在弹窗外，一路落出画布
    const overModal = icicle.cx > BLEED && icicle.cx < BLEED + this.params.modalWidth;
    return {
      icicle,
      phase: 'idle',
      t: 0,
      // 第一滴等得短一些，不然打开弹窗后很久都看不到一滴水
      wait: (first ? SETTLE_SECONDS + 1.5 + rng() * 6 : 16 + rng() * 14),
      grow: 1.4 + rng() * 0.9,
      rMax: 1.9 + rng() * 0.8,
      r: 0,
      x: icicle.cx,
      y: this.tipY(icicle),
      vy: 0,
      floorY: overModal ? this.floorY : Infinity,
      splash: [],
    };
  }

  private tipY(icicle: Icicle): number {
    return icicle.y0 + icicle.length;
  }

  step(dt: number): void {
    // 时间只能往前走：rAF 的首帧时间戳可能早于上一帧记录的时刻（踩过，见 ChristmasScene）
    const delta = Math.min(Math.max(dt, 0), 0.05);
    const s = this.state;
    s.time += delta;
    if (s.time < SETTLE_SECONDS) return;

    this.stepCrumbs(delta);
    for (const drop of s.drops) this.stepDrop(drop, delta);
    this.stepSweep();
  }

  private stepCrumbs(dt: number): void {
    const s = this.state;
    const rng = this.rng;
    if (s.time >= this.nextCrumbAt && this.snowColumns.length > 0) {
      // 一小撮：5~9 粒，从同一处雪底沿散开
      const x0 = this.snowColumns[Math.floor(rng() * this.snowColumns.length)];
      const y0 = this.params.bottoms[x0] - 1;
      const count = 5 + Math.floor(rng() * 5);
      for (let i = 0; i < count; i++) {
        s.crumbs.push({
          x: x0 + (rng() - 0.5) * 12,
          y: y0 + rng() * 2,
          vx: (rng() - 0.5) * 10,
          vy: 3 + rng() * 10,
          // 不能再小：1px 的雪粒在 2 倍屏上也只有两个物理像素，动起来都看不清
          r: 1 + rng() * 1.1,
          age: 0,
          phase: rng() * Math.PI * 2,
        });
      }
      this.nextCrumbAt = s.time + 6 + rng() * 6;
    }
    const floor = this.floorY;
    const landed: Crumb[] = [];
    for (const c of s.crumbs) {
      c.age += dt;
      c.vy = Math.min(CRUMB_TERMINAL, c.vy + CRUMB_GRAVITY * dt);
      c.y += c.vy * dt;
      // 轻轻左右飘
      c.x += (c.vx + Math.sin(c.phase + c.age * 5) * 6) * dt;
      if (c.y >= floor) landed.push(c);
    }
    // 砸到底边框：崩成几粒更小的雪沫往两边弹开，很快化掉
    for (const c of landed) {
      const n = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (1.1 + rng() * 0.8);
        const v = 14 + rng() * 22;
        s.puffs.push({ x: c.x, y: floor, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: c.r * (0.6 + rng() * 0.4), age: 0 });
      }
    }
    s.crumbs = s.crumbs.filter((c) => c.y < floor);
    for (const p of s.puffs) {
      p.age += dt;
      p.vy += SPLASH_GRAVITY * dt;
      p.x += p.vx * dt;
      // 雪沫不穿过底边框往下掉：落回边上就停住，等它化掉
      p.y = Math.min(floor, p.y + p.vy * dt);
    }
    s.puffs = s.puffs.filter((p) => p.age < PUFF_LIFE);
  }

  private stepDrop(drop: Drop, dt: number): void {
    drop.t += dt;
    const tip = this.tipY(drop.icicle);
    switch (drop.phase) {
      case 'idle':
        if (drop.t >= drop.wait) {
          drop.t = 0;
          if (this.clusterBusy(drop)) {
            // 同一簇里别的冰凌正在滴：错开一会儿再试。挨着的几根一起凝、一起落，
            // 看着像一排同步的动画
            drop.wait = 1.5 + this.rng() * 3;
          } else {
            drop.phase = 'grow';
          }
        }
        break;
      case 'grow': {
        // 先慢后快地鼓起来，最后坠一下：水珠快掉的时候是被拉长的
        const k = Math.min(1, drop.t / drop.grow);
        drop.r = drop.rMax * Math.pow(k, 0.7);
        drop.x = drop.icicle.cx;
        drop.y = tip + drop.r * (0.4 + 0.5 * k);
        if (k >= 1) {
          drop.phase = 'fall';
          drop.t = 0;
          drop.vy = 0;
        }
        break;
      }
      case 'fall': {
        drop.vy += DROP_GRAVITY * dt;
        drop.y += drop.vy * dt;
        if (drop.y >= drop.floorY) {
          drop.phase = 'splash';
          drop.t = 0;
          drop.y = drop.floorY;
          // 从高处落下来砸得更开：水花比原先落十几像素就溅开时多、溅得高
          drop.splash = Array.from({ length: 6 }, (_, i) => {
            const a = Math.PI * (1.12 + (i / 5) * 0.76) + (this.rng() - 0.5) * 0.3;
            const v = 26 + this.rng() * 22;
            return { x: drop.x, y: drop.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0 };
          });
        } else if (drop.y > this.height + 4) {
          this.resetDrop(drop);
        }
        break;
      }
      case 'splash':
        for (const d of drop.splash) {
          d.age += dt;
          d.vy += SPLASH_GRAVITY * dt;
          d.x += d.vx * dt;
          d.y = Math.min(drop.floorY, d.y + d.vy * dt);
        }
        if (drop.t > 0.35) this.resetDrop(drop);
        break;
    }
  }

  /** 同一簇里是否有别的冰凌正在凝、落或溅 */
  private clusterBusy(drop: Drop): boolean {
    return this.state.drops.some(
      (other) => other !== drop && other.icicle.cluster === drop.icicle.cluster && other.phase !== 'idle',
    );
  }

  private resetDrop(drop: Drop): void {
    Object.assign(drop, this.newDrop(drop.icicle, false));
  }

  private stepSweep(): void {
    const s = this.state;
    const cycle = (s.time - SETTLE_SECONDS) % SWEEP_PERIOD;
    if (cycle >= SWEEP_ACTIVE) {
      s.sweepX = null;
      return;
    }
    // 两头慢、中间快，像一束光被云遮了又露出来
    const k = cycle / SWEEP_ACTIVE;
    const eased = k * k * (3 - 2 * k);
    const width = this.params.modalWidth + BLEED * 2;
    s.sweepX = -SWEEP_HALF_WIDTH + eased * (width + SWEEP_HALF_WIDTH * 2);
  }
}
