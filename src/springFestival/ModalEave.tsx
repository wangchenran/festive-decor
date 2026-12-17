import React, { useEffect } from 'react';

import { DEFAULT_MODAL_SELECTOR, type ModalDecorProps } from '../types';
import { BLEED, HANG, RISE, type EaveVariant, drawEave, pickVariant } from './modalDecor';

/**
 * 春节主题：给所有弹窗的上沿立一截积雪的故宫宫墙（朱红墙身、黄琉璃瓦墙帽），
 * 墙头上待着一只橘猫，墙帽两端挂灯笼。画法见 `modalDecor.ts`，猫见 `cat.ts`。
 *
 * 弹窗每次打开都重新随机猫的姿态、位置、朝向和积雪的起伏。`destroyOnClose=false`
 * 的弹窗关闭后 DOM 还在，只在宽度变化时重抽的话，这类弹窗每次打开都是同一只猫。
 *
 * 发现弹窗、探出弹窗边界的做法与圣诞主题的 `ModalSnow` 相同：MutationObserver 找
 * 目标选择器，挂一张负偏移的 canvas（前提见 {@link DEFAULT_MODAL_SELECTOR}）。
 * 静态方法调出来的 confirm/info 弹窗也能盖到。
 *
 * 每个弹窗一张 canvas，每帧整张重画：猫的动作、灯笼摆动都在同一张上，
 * 墙和瓦只有几百个图元，重画的开销可以忽略。没有打开着的弹窗时动画循环停下。
 * 减少动态效果的偏好下只画一帧静止画面。
 */

const MARK = 'data-theme-eave';
const SETTLE_CLASS = 'theme-eave-settle';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/** 打开弹窗时宫墙从上方轻轻落下 */
const CSS = `
@keyframes theme-eave-settle {
  0% { opacity: 0; transform: translateY(-12px); }
  100% { opacity: 1; transform: none; }
}
.${SETTLE_CLASS} {
  animation: theme-eave-settle 0.45s cubic-bezier(0.3, 0.7, 0.4, 1) both;
}
@media ${REDUCED_MOTION} {
  .${SETTLE_CLASS} { animation: none; }
}
`;

interface Attached {
  content: HTMLElement;
  canvas: HTMLCanvasElement;
  observer: ResizeObserver;
  /** 当前这次打开的弹窗宽度；关闭后置 0 */
  width: number;
  variant: EaveVariant;
  /** 这次打开的时刻（performance.now 的秒），猫的动作从这里起算 */
  openedAt: number;
}

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches;
}

function paint(record: Attached, now: number): void {
  const ctx = record.canvas.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, record.width + BLEED * 2, RISE + HANG);
  drawEave(ctx, record.width, now - record.openedAt, record.variant);
}

function open(record: Attached, width: number): void {
  record.width = width;
  record.variant = pickVariant();
  record.openedAt = performance.now() / 1000;
  const dpr = window.devicePixelRatio || 1;
  const cssWidth = width + BLEED * 2;
  const cssHeight = RISE + HANG;
  const { canvas } = record;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  canvas.style.display = '';
  // 重播落定动画：先摘掉类名、强制一次回流，再加回去，否则同一个元素不会重播
  canvas.classList.remove(SETTLE_CLASS);
  void canvas.offsetWidth;
  canvas.classList.add(SETTLE_CLASS);
  paint(record, record.openedAt);
}

function attach(content: HTMLElement, onChange: () => void): Attached {
  const canvas = document.createElement('canvas');
  canvas.setAttribute(MARK, '');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute',
    top: `-${RISE}px`,
    left: `-${BLEED}px`,
    pointerEvents: 'none',
    zIndex: '1',
  });
  content.appendChild(canvas);
  const record: Attached = {
    content,
    canvas,
    width: 0,
    variant: pickVariant(),
    openedAt: 0,
    // offsetWidth 不受 transform 影响，antd 打开弹窗时的缩放动画不会触发重画
    observer: new ResizeObserver(() => {
      const width = content.offsetWidth;
      if (width === 0) {
        // destroyOnClose=false 的弹窗关闭后 DOM 还在，宽度变成 0
        record.width = 0;
        canvas.style.display = 'none';
      } else if (width !== record.width) {
        open(record, width);
      }
      onChange();
    }),
  };
  record.observer.observe(content);
  if (content.offsetWidth > 0) open(record, content.offsetWidth);
  return record;
}

const ModalEave: React.FC<ModalDecorProps> = ({ selector = DEFAULT_MODAL_SELECTOR }) => {
  useEffect(() => {
    const attached = new Map<HTMLElement, Attached>();
    const animate = !reducedMotion();
    let scanScheduled = 0;
    let frame = 0;

    // 所有弹窗共用一条动画循环；没有打开着的弹窗时停下，不空转
    const tick = (ts: number) => {
      let active = false;
      for (const record of attached.values()) {
        if (!record.width) continue;
        active = true;
        paint(record, ts / 1000);
      }
      frame = active ? requestAnimationFrame(tick) : 0;
    };
    const ensureLoop = () => {
      if (animate && !frame && [...attached.values()].some((r) => r.width)) frame = requestAnimationFrame(tick);
    };

    const sync = () => {
      scanScheduled = 0;
      document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
        if (!attached.has(el)) attached.set(el, attach(el, ensureLoop));
      });
      for (const [el, record] of attached) {
        if (!el.isConnected) {
          record.observer.disconnect();
          attached.delete(el);
        }
      }
      ensureLoop();
    };

    // 页面里 DOM 变动可能很频繁（长表格、富交互组件），按帧合并，一帧最多扫一次
    const mutations = new MutationObserver(() => {
      if (!scanScheduled) scanScheduled = requestAnimationFrame(sync);
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    sync();

    return () => {
      mutations.disconnect();
      if (scanScheduled) cancelAnimationFrame(scanScheduled);
      if (frame) cancelAnimationFrame(frame);
      // 切走主题时把宫墙全部撤掉，已打开的弹窗不留残片
      for (const record of attached.values()) {
        record.observer.disconnect();
        record.canvas.remove();
      }
      attached.clear();
    };
  }, [selector]);

  return <style>{CSS}</style>;
};

export default ModalEave;
