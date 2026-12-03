import clsx from 'clsx';
import { AlertTriangle, Pencil, PiggyBank } from 'lucide-react';
import { Button } from '../ui/Button';
import { ProgressRing } from '../charts/Ring';
import { Card } from '../ui/Card';
import { Progress } from '../ui/Progress';
import { goalStatus, type Goal, type Tone } from '../../lib/goals';
import { formatMoney } from '../../lib/money';

const BADGE: Record<Tone, string> = {
  good: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  warn: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  bad: 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  neutral: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};
const BAR = { good: 'ok', warn: 'warn', bad: 'bad', neutral: 'neutral' } as const;
const RING: Record<Tone, string> = {
  good: '#10b981',
  warn: '#f59e0b',
  bad: '#f43f5e',
  neutral: '#6366f1',
};

const monthYear = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

export function StatusBadge({ goal }: { goal: Goal }) {
  const s = goalStatus(goal.progress, goal.status);
  return (
    <span className={clsx('rounded-full px-2 py-0.5 text-xs font-medium', BADGE[s.tone])}>
      {s.label}
    </span>
  );
}

export function GoalCard({
  goal,
  owner,
  onEdit,
  onEntries,
}: {
  goal: Goal;
  owner: string;
  onEdit: () => void;
  onEntries: () => void;
}) {
  const p = goal.progress;
  const money = (cents: number) => formatMoney(cents, goal.currency);
  const tone = goalStatus(p, goal.status).tone;
  const pct = Math.max(0, Math.floor(p.pctBp / 100));
  return (
    <Card className={clsx('flex flex-col', goal.status === 'archived' && 'opacity-70')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold break-words">{goal.name}</h3>
          <p className="text-xs text-slate-500">
            {owner}
            {goal.targetDate && ` · by ${monthYear(goal.targetDate)}`}
          </p>
        </div>
        <span className="-mt-1 -mr-2 flex shrink-0 items-center gap-1">
          <StatusBadge goal={goal} />
          <Button variant="ghost" aria-label={`Edit ${goal.name}`} onClick={onEdit}>
            <Pencil size={16} aria-hidden />
          </Button>
        </span>
      </div>
      <div className="mt-3 flex items-center gap-4">
        <ProgressRing
          fraction={Math.max(0, p.pctBp) / 10_000}
          color={RING[tone]}
          size={72}
          thickness={10}
        >
          <span aria-hidden className="text-sm font-semibold tabular-nums">
            {pct} %
          </span>
        </ProgressRing>
        <p className="min-w-0 text-sm">
          <span className="block text-2xl font-semibold tracking-tight tabular-nums">
            {money(goal.saved)}
          </span>{' '}
          <span className="text-slate-500">
            of {money(goal.targetAmount)} · {pct} %
          </span>
        </p>
      </div>
      <div className="sr-only">
        <Progress
          label={`${goal.name} saved of target`}
          value={Math.max(0, p.pctBp) / 10_000}
          tone={BAR[tone]}
        />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/50">
        {!p.reached && (
          <>
            <dt className="text-slate-500">Still to save</dt>
            <dd className="text-right font-medium tabular-nums">{money(p.left)}</dd>
          </>
        )}
        {p.monthlyNeeded !== null && !p.reached && (
          <>
            <dt className="text-slate-500">{p.overdue ? 'Needed now' : 'Needed per month'}</dt>
            <dd className="text-right font-medium tabular-nums">{money(p.monthlyNeeded)}</dd>
          </>
        )}
        <dt className="text-slate-500">Last 3 months</dt>
        <dd
          className={clsx(
            'text-right tabular-nums',
            p.pace < 0 && 'text-rose-600 dark:text-rose-400',
          )}
        >
          {p.pace >= 0 ? '+' : ''}
          {money(p.pace)} / month
        </dd>
      </dl>
      {goal.unconverted.length > 0 && (
        <p className="mt-2 flex items-start gap-1 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle size={14} className="mt-px shrink-0" aria-hidden />
          Not counted (no exchange rate):{' '}
          {goal.unconverted.map((u) => formatMoney(u.amount, u.currency)).join(', ')}
        </p>
      )}
      <div className="flex-1" />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        <span className="flex min-w-0 flex-wrap gap-1">
          {goal.links.map((l) => (
            <span
              key={`${l.kind}:${l.id}`}
              className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            >
              {l.name} {formatMoney(l.amount, l.currency)}
            </span>
          ))}
          {goal.links.length === 0 && goal.entries.length === 0 && (
            <span className="text-xs text-slate-500">Nothing linked yet</span>
          )}
        </span>
        <Button variant="secondary" className="!py-1" onClick={onEntries}>
          <PiggyBank size={14} aria-hidden /> Entries
          {goal.entries.length > 0 && ` (${goal.entries.length})`}
        </Button>
      </div>
    </Card>
  );
}
