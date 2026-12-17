/**
 * 场景里的独立小东西：只认 ctx 和参数，不碰场景状态，方便单独调。
 * 坐标约定与圣诞树一致：原点在脚下，y 轴向上为负，缩放由调用方 ctx.scale 完成。
 */

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/**
 * 圣诞帽。**帽尖朝 -x（身后）**：朝前的话像顶着个锥子往前冲，
 * 戴帽的人和车都是朝 +x 的，帽尖必须往后垂。
 */
export function drawSantaHat(ctx: CanvasRenderingContext2D, width: number): void {
  const w = width / 2;
  ctx.beginPath();
  ctx.moveTo(w, -1);
  ctx.quadraticCurveTo(w * 0.2, -w * 2.1, -w * 1.1, -w * 1.5);
  ctx.lineTo(-w, 0);
  ctx.closePath();
  ctx.fillStyle = '#e8453c';
  ctx.fill();
  ctx.strokeStyle = '#a82b23';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // 帽檐与绒球描一道淡蓝边：网站底色也是白的，纯白块叠上去等于看不见
  ctx.strokeStyle = '#b9d3ef';
  ctx.lineWidth = 1;
  roundRect(ctx, -w * 1.15, -1, width * 1.15, w * 0.55, w * 0.27);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.stroke();
  // 帽尖绒球
  ctx.beginPath();
  ctx.arc(-w * 1.1, -w * 1.5, w * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
export interface SnowmanOptions {
  /** 挥手幅度（弧度），悬停时摆动 */
  wave: number;
  /** 围巾颜色，几个雪人换着来 */
  scarf: string;
  /**
   * 被雪球砸塌的程度 0~1。连续量而不是分级：
   * 0.62 之前头还在（越砸越往下陷、越歪），之后头掉成脚边一坨，
   * 中段球同时被压扁，到 1 就只剩一堆散雪和躺在上面的帽子。
   */
  damage: number;
}

/** 三球雪人，戴圣诞帽。远景用，细节按 scale 缩掉也不会糊 */
export function drawSnowman(ctx: CanvasRenderingContext2D, options: SnowmanOptions): void {
  const { wave, scarf } = options;
  const damage = Math.max(0, Math.min(1, options.damage));
  const headOn = damage < 0.62;
  const headDrop = damage * 14;
  const headTilt = damage * 0.7;
  const midSquash = 1 - Math.min(0.6, Math.max(0, damage - 0.22) * 1.5);
  const baseSquash = 1 - damage * 0.34;
  const baseWiden = 1 + damage * 0.26;

  // 落地阴影：塌了摊得更开
  ctx.fillStyle = 'rgba(90, 120, 160, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, -2, 18 * baseWiden, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 三个雪球，各带一点径向高光
  const ball = (cx: number, cy: number, r: number, squashY = 1, widen = 1) => {
    const gradient = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(1, '#dce9f7');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * widen, r * squashY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b9d3ef';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  };

  // 树枝手臂：右臂随 wave 摆；塌到一半手臂掉在地上
  ctx.strokeStyle = '#8c5a2b';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  // 手臂插在中段球上：球下沉它就跟着沉，塌过半才掉到地上。
  // 这段过渡必须是连续插值 —— 用阈值直接切的话手臂会凭空跳到脚边
  const fallen = Math.min(1, Math.max(0, (damage - 0.42) / 0.25));
  const arm = (sign: number, angle: number) => {
    ctx.save();
    const standX = sign * 11;
    const standY = -28 + damage * 11;
    const fallenX = sign * (19 + damage * 9);
    const fallenY = -2.5;
    ctx.translate(
      standX + (fallenX - standX) * fallen,
      standY + (fallenY - standY) * fallen,
    );
    ctx.rotate(sign * (angle + (1.45 - angle) * fallen));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(sign * 13, -7);
    ctx.moveTo(sign * 9, -5);
    ctx.lineTo(sign * 13, -11);
    ctx.moveTo(sign * 11, -6);
    ctx.lineTo(sign * 16, -3);
    ctx.stroke();
    ctx.restore();
  };
  arm(-1, 0.18);
  arm(1, -0.5 + wave);
  ctx.lineCap = 'butt';

  // 矮胖身材：底球又宽又扁、三球间距压小，整体宽高比约 1.7
  // （原先 14/10.5/7.8 配 -14/-33/-47 的站位是 2.2，看着细高）
  ball(0, -13 * baseSquash, 16.5, baseSquash * 0.88, baseWiden * 1.08);
  ball(0, (-29 + damage * 18) * baseSquash, 12, midSquash * 0.95, 1 + damage * 0.45);

  // 砸下来的散雪：越塌越多
  if (damage > 0.15) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.strokeStyle = '#c3dbf3';
    ctx.lineWidth = 1;
    for (const [dx, dy, r] of [
      [-17, -3, 5.5],
      [15, -4, 6.5],
      [-8, -2, 4.5],
      [22, -3, 4.5],
    ]) {
      ctx.beginPath();
      ctx.ellipse(dx * (0.6 + damage * 0.5), dy, r * damage, r * damage * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  // 掉在脚边的头
  if (!headOn) {
    ball(18, -8, 8.6, 0.85, 1.05);
  }
  // 围巾与煤扣跟着中段球下沉，并随之摊平 —— 塌完了围巾该瘫在雪堆上
  ctx.save();
  ctx.translate(0, damage * 28);
  ctx.scale(1 + damage * 0.35, 1 - damage * 0.55);
  ctx.fillStyle = scarf;
  roundRect(ctx, -10.5, -37, 21, 6, 3);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(5, -36);
  ctx.quadraticCurveTo(13, -29, 10, -19);
  ctx.lineTo(4, -21);
  ctx.quadraticCurveTo(7, -28, 2, -35);
  ctx.closePath();
  ctx.fill();
  if (damage < 0.6) {
    ctx.fillStyle = '#2f3b4a';
    for (const cy of [-31, -24]) {
      ctx.beginPath();
      ctx.arc(0, cy, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  if (headOn) {
    // 头、脸、帽子同一个变换：越砸越往下陷、越歪，否则脸会飘在头外面
    ctx.save();
    ctx.translate(0, -41 + headDrop);
    ctx.rotate(headTilt);
    ball(0, 0, 9.2, 0.94, 1.04);
    ctx.fillStyle = '#2f3b4a';
    for (const dx of [-3.4, 3.4]) {
      ctx.beginPath();
      ctx.arc(dx, -3.4, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(0, -0.5);
    ctx.lineTo(8, 1);
    ctx.lineTo(0, 2.5);
    ctx.closePath();
    ctx.fillStyle = '#f08a24';
    ctx.fill();
    ctx.strokeStyle = '#2f3b4a';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(0, 1.5, 4.6, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
    ctx.translate(0, -7.5);
    drawSantaHat(ctx, 16);
    ctx.restore();
  } else {
    // 头掉了，帽子歪在那坨雪上
    ctx.save();
    ctx.translate(16, -15);
    ctx.rotate(0.9);
    drawSantaHat(ctx, 16);
    ctx.restore();
  }
}

/**
 * 推着走的雪球。正圆 + 几道弧线看着假，关键是这四件事：
 *
 * 1. **轮廓是不规则的**，且起伏跟着滚动角一起转 —— 正圆无论怎么加纹理都看不出在滚，
 *    而凸起转起来一眼就是「滚」。起伏值由调用方固定传入，不能每帧随机，否则是沸腾的果冻
 * 2. **底部压扁并陷进雪里**，加接触阴影：悬在雪面上的球像贴图
 * 3. **下缘有一圈环境遮蔽**，只有径向高光的球是塑料感
 * 4. **一道收口的螺旋缝**，那是卷雪时最后一层的边，比几道随机弧线更像滚出来的
 */
export function drawSnowball(
  ctx: CanvasRenderingContext2D,
  r: number,
  angle: number,
  bumps: number[],
): void {
  // 接触阴影：画在球体之前，稍微偏向光源反侧
  ctx.fillStyle = 'rgba(90, 120, 160, 0.22)';
  ctx.beginPath();
  ctx.ellipse(r * 0.1, r * 0.88, r * 0.92, r * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // 不规则轮廓：极坐标采样 + 中点二次曲线磨圆，整体随 angle 旋转
  const n = bumps.length;
  const point = (i: number): [number, number] => {
    const a = angle + (i / n) * Math.PI * 2;
    const radius = r * (1 + bumps[((i % n) + n) % n] * 0.045);
    // 贴地那一侧压扁 6%，雪球压在雪上会塌一点
    const squash = 1 - 0.06 * Math.max(0, Math.sin(a));
    return [Math.cos(a) * radius, Math.sin(a) * radius * squash];
  };
  ctx.beginPath();
  const [sx, sy] = point(0);
  const [nx, ny] = point(1);
  ctx.moveTo((sx + nx) / 2, (sy + ny) / 2);
  for (let i = 1; i <= n; i++) {
    const [cx, cy] = point(i);
    const [ex, ey] = point(i + 1);
    ctx.quadraticCurveTo(cx, cy, (cx + ex) / 2, (cy + ey) / 2);
  }
  ctx.closePath();

  const gradient = ctx.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.12, 0, 0, r * 1.05);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.62, '#f2f8ff');
  gradient.addColorStop(1, '#cfe1f3');
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = 'rgba(150, 185, 220, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.save();
  ctx.clip();
  // 下缘环境遮蔽
  const occlusion = ctx.createRadialGradient(0, r * 0.55, r * 0.1, 0, r * 0.5, r * 1.1);
  occlusion.addColorStop(0, 'rgba(120, 155, 195, 0.35)');
  occlusion.addColorStop(1, 'rgba(120, 155, 195, 0)');
  ctx.fillStyle = occlusion;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  ctx.rotate(angle);
  // 收口的螺旋缝
  ctx.strokeStyle = 'rgba(146, 182, 218, 0.5)';
  ctx.lineWidth = Math.max(0.8, r * 0.055);
  ctx.beginPath();
  for (let i = 0; i <= 34; i++) {
    const t = i / 34;
    const a = t * Math.PI * 3;
    const radius = r * (0.18 + t * 0.74);
    const px = Math.cos(a) * radius;
    const py = Math.sin(a) * radius * 0.92;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  // 卷进去的雪块斑块，打断均匀的填充
  ctx.fillStyle = 'rgba(205, 224, 242, 0.75)';
  for (const [dx, dy, rr] of [
    [-0.42, 0.18, 0.2],
    [0.3, 0.42, 0.16],
    [0.46, -0.3, 0.13],
  ]) {
    ctx.beginPath();
    ctx.ellipse(r * dx, r * dy, r * rr, r * rr * 0.72, dx, 0, Math.PI * 2);
    ctx.fill();
  }
  // 滚进去的草屑
  ctx.fillStyle = 'rgba(120, 150, 185, 0.45)';
  for (const [dx, dy, rr] of [
    [-0.25, 0.5, 0.055],
    [0.52, 0.1, 0.04],
    [0.08, 0.62, 0.035],
  ]) {
    ctx.beginPath();
    ctx.arc(r * dx, r * dy, r * rr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
