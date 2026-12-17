import { describe, it, expect } from 'vitest';

import {
  BLEED,
  CORNER_RADIUS,
  DRAPE_HEIGHT,
  ICICLE_MAX_DEPTH,
  MAX_INNER_CLUSTERS,
  RISE,
  THRESHOLD,
  TITLE_SAFE_DEPTH,
  buildIcicles,
  freeSpans,
  renderDrape,
  sampleField,
} from '../snowDrape';

/**
 * 弹窗积雪的形状是随机的（每个弹窗一个种子），所以每条约束都在一批种子 × 几种
 * 常见弹窗宽度上验证。这些问题在页面上只表现为「看着不对」，tsc / build 全绿：
 *
 * - 上沿某处没盖住 → 雪和弹窗之间露出一条遮罩的灰
 * - 雪压得太深 → 盖住标题文字
 * - 越出画布 → 雪被切出一道平边
 */
const SEEDS = [1, 7, 42, 99, 2024, 12345, 20261224, 987654321];
const WIDTHS = [416, 520, 1000]; // antd 默认 520，confirm 416，大表单常见 1000

function cases(): Array<[number, number]> {
  return WIDTHS.flatMap((w) => SEEDS.map((s): [number, number] => [w, s]));
}

/** dpr=1 时像素 (px, py) 的中心正是 CSS 坐标 (px+0.5, py+0.5) */
function fieldAt(f: ReturnType<typeof sampleField>, x: number, y: number): number {
  return f.values[Math.floor(y) * f.pixelWidth + Math.floor(x)];
}

function cornerDrop(dd: number): number {
  if (dd >= CORNER_RADIUS) return 0;
  const k = CORNER_RADIUS - dd;
  return CORNER_RADIUS - Math.sqrt(CORNER_RADIUS * CORNER_RADIUS - k * k);
}

