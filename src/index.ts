/**
 * festive-decor —— 手绘风格的节日装饰图层。
 *
 * 最省事的用法是在应用根组件里挂一个 `<FestiveDecor />`，它按日期自己决定
 * 挂不挂、挂哪个。要精细控制就分别用下面导出的场景和弹窗装饰。
 */

export { default as FestiveDecor, type FestiveDecorProps } from './FestiveDecor';

// 整屏场景：各自独立可用，不需要 FestiveDecor
export { default as ChristmasScene } from './christmas';
export { default as SpringFestivalScene, type SpringFestivalSceneProps } from './springFestival';
export { type SceneLayerProps } from './SceneLayer';

// 弹窗装饰：挂上之后页面里所有匹配选择器的弹窗都会被装饰
export { default as ModalSnow } from './christmas/ModalSnow';
export { default as ModalEave } from './springFestival/ModalEave';
export { DEFAULT_MODAL_SELECTOR, DEFAULT_SIDER_SELECTOR, type ModalDecorProps } from './types';

// 档期：想自己决定什么时候挂的时候用
export {
  LUNAR_NEW_YEAR_DATES,
  isChristmasSeason,
  isSpringFestivalSeason,
  resolveByDate,
  type ThemeCode,
} from './schedule';

export { useReducedMotion } from './useReducedMotion';
