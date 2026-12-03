import clsx from 'clsx';
import { Ring } from '../charts/Ring';
import { Card } from '../ui/Card';
import { FigureRow } from '../ui/FigureRow';
import { formatMoney } from '../../lib/money';
import { formatPercent } from '../../lib/percent';
import type { MonthSummary } from '../../lib/types';
import { useBucketNames } from '../../lib/buckets';

/**
 * The month at a glance: a ring of where the income went (the three buckets, what has no bucket
 * yet and what is left unused) with the savings rate in the middle, and the figures beside it.
 */
export function SummaryCards({ s, className }: { s: MonthSummary; className?: string }) {
  const names = useBucketNames();
  const parts = [
    {
      key: 'essentials',
      label: names.essentials,
      value: s.essentials,
      color: 'var(--c-essentials)',
    },
    { key: 'fun', label: names.fun, value: s.fun, color: 'var(--c-fun)' },
    { key: 'future', label: names.future, value: s.future, color: 'var(--c-future)' },
    { key: 'none', label: 'No bucket', value: s.uncategorised, color: 'var(--c-cat-8)' },
    { key: 'unused', label: 'Unused', value: s.unused, color: 'var(--c-rest)' },
  ].filter((p) => p.value > 0);
  return (
    <Card title="The month" className={clsx('flex flex-col', className)}>
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <Ring
            size={120}
            thickness={10}
            slices={parts.map((p) => ({ key: p.key, value: p.value, color: p.color }))}
          />
          <p
            className="absolute inset-0 flex flex-col items-center justify-center text-center"
            title={`${names.future} + unused, of net income`}
          >
            <span className="text-[10px] text-slate-500">Savings rate</span>
            <span className="text-base font-semibold tabular-nums">
              {formatPercent(s.savingsRateBp)}
            </span>
          </p>
        </div>
        <ul className="min-w-0 flex-1 space-y-1.5 text-sm" aria-label="Where the income went">
          {parts.map((p) => (
            <li key={p.key} className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-sm"
                style={{ background: p.color }}
              />
              <span className="min-w-0 truncate text-slate-600 dark:text-slate-300">{p.label}</span>
            </li>
          ))}
          {parts.length === 0 && <li className="text-slate-500">Nothing yet this month.</li>}
        </ul>
      </div>
      <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
        <FigureRow label="Net income" value={formatMoney(s.netIncome, s.currency)} />
        <FigureRow
          label="Spent"
          hint={`${names.essentials} + ${names.fun}`}
          value={formatMoney(s.spent, s.currency)}
        />
        <FigureRow
          label={names.future}
          hint="saved & invested"
          value={formatMoney(s.future, s.currency)}
        />
        <FigureRow
          label="Unused"
          value={formatMoney(s.unused, s.currency)}
          tone={s.unused < 0 ? s.unused : undefined}
        />
      </div>
    </Card>
  );
}