describe('弹窗积雪', () => {
  it('同一个种子渲染结果完全一致（同一弹窗改宽度重画时雪形不跳）', () => {
    const a = renderDrape(520, 1, 42);
    const b = renderDrape(520, 1, 42);
    expect(a.data.length).toBe(b.data.length);
    expect(a.data.every((v, i) => v === b.data[i])).toBe(true);
  });

  it.each(cases())('宽 %i 种子 %i：上沿全程被盖住，含圆角上方那一小块', (width, seed) => {
    const f = sampleField(width, 1, seed);
    for (let mx = 0; mx < width; mx++) {
      const d = Math.min(mx + 0.5, width - mx - 0.5);
      // 从上沿往下一直到圆角弧线以下 1px，全部是雪
      for (let y = RISE - 1; y <= RISE + cornerDrop(d) + 1; y++) {
        expect(fieldAt(f, BLEED + mx, y), `x=${mx} y=${y - RISE}`).toBeGreaterThan(THRESHOLD);
      }
    }
  });

  it.each(cases())('宽 %i 种子 %i：弹窗内部的雪不压到标题', (width, seed) => {
    const f = sampleField(width, 1, seed);
    // 标题从左内边距 24px 起；贴着侧壁的十几像素允许更深（那里没有文字）
    for (let mx = 18; mx < width - 18; mx++) {
      const y = RISE + TITLE_SAFE_DEPTH + 1;
      expect(fieldAt(f, BLEED + mx, y), `x=${mx}`).toBeLessThan(THRESHOLD);
    }
  });

  it.each(cases())('宽 %i 种子 %i：雪不越出画布（否则会被切出平边）', (width, seed) => {
    const f = sampleField(width, 1, seed);
    const { pixelWidth: w, pixelHeight: h } = f;
    for (let x = 0; x < w; x++) {
      expect(fieldAt(f, x, 0), `顶边 x=${x}`).toBeLessThan(THRESHOLD);
      expect(fieldAt(f, x, h - 1), `底边 x=${x}`).toBeLessThan(THRESHOLD);
    }
    for (let y = 0; y < h; y++) {
      expect(fieldAt(f, 0, y), `左边 y=${y}`).toBeLessThan(THRESHOLD);
      expect(fieldAt(f, w - 1, y), `右边 y=${y}`).toBeLessThan(THRESHOLD);
    }
  });

  it.each(cases())('宽 %i 种子 %i：雪够厚，且顶面有高低起伏', (width, seed) => {
    const f = sampleField(width, 1, seed);
    const thickness: number[] = [];
    for (let mx = 0; mx < width; mx += 2) {
      let top = RISE;
      while (top > 0 && fieldAt(f, BLEED + mx, top - 1) > THRESHOLD) top--;
      thickness.push(RISE - top);
    }
    expect(Math.min(...thickness)).toBeGreaterThanOrEqual(10);
    // 起伏太小顶面就是一条平线，整体像一根糖霜管子
    expect(Math.max(...thickness) - Math.min(...thickness)).toBeGreaterThanOrEqual(6);
  });

  it.each(cases())('宽 %i 种子 %i：两端的雪绕过侧壁、探到弹窗外面', (width, seed) => {
    const f = sampleField(width, 1, seed);
    expect(fieldAt(f, BLEED - 4, RISE + 2)).toBeGreaterThan(THRESHOLD);
    expect(fieldAt(f, BLEED + width + 4, RISE + 2)).toBeGreaterThan(THRESHOLD);
  });

  it('受光的顶面比背光的底沿亮（体积感来自这个明暗差）', () => {
    const width = 520;
    const image = renderDrape(width, 1, 42);
    const f = sampleField(width, 1, 42);
    const luminance = (x: number, y: number) => {
      const i = (y * image.pixelWidth + x) * 4;
      return 0.299 * image.data[i] + 0.587 * image.data[i + 1] + 0.114 * image.data[i + 2];
    };
    let brighterTop = 0;
    let columns = 0;
    for (let mx = 40; mx < width - 40; mx += 10) {
      const x = BLEED + mx;
      let top = RISE;
      while (top > 0 && fieldAt(f, x, top - 1) > THRESHOLD) top--;
      let bottom = RISE;
      while (bottom < DRAPE_HEIGHT - 1 && fieldAt(f, x, bottom + 1) > THRESHOLD) bottom++;
      columns++;
      if (luminance(x, top + 2) > luminance(x, bottom - 2) + 15) brighterTop++;
    }
    expect(brighterTop / columns).toBeGreaterThan(0.9);
  });

  /** antd 弹窗的典型布局：标题文字从左内边距 24px 起，关闭按钮在右上角 */
  const keepOutFor = (width: number): Array<[number, number]> => [
    [24, 160],
    [width - 39, width - 17],
  ];

  it('freeSpans 去掉禁区与侧壁附近，并丢掉放不下一簇冰凌的窄缝', () => {
    expect(freeSpans(520, [[24, 160], [481, 503]])).toEqual([[166, 475]]);
    // 两个禁区之间只剩 10px，挂不下，整段丢弃
    expect(freeSpans(520, [[24, 200], [216, 503]])).toEqual([]);
    // 没有禁区时整条上沿（离侧壁 18px 以内除外）都能挂
    expect(freeSpans(520, [])).toEqual([[18, 502]]);
  });

  it.each(cases())('宽 %i 种子 %i：标题与关闭按钮正上方没有冰凌', (width, seed) => {
    const keepOut = keepOutFor(width);
    const image = renderDrape(width, 1, seed, keepOut);
    // 禁区正上方、雪本体安全线以下：只允许接触阴影那一点淡影（alpha ≤ 0.2）
    for (const [a, b] of keepOut) {
      for (let mx = Math.ceil(a); mx < b; mx++) {
        for (let y = RISE + TITLE_SAFE_DEPTH + 2; y < RISE + ICICLE_MAX_DEPTH; y++) {
          const i = (y * image.pixelWidth + BLEED + mx) * 4;
          expect(image.data[i + 3], `x=${mx} y=${y - RISE}`).toBeLessThanOrEqual(0.21 * 255);
        }
      }
    }
  });

  it.each(cases())('宽 %i 种子 %i：冰凌尖端不超过正文起点', (width, seed) => {
    const image = renderDrape(width, 1, seed, keepOutFor(width));
    const y = RISE + ICICLE_MAX_DEPTH + 1;
    for (let mx = 0; mx < width; mx++) {
      expect(image.data[(y * image.pixelWidth + BLEED + mx) * 4 + 3], `x=${mx}`).toBe(0);
    }
  });

  it.each(cases())('宽 %i 种子 %i：空白处挂着够大的冰凌（不是一排梳齿）', (width, seed) => {
    const keepOut = keepOutFor(width);
    const f = sampleField(width, 1, seed);
    const bottomAt = (x: number) => {
      let y = RISE;
      while (y < DRAPE_HEIGHT - 1 && fieldAt(f, x, y + 1) > THRESHOLD) y++;
      return y + 0.5;
    };
    const inner = buildIcicles(width, seed, bottomAt, keepOut).filter(
      (ic) => ic.cx > BLEED && ic.cx < BLEED + width,
    );
    expect(inner.length).toBeGreaterThan(0);
    // 每簇最长那根要有存在感：早先截到几像素长，看着像一排小刺
    expect(Math.max(...inner.map((ic) => ic.length))).toBeGreaterThanOrEqual(14);
    for (const ic of inner) expect(ic.halfWidth).toBeGreaterThanOrEqual(2);
  });

  it.each(cases())('宽 %i 种子 %i：中间区域最多三簇冰凌（紧挨着的算一簇）', (width, seed) => {
    // 不给禁区：空白最多、候选最多的情况
    const inner = renderDrape(width, 1, seed, [])
      .icicles.filter((ic) => ic.cx > BLEED && ic.cx < BLEED + width)
      .map((ic) => ic.cx)
      .sort((p, q) => p - q);
    // 一簇内相邻两根间距 7~10px；隔开超过 20px 就是另一簇
    let clusters = inner.length > 0 ? 1 : 0;
    for (let i = 1; i < inner.length; i++) if (inner[i] - inner[i - 1] > 20) clusters++;
    expect(clusters).toBeGreaterThan(0);
    expect(clusters).toBeLessThanOrEqual(MAX_INNER_CLUSTERS);
  });

  it('檐角两根冰凌各自随机，不是左右镜像的同一根', () => {
    let differ = 0;
    for (const seed of SEEDS) {
      const corners = renderDrape(520, 1, seed).icicles.filter((ic) => ic.cx < BLEED || ic.cx > BLEED + 520);
      expect(corners).toHaveLength(2);
      const [a, b] = corners;
      if (Math.abs(a.length - b.length) > 1 || Math.abs(a.halfWidth - b.halfWidth) > 0.2) differ++;
    }
    expect(differ).toBeGreaterThanOrEqual(SEEDS.length - 1);
  });

  it.each(cases())('宽 %i 种子 %i：檐角冰凌整根落在画布内', (width, seed) => {
    const image = renderDrape(width, 1, seed, keepOutFor(width));
    const lastRow = image.pixelHeight - 1;
    for (let x = 0; x < image.pixelWidth; x++) {
      expect(image.data[(lastRow * image.pixelWidth + x) * 4 + 3], `底边 x=${x}`).toBe(0);
    }
  });

  it.each(cases())('宽 %i 种子 %i：输出的雪底沿与位图里的雪对得上（落雪从这里抖落）', (width, seed) => {
    const image = renderDrape(width, 1, seed, keepOutFor(width));
    const f = sampleField(width, 1, seed);
    expect(image.bottoms.length).toBe(width + BLEED * 2);
    for (let mx = 0; mx < width; mx += 7) {
      const x = BLEED + mx;
      const bottom = image.bottoms[x];
      expect(Number.isFinite(bottom), `x=${mx} 弹窗上方必有雪`).toBe(true);
      // 底沿上方一像素是雪、下方一像素不是雪
      expect(fieldAt(f, x, bottom - 1)).toBeGreaterThan(THRESHOLD);
      expect(fieldAt(f, x, bottom + 1)).toBeLessThanOrEqual(THRESHOLD);
    }
    // 画布最左、最右那几列在雪帽之外
    expect(Number.isNaN(image.bottoms[0])).toBe(true);
    expect(Number.isNaN(image.bottoms[image.bottoms.length - 1])).toBe(true);
  });

  it.each(cases())('宽 %i 种子 %i：输出的冰凌与位图里画的是同一批', (width, seed) => {
    const image = renderDrape(width, 1, seed, keepOutFor(width));
    expect(image.icicles.length).toBeGreaterThan(2); // 至少两根檐角 + 一簇空白处
    for (const ic of image.icicles) {
      // 冰凌中部那一像素应当是不透明的
      const y = Math.floor(ic.y0 + ic.length * 0.4);
      const i = (y * image.pixelWidth + Math.floor(ic.cx)) * 4;
      expect(image.data[i + 3], `cx=${ic.cx}`).toBeGreaterThan(0.5 * 255);
    }
  });
});
