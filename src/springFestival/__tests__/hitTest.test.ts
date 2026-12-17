import { describe, it, expect } from 'vitest';

import { hitTest, type HitLayout } from '../hitTest';

const base: HitLayout = {
  dragon: {
    segments: [
      { x: 100, y: 100 },
      { x: 90, y: 100 },
      { x: 80, y: 100 },
    ],
    radii: [12, 14, 10],
    head: { x: 114, y: 100 },
    headRadius: 22,
  },
  pearl: { x: 180, y: 100 },
  pearlRadius: 9,
  lanterns: [{ x: 300, y: 300, rx: 8, ry: 10 }],
};

describe('春节场景命中判定', () => {
  it('绣球、龙头、龙身、灯笼各自命中', () => {
    expect(hitTest(base, 182, 102)).toEqual({ kind: 'pearl' });
    // 龙鼻子在第 0 节前面 30 多像素，按龙头视觉中心判才点得中
    expect(hitTest(base, 140, 100)).toEqual({ kind: 'head' });
    expect(hitTest(base, 72, 108)).toEqual({ kind: 'body', index: 2 });
    expect(hitTest(base, 300, 309)).toEqual({ kind: 'lantern', index: 0 });
  });

  it('灯笼按椭圆判：外接矩形的角上不算', () => {
    expect(hitTest(base, 307, 309)).toBeNull();
  });

  it('龙不在场时空白处什么都不命中', () => {
    expect(hitTest({ ...base, dragon: null, pearl: null }, 100, 100)).toBeNull();
  });
});
