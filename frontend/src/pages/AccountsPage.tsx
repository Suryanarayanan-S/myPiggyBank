import { useState } from 'react';
import { Link } from 'react-router';
import {
  Banknote,
  CreditCard,
  Landmark,
  LineChart,
  Pencil,
  PiggyBank,
  Plus,
  Wallet,
} from 'lucide-react';
import { useMe } from '../auth/auth';
import { AccountForm } from '../components/accounts/AccountForm';
import { Amount } from '../components/ui/Amount';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { formatMoney } from '../lib/money';
import { useAccountLabel, useAccounts, useMembers } from '../lib/queries';
import { ACCOUNT_TYPES, type Account, type AccountType } from '../lib/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { Converted } from '../lib/dashboardTypes';
import { useViewCurrency, withView } from '../lib/viewCurrency';
import { depositCount, useDeposits } from '../lib/deposits';
import { gainClass, signed, type HoldingsResponse } from '../lib/investments';
import { dematWorth } from '../lib/demat';
import clsx from 'clsx';

import { ValueChart } from '../components/charts/ValueChart';
import { Sparkline } from '../components/dashboard/Sparkline';
import { Wealth } from '../components/wealth/WealthOverview';
import { useAccountsHistory, useRange } from '../lib/history';

/** Each kind of account's icon and colour. */
const TYPE_LOOK: Record<AccountType, { Icon: typeof Wallet; color: string }> = {
  current: { Icon: Landmark, color: 'var(--c-cat-1)' },
  savings: { Icon: PiggyBank, color: 'var(--c-cat-3)' },
  tagesgeld: { Icon: PiggyBank, color: 'var(--c-cat-3)' },
  cash: { Icon: Banknote, color: 'var(--c-cat-6)' },
  credit_card: { Icon: CreditCard, color: 'var(--c-cat-8)' },
  investment: { Icon: LineChart, color: 'var(--c-cat-7)' },
  other: { Icon: Wallet, color: 'var(--c-other)' },
};

