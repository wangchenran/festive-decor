/**
 * 粒子与飘字：烟花、金币、福字、掉下来的柿子、吉利话。都是「发出去、按物理走完、消失」的东西。
 */
import { CJK_FONT, CJK_SERIF, roundRect } from './paint';

export interface Shell {
  x: number;
  y: number;
  vy: number;
  /** 到这个高度炸开 */
  burstY: number;
  hue: number;
}

export type ParticleKind = 'spark' | 'coin' | 'fu' | 'persimmon' | 'confetti' | 'petal' | 'snow';

export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  spin: number;
  /** 落到这个 y 就停住淡出（地面）；Infinity 表示不管 */
  floor: number;
  /** 受重力的程度：烟花火星轻飘飘，金币沉 */
  gravity: number;
}

export interface FloatText {
  x: number;
  y: number;
  vy: number;
  life: number;
  text: string;
  color: string;
  size: number;
}

export interface Bubble {
  text: string;
  /** 跟着谁走由调用方每帧更新 */
  x: number;
  y: number;
}

/** 烟花配色：红、金、橙、粉为主，偶尔一发紫。底色是白的，浅色和绿色炸开几乎看不见 */
const FIREWORK_HUES = [0, 6, 40, 46, 350, 24, 330, 0, 42, 280];

export function launchShell(x: number, groundY: number, height: number): Shell {
  return {
    x,
    y: groundY,
    vy: -(height * 0.75 + Math.random() * height * 0.25),
    burstY: height * (0.18 + Math.random() * 0.22),
    hue: FIREWORK_HUES[Math.floor(Math.random() * FIREWORK_HUES.length)],
  };
}

/** 炸开：一圈火星 + 一圈更慢的内圈，两层才有菊花的层次 */
export function burstShell(shell: Shell, out: Particle[]): void {
  // [数量, 速度, 亮度]。亮度压在 50% 左右：白底上 85% 的浅色火星等于没有
  const rings: Array<[number, number, number]> = [
    [72, 165, 50],
    [40, 90, 56],
  ];
  for (const [count, speed, light] of rings) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.1;
      const v = speed * (0.85 + Math.random() * 0.3);
      out.push({
        kind: 'spark',
        x: shell.x,
        y: shell.y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 1.3 + Math.random() * 0.5,
        maxLife: 1.8,
        size: 2 + Math.random() * 1.4,
        color: `hsl(${shell.hue + (Math.random() - 0.5) * 16}, 92%, ${light}%)`,
        spin: 0,
        floor: Infinity,
        gravity: 0.35,
      });
    }
  }
}

export function stepParticles(list: Particle[], dt: number): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    const drag = p.kind === 'spark' ? 1.6 : p.kind === 'confetti' ? 2.2 : p.kind === 'petal' || p.kind === 'snow' ? 2.6 : 0.2;
    p.vx -= p.vx * drag * dt;
    p.vy -= p.vy * drag * dt;
    p.vy += 420 * p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.spin += dt * (p.kind === 'coin' ? 9 : 3);
    if (p.y > p.floor) {
      p.y = p.floor;
      // 金币落地弹一下再躺平
      p.vy = p.kind === 'coin' && Math.abs(p.vy) > 60 ? -p.vy * 0.35 : 0;
      p.vx *= 0.6;
      p.life = Math.min(p.life, 0.9);
    }
  }
}

