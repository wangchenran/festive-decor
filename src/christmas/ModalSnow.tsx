import React, { useEffect } from 'react';

import { DEFAULT_MODAL_SELECTOR, type ModalDecorProps } from '../types';
import { BLEED, DRAPE_HEIGHT, RISE, renderDrape } from './snowDrape';
import { SETTLE_SECONDS, SnowFx, fxHeight } from './snowFx';
import { paintFx } from './snowFxPainter';

/**
 * 给所有弹窗的上沿盖一层积雪，外加四种动态：开窗时雪落定、檐口落雪、冰凌滴水、
 * 阳光掠过雪面。形状与光照见 `snowDrape.ts`，动态的模拟见 `snowFx.ts`。
 *
 * 每个弹窗挂两张 canvas：
 * - 积雪位图：按弹窗**实际宽度**渲染一次，之后不再动
 * - 动态层：同一个原点，往下一直开到弹窗下边框（落雪和水珠砸在那里），每帧重画。
 *   弹窗高度会变（切 Tab、异步加载），变了只改这张画布的高度，不重新生成雪形
 *
 * 弹窗每次打开都换一个种子重新生成雪形和冰凌。`destroyOnClose=false` 的弹窗
 * 关闭后 DOM 还在，早先只在宽度变化时重画，于是这类弹窗每次打开雪都一模一样。
 *
 * 用 MutationObserver 发现弹窗，而不是包一层渲染函数：后者要改工程里每一个弹窗的
 * 调用处，而 antd 的 confirm/info 这类静态方法调出来的弹窗根本没有调用处可改。
 *
 * 能探出弹窗之外的前提见 {@link DEFAULT_MODAL_SELECTOR} 的说明。
 */

const MARK = 'data-theme-snow';
const SETTLE_CLASS = 'theme-snow-settle';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * 雪落定：从上方轻轻落下，略微压过头再回弹 —— 像一团有分量的雪拍在檐上。
 * 只在打开那一下，之后静止。
 */
const CSS = `
@keyframes theme-snow-settle {
  0% { opacity: 0; transform: translateY(-16px) scaleY(1.06); }
  55% { opacity: 1; transform: translateY(2px) scaleY(0.96); }
  100% { opacity: 1; transform: none; }
}
.${SETTLE_CLASS} {
  transform-origin: 50% ${RISE}px;
  animation: theme-snow-settle ${SETTLE_SECONDS}s cubic-bezier(0.3, 0.7, 0.4, 1) both;
}
@media ${REDUCED_MOTION} {
  .${SETTLE_CLASS} { animation: none; }
}
`;

interface Attached {
  content: HTMLElement;
  snow: HTMLCanvasElement;
  fxCanvas: HTMLCanvasElement;
  observer: ResizeObserver;
  /** 当前这次打开的雪形宽度；关闭后置 0，下次打开重新生成 */
  width: number;
  /** 动态层当前按哪个弹窗高度开的画布 */
  height: number;
  fx: SnowFx | null;
}

/**
 * 标题文字与关闭按钮的横向范围（弹窗坐标，未缩放）。冰凌要避开它们的正上方。
 *
 * 标题量的是**文字本身**（Range 的包围盒），不是标题元素：后者是块级元素，宽度占满整行，
 * 量它的话整条上沿都算禁区，一根冰凌也挂不了。
 *
 * getBoundingClientRect 会把 antd 打开动画的 scale 算进去，所以按 offsetWidth 换算回来。
 */
function measureKeepOut(content: HTMLElement): Array<[number, number]> {
  const base = content.getBoundingClientRect();
  const scale = base.width / (content.offsetWidth || 1) || 1;
  const spans: Array<[number, number]> = [];
  const add = (rect: DOMRect) => {
    if (rect.width <= 0) return;
    if ((rect.top - base.top) / scale > 60) return; // 只管上沿附近的
    spans.push([(rect.left - base.left) / scale, (rect.right - base.left) / scale]);
  };
  content
    .querySelectorAll<HTMLElement>('.ant-modal-close, .ant-modal-confirm-body > .anticon')
    .forEach((el) => add(el.getBoundingClientRect()));
  content.querySelectorAll<HTMLElement>('.ant-modal-title, .ant-modal-confirm-title').forEach((el) => {
    // 逐个文字节点量，不对整个标题 selectNodeContents：标题里套了块级元素时
    //（比如标题右侧放了操作按钮的 flex 容器），后者量出来是整行宽度，中间一根冰凌都挂不了
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      // 裁到父元素的可见区域：省略号截断的长标题，Range 量的是完整文字的宽度
      const clip = node.parentElement?.getBoundingClientRect();
      for (const rect of range.getClientRects()) {
        if (!clip) {
          add(rect);
          continue;
        }
        const left = Math.max(rect.left, clip.left);
        const right = Math.min(rect.right, clip.right);
        if (right > left) add(new DOMRect(left, rect.top, right - left, rect.height));
      }
    }
    // 标题里的按钮和图标（如复制链接）同样要避开
    el.querySelectorAll<HTMLElement>('button, a, .anticon').forEach((btn) => add(btn.getBoundingClientRect()));
  });
  return spans;
}

