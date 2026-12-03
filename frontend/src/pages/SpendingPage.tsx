import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { AlertTriangle, Copy, PencilLine, SlidersHorizontal } from 'lucide-react';
import { useMe } from '../auth/auth';
import { BucketBars } from '../components/budget/BucketBars';
import { CategoryLimits } from '../components/budget/CategoryLimits';
import { SummaryCards } from '../components/budget/SummaryCards';
import { WhoSpent } from '../components/budget/WhoSpent';
import { SavingsRateChart, ShareChart } from '../components/dashboard/TrendCharts';
import { TargetsForm } from '../components/budget/TargetsForm';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { FormError } from '../components/ui/Field';
import { Modal } from '../components/ui/Modal';
import { MonthNav } from '../components/ui/MonthNav';
import { api } from '../lib/api';
import { formatMoney } from '../lib/money';
import type { Dashboard } from '../lib/dashboardTypes';
import { isMonth, localMonth, monthTitle, shiftMonth } from '../lib/months';
import type { MonthSummary } from '../lib/types';
import { usualBefore } from '../lib/usual';
import { useViewCurrency, withView, type View } from '../lib/viewCurrency';

/** The dashboard figures from one month to another (shared with the Dashboard's cache). */
const useDashboard = (from: string, to: string, view: View) =>
  useQuery({
    queryKey: ['dashboard', from, to, view],
    queryFn: () => api.get<Dashboard>(withView(`/dashboard?from=${from}&to=${to}`, view)),
    placeholderData: keepPreviousData,
  });

/**
 * Spending: one month against its plan — where the income went, the 50 / 30 / 20 buckets, each
 * category with its limit — and against the months before it: each category and person beside
 * a usual month, and the savings rate and the buckets' shares month by month, the open month
 * marked (a click on another month opens it).
 */
export function SpendingPage() {
  const [params, setParams] = useSearchParams();
  const month = isMonth(params.get('month')) ? params.get('month')! : localMonth();
  const me = useMe();
  const queryClient = useQueryClient();
  const [editTargets, setEditTargets] = useState(false);
  const [view] = useViewCurrency();

  const summary = useQuery({
    queryKey: ['budget', month, view],
    queryFn: () => api.get<MonthSummary>(withView(`/budget/${month}`, view)),
  });
  const copy = useMutation({
    mutationFn: () => api.post<MonthSummary>(`/budget/${month}/copy-previous`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['budget', month] }),
  });
  // the year before the month and the month itself: the lines and what is usual
  const span = useDashboard(shiftMonth(month, -12), month, view);
  const one = useDashboard(month, month, view);
  // only once both are this month's in this currency (not the last ones kept while loading)
  const thisOne = one.data && !one.isPlaceholderData ? one.data : null;
  const usual =
    span.data && !span.isPlaceholderData && thisOne ? usualBefore(span.data, thisOne) : null;
  const year = span.data && { ...span.data, months: span.data.months.slice(-12) };
  const open = (m: string) => setParams({ month: m }, { replace: true });
  const s = summary.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthNav month={month} onChange={open} />
        <div className="flex flex-wrap items-center gap-4">
          <Link
            to={`/transactions?month=${month}`}
            className="text-sm font-medium text-indigo-600 hover:underline"
          >
            This month’s transactions
          </Link>
          <Link
            to={`/spending/entry?month=${month}`}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <PencilLine size={16} aria-hidden /> Quick entry
          </Link>
        </div>
      </div>

      <FormError error={summary.error} />
      {summary.isPending && <p className="text-sm text-slate-500">Loading…</p>}

      {s && (
        <>
          {s.unconverted.length > 0 && (
            <Card className="border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40">
              <p className="flex items-start gap-2 text-sm text-amber-800 dark:text-amber-300">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
                <span>
                  {s.unconverted.map((u) => formatMoney(u.amount, u.currency)).join(' and ')} could
                  not be converted to {s.currency} — there is no exchange rate for this or an
                  earlier month. These amounts are left out of the totals.{' '}
                  <Link to="/settings" className="font-medium underline">
                    Add a rate in Settings
                  </Link>
                  .
                </span>
              </p>
            </Card>
          )}
          <div className="grid gap-4 lg:grid-cols-3">
            <SummaryCards s={s} />
            <div className="flex flex-col gap-4 lg:col-span-2">
              <BucketBars
                s={s}
                actions={
                  <Button variant="ghost" onClick={() => setEditTargets(true)}>
                    <SlidersHorizontal size={16} aria-hidden /> Edit targets
                  </Button>
                }
              />
              {thisOne && <WhoSpent one={thisOne} usual={usual} className="flex-1" />}
            </div>
          </div>
          <FormError error={copy.error} />
          <CategoryLimits
            s={s}
            usual={usual?.categories}
            actions={
              s.limitsEditable && (
                <Button variant="ghost" disabled={copy.isPending} onClick={() => copy.mutate()}>
                  <Copy size={16} aria-hidden /> Copy last month’s limits
                </Button>
              )
            }
          />
        </>
      )}

      {year && year.months.some((m) => m.netIncome !== 0 || m.spent !== 0) && (
        <section aria-labelledby="by-month" className="space-y-3">
          <header className="flex flex-wrap items-baseline justify-between gap-x-3 pt-1">
            <h2 id="by-month" className="text-lg font-semibold tracking-tight">
              Month by month
            </h2>
            <p className="text-xs text-slate-500">
              The year to {monthTitle(month)} · choose a month on a line to open it
            </p>
          </header>
          <div
            className={
              span.isPlaceholderData
                ? 'grid gap-4 opacity-60 transition-opacity lg:grid-cols-2'
                : 'grid gap-4 lg:grid-cols-2'
            }
          >
            <SavingsRateChart d={year} selected={month} onPick={open} />
            <ShareChart d={year} selected={month} onPick={open} />
          </div>
        </section>
      )}

      {editTargets && me.data && (
        <Modal title="Bucket targets" onClose={() => setEditTargets(false)}>
          <TargetsForm family={me.data.family} onDone={() => setEditTargets(false)} />
        </Modal>
      )}
    </div>
  );
}