export function drawParticles(ctx: CanvasRenderingContext2D, list: Particle[]): void {
  for (const p of list) {
    const alpha = Math.min(1, p.life / Math.min(0.6, p.maxLife * 0.5));
    ctx.globalAlpha = Math.max(0, alpha);
    switch (p.kind) {
      case 'spark': {
        // 拖一道尾巴：单个方点散开像一圈芝麻，带尾巴才是菊花
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        break;
      }
      case 'petal':
        // 花瓣：小椭圆，飘的时候翻转（横向压扁程度随 spin 变）
        ctx.save();
        ctx.translate(p.x + Math.sin(p.spin * 2) * 2, p.y);
        ctx.rotate(p.spin);
        ctx.scale(1, Math.max(0.25, Math.abs(Math.cos(p.spin * 1.7))));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      case 'snow':
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = 'rgba(150, 175, 205, 0.6)';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      case 'confetti':
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
        ctx.restore();
        break;
      case 'coin': {
        // 铜钱：外圆内方，转起来横向压扁
        const sx = Math.max(0.15, Math.abs(Math.cos(p.spin)));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(sx, 1);
        ctx.fillStyle = '#f2b533';
        ctx.strokeStyle = '#a8740f';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#a8740f';
        ctx.fillRect(-p.size * 0.3, -p.size * 0.3, p.size * 0.6, p.size * 0.6);
        ctx.restore();
        break;
      }
      case 'fu':
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI / 4 + Math.sin(p.spin) * 0.3);
        ctx.fillStyle = '#d0302a';
        ctx.fillRect(-p.size, -p.size, p.size * 2, p.size * 2);
        ctx.rotate(-Math.PI / 4);
        ctx.fillStyle = '#ffd666';
        ctx.font = `bold ${p.size * 1.7}px ${CJK_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('福', 0, 0.5);
        ctx.restore();
        break;
      default:
        ctx.fillStyle = '#f08a24';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size, p.size * 0.86, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3d6b2a';
        ctx.fillRect(p.x - 1.5, p.y - p.size - 0.6, 3, 1.4);
        break;
    }
  }
  ctx.globalAlpha = 1;
}

export function drawShells(ctx: CanvasRenderingContext2D, shells: Shell[]): void {
  for (const s of shells) {
    ctx.strokeStyle = `hsla(${s.hue}, 90%, 70%, 0.8)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x, s.y - s.vy * 0.04);
    ctx.stroke();
  }
}

export function drawFloatTexts(ctx: CanvasRenderingContext2D, list: FloatText[]): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const t of list) {
    ctx.globalAlpha = Math.max(0, Math.min(1, t.life / 0.5));
    ctx.font = `bold ${t.size}px ${CJK_FONT}`;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

/** 行人头顶的对话气泡 */
export function drawBubble(ctx: CanvasRenderingContext2D, b: Bubble, alpha: number): void {
  ctx.globalAlpha = alpha;
  ctx.font = `bold 11px ${CJK_FONT}`;
  const w = ctx.measureText(b.text).width + 12;
  const x = b.x - w / 2;
  const y = b.y - 22;
  ctx.fillStyle = '#fffaf0';
  ctx.strokeStyle = '#d0302a';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, 17, 6);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(b.x - 3, y + 17);
  ctx.lineTo(b.x, y + 22);
  ctx.lineTo(b.x + 3, y + 17);
  ctx.fillStyle = '#fffaf0';
  ctx.fill();
  ctx.fillStyle = '#8a1c14';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.text, b.x, y + 9);
  ctx.globalAlpha = 1;
}

/** 飘雪：只在胡同上方那一截飘，不落到整个页面上（页面底色是白的，满屏飘雪只会显得脏） */
export interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  sway: number;
  phase: number;
}

export function makeFlake(width: number, top: number, bottom: number, anywhere: boolean): Flake {
  return {
    x: Math.random() * width,
    y: anywhere ? top + Math.random() * (bottom - top) : top - Math.random() * 30,
    r: 0.9 + Math.random() * 1.5,
    vy: 10 + Math.random() * 16,
    sway: 4 + Math.random() * 10,
    phase: Math.random() * Math.PI * 2,
  };
}

/**
 * @param top 飘雪带的上沿：在这之下 60px 内渐显，免得雪花凭空出现
 */
export function drawFlakes(ctx: CanvasRenderingContext2D, flakes: Flake[], time: number, top: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(140, 165, 200, 0.55)';
  ctx.lineWidth = 0.5;
  for (const f of flakes) {
    const fade = Math.max(0, Math.min(1, (f.y - top) / 60));
    if (fade <= 0) continue;
    ctx.globalAlpha = fade * 0.9;
    ctx.beginPath();
    ctx.arc(f.x + Math.sin(time * 0.8 + f.phase) * f.sway, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
