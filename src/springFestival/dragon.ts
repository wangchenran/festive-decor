/**
 * 龙的运动学：一条「头带身」的链，纯计算、可单测。
 *
 * 龙头自己转向追目标（转向速度有上限），身体每一节只跟着前一节、保持固定间距。
 * 这样转弯时身体自然沿着龙头走过的轨迹甩过去，不必预先规划路径；
 * 掉头追绣球时会画出一个大弧，而不是原地翻面。
 */

export interface Vec {
  x: number;
  y: number;
}

export interface Dragon {
  /** [0] 是龙头，往后依次到尾巴 */
  segments: Vec[];
  /** 龙头朝向（弧度） */
  heading: number;
  speed: number;
}

export interface SteerOptions {
  maxSpeed: number;
  /** 每秒最多转多少弧度。太大会原地急转，看着像虫子 */
  turnRate: number;
  /**
   * 停靠距离：给了就在离目标这么远处减速停下、龙头正对着它（鼠标拿着龙珠不动时用）。
   * 不给就保留速度下限，绕着目标打转
   */
  hold?: number;
}

export const SEGMENT_COUNT = 28;
export const SEGMENT_SPACING = 6.5;

export function wrapAngle(a: number): number {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/** 龙头在 (x, y)、朝 heading，身体顺着反方向排开 */
export function createDragon(x: number, y: number, heading: number): Dragon {
  const segments: Vec[] = [];
  for (let i = 0; i < SEGMENT_COUNT; i++) {
    segments.push({
      x: x - Math.cos(heading) * SEGMENT_SPACING * i,
      y: y - Math.sin(heading) * SEGMENT_SPACING * i,
    });
  }
  return { segments, heading, speed: 0 };
}

/**
 * 每一节都拉到距前一节恰好 spacing 的位置。
 * 推和拉都做（不只是「超了才拉」）：只拉的话急转弯时后面几节会挤成一团，
 * 龙身看起来突然变短。
 */
export function followChain(segments: Vec[], spacing: number): void {
  for (let i = 1; i < segments.length; i++) {
    const prev = segments[i - 1];
    const seg = segments[i];
    const dx = seg.x - prev.x;
    const dy = seg.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) {
      // 两节重合时没有方向可言，往左下随便错开一点，下一帧就散开了
      seg.x = prev.x - spacing;
      continue;
    }
    seg.x = prev.x + (dx / len) * spacing;
    seg.y = prev.y + (dy / len) * spacing;
  }
}

/**
 * 龙头转向目标并前进一步。
 *
 * 离目标越近速度越慢。巡游时**保留一个下限**，龙绕着绣球游；给了 hold 时
 * 游到跟前就停：目标不动还一直绕圈，看着像在原地打转。
 */
export function steer(dragon: Dragon, target: Vec, dt: number, options: SteerOptions): void {
  const head = dragon.segments[0];
  const dx = target.x - head.x;
  const dy = target.y - head.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 1e-6) {
    const diff = wrapAngle(Math.atan2(dy, dx) - dragon.heading);
    const maxTurn = options.turnRate * dt;
    dragon.heading = wrapAngle(dragon.heading + Math.max(-maxTurn, Math.min(maxTurn, diff)));
  }
  let closeness = Math.max(0.3, Math.min(1, (dist - 16) / 90));
  if (options.hold !== undefined) {
    const facing = Math.abs(wrapAngle(Math.atan2(dy, dx) - dragon.heading)) < Math.PI / 2;
    // 目标在身后时原地掉头会把脖子折断，留着下限绕回来一次再停
    closeness = facing ? Math.max(0, Math.min(1, (dist - options.hold) / 80)) : 0.3;
  }
  const targetSpeed = options.maxSpeed * closeness;
  // 刹车比加速快：减速一拖，停下时龙头已经冲过目标、把绣球压在脸上
  const rate = options.hold !== undefined && targetSpeed < dragon.speed ? 8 : 3;
  dragon.speed += (targetSpeed - dragon.speed) * Math.min(1, dt * rate);
  head.x += Math.cos(dragon.heading) * dragon.speed * dt;
  head.y += Math.sin(dragon.heading) * dragon.speed * dt;
  followChain(dragon.segments, SEGMENT_SPACING);
}

/**
 * 第 i 节的半径：颈部略细、前三分之一最粗、往尾巴收尖。
 * 只靠线性收尖的话龙像一根胡萝卜。
 */
export function segmentRadius(i: number, count = SEGMENT_COUNT): number {
  const t = i / (count - 1);
  const taper = Math.pow(1 - t, 0.75);
  const neck = i < 3 ? 0.82 + i * 0.06 : 1;
  return Math.max(2.2, 9.6 * taper * neck);
}

/** 第 i 节的前进方向（指向前一节），龙头取 heading */
export function segmentAngle(dragon: Dragon, i: number): number {
  if (i === 0) return dragon.heading;
  const prev = dragon.segments[i - 1];
  const seg = dragon.segments[i];
  return Math.atan2(prev.y - seg.y, prev.x - seg.x);
}
