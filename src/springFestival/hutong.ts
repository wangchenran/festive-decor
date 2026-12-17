/**
 * 底部胡同的布局：从左到右随机铺一排门楼、院墙、小门、铺面，墙后种树、墙根摆杂物、
 * 远处稀疏地立几座古建筑。纯计算、可单测。
 *
 * 坐标是胡同自己的**本地坐标**：场景按屏幕高度把整条胡同缩放后再画（矮屏上更矮，
 * 不至于喧宾夺主），所以这里的数值都不是屏幕像素。
 *
 * 布局与绘制分开：布局决定「哪里有什么」（也是命中判定的依据），绘制只照着画。
 */

import { buildMidHouses, houseSpans, type Chimney, type MidHouse } from './midground';
import { buildSkyline, buildYardTrees, landmarkSpans, type Landmark, type YardTree } from './skyline';

export type Rng = () => number;

/**
 * 前排屋脊到路面的最大高度（树冠、远景古建筑除外）：门楼墙高最高 46，屋脊到 69。
 * 远景画在龙后面，不占这个高度
 */
export const HUTONG_MAX_HEIGHT = 70;
/** 最下面那条石板路的高度，行人走在上面 */
export const STREET_HEIGHT = 14;
/** 退后一进的墙，墙根比路沿高这么多：离得远，在画面上就更靠上 */
export const SETBACK_RISE = 6;

/**
 * 春联：上联、下联、横批。五字联：门只有四十来像素高，七字联的字小到看不清。
 * 掺两副开发自己的，和圣诞的吉利话一个路数。
 */
export const COUPLETS: Array<[string, string, string]> = [
  ['门迎百福至', '户纳千祥来', '吉星高照'],
  ['春风迎喜气', '瑞雪兆丰年', '春回大地'],
  ['岁岁皆如意', '年年尽平安', '岁岁平安'],
  ['新春添吉庆', '佳节纳祥和', '万事如意'],
  ['一元复始日', '万象更新时', '辞旧迎新'],
  ['代码零报错', '上线一次成', '部署顺利'],
  ['需求不变更', '测试全通过', '上线大吉'],
];

/** 铺面幌子上的字 */
export const SHOP_SIGNS = ['茶', '酒', '面', '糖', '饺', '杂'];

/** 墙上蓝底白字的门牌：胡同名 + 门牌号 */
export const HUTONG_NAMES = ['福祥胡同', '百顺胡同', '吉兆胡同', '东四条', '代码胡同', '开源胡同'];

export type GuardKind = 'lion' | 'drum';
export type WallFeature = 'window' | 'fu' | 'plain' | 'plate';
export type TreeKind = 'persimmon' | 'wintersweet' | 'plum' | 'pine' | 'locust';
export type PropKind =
  | 'coal'
  | 'bike'
  | 'cabbage'
  | 'jar'
  | 'broom'
  | 'snowPile'
  | 'flowerBed'
  | 'bonsai'
  | 'kumquat'
  | 'narcissus';

interface ModuleBase {
  x: number;
  w: number;
  /** 墙高（不含屋顶） */
  h: number;
  /** 0 = 贴着路沿，1 = 往里退一进。错落开才有前后层次 */
  setback: 0 | 1;
}

/** 门楼：红漆双扇门、门簪、春联横批，门口一对石狮或门墩，两侧墀头往外凸 */
export interface GateModule extends ModuleBase {
  kind: 'gate';
  guard: GuardKind;
  couplet: number;
}

/** 随墙小门：单扇门 + 春联。漆色有红有黑（黑漆如意门） */
export interface SmallDoorModule extends ModuleBase {
  kind: 'smallDoor';
  couplet: number;
  lacquer: 'red' | 'black';
}

/** 院墙：花窗、福字、门牌，或者就是一段素墙 */
export interface WallModule extends ModuleBase {
  kind: 'wall';
  feature: WallFeature;
  plate: string;
}

/** 小铺：木格子门脸、招牌、挑出来的幌子 */
export interface ShopModule extends ModuleBase {
  kind: 'shop';
  sign: string;
}

export type HutongModule = GateModule | SmallDoorModule | WallModule | ShopModule;

/** 墙后的树。只种在院墙和小门后面：门楼和铺面屋顶高，树冠会被挡死 */
export interface Tree {
  kind: TreeKind;
  x: number;
  /** 树冠中心与半径（本地坐标） */
  cy: number;
  r: number;
  /** 树干从这里（墙后）往上长 */
  baseY: number;
  module: number;
  seed: number;
}

/** 墙根下的杂物 */
export interface StreetProp {
  kind: PropKind;
  x: number;
  w: number;
  /** 立在这个 y 上（所属那块的墙根） */
  baseY: number;
  module: number;
}

