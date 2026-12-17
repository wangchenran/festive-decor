/**
 * 春节场景：屏幕底部一条腊月里的老北京胡同，胡同上空不定时游过一条舞龙。
 *
 * - 胡同：门楼、随墙小门、院墙、小铺前后错落，屋顶墙帽压着雪；墙后种柿子、腊梅、红梅、
 *   松柏、老槐树，墙根堆着蜂窝煤、大白菜、二八自行车、扫起来的雪堆；
 *   卖糖葫芦的、推车卖烤白薯的、骑车的、舞狮的、放鞭炮的孩子来来往往
 * - 龙：追着前面的火焰龙珠游过去。鼠标靠近龙珠就把它「拿」在手里，龙会掉头来追；
 *   点龙头吐金币和福字，点龙身扭一下，点龙珠龙加速
 * - 灯笼：点一盏亮一盏，音阶从左往右上行；胡同里的灯笼全点亮放一轮烟花
 *
 * 全部画在一块整屏 canvas 上（pointer-events: none），交互靠 window 上的 pointer 事件
 * 自己算命中，绝不吃掉页面点击。
 *
 * **两套坐标**：胡同（房子、树、杂物、行人、灯笼）在本地坐标里布局和绘制，整体乘
 * `hutongScale` 贴到屏幕底部 —— 矮屏上胡同跟着变矮，不喧宾夺主；
 * 龙、烟花、飘字、粒子直接用屏幕坐标。两边换算只走 toLocal / toScreen。
 */
import { DEFAULT_SIDER_SELECTOR } from '../types';
import { createDragon, segmentRadius, steer, type Dragon, type Vec } from './dragon';
import { HEAD_SCALE, drawDragonBody, drawDragonHead, drawPearl, poseDragon } from './dragonPaint';
import {
  burstShell,
  drawBubble,
  drawFlakes,
  drawFloatTexts,
  drawParticles,
  drawShells,
  launchShell,
  makeFlake,
  stepParticles,
  type Flake,
  type FloatText,
  type Particle,
  type ParticleKind,
  type Shell,
} from './effects';
import {
  HUTONG_MAX_HEIGHT,
  SETBACK_RISE,
  STREET_HEIGHT,
  generateHutong,
  moduleBase,
  type HutongLayout,
  type HutongModule,
} from './hutong';
import { drawCastShadow, drawGate, drawSmallDoor, drawSnowCap } from './hutongPaint';
import { createFlock, drawPigeons, flockGone, updateFlock, type Flock } from './pigeons';
import { drawChimneys, drawMidHouses, drawSmoke } from './midground';
import { SKYLINE_MAX_HEIGHT, drawSkyline, drawYardTrees } from './skyline';
import { drawDrumStone, drawLion, drawShop, drawStreetProp, drawWallModule } from './hutongProps';
import { HEAD_SLOP, hitTest, type HitTarget } from './hitTest';
import {
  LANTERN_RX,
  LANTERN_RY,
  createLanterns,
  drawLantern,
  lanternCenter,
  lightLantern,
  nudgeLantern,
  stepLantern,
  type Lantern,
} from './lanterns';
import { drawCloud } from './paint';
import { buildKidGroup, drawKidGroup, igniteGroup, kidGroupBounds, type KidGroup } from './fireworkKids';
import { WALKER_LINES, createWalker, drawWalker, lionPose, walkerBounds, type Walker, type WalkerKind } from './people';
import {
  playBell,
  playCoins,
  playCrackle,
  playDongDongQiang,
  playDrum,
  playFirework,
  playLantern,
  playPoof,
} from './sound';
import {
  buildTreeShape,
  createTreeState,
  drawMagpie,
  drawTree,
  nestPoint,
  type TreeShape,
  type TreeState,
} from './trees';

/** 吉利话，掺一半开发自己的心愿。emoji 不带变体选择符，部分系统上会掉成黑白字形 */
const LUCKY_WORDS = [
  '新春快乐 🧧',
  '恭喜发财 💰',
  '万事如意 🌟',
  '龙马精神 🐉',
  '岁岁平安 🏮',
  '年年有余 🐟',
  '五福临门 🎊',
  '大吉大利 🍊',
  '红包+1 🧧',
  '压岁钱+1 💴',
  '饺子管够 🥟',
  '年终奖+1 📈',
  '涨薪+1 💹',
  '不加班+1 🎉',
  '部署一次通过 🚀',
  '上线零告警 🔕',
  'CI 全绿 🟢',
  '需求不变更 🧘',
  '零 bug 🐛',
  '压测全通过 🏆',
  'star +1 ⭐',
  'review 一把过 👍',
  '合并无冲突 🔀',
  '回家车票+1 🚄',
];
const LUCKY_COLORS = ['#c8281e', '#d46b08', '#ad2102', '#a8071a', '#d48806'];
const DOOR_WORDS = ['福到了', '过年好', '恭喜发财', '出入平安', '迎春接福'];
const LION_WORDS = ['狮来运转', '镇宅纳福', '瑞狮迎春'];
const SHOP_WORDS = ['开张大吉', '财源广进', '生意兴隆', '买卖兴隆'];
const TREE_WORDS: Record<string, string[]> = {
  persimmon: ['柿柿如意', '事事顺心', '好柿成双'],
  wintersweet: ['暗香浮动', '腊梅迎春', '凌寒独自开'],
  plum: ['梅开五福', '红梅报春', '一树红梅'],
  pine: ['松鹤延年', '岁寒三友', '松柏长青'],
  locust: ['喜鹊登枝', '喜上眉梢', '报喜来了'],
};
const PROP_WORDS: Record<string, string[]> = {
  coal: ['蜂窝煤管够', '屋里暖和着呢'],
  bike: ['叮铃铃——', '二八大杠'],
  cabbage: ['冬储大白菜', '白菜管一冬'],
  jar: ['缸里结冰了', '冰溜子嘎嘣脆'],
  broom: ['扫雪喽', '各扫门前雪'],
  snowPile: ['瑞雪兆丰年', '堆个雪人？'],
  flowerBed: ['冬青不老', '开春种月季'],
  bonsai: ['罗汉松·长寿', '这盆养了三十年'],
  kumquat: ['大吉大利', '金桔挂满枝'],
  narcissus: ['凌波仙子', '水仙开了，年就到了'],
};

/** 行人出现的权重：舞狮、骑车的少一点，满街都是舞狮就不稀罕了 */
const WALKER_WEIGHTS: Array<[WalkerKind, number]> = [
  ['hawthorn', 1.2],
  ['cart', 1],
  ['pinwheel', 1],
  ['birdcage', 1],
  ['lanternKid', 0.9],
  ['bike', 0.9],
  ['shopper', 1.1],
  ['sweeper', 0.7],
  ['firecracker', 0.8],
  ['lionDance', 0.45],
];

