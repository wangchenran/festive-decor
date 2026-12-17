import { describe, it, expect } from 'vitest';

import { KID_GROUP_HALF, arrangeKids, buildKidGroup } from '../fireworkKids';

function rngFrom(seed: number) {
  // 种子太小时 LCG 头几个数都接近 0，打散一下
  let s = (seed * 7919 + 12345) % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/**
 * 放花的孩子：站位每次随机，但有几条不能破的规矩 —— 破了在画面上就是
 * 「两个孩子叠在一起」「背对着喷花」「点火的跳开时撞进别人身上」。
 */
describe('放花的孩子', () => {
  it('站位随机：点火的、其他孩子在喷花左右两边都会出现', () => {
    const lighterSides = new Set<number>();
    const otherSides = new Set<number>();
    for (let seed = 1; seed < 200; seed++) {
      const kids = arrangeKids(rngFrom(seed));
      lighterSides.add(Math.sign(kids[0].dx));
      kids.slice(1).forEach((k) => otherSides.add(Math.sign(k.dx)));
    }
    expect([...lighterSides].sort()).toEqual([-1, 1]);
    expect([...otherSides].sort()).toEqual([-1, 1]);
  });

  it('两三个孩子，个个面朝喷花，彼此不挨着，都在一组的半宽之内', () => {
    for (let seed = 1; seed < 300; seed++) {
      const kids = arrangeKids(rngFrom(seed));
      expect(kids.length).toBeGreaterThanOrEqual(2);
      expect(kids.length).toBeLessThanOrEqual(3);
      expect(kids.filter((k) => k.role === 'lighter')).toHaveLength(1);
      for (const k of kids) {
        expect(k.facing).toBe(-Math.sign(k.dx));
        expect(Math.abs(k.dx) + 6).toBeLessThanOrEqual(KID_GROUP_HALF);
      }
      for (let i = 0; i < kids.length; i++) {
        for (let j = i + 1; j < kids.length; j++) expect(Math.abs(kids[i].dx - kids[j].dx)).toBeGreaterThanOrEqual(11);
      }
      // 点火的点着后往外跳开 8，落脚处不能踩到同一边的孩子
      const lighter = kids[0];
      const landed = lighter.dx - lighter.facing * 8;
      for (const k of kids.slice(1)) expect(Math.abs(k.dx - landed)).toBeGreaterThanOrEqual(10);
    }
  });

  it('只摆在够宽的院墙前；没有够宽的院墙就不摆', () => {
    const walls: Array<[number, number]> = [
      [300, 420],
      [800, 960],
    ];
    for (let seed = 1; seed < 100; seed++) {
      const g = buildKidGroup(rngFrom(seed), 1600, 200, walls);
      expect(g).not.toBeNull();
      const wall = walls.find(([l, r]) => g!.x - KID_GROUP_HALF >= l && g!.x + KID_GROUP_HALF <= r);
      expect(wall).toBeDefined();
    }
    expect(buildKidGroup(rngFrom(1), 1600, 200, [[300, 360]])).toBeNull();
  });
});
