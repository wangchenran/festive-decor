import { describe, it, expect } from 'vitest';

import { hitTest, type HitLayout } from '../hitTest';

const layout: HitLayout = {
  treeBaseX: 1100,
  treeBaseY: 700,
  treeScale: 1,
  treeHeight: 196,
  plowX: 400,
  plowGroundY: 696,
  plowScale: 1,
  ballCenterX: 450,
  ballRadius: 16,
  snowmen: [
    { x: 200, y: 686, scale: 1 },
    { x: 700, y: 688, scale: 0.6 },
  ],
  snowSurfaceY: 690,
};

describe('hitTest', () => {
  it('车身与雪球都算点到铲车', () => {
    expect(hitTest(layout, 400, 660)).toBe('plow');
    expect(hitTest(layout, 450, 682)).toBe('plow');
  });

  it('树脚下的礼物堆优先于树冠', () => {
    expect(hitTest(layout, 1100, 685)).toBe('gift');
    expect(hitTest(layout, 1100, 600)).toBe('tree');
  });

  it('树冠按三角形收口，树尖两侧的空白不算点到树', () => {
    // 靠近树尖的高度上，左右 50px 已经在树外
    expect(hitTest(layout, 1100, 540)).toBe('tree');
    expect(hitTest(layout, 1050, 540)).toBe(null);
    // 底部附近宽度足够
    expect(hitTest(layout, 1150, 660)).toBe('tree');
  });

  it('雪人按各自缩放判定范围', () => {
    expect(hitTest(layout, 200, 650)).toBe('snowman');
    expect(hitTest(layout, 700, 660)).toBe('snowman');
    // 小雪人范围更窄，偏 18px 就不该命中
    expect(hitTest(layout, 722, 660)).not.toBe('snowman');
  });

  it('雪面以下算点到雪地，雪面以上的空白不算', () => {
    expect(hitTest(layout, 900, 700)).toBe('snow');
    expect(hitTest(layout, 900, 400)).toBe(null);
  });
});