const MAX_WALKERS = 6;
/** 龙在胡同屋脊上方多高处巡游（屏幕像素） */
const DRAGON_ABOVE_ROOF = 34;
/** 鼠标离龙珠多近就「拿」住它 */
const GRAB_RADIUS = 80;
const PEARL_RADIUS = 5;
/** 两场巡游之间隔多久（秒）：100~160 */
const PARADE_GAP_MIN = 100;
const PARADE_GAP_SPREAD = 60;
/** 拿着龙珠时龙头停在离珠子多远处（龙头中心到珠心） */
const HOLD_DISTANCE = 30;
/** 远景离屏图的高度（本地坐标），比最高的塔多留一点 */
const SKYLINE_BAND = Math.ceil(SKYLINE_MAX_HEIGHT) + 4;
/** 每点亮这么多盏灯笼放一发烟花 */
const LIGHTS_PER_SHELL = 5;
/** 飘雪带：胡同屋脊往上这么高的一截 */
const SNOW_BAND = 220;

/**
 * 鼠标停在这些元素上时胡同淡出，好让人点到下面的控件。只列控件本身：
 * `.ant-pagination`、`.ant-table-row` 这类容器占满一整行，按它们判断的话
 * 鼠标停在分页左边的空白处也会淡出
 */
const PAGE_CONTROL_SELECTOR = [
  'button',
  'a',
  'input',
  'textarea',
  'select',
  'label',
  '[role="button"]',
  '[role="tab"]',
  '.ant-select',
  '.ant-checkbox-wrapper',
  '.ant-radio-wrapper',
  '.ant-pagination-item',
  '.ant-pagination-prev',
  '.ant-pagination-next',
  '.ant-pagination-jump-prev',
  '.ant-pagination-jump-next',
  '.ant-pagination-options',
].join(', ');
/** 命中的元素比这个比例的屏宽还宽，就当它是包着大块区域的容器（整行的 a / label），不算控件 */
const PAGE_CONTROL_MAX_WIDTH = 0.5;

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

function pickWeighted<T>(list: Array<[T, number]>): T {
  const total = list.reduce((sum, [, w]) => sum + w, 0);
  let roll = Math.random() * total;
  for (const [item, w] of list) {
    roll -= w;
    if (roll <= 0) return item;
  }
  return list[list.length - 1][0];
}

/**
 * 胡同按屏幕高度缩放：900px 高的屏幕上是 0.82，矮屏最低压到 0.68。
 * 前排按本地坐标约 84 高（HUTONG_MAX_HEIGHT + STREET_HEIGHT），860px 的屏幕上实际约 66px；远景古建筑更高但往上渐隐
 */
export function hutongScaleFor(height: number): number {
  return Math.max(0.68, Math.min(0.82, height / 1100));
}

interface Cloud {
  x: number;
  y: number;
  scale: number;
  speed: number;
}

/** 从老槐树上飞出去的喜鹊（本地坐标） */
interface FlyingMagpie {
  x: number;
  y: number;
  vx: number;
  vy: number;
  flap: number;
  dir: 1 | -1;
  life: number;
}

type SceneTarget =
  | HitTarget
  | { kind: 'walker'; index: number }
  | { kind: 'kids'; index: number }
  | { kind: 'region'; index: number };

interface Parade {
  dir: 1 | -1;
  /** 龙珠在巡游路线上的「领跑点」横坐标 */
  leadX: number;
  t: number;
}

