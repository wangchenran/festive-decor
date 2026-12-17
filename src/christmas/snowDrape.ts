/**
 * 弹窗上沿的积雪：**元球标量场 + 逐像素光照**，按弹窗实际宽度渲染一张位图。
 *
 * 之前五版都是平涂的矢量剪影（贝塞尔轮廓 / 圆球并集），形状怎么调都假 ——
 * 缺的不是轮廓，是**体积**。宫崎骏片子里的雪之所以厚，靠的是明暗：
 * 顶面受光暖白，转过檐口变成薰衣草蓝的背光面，雪包之间的凹缝再深一档。
 *
 * 做法：
 * 1. 雪由一层贴着上沿的雪毯 + 若干高斯元球（雪包、坠雪、两端雪帽与侧壁垂挂）
 *    相加成一个标量场，场值过阈值处即为雪。高斯相加天然光滑，交界自动融成
 *    柔和的凹弯 —— 硬并集的尖点是"沐浴泡泡"感的来源。
 * 2. 场值映射成高度（边缘切线竖直，雪才有圆润的鼓边），差分求法线，
 *    做一次漫反射 + 环绕光。
 * 3. 雪的形状往下错开几个像素，落在弹窗本体上的部分画成接触阴影。
 *
 * 按实际宽度渲染：不用平铺，前几版的接缝与首尾同形约束全部消失；
 * 转角也不用分块，元球直接摆在弹窗两侧外面即可。
 *
 * 纯函数，只产出 RGBA 像素，不碰 DOM，测试与预览可以直接跑。
 */

/**
 * 雪冠在弹窗上沿之上占多高。要容得下最高那座雪包，否则顶会被画布裁平
 * （36 时个别种子的雪包顶到画布顶边，测试抓到的）。
 */
export const RISE = 42;
/**
 * 画布向弹窗左右两侧各探出多少，容纳两端的雪帽与侧壁垂挂。
 * 取 22 时部分种子的转角雪帽会顶到画布边沿，被切出一道竖直平边（测试抓到的）。
 */
export const BLEED = 30;
/** 画布总高（CSS 像素）。下方要容得下侧壁垂挂、檐角那两根长冰凌与接触阴影 */
export const DRAPE_HEIGHT = 96;
/** 与 antd borderRadiusLG 一致 */
export const CORNER_RADIUS = 8;
/**
 * 弹窗内部的雪最多压到上沿下方多少。antd 弹窗内边距顶部 20px、标题字形约从 24px 起，
 * 超过这个深度就会盖住标题。只有贴着侧壁、标题之外的那一小段允许更深。
 */
export const TITLE_SAFE_DEPTH = 14;

export interface DrapeImage {
  pixelWidth: number;
  pixelHeight: number;
  /** 非预乘的 RGBA，可直接交给 ImageData */
  data: Uint8ClampedArray;
  /** 冰凌（CSS 像素，画布坐标）。动画层要在冰凌尖上凝水珠 */
  icicles: Icicle[];
  /**
   * 每一列 CSS 像素的雪底沿 y（画布坐标），该列没有雪为 NaN。
   * 动画层从这里抖落细雪 —— 落点必须贴着真实的雪底沿，否则雪是从半空冒出来的
   */
  bottoms: Float32Array;
}

export interface Icicle {
  cx: number;
  /** 根部的 y（贴着雪的底沿，略往里收以藏住接缝） */
  y0: number;
  length: number;
  halfWidth: number;
  /**
   * 根部是否往外鼓出一个雪疙瘩。只给弹窗内部挂在平直雪底沿下的冰凌：
   * 檐角那两根挂在侧壁垂雪的圆弧底下，那里的雪本身就是鼓的，再鼓一圈会从雪的轮廓侧面穿出来
   */
  flare?: boolean;
  /** 属于哪一簇（紧挨着的 1~3 根同一个编号）。同一簇不同时滴水，见 SnowFx */
  cluster: number;
}

/**
 * 不能挂冰凌的横向区间（弹窗坐标，0 = 弹窗左边沿）。由 DOM 层实测标题文字与关闭按钮
 * 得到：冰凌要长到有存在感（二十到三十几像素），而这个深度正好压在标题行上，
 * 只能避开它们而不是把所有冰凌都截短 —— 截短的冰凌只有几像素，看起来像一排梳齿。
 */
export type KeepOut = ReadonlyArray<readonly [number, number]>;

