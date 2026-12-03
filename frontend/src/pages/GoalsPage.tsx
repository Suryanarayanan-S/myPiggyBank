import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useMe } from '../auth/auth';
import { EntriesForm, GoalForm } from '../components/goals/GoalForms';
import { GoalCard } from '../components/goals/GoalCard';
import { Button } from '../components/ui/Button';
import { ProgressRing } from '../components/charts/Ring';
import { Card } from '../components/ui/Card';
import { formatMoney } from '../lib/money';
import { FormError } from '../components/ui/Field';
import { Modal } from '../components/ui/Modal';
import type { Goal } from '../lib/goals';
import { useGoals, useMembers } from '../lib/queries';

export function GoalsPage() {
  const me = useMe();
  const goals = useGoals();
  const members = useMembers();
  const [dialog, setDialog] = useState<
    { kind: 'goal'; goal?: Goal } | { kind: 'entries'; id: string } | null
  >(null);
  const owner = (id: string | null) =>
    id ? (members.data?.find((m) => m.id === id)?.name ?? 'Whole family') : 'Whole family';
  const close = () => setDialog(null);
  const sections = [
    { title: null, list: goals.data?.filter((g) => g.status === 'active') ?? [] },
    { title: 'Reached', list: goals.data?.filter((g) => g.status === 'reached') ?? [] },
    { title: 'Archived', list: goals.data?.filter((g) => g.status === 'archived') ?? [] },
  ];
  // Every active goal added up, when they are all in one currency (two or more of them).
  const active = sections[0]!.list;
  const sum =
    active.length > 1 &&
    active.every((g) => g.targetAmount > 0) &&
    active.every((g) => g.currency === active[0]!.currency)
      ? {
          count: active.length,
          currency: active[0]!.currency,
          // a goal past its target adds only its target: the rest is not for the others
          saved: active.reduce((t, g) => t + Math.min(Math.max(0, g.saved), g.targetAmount), 0),
          target: active.reduce((t, g) => t + g.targetAmount, 0),
          left: active.reduce((t, g) => t + (g.progress.reached ? 0 : g.progress.left), 0),
          // overdue goals need what is left at once, not each month
          monthly: active.reduce(
            (t, g) =>
              t + (g.progress.reached || g.progress.overdue ? 0 : (g.progress.monthlyNeeded ?? 0)),
            0,
          ),
          now: active.reduce(
            (t, g) => t + (!g.progress.reached && g.progress.overdue ? g.progress.left : 0),
            0,
          ),
          dated: active.filter((g) => g.targetDate !== null).length,
          onTrack: active.filter((g) => g.targetDate !== null && g.progress.onTrack === true)
            .length,
        }
      : null;
  // The entries dialog follows the live list, so new entries show up straight away.
  const entriesGoal =
    dialog?.kind === 'entries' ? goals.data?.find((g) => g.id === dialog.id) : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Goals</h1>
          <p className="text-sm text-slate-500">
            What you are saving for, filled by the accounts and assets you link.
          </p>
        </div>
        <Button onClick={() => setDialog({ kind: 'goal' })}>
          <Plus size={16} aria-hidden /> Add goal
        </Button>
      </div>
      <FormError error={goals.error} />
      {goals.data?.length === 0 && (
        <Card>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No goals yet. Add one — a house deposit, a car, school fees — and link the Tagesgeld or
            gold that is meant for it.
          </p>
        </Card>
      )}
      {sum && (
        <Card className="!p-4">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <div className="flex items-center gap-4">
              <ProgressRing fraction={sum.saved / sum.target} color="#6366f1" size={72}>
                <span aria-hidden className="text-sm font-semibold tabular-nums">
                  {Math.floor((sum.saved * 100) / sum.target)} %
                </span>
              </ProgressRing>
              <p>
                <span className="block text-xs text-slate-500">
                  All {sum.count} active goals together
                </span>
                <span className="block text-2xl font-semibold tracking-tight tabular-nums">
                  {formatMoney(sum.saved, sum.currency)}
                </span>
                <span className="block text-sm text-slate-500">
                  of {formatMoney(sum.target, sum.currency)}
                  <span className="sr-only">
                    , {Math.floor((sum.saved * 100) / sum.target)} % saved
                  </span>
                </span>
              </p>
            </div>
            <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">Still to save</dt>
                <dd className="font-semibold tabular-nums">
                  {formatMoney(sum.left, sum.currency)}
                </dd>
              </div>
              {sum.monthly > 0 && (
                <div>
                  <dt className="text-xs text-slate-500">Needed per month</dt>
                  <dd className="font-semibold tabular-nums">
                    {formatMoney(sum.monthly, sum.currency)}
                  </dd>
                </div>
              )}
              {sum.now > 0 && (
                <div>
                  <dt className="text-xs text-slate-500">Needed now</dt>
                  <dd className="font-semibold text-rose-600 tabular-nums dark:text-rose-400">
                    {formatMoney(sum.now, sum.currency)}
                  </dd>
                </div>
              )}
              {sum.dated > 0 && (
                <div>
                  <dt className="text-xs text-slate-500">On track</dt>
                  <dd className="font-semibold tabular-nums">
                    {sum.onTrack} of {sum.dated}
                    <span className="font-normal text-slate-500"> with a date</span>
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </Card>
      )}
      {sections.map(
        (s) =>
          s.list.length > 0 && (
            <section key={s.title ?? 'active'} className="space-y-3">
              {s.title && (
                <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
                  {s.title}
                </h2>
              )}
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {s.list.map((g) => (
                  <GoalCard
                    key={g.id}
                    goal={g}
                    owner={owner(g.memberId)}
                    onEdit={() => setDialog({ kind: 'goal', goal: g })}
                    onEntries={() => setDialog({ kind: 'entries', id: g.id })}
                  />
                ))}
              </div>
            </section>
          ),
      )}

      {dialog?.kind === 'goal' && (
        <Modal title={dialog.goal ? `Edit ${dialog.goal.name}` : 'New goal'} onClose={close}>
          <GoalForm
            goal={dialog.goal}
            defaultCurrency={me.data?.family.spendingCurrency ?? 'EUR'}
            onDone={close}
          />
        </Modal>
      )}
      {entriesGoal && (
        <Modal title={`Entries · ${entriesGoal.name}`} onClose={close}>
          <EntriesForm goal={entriesGoal} onDone={close} />
        </Modal>
      )}
    </div>
  );
}
