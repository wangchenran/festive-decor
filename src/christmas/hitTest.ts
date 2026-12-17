/**
 * 鼠标落在场景的哪个元素上。纯几何、可单测。
 *
 * canvas 始终是 pointer-events: none —— 交互靠 window 上的 pointer 事件自己算命中，
 * 绝不能让这层装饰吃掉页面的点击。所以这里只回答「落在谁身上」，
 * 不关心事件本身，也永远不 preventDefault。
 */
export type HitTarget = 'tree' | 'gift' | 'plow' | 'snowman' | 'snow' | null;

export interface HitLayout {
  treeBaseX: number;
  treeBaseY: number;
  treeScale: number;
  /** 树的本地高度（含星星），用于判定树冠的三角范围 */
  treeHeight: number;
  plowX: number;
  plowGroundY: number;
  plowScale: number;
  ballCenterX: number;
  ballRadius: number;
  snowmen: Array<{ x: number; y: number; scale: number }>;
  /** 鼠标那一列的雪面 y */
  snowSurfaceY: number;
}

export function hitTest(layout: HitLayout, x: number, y: number): HitTarget {
  // 顺序即优先级：会动的、在最前面的先判
  const plowScale = layout.plowScale;
  const onBall =
    Math.hypot(x - layout.ballCenterX, y - (layout.plowGroundY - layout.ballRadius)) <=
    layout.ballRadius + 4;
  const onTruck =
    Math.abs(x - layout.plowX) <= 30 * plowScale &&
    y >= layout.plowGroundY - 72 * plowScale &&
    y <= layout.plowGroundY + 8;
  if (onBall || onTruck) return 'plow';

  const treeScale = layout.treeScale;
  if (
    // 左右边界取最外侧礼物盒的边沿：左 -74、右 +79
    x >= layout.treeBaseX - 76 * treeScale &&
    x <= layout.treeBaseX + 81 * treeScale &&
    y >= layout.treeBaseY - 34 * treeScale &&
    y <= layout.treeBaseY + 8 * treeScale
  ) {
    return 'gift';
  }

  // 树冠按三角形收口：底边最宽、越往上越窄，不然树尖上方一大片空白也算点到树
  const span = layout.treeHeight * treeScale;
  const fromTop = layout.treeBaseY - y;
  if (fromTop >= 0 && fromTop <= span) {
    const allowed = Math.max(14 * treeScale, 80 * treeScale * (1 - fromTop / span));
    if (Math.abs(x - layout.treeBaseX) <= allowed) return 'tree';
  }

  for (const snowman of layout.snowmen) {
    if (
      Math.abs(x - snowman.x) <= 22 * snowman.scale &&
      y >= snowman.y - 62 * snowman.scale &&
      y <= snowman.y + 6 * snowman.scale
    ) {
      return 'snowman';
    }
  }

  if (y >= layout.snowSurfaceY - 2) return 'snow';
  return null;
}
