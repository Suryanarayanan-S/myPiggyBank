import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import clsx from 'clsx';
import { Link2, Pencil, Plus, X } from 'lucide-react';
import { useMe } from '../auth/auth';
import { DepositForm, useDepositRefresh } from '../components/deposits/DepositForm';
import { LinkTransactions } from '../components/deposits/LinkTransactions';
import { DepositsSummary, KindBadge, TermBar } from '../components/deposits/DepositParts';
import { Sparkline } from '../components/dashboard/Sparkline';
import { ValueChart } from '../components/charts/ValueChart';
import { addSeries, useInvestmentHistory, useRange } from '../lib/history';

import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { FormError } from '../components/ui/Field';
import { Modal } from '../components/ui/Modal';
import { api } from '../lib/api';
import {
  COMPOUNDING,
  dayLabel,
  formatRateBp,
  paidOutOn,
  useDeposits,
  whenLeft,
  type Deposit,
} from '../lib/deposits';
import { formatMoney } from '../lib/money';
import { localDay } from '../lib/months';
import { useAccounts, useMembers } from '../lib/queries';

const STATUS: Record<Deposit['status'], { label: string; tone: string }> = {
  upcoming: {
    label: 'Starts later',
    tone: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  active: {
    label: 'Running',
    tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  matured: {
    label: 'Matured',
    tone: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  },
  closed: {
    label: 'Paid out',
    tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  },
};

/** Each kind gets its own section on the one page, in this order. */
const SECTIONS = [
  {
    kind: 'fd',
    title: 'Fixed deposits',
    note: 'a sum for a fixed time, valued each day from its rate; counted as investments',
    edit: 'Edit fixed deposit',
  },
  {
    kind: 'rd',
    title: 'Recurring deposits',
    note: 'a monthly instalment, each one earning from its month; counted as investments',
    edit: 'Edit recurring deposit',
  },
  {
    kind: 'savings',
    title: 'Instant access',
    note: 'money in and out at any time, interest every day; counted as money at hand',
    edit: 'Edit instant-access savings',
  },
] as const;
const EDIT_TITLE = Object.fromEntries(SECTIONS.map((x) => [x.kind, x.edit])) as Record<
  Deposit['kind'],
  string
>;

/** "1 Feb 2026 · To savings · +₹2,000" rows of a deposit's linked transactions. */
function Movements({ d }: { d: Deposit }) {
  const sv = d.kind === 'savings';
  const refresh = useDepositRefresh();
  const unlink = useMutation({
    mutationFn: (id: string) => api.put(`/deposits/${d.id}/transactions`, { remove: [id] }),
    onSuccess: refresh,
  });
  if (d.movements.length === 0) {
    return sv ? (
      <p className="mt-2 text-xs text-slate-500">
        Use “Link transactions” below: a payment into it adds, income from it takes out.
      </p>
    ) : null;
  }
  const n = d.movements.length;
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
        {n} linked transaction{n === 1 ? '' : 's'}
      </summary>
      <ul className="mt-1 max-h-60 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
        {d.movements.map((m) => (
          <li key={m.transactionId} className="flex items-baseline justify-between gap-3 py-1">
            <span className="min-w-0 truncate">
              <span className="text-slate-500 tabular-nums">{dayLabel(m.date)}</span>{' '}
              {m.label ?? (m.amount > 0 ? 'Paid in' : 'Paid back')}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <span
                className={clsx('tabular-nums', m.amount < 0 && 'text-rose-700 dark:text-rose-400')}
              >
                {m.amount > 0 ? '+' : '−'}
                {formatMoney(Math.abs(m.amount), d.currency)}
              </span>
              <button
                type="button"
                className="rounded p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label={`Unlink ${m.label ?? 'transaction'} of ${dayLabel(m.date)}`}
                title="Unlink"
                disabled={unlink.isPending && unlink.variables === m.transactionId}
                onClick={() => unlink.mutate(m.transactionId)}
              >
                <X size={14} aria-hidden />
              </button>
            </span>
          </li>
        ))}
      </ul>
      <FormError error={unlink.error} />
    </details>
  );
}

/**
 * All deposits on one page — fixed, recurring and instant access, each in its own section: what
 * each is worth today, what it pays at maturity and when, and the money linked to it.
 */
export function DepositsPage() {
  const me = useMe();
  const q = useDeposits();
  const [range, setRange] = useRange();
  const history = useInvestmentHistory(range).data;
  const lineOf = (id: string) => history?.deposits.find((x) => x.id === id)?.values;
  const accounts = useAccounts();
  const members = useMembers();
  const refresh = useDepositRefresh();
  const [dialog, setDialog] = useState<{ deposit?: Deposit } | null>(null);
  const [linking, setLinking] = useState<Deposit | null>(null);
  const paidOut = useMutation({
    mutationFn: (d: Deposit) =>
      api.put(`/deposits/${d.id}`, { closedAt: paidOutOn(d, localDay()) }),
    onSuccess: refresh,
  });
  const data = q.data;
  const all = data?.deposits ?? [];
  const open = all.filter((d) => d.status !== 'closed');
  const closed = all.filter((d) => d.status === 'closed');
  // the totals in the summary currency (and what has no exchange rate to it)
  const s = data?.summary;
  const showChart = !!s && history?.currency === s.currency;
  const accountName = (id: string | null) => accounts.data?.find((a) => a.id === id)?.name;
  const owner = (id: string | null) =>
    id ? (members.data?.find((m) => m.id === id)?.name ?? 'Shared') : 'Shared';

  const row = (d: Deposit) => {
    const sv = d.kind === 'savings';
    const line = d.status !== 'closed' ? lineOf(d.id) : undefined;
    return (
      <li key={d.id}>
        <Card className={clsx('flex h-full flex-col !p-4', d.status === 'closed' && 'opacity-80')}>
          <div className="flex items-start gap-3">
            <KindBadge kind={d.kind} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                <span className="min-w-0 truncate">{d.name}</span>
                <span className={clsx('rounded-full px-2 py-0.5 text-xs', STATUS[d.status].tone)}>
                  {sv && d.status === 'closed' ? 'Closed' : STATUS[d.status].label}
                </span>
              </p>
              <p className="truncate text-xs text-slate-500">
                {[accountName(d.accountId), owner(d.ownerMemberId)].filter(Boolean).join(' · ')}
              </p>
            </div>
            {d.value !== null && (
              <p className="shrink-0 text-right tabular-nums">
                <span className="block text-xs text-slate-500">Worth today </span>
                <span className="block text-lg font-semibold tracking-tight">
                  {formatMoney(d.value, d.currency)}
                </span>
              </p>
            )}
          </div>
          {line && (
            <div className="mt-2 min-w-0">
              <Sparkline values={line} height={32} />
            </div>
          )}
          <TermBar d={d} />
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {d.maturityAmount !== null && (
              <div>
                <dt className="text-xs text-slate-500">At maturity </dt>
                <dd className="font-medium tabular-nums">
                  {formatMoney(d.maturityAmount, d.currency)}
                </dd>
              </div>
            )}
            {d.status !== 'closed' && d.daysLeft !== null && (
              <div>
                <dt className="text-xs text-slate-500">{d.daysLeft > 0 ? 'Matures' : 'Matured'}</dt>
                <dd className="font-medium">{whenLeft(d.daysLeft)}</dd>
              </div>
            )}
            {sv && d.interestEarned !== null && (
              <div>
                <dt className="text-xs text-slate-500">Interest so far </dt>
                <dd className="font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                  {formatMoney(d.interestEarned, d.currency)}
                </dd>
              </div>
            )}
          </dl>
          <div className="mt-2 space-y-0.5 text-xs text-slate-500">
            <p>
              {sv ? (
                <>
                  {formatMoney(d.principal, d.currency)} put in, at {formatRateBp(d.rateBp)} ·
                  interest daily, credited {COMPOUNDING[d.compounding].toLowerCase()} · since{' '}
                  {dayLabel(d.startDate)}
                </>
              ) : (
                <>
                  {d.kind === 'rd'
                    ? `${formatMoney(d.instalment!, d.currency)} a month × ${d.months}`
                    : `${formatMoney(d.principal, d.currency)} put in`}{' '}
                  at {formatRateBp(d.rateBp)}
                  {d.interest === 'payout'
                    ? ''
                    : ` · compounded ${COMPOUNDING[d.compounding].toLowerCase()}`}
                </>
              )}
            </p>
            {d.rates && d.rates.length > 1 && (
              <p>
                Rate:{' '}
                {d.rates
                  .map((r) => `${formatRateBp(r.rateBp)} from ${dayLabel(r.from)}`)
                  .join(', ')}
              </p>
            )}
            {d.kind === 'rd' && d.status !== 'closed' && (
              <p>
                {d.instalmentsDue} of {d.months} instalments paid ·{' '}
                {formatMoney(d.principal, d.currency)} put in
                {d.book ? ' · booked from the account each month' : ''}
              </p>
            )}
            {d.payoutPerPeriod !== null && (
              <p>
                Pays out {formatMoney(d.payoutPerPeriod, d.currency)} interest{' '}
                {COMPOUNDING[d.compounding].toLowerCase()}
              </p>
            )}
          </div>
          <Movements d={d} />
          <div className="mt-auto flex flex-wrap justify-end gap-2 pt-3">
            {d.status === 'matured' && (
              <Button
                variant="secondary"
                aria-label={`Mark ${d.name} as paid out`}
                onClick={() => paidOut.mutate(d)}
                disabled={paidOut.isPending}
              >
                Mark as paid out
              </Button>
            )}
            {/* savings: once all the money is taken out, interest too (under one unit left), it
              can be closed */}
            {sv && d.status === 'active' && d.movements.length > 0 && (d.value ?? 0) < 100 && (
              <Button
                variant="secondary"
                aria-label={`Close ${d.name}`}
                onClick={() => paidOut.mutate(d)}
                disabled={paidOut.isPending}
              >
                Close it
              </Button>
            )}
            {d.status !== 'closed' && (
              <Button
                variant="ghost"
                aria-label={`Link transactions to ${d.name}`}
                onClick={() => setLinking(d)}
              >
                <Link2 size={16} aria-hidden /> Link transactions
              </Button>
            )}
            <Button
              variant="ghost"
              aria-label={`Edit ${d.name}`}
              onClick={() => setDialog({ deposit: d })}
            >
              <Pencil size={16} aria-hidden />
            </Button>
          </div>
        </Card>
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Deposits</h1>
          <p className="text-sm text-slate-500">
            Fixed and recurring deposits and instant-access savings, valued every day.
          </p>
        </div>
        <Button onClick={() => setDialog({})}>
          <Plus size={16} aria-hidden /> Add deposit
        </Button>
      </div>
      <FormError error={q.error ?? paidOut.error} />
      {s && s.unconverted.length > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Not in the totals (no exchange rate to {s.currency}):{' '}
          {s.unconverted.map((u) => formatMoney(u.amount, u.currency)).join(', ')}
        </p>
      )}
      {s && open.length > 0 && (showChart || s.principal > 0) && (
        <div className={clsx('grid gap-4', showChart && s.principal > 0 && 'lg:grid-cols-3')}>
          {showChart && (
            <ValueChart
              className={s.principal > 0 ? 'lg:col-span-2' : undefined}
              title="All deposits"
              points={addSeries(history.days.length, [
                history.parts.fd,
                history.parts.rd,
                history.parts.savings,
              ]).map((value, i) => ({ date: history.days[i]!, value }))}
              currency={s.currency}
              range={range}
              onRange={setRange}
              note="Fixed and recurring deposits from their terms, instant access from its linked payments and interest."
            />
          )}
          {s.principal > 0 && (
            <DepositsSummary
              summary={s}
              open={open}
              className={showChart ? undefined : 'lg:max-w-md'}
            />
          )}
        </div>
      )}
      {data && all.length === 0 && (
        <Card>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No deposits yet. Add a fixed deposit (FD), a recurring one (RD) or instant-access
            savings (Tagesgeld, a sweep or savings pot): it is valued from its rate every day, and
            the payment that opened it can be linked right away.
          </p>
        </Card>
      )}
      {SECTIONS.map((sec) => {
        const list = open.filter((d) => d.kind === sec.kind);
        if (list.length === 0) return null;
        return (
          <section key={sec.kind} className="space-y-2" aria-labelledby={`dep-${sec.kind}`}>
            <div className="flex items-baseline gap-2">
              <h2 id={`dep-${sec.kind}`} className="text-lg font-semibold">
                {sec.title}
              </h2>
              <span className="text-sm text-slate-500 tabular-nums">{list.length}</span>
            </div>
            <p className="text-xs text-slate-500">{sec.note}</p>
            <ul className="grid gap-3 md:grid-cols-2">{list.map(row)}</ul>
          </section>
        );
      })}
      {closed.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
            Paid out and closed
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">{closed.map(row)}</ul>
        </section>
      )}
      {linking && (
        <Modal title={`Link transactions to ${linking.name}`} onClose={() => setLinking(null)}>
          <LinkTransactions deposit={linking} onDone={() => setLinking(null)} />
        </Modal>
      )}
      {dialog && (
        <Modal
          title={dialog.deposit ? EDIT_TITLE[dialog.deposit.kind] : 'Add deposit'}
          onClose={() => setDialog(null)}
        >
          <DepositForm
            deposit={dialog.deposit}
            defaultCurrency={me.data?.family.wealthCurrency ?? 'INR'}
            onDone={() => setDialog(null)}
          />
        </Modal>
      )}
    </div>
  );
}
