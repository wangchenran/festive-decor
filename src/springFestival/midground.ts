/**
 * 中景：前排院墙和远景古建筑之间的零散物件。都是一件一件隔开摆的，不连成排，
 * 静态的只从墙头往上露一点，留白不被吃掉。
 *
 * - 房屋剪影：隔一段才有一两座院里的房子，从墙后露出屋顶，部分带烟囱冒炊烟
 *
 * 坐标与胡同一样是本地坐标。
 */
import type { Rng } from './hutong';
import { firstOverlap, type Span } from './skyline';

export interface Chimney {
  x: number;
  /** 烟囱顶到路面的高度 */
  h: number;
}

/** 中景的一座房子：灰墙 + 一面坡屋顶，只露上半截 */
export interface MidHouse {
  x: number;
  w: number;
  /** 檐口到路面的高度 */
  eave: number;
  /** 屋顶高 */
  roof: number;
  /** 歇山顶两角起翘；硬山顶两头平 */
  hip: boolean;
  /** 山墙朝外：房子侧对着胡同，露出三角形的山墙和两道斜屋檐，不再是一面梯形屋顶 */
  gable: boolean;
}

/**
 * 一组一组地摆，组与组之间留大段空白：一组一到两座，第二座错开半个身位、高低不一。
 * 连成一排的话就回到了之前那排齐整的房子。
 * blocked：远景古建筑占的范围，整组撞上了就挪到它右边再摆，前后两层叠在一起就乱
 */
export function buildMidHouses(rng: Rng, width: number, blocked: Span[] = []): { houses: MidHouse[]; chimneys: Chimney[] } {
  const houses: MidHouse[] = [];
  const chimneys: Chimney[] = [];
  let x = 40 + rng() * 200;
  while (x < width + 40) {
    const count = rng() < 0.45 ? 2 : 1;
    const group: MidHouse[] = [];
    const groupChimneys: Chimney[] = [];
    let cx = x;
    let end = x;
    for (let i = 0; i < count; i++) {
      const gable = rng() < 0.4;
      // 侧面窄：房子的进深比面阔小
      const w = gable ? Math.round(32 + rng() * 16) : Math.round(44 + rng() * 36);
      const house: MidHouse = {
        x: cx,
        w,
        eave: Math.round(44 + rng() * 8),
        roof: gable ? Math.round(w * 0.36) : Math.round(9 + rng() * 4),
        hip: rng() < 0.4,
        gable,
      };
      group.push(house);
      if (rng() < 0.45) groupChimneys.push({ x: cx + w * (0.25 + rng() * 0.5), h: house.eave + house.roof + 5 });
      end = Math.max(end, cx + w);
      cx += w * (0.55 + rng() * 0.25);
    }
    // 屋檐两头各挑出 3
    const hit = firstOverlap(blocked, x - 3, end + 3);
    if (hit) {
      x = hit[1] + 4;
      continue;
    }
    houses.push(...group);
    chimneys.push(...groupChimneys);
    x = end + 240 + rng() * 220;
  }
  return { houses, chimneys };
}

/** 中景房屋占的横向范围，外扩 margin */
export function houseSpans(houses: MidHouse[], margin: number): Span[] {
  return houses.map((h) => [h.x - 3 - margin, h.x + h.w + 3 + margin]);
}

const BRICK = '#9a8f88';
const BRICK_DARK = '#7f746e';
const SNOW = '#f7f9fb';

export function drawChimneys(ctx: CanvasRenderingContext2D, chimneys: Chimney[], groundY: number): void {
  for (const c of chimneys) {
    const top = groundY - c.h;
    ctx.fillStyle = BRICK;
    ctx.fillRect(c.x - 2.5, top, 5, 9);
    ctx.fillStyle = BRICK_DARK;
    for (let y = top + 3; y < top + 9; y += 3) ctx.fillRect(c.x - 2.5, y, 5, 0.5);
    ctx.fillRect(c.x - 3.3, top - 1.5, 6.6, 2);
    ctx.fillStyle = SNOW;
    ctx.fillRect(c.x - 3.6, top - 2.6, 7.2, 1.4);
  }
}