/** 拿不到实测结果时的保守估计：标题按占左侧六成算，关闭按钮占右上角 */
export function defaultKeepOut(modalWidth: number): KeepOut {
  return [
    [16, Math.max(16, modalWidth * 0.6)],
    [modalWidth - 60, modalWidth - 10],
  ];
}

/**
 * 冰凌尖端最多到弹窗上沿下方多少。弹窗正文最早从 50px 左右开始。
 * 原先是 34：冰凌根部有六七像素埋在雪底沿和接触阴影里，1 倍屏上露出来的只剩一截小刺，
 * 看着像没有冰凌
 */
export const ICICLE_MAX_DEPTH = 44;
/** 弹窗中间区域（两端檐角之外）最多挂几簇冰凌 */
export const MAX_INNER_CLUSTERS = 3;
/** 冰凌离标题 / 关闭按钮至少隔开多少 */
const KEEP_OUT_MARGIN = 6;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** 弹窗圆角在距侧壁 dd 处比上沿低多少 */
function cornerDrop(dd: number): number {
  if (dd >= CORNER_RADIUS) return 0;
  const k = CORNER_RADIUS - Math.max(0, dd);
  return CORNER_RADIUS - Math.sqrt(CORNER_RADIUS * CORNER_RADIUS - k * k);
}

/**
 * 一个高斯元球。`amp` 控制它在场里有多"重"：同样大小的球，amp 大就鼓得高、
 * 也更容易和邻居融成一体。
 */
export interface Blob {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  amp: number;
  /** 下沿的坠雪。冰凌只挂在它们下面，见 buildIcicles */
  droop?: true;
}

/** 场值超过这个阈值的地方就是雪 */
export const THRESHOLD = 0.5;

/**
 * 构成积雪的元球。画布坐标，y = RISE 为弹窗上沿，x = BLEED 为弹窗左边沿。
 *
 * 为什么用高斯元球而不是 SDF + smooth-min：高斯相加天然光滑，交界处自动融成柔和的
 * 凹弯；而椭圆 SDF 只能近似，扁椭圆（雪毯是 264×11）内部的近似误差会在渲染里
 * 显成一道道接缝线。
 */
export function buildBlobs(modalWidth: number, seed: number): Blob[] {
  const rng = mulberry32(seed);
  const edge = RISE;
  const left = BLEED;
  const right = BLEED + modalWidth;
  const blobs: Blob[] = [];

  // 雪包：高低差要大，一座座小丘才分得出来。上一版间距密、高度匀，
  // 顶面几乎是一条平线，整体像一根糖霜管子
  for (let x = left + 15 + rng() * 30; x < right - 15; x += 48 + rng() * 42) {
    const tall = rng();
    blobs.push({
      cx: x,
      cy: edge - 10 - tall * 9,
      rx: 26 + rng() * 26,
      ry: 11 + tall * 6,
      amp: 0.7 + tall * 0.6,
    });
  }

  // 下沿的坠雪：间距不等、大小不一，几处明显的鼓坠。底沿深度由测试钉住不超过标题安全线
  for (let x = left + 30 + rng() * 40; x < right - 30; x += 55 + rng() * 75) {
    // 坠雪不宜过深：底沿越深，压到标题的风险越大
    blobs.push({ cx: x, cy: edge + 2, rx: 16 + rng() * 20, ry: 6 + rng() * 2, amp: 0.85 + rng() * 0.3, droop: true });
  }

  // 两端：转角雪帽（檐口自由边堆雪最多）+ 顺侧壁往下垂的一坨
  for (const [wall, dir] of [
    [left, -1],
    [right, 1],
  ] as const) {
    blobs.push({ cx: wall + dir * 2, cy: edge - 7, rx: 17, ry: 17, amp: 1.1 });
    blobs.push({ cx: wall + dir * 4, cy: edge + 9, rx: 8, ry: 12 + rng() * 3, amp: 0.95 });
  }
  return blobs;
}

/**
 * 贴着上沿的那一层雪毯。单独用一个"胶囊"项而不是一排高斯：
 * 它要严格盖满整条上沿（含圆角上方那一小块），用高斯排出来中间会有凹谷漏底。
 * 两端在侧壁外柔和收尾，与转角雪帽融在一起。
 */
function blanket(x: number, y: number, modalWidth: number): number {
  const left = BLEED;
  const right = BLEED + modalWidth;
  const across = smoothstep(left - 10, left + 4, x) * smoothstep(right + 10, right - 4, x);
  const dy = (y - (RISE - 2)) / 8;
  return 0.9 * across * Math.exp(-dy * dy);
}

