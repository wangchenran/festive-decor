/**
 * 「今天该不该挂装饰，挂哪一个」。
 *
 * 判断用**浏览器本地时间**：用户在哪个时区就按哪个时区过节，
 * 不去猜一个统一的基准时区。
 */

export type ThemeCode = 'christmas' | 'spring_festival';

/**
 * 春节（农历正月初一）的公历日期。
 *
 * 农历靠天文朔望推算，没法用公式在运行时算准，所以打成一张表。
 * 数据与 Python `lunardate` 库逐年比对过。
 *
 * **表走到头（2040 年之后）春节就不再自动触发**，`resolveByDate` 对它返回 null。
 * 手动指定（`<FestiveDecor theme="spring_festival" />`）不看这张表，任何时候都能开。
 * 续表请提 PR。
 */
export const LUNAR_NEW_YEAR_DATES: Readonly<Record<number, string>> = Object.freeze({
  2026: '02-17',
  2027: '02-06',
  2028: '01-26',
  2029: '02-13',
  2030: '02-03',
  2031: '01-23',
  2032: '02-11',
  2033: '01-31',
  2034: '02-19',
  2035: '02-08',
  2036: '01-28',
  2037: '02-15',
  2038: '02-04',
  2039: '01-24',
  2040: '02-12',
});

/** 圣诞档期：12-18 到次年 01-02，两端都含当天 */
const CHRISTMAS_START = '12-18';
const CHRISTMAS_END = '01-02';

/**
 * 春节档期提前多少天开始，从正月初一往前数。
 *
 * 取 15 是为了覆盖「除夕前两周」—— 除夕是初一前一天，所以除夕前 14 天
 * 等于初一前 15 天。放假前就该挂上，不然赶上返乡人都走光了才亮灯。
 */
const SPRING_LEAD_DAYS = 15;
/** 到元宵节（正月十五）为止，含当天 —— 即正月初一往后数 14 天 */
const SPRING_TRAIL_DAYS = 14;

function monthDay(date: Date): string {
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${m}-${d}`;
}

/** 当天 00:00 的本地时间，用于按「天」比较而不受时刻影响 */
function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * 圣诞档期跨年，所以不能直接比大小：12-18 ~ 01-02 要同时覆盖十二月下旬和一月初。
 */
export function isChristmasSeason(now: Date): boolean {
  const today = monthDay(now);
  return today >= CHRISTMAS_START || today <= CHRISTMAS_END;
}

/**
 * 春节档期可能跨年（如 2031 年春节在 1 月 23 日，档期从 1 月 16 日起，仍在同一年；
 * 但 2028 年春节 1 月 26 日的档期起点 1 月 19 日也在同年）。
 * 保险起见把去年、今年、明年三张档期都算一遍 —— 表里相邻两年的档期不会重叠。
 */
export function isSpringFestivalSeason(now: Date): boolean {
  const today = startOfDay(now);
  const year = now.getFullYear();
  for (const y of [year - 1, year, year + 1]) {
    const md = LUNAR_NEW_YEAR_DATES[y];
    if (!md) continue;
    const [month, day] = md.split('-').map(Number);
    const newYear = new Date(y, month - 1, day);
    const start = addDays(newYear, -SPRING_LEAD_DAYS);
    const end = addDays(newYear, SPRING_TRAIL_DAYS);
    if (today >= start && today <= end) return true;
  }
  return false;
}

/**
 * 此刻该自动启用哪个主题，都不在档期内返回 null。
 *
 * 春节排在圣诞前面：现有档期两者不会重叠（圣诞最晚到 01-02，春节最早从 01-08 起
 * —— 表里最早的春节是 2031-01-23），这个顺序是为了日后有人把档期拉长时有个确定的结果。
 */
export function resolveByDate(now: Date = new Date()): ThemeCode | null {
  if (isSpringFestivalSeason(now)) return 'spring_festival';
  if (isChristmasSeason(now)) return 'christmas';
  return null;
}
