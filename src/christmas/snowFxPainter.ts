/**
 * 把 SnowFx 的状态画到动态层 canvas 上。每帧整张重画（画布不大，几百 × 一百多像素）。
 *
 * 动态层叠在积雪位图之上、与它同一个原点，往下一直开到弹窗下边框之下（见 fxHeight），
 * 落雪和水珠要一路掉到下边框上。
 */
import { DRAPE_HEIGHT } from './snowDrape';
import { PUFF_LIFE, SWEEP_HALF_WIDTH, type FxState } from './snowFx';

/**
 * 阳光掠过：一条暖白光带，**只画在雪上**。
 * 做法是先画光带，再用积雪位图做 destination-in 蒙版 —— 光带落到雪外的部分被抠掉。
 * 白雪的受光面本来就接近白，光带在那里几乎看不出来；真正被照亮的是
 * 薰衣草蓝的背光面和冰凌，它们会短暂地暖起来、亮起来，这正是"阳光照过来"的样子。
 */
function paintSweep(ctx: CanvasRenderingContext2D, snow: CanvasImageSource, x: number, width: number) {
  const band = ctx.createLinearGradient(x - SWEEP_HALF_WIDTH, 0, x + SWEEP_HALF_WIDTH, 0);
  band.addColorStop(0, 'rgba(255, 246, 220, 0)');
  band.addColorStop(0.5, 'rgba(255, 246, 220, 0.6)');
  band.addColorStop(1, 'rgba(255, 246, 220, 0)');
  ctx.fillStyle = band;
  ctx.fillRect(x - SWEEP_HALF_WIDTH, 0, SWEEP_HALF_WIDTH * 2, DRAPE_HEIGHT);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(snow, 0, 0, width, DRAPE_HEIGHT);
  ctx.globalCompositeOperation = 'source-over';
}

/**
 * 细雪粒：白色本体 + 一道淡蓝描边。落在白色弹窗上时，没有描边就完全看不见；
 * 落在弹窗外的灰色遮罩上时，白色本体本身就够显眼。
 */
function paintCrumbs(ctx: CanvasRenderingContext2D, state: FxState) {
  for (const c of state.crumbs) {
    ctx.globalAlpha = Math.min(1, c.age / 0.08);
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(140, 165, 210, 0.7)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
  // 砸到底边框后崩开的雪沫，边弹边化
  for (const p of state.puffs) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / PUFF_LIFE);
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.5, p.r), 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(140, 165, 210, 0.7)';
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** 水珠：通透的浅蓝，左上一点高光。下落时被拉长 */
function paintDrops(ctx: CanvasRenderingContext2D, state: FxState) {
  for (const drop of state.drops) {
    if (drop.phase === 'grow' || drop.phase === 'fall') {
      const r = drop.r;
      if (r < 0.2) continue;
      const stretch = drop.phase === 'fall' ? Math.min(1.8, 1 + drop.vy / 220) : 1 + 0.25 * (r / drop.rMax);
      ctx.beginPath();
      ctx.ellipse(drop.x, drop.y, r, r * stretch, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(196, 222, 250, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(110, 148, 206, 0.85)';
      ctx.lineWidth = 0.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(drop.x - r * 0.35, drop.y - r * 0.35 * stretch, Math.max(0.35, r * 0.32), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.fill();
    } else if (drop.phase === 'splash') {
      const fade = Math.max(0, 1 - drop.t / 0.35);
      ctx.globalAlpha = fade;
      ctx.fillStyle = 'rgba(150, 185, 230, 0.9)';
      for (const d of drop.splash) {
        ctx.beginPath();
        ctx.arc(d.x, d.y, 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
}

export function paintFx(
  ctx: CanvasRenderingContext2D,
  state: FxState,
  snow: HTMLCanvasElement,
  cssWidth: number,
  dpr: number,
): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (state.sweepX !== null) paintSweep(ctx, snow, state.sweepX, cssWidth);
  paintCrumbs(ctx, state);
  paintDrops(ctx, state);
}
