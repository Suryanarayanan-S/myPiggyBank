import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router';
import clsx from 'clsx';
import { Coins, Gem, Pencil, Plus } from 'lucide-react';
import { GoldForm, useGoldRefresh } from '../components/gold/GoldForm';
import { FigureRow } from '../components/ui/FigureRow';
import { ValueChart } from '../components/charts/ValueChart';
import { useInvestmentHistory, useRange } from '../lib/history';

import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { FormError } from '../components/ui/Field';
import { Modal } from '../components/ui/Modal';
import { api } from '../lib/api';
import { dayLabel } from '../lib/deposits';
import { PURITY, formatGrams, useGold, type GoldItem } from '../lib/gold';
import { signed } from '../lib/investments';
import { formatMoney } from '../lib/money';
import { localDay } from '../lib/months';
import { useMembers } from '../lib/queries';

const inr = (paise: number) => formatMoney(paise, 'INR');

/** Physical gold (jewellery, coins, bars) by weight, valued each day from the IBJA rate. */
export function GoldPage() {
  const q = useGold();
  const [range, setRange] = useRange();
  const history = useInvestmentHistory(range).data;
  const members = useMembers();
  const refresh = useGoldRefresh();
  const [dialog, setDialog] = useState<{ item?: GoldItem } | null>(null);
  const gone = useMutation({
    mutationFn: (g: GoldItem) => api.put(`/gold/${g.id}`, { closedAt: localDay() }),
    onSuccess: refresh,
  });
  const data = q.data;
  const s = data?.summary;
  const held = data?.items.filter((g) => g.status === 'held') ?? [];
  const closed = data?.items.filter((g) => g.status === 'closed') ?? [];
  const owner = (id: string | null) =>
    id ? (members.data?.find((m) => m.id === id)?.name ?? 'Shared') : 'Shared';
  const paid = held.reduce((t, g) => t + (g.boughtFor ?? 0), 0);
  const allPriced = held.every((g) => g.boughtFor !== null);
  const priced = held.filter((g) => g.gain !== null);
  const gain = priced.reduce((t, g) => t + g.gain!, 0);
  const rate = data?.rate;
  const showChart = !!s && history?.currency === s.currency && !!history.parts.gold;
  const showCard = !!s && !!rate && held.length > 0;
  const rateBox = rate && (
    <div className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
      <p className="font-medium text-amber-800 dark:text-amber-300">
        IBJA rate · {dayLabel(rate.date)}
      </p>
      <p className="mt-0.5 flex justify-between gap-3 tabular-nums">
        <span>24K {inr(Math.round(rate.perGram24k * 100))} a gram</span>
        <span>22K {inr(Math.round(rate.perGram24k * 91.6))}</span>
      </p>
      {rate.stale && (
        <p className="mt-1 text-amber-800 dark:text-amber-300">
          This rate is out of date: the daily prices (and with them the gold rate) seem to be
          switched off under Market.
        </p>
      )}
    </div>
  );

  const row = (g: GoldItem) => (
    <li key={g.id}>
      <Card className={clsx('flex h-full flex-col !p-4', g.status === 'closed' && 'opacity-80')}>
        <div className="flex items-start gap-3">
          <span
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-amber-300 to-amber-500 text-amber-950 shadow-sm shadow-amber-500/30"
          >
            <Gem size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{g.name}</p>
            <p className="text-xs text-slate-500">{owner(g.ownerMemberId)}</p>
          </div>
          {g.value !== null && (
            <p className="shrink-0 text-right tabular-nums">
              <span className="block text-xs text-slate-500">Worth today </span>
              <span className="block text-lg font-semibold tracking-tight">{inr(g.value)}</span>
            </p>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-800 tabular-nums dark:text-amber-300">
            {formatGrams(g.grams)}
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {PURITY[g.purity]}
          </span>
          {g.gain !== null && (
            <span
              className={clsx(
                'ml-auto rounded-full px-2 py-0.5 font-medium tabular-nums',
                g.gain > 0
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                  : g.gain < 0
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
              )}
            >
              {signed(g.gain, 'INR')} since bought
            </span>
          )}
        </div>
        {(g.boughtOn || g.boughtFor !== null) && (
          <p className="mt-2 text-xs text-slate-500">
            Bought{g.boughtOn && ` ${dayLabel(g.boughtOn)}`}
            {g.boughtFor !== null && ` for ${inr(g.boughtFor)}`}
          </p>
        )}
        {g.closedAt && (
          <p className="mt-1 text-xs text-slate-500">No longer held since {dayLabel(g.closedAt)}</p>
        )}
        <div className="mt-auto flex flex-wrap justify-end gap-2 pt-3">
          {g.status === 'held' && (
            <Button
              variant="ghost"
              aria-label={`No longer have it: ${g.name}`}
              onClick={() =>
                window.confirm(`Mark “${g.name}” as sold or given away? It stops counting.`) &&
                gone.mutate(g)
              }
            >
              No longer have it
            </Button>
          )}
          <Button
            variant="ghost"
            aria-label={`Edit ${g.name}`}
            onClick={() => setDialog({ item: g })}
          >
            <Pencil size={16} aria-hidden />
          </Button>
        </div>
      </Card>
    </li>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Gold</h1>
          <p className="text-sm text-slate-500">
            Jewellery, coins and bars by weight, valued each day from the IBJA rate. Gold ETFs and
            bonds are under Market.
          </p>
        </div>
        <Button onClick={() => setDialog({})}>
          <Plus size={16} aria-hidden /> Add gold
        </Button>
      </div>
      <FormError error={q.error ?? gone.error} />
      {data && !data.rate && (
        <p className="text-sm text-amber-800 dark:text-amber-300">
          No gold rate yet: it comes with the daily prices — switch on “Daily closing prices from
          NSE” under{' '}
          <Link to="/investments/market" className="font-medium underline">
            Market
          </Link>
          .
        </p>
      )}
      {rateBox && !showCard && <div className="max-w-md">{rateBox}</div>}
      {(showChart || showCard) && s && (
        <div className={clsx('grid gap-4', showChart && showCard && 'lg:grid-cols-3')}>
          {showChart && (
            <ValueChart
              className={showCard ? 'lg:col-span-2' : undefined}
              title="Gold"
              points={history.days.map((date, k) => ({ date, value: history.parts.gold![k]! }))}
              currency={s.currency}
              range={range}
              onRange={setRange}
              note="What is held on each day at that day’s IBJA rate (estimated from GOLDBEES before IBJA’s first day)."
            />
          )}
          {showCard && (
            <Card title="Held" className={clsx('flex flex-col', !showChart && 'lg:max-w-md')}>
              <div className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-amber-300 to-amber-500 text-amber-950 shadow-md shadow-amber-500/30"
                >
                  <Coins size={22} />
                </span>
                <p>
                  <span className="block text-2xl font-semibold tracking-tight tabular-nums">
                    {formatGrams(s.grams)}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {held.length} piece{held.length === 1 ? '' : 's'}
                  </span>
                </p>
              </div>
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                <FigureRow label="Worth today" value={formatMoney(s.value, s.currency)} />
                {paid > 0 && (
                  <FigureRow
                    label="Paid, in ₹"
                    value={inr(paid)}
                    hint={allPriced ? undefined : 'for the pieces with a price'}
                  />
                )}
                {priced.length > 0 && (
                  <FigureRow
                    label="Gain since bought"
                    value={signed(gain, 'INR')}
                    hint={allPriced ? undefined : 'on the pieces with a price'}
                    tone={gain}
                  />
                )}
              </div>
              <div className="mt-auto pt-3">{rateBox}</div>
            </Card>
          )}
        </div>
      )}
      {s && s.unconverted.length > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Not in the totals (no exchange rate to {s.currency}):{' '}
          {s.unconverted.map((u) => formatMoney(u.amount, u.currency)).join(', ')}
        </p>
      )}
      {data && data.items.length === 0 && (
        <Card>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No gold yet. Add a piece with its weight and purity: its value is worked out each day.
          </p>
        </Card>
      )}
      {held.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{held.map(row)}</ul>
      )}
      {closed.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
            No longer held
          </h2>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{closed.map(row)}</ul>
        </section>
      )}
      {dialog && (
        <Modal title={dialog.item ? 'Edit gold' : 'Add gold'} onClose={() => setDialog(null)}>
          <GoldForm item={dialog.item} onDone={() => setDialog(null)} />
        </Modal>
      )}
    </div>
  );
}
