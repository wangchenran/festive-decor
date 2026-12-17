/**
 * 右下角的圣诞场景：圣诞树 + 彩灯 + 礼物 + 底部积雪 + 飘雪 + 来回铲雪的小铲车。
 *
 * 全部画在一块 canvas 上（整屏、pointer-events: none）：雪花要从屏幕顶上飘下来，
 * 所以 canvas 不能只占底部那一条。积雪规则在 snowField.ts，这里只管画和推进时间。
 */
import {
  COLUMN_WIDTH,
  MAX_DEPTH,
  PLOWED_DEPTH,
  addSnowAt,
  averageDepthBetween,
  createSnowField,
  depthAt,
  dumpSnow,
  plowStrip,
  relax,
  resizeSnowField,
  type SnowField,
} from './snowField';
import { drawSantaHat, drawSnowball, drawSnowman, roundRect } from './sprites';
import { hitTest, type HitTarget } from './hitTest';
import { playHorn, playJingle } from './sound';

/** 树的本地总高（树干底到星芒顶），命中判定和光晕都按它算 */
const TREE_HEIGHT = 180;
const SCARF_COLORS = ['#e8453c', '#4ea8ff', '#9254de', '#1f9d55'];

/** 雪人尺寸分档。纯随机会撞到一块去，分档再抖动才看得出一个个大小不同 */
const SNOWMAN_SIZES = [0.98, 0.78, 0.6, 0.47];
/** 砸一下掉多少血，三下塌完 */
const SNOWBALL_DAMAGE = 0.36;
/** 停手多久开始自己堆回去 */
const SNOWMAN_RECOVER_DELAY = 2.5;

interface Snowman {
  x: number;
  /** 脚下的 y（屏幕坐标），站在最远那层雪堆的面上 */
  y: number;
  scale: number;
  /** 横向胖瘦，让同尺寸的也不一样 */
  squashX: number;
  scarf: string;
  /** 点击玩法：欢呼（蹦一下）或当靶子（被雪球砸塌），随机分配 */
  kind: 'cheer' | 'target';
  /** 悬停挥手、点击弹跳，各自衰减 */
  wave: number;
  bounce: number;
  /** 被砸塌的程度 0~1，以及停手后开始恢复的倒计时 */
  damage: number;
  recoverIn: number;
}

/** 砸向雪人的雪球，抛物线飞过去，落点才结算伤害 */
interface Projectile {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** 0→1 的飞行进度 */
  progress: number;
  duration: number;
  spin: number;
  radius: number;
  target: Snowman;
}

/**
 * 点树弹出的吉利话，掺一半开发自己的心愿。
 * emoji 一律不带变体选择符（U+FE0F）：带的那些在部分系统上会掉成黑白字形。
 */
const LUCKY_WORDS = [
  '功德+1 🙏',
  '好运+1 🍀',
  '暴富+1 💰',
  '平安+1 🧸',
  '顺利+1 ✨',
  '健康+1 💪',
  '🎉 圣诞快乐 🎄',
  '产品大卖 🍾',
  '礼物+1 🎁',
  '铃儿响+1 🔔',
  '雪人+1 ⛄',
  '灵感+1 💡',
  '咖啡续杯+1 ☕',
  '涨薪+1 📈',
  '年终奖+1 🧧',
  '部署一次通过+1 🖥️',
  '早下班+1 🛵',
  '不加班+1 🎊',
  '睡到自然醒+1 🌞',
  '脱单+1 💞',
  '瘦三斤+1 🥗',
  '锦鲤附体 🐠',
  '心想事成 🌟',
  '需求不变更+1 🧘',
  '一次过测试+1 ✅',
  '零 bug+1 🐛',
  '发版成功+1 🚀',
  'CI 全绿+1 🟢',
  '合并无冲突+1 🔀',
  'review 一把过+1 👍',
  '线上零告警+1 🔕',
  '不被半夜叫醒+1 😴',
  '文档是最新的+1 📘',
  'star +1 ⭐',
  '压测全通过+1 🏆',
];
const LUCKY_COLORS =['#d4380d', '#d48806', '#237804', '#0958d9', '#9e1068'];

interface FloatText {
  x: number;
  y: number;
  vy: number;
  life: number;
  text: string;
  color: string;
}

interface Sparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
}

/** 彩灯配色：红绿金 + 冷色点缀，六色循环 */
const LIGHT_COLORS = ['#ff4d4f', '#ffd666', '#5bd63f', '#4ea8ff', '#ff85c0', '#fff1b8'];
const GIFT_COLORS = [
  { box: '#e8453c', ribbon: '#ffd666' },
  { box: '#4ea8ff', ribbon: '#fff1f0' },
  { box: '#9254de', ribbon: '#5bd63f' },
  { box: '#52c41a', ribbon: '#ffd666' },
];

/**
 * 四层树冠，树的本地坐标（原点在树干底、y 向上为负）。
 * 彩灯布点和树冠绘制共用这一份：各存一份的话加减层数必然漂。
 *
 * 每层的 top 都落在上一层的 top..bottom 区间内 —— 层与层要交叠，
 * 不交叠会露出上层的尖顶，看着像四棵小树摞起来。
 */
const TIERS = [
  { halfWidth: 74, top: -64, bottom: -16, lights: 11 },
  { halfWidth: 61, top: -96, bottom: -50, lights: 9 },
  { halfWidth: 47, top: -126, bottom: -84, lights: 7 },
  { halfWidth: 32, top: -152, bottom: -114, lights: 5 },
];
const STAR_Y = -164;

/** 礼物盒。点击要判断「点的是哪个盒子」，所以尺寸不能只写在绘制里 */
/**
 * 礼物盒分两排：
 * - `back` 画在树冠之前，被树冠压住一点，看着是堆在树后
 * - `front` 画在树冠**之后**（连彩灯一起盖住），又大又低、位置与后排错开，
 *   才读得出是摆在树前面
 *
 * `drop` 是底线往下移的量：局部坐标 y 越大越靠屏幕下方，也就越靠前。
 * 别给太大，底部那层雪是在树之后画的，沉太多整个盒子会被雪埋掉。
 */
const GIFT_BOXES: Array<{
  cx: number;
  w: number;
  h: number;
  row: 'back' | 'front';
  drop?: number;
}> = [
  { cx: -56, w: 36, h: 28, row: 'back' },
  { cx: -20, w: 26, h: 22, row: 'back' },
  { cx: 24, w: 34, h: 27, row: 'back' },
  { cx: 60, w: 24, h: 20, row: 'back' },
  { cx: -40, w: 32, h: 25, row: 'front', drop: 5 },
  { cx: 0, w: 40, h: 32, row: 'front', drop: 6 },
  { cx: 36, w: 26, h: 21, row: 'front', drop: 3 },
  { cx: 64, w: 30, h: 25, row: 'front', drop: 6 },
];

/**
 * 每层树冠上的两条挂饰，都是从左到右下垂的弧线：
 * - 彩灯串在本层 62% 高度处，灯泡挂在电线上
 * - 金珠串在 40% 处
 * 灯原先是在树冠里随机撒点，配上半透明画法，暗下去的灯在绿底上是一团灰褐色。
 *
 * `depth` 是在本层 top..bottom 之间的比例；两端收进轮廓 92% 以内，
 * 轮廓本身是二次曲线（控制点在中高处），比例 s 处的半宽是 `edgeAt(s)`。
 */
const LIGHT_STRING = { depth: 0.62, sag: 6 };
const BEAD_STRING = { depth: 0.4, sag: 5 };

/** 比例 s 处树冠轮廓的半宽系数，与 drawTier 的斜边曲线一致 */
function edgeAt(s: number): number {
  return 0.42 * 2 * s * (1 - s) + s * s;
}

/** 某层某条挂饰的弧线：返回 t∈[0,1] 处的点 */
function stringPoint(
  tier: (typeof TIERS)[number],
  spec: { depth: number; sag: number },
  t: number,
): { x: number; y: number } {
  const y = tier.top + (tier.bottom - tier.top) * spec.depth;
  const half = tier.halfWidth * edgeAt(spec.depth) * 0.92;
  return { x: (2 * t - 1) * half, y: y + spec.sag * 4 * t * (1 - t) };
}

