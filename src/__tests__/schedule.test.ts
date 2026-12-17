import { describe, expect, it } from 'vitest';

import {
  LUNAR_NEW_YEAR_DATES,
  isChristmasSeason,
  isSpringFestivalSeason,
  resolveByDate,
} from '../schedule';

/** 本地时间的某天中午，避开时区把日期带偏到前后一天 */
function noon(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

describe('圣诞档期', () => {
  it('12-18 到次年 01-02 两端都算在内', () => {
    expect(isChristmasSeason(noon('2026-12-18'))).toBe(true);
    expect(isChristmasSeason(noon('2026-12-25'))).toBe(true);
    expect(isChristmasSeason(noon('2026-12-31'))).toBe(true);
    expect(isChristmasSeason(noon('2027-01-01'))).toBe(true);
    expect(isChristmasSeason(noon('2027-01-02'))).toBe(true);
  });

  it('档期前后一天就不在了', () => {
    expect(isChristmasSeason(noon('2026-12-17'))).toBe(false);
    expect(isChristmasSeason(noon('2027-01-03'))).toBe(false);
  });

  it('年中不在档期', () => {
    expect(isChristmasSeason(noon('2026-06-01'))).toBe(false);
  });
});

describe('春节档期', () => {
  // 2027 年春节 02-06（除夕 02-05），档期 01-22 ~ 02-20（元宵）
  it('覆盖除夕前两周到元宵节', () => {
    expect(isSpringFestivalSeason(noon('2027-01-22'))).toBe(true);
    expect(isSpringFestivalSeason(noon('2027-02-05'))).toBe(true);
    expect(isSpringFestivalSeason(noon('2027-02-06'))).toBe(true);
    expect(isSpringFestivalSeason(noon('2027-02-20'))).toBe(true);
  });

  it('档期前后一天就不在了', () => {
    expect(isSpringFestivalSeason(noon('2027-01-21'))).toBe(false);
    expect(isSpringFestivalSeason(noon('2027-02-21'))).toBe(false);
  });

  it('春节在一月下旬时档期起点仍算得对', () => {
    // 2031 年春节 01-23，档期从 01-08 起 —— 这是表里最早的档期起点
    expect(isSpringFestivalSeason(noon('2031-01-07'))).toBe(false);
    expect(isSpringFestivalSeason(noon('2031-01-08'))).toBe(true);
    expect(isSpringFestivalSeason(noon('2031-02-06'))).toBe(true);
    expect(isSpringFestivalSeason(noon('2031-02-07'))).toBe(false);
  });

  it('档期起点最早也不碰圣诞档期的尾巴（01-02）', () => {
    // 2031 年是表里春节最早的一年，起点 01-08 之前仍该是空窗
    expect(resolveByDate(noon('2031-01-03'))).toBeNull();
    expect(resolveByDate(noon('2031-01-02'))).toBe('christmas');
  });

  it('日期表走到头之后不再自动触发', () => {
    expect(isSpringFestivalSeason(noon('2041-02-10'))).toBe(false);
  });
});

describe('resolveByDate', () => {
  it('档期内返回对应主题，否则 null', () => {
    expect(resolveByDate(noon('2026-12-25'))).toBe('christmas');
    expect(resolveByDate(noon('2027-02-06'))).toBe('spring_festival');
    expect(resolveByDate(noon('2026-06-01'))).toBeNull();
  });

  it('不传参数时按当前时间算，不抛错', () => {
    expect(() => resolveByDate()).not.toThrow();
  });
});

describe('春节日期表', () => {
  it('每一项都是合法的 MM-DD，且落在一月下旬到二月下旬之间', () => {
    for (const [year, md] of Object.entries(LUNAR_NEW_YEAR_DATES)) {
      expect(md, `${year}`).toMatch(/^\d{2}-\d{2}$/);
      const [month, day] = md.split('-').map(Number);
      // 农历正月初一必定落在公历 1/21 ~ 2/21 之间
      expect(month, `${year} 月份`).toBeGreaterThanOrEqual(1);
      expect(month, `${year} 月份`).toBeLessThanOrEqual(2);
      const dayOfYear = month === 1 ? day : 31 + day;
      expect(dayOfYear, `${year} 日期`).toBeGreaterThanOrEqual(21);
      expect(dayOfYear, `${year} 日期`).toBeLessThanOrEqual(52);
    }
  });

  it('年份连续，中间不缺年（缺年会让那一年静默没有春节）', () => {
    const years = Object.keys(LUNAR_NEW_YEAR_DATES).map(Number).sort((a, b) => a - b);
    for (let i = 1; i < years.length; i += 1) {
      expect(years[i]).toBe(years[i - 1] + 1);
    }
  });
});