function fieldAt(x: number, y: number, blobs: Blob[], modalWidth: number): number {
  let f = blanket(x, y, modalWidth);
  for (const b of blobs) {
    const dx = (x - b.cx) / b.rx;
    const dy = (y - b.cy) / b.ry;
    const q = dx * dx + dy * dy;
    if (q < 9) f += b.amp * Math.exp(-q);
  }
  return f;
}

/**
 * 场值 → 高度。sqrt 让边缘处高度的切线是竖直的，雪的轮廓才是圆润的鼓边，
 * 而不是一块平板；exp 让场值很大（多个球叠在一起）的地方平缓饱和，不会尖起来。
 */
const HEIGHT = 24;
function heightOf(f: number): number {
  return HEIGHT * Math.sqrt(Math.max(0, 1 - Math.exp(-(f - THRESHOLD) / 0.35)));
}

/** 光从左上前方来（屏幕坐标：x 向右、y 向下、z 朝外） */
const LIGHT = (() => {
  const v = [-0.45, -0.72, 0.55];
  const n = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / n) as [number, number, number];
})();

/** 宫崎骏式配色：暖白受光面 → 冷白 → 薰衣草蓝背光面 */
const LIT: [number, number, number] = [255, 252, 246];
const MID: [number, number, number] = [236, 242, 251];
const SHADE: [number, number, number] = [190, 205, 234];
const CONTACT: [number, number, number] = [70, 90, 130];

