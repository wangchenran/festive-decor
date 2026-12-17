import { describe, it, expect } from 'vitest';

import {
  COUPLETS,
  FRONT_TREE_GAP,
  HUTONG_MAX_HEIGHT,
  STREET_HEIGHT,
  generateHutong,
  moduleBase,
  seededRng,
  type HutongLayout,
} from '../hutong';
import { houseSpans } from '../midground';
import { LANDMARK_MIN_GAP, TALL, YARD_TREE_HALF, firstOverlap, landmarkSpans } from '../skyline';

const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
const layouts = (width = 1920, height = 1000): HutongLayout[] =>
  seeds.map((seed) => generateHutong(width, height, seededRng(seed)));

describe('胡同布局', () => {
  it('从 0 铺到右沿，块与块首尾相接没有缝', () => {
    for (const { modules } of layouts(1600)) {
      expect(modules[0].x).toBeLessThanOrEqual(0);
      const last = modules[modules.length - 1];
      expect(last.x + last.w).toBeGreaterThanOrEqual(1600);
      for (let i = 1; i < modules.length; i++) {
        expect(modules[i].x).toBeCloseTo(modules[i - 1].x + modules[i - 1].w, 9);
      }
    }
  });

  it('门楼不连着出现（两座挨着看着像同一户）', () => {
    for (const { modules } of layouts(2560)) {
      for (let i = 1; i < modules.length; i++) {
        expect(modules[i].kind === 'gate' && modules[i - 1].kind === 'gate').toBe(false);
      }
    }
  });

  it('前后两进都有：只有一进就看不出错落', () => {
    for (const { modules } of layouts()) {
      expect(new Set(modules.map((m) => m.setback)).size).toBe(2);
    }
  });

  it('最高的屋顶不超过 HUTONG_MAX_HEIGHT：龙的巡游高度据此留空', () => {
    for (const layout of layouts()) {
      // 墙高 + 门楼屋顶（檐口压低 2、屋顶 14）+ 蝎子尾（8）+ 正脊（3）
      for (const m of layout.modules) {
        expect(layout.groundY - moduleBase(m, layout.groundY) + m.h + 23).toBeLessThanOrEqual(HUTONG_MAX_HEIGHT);
      }
      expect(layout.groundY).toBe(1000 - STREET_HEIGHT);
    }
  });

  it('门、灯笼、杂物、树都在所属那一块的范围内', () => {
    for (const layout of layouts()) {
      for (const r of layout.regions) {
        if (r.kind !== 'door') continue;
        const m = layout.modules[r.module];
        expect(r.x).toBeGreaterThanOrEqual(m.x);
        expect(r.x + r.w).toBeLessThanOrEqual(m.x + m.w);
        // 门顶在屋檐下面，给门楣留了位置
        expect(r.y).toBeGreaterThan(moduleBase(m, layout.groundY) - m.h + 8);
      }
      for (const l of layout.lanterns) {
        const m = layout.modules[l.module];
        expect(l.x).toBeGreaterThan(m.x);
        expect(l.x).toBeLessThan(m.x + m.w);
      }
      for (const p of layout.props) {
        const m = layout.modules[p.module];
        expect(p.x).toBeGreaterThanOrEqual(m.x);
        expect(p.x + p.w).toBeLessThanOrEqual(m.x + m.w);
      }
      for (const t of layout.trees) {
        const m = layout.modules[t.module];
        expect(['wall', 'smallDoor']).toContain(m.kind);
        // 树冠的中心在墙头之上：露出来才看得出是什么树
        expect(t.cy).toBeLessThan(moduleBase(m, layout.groundY) - m.h);
      }
    }
  });

  it('杂物不挡门：门洞正前方没有东西', () => {
    for (const layout of layouts()) {
      for (const r of layout.regions) {
        if (r.kind !== 'door') continue;
        for (const p of layout.props) {
          if (p.module !== r.module) continue;
          expect(p.x + p.w <= r.x || p.x >= r.x + r.w).toBe(true);
        }
      }
    }
  });

  it('五种树、各类杂物在足够长的胡同里都会出现', () => {
    const trees = new Set<string>();
    const props = new Set<string>();
    for (const layout of layouts(2560)) {
      layout.trees.forEach((t) => trees.add(t.kind));
      layout.props.forEach((p) => props.add(p.kind));
    }
    expect([...trees].sort()).toEqual(['locust', 'persimmon', 'pine', 'plum', 'wintersweet']);
    expect([...props].sort()).toEqual(['bike', 'bonsai', 'broom', 'cabbage', 'coal', 'flowerBed', 'jar', 'kumquat', 'narcissus', 'snowPile']);
  });

  it('远景古建筑稀疏排布：相邻两座之间留白，相邻的不重样', () => {
    for (const layout of layouts(1920)) {
      const sky = layout.skyline;
      expect(sky.length).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < sky.length; i++) {
        expect(sky[i].x - sky[i - 1].x).toBeGreaterThanOrEqual(LANDMARK_MIN_GAP);
        expect(sky[i].kind).not.toBe(sky[i - 1].kind);
      }
    }
  });

  it('中景物件零散隔开：老树有间距，房屋剪影成组留白', () => {
    for (const layout of layouts(1920)) {
      const gaps = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]);
      for (const d of gaps(layout.yardTrees.map((t) => t.x))) expect(d).toBeGreaterThanOrEqual(300);
      // 房屋一组最多两座；组与组之间（相邻两座不重叠的）至少隔 240
      const hs = layout.midHouses;
      for (let i = 1; i < hs.length; i++) {
        const gap = hs[i].x - (hs[i - 1].x + hs[i - 1].w);
        if (gap > 0) expect(gap).toBeGreaterThanOrEqual(240);
      }
    }
  });

  it('远景只有一座高建筑，立在最左（让开侧边栏）或最右，中间都是矮的', () => {
    for (const seed of seeds) {
      const layout = generateHutong(1920, 1000, seededRng(seed), 250);
      const sky = layout.skyline;
      const tall = sky.filter((l) => TALL.includes(l.kind));
      expect(tall.length).toBe(1);
      const t = tall[0];
      expect(t === sky[0] || t === sky[sky.length - 1]).toBe(true);
      if (t === sky[0]) {
        expect(t.x).toBeGreaterThan(250);
        expect(t.x).toBeLessThan(250 + 120);
      } else {
        expect(t.x).toBeGreaterThan(1920 - 120);
      }
    }
  });

  it('远景、中景房屋、老树、前排的树互不叠在一起，树与树之间留白', () => {
    for (const layout of layouts(1920)) {
      const far = landmarkSpans(layout.skyline, 0);
      for (const h of layout.midHouses) expect(firstOverlap(far, h.x - 3, h.x + h.w + 3)).toBeNull();
      const blocked = [...far, ...houseSpans(layout.midHouses, 0)];
      for (const t of layout.yardTrees) expect(firstOverlap(blocked, t.x - YARD_TREE_HALF, t.x + YARD_TREE_HALF)).toBeNull();
      // 前排的树之间留白，院里老树也不贴着前排的树
      for (let i = 1; i < layout.trees.length; i++) expect(layout.trees[i].x - layout.trees[i - 1].x).toBeGreaterThanOrEqual(FRONT_TREE_GAP - 1e-6);
      const front = layout.trees.map((t) => [t.x - t.r, t.x + t.r] as [number, number]);
      for (const t of layout.yardTrees) expect(firstOverlap(front, t.x - YARD_TREE_HALF, t.x + YARD_TREE_HALF)).toBeNull();
    }
  });

  it('门楼、小门、铺面之间至少隔一段院墙：门挨着门缩小后显得乱', () => {
    for (const { modules } of layouts(1920)) {
      for (let i = 1; i < modules.length; i++) {
        if (modules[i].kind !== 'wall') expect(modules[i - 1].kind).toBe('wall');
      }
    }
  });

  it('每座门都配一副春联，对联上下联字数相同', () => {
    for (const [upper, lower] of COUPLETS) expect(Array.from(upper).length).toBe(Array.from(lower).length);
    for (const { modules } of layouts()) {
      for (const m of modules) {
        if (m.kind === 'gate' || m.kind === 'smallDoor') expect(COUPLETS[m.couplet]).toBeDefined();
      }
    }
  });

  it('同一个种子得到同一条胡同', () => {
    expect(generateHutong(1440, 900, seededRng(9))).toEqual(generateHutong(1440, 900, seededRng(9)));
  });
});
