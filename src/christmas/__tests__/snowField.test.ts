import { describe, it, expect } from 'vitest';

import {
  COLUMN_WIDTH,
  MAX_DEPTH,
  PLOWED_DEPTH,
  addSnowAt,
  averageDepthBetween,
  columnCount,
  createSnowField,
  depthAt,
  dumpSnow,
  maxDepthBetween,
  plowStrip,
  relax,
  resizeSnowField,
  type SnowField,
} from '../snowField';

/** 固定序列的伪随机，保证轮廓可复现 */
function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function total(field: SnowField): number {
  let sum = 0;
  for (const d of field.depths) sum += d;
  return sum;
}

describe('snowField', () => {
  it('按屏幕宽度切列，初始雪深在上限内', () => {
    const field = createSnowField(1280, seeded());
    expect(field.depths.length).toBe(columnCount(1280));
    expect(field.columnWidth).toBe(COLUMN_WIDTH);
    for (const d of field.depths) {
      expect(d).toBeGreaterThan(0);
      expect(d).toBeLessThanOrEqual(MAX_DEPTH);
    }
  });
  it('雪堆高度不规则，且背景层整体高于前层（层层白雪的前提）', () => {
    const field = createSnowField(1280, seeded(7));
    const avg = (a: Float32Array) => a.reduce((s, v) => s + v, 0) / a.length;
    const distinct = new Set(Array.from(field.depths, (d) => Math.round(d)));
    expect(distinct.size).toBeGreaterThan(5);
    expect(field.backLayers).toHaveLength(2);
    expect(avg(field.backLayers[0])).toBeGreaterThan(avg(field.depths));
  });

  it('雪花落地加厚落点并向两侧分摊', () => {
    const field = createSnowField(600, seeded(3));
    const before = Array.from(field.depths);
    const x = 300;
    const center = Math.round(x / COLUMN_WIDTH);
    addSnowAt(field, x, 8);
    expect(field.depths[center] - before[center]).toBeCloseTo(4, 5);
    expect(field.depths[center - 1] - before[center - 1]).toBeCloseTo(2, 5);
    expect(field.depths[center + 1] - before[center + 1]).toBeCloseTo(2, 5);
  });

  it('积雪不会超过上限', () => {
    const field = createSnowField(200, seeded(5));
    for (let i = 0; i < 500; i++) addSnowAt(field, 100, 20);
    for (const d of field.depths) expect(d).toBeLessThanOrEqual(MAX_DEPTH);
  });

  it('铲过的地方变薄，铲下来的量等于减少的量', () => {
    const field = createSnowField(900, seeded(11));
    for (let i = 0; i < 40; i++) addSnowAt(field, 400 + i, 30);
    const before = total(field);
    const removed = plowStrip(field, 380, 460);
    expect(removed).toBeGreaterThan(0);
    expect(before - total(field)).toBeCloseTo(removed, 3);
    for (let x = 380; x <= 460; x += COLUMN_WIDTH) {
      expect(depthAt(field, x)).toBeLessThanOrEqual(PLOWED_DEPTH);
    }
    // 铲过的范围之外不受影响
    expect(depthAt(field, 700)).toBeGreaterThan(0);
  });
  it('比残留层更薄的地方不会被铲车反而加厚', () => {
    const field = createSnowField(300, seeded(13));
    plowStrip(field, 0, 300);
    const flat = Array.from(field.depths);
    plowStrip(field, 0, 300);
    expect(Array.from(field.depths)).toEqual(flat);
  });

  it('卸雪均摊到目标范围，超上限的部分丢掉而不是溢出', () => {
    const field = createSnowField(300, seeded(17));
    dumpSnow(field, 100, 160, 60);
    expect(depthAt(field, 130)).toBeGreaterThan(PLOWED_DEPTH);
    dumpSnow(field, 100, 160, 100000);
    for (const d of field.depths) expect(d).toBeLessThanOrEqual(MAX_DEPTH);
  });

  it('卸到屏幕外的那份丢掉，不挤到边缘列（否则屏幕边会立起雪墙）', () => {
    const field = createSnowField(300, seeded(37));
    const before = field.depths[0];
    // 范围的 3/4 在屏幕左侧之外，只有界内那 1/4 的量落到第 0 列附近
    dumpSnow(field, -72, 12, 96);
    expect(field.depths[0] - before).toBeLessThan(96 / 4);
    expect(field.depths[0] - before).toBeGreaterThan(0);
  });

  it('首尾列也会塌：铲车在那里掉头，只增不减会堆到上限', () => {
    const field = createSnowField(300, seeded(41));
    field.depths.fill(5);
    field.depths[0] = MAX_DEPTH;
    relax(field.depths, 4);
    expect(field.depths[0]).toBeLessThan(MAX_DEPTH);
  });

  it('松弛会削掉尖刺', () => {
    const field = createSnowField(300, seeded(19));
    const spikeIndex = 25;
    field.depths[spikeIndex] = MAX_DEPTH;
    const spike = field.depths[spikeIndex];
    relax(field.depths, 3);
    expect(field.depths[spikeIndex]).toBeLessThan(spike);
    expect(field.depths[spikeIndex + 1]).toBeGreaterThan(0);
  });

  it('maxDepthBetween 取范围内最高点', () => {
    const field = createSnowField(300, seeded(23));
    field.depths[10] = 50;
    expect(maxDepthBetween(field, 0, 100)).toBeCloseTo(50, 5);
    expect(maxDepthBetween(field, 120, 200)).toBeLessThan(50);
  });

  it('averageDepthBetween 对单列突变不敏感（车和雪球共用的地面高度）', () => {
    const field = createSnowField(300, seeded(27));
    field.depths.fill(10);
    const before = averageDepthBetween(field, 0, 120);
    expect(before).toBeCloseTo(10, 5);
    // 一片雪花落在车底下只影响一列，平均值几乎不动，而最大值会直接跳到 40
    field.depths[10] = 40;
    expect(averageDepthBetween(field, 0, 120)).toBeLessThan(before + 2);
    expect(maxDepthBetween(field, 0, 120)).toBeCloseTo(40, 5);
  });

  it('窗口变宽保留已有列的雪深，变窄只截断', () => {
    const field = createSnowField(600, seeded(29));
    const before = Array.from(field.depths);
    const wider = resizeSnowField(field, 900, seeded(31));
    expect(wider.depths.length).toBe(columnCount(900));
    expect(Array.from(wider.depths.slice(0, before.length))).toEqual(before);
    const narrower = resizeSnowField(field, 300, seeded(31));
    expect(Array.from(narrower.depths)).toEqual(before.slice(0, columnCount(300)));
  });
});
