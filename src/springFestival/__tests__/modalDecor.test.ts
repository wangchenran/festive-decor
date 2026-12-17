import { describe, it, expect } from 'vitest';

import { CAT_POSES } from '../cat';
import { BLEED, HANG, RISE, WALL_DIP, type EaveVariant, drawEave, pickVariant } from '../modalDecor';

/**
 * 弹窗宫墙的约束只在页面上表现为「看着不对」，tsc / build 全绿：
 *
 * - 越出画布 → 猫耳朵、檐角、灯笼穗子被切出一道平边（猫抖耳朵时最高，曾经因此被切过）
 * - 伸进弹窗 → 盖住标题或关闭按钮（antd 标题离上沿约 16px）
 *
 * 用一个记录坐标的 ctx 桩把每个图元的点（经 translate/rotate/scale 换算后）收集起来检查。
 */

interface Pt {
  x: number;
  y: number;
}

/** 只实现 drawEave 用到的那部分 2D 接口；变换矩阵 [a b c d e f] 与 canvas 同义 */
function recordingCtx() {
  let m = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  const points: Pt[] = [];
  const add = (x: number, y: number) => points.push({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
  const mul = (n: number[]) => {
    m = [
      m[0] * n[0] + m[2] * n[1],
      m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3],
      m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4],
      m[1] * n[4] + m[3] * n[5] + m[5],
    ];
  };
  const box = (x: number, y: number, rx: number, ry: number) => {
    add(x - rx, y - ry);
    add(x + rx, y - ry);
    add(x - rx, y + ry);
    add(x + rx, y + ry);
  };
  const gradient = () => ({ addColorStop: () => undefined });
  const ctx = {
    save: () => stack.push([...m]),
    restore: () => {
      m = stack.pop() ?? m;
    },
    translate: (x: number, y: number) => mul([1, 0, 0, 1, x, y]),
    scale: (x: number, y: number) => mul([x, 0, 0, y, 0, 0]),
    rotate: (a: number) => mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]),
    beginPath: () => undefined,
    closePath: () => undefined,
    clip: () => undefined,
    fillText: (_t: string, x: number, y: number) => add(x, y),
    fill: () => undefined,
    stroke: () => undefined,
    setLineDash: () => undefined,
    set font(_v: string) {},
    moveTo: add,
    lineTo: add,
    quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => {
      add(cx, cy);
      add(x, y);
    },
    bezierCurveTo: (c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number) => {
      add(c1x, c1y);
      add(c2x, c2y);
      add(x, y);
    },
    arc: (x: number, y: number, r: number) => box(x, y, r, r),
    ellipse: (x: number, y: number, rx: number, ry: number) => box(x, y, rx, ry),
    strokeRect: (x: number, y: number, w: number, h: number) => {
      add(x, y);
      add(x + w, y + h);
    },
    rect: (x: number, y: number, w: number, h: number) => {
      add(x, y);
      add(x + w, y + h);
    },
    fillRect: (x: number, y: number, w: number, h: number) => {
      add(x, y);
      add(x + w, y + h);
    },
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, points };
}

const WIDTHS = [416, 520, 800, 1000]; // antd confirm 416、默认 520，大表单常见 1000
// 覆盖猫抖耳朵、扭头、尾巴摆到两头的时刻
const TIMES = [0, 1.25, 2.4, 3.2, 4.15, 6.1, 7.3, 9.5];

/** 每种姿态 × 两个朝向 × 脊上两头的极端位置 */
function variants(): EaveVariant[] {
  return CAT_POSES.flatMap((pose) =>
    [false, true].flatMap((flip) => [0.2, 0.8].map((at) => ({ pose, flip, at, snowPhase: 3 }))),
  );
}

function draw(width: number, time: number, variant: EaveVariant) {
  const { ctx, points } = recordingCtx();
  drawEave(ctx, width, time, variant);
  return points;
}

describe('春节弹窗宫墙', () => {
  it.each(WIDTHS)('宽 %i：每种猫的姿态、朝向、位置下所有图元都在画布之内', (width) => {
    for (const variant of variants()) {
      for (const time of TIMES) {
        const points = draw(width, time, variant);
        expect(points.length).toBeGreaterThan(100);
        for (const p of points) {
          const where = `${variant.pose} flip=${variant.flip} at=${variant.at} t=${time} (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`;
          expect(p.x, where).toBeGreaterThanOrEqual(0);
          expect(p.x, where).toBeLessThanOrEqual(width + BLEED * 2);
          expect(p.y, where).toBeGreaterThanOrEqual(0);
          expect(p.y, where).toBeLessThanOrEqual(RISE + HANG);
        }
      }
    }
  });

  it.each(WIDTHS)('宽 %i：落在弹窗里的只有压进上沿 WALL_DIP 的墙脚，碰不到标题和关闭按钮', (width) => {
    // antd 标题离上沿约 20px，关闭按钮离左右边 16px 以上
    expect(WALL_DIP).toBeLessThan(16);
    for (const variant of variants()) {
      for (const time of TIMES) {
        const inside = draw(width, time, variant).filter((p) => p.x > BLEED + 6 && p.x < BLEED + width - 6);
        for (const p of inside) {
          expect(p.y, `${variant.pose} t=${time} (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`).toBeLessThanOrEqual(RISE + WALL_DIP + 1);
        }
      }
    }
  });

  it('随机出来的变体：姿态覆盖全部四种，位置不贴到两头', () => {
    let seed = 1;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const v = pickVariant(rng);
      seen.add(v.pose);
      expect(v.at).toBeGreaterThanOrEqual(0.2);
      expect(v.at).toBeLessThanOrEqual(0.8);
    }
    expect([...seen].sort()).toEqual([...CAT_POSES].sort());
  });
});
