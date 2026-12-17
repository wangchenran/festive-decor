import { describe, it, expect } from 'vitest';

import { BLEED, RISE, renderDrape } from '../snowDrape';
import { MAX_FALL, SETTLE_SECONDS, SWEEP_ACTIVE, SWEEP_PERIOD, SnowFx, fxHeight } from '../snowFx';

/**
 * 动态效果的节奏与落点。出问题时页面上只表现为「看着不对」——
 * 雪从半空冒出来、水珠不在冰凌尖上、效果太频繁抢正文的注意力 —— tsc / build 全绿。
 */
const WIDTH = 520;
const HEIGHT = 300;
/** 弹窗下边框（画布坐标），落点压在边框里侧 2px */
const FLOOR = RISE + HEIGHT - 2;
const KEEP_OUT: Array<[number, number]> = [
  [24, 160],
  [WIDTH - 39, WIDTH - 17],
];

function make(seed = 42) {
  const image = renderDrape(WIDTH, 1, seed, KEEP_OUT);
  const fx = new SnowFx({ modalWidth: WIDTH, bottoms: image.bottoms, icicles: image.icicles, seed, modalHeight: HEIGHT });
  return { fx, image };
}

/** 按 60fps 推进若干秒，每帧回调一次 */
function run(fx: SnowFx, seconds: number, each?: () => void) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    fx.step(1 / 60);
    each?.();
  }
}

