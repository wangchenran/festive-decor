import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/**
 * 场景的冒烟测试：用桩 2D context 真跑 update/draw。
 *
 * 为什么必须有这个：动画循环里 catch 住异常之后，`draw()` 不再执行，画面停在
 * 最后一帧完整的图上 —— 表现是「元素都在但不动」，而 tsc 和 build 全绿。
 * 纯逻辑单测覆盖不到绘制代码里的 undefined 访问、数组越界这类错误。
 *
 * 桩不模拟真 canvas 的参数校验（如半径为负会抛 IndexSizeError），
 * 抓的是 TypeError 这一类 —— 实际把画面冻住的基本都是这类。
 */

type AnyFn = (...args: unknown[]) => unknown;

function makeContextStub(): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => {} };
  const store: Record<string, unknown> = {};
  const specials: Record<string, AnyFn> = {
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => null,
    measureText: () => ({ width: 24 }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    getTransform: () => ({}),
  };
  return new Proxy(store, {
    get(target, prop: string) {
      if (prop in specials) return specials[prop];
      if (prop in target) return target[prop];
      // 其余一律当成无返回值的绘制方法
      return () => undefined;
    },
    set(target, prop: string, value) {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

interface Harness {
  frame: (seconds: number) => void;
  fire: (type: string, x: number, y: number) => void;
  resize: (width: number, height: number) => void;
  errors: unknown[][];
  /** 失败时把栈一起断言出来，不然只看到一行 message */
  stacks: () => string[];
  /** 读私有状态用，只在测试里断言「时间不会倒流」这类不变量 */
  state: Record<string, unknown>;
  scene: { stop: () => void };
}

interface MountOptions {
  /** 首帧时间戳相对 start() 的偏移，负值模拟「帧开始时刻早于注册时刻」 */
  firstTimestampOffset?: number;
}

async function mount(width = 1280, height = 760, options: MountOptions = {}): Promise<Harness> {
  const listeners = new Map<string, AnyFn[]>();
  const add = (type: string, fn: AnyFn) => {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type)!.push(fn);
  };
  let rafCallback: ((ts: number) => void) | null = null;

  (globalThis as Record<string, unknown>).window = {
    innerWidth: width,
    innerHeight: height,
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    addEventListener: add,
    removeEventListener: () => {},
    AudioContext: undefined,
  };
  (globalThis as Record<string, unknown>).document = {
    addEventListener: add,
    removeEventListener: () => {},
  };
  (globalThis as Record<string, unknown>).requestAnimationFrame = (cb: (ts: number) => void) => {
    rafCallback = cb;
    return 1;
  };
  (globalThis as Record<string, unknown>).cancelAnimationFrame = () => {};

  const errors: unknown[][] = [];
  const spy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    errors.push(args);
  });

  const windowStub = (globalThis as Record<string, unknown>).window as Record<string, unknown>;
  const canvas = { width: 0, height: 0, style: {}, getContext: () => makeContextStub() };
  const { ChristmasScene } = await import('../scene');
  const scene = new ChristmasScene(canvas as unknown as HTMLCanvasElement);
  scene.start();

  let now = performance.now() + (options.firstTimestampOffset ?? 0);
  const frame = (seconds: number) => {
    const steps = Math.max(1, Math.round(seconds * 60));
    for (let i = 0; i < steps; i++) {
      now += 1000 / 60;
      const cb = rafCallback;
      if (!cb) throw new Error('动画循环没有排下一帧');
      rafCallback = null;
      cb(now);
    }
  };
  const fire = (type: string, x: number, y: number) => {
    for (const fn of listeners.get(type) ?? []) fn({ clientX: x, clientY: y });
  };
  const resize = (nextWidth: number, nextHeight: number) => {
    windowStub.innerWidth = nextWidth;
    windowStub.innerHeight = nextHeight;
    for (const fn of listeners.get('resize') ?? []) fn({});
  };

  return {
    frame,
    fire,
    resize,
    errors,
    stacks: () => errors.map((e) => (e[1] as Error)?.stack ?? String(e)),
    state: scene as unknown as Record<string, unknown>,
    scene: {
      stop: () => {
        scene.stop();
        spy.mockRestore();
      },
    },
  };
}
describe('ChristmasScene 冒烟', () => {
  let harness: Harness | null = null;

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    harness?.scene.stop();
    harness = null;
  });

  it('连续跑 20 秒不抛异常（含铲车折返、雪球长满、雪人恢复）', async () => {
    harness = await mount();
    harness.frame(20);
    expect(harness.stacks()).toEqual([]);
  });

  it('各元素的点击与悬停都不抛异常', async () => {
    harness = await mount();
    const [w, h] = [1280, 760];
    // 树、礼物、雪地、铲车、雪人：按场景的布局推算坐标
    const treeX = w - 80 - 26;
    const targets: Array<[number, number]> = [
      [treeX, h - 120], // 树冠
      [treeX, h - 20], // 礼物堆
      [treeX + 60, h - 20], // 前排礼物
      [400, h - 6], // 雪地
      [120, h - 30], // 铲车附近
      [200, h - 40], // 雪人附近
      [600, 200], // 空白处
    ];
    for (const [x, y] of targets) {
      harness.fire('pointermove', x, y);
      harness.frame(0.2);
      harness.fire('pointerdown', x, y);
      harness.frame(0.5);
      harness.fire('pointerup', x, y);
      harness.frame(0.3);
    }
    harness.frame(5);
    expect(harness.stacks()).toEqual([]);
  });

  it('窄屏下也能跑（雪人数量与树的缩放都会变）', async () => {
    harness = await mount(640, 480);
    harness.frame(10);
    expect(harness.stacks()).toEqual([]);
  });

  it('运行中改窗口尺寸不抛异常', async () => {
    harness = await mount(1600, 900);
    harness.frame(3);
    // 雪人与雪场都会重建，飞行中的雪球还握着旧雪人的引用
    harness.fire('pointerdown', 300, 870);
    harness.resize(900, 600);
    harness.frame(5);
    harness.resize(1920, 1080);
    harness.frame(5);
    expect(harness.stacks()).toEqual([]);
  });

  it('首帧时间戳早于 start() 也不出错（rAF 给的是帧开始时刻）', async () => {
    // 这正是「元素都在但不动」的成因：首帧 dt 为负 → this.time 变负 →
    // 按时间推导的索引取到负值 → draw 中途抛异常，画面停在上一帧
    harness = await mount(1280, 760, { firstTimestampOffset: -500 });
    harness.frame(1 / 60); // 只推一帧：多跑几帧时间就自己爬回正数了，钉不住
    // 根因是时间倒流，所以直接钉这个不变量：dt 只钳上限的话这里是负数
    expect(harness.state.time as number).toBeGreaterThanOrEqual(0);
    harness.frame(3);
    expect(harness.stacks()).toEqual([]);
  });
});
