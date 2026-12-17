/**
 * 共用的小画笔：字体、圆角矩形、竖排文字。各绘制模块都用，单独放一处。
 */

/** 中文字体回退链。只写 sans-serif 的话部分 Linux 上会落到没有中文字形的字体 */
export const CJK_FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC", sans-serif';
export const CJK_SERIF = '"STKaiti", "KaiTi", "Kaiti SC", "Noto Serif CJK SC", serif';

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/** 红纸条 + 竖排字（春联） */
export function drawVerticalStrip(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = '#d0302a';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(x + w - 1, y, 1, h);
  const chars = Array.from(text);
  const step = h / chars.length;
  const size = Math.max(5, Math.min(w - 1, step * 0.92));
  ctx.fillStyle = '#1d140c';
  ctx.font = `bold ${size}px ${CJK_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, i) => ctx.fillText(ch, x + w / 2, y + step * (i + 0.5)));
}

/** 横批 */
export function drawHorizontalStrip(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = '#d0302a';
  ctx.fillRect(cx - w / 2, y, w, h);
  const chars = Array.from(text);
  const step = w / chars.length;
  ctx.fillStyle = '#1d140c';
  ctx.font = `bold ${Math.max(5, Math.min(h - 1, step * 0.9))}px ${CJK_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, i) => ctx.fillText(ch, cx - w / 2 + step * (i + 0.5), y + h / 2 + 0.5));
}

/** 倒贴的福字（菱形红纸，字转 180°：「福倒了」=「福到了」） */
export function drawFu(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, upsideDown = true): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#d0302a';
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(-size / 2 + 1.5, -size / 2 + 1.5, size - 3, size - 3);
  ctx.rotate(-Math.PI / 4 + (upsideDown ? Math.PI : 0));
  ctx.fillStyle = '#1d140c';
  ctx.font = `bold ${size * 0.95}px ${CJK_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('福', 0, size * 0.04);
  ctx.restore();
}

/** 祥云：三个圆弧叠成的一朵，末端卷一下 */
export function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#fff6e6';
  ctx.strokeStyle = '#e8b04a';
  ctx.lineWidth = 1.4 / s;
  ctx.beginPath();
  ctx.moveTo(-34, 6);
  ctx.bezierCurveTo(-40, -6, -24, -16, -14, -8);
  ctx.bezierCurveTo(-12, -24, 12, -24, 12, -8);
  ctx.bezierCurveTo(22, -16, 38, -6, 32, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 云尾的卷
  ctx.beginPath();
  ctx.arc(-6, -2, 5, Math.PI * 0.2, Math.PI * 1.6);
  ctx.moveTo(18, 0);
  ctx.arc(14, 0, 4, 0, Math.PI * 1.3);
  ctx.stroke();
  ctx.restore();
}