export class SpringFestivalScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  private width = 0;
  private height = 0;
  /** 胡同的屏幕/本地比例，见 hutongScaleFor */
  private scale = 0.86;
  /** 侧边栏右沿（屏幕坐标）。胡同不往侧边栏上画：那里被盖住了看不清 */
  private siderRight = 0;
  /** 怎么认出侧边栏，见 {@link DEFAULT_SIDER_SELECTOR} */
  private readonly siderSelector: string;
  /** 远景古建筑预先画好、做完渐隐的离屏图；拿不到离屏画布时为 null，直接画不渐隐 */
  private skylineLayer: HTMLCanvasElement | null = null;
  private flock: Flock | null = null;
  private nextFlockIn = 8 + Math.random() * 10;
  private siderCheckIn = 0;

  private layout: HutongLayout = {
    modules: [],
    trees: [],
    props: [],
    skyline: [],
    yardTrees: [],
    midHouses: [],
    chimneys: [],
    lanterns: [],
    regions: [],
    groundY: 0,
    width: 0,
  };
  private lanterns: Lantern[] = [];
  private treeShapes: TreeShape[] = [];
  private treeStates: TreeState[] = [];
  /** 按模块序号：门开着还要保持多久、门的开合程度、幌子的摇晃余量 */
  private doorHold: number[] = [];
  private doorOpen: number[] = [];
  private shake: number[] = [];
  /** 按 region 序号：石狮的蹦跳 */
  private lionBounce: number[] = [];
  /** 按杂物序号：被点后的抖动 */
  private propBump: number[] = [];
  private magpies: FlyingMagpie[] = [];

  private walkers: Walker[] = [];
  /** 街边放花的孩子，最多一组，见 fireworkKids.ts */
  private kidGroups: KidGroup[] = [];
  private spawnIn = 2;

  private dragon: Dragon | null = null;
  private radii: number[] = [];
  private parade: Parade = { dir: 1, leadX: 0, t: 0 };
  private pearl: Vec = { x: 0, y: 0 };
  /** 龙珠被鼠标「拿」着 */
  private grabbed = false;
  /** 首场开场后不久就来，之后隔两三分钟一场：太频繁会打扰干活 */
  private nextParadeIn = 6;
  private wiggle = 0;
  private mouth = 0;
  private boost = 0;
  private pearlFlare = 0;

  private particles: Particle[] = [];
  private shells: Shell[] = [];
  private floatTexts: FloatText[] = [];
  private clouds: Cloud[] = [];
  private flakes: Flake[] = [];
  private lastLucky = -1;
  private litCount = 0;
  /** 全部点亮的那轮烟花放完之前不重复触发 */
  private finaleCooldown = 0;
  private pendingShells: Array<{ at: number; x: number }> = [];
  /** 鞭炮一声一声响，每一声一个时间点 */
  private pendingPops: Array<{ at: number; walker: Walker }> = [];

  private pointer: Vec | null = null;
  private pointerVx = 0;
  /**
   * 胡同盖在页面最下面八十来像素上，那里可能正好是表格分页、底部按钮。
   * 鼠标移到这类页面控件上时整条胡同淡出，让人看得清自己要点的东西
   */
  private overPageControl = false;
  private controlCheckIn = 0;
  private hutongAlpha = 1;

  private raf = 0;
  private reportedError = false;
  private lastTs = 0;
  private time = 0;

  private readonly onResize = () => this.resize();
  private readonly onPointerMove = (e: PointerEvent) => {
    if (this.pointer) this.pointerVx = e.clientX - this.pointer.x;
    this.pointer = { x: e.clientX, y: e.clientY };
    this.brushLanterns(e.clientX, e.clientY);
    this.overPageControl = this.isPageControlAt(e.clientX, e.clientY);
  };
  private readonly onPointerDown = (e: PointerEvent) => {
    this.pointer = { x: e.clientX, y: e.clientY };
    this.handleClick(e.clientX, e.clientY);
  };
  private readonly onPointerLeave = () => {
    this.pointer = null;
    // 不复位的话，从按钮上把鼠标移出窗口，胡同会一直停在半透明
    this.overPageControl = false;
  };
  /** relatedTarget 为空说明鼠标移出了窗口；document 上的 pointerleave 并非所有浏览器都发 */
  private readonly onPointerOut = (e: PointerEvent) => {
    if (e.relatedTarget === null) this.onPointerLeave();
  };

  constructor(canvas: HTMLCanvasElement, siderSelector: string = DEFAULT_SIDER_SELECTOR) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d context 不可用');
    this.ctx = ctx;
    this.siderSelector = siderSelector;
    this.radii = Array.from({ length: 28 }, (_, i) => segmentRadius(i));
  }

  start(): void {
    this.resize();
    // 全部挂在 window 上且 passive：canvas 自己不收事件，页面点击照旧
    window.addEventListener('resize', this.onResize);
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerdown', this.onPointerDown, { passive: true });
    document.addEventListener('pointerleave', this.onPointerLeave, { passive: true });
    window.addEventListener('pointerout', this.onPointerOut, { passive: true });
    window.addEventListener('blur', this.onPointerLeave);
    this.lastTs = performance.now();
    const loop = (ts: number) => {
      // 先排下一帧再算这一帧：排在后面的话一次异常就把 rAF 链掐断，画面冻住且毫无提示
      this.raf = requestAnimationFrame(loop);
      // 下限 0：rAF 给的是帧开始时刻，可能早于 start() 记下的时间，首帧 dt 会是负数
      const dt = Math.min(Math.max(ts - this.lastTs, 0) / 1000, 0.05);
      this.lastTs = ts;
      this.time += dt;
      try {
        this.update(dt);
        this.draw();
      } catch (error) {
        if (!this.reportedError) {
          this.reportedError = true;
          console.error('[SpringFestivalScene] 绘制异常，装饰层已降级', error);
        }
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerdown', this.onPointerDown);
    document.removeEventListener('pointerleave', this.onPointerLeave);
    window.removeEventListener('pointerout', this.onPointerOut);
    window.removeEventListener('blur', this.onPointerLeave);
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private toLocal(x: number, y: number): Vec {
    return { x: x / this.scale, y: y / this.scale };
  }

  private toScreen(x: number, y: number): Vec {
    return { x: x * this.scale, y: y * this.scale };
  }

  /** 路面（屏幕坐标） */
  private get groundY(): number {
    return this.layout.groundY * this.scale;
  }

  /** 行人脚底（本地坐标）：踩在石板路中间，比墙根靠前 */
  private get walkerGround(): number {
    return this.layout.groundY + STREET_HEIGHT - 4;
  }

  /** 放花的孩子站的地方（本地坐标）：比行人靠里一点，行人从他们身前走过 */
  private get kidGround(): number {
    return this.walkerGround - 3;
  }

  /** 最高屋脊（屏幕坐标） */
  private get roofTop(): number {
    return this.groundY - HUTONG_MAX_HEIGHT * this.scale;
  }

  /** 龙巡游的基准高度：最高的屋脊再往上一截 */
  private get bandY(): number {
    return this.roofTop - DRAGON_ABOVE_ROOF;
  }

  private get siderLocal(): number {
    return this.siderRight / this.scale;
  }

  private measureSider(): number {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return 0;
    const sider = document.querySelector(this.siderSelector);
    return sider ? Math.max(0, sider.getBoundingClientRect().right) : 0;
  }

  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    // CSS 尺寸写死成 innerWidth：固定定位元素的 100% 不含滚动条，会被整体拉伸
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.siderRight = this.measureSider();
    this.scale = hutongScaleFor(this.height);

    // 胡同铺满整屏宽度（侧边栏那段只是不画），侧边栏收起/展开时房子不会重新洗牌
    this.layout = generateHutong(this.width / this.scale, this.height / this.scale, Math.random, this.siderLocal);
    this.lanterns = createLanterns(this.layout.lanterns);
    this.skylineLayer = this.buildSkylineLayer(dpr);
    this.treeShapes = this.layout.trees.map((t) => buildTreeShape(t));
    this.treeStates = this.layout.trees.map((t, i) => createTreeState(t, this.treeShapes[i]));
    this.doorHold = this.layout.modules.map(() => 0);
    this.doorOpen = this.layout.modules.map(() => 0);
    this.shake = this.layout.modules.map(() => 0);
    this.lionBounce = this.layout.regions.map(() => 0);
    this.propBump = this.layout.props.map(() => 0);
    this.magpies = [];
    this.litCount = 0;
    const kids = buildKidGroup(
      Math.random,
      this.layout.width,
      this.siderLocal,
      this.layout.modules.filter((m) => m.kind === 'wall').map((m): [number, number] => [m.x, m.x + m.w]),
    );
    this.kidGroups = kids ? [kids] : [];

    const cloudCount = this.width < 900 ? 2 : 3;
    this.clouds = Array.from({ length: cloudCount }, (_, i) => ({
      x: this.siderRight + ((i + 0.5) / cloudCount) * (this.width - this.siderRight) + (Math.random() - 0.5) * 120,
      y: this.bandY - 34 - Math.random() * 50,
      scale: 0.6 + Math.random() * 0.35,
      speed: 5 + Math.random() * 6,
    }));
    const flakeCount = Math.round(Math.min(70, Math.max(24, this.width / 26)));
    this.flakes = Array.from({ length: flakeCount }, () =>
      makeFlake(this.width, this.roofTop - SNOW_BAND, this.groundY, true),
    );
    if (this.walkers.length === 0) {
      // 一开场就有两个人在走，不然头几秒胡同是空的
      for (let i = 0; i < 2; i++) {
        const x = this.siderLocal + Math.random() * (this.layout.width - this.siderLocal);
        const kind = this.nextWalkerKind();
        if (kind) this.walkers.push(createWalker(kind, x, Math.random() < 0.5 ? 1 : -1));
      }
    }
  }

  /**
   * canvas 是 pointer-events: none，elementFromPoint 拿到的就是页面上真实的元素。
   * 只在胡同那一条带子里查，别的地方鼠标怎么动都不用淡出
   */
  private isPageControlAt(x: number, y: number): boolean {
    if (y < this.roofTop - 10 || x < this.siderRight) return false;
    if (typeof document === 'undefined' || typeof document.elementFromPoint !== 'function') return false;
    const control = document.elementFromPoint(x, y)?.closest?.(PAGE_CONTROL_SELECTOR);
    if (!control) return false;
    return control.getBoundingClientRect().width <= this.width * PAGE_CONTROL_MAX_WIDTH;
  }

  /** 侧边栏那段不画也不响应：灯笼挂在那里看不见，却算进「全部点亮」就永远凑不齐 */
  private visibleLanterns(): Lantern[] {
    const left = this.siderLocal + 4;
    const right = this.layout.width - 2;
    return this.lanterns.filter((l) => l.spot.x > left && l.spot.x < right);
  }

  private dragonLayout(): { segments: Vec[]; radii: number[]; head: Vec; headRadius: number } | null {
    if (!this.dragon) return null;
    // 按画出来的样子判：身子有 S 形摆动，拿没摆的脊线判会点到空处
    const segments = poseDragon(this.dragon, this.time, this.wiggle).points;
    return { segments, radii: this.radii, head: this.headPoint(8), headRadius: 13 };
  }

  /** 龙头前方 ahead 像素处（屏幕坐标） */
  /** 鼠标是否落在龙头的点击范围里（与 hitTest 判龙头同一个圆） */
  private pointerOnHead(p: Vec): boolean {
    const layout = this.dragonLayout();
    return !!layout && Math.hypot(p.x - layout.head.x, p.y - layout.head.y) <= layout.headRadius + HEAD_SLOP;
  }

  private headPoint(ahead: number): Vec {
    const dragon = this.dragon!;
    const head = dragon.segments[0];
    return { x: head.x + Math.cos(dragon.heading) * ahead, y: head.y + Math.sin(dragon.heading) * ahead };
  }

  private targetAt(x: number, y: number): SceneTarget {
    const visible = this.visibleLanterns();
    const hit = hitTest(
      {
        dragon: this.dragonLayout(),
        pearl: this.dragon ? this.pearl : null,
        pearlRadius: PEARL_RADIUS,
        // 灯笼在本地坐标里，换成屏幕坐标再判
        lanterns: visible.map((l) => {
          const c = lanternCenter(l);
          return { x: c.x * this.scale, y: c.y * this.scale, rx: (LANTERN_RX + 2) * this.scale, ry: (LANTERN_RY + 2) * this.scale };
        }),
      },
      x,
      y,
    );
    if (hit?.kind === 'lantern') return { kind: 'lantern', index: this.lanterns.indexOf(visible[hit.index]) };
    if (hit) return hit;
    if (x < this.siderRight) return null;
    const p = this.toLocal(x, y);
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const b = walkerBounds(this.walkers[i], this.walkerGround);
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return { kind: 'walker', index: i };
    }
    for (let i = 0; i < this.kidGroups.length; i++) {
      const b = kidGroupBounds(this.kidGroups[i], this.kidGround);
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return { kind: 'kids', index: i };
    }
    // 倒着找：后登记的（杂物、树）比门更靠前，先判
    for (let i = this.layout.regions.length - 1; i >= 0; i--) {
      const r = this.layout.regions[i];
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return { kind: 'region', index: i };
    }
    return null;
  }

  /** 鼠标划过灯笼，顺着划的方向推一下 */
  private brushLanterns(x: number, y: number): void {
    const p = this.toLocal(x, y);
    for (const l of this.lanterns) {
      const c = lanternCenter(l);
      if (Math.abs(p.x - c.x) <= LANTERN_RX + 3 && Math.abs(p.y - c.y) <= LANTERN_RY + 3) {
        nudgeLantern(l, Math.max(-2, Math.min(2, this.pointerVx * 0.12)));
      }
    }
  }

  private handleClick(x: number, y: number): void {
    const target = this.targetAt(x, y);
    if (!target) return;
    switch (target.kind) {
      case 'pearl':
        // 拍一下龙珠：龙来劲，加速追
        this.boost = 1;
        this.pearlFlare = 1;
        this.burst(this.pearl.x, this.pearl.y, 26, 'confetti');
        this.say(x, y - 16, '龙戏珠', 18, '#c8281e');
        break;
      case 'head':
        this.spewFromMouth();
        this.popLucky(x, y - 20);
        playCoins();
        break;
      case 'body':
        this.wiggle = 1;
        this.burst(x, y, 10, 'spark');
        break;
      case 'lantern':
        this.clickLantern(target.index);
        break;
      case 'walker':
        this.clickWalker(this.walkers[target.index], x, y);
        break;
      case 'kids':
        // 点一下就点着喷花，不用等它自己那一轮
        igniteGroup(this.kidGroups[target.index], this.time);
        break;
      case 'region':
        this.clickRegion(target.index, x, y);
        break;
      default:
        break;
    }
  }

  private clickWalker(w: Walker, x: number, y: number): void {
    w.hop = 1;
    w.say = pick(WALKER_LINES[w.kind]);
    w.sayFor = 2.4;
    switch (w.kind) {
      case 'bike':
        playBell();
        break;
      case 'lionDance':
        this.burst(x, y, 20, 'confetti');
        playDongDongQiang();
        break;
      case 'firecracker': {
        // 鞭炮从下往上一节节炸：每一声一个时间点，炸点跟着孩子走
        for (let k = 0; k < 14; k++) this.pendingPops.push({ at: this.time + 0.15 + k * 0.07 + Math.random() * 0.03, walker: w });
        playCrackle();
        break;
      }
      default:
        break;
    }
  }

  private clickLantern(index: number): void {
    const lantern = this.lanterns[index];
    if (!lantern) return;
    const newlyLit = lightLantern(lantern);
    const lc = lanternCenter(lantern);
    const c = this.toScreen(lc.x, lc.y);
    this.burst(c.x, c.y, 8, 'spark', 42);
    // 音高按「第几盏可见的灯笼」取：从左往右点过去就是一段上行的五声音阶
    const visible = this.visibleLanterns();
    playLantern(visible.indexOf(lantern));
    if (!newlyLit) return;
    this.litCount++;
    const allLit = visible.length > 0 && visible.every((l) => l.lit);
    if (allLit && this.finaleCooldown <= 0) {
      this.finale();
    } else if (this.litCount % LIGHTS_PER_SHELL === 0) {
      this.queueShell(0, c.x);
    }
  }

  /** 整条胡同的灯笼都亮了：放一轮烟花，正中飘一句大字 */
  private finale(): void {
    this.finaleCooldown = 20;
    const left = this.siderRight + 60;
    const span = Math.max(100, this.width - left - 60);
    for (let i = 0; i < 9; i++) {
      this.queueShell(i * 0.35 + Math.random() * 0.2, left + Math.random() * span);
    }
    this.say(left + span / 2, this.height * 0.32, '新春大吉 · 万事顺遂', 30, '#c8281e', 3.6);
  }

  private queueShell(delay: number, x: number): void {
    this.pendingShells.push({ at: this.time + delay, x });
  }

  private clickRegion(index: number, x: number, y: number): void {
    const region = this.layout.regions[index];
    const m = region.module;
    const top = this.toScreen(region.x, region.y).y;
    switch (region.kind) {
      case 'door': {
        // 门开一会儿，院里的人出来拜年
        const wasClosed = this.doorHold[m] <= 0;
        this.doorHold[m] = 3;
        this.say(x, top - 8, pick(DOOR_WORDS), 14, '#c8281e');
        if (wasClosed && this.walkers.length < MAX_WALKERS + 1) {
          // 开门出来拜年的人也守「同种只一个」：街上已有的不再出来
          const kinds = (['pinwheel', 'lanternKid', 'birdcage', 'shopper', 'firecracker'] as const).filter(
            (k) => !this.walkers.some((w) => w.kind === k),
          );
          const kind = kinds.length > 0 ? pick(kinds) : null;
          if (!kind) break;
          const walker = createWalker(kind, region.x + region.w / 2, Math.random() < 0.5 ? 1 : -1);
          walker.hop = 1;
          walker.say = '过年好！';
          walker.sayFor = 2;
          this.walkers.push(walker);
        }
        break;
      }
      case 'lion':
        this.lionBounce[index] = 1;
        this.burst(x, y, 10, 'confetti');
        this.say(x, top - 10, pick(LION_WORDS), 13, '#ad2102');
        playDrum();
        break;
      case 'tree':
        this.clickTree(region.ref, x, top);
        break;
      case 'shop':
        this.shake[m] = 1;
        this.burst(x, y, 6, 'coin');
        this.say(x, top - 8, pick(SHOP_WORDS), 13, '#ad2102');
        playCoins();
        break;
      case 'prop': {
        const prop = this.layout.props[region.ref];
        this.propBump[region.ref] = 1;
        this.say(x, top - 10, pick(PROP_WORDS[prop.kind]), 12, '#5b4632');
        if (prop.kind === 'bike') playBell();
        if (prop.kind === 'snowPile') {
          this.burst(x, y, 14, 'snow');
          playPoof();
        }
        break;
      }
      default:
        break;
    }
  }

  /** 点树：各种树各有各的反应 */
  private clickTree(index: number, x: number, topY: number): void {
    const tree = this.layout.trees[index];
    const shape = this.treeShapes[index];
    const state = this.treeStates[index];
    state.shake = 1;
    let line = pick(TREE_WORDS[tree.kind]);
    switch (tree.kind) {
      case 'persimmon': {
        let dropped = 0;
        shape.tips.forEach((t, i) => {
          if (i % 2 || state.fruitRegrow[i] > 0 || Math.random() < 0.4) return;
          state.fruitRegrow[i] = 14 + Math.random() * 8;
          dropped++;
          const s = this.toScreen(t.x, t.y + 2.5);
          this.spawn('persimmon', s.x, s.y, (Math.random() - 0.5) * 40, -30 - Math.random() * 40, 3, 3 * this.scale, '', 1);
        });
        if (dropped === 0) line = '柿子还没长好';
        break;
      }
      case 'wintersweet':
      case 'plum': {
        const color = tree.kind === 'wintersweet' ? '#f7c948' : '#e8455a';
        for (let k = 0; k < 16; k++) {
          const t = pick(shape.tips);
          const s = this.toScreen(t.x, t.y);
          this.spawn('petal', s.x, s.y, 10 + Math.random() * 30, -10 - Math.random() * 20, 3 + Math.random() * 1.5, 1.8, color, 0.12);
        }
        break;
      }
      case 'pine': {
        if (state.snow > 0.3) {
          for (let k = 0; k < 20; k++) {
            const s = this.toScreen(tree.x + (Math.random() - 0.5) * tree.r * 1.6, tree.cy + (Math.random() - 0.3) * tree.r);
            this.spawn('snow', s.x, s.y, (Math.random() - 0.5) * 50, -20 - Math.random() * 30, 1.6, 1 + Math.random() * 1.2, '', 0.5);
          }
          state.snow = 0;
          playPoof();
        }
        break;
      }
      default: {
        if (state.birdHome) {
          // 喜鹊从窝里飞出去，过一阵再回来
          const nest = nestPoint(shape);
          state.birdHome = false;
          state.birdBackIn = 18;
          const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
          this.magpies.push({ x: nest.x + 2, y: nest.y - 4.5, vx: dir * 60, vy: -45, flap: 0, dir, life: 6 });
        } else {
          line = '喜鹊出门拜年了';
        }
        break;
      }
    }
    this.say(x, topY - 4, line, 13, '#ad2102');
  }

  private spawn(
    kind: ParticleKind,
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: string,
    gravity: number,
  ): void {
    this.particles.push({
      kind,
      x,
      y,
      vx,
      vy,
      life,
      maxLife: life,
      size,
      color,
      spin: Math.random() * Math.PI,
      floor: kind === 'spark' || kind === 'confetti' ? Infinity : this.walkerGround * this.scale - 2,
      gravity,
    });
    this.trimParticles();
  }

  /** 龙嘴里喷出一把铜钱和福字，朝龙头前方撒开、落到胡同的地上 */
  private spewFromMouth(): void {
    if (!this.dragon) return;
    this.mouth = 1;
    const a = this.dragon.heading;
    // 嘴在龙头本地坐标 x≈22 处，乘上龙头的放大倍数
    const { x: mx, y: my } = this.headPoint(22 * HEAD_SCALE);
    for (let i = 0; i < 16; i++) {
      const spread = a + (Math.random() - 0.5) * 1.1;
      const speed = 120 + Math.random() * 120;
      const fu = i % 4 === 0;
      this.spawn(fu ? 'fu' : 'coin', mx, my, Math.cos(spread) * speed, Math.sin(spread) * speed - 90, 3.2, fu ? 6 : 4.2, '', fu ? 0.45 : 1);
    }
  }

  private burst(x: number, y: number, count: number, kind: 'spark' | 'confetti' | 'coin' | 'snow', hue = 0): void {
    const palette = ['#d0302a', '#f2b533', '#ff7a45', '#ffd666', '#eb2f96'];
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
      const speed = (kind === 'snow' ? 30 : 50) + Math.random() * (kind === 'snow' ? 60 : 110);
      const color = kind === 'spark' && hue ? `hsl(${hue + Math.random() * 14}, 95%, 62%)` : palette[i % palette.length];
      const size = kind === 'coin' ? 3.6 : kind === 'snow' ? 1 + Math.random() * 1.4 : 1.6 + Math.random() * 1.8;
      const gravity = kind === 'coin' ? 1 : kind === 'snow' ? 0.6 : 0.5;
      this.spawn(kind, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.7 + Math.random() * 0.6, size, color, gravity);
    }
  }

  /** 粒子只是装饰，攒多了丢最老的 */
  private trimParticles(): void {
    if (this.particles.length > 700) this.particles.splice(0, this.particles.length - 700);
  }

  private say(x: number, y: number, text: string, size: number, color: string, life = 1.6): void {
    this.floatTexts.push({ x, y, vy: -34, life, text, color, size });
    if (this.floatTexts.length > 12) this.floatTexts.shift();
  }

  /** 随机一句，但不连着出同一句 */
  private popLucky(x: number, y: number): void {
    let index = Math.floor(Math.random() * LUCKY_WORDS.length);
    if (index === this.lastLucky) index = (index + 1) % LUCKY_WORDS.length;
    this.lastLucky = index;
    this.say(x + (Math.random() - 0.5) * 30, y, LUCKY_WORDS[index], 15, pick(LUCKY_COLORS));
  }

  private update(dt: number): void {
    // 侧边栏收起/展开不会触发 resize，隔一会儿量一次
    this.siderCheckIn -= dt;
    if (this.siderCheckIn <= 0) {
      this.siderCheckIn = 0.5;
      this.siderRight = this.measureSider();
    }

    this.updateDragon(dt);
    this.updateFlock(dt);
    for (const l of this.lanterns) stepLantern(l, dt, this.time);
    for (let i = 0; i < this.layout.modules.length; i++) {
      this.doorHold[i] = Math.max(0, this.doorHold[i] - dt);
      const target = this.doorHold[i] > 0 ? 1 : 0;
      this.doorOpen[i] += (target - this.doorOpen[i]) * Math.min(1, dt * 5);
      this.shake[i] = Math.max(0, this.shake[i] - dt * 0.9);
    }
    for (let i = 0; i < this.lionBounce.length; i++) this.lionBounce[i] = Math.max(0, this.lionBounce[i] - dt * 2.2);
    for (let i = 0; i < this.propBump.length; i++) this.propBump[i] = Math.max(0, this.propBump[i] - dt * 1.5);
    for (const state of this.treeStates) {
      state.shake = Math.max(0, state.shake - dt * 0.9);
      for (let i = 0; i < state.fruitRegrow.length; i++) state.fruitRegrow[i] = Math.max(0, state.fruitRegrow[i] - dt);
      // 松柏的雪慢慢落回来
      state.snow = Math.min(1, state.snow + dt / 25);
      if (!state.birdHome && state.birdBackIn > 0) {
        state.birdBackIn -= dt;
        if (state.birdBackIn <= 0) state.birdHome = true;
      }
    }
    for (let i = this.magpies.length - 1; i >= 0; i--) {
      const b = this.magpies[i];
      b.life -= dt;
      b.flap += dt * 18;
      b.vy += 12 * dt; // 先往上冲，再慢慢平飞
      b.x += b.vx * dt;
      b.y += Math.min(b.vy, 4) * dt;
      if (b.life <= 0) this.magpies.splice(i, 1);
    }
    this.updateWalkers(dt);
    this.updatePops();

    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > this.width + 60) {
        c.x = this.siderRight - 60;
        c.y = this.bandY - 34 - Math.random() * 50;
      }
    }
    const snowTop = this.roofTop - SNOW_BAND;
    for (const f of this.flakes) {
      f.y += f.vy * dt;
      if (f.y > this.groundY + 4) Object.assign(f, makeFlake(this.width, snowTop, this.groundY, false));
    }

    // 烟花：排队的按时升空，升到顶炸开
    for (let i = this.pendingShells.length - 1; i >= 0; i--) {
      if (this.pendingShells[i].at <= this.time) {
        this.shells.push(launchShell(this.pendingShells[i].x, this.groundY - 40, this.height));
        this.pendingShells.splice(i, 1);
        playFirework(0.9);
      }
    }
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.vy += 260 * dt;
      s.y += s.vy * dt;
      if (s.y <= s.burstY || s.vy >= 0) {
        burstShell(s, this.particles);
        this.shells.splice(i, 1);
      }
    }
    stepParticles(this.particles, dt);
    this.trimParticles();
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const t = this.floatTexts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      if (t.life <= 0) this.floatTexts.splice(i, 1);
    }
    this.finaleCooldown = Math.max(0, this.finaleCooldown - dt);
    this.wiggle = Math.max(0, this.wiggle - dt * 1.1);
    this.mouth = Math.max(0, this.mouth - dt * 1.6);
    this.boost = Math.max(0, this.boost - dt * 0.4);
    this.pearlFlare = Math.max(0, this.pearlFlare - dt * 1.5);
    // 鼠标不动、下面的页面变了（滚动、翻页、弹窗关掉）也要跟上，所以隔一会儿按最后的位置重查
    this.controlCheckIn -= dt;
    if (this.pointer && this.controlCheckIn <= 0) {
      this.controlCheckIn = 0.25;
      this.overPageControl = this.isPageControlAt(this.pointer.x, this.pointer.y);
    }
    const peekTarget = this.overPageControl ? 0.15 : 1;
    this.hutongAlpha += (peekTarget - this.hutongAlpha) * Math.min(1, dt * 8);
  }

  /** 鞭炮一声声炸：炸点沿竿头那挂鞭往上走，每声一小团火星 + 红纸屑 */
  private updatePops(): void {
    for (let i = this.pendingPops.length - 1; i >= 0; i--) {
      const pop = this.pendingPops[i];
      if (pop.at > this.time) continue;
      this.pendingPops.splice(i, 1);
      const w = pop.walker;
      if (!this.walkers.includes(w)) continue;
      const local = { x: w.x + w.dir * 16 * w.scale, y: this.walkerGround - (22 + Math.random() * 12) * w.scale };
      const s = this.toScreen(local.x, local.y);
      this.burst(s.x, s.y, 5, 'spark', 40);
      this.burst(s.x, s.y, 3, 'confetti');
    }
  }

  /** 开一场巡游：从屏幕一侧进场，龙珠在前面领跑 */
  private startParade(): void {
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const entryX = dir === 1 ? this.siderRight - 40 : this.width + 40;
    this.dragon = createDragon(entryX, this.bandY, dir === 1 ? 0 : Math.PI);
    this.parade = { dir, leadX: entryX + dir * 90, t: 0 };
    this.pearl = { x: this.parade.leadX, y: this.bandY };
    this.grabbed = false;
  }

  private updateDragon(dt: number): void {
    if (!this.dragon) {
      this.nextParadeIn -= dt;
      if (this.nextParadeIn <= 0) this.startParade();
      return;
    }
    const parade = this.parade;
    parade.t += dt;
    // 鼠标靠近龙珠就拿住它，离远了才松手（松手半径放大一截，免得在边界上反复抢）
    const pointer = this.pointer;
    if (pointer) {
      const d = Math.hypot(pointer.x - this.pearl.x, pointer.y - this.pearl.y);
      if (!this.grabbed && d < GRAB_RADIUS && parade.t < 70) this.grabbed = true;
      else if (this.grabbed && d > GRAB_RADIUS * 1.8) this.grabbed = false;
    } else {
      this.grabbed = false;
    }
    // 巡游超过 70 秒强制放手：不然一直有人逗着，龙永远不退场
    if (parade.t >= 70) this.grabbed = false;

    let goal: Vec;
    if (this.grabbed && pointer && this.pointerOnHead(pointer)) {
      // 鼠标移到龙头上时龙珠原地不动：跟着鼠标走的话龙珠会盖在龙头上，龙头永远点不中
      goal = { x: this.pearl.x, y: this.pearl.y };
      parade.leadX = this.pearl.x;
    } else if (this.grabbed && pointer) {
      // 叠一点上下浮动：龙头停住后跟着微微起伏，看着是活的
      goal = { x: pointer.x, y: Math.min(pointer.y, this.groundY - 30) + Math.sin(this.time * 2.2) * 3 };
      parade.leadX = this.pearl.x;
    } else {
      parade.leadX += parade.dir * (78 + this.boost * 70) * dt;
      goal = { x: parade.leadX, y: this.bandY + Math.sin(parade.leadX * 0.011) * 22 + Math.sin(this.time * 1.7) * 6 };
    }
    // 龙珠自己也有惯性，跟手但不粘手
    this.pearl.x += (goal.x - this.pearl.x) * Math.min(1, dt * 6);
    this.pearl.y += (goal.y - this.pearl.y) * Math.min(1, dt * 6);

    steer(this.dragon, this.pearl, dt, {
      maxSpeed: 118 + this.boost * 90,
      turnRate: 2.4 + this.boost,
      // 拿着龙珠时游到嘴边就停，龙珠停在龙头前一点
      hold: this.grabbed ? HOLD_DISTANCE : undefined,
    });

    // 整条龙都出了屏幕、龙珠也走远了就收场，过一阵再来
    const segs = this.dragon.segments;
    const out =
      parade.dir === 1
        ? segs.every((s) => s.x > this.width + 40) && this.pearl.x > this.width + 40
        : segs.every((s) => s.x < this.siderRight - 40) && this.pearl.x < this.siderRight - 40;
    if (out && !this.grabbed) {
      this.dragon = null;
      this.nextParadeIn = PARADE_GAP_MIN + Math.random() * PARADE_GAP_SPREAD;
    }
  }

  /** 鸽群隔 25~45 秒飞过一次，从屏幕一侧进、另一侧出 */
  private updateFlock(dt: number): void {
    const left = this.siderLocal;
    const right = this.layout.width;
    if (this.flock) {
      updateFlock(this.flock, dt);
      if (flockGone(this.flock, left, right)) {
        this.flock = null;
        this.nextFlockIn = 25 + Math.random() * 20;
      }
      return;
    }
    this.nextFlockIn -= dt;
    if (this.nextFlockIn > 0) return;
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const y = this.layout.groundY - 115 - Math.random() * 35;
    this.flock = createFlock(dir === 1 ? left - 60 : right + 60, y, dir);
  }

  /**
   * 同一种人同屏只出现一个：两个卖糖葫芦的、两队舞狮同时在街上，看着像复制粘贴。
   * 街上已有的种类不再挑；全都在街上了就返回 null，这回不来人
   */
  private nextWalkerKind(): WalkerKind | null {
    const present = new Set(this.walkers.map((w) => w.kind));
    const free = WALKER_WEIGHTS.filter(([k]) => !present.has(k));
    return free.length > 0 ? pickWeighted(free) : null;
  }

  private updateWalkers(dt: number): void {
    this.spawnIn -= dt;
    const left = this.siderLocal;
    const right = this.layout.width;
    if (this.spawnIn <= 0) {
      this.spawnIn = 3.5 + Math.random() * 5;
      if (this.walkers.length < MAX_WALKERS) {
        const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
        const kind = this.nextWalkerKind();
        if (kind) this.walkers.push(createWalker(kind, dir === 1 ? left - 40 : right + 40, dir));
      }
    }
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i];
      // 被点时只在蹦那一下停住，落地接着走，话边走边说
      const walking = w.hop <= 0;
      if (walking) {
        // 舞狮走走停停：摇头、人立、伏低时停在原地，扑那一下往前窜
        const pace = w.kind === 'lionDance' ? lionPose(w, this.time).pace : 1;
        w.x += w.dir * w.speed * pace * dt;
        w.phase += dt * (w.kind === 'bike' ? w.speed * 0.15 : w.speed * 0.3) * Math.max(pace, w.kind === 'lionDance' ? 0.3 : 1);
      }
      w.hop = Math.max(0, w.hop - dt * 2.4);
      w.sayFor = Math.max(0, w.sayFor - dt);
      if (w.sayFor <= 0) w.say = null;
      if (w.x < left - 60 || w.x > right + 60) this.walkers.splice(i, 1);
    }
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    // 侧边栏上一律不画：龙从侧边栏右沿「钻出来」，像是从墙后游进画面
    ctx.beginPath();
    ctx.rect(this.siderRight, 0, this.width - this.siderRight, this.height);
    ctx.clip();

    for (const c of this.clouds) drawCloud(ctx, c.x, c.y, c.scale, 0.5);
    // 远景古建筑画在龙后面：龙从远处的塔前游过去
    ctx.save();
    ctx.globalAlpha = this.hutongAlpha;
    ctx.scale(this.scale, this.scale);
    this.drawSkylineLayer();
    ctx.restore();
    drawShells(ctx, this.shells);
    drawParticles(
      ctx,
      this.particles.filter((p) => p.kind === 'spark'),
    );
    if (this.dragon) this.drawDragon();
    drawFlakes(ctx, this.flakes, this.time, this.roofTop - SNOW_BAND);

    ctx.globalAlpha = this.hutongAlpha;
    ctx.save();
    ctx.scale(this.scale, this.scale);
    this.drawHutong();
    ctx.restore();
    ctx.globalAlpha = 1;

    drawParticles(
      ctx,
      this.particles.filter((p) => p.kind !== 'spark'),
    );
    for (const w of this.walkers) {
      if (!w.say) continue;
      const s = this.toScreen(w.x, this.walkerGround - 42 * w.scale);
      drawBubble(ctx, { text: w.say, x: s.x, y: s.y }, Math.min(1, w.sayFor / 0.3));
    }
    drawFloatTexts(ctx, this.floatTexts);
    ctx.restore();
  }

  private drawDragon(): void {
    const ctx = this.ctx;
    const dragon = this.dragon;
    if (!dragon) return;
    const pose = poseDragon(dragon, this.time, this.wiggle);
    drawDragonBody(ctx, pose, this.radii, this.time);
    drawDragonHead(ctx, pose, dragon.heading, this.time, Math.max(this.mouth, this.grabbed ? 0.35 : 0));
    // 龙珠最后画：龙追上来衔住它时，珠子在嘴边亮着而不是被龙头盖住
    drawPearl(ctx, this.pearl.x, this.pearl.y, PEARL_RADIUS, this.time, this.pearlFlare, this.grabbed);
  }

  /** 胡同整体（本地坐标，调用方已乘好缩放） */
  private drawHutong(): void {
    const ctx = this.ctx;
    const g = this.layout.groundY;
    const modules = this.layout.modules;
    const left = this.siderLocal - 20;
    const visible = (x: number, w: number) => x + w >= left;

    // 中景：院里的房子和烟囱，压在前排院墙后面，不跟远景一起渐隐
    drawMidHouses(ctx, this.layout.midHouses, g);
    drawChimneys(ctx, this.layout.chimneys, g);
    this.drawStreet();
    // 树先画：树干的下半截要被墙挡住
    this.layout.trees.forEach((tree, i) => {
      if (visible(tree.x - tree.r, tree.r * 2)) drawTree(ctx, tree, this.treeShapes[i], this.treeStates[i], this.time);
    });
    // 退后一进的先画，贴路沿的压在上面；贴路沿那块往两边退后的墙上投影
    for (const depth of [1, 0] as const) {
      modules.forEach((m, i) => {
        if (m.setback !== depth || !visible(m.x, m.w)) return;
        this.drawModule(m, i);
      });
      if (depth === 1) this.drawShadows();
    }
    // 门口的石狮 / 门墩
    this.layout.regions.forEach((r, i) => {
      if (r.kind !== 'lion') return;
      const gate = modules[r.module];
      drawLion(ctx, r, gate.kind === 'gate' && r.x < gate.x + gate.w / 2, this.lionBounce[i]);
    });
    modules.forEach((m) => {
      if (m.kind !== 'gate' || m.guard !== 'drum') return;
      const door = this.layout.regions.find((r) => r.kind === 'door' && modules[r.module] === m);
      if (!door) return;
      drawDrumStone(ctx, door.x - 18, moduleBase(m, g));
      drawDrumStone(ctx, door.x + door.w + 4, moduleBase(m, g));
    });
    // 墙根一溜积雪：门口扫开了，只有院墙底下还留着
    modules.forEach((m, i) => {
      if (m.kind === 'wall' && visible(m.x, m.w)) drawSnowCap(ctx, m.x + 2, m.x + m.w - 2, moduleBase(m, g), 2.2, i * 17 + 5);
    });
    this.layout.props.forEach((p, i) => {
      if (visible(p.x, p.w)) drawStreetProp(ctx, p, this.propBump[i], this.time);
    });
    for (const l of this.lanterns) drawLantern(ctx, l, this.time);
    for (const k of this.kidGroups) if (visible(k.x - 40, 80)) drawKidGroup(ctx, k, this.kidGround, this.time);
    for (const b of this.magpies) drawMagpie(ctx, b.x, b.y, b.dir, b.flap);
    // 行人按 y 不变、按种类分前后：骑车的、舞狮的走在外侧，画在最后
    const order = this.walkers.slice().sort((a, b) => Number(a.kind === 'bike' || a.kind === 'lionDance') - Number(b.kind === 'bike' || b.kind === 'lionDance'));
    for (const w of order) drawWalker(ctx, w, this.walkerGround, this.time);
  }

  /**
   * 远景往上渐隐成透明：顶上完全化进页面底色，往下越来越实。
   * 渐隐必须整层一起做：逐个形状调透明度的话，叠在一起的屋顶和柱子会互相透出来
   */
  private buildSkylineLayer(dpr: number): HTMLCanvasElement | null {
    if (typeof document.createElement !== 'function') return null;
    const layer = document.createElement('canvas');
    const ctx = layer.getContext('2d');
    if (!ctx) return null;
    const k = this.scale * dpr;
    const top = this.layout.groundY - SKYLINE_BAND;
    layer.width = Math.ceil(this.layout.width * k);
    layer.height = Math.ceil(SKYLINE_BAND * k);
    ctx.setTransform(k, 0, 0, k, 0, -top * k);
    this.paintFar(ctx);
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createLinearGradient(0, top, 0, this.layout.groundY);
    fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    fade.addColorStop(0.3, 'rgba(0, 0, 0, 0.45)');
    fade.addColorStop(0.65, 'rgba(0, 0, 0, 0.8)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0.9)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, top, this.layout.width, SKYLINE_BAND);
    return layer;
  }

  /** 远处由远及近：古建筑 → 院里老树 */
  private paintFar(ctx: CanvasRenderingContext2D): void {
    const g = this.layout.groundY;
    drawSkyline(ctx, this.layout.skyline, g);
    drawYardTrees(ctx, this.layout.yardTrees, g);
  }

  private drawSkylineLayer(): void {
    const g = this.layout.groundY;
    if (this.skylineLayer) this.ctx.drawImage(this.skylineLayer, 0, g - SKYLINE_BAND, this.layout.width, SKYLINE_BAND);
    else this.paintFar(this.ctx);
    // 天上的东西也在龙后面：炊烟、鸽群
    drawSmoke(this.ctx, this.layout.chimneys, this.layout.groundY, this.time, this.siderLocal - 20);
    drawPigeons(this.ctx, this.flock, this.time);
  }

  private drawModule(m: HutongModule, i: number): void {
    const ctx = this.ctx;
    const g = this.layout.groundY;
    const seed = i * 131 + 7;
    switch (m.kind) {
      case 'gate':
        drawGate(ctx, m, g, this.doorOpen[i], seed);
        break;
      case 'smallDoor':
        drawSmallDoor(ctx, m, g, this.doorOpen[i], seed);
        break;
      case 'shop':
        drawShop(ctx, m, g, this.time, this.shake[i], seed);
        break;
      default:
        drawWallModule(ctx, m, g, seed);
        break;
    }
  }

  /** 贴路沿的那块往相邻的退后墙面上投一道影 */
  private drawShadows(): void {
    const g = this.layout.groundY;
    const modules = this.layout.modules;
    modules.forEach((m, i) => {
      if (m.setback !== 0) return;
      for (const [n, dir] of [
        [modules[i - 1], -1],
        [modules[i + 1], 1],
      ] as const) {
        if (!n || n.setback !== 1) continue;
        const base = moduleBase(n, g);
        drawCastShadow(this.ctx, dir === 1 ? m.x + m.w : m.x, base - n.h, base, dir);
      }
    });
  }

  /** 石板路：路沿、错缝石板、扫到路边的残雪、鞭炮红纸屑 */
  private drawStreet(): void {
    const ctx = this.ctx;
    const g = this.layout.groundY;
    const left = Math.max(0, this.siderLocal);
    const right = this.layout.width;
    const bottom = this.height / this.scale;
    // 从墙根往上多铺一截：退后一进的墙根比路沿高，中间那条要露出路面
    ctx.fillStyle = '#a49c92';
    ctx.fillRect(left, g - SETBACK_RISE - 1, right - left, bottom - g + SETBACK_RISE + 1);
    ctx.fillStyle = '#8f877d';
    ctx.fillRect(left, g, right - left, 1.5);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    const mid = g + (bottom - g) / 2;
    ctx.moveTo(left, mid);
    ctx.lineTo(right, mid);
    for (let x = 0; x < right; x += 22) {
      if (x < left - 22) continue;
      const off = Math.floor(x / 22) % 2 ? 11 : 0;
      ctx.moveTo(x + off + 0.5, g + 1.5);
      ctx.lineTo(x + off + 0.5, mid);
      ctx.moveTo(x + 11 - off + 0.5, mid);
      ctx.lineTo(x + 11 - off + 0.5, bottom);
    }
    ctx.stroke();
    // 路面上零星的残雪片，被踩实了，带点灰
    ctx.fillStyle = 'rgba(245, 248, 252, 0.85)';
    for (let x = 13; x < right; x += 53) {
      if (x < left) continue;
      const y = g + 3 + ((x * 13) % 7);
      ctx.beginPath();
      ctx.ellipse(x, y, 5 + ((x * 7) % 5), 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#d0302a';
    for (let x = 7; x < right; x += 37) {
      if (x < left) continue;
      const y = g + 3 + ((x * 7) % 9);
      ctx.fillRect(x, y, 2.2, 1.3);
      ctx.fillRect(x + 8, y + 2, 1.3, 1.3);
    }
  }
}
