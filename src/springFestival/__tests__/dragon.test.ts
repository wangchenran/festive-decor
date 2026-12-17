import { describe, it, expect } from 'vitest';

import { SEGMENT_COUNT, SEGMENT_SPACING, createDragon, followChain, segmentRadius, steer, wrapAngle } from '../dragon';

describe('龙的运动学', () => {
  it('身体每一节与前一节保持固定间距，急转弯也不挤成一团', () => {
    const dragon = createDragon(100, 100, 0);
    // 绕着一个点打转 10 秒：龙头一直在转向，身体最容易在这时候压缩
    for (let i = 0; i < 600; i++) steer(dragon, { x: 160, y: 100 }, 1 / 60, { maxSpeed: 120, turnRate: 2.4 });
    for (let i = 1; i < SEGMENT_COUNT; i++) {
      const a = dragon.segments[i - 1];
      const b = dragon.segments[i];
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(SEGMENT_SPACING, 5);
    }
  });

  it('目标在身后时绕大弧掉头，不是原地翻面', () => {
    const dragon = createDragon(300, 300, 0);
    const before = dragon.heading;
    steer(dragon, { x: 0, y: 300 }, 1 / 60, { maxSpeed: 120, turnRate: 2.4 });
    // 一帧最多转 turnRate * dt
    expect(Math.abs(wrapAngle(dragon.heading - before))).toBeLessThanOrEqual(2.4 / 60 + 1e-9);
  });

  it('追上目标后不停下：保留最低速度绕着它转（龙戏珠）', () => {
    const dragon = createDragon(100, 100, 0);
    for (let i = 0; i < 600; i++) steer(dragon, { x: 120, y: 100 }, 1 / 60, { maxSpeed: 120, turnRate: 2.4 });
    expect(dragon.speed).toBeGreaterThan(20);
  });

  it('两节重合时也能拉开，不产生 NaN', () => {
    const segments = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ];
    followChain(segments, 10);
    for (const s of segments) {
      expect(Number.isFinite(s.x)).toBe(true);
      expect(Number.isFinite(s.y)).toBe(true);
    }
  });

  it('身体从颈部到尾巴收尖，尾巴不会细到看不见', () => {
    expect(segmentRadius(4)).toBeGreaterThan(segmentRadius(SEGMENT_COUNT - 1));
    expect(segmentRadius(0)).toBeLessThan(segmentRadius(4)); // 颈部略细
    expect(segmentRadius(SEGMENT_COUNT - 1)).toBeGreaterThanOrEqual(2.2);
  });

  it('wrapAngle 落在 [-π, π]', () => {
    for (const a of [0, 7, -7, Math.PI * 3, -Math.PI * 5.5]) {
      const r = wrapAngle(a);
      expect(r).toBeGreaterThanOrEqual(-Math.PI);
      expect(r).toBeLessThanOrEqual(Math.PI);
      expect(Math.cos(r)).toBeCloseTo(Math.cos(a), 9);
    }
  });

  it('给了 hold 时游到目标跟前就停住，不再绕着它打转', () => {
    const dragon = createDragon(0, 100, 0);
    const target = { x: 300, y: 160 };
    for (let i = 0; i < 600; i++) steer(dragon, target, 1 / 60, { maxSpeed: 120, turnRate: 2.4, hold: 24 });
    const heading = dragon.heading;
    const head = { ...dragon.segments[0] };
    for (let i = 0; i < 120; i++) steer(dragon, target, 1 / 60, { maxSpeed: 120, turnRate: 2.4, hold: 24 });
    expect(Math.abs(wrapAngle(dragon.heading - heading))).toBeLessThan(0.05);
    expect(Math.hypot(dragon.segments[0].x - head.x, dragon.segments[0].y - head.y)).toBeLessThan(2);
    expect(Math.hypot(target.x - dragon.segments[0].x, target.y - dragon.segments[0].y)).toBeLessThan(40);
  });

  it('hold 时目标在身后也能掉头回来停住', () => {
    const dragon = createDragon(300, 100, 0);
    const target = { x: 280, y: 100 };
    for (let i = 0; i < 900; i++) steer(dragon, target, 1 / 60, { maxSpeed: 120, turnRate: 2.4, hold: 24 });
    expect(dragon.speed).toBeLessThan(5);
    expect(Math.hypot(target.x - dragon.segments[0].x, target.y - dragon.segments[0].y)).toBeLessThan(40);
  });
});
