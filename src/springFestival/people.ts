/**
 * 胡同里来往的人。坐标以脚底为原点、面朝 +x 画，朝左走时整体镜像。
 *
 * 人物是一套共用的身体（棉袄、裤子、棉鞋、两只手臂交替摆），按身份换帽子、围巾、
 * 手里拿的东西；骑车的和舞狮的身体另画。
 */
export type WalkerKind =
  | 'hawthorn'
  | 'cart'
  | 'pinwheel'
  | 'birdcage'
  | 'lanternKid'
  | 'bike'
  | 'shopper'
  | 'sweeper'
  | 'firecracker'
  | 'lionDance';

export const WALKER_KINDS: WalkerKind[] = [
  'hawthorn',
  'cart',
  'pinwheel',
  'birdcage',
  'lanternKid',
  'bike',
  'shopper',
  'sweeper',
  'firecracker',
  'lionDance',
];

/** 被点到时的吆喝 / 招呼，每种人各说各的 */
export const WALKER_LINES: Record<WalkerKind, string[]> = {
  hawthorn: ['冰糖葫芦——', '葫芦冰糖多哎——', '又酸又甜嘞'],
  cart: ['烤白薯嘞——热乎的', '糖炒栗子——', '暖暖手儿嘿'],
  pinwheel: ['过年好！', '给您拜年啦', '压岁钱+1'],
  birdcage: ['吃了吗您呐', '过年好啊您', '回见您呐'],
  lanternKid: ['打灯笼喽', '照舅舅喽', '看花灯去'],
  bike: ['叮铃铃——借光借光', '回家过年喽', '车票抢到了'],
  shopper: ['年货置办齐了', '年年有余', '今儿包饺子'],
  sweeper: ['扫雪喽', '瑞雪兆丰年', '您慢点儿走'],
  firecracker: ['放鞭炮喽！', '噼里啪啦', '捂耳朵！'],
  lionDance: ['咚咚锵！', '狮来运转', '舞狮拜年喽'],
};

export interface Walker {
  kind: WalkerKind;
  x: number;
  dir: 1 | -1;
  speed: number;
  /** 走路相位，驱动迈腿、摆臂、蹬车 */
  phase: number;
  scale: number;
  coat: string;
  /** 被点后的蹦跳 1→0 */
  hop: number;
  say: string | null;
  sayFor: number;
  /** 各自的节拍错开：两队舞狮同屏时不会动作完全同步 */
  seed: number;
}

const COATS = ['#2f5aa8', '#7a3b2a', '#3d6b4a', '#5b4a7a', '#a8271f', '#4a5568', '#8a5a2b'];

function speedOf(kind: WalkerKind): number {
  switch (kind) {
    case 'bike':
      return 52 + Math.random() * 12;
    case 'cart':
    case 'sweeper':
      return 12 + Math.random() * 5;
    case 'lionDance':
      return 18 + Math.random() * 4;
    case 'pinwheel':
    case 'lanternKid':
    case 'firecracker':
      return 28 + Math.random() * 10;
    default:
      return 19 + Math.random() * 7;
  }
}

export function isKid(kind: WalkerKind): boolean {
  return kind === 'pinwheel' || kind === 'lanternKid' || kind === 'firecracker';
}

export function createWalker(kind: WalkerKind, x: number, dir: 1 | -1): Walker {
  const kid = isKid(kind);
  return {
    kind,
    x,
    dir,
    speed: speedOf(kind),
    phase: Math.random() * Math.PI * 2,
    scale: kid ? 0.74 : 0.9 + Math.random() * 0.07,
    coat: kid ? '#c8281e' : kind === 'shopper' ? '#a8271f' : COATS[Math.floor(Math.random() * COATS.length)],
    hop: 0,
    say: null,
    sayFor: 0,
    seed: Math.random(),
  };
}

/** 命中范围（屏幕坐标）。推车、骑车、舞狮连车带狮子一起算 */
export function walkerBounds(w: Walker, groundY: number) {
  // 舞狮连前面引狮的人一起算
  const reachFront = w.kind === 'cart' ? 32 : w.kind === 'bike' ? 18 : w.kind === 'lionDance' ? 58 : 9;
  const reachBack = w.kind === 'bike' ? 16 : w.kind === 'lionDance' ? 26 : 8;
  const left = w.dir === 1 ? w.x - reachBack * w.scale : w.x - reachFront * w.scale;
  const right = w.dir === 1 ? w.x + reachFront * w.scale : w.x + reachBack * w.scale;
  const h = (w.kind === 'lionDance' ? 38 : 36) * w.scale;
  return { x: left, y: groundY - h, w: right - left, h };
}

export type Hat = 'earflap' | 'skullcap' | 'beanie' | 'kidBuns' | 'headscarf' | 'none';

interface FigureOptions {
  hat: Hat;
  scarf?: string;
  pants?: string;
  /** 手的位置（身体坐标）。null = 自然摆臂 */
  front?: [number, number] | null;
  back?: [number, number] | null;
  /** 0 = 站着不迈步 */
  stride?: number;
}

export const SKIN = '#f1c9a5';
export const SHOE = '#1f1b18';