/** 实心挂球：不闪，和会闪的彩灯一起才像挂满了东西。位置落在两条挂饰之间的空当 */
const BAUBLES = [
  { x: -31, y: -40.5, r: 5, color: '#e8453c' },
  { x: 30, y: -40, r: 4.5, color: '#ffd666' },
  { x: -26, y: -74.5, r: 4.5, color: '#4ea8ff' },
  { x: 26, y: -74, r: 4, color: '#ff85c0' },
  { x: 20, y: -106, r: 3.8, color: '#e8453c' },
];

const PLOW_SPEED = 72; // px/s
/** 雪球半径范围（本地单位，乘 plowScale 落到屏幕） */
const BALL_MIN_R = 7;
const BALL_MAX_R = 26;
/**
 * 雪球长到最大所需的卷雪量。
 *
 * **单位是「各列雪深之和」，不是像素面积** —— `plowStrip` 累加的是深度差，
 * 换算成面积得再乘列宽，两者差六倍。
 *
 * 1200 是按节奏定的，不是按体积守恒：实测一趟横穿能卷到 1000~2400（首趟雪厚最多），
 * 所以雪球差不多在推到对面时长满。按球自身体积（约 270）定的话四秒就满了，
 * 剩下的路程里它一直是最大，看不出「慢慢变大」。
 */
const BALL_FULL_CARRY = 1200;
/**
 * 一片雪花落地贡献的雪深。偏大是故意的：按真实比例的话积雪几分钟都看不出变化，
 * 现在铲车一个来回（约 45s）之后地面能明显厚一层。
 */
const FLAKE_SNOW_GAIN = 9;

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  sway: number;
  swaySpeed: number;
  phase: number;
  alpha: number;
  /** 初始朝向与自转速度：六角冰晶不转的话像贴上去的图标 */
  spin: number;
  spinSpeed: number;
  /** 晶型：0 枝状 / 1 六瓣花 / 2 素六角 / 3 六角板，同屏混着出现 */
  variant: 0 | 1 | 2 | 3;
  /** 枝状晶的小叉对数与张角，同一晶型之间也要有差别 */
  branchPairs: 1 | 2;
  branchSpread: number;
}

interface Light {
  x: number;
  y: number;
  color: string;
  speed: number;
  phase: number;
  /** 不规则闪动：每盏灯自带一个「跳变」节奏，不是统一的呼吸 */
  jitter: number;
}

