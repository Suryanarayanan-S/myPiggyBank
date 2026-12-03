import type { Dashboard } from './dashboardTypes';

/** What a month usually looks like: per category and per person, an average month before it. */
export type Usual = {
  /** how many months before had anything recorded (the average is over these) */
  months: number;
  /** by category id ("none" for no category) */
  categories: Map<string, number>;
  /** by member id ("shared" for no one in particular) */
  members: Map<string, number>;
};

const catKey = (id: string | null) => id ?? 'none';
const memberKey = (id: string | null) => id ?? 'shared';

/**
 * The usual month before `one`: `span` covers the months before it and the month itself, `one`
 * the month alone, so what came before is the difference. Averaged over the months that had
 * anything recorded (a month not yet tracked would pull every average down); null without any.
 */
export function usualBefore(span: Dashboard, one: Dashboard): Usual | null {
  const months = span.months.filter(
    (m) => m.month < one.from && (m.netIncome !== 0 || m.spent !== 0 || m.future !== 0),
  ).length;
  if (months === 0) return null;
  const average = <T>(
    all: T[],
    now: T[],
    key: (t: T) => string,
    amount: (t: T) => number,
  ): Map<string, number> => {
    const here = new Map(now.map((t) => [key(t), amount(t)]));
    return new Map(
      all.map((t) => [
        key(t),
        Math.max(0, Math.round((amount(t) - (here.get(key(t)) ?? 0)) / months)),
      ]),
    );
  };
  return {
    months,
    categories: average(
      span.categories,
      one.categories,
      (c) => catKey(c.categoryId),
      (c) => c.actual,
    ),
    members: average(
      span.members,
      one.members,
      (m) => memberKey(m.memberId),
      (m) => m.actual,
    ),
  };
}

/** The usual amount of a category or member: 0 when none was spent before. */
export const usualOf = (map: Map<string, number> | undefined, id: string | null, member = false) =>
  map?.get(member ? memberKey(id) : catKey(id)) ?? 0;

/**
 * How far above its usual a month's amount is, in basis points — only when it is clearly above:
 * a quarter more and at least 10 (in cents, 1 000) more, so small amounts do not raise a flag.
 */
export function aboveUsual(actual: number, usual: number): number | null {
  if (usual <= 0 || actual < usual * 1.25 || actual - usual < 1_000) return null;
  return Math.round(((actual - usual) * 10_000) / usual);
}