function limb(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, width: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/**
 * 共用的身体。棉袄画成上窄下宽的梯形 + 立领 + 一排盘扣；两只手臂、两条腿相位相反，
 * 走起来是交替的，不是一起甩。
 */
export function drawFigure(ctx: CanvasRenderingContext2D, w: Walker, o: FigureOptions): void {
  const stride = o.stride ?? 1;
  const s = Math.sin(w.phase) * stride;
  const c = Math.cos(w.phase) * stride;
  const pants = o.pants ?? '#2d2a33';
  const hipY = -12;
  // 后腿、后臂先画，被身子挡住一半
  const backFoot: [number, number] = [-s * 4.5, -Math.max(0, -c) * 1.6];
  const frontFoot: [number, number] = [s * 4.5, -Math.max(0, c) * 1.6];
  limb(ctx, -0.5, hipY, backFoot[0] * 0.6 - 0.5, -6 - Math.max(0, -c), pants, 2.8);
  limb(ctx, backFoot[0] * 0.6 - 0.5, -6 - Math.max(0, -c), backFoot[0], backFoot[1] - 1, pants, 2.5);
  ctx.fillStyle = SHOE;
  ctx.fillRect(backFoot[0] - 1.2, backFoot[1] - 1.4, 3.6, 1.6);
  const shoulder = { x: 0.5, y: -23 };
  const backHand = o.back ?? [-s * 3.5 - 0.5, -14];
  limb(ctx, shoulder.x - 0.5, shoulder.y + 1, backHand[0], backHand[1], shade(w.coat), 2.6);
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(backHand[0], backHand[1], 1, 0, Math.PI * 2);
  ctx.fill();

  limb(ctx, 0.5, hipY, frontFoot[0] * 0.6 + 0.5, -6 - Math.max(0, c), pants, 2.8);
  limb(ctx, frontFoot[0] * 0.6 + 0.5, -6 - Math.max(0, c), frontFoot[0], frontFoot[1] - 1, pants, 2.5);
  ctx.fillStyle = SHOE;
  ctx.fillRect(frontFoot[0] - 1.2, frontFoot[1] - 1.4, 3.8, 1.6);

  // 棉袄：鼓鼓囊囊的，下摆宽
  const g = ctx.createLinearGradient(-5, 0, 5, 0);
  g.addColorStop(0, shade(w.coat));
  g.addColorStop(0.45, w.coat);
  g.addColorStop(1, shade(w.coat));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-4, -24.5);
  ctx.quadraticCurveTo(-6.4, -18, -5.8, -10.5);
  ctx.lineTo(5.8, -10.5);
  ctx.quadraticCurveTo(6.4, -18, 4, -24.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)'; // 下摆
  ctx.fillRect(-5.8, -11.6, 11.6, 1.1);
  ctx.fillStyle = 'rgba(255, 236, 200, 0.85)'; // 盘扣
  for (let k = 0; k < 4; k++) ctx.fillRect(1.6, -22.5 + k * 2.8, 1.6, 0.7);
  ctx.fillStyle = shade(w.coat); // 立领
  ctx.fillRect(-2.4, -26, 4.8, 2);
  if (o.scarf) {
    ctx.fillStyle = o.scarf;
    ctx.fillRect(-3.2, -25.8, 6.4, 2.2);
    // 围巾尾巴往身后飘
    const flutter = Math.sin(w.phase * 1.3) * 1.2;
    ctx.beginPath();
    ctx.moveTo(-2.5, -24.5);
    ctx.lineTo(-7.5, -21.5 + flutter);
    ctx.lineTo(-7, -19.8 + flutter);
    ctx.lineTo(-1.8, -23);
    ctx.closePath();
    ctx.fill();
  }
  // 头
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(0.8, -29.5, 4.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(232, 96, 80, 0.45)'; // 冻红的脸蛋
  ctx.beginPath();
  ctx.arc(3, -28.2, 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2420';
  ctx.fillRect(2.9, -30.6, 1, 1.2); // 眼
  ctx.fillStyle = '#c98f6e';
  ctx.fillRect(-0.6, -30.2, 1.2, 1.8); // 耳朵
  drawHat(ctx, o.hat);
  // 前臂最后画，搭在身前
  // 自然摆臂时与后臂反相
  const fh: [number, number] = o.front ?? [s * 3.5 + 1.5, -14];
  limb(ctx, shoulder.x + 1, shoulder.y + 1, fh[0], fh[1], w.coat, 2.6);
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(fh[0], fh[1], 1.05, 0, Math.PI * 2);
  ctx.fill();
}

export function drawHat(ctx: CanvasRenderingContext2D, hat: Hat): void {
  switch (hat) {
    case 'earflap': {
      // 雷锋帽：绿呢帽顶 + 一圈翻毛 + 两侧护耳
      ctx.fillStyle = '#4b5a3a';
      ctx.beginPath();
      ctx.arc(0.8, -31, 4.6, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#8a6a4a';
      ctx.fillRect(-4, -32, 9.6, 2.2);
      ctx.fillRect(-3.9, -31, 2.4, 4.6);
      ctx.fillStyle = '#4b5a3a';
      ctx.fillRect(4.6, -32.2, 1.2, 1.6);
      break;
    }
    case 'skullcap': {
      // 瓜皮帽 + 红疙瘩
      ctx.fillStyle = '#1f1b22';
      ctx.beginPath();
      ctx.arc(0.8, -30.6, 4.5, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#d0302a';
      ctx.beginPath();
      ctx.arc(0.8, -35.3, 1.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'beanie': {
      // 毛线帽 + 绒球
      ctx.fillStyle = '#c8281e';
      ctx.beginPath();
      ctx.arc(0.8, -30.8, 4.6, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3.8, -31.3, 9.2, 1.4);
      ctx.beginPath();
      ctx.arc(0.8, -35.6, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'kidBuns': {
      // 两个小发髻扎红绳
      ctx.fillStyle = '#1f1b18';
      ctx.beginPath();
      ctx.arc(0.8, -30.8, 4.4, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-2.6, -34.4, 2, 0, Math.PI * 2);
      ctx.arc(4, -34.6, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8453c';
      ctx.fillRect(-3.6, -33.2, 2, 1);
      ctx.fillRect(3, -33.4, 2, 1);
      break;
    }
    case 'headscarf': {
      // 大妈的花头巾，系在下巴底下
      ctx.fillStyle = '#d84a7a';
      ctx.beginPath();
      ctx.arc(0.8, -30, 4.9, Math.PI * 0.95, Math.PI * 2.05);
      ctx.lineTo(-3.6, -26.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      for (const [dx, dy] of [
        [-1.5, -32.5],
        [2.5, -33.2],
        [0.5, -30.8],
      ]) {
        ctx.beginPath();
        ctx.arc(dx, dy, 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    default:
      ctx.fillStyle = '#1f1b18';
      ctx.beginPath();
      ctx.arc(0.8, -30.6, 4.4, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();
  }
}

/** 同色压暗一档，用于衣服的明暗面 */
export function shade(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * 0.72);
  const g = Math.round(((n >> 8) & 255) * 0.72);
  const b = Math.round((n & 255) * 0.72);
  return `rgb(${r}, ${g}, ${b})`;
}

/** 糖葫芦草把子：竖着扛，插一圈红果。草把子要够大：小了在红门前面一团红看不出来 */
function drawHawthornBundle(ctx: CanvasRenderingContext2D): void {
  // 卖糖葫芦的扛着一根竿子，竿头绑一个草把子（稻草扎成的圆柱），
  // 一串串糖葫芦斜插在草把子四周。早先从一个点往外放射，看着像一把扇子
  ctx.strokeStyle = '#8a6a3a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(5, -15);
  ctx.lineTo(6, -38);
  ctx.stroke();
  // 草把子只比人头大一点：竿子扛在肩上，草把子在头顶斜上方
  const cx = 6;
  const top = -49;
  const bottom = -37;
  const hw = 2.8;
  // 插在草把子上的一串：从草把子表面斜着伸出去，签子上一溜五颗山楂
  const skewer = (y: number, side: number, ang: number, behind: boolean) => {
    const sx = cx + side * hw * 0.8;
    const dx = Math.cos(ang) * side;
    const dy = Math.sin(ang);
    ctx.strokeStyle = behind ? '#b89a6a' : '#d8bf8c';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.lineTo(sx + dx * 7.5, y + dy * 7.5);
    ctx.stroke();
    for (let k = 0; k < 4; k++) {
      const bx = sx + dx * (2.2 + k * 1.55);
      const by = y + dy * (2.2 + k * 1.55);
      ctx.fillStyle = behind ? '#a51a14' : '#d9221a';
      ctx.beginPath();
      ctx.arc(bx, by, 0.9, 0, Math.PI * 2);
      ctx.fill();
      if (!behind) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'; // 糖衣的亮点
        ctx.fillRect(bx - 0.45, by - 0.6, 0.4, 0.4);
      }
    }
  };
  // 后面一排先画，被草把子挡住根部
  for (let y = top + 2; y < bottom - 1; y += 3) {
    skewer(y, -1, -0.45 + ((y * 7) % 3) * 0.12, true);
    skewer(y + 1.7, 1, -0.45 + ((y * 5) % 3) * 0.12, true);
  }
  // 草把子：上下收口的稻草圆柱，几道捆绳
  const straw = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0);
  straw.addColorStop(0, '#c9a45a');
  straw.addColorStop(0.45, '#ecd38e');
  straw.addColorStop(1, '#b88f45');
  ctx.fillStyle = straw;
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.6, top);
  ctx.quadraticCurveTo(cx - hw - 0.6, (top + bottom) / 2, cx - hw * 0.7, bottom);
  ctx.lineTo(cx + hw * 0.7, bottom);
  ctx.quadraticCurveTo(cx + hw + 0.6, (top + bottom) / 2, cx + hw * 0.6, top);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 100, 40, 0.55)';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  for (let x = -1.8; x <= 1.8; x += 0.9) {
    ctx.moveTo(cx + x * 0.8, top + 1);
    ctx.lineTo(cx + x, bottom - 1);
  }
  ctx.stroke();
  ctx.fillStyle = '#8a5a2a';
  for (const y of [top + 2.5, (top + bottom) / 2, bottom - 2.5]) ctx.fillRect(cx - hw, y, hw * 2, 0.7);
  // 前面一排：从草把子正面斜着朝外、朝上伸
  for (let y = top + 3.2; y < bottom - 1.5; y += 3.2) {
    skewer(y, -1, -0.25 - ((y * 3) % 2) * 0.2, false);
    skewer(y + 2, 1, -0.25 - ((y * 11) % 2) * 0.2, false);
  }
  // 顶上竖着插的两串
  for (const side of [-0.25, 0.25]) {
    ctx.strokeStyle = '#d8bf8c';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(cx + side * 3, top + 1);
    ctx.lineTo(cx + side * 7, top - 7);
    ctx.stroke();
    for (let k = 0; k < 3; k++) {
      const bx = cx + side * (4.2 + k * 1.1);
      const by = top - 1.4 - k * 1.8;
      ctx.fillStyle = '#d9221a';
      ctx.beginPath();
      ctx.arc(bx, by, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.fillRect(bx - 0.45, by - 0.6, 0.4, 0.4);
    }
  }
}

/** 骑二八自行车的：大轮、横梁、人弯腰蹬车，后座绑着年货 */
function drawCyclist(ctx: CanvasRenderingContext2D, w: Walker): void {
  const r = 7.5;
  const back = { x: -11, y: -r };
  const front = { x: 13, y: -r };
  const crank = { x: 0, y: -r + 1 };
  const spin = w.phase;
  ctx.strokeStyle = '#1f1f22';
  ctx.lineWidth = 1.1;
  for (const c of [back, front]) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = spin + (k / 4) * Math.PI;
      ctx.moveTo(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r);
      ctx.lineTo(c.x - Math.cos(a) * r, c.y - Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.lineWidth = 1.1;
  }
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(back.x, back.y);
  ctx.lineTo(crank.x, crank.y);
  ctx.lineTo(-4, -19);
  ctx.lineTo(back.x, back.y);
  ctx.moveTo(-4, -18.5);
  ctx.lineTo(10, -19.5); // 二八车那根直横梁
  ctx.lineTo(crank.x, crank.y);
  ctx.moveTo(10, -20);
  ctx.lineTo(front.x, front.y);
  ctx.moveTo(10, -20);
  ctx.lineTo(9, -24);
  ctx.lineTo(12, -24.5);
  ctx.stroke();
  ctx.fillStyle = '#a8271f'; // 后座的年货包袱
  ctx.fillRect(-15, -20, 8, 4.5);
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(-11.5, -20, 1, 4.5);
  // 蹬车的腿：两只脚踩在相位相反的脚蹬上
  const pedal = (ph: number): [number, number] => [crank.x + Math.cos(ph) * 3.2, crank.y + Math.sin(ph) * 3.2];
  const hip: [number, number] = [-3.5, -22];
  for (const [ph, color] of [
    [spin + Math.PI, '#26232b'],
    [spin, '#2d2a33'],
  ] as const) {
    const p = pedal(ph);
    const knee: [number, number] = [(hip[0] + p[0]) / 2 + 3.5, (hip[1] + p[1]) / 2 - 2];
    limb(ctx, hip[0], hip[1], knee[0], knee[1], color, 2.6);
    limb(ctx, knee[0], knee[1], p[0], p[1], color, 2.3);
  }
  // 上身前倾，手扶车把
  ctx.save();
  ctx.translate(-3.5, -22);
  ctx.rotate(0.35);
  ctx.translate(3.5, 22);
  ctx.fillStyle = w.coat;
  ctx.beginPath();
  ctx.moveTo(-6, -22);
  ctx.lineTo(1, -22);
  ctx.lineTo(1.5, -34);
  ctx.lineTo(-5, -34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(-1.5, -38.5, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2420';
  ctx.fillRect(0.6, -39.5, 1, 1.1);
  ctx.translate(-2.3, -8.5);
  drawHat(ctx, 'earflap');
  ctx.restore();
  limb(ctx, -0.5, -31, 11.5, -24, w.coat, 2.4);
  ctx.fillStyle = '#c8281e'; // 围巾
  ctx.fillRect(-3.5, -32.5, 5, 2);
}

/** 舞狮一套动作的周期（秒） */
const LION_CYCLE = 8;

/** 0→1→0 的平滑包络 */
function bell(u: number): number {
  return u <= 0 || u >= 1 ? 0 : Math.sin(u * Math.PI);
}

export interface LionPose {
  /** 往前走的速度倍数：抖头、立起、伏低时停在原地 */
  pace: number;
  /** 摇头晃脑 0..1 */
  shake: number;
  /** 前面的人站起来，狮子人立 0..1 */
  rear: number;
  /** 伏低蓄势 0..1 */
  crouch: number;
  /** 往前一扑 0..1 */
  pounce: number;
}

/**
 * 一套动作：走 → 停下摇头晃脑 → 人立起来 → 伏低 → 往前一扑，循环。
 * 一直匀速往前走的话，看着就是一块会动的布，不像在「舞」。
 */
export function lionPose(w: Walker, time: number): LionPose {
  const t = (((time + w.seed * LION_CYCLE) % LION_CYCLE) + LION_CYCLE) % LION_CYCLE;
  const shake = bell((t - 3.2) / 1.4);
  const rear = bell((t - 4.6) / 1.6);
  const crouch = t > 6.2 && t < 7.4 ? Math.min(1, (t - 6.2) / 0.5) : t >= 7.4 && t < 7.7 ? 1 - (t - 7.4) / 0.3 : 0;
  const pounce = bell((t - 7.4) / 0.6);
  const pace = t < 3.2 ? 1 : pounce > 0 ? 1 + pounce * 2.5 : 0;
  return { pace, shake, rear, crouch, pounce };
}

/*
 * 南狮（醒狮）的配色：头壳红、脸黄、绿色描边点缀，四周镶一圈白绒毛。
 * 狮被是红底金鳞片、下摆白绒毛边；底下露出的是两个舞狮人的腿（灯笼裤 + 黑布鞋），
 * 这是一眼认出「舞狮」而不是「动物」的关键 —— 画成四条毛腿就成了狗。
 */
const LION_RED = '#d8322a';
const LION_RED_DARK = '#a8221c';
const LION_GOLD = '#f6c445';
const LION_GREEN = '#2f9b5a';
const LION_FUR = '#fff8ea';
const LION_FUR_SHADE = '#f0e2c4';
const LION_INK = '#3a1a10';
const LION_PANTS = '#f2b23a';

/** 一串蓬松的白绒毛：沿 pts 摆一排小圆，深浅交替 */
function furTrim(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, r: number): void {
  pts.forEach(([x, y], i) => {
    ctx.fillStyle = i % 2 ? LION_FUR_SHADE : LION_FUR;
    ctx.beginPath();
    ctx.arc(x, y, r * (0.9 + (i % 3) * 0.1), 0, Math.PI * 2);
    ctx.fill();
  });
}

/** 舞狮人的一条腿：灯笼裤、脚踝一圈白绒毛、黑布鞋 */
function dancerLeg(ctx: CanvasRenderingContext2D, hipX: number, hipY: number, footX: number, footY: number): void {
  const kneeX = (hipX + footX) / 2 + 1;
  const kneeY = (hipY + footY) / 2;
  limb(ctx, hipX, hipY, kneeX, kneeY, LION_PANTS, 4.6);
  limb(ctx, kneeX, kneeY, footX, footY - 2.5, LION_PANTS, 3.8);
  furTrim(ctx, [
    [footX - 1.4, footY - 2.6],
    [footX + 0.2, footY - 2.9],
    [footX + 1.6, footY - 2.6],
  ], 1.2);
  ctx.fillStyle = '#1f1a18';
  ctx.beginPath();
  ctx.ellipse(footX + 1, footY - 0.9, 2.6, 1.1, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** 鬃毛根部一圈小绒球，把一簇簇毛的根连起来 */
function halo(time: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let k = 0; k <= 10; k++) {
    const a = -Math.PI * 0.38 - (k / 10) * Math.PI * 0.8;
    pts.push([1 + Math.cos(a) * 7.6, -6 + Math.sin(a) * 8.4 + Math.sin(time * 5 + k) * 0.15]);
  }
  return pts;
}

/**
 * 南狮的头，侧脸朝 +x。按这几处画：
 * - 嘴：又宽又厚的两片唇，嘴角往上翘（醒狮是笑着的），张嘴时下唇整片往下掀，露出舌头和牙
 * - 脸：眼睛下面鼓起一个圆圆的大腮帮，腮后一撮白鬓毛
 * - 毛：头顶到后脑一圈短毛簇，各自抖动，狮子动作大时甩得更欢；眉毛也是一团白毛
 * 圆头 + 楔形嘴是吃豆人，方头盔 + 扁板下颌是机器人，这两样都不要。
 */
function lionHead(ctx: CanvasRenderingContext2D, time: number, mouth: number, blink: number, energy: number): void {
  // 鬃毛：头顶到后脑一圈短短的毛簇，每簇是一片尖尖的火苗形，各自抖动；
  // 狮子一摇头、一扑，毛就甩得更欢（energy）。长长一条条往下披的话又呆又像披头散发
  for (let k = 0; k < 14; k++) {
    const u = k / 13;
    const a = -Math.PI * 0.38 - u * Math.PI * 0.8;
    const sx = 1 + Math.cos(a) * 7.8;
    const sy = -6 + Math.sin(a) * 8.6;
    const len = 4 + Math.sin(k * 2.1) * 0.9 + u * 1.2;
    // 毛簇朝外略往后倒，尖头抖：两个频率叠起来，看着不是整齐地一起晃
    const flick = (Math.sin(time * 7 + k * 1.3) * 0.6 + Math.sin(time * 11.5 + k * 2.7) * 0.4) * (0.25 + energy * 0.45);
    const dir = a - 0.35 + flick;
    const tx = sx + Math.cos(dir) * len;
    const ty = sy + Math.sin(dir) * len;
    const nx = -Math.sin(a) * 2.1;
    const ny = Math.cos(a) * 2.1;
    ctx.fillStyle = k % 3 === 0 ? LION_FUR_SHADE : LION_FUR;
    ctx.beginPath();
    ctx.moveTo(sx - nx, sy - ny);
    ctx.quadraticCurveTo(sx + Math.cos(dir) * len * 0.6 - nx * 1.1, sy + Math.sin(dir) * len * 0.6 - ny * 1.1, tx, ty);
    ctx.quadraticCurveTo(sx + Math.cos(dir) * len * 0.6 + nx * 1.1, sy + Math.sin(dir) * len * 0.6 + ny * 1.1, sx + nx, sy + ny);
    ctx.closePath();
    ctx.fill();
  }
  furTrim(ctx, halo(time), 1.6);
  // 耳朵：竖在脑后
  // 隔一阵抖一下耳朵
  const earFlick = Math.max(0, Math.sin(time * 1.3 + 1)) ** 8 * Math.sin(time * 30) * 0.35;
  ctx.fillStyle = LION_GREEN;
  ctx.beginPath();
  ctx.ellipse(-3, -13.5, 1.7, 2.8, -0.4 + earFlick + energy * Math.sin(time * 9) * 0.1, 0, Math.PI * 2);
  ctx.fill();
  // 嘴里：深红的口腔 + 舌头，张得越大露得越多
  const open = mouth * 0.34;
  ctx.fillStyle = '#6e1810';
  ctx.beginPath();
  ctx.moveTo(2, -0.5);
  ctx.lineTo(15, -1);
  ctx.lineTo(2 + Math.cos(open) * 13, -0.5 + Math.sin(open) * 13);
  ctx.closePath();
  ctx.fill();
  // 下唇：整片绕嘴角往下掀；厚唇前端往上卷，上面一排牙，底下挂白须
  ctx.save();
  ctx.translate(2, -0.5);
  ctx.rotate(open);
  ctx.fillStyle = '#e0503c';
  ctx.beginPath();
  ctx.ellipse(7, -0.4, 4, 1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = LION_FUR;
  ctx.lineWidth = 1.4;
  for (let k = 0; k < 7; k++) {
    const bx = 2 + k * 1.6;
    const sw = Math.sin(time * 4 + k) * 0.7;
    ctx.beginPath();
    ctx.moveTo(bx, 3.6);
    ctx.quadraticCurveTo(bx - 0.5 + sw * 0.5, 6.5, bx - 1.2 + sw, 9 + (k % 2) * 1.4);
    ctx.stroke();
  }
  ctx.fillStyle = LION_GOLD;
  ctx.beginPath();
  ctx.moveTo(-1, 0.6);
  ctx.quadraticCurveTo(7, 1.6, 12.6, 0.4);
  ctx.quadraticCurveTo(14.4, -0.6, 14.2, -2);
  ctx.quadraticCurveTo(15.8, -0.6, 14.6, 2);
  ctx.quadraticCurveTo(12.6, 4.4, 6, 4.2);
  ctx.quadraticCurveTo(0, 4, -1, 0.6);
  ctx.fill();
  ctx.strokeStyle = LION_RED;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 0.6);
  ctx.quadraticCurveTo(7, 1.6, 12.6, 0.4);
  ctx.quadraticCurveTo(14.4, -0.6, 14.2, -2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (let x = 5; x < 12.5; x += 1.6) ctx.fillRect(x, -0.2, 1.1, 1);
  ctx.restore();
  // 头壳：圆额头往前下方收到上唇
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-5.5, 1);
  ctx.quadraticCurveTo(-7.5, -9, -2, -14);
  ctx.quadraticCurveTo(5, -17.5, 10, -12.5);
  ctx.quadraticCurveTo(12.5, -9.5, 13, -7);
  ctx.quadraticCurveTo(15.6, -5.6, 15.6, -3);
  ctx.quadraticCurveTo(15.8, -0.6, 15, -0.6);
  ctx.lineTo(2, 0);
  ctx.closePath();
  ctx.fillStyle = LION_GOLD;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = LION_RED;
  ctx.beginPath();
  ctx.moveTo(-9, -20);
  ctx.lineTo(17, -20);
  ctx.lineTo(17, -10.5);
  ctx.quadraticCurveTo(4, -10.5, -9, -7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = LION_GREEN;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-9, -7);
  ctx.quadraticCurveTo(4, -10.5, 17, -10.5);
  ctx.stroke();
  ctx.restore();
  // 上唇：厚厚一道，嘴角往上翘
  ctx.strokeStyle = LION_RED;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(1.6, -2.6);
  ctx.quadraticCurveTo(2.4, -0.2, 6, -0.3);
  ctx.lineTo(15, -0.8);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (let x = 6.5; x < 14.5; x += 1.6) ctx.fillRect(x, -0.3, 1.1, 1);
  // 腮帮：眼睛下面鼓起的一个大圆，比脸亮一档
  ctx.fillStyle = '#fbd767';
  ctx.beginPath();
  ctx.ellipse(5.6, -4, 3.8, 3.1, -0.15, 0, Math.PI * 2);
  ctx.fill();
  // 腮后一撮白鬓毛
  furTrim(ctx, [
    [0.6, -6.5],
    [-0.2, -4.4],
    [0.2, -2.2],
    [1.4, -0.6],
  ], 1.5);
  // 独角：额顶一只短角，往前斜，金色带一道红箍
  ctx.fillStyle = LION_GOLD;
  ctx.beginPath();
  ctx.moveTo(1.5, -15.6);
  ctx.quadraticCurveTo(3.5, -19.6, 6, -20);
  ctx.quadraticCurveTo(5.1, -17.8, 5.5, -15.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = LION_RED;
  ctx.fillRect(2.3, -17.2, 3.2, 0.9);
  // 额镜：侧面看是一面扁椭圆的小镜子，转着反一点光
  ctx.fillStyle = '#e2b13c';
  ctx.beginPath();
  ctx.ellipse(10, -13, 1.3, 1.9, 0.5, 0, Math.PI * 2);
  ctx.fill();
  const glint = (Math.sin(time * 2) + 1) / 2;
  ctx.fillStyle = `rgb(${210 + glint * 45}, ${222 + glint * 33}, 240)`;
  ctx.beginPath();
  ctx.ellipse(10, -13, 0.85, 1.35, 0.5, 0, Math.PI * 2);
  ctx.fill();
  // 大眼：坐在腮帮上面，绿眼皮；眨眼时眼皮往下盖
  const r = 2.8;
  ctx.save();
  ctx.translate(9, -8);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = LION_INK;
  ctx.lineWidth = 0.5;
  ctx.stroke();
  ctx.fillStyle = LION_INK;
  ctx.beginPath();
  ctx.arc(r * 0.35, r * 0.15, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(r * 0.55, -r * 0.1, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  const lidY = -r * 0.45 + (1 - blink) * r * 1.4;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r + 0.3, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = LION_GREEN;
  ctx.fillRect(-r - 1, -r - 1, 2 * r + 2, lidY + r + 1);
  ctx.restore();
  ctx.restore();
  // 眉毛：一团蓬起的白毛
  furTrim(ctx, [
    [6.4, -10.8],
    [8.2, -11.6],
    [10, -11.4],
    [11.6, -10.4],
  ], 1.2);
  // 鼻头：嘴上方一个圆鼻头，不画鼻孔（像猪鼻子）
  ctx.fillStyle = '#f9d567';
  ctx.beginPath();
  ctx.ellipse(14.2, -4.4, 1.8, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d99a2e';
  ctx.lineWidth = 0.6;
  ctx.stroke();
}

/** 引狮人手里的绣球：红球、金纹，下面飘两根彩带 */
function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 0.8;
  ctx.lineCap = 'round';
  for (const [dx, c] of [
    [-1, '#e8453c'],
    [1, '#f2c14e'],
  ] as const) {
    ctx.strokeStyle = c;
    ctx.beginPath();
    ctx.moveTo(x + dx, y + 3);
    ctx.quadraticCurveTo(x + dx * 3 + Math.sin(time * 6) * 1.5, y + 7, x + dx * 2 + Math.sin(time * 6 + 1) * 2.5, y + 11);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(x - 1, y - 1, 0.5, x, y, 3.6);
  g.addColorStop(0, '#ff7a5c');
  g.addColorStop(1, '#c41d14');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(x, y, 3.4, -0.6, 1.6);
  ctx.moveTo(x - 3.2, y);
  ctx.lineTo(x + 3.2, y);
  ctx.stroke();
}

/**
 * 舞狮：两个人披一头南狮（醒狮），前面一个引狮人倒着走、举着绣球逗它。
 * 动作见 lionPose；狮子走路时前后两对腿相位错开，像四条腿的动物而不是两个人并排走。
 */
function drawLionDance(ctx: CanvasRenderingContext2D, w: Walker, time: number): void {
  const p = lionPose(w, time);
  const gait = p.pace > 0 ? 1 : 0.35;
  const bob = Math.abs(Math.sin(w.phase)) * 1.6 * gait;
  const low = p.crouch * 5;
  const hop = p.pounce * 6;
  const backTop = -17 + low - bob - hop * 0.6;
  const frontTop = -19 + low * 1.2 - p.rear * 12 - bob * 0.6 - hop;
  const sway = Math.sin(time * 4) * 1.2 + p.shake * Math.sin(time * 18) * 1.6;

  // 引狮人：在狮子前面倒着走，面朝狮子，绣球随狮子的动作抬高放低
  ctx.save();
  ctx.translate(50, 0);
  ctx.scale(-1, 1);
  const ballY = -24 - p.rear * 14 + p.crouch * 10 + Math.sin(time * 3) * 2;
  const teaser: Walker = { ...w, coat: '#e0302a', phase: w.phase * (p.pace > 0 ? 1 : 0.4) };
  drawFigure(ctx, teaser, { hat: 'none', scarf: '#f2c14e', pants: '#f2c14e', front: [8, ballY + 2], back: [-4, -18 + p.rear * -6] });
  ctx.fillStyle = '#d9261c'; // 红头巾
  ctx.fillRect(-3.2, -33.5, 8, 1.8);
  drawBall(ctx, 9.5, ballY, time);
  ctx.restore();

  // 两个舞狮人的腿：后面那人弯腰，前面那人举头；前后两对腿相位错开
  const step = (k: number) => Math.sin(w.phase + k) * 3.4 * gait;
  dancerLeg(ctx, -15, backTop + 9, -16 + step(0), 0);
  dancerLeg(ctx, -9, backTop + 9, -9 - step(0), 0);
  const frontHip = frontTop + 11;
  dancerLeg(ctx, 3, frontHip, 3 + step(Math.PI) * (1 - p.rear), 0);
  dancerLeg(ctx, 8, frontHip, 9 - step(Math.PI) * (1 - p.rear), 0);
  // 尾巴：一小截翘起来的红尾，尖上一团白绒毛，伏低时摇得最欢
  const wag = Math.sin(time * (6 + p.crouch * 8)) * (0.3 + p.crouch * 0.4);
  ctx.save();
  ctx.translate(-21, backTop + 2);
  ctx.rotate(-0.5 + wag);
  ctx.fillStyle = LION_RED;
  ctx.beginPath();
  ctx.moveTo(-1.6, 0);
  ctx.quadraticCurveTo(-1, -5, 0, -7);
  ctx.quadraticCurveTo(1.4, -5, 1.6, 0);
  ctx.closePath();
  ctx.fill();
  furTrim(ctx, [
    [0, -7.5],
    [-1, -6.4],
    [1, -6.4],
  ], 1.3);
  ctx.restore();
  // 狮被：从尾巴盖到脖子，红底金鳞片，下摆垂到两人膝盖上方
  const spine = (u: number) => backTop + (frontTop - backTop) * Math.max(0, u - 0.3) / 0.7;
  const hemBack = backTop + 9;
  const hemFront = frontTop + 11;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-23, hemBack);
  ctx.quadraticCurveTo(-24, backTop, -16, backTop - 0.5);
  ctx.quadraticCurveTo(-4, backTop - 1 + (frontTop - backTop) * 0.25, 7, frontTop - 1);
  ctx.lineTo(10, frontTop + 2);
  ctx.lineTo(10, hemFront);
  ctx.quadraticCurveTo(-6, (hemBack + hemFront) / 2 + 1.5 + sway * 0.3, -23, hemBack);
  ctx.closePath();
  const cloth = ctx.createLinearGradient(0, backTop - 2, 0, hemBack);
  cloth.addColorStop(0, LION_RED);
  cloth.addColorStop(1, LION_RED_DARK);
  ctx.fillStyle = cloth;
  ctx.fill();
  ctx.clip();
  // 鳞片：一排排金色小弧，错位排
  ctx.strokeStyle = 'rgba(246, 196, 69, 0.85)';
  ctx.lineWidth = 0.6;
  for (let row = 0; row < 6; row++) {
    for (let x = -24 + (row % 2) * 1.6; x < 11; x += 3.2) {
      const u = (x + 23) / 33;
      const y = spine(u) + 2 + row * 2.4;
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI);
      ctx.stroke();
    }
  }
  ctx.restore();
  // 背脊一道白绒毛、下摆一圈白绒毛
  const ridge: Array<[number, number]> = [];
  for (let x = -18; x <= 6; x += 2.4) {
    const u = (x + 23) / 33;
    ridge.push([x, spine(u) - 0.3 + Math.sin(time * 5 + x) * 0.2]);
  }
  furTrim(ctx, ridge, 1.3);
  const hem: Array<[number, number]> = [];
  for (let x = -22.5; x <= 10; x += 2.2) {
    const u = (x + 23) / 33;
    const base = hemBack + (hemFront - hemBack) * u;
    const sag = Math.sin(u * Math.PI) * 1.5;
    hem.push([x, base + sag + Math.sin(time * 4 + x * 0.7) * 0.3]);
  }
  furTrim(ctx, hem, 1.5);
  // 头：南狮的头套很大，摇头晃脑、人立时仰起
  ctx.save();
  ctx.translate(10, frontTop - 1);
  ctx.scale(1.1, 1.1);
  ctx.rotate(p.shake * Math.sin(time * 14) * 0.25 - p.rear * 0.2 + p.crouch * 0.15 + Math.sin(w.phase * 2) * 0.09 + Math.sin(time * 1.7 + w.seed * 5) * 0.06);
  const mouth = Math.max(p.shake, (Math.sin(time * 3.3) + 1) / 2 > 0.85 ? 1 : 0.15);
  const blink = Math.sin(time * 1.3 + w.seed * 9) > 0.95 ? 0.2 : 1;
  lionHead(ctx, time, mouth, blink, Math.min(1, 0.3 + p.pace * 0.25 + p.shake + p.pounce));
  ctx.restore();
}

export function drawWalker(ctx: CanvasRenderingContext2D, w: Walker, groundY: number, time: number): void {
  const lift = Math.sin(w.hop * Math.PI) * 8;
  // 地上一小块阴影，人才是站在路面上而不是贴在画上
  ctx.fillStyle = 'rgba(60, 60, 70, 0.18)';
  ctx.beginPath();
  ctx.ellipse(w.x + (w.kind === 'bike' ? 1 : 0), groundY, (w.kind === 'lionDance' || w.kind === 'bike' ? 18 : 6) * w.scale, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(w.x, groundY - lift);
  ctx.scale(w.dir * w.scale, w.scale);
  const swing = Math.sin(w.phase);
  switch (w.kind) {
    case 'hawthorn':
      drawFigure(ctx, w, { hat: 'earflap', scarf: '#d8d2c4', front: [5, -22] });
      drawHawthornBundle(ctx);
      break;
    case 'cart': {
      drawFigure(ctx, w, { hat: 'earflap', front: [9, -16], back: [8, -16.5] });
      // 推车 + 烤炉（一只汽油桶改的炉子），桶口冒热气
      ctx.strokeStyle = '#5b3f2c';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(8.5, -16);
      ctx.lineTo(13, -12);
      ctx.stroke();
      ctx.fillStyle = '#7b5232';
      ctx.fillRect(12, -13.5, 20, 2.6);
      ctx.fillStyle = '#3e3a36';
      ctx.fillRect(15, -27, 11, 13.5);
      ctx.fillStyle = '#56504a';
      ctx.fillRect(15, -23, 11, 1);
      ctx.fillStyle = '#e07a2a';
      ctx.fillRect(17, -20.5, 7, 2.5);
      ctx.fillStyle = '#b5652e'; // 炉口摆着的白薯
      ctx.beginPath();
      ctx.ellipse(18.5, -27.8, 2.4, 1.2, 0.2, 0, Math.PI * 2);
      ctx.ellipse(23, -27.8, 2.2, 1.1, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2a2420';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(23, -4.5, 4.3, 0, Math.PI * 2);
      ctx.moveTo(23 + Math.cos(w.phase) * 4.3, -4.5 + Math.sin(w.phase) * 4.3);
      ctx.lineTo(23 - Math.cos(w.phase) * 4.3, -4.5 - Math.sin(w.phase) * 4.3);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 3; i++) {
        const t = (time * 0.6 + i * 0.33) % 1;
        ctx.globalAlpha = (1 - t) * 0.9;
        ctx.beginPath();
        ctx.moveTo(18 + i * 2.5, -30 - t * 12);
        ctx.quadraticCurveTo(21 + i * 2.5 + Math.sin(time * 3 + i) * 2, -34 - t * 12, 18 + i * 2.5, -38 - t * 12);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'pinwheel': {
      drawFigure(ctx, w, { hat: 'kidBuns', scarf: '#f2c14e', front: [5, -27] });
      ctx.strokeStyle = '#8a6a3a';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(5, -26);
      ctx.lineTo(5, -40);
      ctx.stroke();
      const colors = ['#e8453c', '#f2c14e', '#4ea8ff', '#5bd63f'];
      for (let i = 0; i < 4; i++) {
        const a = time * 7 + (i * Math.PI) / 2;
        ctx.fillStyle = colors[i];
        ctx.beginPath();
        ctx.moveTo(5, -40);
        ctx.lineTo(5 + Math.cos(a) * 5.5, -40 + Math.sin(a) * 5.5);
        ctx.lineTo(5 + Math.cos(a + 0.75) * 3.8, -40 + Math.sin(a + 0.75) * 3.8);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'birdcage': {
      // 提着鸟笼遛弯的大爷：瓜皮帽、长围巾，鸟笼罩着半边蓝布
      drawFigure(ctx, w, { hat: 'skullcap', scarf: '#6b4a7a', front: [9, -20] });
      ctx.save();
      ctx.translate(9, -20);
      ctx.rotate(swing * 0.12);
      ctx.strokeStyle = '#6b4a2a';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 2.5);
      ctx.stroke();
      const r = 5.5;
      const top = 2.5;
      ctx.fillStyle = 'rgba(255, 248, 230, 0.9)';
      ctx.beginPath();
      ctx.arc(0, top + r, r, Math.PI, 0);
      ctx.lineTo(r, top + r + 5);
      ctx.lineTo(-r, top + r + 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#9a7040';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let k = -4; k <= 4; k += 2) {
        ctx.moveTo(k, top + r - Math.sqrt(r * r - k * k));
        ctx.lineTo(k, top + r + 5);
      }
      ctx.stroke();
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(-r - 1, top + r + 5, r * 2 + 2, 1.6);
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.arc(1, top + r + 1.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(47, 90, 168, 0.92)';
      ctx.beginPath();
      ctx.arc(0, top + r, r + 0.5, Math.PI, Math.PI * 1.55);
      ctx.lineTo(-r * 0.3, top + r + 5);
      ctx.lineTo(-r - 0.5, top + r + 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'lanternKid': {
      drawFigure(ctx, w, { hat: 'beanie', front: [7, -19] });
      ctx.strokeStyle = '#8a6a3a';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(7, -19);
      ctx.lineTo(15, -28);
      ctx.lineTo(15, -24.5);
      ctx.stroke();
      const glow = ctx.createRadialGradient(15, -21, 0.5, 15, -21, 9);
      glow.addColorStop(0, 'rgba(255, 200, 100, 0.6)');
      glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(6, -30, 18, 18);
      ctx.fillStyle = '#e8453c';
      ctx.beginPath();
      ctx.ellipse(15, -21, 3.4, 3.8, Math.sin(time * 4) * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2c14e';
      ctx.fillRect(13.5, -25, 3, 0.9);
      ctx.fillRect(13.5, -17.9, 3, 0.9);
      break;
    }
    case 'bike':
      drawCyclist(ctx, w);
      break;
    case 'shopper': {
      // 置办年货的大妈：一手拎条鱼（年年有余），一手挎着装春联的布兜
      drawFigure(ctx, w, { hat: 'headscarf', front: [7, -15], back: [-6, -15] });
      ctx.strokeStyle = '#8a6a3a';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(7, -15);
      ctx.lineTo(7.5, -12);
      ctx.stroke();
      ctx.fillStyle = '#d0802a';
      ctx.beginPath();
      ctx.ellipse(7.5, -7.5, 1.8, 4.5, 0.1 + swing * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(7.5, -3.2);
      ctx.lineTo(5.6, -1);
      ctx.lineTo(9.4, -1);
      ctx.fill();
      ctx.fillStyle = '#1f4f9a'; // 布兜
      ctx.beginPath();
      ctx.moveTo(-9, -14);
      ctx.lineTo(-3, -14);
      ctx.lineTo(-3.5, -6);
      ctx.lineTo(-8.5, -6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d0302a'; // 卷着的春联露出一截
      ctx.fillRect(-7.5, -18, 1.8, 5);
      ctx.fillRect(-5.3, -17, 1.6, 4);
      break;
    }
    case 'sweeper': {
      // 扫雪的大爷：两手握竹扫帚，左右扫；扫帚头前面扬起一点雪
      const sweep = Math.sin(time * 3.2) * 4;
      drawFigure(ctx, w, { hat: 'earflap', scarf: '#3a3a3a', front: [5, -16], back: [2, -21], stride: 0.4 });
      ctx.strokeStyle = '#a07a3c';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(1, -23);
      ctx.lineTo(9 + sweep, -2);
      ctx.stroke();
      ctx.fillStyle = '#c8a25a';
      ctx.beginPath();
      ctx.moveTo(8.5 + sweep, -4);
      ctx.lineTo(5.5 + sweep, 0);
      ctx.lineTo(14.5 + sweep, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (let k = 0; k < 3; k++) {
        const t = (time * 1.6 + k / 3) % 1;
        ctx.globalAlpha = 1 - t;
        ctx.beginPath();
        ctx.arc(14 + sweep + t * 6, -1 - t * 5 - k, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'firecracker': {
      // 挑着一挂鞭炮的孩子，竹竿扛在肩上，鞭炮在竿头晃
      drawFigure(ctx, w, { hat: 'beanie', scarf: '#f2c14e', front: [5, -22] });
      ctx.strokeStyle = '#a07a3c';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-3, -18);
      ctx.lineTo(16, -36);
      ctx.stroke();
      const sway = Math.sin(time * 3 + w.x) * 0.15;
      ctx.save();
      ctx.translate(16, -36);
      ctx.rotate(sway);
      ctx.strokeStyle = '#7a5a3a';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 14);
      ctx.stroke();
      for (let k = 0; k < 7; k++) {
        ctx.fillStyle = '#d9221a';
        ctx.fillRect(-2.4, 1.5 + k * 1.8, 2, 1.3);
        ctx.fillRect(0.4, 2.3 + k * 1.8, 2, 1.3);
      }
      ctx.fillStyle = '#f2c14e';
      ctx.fillRect(-0.4, 14, 0.8, 1.5);
      ctx.restore();
      break;
    }
    default:
      drawLionDance(ctx, w, time);
      break;
  }
  ctx.restore();
}
