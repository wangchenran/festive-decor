/**
 * 鼠标落在春节场景的哪个元素上。纯几何、可单测。
 *
 * canvas 始终是 pointer-events: none —— 交互靠 window 上的 pointer 事件自己算命中，
 * 绝不能让这层装饰吃掉页面的点击。所以这里只回答「落在谁身上」。
 */
import type { Vec } from './dragon';

export type HitTarget =
  | { kind: 'pearl' }
  | { kind: 'head' }
  | { kind: 'body'; index: number }
  | { kind: 'lantern'; index: number }
  | null;

export interface LanternBox {
  /** 灯笼中心 */
  x: number;
  y: number;
  /** 半宽、半高（含上下灯檐） */
  rx: number;
  ry: number;
}

export interface HitLayout {
  /**
   * 龙不在场时传 null。head 是龙头的视觉中心：龙头画在第 0 节**前方**，
   * 拿第 0 节当圆心判的话点龙鼻子算不中
   */
  dragon: { segments: Vec[]; radii: number[]; head: Vec; headRadius: number } | null;
  pearl: Vec | null;
  pearlRadius: number;
  lanterns: LanternBox[];
}

/** 龙头的命中半径比画出来的略大：头在动，判得太紧很难点中 */
export const HEAD_SLOP = 12;
const BODY_SLOP = 4;

export function hitTest(layout: HitLayout, x: number, y: number): HitTarget {
  // 顺序即优先级：小而会动的先判
  if (layout.pearl && Math.hypot(x - layout.pearl.x, y - layout.pearl.y) <= layout.pearlRadius + 6) {
    return { kind: 'pearl' };
  }
  const dragon = layout.dragon;
  if (dragon && dragon.segments.length > 0) {
    if (Math.hypot(x - dragon.head.x, y - dragon.head.y) <= dragon.headRadius + HEAD_SLOP) return { kind: 'head' };
    for (let i = 1; i < dragon.segments.length; i++) {
      const seg = dragon.segments[i];
      if (Math.hypot(x - seg.x, y - seg.y) <= dragon.radii[i] + BODY_SLOP) return { kind: 'body', index: i };
    }
  }
  for (let i = 0; i < layout.lanterns.length; i++) {
    const box = layout.lanterns[i];
    // 灯笼是椭圆，按椭圆判：矩形的四个角点上去是空的
    const nx = (x - box.x) / box.rx;
    const ny = (y - box.y) / box.ry;
    if (nx * nx + ny * ny <= 1) return { kind: 'lantern', index: i };
  }
  return null;
}