function makeCanvas(zIndex: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.setAttribute(MARK, '');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute',
    top: `-${RISE}px`,
    left: `-${BLEED}px`,
    pointerEvents: 'none',
    zIndex,
  });
  return canvas;
}
function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches;
}

/** 弹窗这次打开：换种子、渲染积雪、重播落定动画、起动态层 */
function open(record: Attached, width: number): void {
  record.width = width;
  const seed = Math.floor(Math.random() * 2 ** 31);
  const dpr = window.devicePixelRatio || 1;
  const cssWidth = width + BLEED * 2;
  const image = renderDrape(width, dpr, seed, measureKeepOut(record.content));

  const { snow, fxCanvas } = record;
  snow.width = image.pixelWidth;
  snow.height = image.pixelHeight;
  snow.style.width = `${cssWidth}px`;
  snow.style.height = `${DRAPE_HEIGHT}px`;
  const ctx = snow.getContext('2d');
  if (!ctx) return;
  // 经 createImageData 拷一遍，而不是 new ImageData(image.data, …)：后者要求底层是
  // ArrayBuffer（TS 把 Uint8ClampedArray 默认推成 ArrayBufferLike，过不了编译）
  const target = ctx.createImageData(image.pixelWidth, image.pixelHeight);
  target.data.set(image.data);
  ctx.putImageData(target, 0, 0);

  // 重播落定动画：先摘掉类名、强制一次回流，再加回去，否则同一个元素不会重播
  snow.classList.remove(SETTLE_CLASS);
  void snow.offsetWidth;
  snow.classList.add(SETTLE_CLASS);

  if (reducedMotion()) {
    record.fx = null;
    fxCanvas.style.display = 'none';
    return;
  }
  fxCanvas.style.display = '';
  fxCanvas.width = Math.round(cssWidth * dpr);
  fxCanvas.style.width = `${cssWidth}px`;
  const height = record.content.offsetHeight;
  record.fx = new SnowFx({ modalWidth: width, bottoms: image.bottoms, icicles: image.icicles, seed, modalHeight: height });
  resizeFx(record, height);
}

/** 弹窗变高变矮：动态层画布跟着改高，落点跟着改到新的下边框 */
function resizeFx(record: Attached, height: number): void {
  record.height = height;
  if (!record.fx) return;
  record.fx.setModalHeight(height);
  const dpr = window.devicePixelRatio || 1;
  const cssHeight = fxHeight(height);
  record.fxCanvas.height = Math.round(cssHeight * dpr);
  record.fxCanvas.style.height = `${cssHeight}px`;
}

/** 弹窗关闭（destroyOnClose=false 时 DOM 还在、宽度变成 0）：停掉动态，下次打开重新生成 */
function close(record: Attached): void {
  record.width = 0;
  record.fx = null;
  const ctx = record.fxCanvas.getContext('2d');
  ctx?.clearRect(0, 0, record.fxCanvas.width, record.fxCanvas.height);
}

function attach(content: HTMLElement, onChange: () => void): Attached {
  const snow = makeCanvas('1');
  // 动态层在积雪之上：落雪、水珠要盖在雪的下沿上，阳光也要叠在雪面上
  const fxCanvas = makeCanvas('2');
  content.appendChild(snow);
  content.appendChild(fxCanvas);

  const record: Attached = {
    content,
    snow,
    fxCanvas,
    width: 0,
    height: 0,
    fx: null,
    // 读 offsetWidth 而不是 contentRect：后者不含 padding，而雪要盖满整个盒子。
    // 两者都不受 transform 影响，antd 打开弹窗时的缩放动画不会触发重画
    observer: new ResizeObserver(() => {
      const width = content.offsetWidth;
      if (width === 0) close(record);
      else if (width !== record.width) open(record, width);
      else if (content.offsetHeight !== record.height) resizeFx(record, content.offsetHeight);
      onChange();
    }),
  };
  record.observer.observe(content);
  if (content.offsetWidth > 0) open(record, content.offsetWidth);
  return record;
}

const ModalSnow: React.FC<ModalDecorProps> = ({ selector = DEFAULT_MODAL_SELECTOR }) => {
  useEffect(() => {
    const attached = new Map<HTMLElement, Attached>();
    let scanScheduled = 0;
    let frame = 0;
    let last = 0;

    // 所有弹窗共用一条动画循环；没有正在显示的弹窗时停下，不空转
    const tick = (ts: number) => {
      const dt = last ? (ts - last) / 1000 : 0;
      last = ts;
      let active = false;
      for (const record of attached.values()) {
        if (!record.fx) continue;
        active = true;
        record.fx.step(dt);
        const ctx = record.fxCanvas.getContext('2d');
        if (ctx) {
          const dpr = window.devicePixelRatio || 1;
          paintFx(ctx, record.fx.state, record.snow, record.width + BLEED * 2, dpr);
        }
      }
      frame = active ? requestAnimationFrame(tick) : 0;
      if (!active) last = 0;
    };
    const ensureLoop = () => {
      if (!frame && [...attached.values()].some((r) => r.fx)) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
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
      // 切走主题时把雪全部撤掉，已打开的弹窗不留残片
      for (const record of attached.values()) {
        record.observer.disconnect();
        record.snow.remove();
        record.fxCanvas.remove();
      }
      attached.clear();
    };
  }, [selector]);

  return <style>{CSS}</style>;
};

export default ModalSnow;
