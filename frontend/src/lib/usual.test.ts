import { describe, expect, it } from 'vitest';
import type { Dashboard, Totals } from './dashboardTypes';
import { aboveUsual, usualBefore, usualOf } from './usual';

const totals = (spent: number): Totals => ({
  netIncome: spent ? 100_000 : 0,
  essentials: spent,
  fun: 0,
  future: 0,
  uncategorised: 0,
  spent,
  unused: 0,
  savingsRateBp: null,
  sharesBp: { essentials: null, fun: null, future: null },
});
const dash = (over: Partial<Dashboard>): Dashboard =>
  ({ from: '2026-01', to: '2026-05', months: [], categories: [], members: [], ...over }) as Dashboard;

describe('usualBefore', () => {
  const span = dash({
    from: '2026-01',
    to: '2026-05',
    months: [
      { month: '2026-01', ...totals(0) }, // not tracked yet: left out
      { month: '2026-02', ...totals(30_000) },
      { month: '2026-03', ...totals(30_000) },
      { month: '2026-04', ...totals(0) },
      { month: '2026-05', ...totals(50_000) },
    ],
    categories: [
      { categoryId: 'g', name: 'Groceries', bucket: 'essentials', actual: 110_000 },
      { categoryId: null, name: 'No category', bucket: null, actual: 3_000 },
    ],
    members: [{ memberId: 'a', name: 'A', actual: 80_000 }],
  });
  const one = dash({
    from: '2026-05',
    to: '2026-05',
    categories: [{ categoryId: 'g', name: 'Groceries', bucket: 'essentials', actual: 50_000 }],
    members: [{ memberId: 'a', name: 'A', actual: 20_000 }],
  });

  it('averages what came before over the months that had anything', () => {
    const u = usualBefore(span, one)!;
    expect(u.months).toBe(2);
    expect(usualOf(u.categories, 'g')).toBe(30_000); // (110 000 − 50 000) ÷ 2
    expect(usualOf(u.categories, null)).toBe(1_500);
    expect(usualOf(u.members, 'a', true)).toBe(30_000);
    expect(usualOf(u.categories, 'x')).toBe(0);
  });

  it('is null when nothing was recorded before the month', () => {
    expect(usualBefore(dash({ months: [{ month: '2026-05', ...totals(5) }] }), one)).toBeNull();
  });
});

describe('aboveUsual', () => {
  it('flags only a clear rise', () => {
    expect(aboveUsual(50_000, 30_000)).toBe(6_667);
    expect(aboveUsual(36_000, 30_000)).toBeNull(); // only a fifth more
    expect(aboveUsual(1_900, 1_000)).toBeNull(); // 9 more is too small to flag
    expect(aboveUsual(5_000, 0)).toBeNull(); // nothing usual to compare with
  });
});