/** 炊烟：一串越飘越大、越淡的烟团，往一侧斜散 */
export function drawSmoke(ctx: CanvasRenderingContext2D, chimneys: Chimney[], groundY: number, time: number, left: number): void {
  chimneys.forEach((c, n) => {
    if (c.x < left) return;
    const top = groundY - c.h - 3;
    for (let k = 0; k < 6; k++) {
      const t = (time * 0.09 + k / 6 + n * 0.37) % 1;
      const x = c.x + t * 26 + Math.sin(time * 0.8 + k + n) * 2 * t;
      const y = top - t * 46;
      ctx.fillStyle = `rgba(190, 196, 205, ${0.42 * (1 - t) * Math.min(1, t * 6)})`;
      ctx.beginPath();
      ctx.arc(x, y, 2 + t * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

const HOUSE_WALL = '#b3bbc6';
const HOUSE_ROOF = '#8e98a6';
const HOUSE_RIDGE = '#7c8694';

/** 中景房屋剪影：颜色介于远景和前排之间，只画墙的上半截，下面被前排院墙挡住 */
export function drawMidHouses(ctx: CanvasRenderingContext2D, houses: MidHouse[], groundY: number): void {
  for (const h of houses) {
    if (h.gable) {
      drawGableHouse(ctx, h, groundY);
      continue;
    }
    const eave = groundY - h.eave;
    ctx.fillStyle = HOUSE_WALL;
    ctx.fillRect(h.x + 2, eave, h.w - 4, h.eave - 20);
    // 檐下一道暗影，墙上一扇小窗
    ctx.fillStyle = 'rgba(80, 90, 105, 0.18)';
    ctx.fillRect(h.x + 2, eave, h.w - 4, 2);
    ctx.fillStyle = '#9ea7b3';
    ctx.fillRect(h.x + h.w * 0.5 - 4, eave + 5, 8, 6);
    ctx.fillStyle = HOUSE_ROOF;
    ctx.beginPath();
    const curl = h.hip ? 3 : 0;
    ctx.moveTo(h.x - 3, eave + 1 - curl);
    ctx.quadraticCurveTo(h.x + 2, eave + 1, h.x + 6, eave + 1);
    ctx.lineTo(h.x + h.w - 6, eave + 1);
    ctx.quadraticCurveTo(h.x + h.w - 2, eave + 1, h.x + h.w + 3, eave + 1 - curl);
    ctx.lineTo(h.x + h.w - (h.hip ? 9 : 4), eave - h.roof);
    ctx.lineTo(h.x + (h.hip ? 9 : 4), eave - h.roof);
    ctx.closePath();
    ctx.fill();
    // 正脊 + 积雪：屋面上半截一层白
    ctx.fillStyle = HOUSE_RIDGE;
    ctx.fillRect(h.x + (h.hip ? 8 : 3), eave - h.roof - 1.6, h.w - (h.hip ? 16 : 6), 1.8);
    ctx.fillStyle = SNOW;
    ctx.beginPath();
    ctx.moveTo(h.x + (h.hip ? 9 : 4), eave - h.roof - 0.4);
    ctx.lineTo(h.x + h.w - (h.hip ? 9 : 4), eave - h.roof - 0.4);
    ctx.lineTo(h.x + h.w - (h.hip ? 6 : 2), eave - h.roof * 0.45);
    ctx.quadraticCurveTo(h.x + h.w / 2, eave - h.roof * 0.62, h.x + (h.hip ? 6 : 2), eave - h.roof * 0.45);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * 山墙朝外的房子：墙身 + 三角山尖，两道斜屋檐挑出墙外、上面压雪，
 * 山尖上一块圆形的山花（通风口）
 */
function drawGableHouse(ctx: CanvasRenderingContext2D, h: MidHouse, groundY: number): void {
  const eave = groundY - h.eave;
  const cx = h.x + h.w / 2;
  const apex = eave - h.roof;
  ctx.fillStyle = HOUSE_WALL;
  ctx.fillRect(h.x + 2, eave, h.w - 4, h.eave - 20);
  ctx.beginPath();
  ctx.moveTo(h.x + 2, eave + 0.5);
  ctx.lineTo(cx, apex + 1);
  ctx.lineTo(h.x + h.w - 2, eave + 0.5);
  ctx.closePath();
  ctx.fill();
  // 山花
  ctx.fillStyle = '#9ea7b3';
  ctx.beginPath();
  ctx.arc(cx, eave - h.roof * 0.4, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // 墙身上一扇小窗
  ctx.fillRect(cx - 2.5, eave + 5, 5, 6);
  // 两道斜屋檐：挑出墙外，檐口略往上翘一点
  ctx.strokeStyle = HOUSE_ROOF;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(h.x - 2.5, eave + 2.5);
  ctx.lineTo(cx, apex - 0.5);
  ctx.lineTo(h.x + h.w + 2.5, eave + 2.5);
  ctx.stroke();
  // 雪：顺着两道斜檐盖一层，山尖上厚一点
  ctx.strokeStyle = SNOW;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(h.x - 1.5, eave + 0.9);
  ctx.lineTo(cx, apex - 2);
  ctx.lineTo(h.x + h.w + 1.5, eave + 0.9);
  ctx.stroke();
  ctx.fillStyle = HOUSE_RIDGE;
  ctx.beginPath();
  ctx.arc(cx, apex - 1, 1.2, 0, Math.PI * 2);
  ctx.fill();
}