export interface LanternSpot {
  /** 挂钩位置（屋檐下沿），灯笼从这里垂下去 */
  x: number;
  y: number;
  /** 绳长 */
  drop: number;
  module: number;
}

/** 能点的局部 */
export interface HutongRegion {
  kind: 'door' | 'lion' | 'tree' | 'shop' | 'prop';
  module: number;
  /** tree / prop 在各自数组里的序号 */
  ref: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HutongLayout {
  modules: HutongModule[];
  trees: Tree[];
  props: StreetProp[];
  /** 远景古建筑，稀疏排布，见 skyline.ts */
  skyline: Landmark[];
  /** 院墙后探出来的老树剪影 */
  yardTrees: YardTree[];
  /** 中景零散物件，见 midground.ts */
  midHouses: MidHouse[];
  chimneys: Chimney[];
  lanterns: LanternSpot[];
  regions: HutongRegion[];
  groundY: number;
  width: number;
}

function between(rng: Rng, lo: number, hi: number): number {
  return lo + rng() * (hi - lo);
}

function pick<T>(rng: Rng, list: readonly T[]): T {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/** 这一块的墙根 y */
export function moduleBase(m: HutongModule, groundY: number): number {
  return groundY - m.setback * SETBACK_RISE;
}

/** 门在门楼里的位置，绘制和命中都用它，所以只算一处 */
export function gateDoorRect(m: GateModule, groundY: number) {
  const base = moduleBase(m, groundY);
  const w = Math.min(36, m.w * 0.34);
  // 门顶到屋檐之间要留出门楣（8px）+ 屋檐下沿的余量
  const h = Math.min(36, m.h - 13);
  return { x: m.x + (m.w - w) / 2, y: base - h, w, h };
}

export function smallDoorRect(m: SmallDoorModule, groundY: number) {
  const base = moduleBase(m, groundY);
  const w = Math.min(22, m.w * 0.34);
  const h = Math.min(30, m.h - 10);
  return { x: m.x + (m.w - w) / 2, y: base - h, w, h };
}

/** 铺面的门脸范围 */
export function shopFront(m: ShopModule, groundY: number) {
  const base = moduleBase(m, groundY);
  return { x: m.x + 8, y: base - m.h + 12, w: m.w - 16, h: m.h - 12 };
}

/**
 * 按类型挑下一块：门楼不连着出（两座门楼挨着显得是同一户），
 * 院墙穿插在中间，胡同才有「一户一户」的节奏。
 */
function nextKind(rng: Rng, previous: HutongModule['kind'] | null): HutongModule['kind'] {
  // 门、铺面之间一定隔一段院墙：门挨着门，缩小后满街都是门，乱
  if (previous !== null && previous !== 'wall') return 'wall';
  const roll = rng();
  if (previous === 'wall') return roll < 0.4 ? 'gate' : roll < 0.68 ? 'smallDoor' : roll < 0.88 ? 'shop' : 'wall';
  return roll < 0.5 ? 'gate' : 'wall';
}

/** 前排两棵树之间的最小间距（本地坐标） */
export const FRONT_TREE_GAP = 240;

const TREE_KINDS: TreeKind[] = ['persimmon', 'wintersweet', 'plum', 'pine', 'locust'];

/** 各类杂物的宽度。雪堆另算（宽度随机） */
export const PROP_WIDTH: Record<Exclude<PropKind, 'snowPile' | 'flowerBed'>, number> = {
  coal: 16,
  bike: 32,
  cabbage: 20,
  jar: 14,
  broom: 8,
  bonsai: 18,
  kumquat: 14,
  narcissus: 14,
};

/** 杂物的大致高度，只用于命中判定 */
export const PROP_HEIGHT: Record<PropKind, number> = {
  coal: 16,
  bike: 20,
  cabbage: 12,
  jar: 14,
  broom: 22,
  snowPile: 9,
  flowerBed: 16,
  bonsai: 22,
  kumquat: 20,
  narcissus: 11,
};

/** 杂物出现的权重：花坛盆景多一些，墙根才不是一排破烂 */
const PROP_WEIGHTS: Array<[PropKind, number]> = [
  ['coal', 0.9],
  ['bike', 0.8],
  ['cabbage', 0.9],
  ['jar', 0.5],
  ['broom', 0.5],
  ['snowPile', 1.1],
  ['flowerBed', 1.3],
  ['bonsai', 1],
  ['kumquat', 0.9],
  ['narcissus', 0.7],
];

function pickWeighted<T>(rng: Rng, list: Array<[T, number]>): T {
  const total = list.reduce((sum, [, w]) => sum + w, 0);
  let roll = rng() * total;
  for (const [item, w] of list) {
    roll -= w;
    if (roll <= 0) return item;
  }
  return list[list.length - 1][0];
}

function buildModule(rng: Rng, kind: HutongModule['kind'], x: number, couplet: number): HutongModule {
  switch (kind) {
    case 'gate':
      // 门楼一律贴路沿：它的墀头和台阶本来就是往外凸的那部分
      return {
        kind,
        x,
        w: Math.round(between(rng, 100, 120)),
        h: Math.round(between(rng, 42, 46)),
        setback: 0,
        guard: rng() < 0.55 ? 'lion' : 'drum',
        couplet,
      };
    case 'smallDoor':
      return {
        kind,
        x,
        w: Math.round(between(rng, 58, 72)),
        h: Math.round(between(rng, 35, 39)),
        setback: rng() < 0.6 ? 1 : 0,
        couplet,
        lacquer: rng() < 0.7 ? 'red' : 'black',
      };
    case 'shop':
      return {
        kind,
        x,
        w: Math.round(between(rng, 88, 106)),
        h: Math.round(between(rng, 37, 41)),
        setback: 0,
        sign: pick(rng, SHOP_SIGNS),
      };
    default: {
      const roll = rng();
      return {
        kind: 'wall',
        x,
        w: Math.round(between(rng, 110, 190)),
        h: Math.round(between(rng, 26, 32)),
        setback: rng() < 0.65 ? 1 : 0,
        feature: roll < 0.3 ? 'window' : roll < 0.5 ? 'fu' : roll < 0.75 ? 'plate' : 'plain',
        plate: `${pick(rng, HUTONG_NAMES)} ${1 + Math.floor(rng() * 48)}号`,
      };
    }
  }
}

/** 这一块墙根下哪些横向区间不能摆东西（门口、石狮、台阶） */
function blockedSpans(m: HutongModule, groundY: number): Array<[number, number]> {
  if (m.kind === 'gate') {
    const d = gateDoorRect(m, groundY);
    return [[d.x - 26, d.x + d.w + 26]];
  }
  if (m.kind === 'smallDoor') {
    const d = smallDoorRect(m, groundY);
    return [[d.x - 12, d.x + d.w + 12]];
  }
  if (m.kind === 'shop') return [[m.x + 6, m.x + m.w - 6]];
  return [];
}

/**
 * 在这一块墙根下摆 0~2 件杂物。空间不够就不摆：杂物叠在门口比少一件更难看
 */
function placeProps(rng: Rng, m: HutongModule, index: number, groundY: number, out: StreetProp[]): void {
  const base = moduleBase(m, groundY);
  const blocked = blockedSpans(m, groundY);
  const want = m.kind === 'wall' ? (rng() < 0.85 ? 1 + (rng() < 0.45 ? 1 : 0) : 0) : rng() < 0.5 ? 1 : 0;

  let cursor = m.x + 4;
  for (let n = 0; n < want; n++) {
    const kind = pickWeighted(rng, PROP_WEIGHTS);
    const w =
      kind === 'snowPile'
        ? Math.round(between(rng, 22, 38))
        : kind === 'flowerBed'
          ? Math.round(between(rng, 30, 46))
          : PROP_WIDTH[kind];
    // 从 cursor 往右找第一个放得下的位置
    let x = cursor + between(rng, 2, 14);
    for (let guard = 0; guard < 8; guard++) {
      const hit = blocked.find(([a, b]) => x < b && x + w > a);
      if (!hit) break;
      x = hit[1] + 2;
    }
    if (x + w > m.x + m.w - 3) return;
    out.push({ kind, x, w, baseY: base, module: index });
    blocked.push([x - 3, x + w + 3]);
    cursor = x + w;
  }
}

/**
 * @param width 胡同总宽（本地坐标），从 0 铺到 width
 * @param height 本地坐标下的总高，地面在 height - STREET_HEIGHT
 * @param visibleLeft 侧边栏右沿（本地坐标），远景的高建筑放左边时让开它
 */
export function generateHutong(width: number, height: number, rng: Rng = Math.random, visibleLeft = 0): HutongLayout {
  const groundY = height - STREET_HEIGHT;
  const modules: HutongModule[] = [];
  const trees: Tree[] = [];
  const props: StreetProp[] = [];
  const lanterns: LanternSpot[] = [];
  const regions: HutongRegion[] = [];
  // 从左沿之外一点开始铺，右沿多铺一块，两头不留一截空地
  let x = -between(rng, 10, 40);
  let previous: HutongModule['kind'] | null = null;
  let couplet = Math.floor(rng() * COUPLETS.length);
  // 树种轮着来再抖一下：纯随机常常一条街全是同一种
  let treeCursor = Math.floor(rng() * TREE_KINDS.length);

  while (x < width) {
    const kind = nextKind(rng, previous);
    const index = modules.length;
    const m = buildModule(rng, kind, x, couplet % COUPLETS.length);
    if (kind === 'gate' || kind === 'smallDoor') couplet++;
    const base = moduleBase(m, groundY);
    const eaveY = base - m.h + 2;

    if (m.kind === 'gate') {
      const door = gateDoorRect(m, groundY);
      regions.push({ kind: 'door', module: index, ref: -1, ...door });
      if (m.guard === 'lion') {
        // 两只石狮蹲在门两侧，各自能点
        regions.push({ kind: 'lion', module: index, ref: -1, x: door.x - 20, y: base - 20, w: 16, h: 20 });
        regions.push({ kind: 'lion', module: index, ref: -1, x: door.x + door.w + 4, y: base - 20, w: 16, h: 20 });
      }
      lanterns.push({ x: door.x - 17, y: eaveY, drop: 4, module: index });
      lanterns.push({ x: door.x + door.w + 17, y: eaveY, drop: 4, module: index });
    } else if (m.kind === 'smallDoor') {
      const door = smallDoorRect(m, groundY);
      regions.push({ kind: 'door', module: index, ref: -1, ...door });
      // 左右各一盏，挂在春联外侧：门正上方会挡住横批，离门太近会压住春联
      lanterns.push({ x: door.x - 15, y: eaveY, drop: 2, module: index });
      lanterns.push({ x: door.x + door.w + 15, y: eaveY, drop: 2, module: index });
    } else if (m.kind === 'shop') {
      regions.push({ kind: 'shop', module: index, ref: -1, ...shopFront(m, groundY) });
      lanterns.push({ x: m.x + 16, y: eaveY, drop: 3, module: index });
      lanterns.push({ x: m.x + m.w - 16, y: eaveY, drop: 3, module: index });
    }

    // 院墙和小门后面种树
    const treeChance = m.kind === 'wall' ? 0.6 : m.kind === 'smallDoor' ? 0.35 : 0;
    const lastTree = trees[trees.length - 1];
    // 两棵树至少隔开 FRONT_TREE_GAP：相邻两块院墙各种一棵的话树冠挤成一团
    const roomForTree = !lastTree || m.x + m.w * 0.7 - lastTree.x >= FRONT_TREE_GAP;
    if (roomForTree && rng() < treeChance) {
      const treeKind = TREE_KINDS[(treeCursor + (rng() < 0.3 ? 1 : 0)) % TREE_KINDS.length];
      treeCursor++;
      const r = Math.round(between(rng, 20, 25));
      // 小门那块树要让开门正上方，往一侧偏
      const lo = lastTree ? Math.max(0, (lastTree.x + FRONT_TREE_GAP - m.x) / m.w) : 0;
      const tx =
        m.kind === 'smallDoor'
          ? m.x + m.w * (lo > 0.2 || rng() >= 0.5 ? 0.8 : 0.2)
          : m.x + m.w * between(rng, Math.max(0.3, Math.min(0.7, lo)), 0.7);
      const tree: Tree = {
        kind: treeKind,
        x: tx,
        // 树冠大半露出墙头：只露一半的话看不出是什么树
        cy: base - m.h - r * (treeKind === 'pine' ? 1.05 : 0.85) - 2,
        r,
        baseY: base - m.h + 6,
        module: index,
        seed: Math.floor(rng() * 100000),
      };
      regions.push({ kind: 'tree', module: index, ref: trees.length, x: tx - r, y: tree.cy - r, w: r * 2, h: r * 2 });
      trees.push(tree);
    }

    const before = props.length;
    placeProps(rng, m, index, groundY, props);
    for (let i = before; i < props.length; i++) {
      const p = props[i];
      const h = PROP_HEIGHT[p.kind];
      regions.push({ kind: 'prop', module: index, ref: i, x: p.x, y: p.baseY - h, w: p.w, h });
    }

    modules.push(m);
    previous = kind;
    x += m.w;
  }
  return {
    modules,
    trees,
    props,
    // 远景 → 中景房屋 → 老树，后摆的让开先摆的，前后几层不叠在一起
    ...(() => {
      const skyline = buildSkyline(rng, width, visibleLeft);
      const farSpans = landmarkSpans(skyline, 24);
      const { houses, chimneys } = buildMidHouses(rng, width, farSpans);
      // 院里老树还要让开前排的树：前后两棵树叠在一起也挤
      const frontTreeSpans = trees.map((t) => [t.x - t.r - 40, t.x + t.r + 40] as [number, number]);
      const yardTrees = buildYardTrees(rng, width, [...farSpans, ...houseSpans(houses, 10), ...frontTreeSpans]);
      return { skyline, midHouses: houses, chimneys, yardTrees };
    })(),
    lanterns,
    regions,
    groundY,
    width,
  };
}

/** 测试与回放用的可复现随机数（mulberry32） */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