/** The account type's icon on a soft tile of its colour. */
function TypeBadge({ type }: { type: AccountType }) {
  const { Icon, color } = TYPE_LOOK[type];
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

export function AccountsPage() {
  const me = useMe();
  const accounts = useAccounts();
  const accountLabel = useAccountLabel();
  const [view] = useViewCurrency();
  const total = useQuery({
    queryKey: ['accounts', 'total', view],
    queryFn: () => api.get<Converted>(withView('/accounts/total', view)),
  });
  const currencies = new Set(
    (accounts.data ?? [])
      .filter((a) => !a.archived && a.type !== 'investment')
      .map((a) => a.currency),
  );
  const [range, setRange] = useRange();
  const history = useAccountsHistory(range).data;
  const lineOf = (id: string) => history?.accounts.find((x) => x.id === id)?.values;
  const members = useMembers();
  // Deposits made from an account show on it (their money is not in its balance).
  const deposits = useDeposits();
  const depositsOf = (id: string) =>
    (deposits.data?.deposits ?? []).filter((d) => d.accountId === id && d.status !== 'closed');
  // A demat's shares show on it too (their worth is counted with the investments).
  const holdings = useQuery({
    queryKey: ['holdings', view],
    queryFn: () => api.get<HoldingsResponse>(withView('/holdings', view)),
  });
  const worth = (a: Account) => dematWorth(holdings.data?.holdings ?? [], a);
  // Demat accounts hold shares, not cash: listed apart, at what they hold.
  const demats = (accounts.data ?? []).filter((a) => a.type === 'investment');
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const memberName = (id: string | null) =>
    id ? (members.data?.find((m) => m.id === id)?.name ?? '—') : 'Shared';

  const byCurrency = new Map<string, Account[]>();
  for (const a of (accounts.data ?? []).filter((x) => x.type !== 'investment')) {
    byCurrency.set(a.currency, [...(byCurrency.get(a.currency) ?? []), a]);
  }

  const showChart = !!history && currencies.size > 0;
  // what the open bank and cash accounts hold, in each currency
  const balances = [...byCurrency]
    .map(([currency, list]) => {
      const open = list.filter((a) => !a.archived);
      return {
        currency,
        count: open.length,
        total: open.reduce((t, a) => t + a.balance, 0),
        month: open.reduce((t, a) => t + a.monthChange, 0),
      };
    })
    .filter((b) => b.count > 0);
  const kinds = [
    ...(accounts.data ?? [])
      .filter((a) => !a.archived)
      .reduce((m, a) => m.set(a.type, (m.get(a.type) ?? 0) + 1), new Map<AccountType, number>()),
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Accounts</h1>
        <Button onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden /> Add account
        </Button>
      </div>

      {accounts.isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {accounts.data?.length === 0 && (
        <Card>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No accounts yet. Add your bank accounts, cash and cards — e.g. Sparkasse (EUR) or ICICI
            (INR).
          </p>
        </Card>
      )}

      {(showChart || balances.length > 0) && (
        <div className={clsx('grid gap-4', showChart && balances.length > 0 && 'lg:grid-cols-3')}>
          {showChart && (
            <ValueChart
              className={balances.length > 0 ? 'lg:col-span-2' : undefined}
              title={`Cash in your accounts${currencies.size > 1 || !currencies.has(history.currency) ? ` (in ${history.currency})` : ''}`}
              points={history.days.map((date, i) => ({ date, value: history.total[i]! }))}
              currency={history.currency}
              range={range}
              onRange={setRange}
              note={
                <>
                  Open bank and cash accounts: opening balance plus every transaction up to each day
                  {currencies.size > 1 && ', other currencies at today’s rates'}.
                  {total.data && total.data.unconverted.length > 0 && (
                    <span className="block text-amber-700 dark:text-amber-400">
                      Not in it (no exchange rate):{' '}
                      {total.data.unconverted
                        .map((u) => formatMoney(u.amount, u.currency))
                        .join(' and ')}
                    </span>
                  )}
                </>
              }
            />
          )}
          {balances.length > 0 && (
            <Card title="Balances" className="flex flex-col">
              {total.data && (
                <p className="mb-3">
                  <span className="block text-xs text-slate-500">All together</span>
                  <span className="block text-3xl font-semibold tracking-tight tabular-nums">
                    <Wealth cents={total.data.total} currency={total.data.currency} />
                  </span>
                </p>
              )}
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {balances.map((b) => (
                  <li key={b.currency} className="py-2.5 first:pt-0">
                    <p className="flex items-baseline justify-between gap-3">
                      <span className="text-sm text-slate-500">
                        {b.currency} · {b.count} account{b.count === 1 ? '' : 's'}
                      </span>
                      <span className="text-lg font-semibold tabular-nums">
                        {formatMoney(b.total, b.currency)}
                      </span>
                    </p>
                    <p className="text-right text-xs text-slate-500">
                      <Amount cents={b.month} currency={b.currency} signed /> this month
                    </p>
                  </li>
                ))}
              </ul>
              <ul
                className="mt-auto flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800"
                aria-label="Accounts by kind"
              >
                {kinds.map(([type, n]) => {
                  const { Icon, color } = TYPE_LOOK[type];
                  return (
                    <li
                      key={type}
                      className="flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <Icon size={13} style={{ color }} aria-hidden />
                      {ACCOUNT_TYPES[type]} · {n}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      )}

      {[...byCurrency].map(([currency, list]) => {
        const total = list.filter((a) => !a.archived).reduce((s, a) => s + a.balance, 0);
        return (
          <section key={currency} className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
                {currency} accounts
              </h2>
              <span className="text-sm text-slate-500">
                Total{' '}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatMoney(total, currency)}
                </span>
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((a) => (
                <Card key={a.id} className={a.archived ? 'min-w-0 opacity-60' : 'min-w-0'}>
                  <div className="flex items-start justify-between gap-2">
                    <TypeBadge type={a.type} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{a.name}</p>
                      <p className="text-xs text-slate-500">
                        {ACCOUNT_TYPES[a.type]} · {memberName(a.ownerMemberId)}
                        {a.archived && ' · archived'}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      aria-label={`Edit ${accountLabel(a)}`}
                      onClick={() => setEditing(a)}
                    >
                      <Pencil size={16} aria-hidden />
                    </Button>
                  </div>
                  <p className="mt-3 text-2xl font-semibold tabular-nums">
                    <Amount cents={a.balance} currency={a.currency} />
                  </p>
                  {!a.archived && lineOf(a.id) && (
                    <div className="mt-2">
                      <Sparkline values={lineOf(a.id)!} height={36} />
                    </div>
                  )}
                  <p className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      <Amount cents={a.monthChange} currency={a.currency} signed /> this month
                    </span>
                    {/* The account's money in and out lives on Transactions. */}
                    <Link
                      to={`/transactions?accountId=${a.id}`}
                      className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      aria-label={`Transactions of ${accountLabel(a)}`}
                    >
                      Transactions
                    </Link>
                  </p>
                  {depositsOf(a.id).length > 0 && (
                    <p className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-slate-800">
                      <span>
                        {depositCount(depositsOf(a.id))}:{' '}
                        <span className="tabular-nums">
                          {formatMoney(
                            depositsOf(a.id).reduce((t, d) => t + (d.value ?? d.principal), 0),
                            a.currency,
                          )}
                        </span>
                      </span>
                      <Link
                        to="/investments/deposits"
                        className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        aria-label={`Deposits of ${accountLabel(a)}`}
                      >
                        Deposits
                      </Link>
                    </p>
                  )}
                </Card>
              ))}
            </div>
          </section>
        );
      })}

      {demats.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
              Demat accounts
            </h2>
            {holdings.data &&
              new Set(demats.filter((a) => !a.archived).map((a) => a.currency)).size === 1 && (
                <span className="text-sm text-slate-500">
                  Total{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {formatMoney(
                      demats
                        .filter((a) => !a.archived)
                        .reduce((t, a) => t + worth(a).value + a.balance, 0),
                      demats.find((a) => !a.archived)!.currency,
                    )}
                  </span>
                </span>
              )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {demats.map((a) => {
              const w = worth(a);
              return (
                <Card key={a.id} className={a.archived ? 'opacity-60' : undefined}>
                  <div className="flex items-start justify-between gap-2">
                    <TypeBadge type={a.type} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{a.name}</p>
                      <p className="text-xs text-slate-500">
                        Demat · {memberName(a.ownerMemberId)}
                        {a.archived && ' · archived'}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      aria-label={`Edit ${accountLabel(a)}`}
                      onClick={() => setEditing(a)}
                    >
                      <Pencil size={16} aria-hidden />
                    </Button>
                  </div>
                  <p className="mt-3 text-2xl font-semibold tabular-nums">
                    {holdings.data ? (
                      <Amount cents={w.value + a.balance} currency={a.currency} />
                    ) : (
                      '—'
                    )}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {!holdings.data ? (
                      holdings.isError ? (
                        'Its holdings could not be loaded.'
                      ) : (
                        'Loading…'
                      )
                    ) : w.count === 0 ? (
                      a.archived ? (
                        'No holdings'
                      ) : (
                        'No holdings yet: import a tradebook into it'
                      )
                    ) : (
                      <>
                        {w.count} {w.count === 1 ? 'holding' : 'holdings'} · bought for{' '}
                        <span className="tabular-nums">{formatMoney(w.cost, a.currency)}</span> ·{' '}
                        <span className={clsx('tabular-nums', gainClass(w.gain))}>
                          {signed(w.gain, a.currency)}
                        </span>
                        {w.unpriced > 0 && ` (${w.unpriced} without a price)`}
                      </>
                    )}
                    {w.other > 0 && ` · ${w.other} in another currency not shown`}
                    {a.balance !== 0 && (
                      <>
                        {' '}
                        · cash{' '}
                        <span className="tabular-nums">{formatMoney(a.balance, a.currency)}</span>
                      </>
                    )}
                  </p>
                  <p className="mt-2 flex justify-end gap-3 border-t border-slate-100 pt-2 text-xs dark:border-slate-800">
                    {a.balance !== 0 && (
                      <Link
                        to={`/transactions?accountId=${a.id}`}
                        className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        aria-label={`Transactions of ${accountLabel(a)}`}
                      >
                        Transactions
                      </Link>
                    )}
                    <Link
                      to="/investments/market?tab=holdings"
                      className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      aria-label={`Holdings of ${accountLabel(a)}`}
                    >
                      Holdings
                    </Link>
                  </p>
                </Card>
              );
            })}
          </div>
          <p className="text-xs text-slate-500">
            Their shares count in net worth as investments (on Net worth &amp; assets); demat
            accounts are not in the bank account totals above.
          </p>
        </section>
      )}

      {editing && (
        <Modal
          title={editing === 'new' ? 'Add account' : `Edit ${editing.name}`}
          onClose={() => setEditing(null)}
        >
          <AccountForm
            account={editing === 'new' ? undefined : editing}
            defaultCurrency={me.data?.family.spendingCurrency ?? 'EUR'}
            onDone={() => setEditing(null)}
          />
        </Modal>
      )}
    </div>
  );
}
