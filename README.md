# festive-decor

简体中文 | [English](./README.en.md)

手绘风格的节日装饰图层：**圣诞雪夜**与**春节老北京胡同**。整屏场景加弹窗装饰，
纯 Canvas 2D 绘制，不含任何图片资源，除 React 外零运行时依赖。

> Hand-drawn festive decoration layers (Christmas & Chinese New Year) for React,
> painted entirely with Canvas 2D. No image assets, no runtime dependencies besides React.

场景里的东西大多能点，各有各的反应；音效是 Web Audio 现场合成的，不引音频文件。

**[在线 demo](https://wangchenran.github.io/festive-decor/)** — 可以切主题、切页面底色、开弹窗。

<!-- 发布前还差一件事：补两张截图或动图，圣诞、春节各一张，放在这一行下面。
     视觉效果库的 README 第一屏应该是图 —— 文字说不清雪怎么飘、龙怎么游。 -->

## 两个主题都有什么

**圣诞** — 右下角一棵带彩灯的圣诞树和树脚下的礼物堆，整屏飘雪并在底部堆积，
一辆小铲车来回铲雪推着越滚越大的雪球，还有几个雪人。点树会整树齐闪撒一圈彩色雪尘，
点礼物盒哪个被点哪个跳，点铲车会鸣喇叭加速，点雪人有的跳起来挥手、有的朝你扔雪球。
弹窗上沿盖一层积雪，带檐口落雪、冰凌滴水、阳光掠过。

**春节** — 屏幕底部一条腊月雪后的老北京胡同：门楼、院墙、小铺前后错落，屋顶压着雪，
墙后种着柿子树和腊梅，墙根堆着蜂窝煤和二八自行车，卖糖葫芦的、舞狮的、放鞭炮的孩子
来来往往；上空不定时游过一条追着火焰龙珠的舞龙。鼠标靠近就能把龙珠「拿」在手里让龙
掉头来追，点龙头吐金币和福字，点灯笼一盏盏亮起来、全亮了放一轮烟花。
弹窗上沿立一截朱红宫墙，墙头待着一只橘猫。

## 环境要求

| | 要求 | 说明 |
|---|---|---|
| React | >= 18 | peer dependency，自带的不算 |
| Node | >= 18 | 只在开发和构建时需要 |
| 浏览器 | Chrome 64+ / Firefox 69+ / Safari 13.1+ | 下限由 `ResizeObserver` 决定 |

浏览器侧用到 Canvas 2D、`ResizeObserver`、`MutationObserver`、`matchMedia`。
Web Audio 是可选的，浏览器不支持就静默跳过音效，其余照常。

不支持服务端渲染：场景要在真实 DOM 上挂 canvas。放在只在客户端渲染的位置即可
（Next.js 里用 `dynamic(..., { ssr: false })`）。

## 安装

```bash
npm install @wangchenran/festive-decor
```

也可以直接从仓库装：

```bash
npm install github:wangchenran/festive-decor
```

从仓库装时会在本机现场构建一次，所以需要本地有能跑 `npm run build` 的环境。

## 快速开始

在应用根组件里挂一个，它按今天的日期自己决定挂不挂、挂哪个：

```tsx
import { FestiveDecor } from '@wangchenran/festive-decor';

function App() {
  return (
    <>
      <YourApp />
      <FestiveDecor />
    </>
  );
}
```

指定主题（不看日期），或者整个关掉：

```tsx
<FestiveDecor theme="christmas" />
<FestiveDecor theme="spring_festival" />
<FestiveDecor theme={null} />
```

## `<FestiveDecor>`

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `theme` | `'auto' \| 'christmas' \| 'spring_festival' \| null` | `'auto'` | `'auto'` 按日期判断；`null` 全部关掉；其余两个不看日期直接生效 |
| `modalSelector` | `string` | `'.ant-modal-content'` | 要装饰的弹窗元素，见下 |
| `siderSelector` | `string` | `'.ant-layout-sider'` | 侧边栏，春节的胡同不画到它上面，见下 |
| `zIndex` | `number` | `100` | 整屏场景的叠放层级 |

`zIndex` 默认 100：盖在页面内容之上，又在多数 UI 库的弹层之下（Ant Design 的
Modal/Drawer 从 1000 起）。放高了雪会飘在弹窗前面。

## 只要其中一部分

场景和弹窗装饰都能单独拿去用，不必经过 `FestiveDecor`：

```tsx
import { ChristmasScene, SpringFestivalScene, ModalSnow, ModalEave } from '@wangchenran/festive-decor';

<ChristmasScene zIndex={50} />        {/* 只要整屏场景 */}
<ModalEave selector=".my-modal" />    {/* 只要弹窗装饰 */}
```

弹窗装饰挂上之后，页面里**所有**匹配选择器的弹窗都会被装饰 —— 包括那些由静态方法
（antd 的 `Modal.confirm` 之类）调出来、没有调用处可改的弹窗。实现上是
`MutationObserver` 扫 DOM，不需要你包装任何组件。

## 换别的 UI 库

默认选择器是 Ant Design 的。换成别的只要满足两个条件，否则装饰会被裁掉
—— 它要靠负的 `top` / `left` 探到弹窗上沿之外：

- 目标元素是 `position: relative`（或其他非 `static`）
- 没有 `overflow: hidden`

几个参考值：

| UI 库 | 选择器 |
|---|---|
| Ant Design | `.ant-modal-content`（默认） |
| Material UI | `.MuiDialog-paper` |
| Element Plus | `.el-dialog` |
| 自家组件 | 给弹窗加个 class，比如 `.my-modal` |

demo 用的就是自家写的 `.demo-modal`，`demo/styles.css` 里有它需要的那几条样式。

**侧边栏**（`siderSelector`）：春节的胡同不会画到侧边栏上。这不只是美观 —— 灯笼要「全部
点亮」才放烟花，而挂在侧边栏背后的灯笼看不见也点不着，算进去就永远凑不齐。页面本来没有
侧边栏的话不用管，找不到匹配元素就当没有，胡同铺满整屏。

**一处换不了的地方**：圣诞弹窗的冰凌会避开标题文字和关闭按钮，这个测量写死了 antd 的
`.ant-modal-title` / `.ant-modal-close`。换别的库时测不到禁区，冰凌可能垂在标题正上方
—— 只影响观感，不影响功能。需要的话提 issue。

## 档期

`theme="auto"` 时按浏览器本地时间判断 —— 用户在哪个时区就按哪个时区过节。

| 主题 | 档期 |
|---|---|
| 圣诞 | 12-18 ~ 次年 01-02，两端含当天 |
| 春节 | 除夕前两周（农历正月初一前 15 天）~ 元宵节，两端含当天 |

农历靠天文朔望推算，没法用公式在运行时算准，所以打成了一张表
（`LUNAR_NEW_YEAR_DATES`，**覆盖 2026–2040 年**，与 Python `lunardate` 库逐年比对过）。

**表走到头之后春节不再自动触发**，`resolveByDate` 对它返回 `null`。
手动指定 `theme="spring_festival"` 不看这张表，任何时候都能开。
欢迎提 PR 续表，做法见 [CONTRIBUTING.md](./CONTRIBUTING.md#续农历日期表)。

自己掌握时机的话，这几个函数都导出了：

```tsx
import { resolveByDate, isChristmasSeason, isSpringFestivalSeason } from '@wangchenran/festive-decor';

resolveByDate();                      // 'christmas' | 'spring_festival' | null
isChristmasSeason(new Date());        // boolean
```

页面开着不动跨过档期边界时，`FestiveDecor` 每 30 分钟自己重算一次，不必刷新。

## 无障碍

- 画布是 `pointer-events: none`，不吃任何点击，页面交互照常。场景内部的互动靠
  在 `window` 上监听，不依赖画布收事件
- 画布带 `aria-hidden`，纯装饰，不进辅助技术的朗读
- **系统开了「减少动态效果」时**：`theme="auto"` 下整屏场景整个不渲染。
  不是渲染一帧静止画面 —— 场景本身就是动画，冻在第一帧的表现是「元素都在但不动」，
  看着完全像坏了。显式传了 `theme` 时照常播放，那是调用方明确要这个装饰
- 弹窗装饰的静态图形照常显示，只是里面的动效停掉

## 已知限制

- **不支持 SSR**，见上文「环境要求」
- 整屏场景是满屏 canvas 逐帧重绘，低端设备上会占一些 CPU。介意的话可以只用弹窗装饰
- 弹窗装饰依赖目标元素的定位与溢出行为，见上文「换别的 UI 库」
- 农历日期表到 2040 年，见上文「档期」

## 参与开发

开发命令、代码结构、怎么续农历日期表，见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## Star 趋势

[![Star History Chart](https://api.star-history.com/svg?repos=wangchenran/festive-decor&type=Date)](https://star-history.com/#wangchenran/festive-decor&Date)

## License

MIT

