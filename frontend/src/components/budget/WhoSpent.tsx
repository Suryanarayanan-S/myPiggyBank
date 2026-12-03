import clsx from 'clsx';
import { TrendingUp } from 'lucide-react';
import { Card } from '../ui/Card';
import type { Dashboard } from '../../lib/dashboardTypes';
import { formatMoney } from '../../lib/money';
import { formatPercent } from '../../lib/percent';
import { useBucketNames } from '../../lib/buckets';
import { aboveUsual, usualOf, type Usual } from '../../lib/usual';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/**
 * What each person spent in the month, beside what they usually spend: a bar each (the longest
 * is the most spent, this month or usually) with a mark at their usual month.
 */
export function WhoSpent({
  one,
  usual,
  className,
}: {
  /** the month alone */
  one: Dashboard;
  usual: Usual | null;
  className?: string;
}) {
  const names = useBucketNames();
  const rows = one.members.map((m) => ({
    ...m,
    usual: usual ? usualOf(usual.members, m.memberId, true) : null,
  }));
  const most = Math.max(1, ...rows.flatMap((r) => [r.actual, r.usual ?? 0]));
  return (
    <Card title="Who spent" className={className}>
      <p className="-mt-2 mb-4 text-xs text-slate-500">
        Spent this month, all but {names.future}
        {usual ? '; the mark is a usual month' : ''}
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">No spending this month.</p>
      ) : (
        <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {rows.map((r) => {
            const up = r.usual === null ? null : aboveUsual(r.actual, r.usual);
            return (
              <li key={r.memberId ?? 'shared'} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                >
                  {initials(r.name) || '·'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{r.name}</span>
                    <span className="font-medium tabular-nums">
                      {formatMoney(r.actual, one.currency)}
                    </span>
                  </div>
                  <div
                    aria-hidden
                    className="relative mt-1.5 h-2 rounded-full bg-slate-100 dark:bg-slate-800"
                  >
                    <div
                      className={clsx(
                        'h-full rounded-full',
                        up !== null ? 'bg-amber-500' : 'bg-indigo-500',
                      )}
                      style={{ width: `${(r.actual / most) * 100}%` }}
                    />
                    {r.usual !== null && r.usual > 0 && (
                      <span
                        className="absolute -top-0.5 -bottom-0.5 w-0.5 rounded bg-slate-700 dark:bg-slate-200"
                        style={{ left: `calc(${(r.usual / most) * 100}% - 1px)` }}
                      />
                    )}
                  </div>
                  {r.usual !== null && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 tabular-nums">
                      {r.usual > 0
                        ? `usually ${formatMoney(r.usual, one.currency)}`
                        : 'new this month'}
                      {up !== null && (
                        <span className="inline-flex items-center gap-0.5 font-medium text-amber-700 dark:text-amber-300">
                          · <TrendingUp size={12} aria-hidden />+{formatPercent(up)}
                          <span className="sr-only"> more than usual</span>
                        </span>
                      )}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
