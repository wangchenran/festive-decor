import React from 'react';

import SceneLayer, { type SceneLayerProps } from '../SceneLayer';
import { DEFAULT_SIDER_SELECTOR } from '../types';
import { SpringFestivalScene as Renderer } from './scene';

export interface SpringFestivalSceneProps extends SceneLayerProps {
  /**
   * 侧边栏的选择器，胡同不会画到它上面。默认认 Ant Design 的侧边栏，
   * 找不到就当没有侧边栏、胡同铺满整屏。详见 {@link DEFAULT_SIDER_SELECTOR}
   */
  siderSelector?: string;
}

/**
 * 春节装饰场景：底部一条腊月雪后的老北京胡同（门楼、春联、石狮、灯笼、
 * 墙后的梅树柿子树、来往的小贩行人与舞狮），加上不定时游过的舞龙。
 * 灯笼、舞龙、放炮的小孩都可以点。
 */
const SpringFestivalScene: React.FC<SpringFestivalSceneProps> = ({
  siderSelector = DEFAULT_SIDER_SELECTOR,
  ...rest
}) => <SceneLayer {...rest} create={(canvas) => new Renderer(canvas, siderSelector)} />;

export default SpringFestivalScene;