function mix(a: number[], b: number[], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function onModalBody(x: number, y: number, modalWidth: number): boolean {
  const mx = x - BLEED;
  if (mx < 0 || mx > modalWidth) return false;
  return y >= RISE + cornerDrop(Math.min(mx, modalWidth - mx));
}

export interface DrapeField {
  pixelWidth: number;
  pixelHeight: number;
  /** 每个像素中心的场值 */
  values: Float32Array;
}

/** 只算场、不着色。测试用它判断形状（覆盖、深度、对称性），不必解析颜色 */
export function sampleField(modalWidth: number, dpr: number, seed: number): DrapeField {
  const pixelWidth = Math.max(1, Math.round((modalWidth + BLEED * 2) * dpr));
  const pixelHeight = Math.max(1, Math.round(DRAPE_HEIGHT * dpr));
  const values = new Float32Array(pixelWidth * pixelHeight);
  const blobs = buildBlobs(modalWidth, seed);
  for (let py = 0; py < pixelHeight; py++) {
    const y = (py + 0.5) / dpr;
    for (let px = 0; px < pixelWidth; px++) {
      values[py * pixelWidth + px] = fieldAt((px + 0.5) / dpr, y, blobs, modalWidth);
    }
  }
  return { pixelWidth, pixelHeight, values };
}

export function renderDrape(
  modalWidth: number,
  dpr: number,
  seed: number,
  keepOut: KeepOut = defaultKeepOut(modalWidth),
): DrapeImage {
  const { pixelWidth, pixelHeight, values } = sampleField(modalWidth, dpr, seed);
  const data = new Uint8ClampedArray(pixelWidth * pixelHeight * 4);
  const at = (px: number, py: number) =>
    values[
      Math.min(pixelHeight - 1, Math.max(0, py)) * pixelWidth + Math.min(pixelWidth - 1, Math.max(0, px))
    ];
  const h = (px: number, py: number) => heightOf(at(px, py));

  const feather = 0.7;
  const shadowOffset = Math.round(2.5 * dpr);

  for (let py = 0; py < pixelHeight; py++) {
    for (let px = 0; px < pixelWidth; px++) {
      const idx = py * pixelWidth + px;
      const f = values[idx];
      // 场的梯度把 f - THRESHOLD 换算成到边界的近似距离，用来做 1px 抗锯齿
      const gx = (at(px + 1, py) - at(px - 1, py)) * (dpr / 2);
      const gy = (at(px, py + 1) - at(px, py - 1)) * (dpr / 2);
      const grad = Math.hypot(gx, gy) || 1e-6;
      const coverage = smoothstep(-feather, feather, (f - THRESHOLD) / grad);

      let shadowAlpha = 0;
      if (coverage < 0.999 && onModalBody((px + 0.5) / dpr, (py + 0.5) / dpr, modalWidth)) {
        shadowAlpha = 0.2 * smoothstep(THRESHOLD - 0.25, THRESHOLD + 0.05, at(px, py - shadowOffset));
      }
      if (coverage <= 0.002 && shadowAlpha <= 0.002) continue;

      let color: [number, number, number] = CONTACT;
      if (coverage > 0.002) {
        const hx = (h(px + 1, py) - h(px - 1, py)) * (dpr / 2);
        const hy = (h(px, py + 1) - h(px, py - 1)) * (dpr / 2);
        const len = Math.hypot(hx, hy, 1);
        const diffuse = (-hx * LIGHT[0] - hy * LIGHT[1] + LIGHT[2]) / len;
        // 环绕光 + 柔化分界：明暗分得清楚，但边界是软的
        const shade = smoothstep(0.12, 0.95, (diffuse + 0.2) / 1.2);
        color = shade > 0.5 ? mix(MID, LIT, (shade - 0.5) * 2) : mix(SHADE, MID, shade * 2);
      }

      const alpha = coverage + shadowAlpha * (1 - coverage);
      const w = coverage / alpha;
      const i = idx * 4;
      data[i] = color[0] * w + CONTACT[0] * (1 - w);
      data[i + 1] = color[1] * w + CONTACT[1] * (1 - w);
      data[i + 2] = color[2] * w + CONTACT[2] * (1 - w);
      data[i + 3] = alpha * 255;
    }
  }

  // 雪底沿：从弹窗上沿那一行往下找到最后一个雪像素。冰凌就挂在这里
  const bottomAt = (x: number): number => {
    const px = Math.min(pixelWidth - 1, Math.max(0, Math.floor(x * dpr)));
    let py = Math.floor(RISE * dpr);
    if (at(px, py) <= THRESHOLD) return NaN;
    while (py < pixelHeight - 1 && at(px, py + 1) > THRESHOLD) py++;
    return (py + 0.5) / dpr;
  };
  const icicles = buildIcicles(modalWidth, seed, bottomAt, keepOut);
  for (const icicle of icicles) paintIcicle(data, pixelWidth, pixelHeight, dpr, icicle, bottomAt);

  const cssWidth = modalWidth + BLEED * 2;
  const bottoms = new Float32Array(cssWidth);
  for (let x = 0; x < cssWidth; x++) bottoms[x] = bottomAt(x + 0.5);
  return { pixelWidth, pixelHeight, data, icicles, bottoms };
}

/** 弹窗内可以挂冰凌的横向区间：去掉侧壁附近和 keepOut（各留出边距）后剩下的部分 */
export function freeSpans(modalWidth: number, keepOut: KeepOut): Array<[number, number]> {
  const blocked = keepOut
    .map(([a, b]): [number, number] => [a - KEEP_OUT_MARGIN, b + KEEP_OUT_MARGIN])
    .sort((p, q) => p[0] - q[0]);
  const spans: Array<[number, number]> = [];
  let cursor = 18; // 离侧壁太近会和檐角那根挤在一起
  const end = modalWidth - 18;
  for (const [a, b] of blocked) {
    if (a > cursor) spans.push([cursor, Math.min(a, end)]);
    cursor = Math.max(cursor, b);
  }
  if (cursor < end) spans.push([cursor, end]);
  return spans.filter(([a, b]) => b - a >= 16);
}

/**
 * 冰凌：成簇出现（一簇 1~3 根、中间最长），**只挂在坠雪下面**。
 *
 * 雪是化水顺着最低处滴下来才冻成冰凌的。早先按固定间距撒在平直的雪底沿上，
 * 一整条圆润的白雪底下凭空戳出几根冰锥，看着像贴上去的；挂在坠雪的鼓包下，
 * 雪的轮廓先往下鼓、冰凌再从鼓包最低处接着往下长，才是一体的。
 *
 * 不是每个坠雪都挂（约六成）；空白里一个坠雪都没有时，退回到这段雪底沿最低的那一点。
 * 整个中间区域最多 MAX_INNER_CLUSTERS 簇（紧挨着的一簇 1~3 根算一处），候选多了随机挑。
 *
 * 弹窗内部的冰凌与檐角那两根同一个尺寸档（长二十到三十几像素、根部 5~10px 宽）。
 * 早先为了不碰标题把它们统一截到雪底沿下几像素，结果只剩一排小刺，像梳齿；
 * 现在改为避开标题和关闭按钮的正上方，其余空白处放心垂长。
 */
export function buildIcicles(
  modalWidth: number,
  seed: number,
  bottomAt: (x: number) => number,
  keepOut: KeepOut = defaultKeepOut(modalWidth),
): Icicle[] {
  // 用独立的随机流：加减冰凌不应改变雪本身的形状
  const rng = mulberry32(seed ^ 0x5bd1e995);
  const left = BLEED;
  const right = BLEED + modalWidth;
  const icicles: Icicle[] = [];
  // 坠雪的位置（弹窗坐标）。buildBlobs 是纯函数，同一个种子重算一遍得到的就是场里那一批
  const droops = buildBlobs(modalWidth, seed)
    .filter((blob) => blob.droop)
    .map((blob) => blob.cx - left);

  let clusterId = 0;
  const hangCluster = (a: number, b: number, mx: number) => {
    const cluster = clusterId++;
    const count = 1 + Math.floor(rng() * 3);
    const gap = 7 + rng() * 3;
    const spread = ((count - 1) / 2) * gap;
    // 整簇放不进这段空白就往里收；还放不下就只挂中间那根
    const center = Math.min(Math.max(mx, a + spread + 4), b - spread - 4);
    const longest = 25 + rng() * 10;
    for (let k = 0; k < count; k++) {
      const offset = (k - (count - 1) / 2) * gap;
      if (center + offset < a + 3 || center + offset > b - 3) continue;
      const isMiddle = Math.abs(offset) < 1;
      const length = isMiddle ? longest : longest * (0.5 + rng() * 0.25);
      const cx = left + center + offset;
      const bottom = bottomAt(cx);
      if (!Number.isFinite(bottom)) continue;
      const y0 = bottom - 1.5; // 根部收进雪里一点，藏住接缝
      const room = RISE + ICICLE_MAX_DEPTH - y0;
      if (room < 6) continue;
      icicles.push({
        cx,
        y0,
        length: Math.min(length, room),
        halfWidth: isMiddle ? 3.6 + rng() * 1.2 : 2.6 + rng() * 0.8,
        flare: true,
        cluster,
      });
    }
  };

  // 先收集候选位置，最后再挑：中间区域最多 MAX_INNER_CLUSTERS 簇，多了满檐都是冰锥
  const candidates: Array<[number, number, number]> = [];
  for (const [a, b] of freeSpans(modalWidth, keepOut)) {
    const inside = droops.filter((x) => x >= a + 4 && x <= b - 4);
    const chosen = inside.filter(() => rng() < 0.6);
    if (chosen.length === 0 && inside.length > 0) chosen.push(inside[Math.floor(rng() * inside.length)]);
    if (chosen.length === 0) {
      // 这段空白里没有坠雪：挂在雪底沿最低处，那里同样是雪往下鼓的地方
      let lowest = (a + b) / 2;
      let lowestY = -Infinity;
      for (let x = a + 4; x <= b - 4; x++) {
        const y = bottomAt(left + x);
        if (Number.isFinite(y) && y > lowestY) {
          lowestY = y;
          lowest = x;
        }
      }
      chosen.push(lowest);
    }
    for (const mx of chosen) candidates.push([a, b, mx]);
  }
  // 洗牌后取前几个，再按位置排回去：随机流的消耗顺序固定，同一种子结果不变
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  candidates
    .slice(0, MAX_INNER_CLUSTERS)
    .sort((p, q) => p[2] - q[2])
    .forEach(([a, b, mx]) => hangCluster(a, b, mx));

  // 檐角：侧壁外侧那坨垂雪下面各挂一根。两根各自随机粗细、长短和离侧壁的距离，
  // 一模一样的话左右镜像，一眼看出是程序摆的
  for (const dir of [-1, 1] as const) {
    const cx = (dir < 0 ? left : right) + dir * (3 + rng() * 2.5);
    const bottom = bottomAt(cx);
    if (!Number.isFinite(bottom)) continue;
    const y0 = bottom - 1.5;
    const room = DRAPE_HEIGHT - 2 - y0;
    if (room < 4) continue;
    icicles.push({
      cx,
      y0,
      length: Math.min(room, 14 + rng() * 16),
      halfWidth: 2.6 + rng() * 1.8,
      cluster: clusterId++,
    });
  }
  return icicles;
}

/**
 * 冰：通透的浅蓝，左侧一道亮带（受光），右缘偏深。
 * 挂在白色弹窗前，颜色太浅就隐没了，所以比雪的背光面还深一档。
 */
const ICE: [number, number, number] = [176, 202, 240];
const ICE_GLINT: [number, number, number] = [250, 253, 255];
const ICE_EDGE: [number, number, number] = [108, 142, 206];
/** 冰凌根部的霜色与霜覆盖的长度比例 */
const FROST: [number, number, number] = [232, 239, 250];
const ROOT_FROST = 0.28;

function paintIcicle(
  data: Uint8ClampedArray,
  pixelWidth: number,
  pixelHeight: number,
  dpr: number,
  icicle: Icicle,
  bottomAt: (x: number) => number,
): void {
  const { cx, y0, length, halfWidth, flare: hasFlare } = icicle;
  // 冰凌根部顺着雪底沿的轮廓裁：檐角的垂雪底部是圆的，冰凌根部比圆弧宽的那两个肩
  // 会从雪的侧面露出来（穿模）。每列只画雪底沿往上 1px 以下的部分
  const rootLimit = new Map<number, number>();
  const rootAt = (px: number): number => {
    let v = rootLimit.get(px);
    if (v === undefined) {
      const b = bottomAt((px + 0.5) / dpr);
      v = Number.isFinite(b) ? b - 1 : Infinity;
      rootLimit.set(px, v);
    }
    return v;
  };
  // 扫描宽度要算上根部外鼓那一圈，否则鼓出来的部分被切成两道竖直边
  const reach = halfWidth * (hasFlare ? 1.9 : 1) + 1.5;
  const x0 = Math.max(0, Math.floor((cx - reach) * dpr));
  const x1 = Math.min(pixelWidth - 1, Math.ceil((cx + reach) * dpr));
  const ya = Math.max(0, Math.floor((y0 - 1) * dpr));
  const yb = Math.min(pixelHeight - 1, Math.ceil((y0 + length + 1) * dpr));
  for (let py = ya; py <= yb; py++) {
    const y = (py + 0.5) / dpr;
    const t = (y - y0) / length;
    if (t < -0.1 || t > 1.05) continue;
    // 锥形收尖，指数略大于 1 让根部饱满、尖端细长；+0.35 让尖端是圆头而不是一根针
    // 根部往外鼓一圈：雪底沿先垂下一个小雪疙瘩、冰凌再从它下面细下去。
    // 没有这一截的话，平直的雪底沿下面直接戳出一根冰锥，像是贴上去的
    const flare = hasFlare ? halfWidth * 0.9 * Math.exp(-((Math.max(0, t) / ROOT_FROST) ** 2) * 2.2) : 0;
    const half = halfWidth * Math.pow(Math.max(0, 1 - t), 1.15) + 0.35 + flare;
    for (let px = x0; px <= x1; px++) {
      if (y < rootAt(px) && y < y0 + length * ROOT_FROST) continue;
      const dx = (px + 0.5) / dpr - cx;
      const coverage =
        smoothstep(half + 0.5, half - 0.5, Math.abs(dx)) *
        smoothstep(length + 0.5, length - 0.5, y - y0) *
        smoothstep(-0.5, 0.5, y - y0);
      if (coverage <= 0.01) continue;
      const u = dx / half;
      let color: [number, number, number] = ICE;
      if (u < -0.15 && u > -0.7) color = mix(ICE, ICE_GLINT, 0.85);
      else if (u > 0.45) color = mix(ICE, ICE_EDGE, Math.min(1, (u - 0.45) / 0.55));
      // 根部那一截带霜：从雪的颜色渐变成冰，冰凌才像是从雪里长出来的，
      // 否则雪底沿那道蓝灰阴影下面直接接一截透明冰，接缝一眼可见
      if (t < ROOT_FROST) color = mix(color, FROST, (1 - Math.max(0, t) / ROOT_FROST) * 0.9);
      // 越往尖端越透
      const iceAlpha = coverage * 0.92 * (1 - 0.35 * Math.max(0, t));

      // 冰凌在雪的下面：已有的雪（和接触阴影）盖在冰凌之上
      const i = (py * pixelWidth + px) * 4;
      const a = data[i + 3] / 255;
      const outA = a + iceAlpha * (1 - a);
      if (outA <= 0) continue;
      for (let k = 0; k < 3; k++) {
        data[i + k] = (data[i + k] * a + color[k] * iceAlpha * (1 - a)) / outA;
      }
      data[i + 3] = outA * 255;
    }
  }
}
