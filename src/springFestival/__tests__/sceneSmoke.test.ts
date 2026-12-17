import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/**
 * 场景的冒烟测试：用桩 2D context 真跑 update/draw（与圣诞场景同一套桩）。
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
  fire: (type: string, x: number, y: number, extra?: Record<string, unknown>) => void;
  /** 调私有方法用（点灯笼要先知道灯笼在哪） */
  call: (name: string, ...args: unknown[]) => unknown;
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
    // 侧边栏右沿 200：胡同与龙都要按它裁掉左边那段
    querySelector: () => ({ getBoundingClientRect: () => ({ right: 200 }) }),
    elementFromPoint: () => null,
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
  const { SpringFestivalScene } = await import('../scene');
  const scene = new SpringFestivalScene(canvas as unknown as HTMLCanvasElement);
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
  const fire = (type: string, x: number, y: number, extra: Record<string, unknown> = {}) => {
    for (const fn of listeners.get(type) ?? []) fn({ clientX: x, clientY: y, ...extra });
  };
  const resize = (nextWidth: number, nextHeight: number) => {
    windowStub.innerWidth = nextWidth;
    windowStub.innerHeight = nextHeight;
    for (const fn of listeners.get('resize') ?? []) fn({});
  };

  const call = (name: string, ...args: unknown[]) =>
    (scene as unknown as Record<string, (...a: unknown[]) => unknown>)[name](...args);
  return {
    frame,
    fire,
    call,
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
describe('SpringFestivalScene 冒烟', () => {
  let harness: Harness | null = null;

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    harness?.scene.stop();
    harness = null;
  });

  it('连续跑 120 秒不抛异常（含龙进场、退场、下一场巡游，行人来去）', async () => {
    harness = await mount();
    harness.frame(120);
    expect(harness.stacks()).toEqual([]);
  });

  it('巡游会收场，隔 100 秒以上再来', async () => {
    harness = await mount();
    let appeared = 0;
    let wasPresent = false;
    let leftAt = -1;
    for (let i = 0; i < 240; i++) {
      harness.frame(1);
      const present = !!harness.state.dragon;
      if (present && !wasPresent) {
        appeared++;
        if (leftAt >= 0) expect(i - leftAt).toBeGreaterThanOrEqual(99);
      }
      if (!present && wasPresent) leftAt = i;
      wasPresent = present;
    }
    expect(appeared).toBeGreaterThanOrEqual(2);
  });

  it('一直有人拿着绣球，巡游最长 70 秒后也会放手退场', async () => {
    harness = await mount();
    harness.frame(8); // 首场巡游开场后第 6 秒才来
    expect(harness.state.dragon).toBeTruthy();
    for (let i = 0; i < 100 * 6; i++) {
      const pearl = harness.state.pearl as { x: number; y: number };
      harness.fire('pointermove', pearl.x, pearl.y);
      harness.frame(1 / 6);
      if (!harness.state.dragon) break;
    }
    expect(harness.state.dragon).toBeNull();
    expect(harness.stacks()).toEqual([]);
  });

  it('点龙头、龙身、龙珠、门、石狮、各种树、杂物、行人都不抛异常', async () => {
    harness = await mount();
    harness.frame(8);
    const h = harness;
    // 龙和绣球一直在动，坐标要在点之前现取
    const dragonSegs = () => (h.state.dragon as { segments: Array<{ x: number; y: number }> }).segments;
    const points: Array<() => [number, number]> = [
      () => {
        const p = h.state.pearl as { x: number; y: number };
        return [p.x, p.y];
      },
      () => {
        const p = h.call('headPoint', 14) as { x: number; y: number };
        return [p.x, p.y];
      },
      () => [dragonSegs()[14].x, dragonSegs()[14].y],
    ];
    // 胡同在本地坐标里，乘缩放换成屏幕坐标再点
    const k = h.state.scale as number;
    const layout = h.state.layout as { regions: Array<{ kind: string; x: number; y: number; w: number; h: number }> };
    for (const r of layout.regions) points.push(() => [(r.x + r.w / 2) * k, (r.y + r.h / 2) * k]);
    const walkerGround = h.state.walkerGround as number;
    for (const w of h.state.walkers as Array<{ x: number }>) points.push(() => [w.x * k, (walkerGround - 12) * k]);
    const hits = new Set<string>();
    for (const point of points) {
      const [x, y] = point();
      const target = h.call('targetAt', x, y) as { kind: string; index?: number } | null;
      if (target) hits.add(target.kind === 'region' ? layout.regions[target.index!].kind : target.kind);
      h.fire('pointerdown', x, y);
      h.frame(0.3);
    }
    h.frame(5);
    expect(h.stacks()).toEqual([]);
    // 至少要真的点中这几类，不然上面那串点击什么都没测到
    for (const kind of ['head', 'body', 'pearl', 'door', 'tree', 'prop', 'walker']) expect(hits.has(kind), `没点中 ${kind}`).toBe(true);
  });

  it('拿着龙珠时鼠标移到龙头上，龙珠不再跟过来盖住龙头，龙头点得中', async () => {
    harness = await mount();
    harness.frame(8);
    const h = harness;
    const pearl = () => h.state.pearl as { x: number; y: number };
    const at = { ...pearl() };
    h.fire('pointermove', at.x, at.y);
    h.frame(6); // 龙游到龙珠跟前停住
    expect(h.state.grabbed).toBe(true);
    const head = (h.call('dragonLayout') as { head: { x: number; y: number } }).head;
    h.fire('pointermove', head.x, head.y);
    const before = { ...pearl() };
    h.frame(1);
    expect(Math.hypot(pearl().x - before.x, pearl().y - before.y)).toBeLessThan(1);
    const now = (h.call('dragonLayout') as { head: { x: number; y: number } }).head;
    expect((h.call('targetAt', now.x, now.y) as { kind: string } | null)?.kind).toBe('head');
    expect(h.stacks()).toEqual([]);
  });

  it('可见灯笼全点亮会放一轮烟花；侧边栏后面的灯笼不算数', async () => {
    harness = await mount();
    harness.frame(0.5);
    const visible = harness.call('visibleLanterns') as Array<{ spot: { x: number } }>;
    const all = harness.state.lanterns as unknown[];
    expect(visible.length).toBeGreaterThan(0);
    // 灯笼在本地坐标里；换成屏幕坐标后都在侧边栏右沿（200）之外
    expect(visible.every((l) => l.spot.x * (harness!.state.scale as number) > 200)).toBe(true);
    for (const l of visible) harness.call('clickLantern', all.indexOf(l));
    expect((harness.state.pendingShells as unknown[]).length).toBeGreaterThanOrEqual(9);
    harness.frame(6);
    expect(harness.stacks()).toEqual([]);
  });

  it('每种行人都点一遍：鞭炮、车铃、舞狮这些带额外效果的不抛异常', async () => {
    harness = await mount();
    const { createWalker, WALKER_KINDS } = await import('../people');
    const walkers = harness.state.walkers as unknown[];
    walkers.length = 0;
    for (const kind of WALKER_KINDS) walkers.push(createWalker(kind, 400, 1));
    for (let i = 0; i < walkers.length; i++) harness.call('clickWalker', walkers[i], 400, 700);
    harness.frame(4);
    expect(harness.stacks()).toEqual([]);
  });

  it('同一种人同屏只有一个：跑 600 秒（中间开几次门放人出来），任何时刻每种都不超过一个', async () => {
    harness = await mount();
    const regions = (harness.state.layout as { regions: Array<{ kind: string }> }).regions;
    const doors = regions.map((r, i) => (r.kind === 'door' ? i : -1)).filter((i) => i >= 0);
    for (let k = 0; k < 600; k++) {
      harness.frame(1);
      if (k % 30 === 0 && doors.length > 0) harness.call('clickRegion', doors[k % doors.length], 400, 700);
      const counts = new Map<string, number>();
      for (const w of harness.state.walkers as Array<{ kind: string }>) counts.set(w.kind, (counts.get(w.kind) ?? 0) + 1);
      for (const [kind, n] of counts) expect(n, `${kind} 在第 ${k} 秒有 ${n} 个`).toBe(1);
    }
    expect(harness.stacks()).toEqual([]);
  });

  it('放花的孩子最多一组；点一下就点着，跑完一整轮不抛异常', async () => {
    harness = await mount();
    const groups = harness.state.kidGroups as Array<{ x: number }>;
    expect(groups.length).toBeLessThanOrEqual(1);
    if (groups.length === 1) {
      const { igniteGroup, isSpraying } = await import('../fireworkKids');
      const time = harness.state.time as number;
      // 先拨回一轮的开头（还没点）：挂载时的钟点是随机的，正好喷到尾巴上的话
      // igniteGroup 按设计不打断，1.2s 后已经喷完，测试就偶发失败
      (groups[0] as unknown as { t0: number }).t0 = time;
      igniteGroup(groups[0] as never, time);
      expect(isSpraying(groups[0] as never, time + 1.2)).toBe(true);
    }
    harness.frame(12);
    expect(harness.stacks()).toEqual([]);
  });

  it('每棵树都点两遍（第二遍：柿子掉光、松雪摇空、喜鹊已飞走）', async () => {
    harness = await mount(2560, 1000);
    const trees = (harness.state.layout as { trees: unknown[] }).trees;
    expect(trees.length).toBeGreaterThan(0);
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < trees.length; i++) harness.call('clickTree', i, 500, 800);
      harness.frame(1);
    }
    harness.frame(25);
    expect(harness.stacks()).toEqual([]);
  });

  it('胡同高度随屏幕缩放：860 高的屏幕上屋脊离底边不超过 75px', async () => {
    harness = await mount(1440, 860);
    const roofTop = harness.state.roofTop as number;
    expect(860 - roofTop).toBeLessThanOrEqual(75);
  });

  it('鼠标停在胡同上的控件上才淡出：整行宽的容器、移出窗口、下面换了元素都不算', async () => {
    harness = await mount(1280, 760);
    const doc = (globalThis as Record<string, unknown>).document as Record<string, unknown>;
    // 鼠标下面那个元素：closest 命中自己，宽度可调
    let under: { width: number } | null = { width: 1080 };
    doc.elementFromPoint = () =>
      under && { closest: () => ({ getBoundingClientRect: () => ({ width: under!.width }) }) };
    const alpha = () => harness!.state.hutongAlpha as number;
    const y = 760 - 20;

    // 分页这种占满一整行的容器：鼠标在它左边的空白处
    harness.fire('pointermove', 400, y);
    harness.frame(1);
    expect(alpha()).toBeGreaterThan(0.95);

    // 真正的按钮
    under = { width: 32 };
    harness.fire('pointermove', 400, y);
    harness.frame(1);
    expect(alpha()).toBeLessThan(0.3);

    // 从按钮上移出窗口
    harness.fire('pointerout', 400, y, { relatedTarget: null });
    harness.frame(1);
    expect(alpha()).toBeGreaterThan(0.95);

    // 鼠标不动，下面的按钮没了（翻页、弹窗关掉）
    harness.fire('pointermove', 400, y);
    harness.frame(1);
    expect(alpha()).toBeLessThan(0.3);
    under = null;
    harness.frame(1);
    expect(alpha()).toBeGreaterThan(0.95);
    expect(harness.stacks()).toEqual([]);
  });

  it('窄屏、运行中改窗口尺寸都不抛异常', async () => {
    harness = await mount(640, 480);
    harness.frame(5);
    harness.resize(1920, 1080);
    harness.frame(5);
    harness.resize(900, 600);
    harness.frame(5);
    expect(harness.stacks()).toEqual([]);
  });

  it('首帧时间戳早于 start() 也不出错', async () => {
    harness = await mount(1280, 760, { firstTimestampOffset: -500 });
    harness.frame(1 / 60);
    expect(harness.state.time as number).toBeGreaterThanOrEqual(0);
    harness.frame(3);
    expect(harness.stacks()).toEqual([]);
  });
});
