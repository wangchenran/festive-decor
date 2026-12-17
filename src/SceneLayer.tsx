import React, { useEffect, useRef } from 'react';

/** 场景渲染器只需要能起停，具体画什么由各节日自己实现 */
export interface SceneRendererLike {
  start(): void;
  stop(): void;
}

export interface SceneLayerProps {
  /**
   * 叠放层级。默认 100：盖在页面内容之上，又在多数 UI 库的弹层之下
   * （antd 的 Modal/Drawer 从 1000 起），否则雪和烟花会飘在弹窗前面。
   * 自家层级体系不同的话改这个值。
   */
  zIndex?: number;
}

interface Props extends SceneLayerProps {
  create: (canvas: HTMLCanvasElement) => SceneRendererLike;
}

/**
 * 整屏 canvas 覆盖层，两个节日场景共用。
 *
 * - `pointer-events: none`：整屏覆盖但不吃任何点击，页面交互照常。
 *   场景内部的点击互动靠场景自己在 window 上监听，不依赖这张 canvas 收事件
 * - `aria-hidden`：纯装饰，不进辅助技术的朗读
 */
const SceneLayer: React.FC<Props> = ({ create, zIndex = 100 }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // create 每次渲染都是新函数，放进依赖会让场景反复重建，用 ref 固定住
  const createRef = useRef(create);
  createRef.current = create;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let scene: SceneRendererLike;
    try {
      scene = createRef.current(canvas);
      scene.start();
    } catch (error) {
      // 拿不到 2D context 这类情况下场景会抛异常。装饰不是功能，
      // 不能让它把调用方的页面一起带崩（异常冒进 effect 会炸掉整棵组件树）
      console.warn('[festive-decor] 场景启动失败，已跳过装饰', error);
      return;
    }
    return () => scene.stop();
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex,
      }}
    />
  );
};

export default SceneLayer;
