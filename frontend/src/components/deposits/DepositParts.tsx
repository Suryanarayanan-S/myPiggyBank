import clsx from 'clsx';
import { CalendarClock, Landmark, PiggyBank, Repeat } from 'lucide-react';
import { Ring } from '../charts/Ring';
import { Card } from '../ui/Card';
import { FigureRow } from '../ui/FigureRow';
import { Wealth } from '../wealth/WealthOverview';
import { dayLabel, whenLeft, type Deposit, type DepositsResponse } from '../../lib/deposits';
import { formatMoney } from '../../lib/money';
import { formatPercent } from '../../lib/percent';

/** Each kind of deposit: its name, colour (as on the Investments overview) and icon. */
export const KIND = {
  fd: { label: 'Fixed', color: 'var(--c-cat-3)', Icon: Landmark },
  rd: { label: 'Recurring', color: 'var(--c-cat-7)', Icon: Repeat },
  savings: { label: 'Instant access', color: 'var(--c-cat-5)', Icon: PiggyBank },
} as const;

/** The kind's icon on a soft tile of its colour. */
export function KindBadge({ kind }: { kind: Deposit['kind'] }) {
  const { Icon, color } = KIND[kind];
  return (
    <span
      aria-hidden
      className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl"
      style={{ color }}
    >
      <span className="absolute inset-0 opacity-15" style={{ background: color }} />
      <Icon size={18} className="relative" />
    </span>
  );
}

const DAY = 86_400_000;

/**
 * How far a fixed or recurring deposit is through its term: a bar from the start day to
 * maturity with both dates under it.
 */
export function TermBar({ d }: { d: Deposit }) {
  if (!d.maturityDate) return null;
  const total = (Date.parse(d.maturityDate) - Date.parse(d.startDate)) / DAY;
  const left = d.status === 'upcoming' ? total : Math.max(0, d.daysLeft ?? 0);
  const done =
    d.status === 'matured' || d.status === 'closed' ? 1 : total > 0 ? 1 - left / total : 1;
  const pct = Math.round(Math.min(1, Math.max(0, done)) * 100);
  return (
    <div className="mt-3">
      <div
        role="meter"
        aria-label={`${d.name}: through its term`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct} % of the term`}
        className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
      >
        <div
          className="h-full rounded-full"
          style={{ width: `${pct}%`, background: KIND[d.kind].color }}
        />
      </div>
      <p className="mt-1 flex justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
        <span>{dayLabel(d.startDate)}</span>
        <span>{dayLabel(d.maturityDate)}</span>
      </p>
    </div>
  );
}

/**
 * All deposits at a glance: a ring of what is in each kind, what was put in and the interest so
 * far, and which one matures next.
 */
export function DepositsSummary({
  summary: s,
  open,
  className,
}: {
  summary: DepositsResponse['summary'];
  open: Deposit[];
  className?: string;
}) {
  const kinds = (['fd', 'rd', 'savings'] as const)
    .map((k) => ({
      k,
      value: open.filter((d) => d.kind === k).reduce((t, d) => t + (d.inView?.value ?? 0), 0),
    }))
    .filter((x) => x.value > 0);
  const interest = s.value - s.principal;
  const earned =
    s.principal > 0 ? formatPercent(Math.round((interest * 10_000) / s.principal)) : '—';
  const next = open
    .filter((d) => d.maturityDate && d.daysLeft !== null && d.daysLeft >= 0)
    .sort((a, b) => a.daysLeft! - b.daysLeft!)[0];
  return (
    <Card title="Summary" className={clsx('flex flex-col', className)}>
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <Ring
            size={104}
            thickness={10}
            slices={kinds.map((x) => ({ key: x.k, value: x.value, color: KIND[x.k].color }))}
          />
          <p
            aria-hidden
            className="absolute inset-0 flex flex-col items-center justify-center text-center"
          >
            <span className="text-[10px] text-slate-500">Interest</span>
            <span className="text-sm font-semibold tabular-nums">{earned}</span>
          </p>
          <p className="sr-only">Interest so far: {earned} of what was put in</p>
        </div>
        <ul className="min-w-0 flex-1 space-y-1.5 text-sm" aria-label="Deposits by kind">
          {kinds.map((x) => (
            <li key={x.k} className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-sm"
                style={{ background: KIND[x.k].color }}
              />
              <span className="min-w-0 truncate text-slate-600 dark:text-slate-300">
                {KIND[x.k].label}
              </span>
              <span className="ml-auto font-medium">
                <Wealth cents={x.value} currency={s.currency} />
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        <FigureRow label="Worth today" value={formatMoney(s.value, s.currency)} />
        <FigureRow label="Put in" value={formatMoney(s.principal, s.currency)} />
        <FigureRow
          label="Interest so far"
          value={formatMoney(interest, s.currency)}
          tone={interest}
        />
      </div>
      {next && (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60">
          <CalendarClock size={16} className="shrink-0 text-slate-500" aria-hidden />
          <span className="min-w-0">
            Next to mature: <span className="font-medium">{next.name}</span>{' '}
            <span className="text-slate-500">{whenLeft(next.daysLeft!)}</span>
          </span>
        </p>
      )}
    </Card>
  );
}
