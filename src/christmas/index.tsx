import React from 'react';

import SceneLayer, { type SceneLayerProps } from '../SceneLayer';
import { ChristmasScene as Renderer } from './scene';

/**
 * 圣诞装饰场景：飘雪、底部积雪、圣诞树与树脚下的礼物堆、戴帽子的雪人，
 * 还有一辆来回折返的扫雪车。树、礼物、雪人、扫雪车、雪地都能点。
 */
const ChristmasScene: React.FC<SceneLayerProps> = (props) => (
  <SceneLayer {...props} create={(canvas) => new Renderer(canvas)} />
);

export default ChristmasScene;
