# 参与开发

## 命令

```bash
npm install
npm run dev         # demo 页，热重载，http://localhost:5173
npm test            # 跑测试
npm run typecheck   # 只做类型检查
npm run build       # 构建库到 dist/（ESM + CJS + .d.ts）
npm run build:demo  # 构建 demo 站点到 dist-demo/
```

`npm install` 会触发 `prepare` 跟着构建一次库 —— 这是为了让别人能直接
`npm install github:wangchenran/festive-decor`（`dist/` 不进版本库，靠它在对方机器上
现场构建）。代价就是本地装依赖慢一点。

## 测试

跑在 Node 环境，**用桩 2D context 真跑一遍绘制代码**。这不是形式：动画循环 catch 住
异常之后 `draw()` 不再执行，画面会停在最后一帧完整的图上，表现是「元素都在但不动」，
而 `tsc` 和构建全绿。纯逻辑单测覆盖不到绘制代码里的 undefined 访问、数组越界这类错误，
只有真跑一遍才抓得到。

少数几个需要 DOM 的组件测试在文件头用 `@vitest-environment jsdom` 单独声明。

改了场景的绘制代码，至少要让对应的 `sceneSmoke.test.ts` 过。

## 代码结构

```
src/
├── FestiveDecor.tsx      按主题分派，对外的总入口
├── SceneLayer.tsx        整屏 canvas 覆盖层，两个场景共用
├── schedule.ts           档期判断 + 农历日期表
├── types.ts              两个默认选择器
├── christmas/
│   ├── index.tsx         场景组件
│   ├── scene.ts          场景主体（画什么、推进时间、命中分派）
│   ├── snowField.ts      积雪堆积与铲雪的模拟
│   ├── sprites.ts        雪人、雪球这些图元
│   ├── hitTest.ts        点中了什么
│   ├── sound.ts          Web Audio 现场合成的音效
│   ├── ModalSnow.tsx     弹窗上沿的积雪
│   ├── snowDrape.ts      积雪的形状与光照
│   ├── snowFx.ts         落雪、冰凌滴水、阳光掠过的模拟
│   └── snowFxPainter.ts  上面那些动态的绘制
└── springFestival/
    ├── index.tsx         场景组件
    ├── scene.ts          场景主体（两套坐标：胡同本地坐标 + 屏幕坐标）
    ├── hutong.ts         胡同布局生成（门楼、院墙、小铺的排布）
    ├── dragon.ts         龙的运动学
    ├── ModalEave.tsx     弹窗上沿的宫墙
    └── ...
```

两个场景之间没有共享代码，各自独立。

## 续农历日期表

`src/schedule.ts` 的 `LUNAR_NEW_YEAR_DATES` 目前到 2040 年，走到头之后春节不再自动
触发。续表时**请交叉核对两个以上来源**，一个错误的日期会让那一年的装饰整个错位。
Python 的 `lunardate` 可以这样核对：

```python
from lunardate import LunarDate
for y in range(2041, 2051):
    print(y, LunarDate(y, 1, 1).to_solar_date())
```

`src/__tests__/schedule.test.ts` 里有两个兜底断言：日期必须落在公历 1/21 ~ 2/21 之间、
年份必须连续不缺。缺一年不会报错但那一年会静默没有春节，所以别留空档。

## 部署 demo

`.github/workflows/deploy-demo.yml` 在推到 `main` 时跑测试、构建 demo 并发到
GitHub Pages。仓库里要先把 **Settings → Pages → Source 设成 GitHub Actions**。

Pages 的项目站点挂在 `/<仓库名>/` 下，资源路径不跟着改就是满屏 404。workflow 通过
`DEMO_BASE` 把前缀传给 Vite，仓库改名不用动配置；部署成用户站点
（仓库名就叫 `wangchenran.github.io`）的话把那个值改成 `/`。

本地验证带前缀的产物：

```bash
DEMO_BASE=/festive-decor/ npm run build:demo
```