describe('弹窗积雪的动态效果', () => {
  it('雪落定之前什么都不动', () => {
    const { fx } = make();
    run(fx, SETTLE_SECONDS - 0.05, () => {
      expect(fx.state.crumbs).toHaveLength(0);
      expect(fx.state.sweepX).toBeNull();
      for (const d of fx.state.drops) expect(d.phase).toBe('idle');
    });
  });

  it('时间不会倒流：负的 dt 当 0 处理', () => {
    const { fx } = make();
    run(fx, 1);
    const t = fx.state.time;
    fx.step(-0.5);
    expect(fx.state.time).toBe(t);
  });

  it('落雪从真实的雪底沿抖落，不是从半空冒出来', () => {
    const { fx, image } = make();
    const seen = new Set<object>();
    run(fx, 60, () => {
      for (const c of fx.state.crumbs) {
        if (seen.has(c)) continue;
        seen.add(c);
        // 新生成的那一帧：离它正上方的雪底沿不超过几像素
        const column = Math.round(c.x);
        const nearest = [column - 6, column, column + 6]
          .map((x) => image.bottoms[x])
          .filter(Number.isFinite);
        expect(nearest.length).toBeGreaterThan(0);
        expect(Math.min(...nearest.map((b) => Math.abs(c.y - b)))).toBeLessThan(6);
      }
    });
    expect(seen.size).toBeGreaterThan(20);
  });

  it('落雪只往下落，一路落到弹窗下边框上崩开', () => {
    const { fx } = make();
    const firstY = new Map<object, number>();
    let puffs = 0;
    run(fx, 30, () => {
      for (const c of fx.state.crumbs) {
        if (!firstY.has(c)) firstY.set(c, c.y);
        expect(c.y).toBeGreaterThanOrEqual(firstY.get(c)! - 0.01);
        expect(c.y).toBeLessThan(FLOOR);
      }
      // 雪沫只在下边框附近，且不会穿过边框往下掉
      for (const p of fx.state.puffs) {
        expect(p.y).toBeLessThanOrEqual(FLOOR);
        expect(p.y).toBeGreaterThan(FLOOR - 20);
      }
      puffs = Math.max(puffs, fx.state.puffs.length);
    });
    expect(puffs).toBeGreaterThan(0);
  });

  it('落雪是偶尔一撮，不是一直在下（一分钟 4~10 撮）', () => {
    const { fx } = make();
    let bursts = 0;
    let previous = 0;
    run(fx, 60, () => {
      // 数量突增即一撮新雪
      if (fx.state.crumbs.length > previous + 3) bursts++;
      previous = fx.state.crumbs.length;
    });
    expect(bursts).toBeGreaterThanOrEqual(4);
    expect(bursts).toBeLessThanOrEqual(10);
  });

  it('水珠凝在冰凌尖上，长满后才落下', () => {
    const { fx } = make();
    run(fx, 40, () => {
      for (const d of fx.state.drops) {
        const tip = d.icicle.y0 + d.icicle.length;
        if (d.phase === 'grow') {
          expect(d.x).toBeCloseTo(d.icicle.cx, 6);
          expect(d.y).toBeGreaterThanOrEqual(tip);
          expect(d.y - tip).toBeLessThan(d.rMax * 1.2);
        }
        if (d.phase === 'fall') expect(d.y).toBeGreaterThan(tip);
      }
    });
  });

  it('每根冰凌各滴各的，一分钟里每根滴 1~4 滴', () => {
    const { fx } = make();
    const falls = new Map<object, number>();
    const wasFalling = new Map<object, boolean>();
    run(fx, 60, () => {
      for (const d of fx.state.drops) {
        const falling = d.phase === 'fall';
        if (falling && !wasFalling.get(d)) falls.set(d, (falls.get(d) ?? 0) + 1);
        wasFalling.set(d, falling);
      }
    });
    expect(fx.state.drops.length).toBeGreaterThan(2);
    for (const d of fx.state.drops) {
      const n = falls.get(d) ?? 0;
      expect(n, `cx=${d.icicle.cx}`).toBeGreaterThanOrEqual(1);
      expect(n, `cx=${d.icicle.cx}`).toBeLessThanOrEqual(4);
    }
  });

  it.each([1, 7, 42, 99, 2024])('种子 %i：同一簇的冰凌不同时滴水', (seed) => {
    const { fx } = make(seed);
    const clusters = new Set(fx.state.drops.map((d) => d.icicle.cluster));
    // 这批种子里要有多根一簇的情况，否则这条测试什么都没测到
    expect(clusters.size).toBeLessThan(fx.state.drops.length);
    run(fx, 120, () => {
      const busy = new Map<number, number>();
      for (const d of fx.state.drops) {
        if (d.phase !== 'idle') busy.set(d.icicle.cluster, (busy.get(d.icicle.cluster) ?? 0) + 1);
      }
      for (const n of busy.values()) expect(n).toBeLessThanOrEqual(1);
    });
  });

  it('弹窗内的水珠一路落到弹窗下边框上溅开，不会掉出弹窗', () => {
    const { fx } = make();
    let splashedInside = 0;
    run(fx, 40, () => {
      for (const d of fx.state.drops) {
        const inside = d.icicle.cx > BLEED && d.icicle.cx < BLEED + WIDTH;
        if (inside && d.phase === 'fall') expect(d.y).toBeLessThan(FLOOR);
        if (inside && d.phase === 'splash') {
          if (d.t === 1 / 60) splashedInside++;
          expect(d.y).toBe(FLOOR);
          for (const dot of d.splash) expect(dot.y).toBeLessThanOrEqual(FLOOR);
        }
      }
    });
    expect(splashedInside).toBeGreaterThan(0);
  });

  it('弹窗变高后落点跟着移到新的下边框', () => {
    const { fx } = make();
    fx.setModalHeight(HEIGHT + 200);
    let splashed = 0;
    run(fx, 40, () => {
      for (const d of fx.state.drops) {
        if (d.phase === 'splash' && Number.isFinite(d.floorY)) {
          expect(d.y).toBe(FLOOR + 200);
          splashed++;
        }
      }
    });
    expect(splashed).toBeGreaterThan(0);
  });

  it('画布高度盖住下边框，超高弹窗按上限截住', () => {
    expect(fxHeight(HEIGHT)).toBeGreaterThan(FLOOR);
    expect(fxHeight(MAX_FALL * 3)).toBe(fxHeight(MAX_FALL));
    // 很矮的弹窗也要给檐角水珠留出往下掉的空间
    expect(fxHeight(10)).toBeGreaterThan(RISE + 10);
  });

  it('阳光只在每个周期里扫一小段时间，且从左往右扫', () => {
    const { fx } = make();
    run(fx, SETTLE_SECONDS);
    let activeFrames = 0;
    let frames = 0;
    let lastX: number | null = null;
    run(fx, SWEEP_PERIOD * 3, () => {
      frames++;
      const x = fx.state.sweepX;
      if (x !== null) {
        activeFrames++;
        if (lastX !== null) expect(x).toBeGreaterThanOrEqual(lastX - 0.01);
      }
      lastX = x;
    });
    expect(activeFrames / frames).toBeCloseTo(SWEEP_ACTIVE / SWEEP_PERIOD, 1);
  });
});
