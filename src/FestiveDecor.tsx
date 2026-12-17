import React, { useEffect, useState } from 'react';

import ChristmasScene from './christmas';
import ModalSnow from './christmas/ModalSnow';
import SpringFestivalScene from './springFestival';
import ModalEave from './springFestival/ModalEave';
import { type ThemeCode, resolveByDate } from './schedule';
import { DEFAULT_MODAL_SELECTOR, DEFAULT_SIDER_SELECTOR } from './types';
import { useReducedMotion } from './useReducedMotion';

/** 跨过档期边界（页面开着不动过了零点）靠这个间隔被发现，不必刷新页面 */
const RECHECK_INTERVAL_MS = 30 * 60 * 1000;

export interface FestiveDecorProps {
  /**
   * 挂哪个主题：
   * - 不传或 `'auto'` —— 按今天的日期自动判断，不在任何档期内就什么都不挂
   * - `'christmas'` / `'spring_festival'` —— 不看日期，直接挂指定的那个
   * - `null` —— 全部关掉
   */
  theme?: ThemeCode | 'auto' | null;
  /** 要装饰的弹窗选择器，默认 Ant Design 的 `.ant-modal-content`，详见 {@link DEFAULT_MODAL_SELECTOR} */
  modalSelector?: string;
  /** 侧边栏选择器，春节的胡同不会画到它上面，详见 {@link DEFAULT_SIDER_SELECTOR} */
  siderSelector?: string;
  /** 整屏场景的叠放层级，默认 100 */
  zIndex?: number;
}

/**
 * 一行接上全套节日装饰：整屏场景 + 弹窗装饰。
 *
 * **「减少动态效果」只拦会动的那部分**：
 * 整屏场景是动画，命中这个系统设置时整个不渲染（不能渲染一帧静止画面 —— 场景本身
 * 就是动画，冻在第一帧的表现是「元素都在但不动」，看着完全像坏了）；
 * 弹窗装饰的静态图形照常显示，只是里面的动效停掉。
 * 显式传了 `theme` 时连场景一起放 —— 那是调用方明确要这个装饰。
 *
 * 只要其中一部分的话，把子组件单独拿去用：
 * ```tsx
 * import { ChristmasScene, ModalSnow } from '@wangchenran/festive-decor';
 * ```
 */
const FestiveDecor: React.FC<FestiveDecorProps> = ({
  theme = 'auto',
  modalSelector = DEFAULT_MODAL_SELECTOR,
  siderSelector = DEFAULT_SIDER_SELECTOR,
  zIndex,
}) => {
  const auto = theme === 'auto';
  const [scheduled, setScheduled] = useState<ThemeCode | null>(() => (auto ? resolveByDate() : null));
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!auto) return;
    setScheduled(resolveByDate());
    const timer = window.setInterval(() => setScheduled(resolveByDate()), RECHECK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [auto]);

  const active = auto ? scheduled : theme;
  if (!active) return null;

  const playScene = !reducedMotion || !auto;
  const christmas = active === 'christmas';
  const ModalDecor = christmas ? ModalSnow : ModalEave;

  return (
    <>
      {/* key 用主题名：切换时让旧场景彻底卸载（它要清掉 rAF 和事件监听），而不是复用实例 */}
      {playScene &&
        (christmas ? (
          <ChristmasScene key={active} zIndex={zIndex} />
        ) : (
          <SpringFestivalScene key={active} zIndex={zIndex} siderSelector={siderSelector} />
        ))}
      <ModalDecor key={`${active}-modal`} selector={modalSelector} />
    </>
  );
};

export default FestiveDecor;