export class ChristmasScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  private width = 0;
  private height = 0;
  private field: SnowField;
  private flakes: Flake[] = [];
  private lights: Light[] = [];

  /** 铲车：位置、朝向、累计行进距离（用来转轮子）、雪球里卷进去的雪量 */
  private plowX = 120;
  private plowDir: 1 | -1 = 1;
  private plowTravel = 0;
  private plowCarry = 0;
  private ballSpin = 0;
  /** 雪球轮廓的起伏量，整局固定：每帧重算的话球会抖成一团沸腾的果冻 */
  private readonly ballBumps = Array.from({ length: 22 }, () => Math.random() * 2 - 1);
  /**
   * 车轮与雪球**共用**的地面高度，且做了时间平滑（相当于悬挂）。
   * 两者各自取深度会错位，不平滑则会随落雪一跳一跳。
   */
  private plowGround = 0;
  /** 点击铲车后的加速余量，1→0 衰减 */
  private plowBoost = 0;
  /** 点击铲车后的鸣笛波纹计时，>0 时画 */
  private honk = 0;

  private snowmen: Snowman[] = [];
  private sparkles: Sparkle[] = [];
  private projectiles: Projectile[] = [];
  private floatTexts: FloatText[] = [];
  private lastLucky = -1;
  /** 礼物盒各自的弹跳余量 */
  private giftBounce = GIFT_BOXES.map(() => 0);
  /** 整棵树的兴奋度：悬停维持、点击拉满，驱动彩灯亮度与光晕 */
  private treeExcite = 0;
  private pointer: { x: number; y: number } | null = null;
  private pointerDown = false;
  private hover: HitTarget = null;

  private raf = 0;
  private reportedError = false;
  private lastTs = 0;
  private time = 0;
  private relaxAccum = 0;
  private readonly onResize = () => this.resize();
  private readonly onPointerMove = (e: PointerEvent) => {
    this.pointer = { x: e.clientX, y: e.clientY };
    this.hover = this.hitTestAt(e.clientX, e.clientY);
    if (this.hover === 'snowman') this.wakeSnowmanAt(e.clientX, e.clientY);
  };
  private readonly onPointerDown = (e: PointerEvent) => {
    this.pointerDown = true;
    this.pointer = { x: e.clientX, y: e.clientY };
    this.handleClick(e.clientX, e.clientY);
  };
  private readonly onPointerUp = () => {
    this.pointerDown = false;
  };
  private readonly onPointerLeave = () => {
    this.pointer = null;
    this.pointerDown = false;
    this.hover = null;
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d context 不可用');
    this.ctx = ctx;
    this.field = createSnowField(window.innerWidth);
    this.buildLights();
  }

  start(): void {
    this.resize();
    window.addEventListener('resize', this.onResize);
    // 「减少动态效果」的取舍在上层 ThemeDecoration 做（命中就整个不渲染），
    // 这里一旦挂载就一定播放 —— 只画一帧静止画面的表现是「元素都在但不动」，
    // 看着完全像坏了
    // 全部挂在 window 上且 passive：canvas 自己不收事件，页面点击照旧
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerdown', this.onPointerDown, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp, { passive: true });
    window.addEventListener('pointercancel', this.onPointerUp, { passive: true });
    document.addEventListener('pointerleave', this.onPointerLeave, { passive: true });
    this.lastTs = performance.now();
    const loop = (ts: number) => {
      // 先把下一帧排上再算这一帧：排在后面的话，update/draw 里任何一次异常
      // 都会把整条 rAF 链掐断，表现就是画面彻底冻住且毫无提示
      this.raf = requestAnimationFrame(loop);
      // 上限 0.05：切回标签页时别一帧跳过头。
      // 下限 0：rAF 给的是**这一帧开始渲染**的时刻，可能早于 start() 里记下的
      // performance.now()，首帧 dt 会是负数 —— 时间倒流会让 this.time 变负，
      // 下游任何「按时间推导的整数索引」都会取到负值（JS 的 % 对负数返回负余数）
      const dt = Math.min(Math.max(ts - this.lastTs, 0) / 1000, 0.05);
      this.lastTs = ts;
      this.time += dt;
      try {
        this.update(dt);
        this.draw();
      } catch (error) {
        // 只报一次：真坏了的话每帧一条会把控制台冲爆，反而找不到第一条
        if (!this.reportedError) {
          this.reportedError = true;
          console.error('[ChristmasScene] 绘制异常，装饰层已降级', error);
        }
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    document.removeEventListener('pointerleave', this.onPointerLeave);
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    // CSS 尺寸写成 innerWidth 而不是留着 100%：固定定位元素的 100% 不含滚动条宽度，
    // 和 backing store 差那十几像素，画面会被整体拉伸
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.field = resizeSnowField(this.field, this.width);
    this.buildFlakes();
    this.buildSnowmen();
    const [left, right] = this.ballFrontRange;
    this.plowX = Math.max(left + 60, Math.min(right - 60, this.plowX));
    // 地面高度直接给定值，不能留 0 让平滑去追：那样车会从屏幕顶上飘下来
    this.plowGround =
      this.height -
      Math.max(PLOWED_DEPTH, averageDepthBetween(this.field, this.plowX - 30, this.plowX + 60));
  }

  private buildFlakes(): void {
    const target = Math.round(Math.min(190, Math.max(60, this.width / 9)));
    const make = (): Flake => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      r: 1.2 + Math.random() * 2.4,
      vy: 22 + Math.random() * 48,
      sway: 6 + Math.random() * 20,
      swaySpeed: 0.4 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.45 + Math.random() * 0.5,
      spin: Math.random() * Math.PI * 2,
      spinSpeed: (Math.random() - 0.5) * 1.2,
      variant: Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3,
      branchPairs: Math.random() < 0.5 ? 1 : 2,
      branchSpread: 0.65 + Math.random() * 0.5,
    });
    if (this.flakes.length > target) this.flakes.length = target;
    while (this.flakes.length < target) this.flakes.push(make());
  }

  /**
   * 远景雪人：站在最远那层雪堆上，前面还有一层雪盖住脚，才有纵深。
   * 位置按屏宽等分再抖动，避免挤在一起；树那一片留空。
   */
  private buildSnowmen(): void {
    const limit = this.treeBaseX - 104 * this.treeScale;
    const count = this.width < 900 ? 2 : this.width < 1500 ? 3 : 4;
    const kept = this.snowmen.slice(0, count);
    // 先打乱整套档位再取前 count 个：先截断的话窄屏上永远只拿到最大的那两档
    const sizes = SNOWMAN_SIZES.slice().sort(() => Math.random() - 0.5);
    this.snowmen = [];
    for (let i = 0; i < count; i++) {
      const slot = ((i + 0.5) / count) * limit;
      const x = Math.min(limit - 30, Math.max(40, slot + (Math.random() - 0.5) * 60));
      const previous = kept[i];
      this.snowmen.push({
        x,
        y: this.height - this.field.backLayers[0][Math.round(x / this.field.columnWidth)] * 0.55,
        scale: sizes[i % sizes.length] * (0.92 + Math.random() * 0.16),
        squashX: 0.92 + Math.random() * 0.18,
        scarf: SCARF_COLORS[i % SCARF_COLORS.length],
        kind: previous?.kind ?? (Math.random() < 0.5 ? 'cheer' : 'target'),
        wave: previous?.wave ?? 0,
        bounce: previous?.bounce ?? 0,
        damage: previous?.damage ?? 0,
        recoverIn: previous?.recoverIn ?? 0,
      });
    }
  }

  private hitTestAt(x: number, y: number): HitTarget {
    return hitTest(
      {
        treeBaseX: this.treeBaseX,
        treeBaseY: this.treeBaseY,
        treeScale: this.treeScale,
        treeHeight: TREE_HEIGHT,
        plowX: this.plowX,
        plowGroundY: this.height - depthAt(this.field, this.plowX),
        plowScale: this.plowScale,
        ballCenterX: this.ballCenterX,
        ballRadius: this.ballRadius,
        snowmen: this.snowmen,
        snowSurfaceY: this.height - depthAt(this.field, x),
      },
      x,
      y,
    );
  }

  private wakeSnowmanAt(x: number, y: number): void {
    for (const snowman of this.snowmen) {
      if (Math.abs(x - snowman.x) <= 22 * snowman.scale && y >= snowman.y - 62 * snowman.scale) {
        snowman.wave = 1;
      }
    }
  }

  /** 点击：各元素的玩法入口。canvas 不收事件，这里只是算出点在谁身上 */
  private handleClick(x: number, y: number): void {
    switch (this.hitTestAt(x, y)) {
      case 'tree':
        // 整树齐闪一次 + 一圈彩色雪尘 + 一句吉利话
        this.treeExcite = 1;
        this.burst(x, y, 18, LIGHT_COLORS);
        this.popLucky(x, y);
        playJingle();
        break;
      case 'gift': {
        // 点哪个盒子哪个跳，不是整堆一起跳
        let nearest = 0;
        let best = Infinity;
        GIFT_BOXES.forEach((box, i) => {
          const bx = this.treeBaseX + box.cx * this.treeScale;
          if (Math.abs(bx - x) < best) {
            best = Math.abs(bx - x);
            nearest = i;
          }
        });
        this.giftBounce[nearest] = 1;
        this.burst(x, y, 12, ['#ffd666', '#ff85c0', '#5bd63f', '#4ea8ff']);
        break;
      }
      case 'plow':
        this.plowBoost = 1;
        this.honk = 1;
        playHorn();
        break;
      case 'snowman':
        for (const snowman of this.snowmen) {
          if (Math.abs(x - snowman.x) > 22 * snowman.scale) continue;
          if (snowman.kind === 'cheer') {
            snowman.bounce = 1;
            snowman.wave = 1;
            this.burst(snowman.x, snowman.y - 44 * snowman.scale, 10, ['#ffffff', '#dce9f7']);
          } else {
            this.throwSnowballAt(snowman, x);
          }
        }
        break;
      case 'snow':
        // 往雪地里拍一坨雪：雪球下次路过会把它卷走
        addSnowAt(this.field, x, 26);
        this.burst(x, this.height - depthAt(this.field, x), 8, ['#ffffff', '#eaf4ff']);
        break;
      default:
        break;
    }
  }

  /**
   * 朝靶子雪人扔一个雪球。伤害在**落点**结算而不是点击那一刻，
   * 否则雪球还在空中雪人就先塌了，看着是「隔空打人」。
   * 起手点取屏幕下沿、鼠标那一侧，像是观众自己扔出去的。
   */
  private throwSnowballAt(target: Snowman, fromX: number): void {
    const side = fromX < target.x ? -1 : 1;
    this.projectiles.push({
      x0: target.x + side * (90 + Math.random() * 50),
      y0: this.height + 10,
      x1: target.x + (Math.random() - 0.5) * 10 * target.scale,
      y1: target.y - 32 * target.scale,
      progress: 0,
      duration: 0.42,
      spin: Math.random() * Math.PI,
      radius: 5 + Math.random() * 2.5,
      target,
    });
  }

  /** 随机一句，但不连着出同一句：三十多句里连续撞同一句很显眼 */
  private pickLucky(): string {
    let index = Math.floor(Math.random() * LUCKY_WORDS.length);
    if (index === this.lastLucky) index = (index + 1) % LUCKY_WORDS.length;
    this.lastLucky = index;
    return LUCKY_WORDS[index];
  }

  /** 弹一句吉利话往上飘。连点时左右错开，不然叠在一起看不清 */
  private popLucky(x: number, y: number): void {
    this.floatTexts.push({
      x: x + (Math.random() - 0.5) * 36,
      y: y - 10,
      vy: -46 - Math.random() * 16,
      life: 1.5,
      text: this.pickLucky(),
      color: LUCKY_COLORS[Math.floor(Math.random() * LUCKY_COLORS.length)],
    });
    if (this.floatTexts.length > 12) this.floatTexts.shift();
  }

  private burst(x: number, y: number, count: number, colors: string[]): void {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
      const speed = 40 + Math.random() * 110;
      this.sparkles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.5 + Math.random() * 0.6,
        size: 1.4 + Math.random() * 2.2,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
    // 粒子只是装饰，攒太多没意义，超了丢最老的
    if (this.sparkles.length > 160) this.sparkles.splice(0, this.sparkles.length - 160);
  }

  private buildLights(): void {
    this.lights = [];
    TIERS.forEach((tier, tierIndex) => {
      for (let i = 0; i < tier.lights; i++) {
        // 沿电线等距挂，两端各留半格，不贴着树冠边
        const point = stringPoint(tier, LIGHT_STRING, (i + 0.5) / tier.lights);
        this.lights.push({
          x: point.x,
          y: point.y,
          color: LIGHT_COLORS[(tierIndex * 3 + i) % LIGHT_COLORS.length],
          speed: 1.1 + Math.random() * 2.6,
          phase: Math.random() * Math.PI * 2,
          jitter: Math.random() * Math.PI * 2,
        });
      }
    });
  }

  private get treeScale(): number {
    const s = Math.min(this.width / 1280, this.height / 760);
    return Math.max(0.68, Math.min(1, s));
  }

  private get treeBaseX(): number {
    return this.width - 80 * this.treeScale - 26;
  }

  private get treeBaseY(): number {
    return this.height - 12;
  }

  /**
   * 折返判定用的是**雪球前缘**而不是车身位置：雪球滚到最大时直径有 50 多像素，
   * 按车身判定的话雪球会先撞进礼物堆里。
   * 左界给到 -2 是让雪球能把第 0 列也卷走，否则最左边那列永远积着。
   */
  private get ballFrontRange(): [number, number] {
    const right = Math.max(180, this.treeBaseX - 84 * this.treeScale);
    return [-2, right];
  }

  /**
   * 雪球半径（屏幕像素）。线性映射：按面积换算（开方）的话前几秒就长到七成，
   * 之后一路几乎不变，看着不像在一趟里慢慢滚大。
   */
  private get ballRadius(): number {
    const filled = Math.min(1, this.plowCarry / BALL_FULL_CARRY);
    return (BALL_MIN_R + (BALL_MAX_R - BALL_MIN_R) * filled) * this.plowScale;
  }

  /** 雪球圆心（屏幕坐标），贴在铲斗前方 */
  private get ballCenterX(): number {
    return this.plowX + this.plowDir * (34 * this.plowScale + this.ballRadius);
  }

  /** 车身与雪球的占地范围 */
  private isUnderPlow(x: number): boolean {
    const radius = this.ballRadius;
    const from = Math.min(this.plowX - 28 * this.plowScale, this.ballCenterX - radius);
    const to = Math.max(this.plowX + 28 * this.plowScale, this.ballCenterX + radius);
    return x >= from && x <= to;
  }

  private update(dt: number): void {
    // 树脚那一片不积雪：铲车在树左侧折返、铲不到这里，照常积下去几分钟后
    // 这段会顶到上限，把礼物和下层树冠一起埋掉
    const shelter = this.treeBaseX - 80 * this.treeScale;
    // 雪花飘落，落到雪面就并进积雪并回到屏幕顶上
    for (const f of this.flakes) {
      f.y += f.vy * dt;
      f.x += Math.sin(this.time * f.swaySpeed + f.phase) * f.sway * dt;
      this.repelFlake(f, dt);
      if (f.x < -10) f.x += this.width + 20;
      if (f.x > this.width + 10) f.x -= this.width + 20;
      const surface = this.height - depthAt(this.field, f.x);
      if (f.y >= surface) {
        // 车和雪球底下不积雪：那块地面被占着，而且一落雪就会把车顶起来
        if (f.x < shelter && !this.isUnderPlow(f.x)) {
          addSnowAt(this.field, f.x, FLAKE_SNOW_GAIN * (f.r / 2.2));
        }
        f.y = -8 - Math.random() * 40;
        f.x = Math.random() * this.width;
      }
    }

    this.updatePlow(dt);
    this.updateInteractions(dt);

    // 雪自己会塌：定期松弛，磨掉落点的针尖和铲斗留下的直角
    this.relaxAccum += dt;
    if (this.relaxAccum > 0.12) {
      relax(this.field.depths, 1, 0.2);
      this.relaxAccum = 0;
    }
  }

  private updatePlow(dt: number): void {
    const speed = PLOW_SPEED * (1 + this.plowBoost * 1.6); // 点一下会窜一段
    const step = speed * dt;
    this.plowX += step * this.plowDir;
    this.plowTravel += step;

    const radius = this.ballRadius;
    const center = this.ballCenterX;
    // 滚动角按「滚过的弧长 / 半径」算，雪球越大转得越慢，才像在地上滚
    this.ballSpin += (step / Math.max(6, radius)) * this.plowDir;

    // 整个车+球的占地范围取平均雪深当地面，再按悬挂行程平滑
    const footprint = averageDepthBetween(
      this.field,
      this.plowX - 26 * this.plowScale,
      center + radius,
    );
    const target = this.height - Math.max(PLOWED_DEPTH, footprint);
    this.plowGround += (target - this.plowGround) * Math.min(1, dt * 5);

    const [left, right] = this.ballFrontRange;
    const front = center + this.plowDir * radius;
    if ((this.plowDir === 1 && front >= right) || (this.plowDir === -1 && front <= left)) {
      // 推到头：雪球卸在原地，一部分摊成地上的雪堆，其余算推出画面外
      // 面积换成「深度之和」要除以列宽，否则卸下来的是一座齐腰高的雪山
      const volume = ((Math.PI * radius * radius) / COLUMN_WIDTH) * 0.35;
      dumpSnow(this.field, center - radius, center + radius, volume);
      this.plowCarry = 0;
      this.plowDir = this.plowDir === 1 ? -1 : 1;
      return;
    }

    // 雪球滚过的那条带子被卷走，留下薄薄一层
    const carved = plowStrip(this.field, center - radius * 0.85, center + radius * 0.85);
    this.plowCarry = Math.min(this.plowCarry + carved, BALL_FULL_CARRY);
  }

  private get plowScale(): number {
    return this.treeScale * 0.92;
  }

  /** 各交互效果的衰减与持续效果（悬停维持、按住撒雪、雪花避让鼠标） */
  private updateInteractions(dt: number): void {
    const decay = (v: number, perSecond: number) => Math.max(0, v - dt * perSecond);
    this.treeExcite = this.hover === 'tree' ? Math.max(this.treeExcite, 0.45) : decay(this.treeExcite, 0.7);
    this.plowBoost = decay(this.plowBoost, 0.5);
    this.honk = decay(this.honk, 1.4);
    this.giftBounce = this.giftBounce.map((v) => decay(v, 2.2));
    for (const snowman of this.snowmen) {
      snowman.wave = this.hover === 'snowman' ? snowman.wave : decay(snowman.wave, 0.5);
      snowman.bounce = decay(snowman.bounce, 2.6);
      // 停手一会儿才开始自己堆回去，恢复比砸塌慢得多
      if (snowman.damage > 0) {
        snowman.recoverIn = decay(snowman.recoverIn, 1);
        if (snowman.recoverIn <= 0) snowman.damage = decay(snowman.damage, 0.16);
      }
    }
    this.updateProjectiles(dt);

    // 按住在雪地上拖动 = 一路撒雪
    if (this.pointerDown && this.pointer && this.hover === 'snow') {
      addSnowAt(this.field, this.pointer.x, 90 * dt);
    }

    this.floatTexts = this.floatTexts.filter((t) => {
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 1 - dt * 1.1; // 越飘越慢
      return t.life > 0;
    });

    this.sparkles = this.sparkles.filter((s) => {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 190 * dt; // 重力
      s.vx *= 1 - dt * 1.2;
      return s.life > 0;
    });
  }

  private updateProjectiles(dt: number): void {
    this.projectiles = this.projectiles.filter((p) => {
      p.progress += dt / p.duration;
      p.spin += dt * 9;
      if (p.progress < 1) return true;
      // 命中：掉血、溅雪、重置恢复倒计时
      p.target.damage = Math.min(1, p.target.damage + SNOWBALL_DAMAGE);
      p.target.recoverIn = SNOWMAN_RECOVER_DELAY;
      this.burst(p.x1, p.y1, 14, ['#ffffff', '#eaf4ff', '#dce9f7']);
      return false;
    });
  }

  /** 雪花被鼠标推开一点：越近推得越狠，离开 90px 就不管 */
  private repelFlake(f: Flake, dt: number): void {
    if (!this.pointer) return;
    const dx = f.x - this.pointer.x;
    const dy = f.y - this.pointer.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 90 || dist < 0.01) return;
    const push = (1 - dist / 90) * 220 * dt;
    f.x += (dx / dist) * push;
    f.y += (dy / dist) * push * 0.6;
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    this.drawFlakes();
    // 远处的雪堆先画：前层被铲薄的地方会露出它们的边，这就是「层层」的观感
    const backShades = ['#d9e7f7', '#e9f2fc'];
    this.field.backLayers.forEach((depths, i) => {
      this.snowOutline(depths);
      ctx.lineTo(this.width, this.height);
      ctx.lineTo(0, this.height);
      ctx.closePath();
      ctx.fillStyle = backShades[i] ?? '#eaf2fb';
      ctx.fill();
      // 雪人夹在两层雪堆之间：前面那层盖住脚，才有纵深
      if (i === 0) this.drawSnowmen();
    });
    this.drawTreeGlow();
    this.drawTree();
    this.drawFrontSnow();
    this.drawTreeLightPool();
    this.drawPlow();
    this.drawSparkles();
    this.drawFloatTexts();
  }

  /** 吉利话。文字会压在页面内容上，所以先描白边再填色，不然什么底色都可能看不清 */
  private drawFloatTexts(): void {
    if (this.floatTexts.length === 0) return;
    const ctx = this.ctx;
    ctx.save();
    // 字体栈末尾必须带 emoji 字体：Linux/部分 Windows 上少了它 emoji 会掉成方框
    ctx.font =
      'bold 17px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif,' +
      ' "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const t of this.floatTexts) {
      // 出现时有个弹一下的放大，最后 0.5s 淡出
      const age = 1.5 - t.life;
      const pop = age < 0.14 ? 0.75 + (age / 0.14) * 0.35 : 1.1 - Math.min(0.1, (age - 0.14) * 0.5);
      ctx.globalAlpha = Math.min(1, t.life / 0.5);
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(pop, pop);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 4;
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawSnowmen(): void {
    const ctx = this.ctx;
    for (const snowman of this.snowmen) {
      ctx.save();
      // 弹跳用 sin 做一个完整的起落，不是线性衰减
      const hop = Math.sin(snowman.bounce * Math.PI) * 10;
      ctx.translate(snowman.x, snowman.y - hop);
      ctx.scale(snowman.scale * snowman.squashX, snowman.scale);
      drawSnowman(ctx, {
        wave: Math.sin(this.time * 7) * 0.6 * snowman.wave,
        scarf: snowman.scarf,
        damage: snowman.damage,
      });
      ctx.restore();
    }
    this.drawProjectiles();
  }

  /** 飞行中的雪球：抛物线 + 自转 */
  private drawProjectiles(): void {
    const ctx = this.ctx;
    for (const p of this.projectiles) {
      const t = Math.min(1, p.progress);
      const x = p.x0 + (p.x1 - p.x0) * t;
      // 抛物线：直线插值再抬一个 sin 弧高
      const y = p.y0 + (p.y1 - p.y0) * t - Math.sin(t * Math.PI) * 60;
      ctx.save();
      ctx.translate(x, y);
      drawSnowball(ctx, p.radius, p.spin, this.ballBumps);
      ctx.restore();
    }
  }

  /** 树背后的暖光晕：灯光要「照亮空气」，否则彩灯只是贴在树上的色点 */
  private drawTreeGlow(): void {
    const ctx = this.ctx;
    const scale = this.treeScale;
    const radius = 150 * scale;
    const energy = 0.08 + this.treeExcite * 0.16 + Math.sin(this.time * 1.3) * 0.015;
    const glow = ctx.createRadialGradient(
      this.treeBaseX,
      this.treeBaseY - 88 * scale,
      radius * 0.1,
      this.treeBaseX,
      this.treeBaseY - 88 * scale,
      radius,
    );
    glow.addColorStop(0, `rgba(255, 221, 130, ${energy})`);
    glow.addColorStop(1, 'rgba(255, 221, 130, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(this.treeBaseX, this.treeBaseY - 88 * scale, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 雪地上被树照亮的一滩暖光。画在前层雪之后才染得上色 */
  private drawTreeLightPool(): void {
    const ctx = this.ctx;
    const scale = this.treeScale;
    const alpha = 0.12 + this.treeExcite * 0.14;
    const pool = ctx.createRadialGradient(
      this.treeBaseX,
      this.height - 6,
      4,
      this.treeBaseX,
      this.height - 6,
      120 * scale,
    );
    pool.addColorStop(0, `rgba(255, 216, 120, ${alpha})`);
    pool.addColorStop(1, 'rgba(255, 216, 120, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(this.treeBaseX, this.height - 6, 120 * scale, 26 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawSparkles(): void {
    const ctx = this.ctx;
    for (const s of this.sparkles) {
      ctx.globalAlpha = Math.min(1, s.life * 2);
      ctx.fillStyle = s.color;
      // 四角星：比圆点更像礼花
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - s.size * 2);
      ctx.lineTo(s.x + s.size * 0.6, s.y - s.size * 0.6);
      ctx.lineTo(s.x + s.size * 2, s.y);
      ctx.lineTo(s.x + s.size * 0.6, s.y + s.size * 0.6);
      ctx.lineTo(s.x, s.y + s.size * 2);
      ctx.lineTo(s.x - s.size * 0.6, s.y + s.size * 0.6);
      ctx.lineTo(s.x - s.size * 2, s.y);
      ctx.lineTo(s.x - s.size * 0.6, s.y - s.size * 0.6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /**
   * 雪花：四种晶型混着下，每片还带自己的自转速度、小叉对数和张角，
   * 同屏不会出现两片一样的。只有最小那档（r<1.25）画圆点当远景 ——
   * 三四像素的六角形画出来就是一团糊，反而不像雪。
   */
  private drawFlakes(): void {
    const ctx = this.ctx;
    for (const f of this.flakes) {
      ctx.globalAlpha = f.alpha;
      if (f.r < 1.25) {
        ctx.fillStyle = '#eaf4ff';
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.spin + this.time * f.spinSpeed);
      // 白底页面上纯白看不见，线条用淡蓝
      ctx.strokeStyle = '#cfe4fa';
      ctx.fillStyle = 'rgba(236, 246, 255, 0.92)';
      ctx.lineWidth = Math.max(0.9, f.r * 0.4);
      ctx.lineCap = 'round';
      if (f.variant === 1) this.drawPetalFlake(f);
      else if (f.variant === 3) this.drawPlateFlake(f);
      else this.drawDendriteFlake(f, f.variant === 2);
      ctx.lineCap = 'butt';
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** 枝状晶：三条交叉主枝，plain=true 时不长小叉（素六角） */
  private drawDendriteFlake(f: Flake, plain: boolean): void {
    const ctx = this.ctx;
    const arm = f.r * 2.1;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      const dx = Math.cos(a) * arm;
      const dy = Math.sin(a) * arm;
      ctx.moveTo(-dx, -dy);
      ctx.lineTo(dx, dy);
      if (plain) continue;
      for (const sign of [1, -1]) {
        for (let p = 0; p < f.branchPairs; p++) {
          const at = f.branchPairs === 1 ? 0.6 : 0.45 + p * 0.33;
          const bx = dx * sign * at;
          const by = dy * sign * at;
          const len = arm * (0.34 - p * 0.08);
          for (const spread of [f.branchSpread, -f.branchSpread]) {
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(a + spread) * len, by + Math.sin(a + spread) * len);
          }
        }
      }
    }
    ctx.stroke();
    if (plain) {
      // 素六角在中心补一个小六边形，不然就是个星号
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * f.r * 0.5;
        const py = Math.sin(a) * f.r * 0.5;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  /** 六瓣花：圆头花瓣，和枝状晶在同屏里一眼能分出来 */
  private drawPetalFlake(f: Flake): void {
    const ctx = this.ctx;
    const len = f.r * 2;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(len * 0.55, 0, len * 0.45, len * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, f.r * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  /** 六角板：实心六边形的芯，六个短臂带端横 */
  private drawPlateFlake(f: Flake): void {
    const ctx = this.ctx;
    const arm = f.r * 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const px = Math.cos(a) * f.r * 0.85;
      const py = Math.sin(a) * f.r * 0.85;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      ctx.moveTo(dx * f.r * 0.85, dy * f.r * 0.85);
      ctx.lineTo(dx * arm, dy * arm);
      // 端横：垂直于臂的一小段
      ctx.moveTo(dx * arm * 0.92 - dy * f.r * 0.4, dy * arm * 0.92 + dx * f.r * 0.4);
      ctx.lineTo(dx * arm * 0.92 + dy * f.r * 0.4, dy * arm * 0.92 - dx * f.r * 0.4);
    }
    ctx.stroke();
  }

  /** 雪面曲线：逐列折线会有锯齿，用相邻列中点作二次曲线端点磨圆 */
  private snowOutline(depths: Float32Array): void {
    const ctx = this.ctx;
    const cw = this.field.columnWidth;
    const n = depths.length;
    ctx.beginPath();
    ctx.moveTo(0, this.height - depths[0]);
    for (let i = 0; i < n - 1; i++) {
      const x = i * cw;
      const y = this.height - depths[i];
      ctx.quadraticCurveTo(x, y, (x + (i + 1) * cw) / 2, (y + (this.height - depths[i + 1])) / 2);
    }
    ctx.lineTo((n - 1) * cw, this.height - depths[n - 1]);
  }
  private drawFrontSnow(): void {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, this.height - MAX_DEPTH, 0, this.height);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(1, '#e4eefb');
    this.snowOutline(this.field.depths);
    ctx.lineTo(this.width, this.height);
    ctx.lineTo(0, this.height);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    // 描边单独走一遍路径：填充那条路径已经连到屏幕底边，连着描会沿左右两侧画出直线
    this.snowOutline(this.field.depths);
    ctx.strokeStyle = '#b9d3ef';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  private drawTree(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(this.treeBaseX, this.treeBaseY);
    ctx.scale(this.treeScale, this.treeScale);

    this.drawGifts('back');

    // 树干：两道年轮纹
    roundRect(ctx, -10, -26, 20, 30, 5);
    ctx.fillStyle = '#8c5a2b';
    ctx.fill();
    ctx.strokeStyle = '#6b431e';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineWidth = 1.2;
    for (const y of [-19, -11]) {
      ctx.beginPath();
      ctx.moveTo(-6, y);
      ctx.quadraticCurveTo(0, y + 3, 6, y);
      ctx.stroke();
    }

    for (const tier of TIERS) {
      this.drawTier(tier.halfWidth, tier.top, tier.bottom);
    }
    this.drawGarlands();
    this.drawBaubles();
    this.drawLights();
    // 前排礼物压在树冠和彩灯之上：挡住后面的东西才是「摆在树前」
    this.drawGifts('front');
    this.drawStar(0, STAR_Y);
    ctx.restore();
  }
  /** 一层树冠：外凸的斜边 + 三段波浪底边，卡通轮廓靠这两处圆弧，不用直角三角形 */
  private tierBottomPath(halfWidth: number, bottom: number): void {
    const ctx = this.ctx;
    const step = (halfWidth * 2) / 3;
    for (let i = 0; i < 3; i++) {
      const from = halfWidth - step * i;
      const to = from - step;
      ctx.quadraticCurveTo((from + to) / 2, bottom + 11, to, bottom);
    }
  }

  private drawTier(halfWidth: number, top: number, bottom: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.quadraticCurveTo(halfWidth * 0.42, (top + bottom) / 2, halfWidth, bottom);
    this.tierBottomPath(halfWidth, bottom);
    ctx.quadraticCurveTo(-halfWidth * 0.42, (top + bottom) / 2, 0, top);
    ctx.closePath();
    const gradient = ctx.createLinearGradient(-halfWidth, top, halfWidth, bottom);
    gradient.addColorStop(0, '#4cb963');
    gradient.addColorStop(1, '#1f6b3a');
    ctx.fillStyle = gradient;
    ctx.fill();
    // 右半边压一层暗部：光从左上来，单靠斜向渐变看不出圆锥的体积
    ctx.save();
    ctx.clip();
    const shade = ctx.createLinearGradient(-halfWidth * 0.1, 0, halfWidth, 0);
    shade.addColorStop(0, 'rgba(6, 46, 22, 0)');
    shade.addColorStop(1, 'rgba(6, 46, 22, 0.32)');
    ctx.fillStyle = shade;
    ctx.fillRect(-halfWidth, top, halfWidth * 2, bottom - top + 12);
    // 几道松针纹：短弧从中轴往两边撇，树冠才不是一块塑料
    ctx.strokeStyle = 'rgba(10, 60, 30, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    for (const f of [0.35, 0.62, 0.88]) {
      const y = top + (bottom - top) * f;
      const w = halfWidth * edgeAt(f);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * w * 0.25, y - 2);
        ctx.quadraticCurveTo(side * w * 0.55, y + 1, side * w * 0.75, y + 4);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.strokeStyle = '#17502b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 左斜边补一道亮绿高光，让每层有厚度而不是一块平色
    ctx.strokeStyle = 'rgba(167, 233, 176, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-1, top + 3);
    ctx.quadraticCurveTo(-halfWidth * 0.4, (top + bottom) / 2, -halfWidth * 0.84, bottom - 4);
    ctx.stroke();

    // 枝头积雪：先描一道浅蓝阴影再描白线，白线浮在阴影上才有厚度；
    // 白底网页上只有白线的话雪是「镂空」的
    ctx.lineCap = 'round';
    for (const [color, offset, width] of [
      ['rgba(150, 182, 220, 0.85)', 1.6, 5],
      ['#ffffff', 0, 5],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(halfWidth, bottom + offset);
      ctx.save();
      ctx.translate(0, offset);
      this.tierBottomPath(halfWidth, bottom);
      ctx.restore();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    // 每个波峰上堆一小团雪，轮廓才是一坨一坨的，不是一条均匀的管子
    const step = (halfWidth * 2) / 3;
    for (let i = 0; i <= 3; i++) {
      const x = halfWidth - step * i;
      ctx.fillStyle = 'rgba(150, 182, 220, 0.85)';
      ctx.beginPath();
      ctx.arc(x, bottom - 0.4, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, bottom - 1.4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineCap = 'butt';
  }

  /** 金色彩带 + 彩灯电线。珠串画成一颗颗小珠子而不是一条线，近看才有装饰的质感 */
  private drawGarlands(): void {
    const ctx = this.ctx;
    for (const tier of TIERS) {
      const half = tier.halfWidth * edgeAt(BEAD_STRING.depth) * 0.92;
      const beads = Math.max(5, Math.round(half / 3.2));
      for (let i = 0; i <= beads; i++) {
        const p = stringPoint(tier, BEAD_STRING, i / beads);
        ctx.fillStyle = i % 2 === 0 ? '#ffe58f' : '#e9b949';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      // 彩灯电线：深绿细线，灯泡在 drawLights 里挂上去
      ctx.strokeStyle = '#123f24';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const p = stringPoint(tier, LIGHT_STRING, i / 16);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  }

  private drawBaubles(): void {
    const ctx = this.ctx;
    for (const bauble of BAUBLES) {
      // 挂绳
      ctx.strokeStyle = 'rgba(90, 60, 30, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bauble.x, bauble.y - bauble.r - 3.5);
      ctx.lineTo(bauble.x, bauble.y - bauble.r);
      ctx.stroke();
      // 球体：径向渐变做高光，纯色球看着是贴纸
      const gradient = ctx.createRadialGradient(
        bauble.x - bauble.r * 0.35,
        bauble.y - bauble.r * 0.35,
        bauble.r * 0.15,
        bauble.x,
        bauble.y,
        bauble.r,
      );
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.35, bauble.color);
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(bauble.x, bauble.y, bauble.r, 0, Math.PI * 2);
      ctx.fill();
      // 挂环
      ctx.strokeStyle = '#d9b03a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bauble.x, bauble.y - bauble.r - 1.4, 1.6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  /**
   * 彩灯无规则闪动：每盏灯两个互不整除的频率叠加（呼吸 + 跳变），
   * 相位和速度都是随机的，所以整棵树不会出现同步的节奏。
   */
  private drawLights(): void {
    const ctx = this.ctx;
    for (const light of this.lights) {
      const breathe = Math.sin(this.time * light.speed + light.phase);
      const flicker = Math.sin(this.time * light.speed * 2.7 + light.jitter);
      // 悬停/点击时整树一起提亮，闪得也更快
      const excite = this.treeExcite;
      const glow = Math.max(
        0.1,
        Math.min(1, 0.32 + 0.45 * breathe + 0.3 * flicker + excite * 0.55),
      );
      // 灯泡始终不透明，暗下去靠叠一层深色：半透明的话绿底透上来，
      // 红灯黄灯暗的时候全成了灰褐色
      const bx = light.x;
      const by = light.y + 3.2;
      ctx.save();
      ctx.fillStyle = '#2b3442';
      ctx.fillRect(bx - 1.1, light.y - 0.4, 2.2, 1.8); // 灯座
      ctx.shadowColor = light.color;
      ctx.shadowBlur = 3 + glow * 12;
      ctx.fillStyle = light.color;
      ctx.beginPath();
      ctx.ellipse(bx, by, 2.4, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(20, 20, 30, ${(1 - glow) * 0.38})`;
      ctx.fill();
      ctx.globalAlpha = 0.25 + glow * 0.75;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(bx - 0.7, by - 0.8, 0.8, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    this.drawTwinkle();
  }

  /** 每隔一会儿有一盏灯爆一下小十字星光，整树才不是一片匀速呼吸 */
  private drawTwinkle(): void {
    if (this.lights.length === 0) return;
    const ctx = this.ctx;
    const slot = Math.floor(this.time * 1.6);
    const progress = this.time * 1.6 - slot;
    // 取模先归正：JS 对负数取模得负余数，slot 一旦为负这里就会取到 undefined
    const count = this.lights.length;
    const bulb = this.lights[(((slot * 7) % count) + count) % count];
    const light = { x: bulb.x, y: bulb.y + 3.2 };
    const strength = Math.sin(progress * Math.PI);
    if (strength <= 0.02) return;
    const len = 5 + strength * 9;
    ctx.save();
    ctx.globalAlpha = strength * 0.85;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(light.x - len, light.y);
    ctx.lineTo(light.x + len, light.y);
    ctx.moveTo(light.x, light.y - len);
    ctx.lineTo(light.x, light.y + len);
    ctx.stroke();
    ctx.restore();
  }

  private drawStar(x: number, y: number): void {
    const ctx = this.ctx;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 1.7) + this.treeExcite * 0.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = '#ffd666';
    ctx.shadowBlur = 8 + pulse * 16;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 14 : 6;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const starFill = ctx.createRadialGradient(0, -2, 1, 0, 0, 14);
    starFill.addColorStop(0, '#fffbe0');
    starFill.addColorStop(1, '#ffc93f');
    ctx.fillStyle = starFill;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#e8a90c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // 四道细光芒，跟着脉冲伸缩
    ctx.strokeStyle = `rgba(255, 237, 160, ${0.25 + pulse * 0.5})`;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const len = 17 + pulse * 7;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 9, Math.sin(a) * 9);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }
  /** 画某一排礼物盒。后排在树冠之前画（被压住），前排在树冠之后画（盖住树） */
  private drawGifts(row: 'back' | 'front'): void {
    const ctx = this.ctx;
    GIFT_BOXES.forEach((box, i) => {
      if (box.row !== row) return;
      const color = GIFT_COLORS[i % GIFT_COLORS.length];
      const left = box.cx - box.w / 2;
      // 点一下蹦一下：sin 走一个完整的起落
      const hop = Math.sin(this.giftBounce[i] * Math.PI) * 9;
      const top = -box.h - hop + (box.drop ?? 0);
      const gradient = ctx.createLinearGradient(left, top, left + box.w, top + box.h);
      gradient.addColorStop(0, color.box);
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
      roundRect(ctx, left, top, box.w, box.h, 3);
      ctx.fillStyle = color.box;
      ctx.fill();
      ctx.fillStyle = gradient;
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // 盒盖
      ctx.beginPath();
      ctx.moveTo(left, top + 5);
      ctx.lineTo(left + box.w, top + 5);
      ctx.stroke();
      // 十字缎带
      ctx.fillStyle = color.ribbon;
      ctx.fillRect(box.cx - 2.5, top, 5, box.h);
      ctx.fillRect(left, top + box.h / 2 - 2.5, box.w, 5);
      // 蝴蝶结：两个斜着的椭圆环，中间挖空露出盒盖。
      // 原先是两片细水滴，小尺寸下读出来是个弹弓「Y」
      const bow = Math.min(1, box.w / 30);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(box.cx + side * 4.2 * bow, top - 3 * bow);
        ctx.rotate(side * -0.45);
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.6 * bow, 3 * bow, 0, 0, Math.PI * 2);
        ctx.fillStyle = color.ribbon;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0.4 * side, 0, 2 * bow, 1.1 * bow, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = color.ribbon;
      ctx.beginPath();
      ctx.arc(box.cx, top - 1.8 * bow, 2.2 * bow, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.stroke();
    });
  }

  private drawPlow(): void {
    const ctx = this.ctx;
    const scale = this.plowScale;
    const dir = this.plowDir;
    // 车轮与雪球同一条地面线，别各自取深度
    const ground = this.plowGround;

    // 雪球先画：铲斗压在球上才看得出是「推着走」。圆心比半径低一点 = 陷进雪里
    const radius = this.ballRadius;
    const center = this.ballCenterX;
    ctx.save();
    ctx.translate(center, ground - radius * 0.94);
    drawSnowball(ctx, radius, this.ballSpin, this.ballBumps);
    ctx.restore();
    this.drawSnowSpray(center, ground, radius, dir);

    if (this.honk > 0) this.drawHonk(ground, scale);

    ctx.save();
    ctx.translate(this.plowX, ground);
    ctx.scale(scale * dir, scale);

    ctx.fillStyle = 'rgba(70, 90, 120, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, -1, 30, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    this.drawSmoke();
    this.drawBlade();
    // 底盘大梁：轮拱和车轮之间的缝里露出的是它
    roundRect(ctx, -26, -24, 52, 12, 3);
    ctx.fillStyle = '#3a4556';
    ctx.fill();
    this.drawWheel(-15, -10);
    this.drawWheel(15, -10);
    this.drawPlowBody();
    ctx.restore();
  }
  /** 车轮：粗胎 + 黄色轮毂。胎纹画在外圈一圈凸块上，转起来才看得出在滚 */
  private drawWheel(x: number, y: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.plowTravel / 10); // 轮子跟着行进距离转，不跟着时间转
    // 胎面凸块：先画一圈小方块，再盖上轮胎本体，露出的齿就是胎纹
    ctx.fillStyle = '#2b3442';
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 12);
      ctx.fillRect(-2, -11.6, 4, 3);
      ctx.restore();
    }
    ctx.fillStyle = '#3a4556';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    // 胎侧一道浅色弧线当高光，纯黑圆看着是个洞
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 8, Math.PI * 1.1, Math.PI * 1.6);
    ctx.stroke();
    // 轮毂
    const hub = ctx.createRadialGradient(-1.5, -1.5, 0.5, 0, 0, 5.6);
    hub.addColorStop(0, '#ffe27a');
    hub.addColorStop(1, '#d99a12');
    ctx.fillStyle = hub;
    ctx.beginPath();
    ctx.arc(0, 0, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9c6a0c';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 五颗轮毂螺栓
    ctx.fillStyle = '#9c6a0c';
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 3.3, Math.sin(a) * 3.3, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** 车顶警示灯：琥珀色，闪得比彩灯快，一眼能看出车在作业 */
  private drawBeacon(): void {
    const ctx = this.ctx;
    const on = 0.35 + 0.65 * Math.abs(Math.sin(this.time * 4.5));
    roundRect(ctx, -17, -34, 7, 3, 1);
    ctx.fillStyle = '#5b6676';
    ctx.fill();
    ctx.save();
    ctx.shadowColor = '#ffb020';
    ctx.shadowBlur = 4 + on * 12;
    // 灯罩是半圆顶，灭的时候也是暗橙色而不是透明：透明的话一闪一闪像丢帧
    ctx.fillStyle = on > 0.6 ? '#ffc53d' : '#d48806';
    ctx.beginPath();
    ctx.moveTo(-16, -34);
    ctx.arc(-13.5, -34, 2.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = `rgba(255, 255, 255, ${0.3 + on * 0.5})`;
    ctx.beginPath();
    ctx.arc(-14.3, -35.2, 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * 车身：后甲板 + 驾驶室 + 前机盖一笔勾成一个轮廓，轮拱从底边挖出来。
   * 分块画矩形再拼的话接缝处总有描边，看着像积木。
   */
  private plowBodyPath(): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(-27, -14);
    ctx.arcTo(-27, -31, -10, -31, 4);
    ctx.lineTo(-8, -31);
    ctx.arcTo(-8, -51, 10, -51, 5);
    ctx.arcTo(11, -51, 16, -34, 4);
    ctx.lineTo(16, -34);
    ctx.arcTo(27, -33, 27, -14, 4);
    ctx.lineTo(27, -14);
    ctx.lineTo(28, -14);
    ctx.arc(15, -12, 12.5, 0, Math.PI, true);
    ctx.arc(-15, -12, 12.5, 0, Math.PI, true);
    ctx.lineTo(-27, -14);
    ctx.closePath();
  }

  private drawPlowBody(): void {
    const ctx = this.ctx;
    // 车身主色：上亮下暗，机身厚度靠这一道渐变
    const body = ctx.createLinearGradient(0, -51, 0, -14);
    body.addColorStop(0, '#ffd666');
    body.addColorStop(0.55, '#ffbf1f');
    body.addColorStop(1, '#e8960c');
    this.plowBodyPath();
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = '#a8690a';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 顶边高光：沿后甲板和机盖各一道
    ctx.strokeStyle = 'rgba(255, 250, 220, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, -29);
    ctx.lineTo(-10, -29);
    ctx.moveTo(17, -32);
    ctx.lineTo(23, -31.5);
    ctx.stroke();

    // 腰线：一道深色分割，下半截像底盘
    ctx.strokeStyle = 'rgba(150, 90, 10, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-26, -20);
    ctx.lineTo(26, -20);
    ctx.stroke();

    // 车窗 + 司机
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-4, -47);
    ctx.lineTo(8, -47);
    ctx.lineTo(12.5, -35);
    ctx.lineTo(-4, -35);
    ctx.closePath();
    const glass = ctx.createLinearGradient(-4, -47, 12, -35);
    glass.addColorStop(0, '#d6f0ff');
    glass.addColorStop(1, '#8cc8f0');
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.clip();
    // 司机：一颗圆脑袋 + 绿围巾，朝车头看
    ctx.fillStyle = '#ffd9b8';
    ctx.beginPath();
    ctx.arc(3, -39.5, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2a20';
    ctx.beginPath();
    ctx.arc(5, -40.2, 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff9c8a';
    ctx.beginPath();
    ctx.arc(5.6, -38.4, 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f9d55';
    roundRect(ctx, -1.5, -36.6, 9, 2.4, 1.2);
    ctx.fill();
    // 玻璃反光压在司机之上
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(8, -36);
    ctx.lineTo(10.5, -42);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(-4, -47);
    ctx.lineTo(8, -47);
    ctx.lineTo(12.5, -35);
    ctx.lineTo(-4, -35);
    ctx.closePath();
    ctx.strokeStyle = '#a8690a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 侧面贴花：一片白色雪花，告诉人这是台扫雪车
    ctx.save();
    ctx.translate(-17, -24);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 3; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.stroke();
    }
    ctx.restore();

    // 机盖前脸格栅
    ctx.strokeStyle = 'rgba(120, 70, 5, 0.55)';
    ctx.lineWidth = 1;
    for (const x of [20, 22.5]) {
      ctx.beginPath();
      ctx.moveTo(x, -27);
      ctx.lineTo(x, -22);
      ctx.stroke();
    }

    // 前照灯：带一圈柔光。别画成向前的光锥 —— 铲斗就挡在前面，光锥会蒙在铲板上
    const halo = ctx.createRadialGradient(25, -28, 1, 25, -28, 8);
    halo.addColorStop(0, 'rgba(255, 244, 190, 0.7)');
    halo.addColorStop(1, 'rgba(255, 244, 190, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(25, -28, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbe0';
    ctx.beginPath();
    ctx.arc(25, -28, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c9a63a';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 后保险杠
    roundRect(ctx, -30, -19, 4, 7, 1);
    ctx.fillStyle = '#2b3442';
    ctx.fill();

    // 排气管
    roundRect(ctx, -24.5, -42, 4, 12, 1.5);
    ctx.fillStyle = '#5b6b7b';
    ctx.fill();
    roundRect(ctx, -25.5, -44, 6, 3, 1.2);
    ctx.fillStyle = '#46535f';
    ctx.fill();
    this.drawBeacon();

    // 驾驶室上的圣诞帽。帽尖朝车后：原先朝车头，看着像顶了个锥子往前冲
    ctx.save();
    ctx.translate(2.5, -51);
    drawSantaHat(ctx, 17);
    ctx.restore();
  }

  /**
   * 铲斗。**凹面必须朝前进方向**：凸面朝前就成了拿铲背推雪，一眼看出装反了。
   * 判断办法：工作面曲线的中点要比上下两端更靠后（x 更小）。
   */
  private bladePath(): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(34, -1); // 贴地的铲刃，整车最前端
    ctx.quadraticCurveTo(21, -20, 31, -41); // 工作面：中点 x≈27，凹面朝前
    ctx.lineTo(39.5, -42); // 上沿卷边
    ctx.quadraticCurveTo(29, -20, 43, -2); // 背面
    ctx.closePath();
  }

  private drawBlade(): void {
    const ctx = this.ctx;
    // 推臂 + 液压杆：深灰臂、亮银活塞杆，两段粗细不同才像液压缸
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#4a5666';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(18, -15);
    ctx.lineTo(32, -11);
    ctx.stroke();
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(14, -33);
    ctx.lineTo(24, -31);
    ctx.stroke();
    ctx.strokeStyle = '#c3ceda';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, -31);
    ctx.lineTo(31, -30);
    ctx.stroke();
    ctx.lineCap = 'butt';

    this.bladePath();
    const gradient = ctx.createLinearGradient(22, -40, 42, -2);
    gradient.addColorStop(0, '#ff6b5e');
    gradient.addColorStop(1, '#c8352b');
    ctx.fillStyle = gradient;
    ctx.fill();
    // 斜向白色警示条，裁在铲板里
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3;
    for (let y = -48; y < 8; y += 9) {
      ctx.beginPath();
      ctx.moveTo(18, y);
      ctx.lineTo(48, y + 14);
      ctx.stroke();
    }
    ctx.restore();
    this.bladePath();
    ctx.strokeStyle = '#8f231c';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // 铰接销
    ctx.fillStyle = '#5b6676';
    for (const [x, y] of [[32, -11], [31, -30]]) {
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // 钢制刃口
    ctx.strokeStyle = '#9fb0c2';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(33.5, -1.5);
    ctx.lineTo(43, -2.5);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  /** 雪球卷地处溅起的雪沫，纯靠时间推导，不额外存粒子状态 */
  private drawSnowSpray(center: number, bottom: number, radius: number, dir: 1 | -1): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#ffffff';
    const x0 = center + dir * radius * 0.8;
    for (let i = 0; i < 6; i++) {
      const age = (((this.time * 2.4 + i * 0.3) % 1) + 1) % 1;
      ctx.globalAlpha = (1 - age) * 0.7;
      const fly = age * 18;
      ctx.beginPath();
      ctx.arc(x0 + dir * fly, bottom - 3 - fly * 0.9 + age * age * 16, 1.5 + i * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** 鸣笛：两圈从车头扩散的波纹 */
  private drawHonk(ground: number, scale: number): void {
    const ctx = this.ctx;
    const x = this.plowX + this.plowDir * 18 * scale;
    const y = ground - 44 * scale;
    for (let i = 0; i < 2; i++) {
      const age = Math.min(1, Math.max(0, 1 - this.honk + i * 0.25));
      if (age <= 0 || age >= 1) continue;
      ctx.strokeStyle = `rgba(255, 176, 32, ${(1 - age) * 0.8})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 8 + age * 34, -0.9, 0.9);
      ctx.stroke();
    }
  }

  private drawSmoke(): void {
    const ctx = this.ctx;
    for (let i = 0; i < 3; i++) {
      const age = ((this.time * 22 + i * 13) % 34) / 34;
      ctx.globalAlpha = (1 - age) * 0.35;
      ctx.fillStyle = '#c9d6e4';
      ctx.beginPath();
      ctx.arc(-22.5 - age * 7, -45 - age * 22, 2.6 + age * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

