import clsx from 'clsx';
import { Card } from '../ui/Card';
import { gainClass, signed, type Holding } from '../../lib/investments';
import { formatMoney } from '../../lib/money';
import { formatPercent } from '../../lib/percent';
import { useRemembered } from '../../lib/remember';
import {
  ACCOUNT,
  CAP,
  SECTOR,
  allocation,
  contributors,
  dayMovers,
  ranked,
  type RankedHolding,
} from '../../lib/portfolio';
import { AllocationDonut } from './AllocationDonut';

const dayLabel = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** A Console-style overview: what weighs most, what moved most, and the value over time. */
export function PortfolioOverview({
  holdings,
  currency,
  onOpen,
}: {
  holdings: Holding[];
  currency: string;
  onOpen: (id: string) => void;
}) {
  const top = ranked(holdings, currency).slice(0, 10);
  const overall = contributors(holdings, 5);
  const day = dayMovers(holdings, 5);
  // Overall or the day, remembered on this browser (Overall while there is no day to show).
  const [span, setSpan] = useRemembered('pb-contributors', ['overall', 'day'] as const, 'overall');
  const hasDay = day.performers.length + day.decliners.length > 0;
  const shown = hasDay && span === 'day' ? day : null;
  const performers = shown
    ? shown.performers
    : overall.performers.map((r) => ({ ...r, changeBp: r.holding.returnBp }));
  const decliners = shown
    ? shown.decliners
    : overall.decliners.map((r) => ({ ...r, changeBp: r.holding.returnBp }));
  // A one-slice donut says nothing: only splits with at least two groups are drawn.
  const donuts = [ACCOUNT, SECTOR, CAP].filter((g) => allocation(holdings, g).length >= 2);
  // one split at a time, the choice remembered on this browser
  const [split, setSplit] = useRemembered(
    'pb-spread',
    [ACCOUNT.title, SECTOR.title, CAP.title] as const,
    ACCOUNT.title,
  );
  const spread = donuts.find((g) => g.title === split) ?? donuts[0];
  return (
    <div className="space-y-5">
      <div className={clsx('grid gap-5', spread && 'lg:grid-cols-3')}>
        {spread && (
          <AllocationDonut
            key={spread.title}
            holdings={holdings}
            grouping={spread}
            currency={currency}
            subtitle={spread === CAP ? 'Shares only, by SEBI size group' : undefined}
            controls={
              donuts.length > 1 && (
                <div
                  role="group"
                  aria-label="Spread by"
                  className="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs dark:border-slate-700"
                >
                  {donuts.map((g) => (
                    <button
                      key={g.title}
                      type="button"
                      aria-pressed={g === spread}
                      onClick={() => setSplit(g.title)}
                      className={clsx(
                        'rounded-md px-2.5 py-1',
                        g === spread
                          ? 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-white'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
                      )}
                    >
                      {g.title}
                    </button>
                  ))}
                </div>
              )
            }
          />
        )}
        <Card title="Biggest holdings" className={clsx(spread && 'lg:col-span-2')}>
          {top.length === 0 && (
            <p className="text-sm text-slate-500">
              Nothing to compare yet in {currency} (add an exchange rate or a trade).
            </p>
          )}
          <ol className="-my-1 divide-y divide-slate-100 empty:hidden dark:divide-slate-800">
            {top.map((r) => (
              <li key={r.holding.id} className="flex items-center gap-3 py-2">
                <span
                  aria-hidden
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-sm font-semibold text-amber-700 dark:text-amber-300"
                >
                  {(r.holding.symbol ?? r.holding.name).charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <button
                    type="button"
                    className="block max-w-full truncate text-left text-sm font-medium hover:underline"
                    onClick={() => onOpen(r.holding.id)}
                  >
                    {r.holding.name}
                  </button>
                  <span
                    aria-hidden
                    className="mt-1 block h-1 rounded-full bg-slate-100 dark:bg-slate-800"
                  >
                    <span
                      className="block h-full rounded-full bg-linear-to-r from-amber-500 to-orange-400"
                      style={{
                        width: `${(top[0]!.weightBp ?? 0) > 0 ? ((r.weightBp ?? 0) / top[0]!.weightBp!) * 100 : 0}%`,
                      }}
                    />
                  </span>
                </span>
                <span className="shrink-0 text-right text-sm tabular-nums">
                  {formatMoney(r.value, currency)}
                  <span className="block text-xs text-slate-500">{formatPercent(r.weightBp)}</span>
                </span>
                {(() => {
                  // in the summary currency, as the value beside it (exchange rates included)
                  const bp = r.cost > 0 ? Math.round(((r.value - r.cost) * 10_000) / r.cost) : null;
                  return (
                    <span
                      className={clsx(
                        'w-16 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-medium tabular-nums',
                        bp === null
                          ? 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                          : bp >= 0
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
                      )}
                    >
                      {bp === null ? '—' : `${bp > 0 ? '+' : ''}${formatPercent(bp)}`}
                    </span>
                  );
                })()}
              </li>
            ))}
          </ol>
        </Card>
      </div>
      <div>
        <Card title="Contributors to returns">
          {hasDay && (
            <div
              role="group"
              aria-label="Contributors over"
              className="mb-3 inline-flex rounded-lg border border-slate-200 p-0.5 text-sm dark:border-slate-700"
            >
              {(
                [
                  ['overall', 'Overall'],
                  ['day', `Day · ${dayLabel(day.date ?? '')}`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={(shown ? 'day' : 'overall') === key}
                  onClick={() => setSpan(key)}
                  className={clsx(
                    'rounded-md px-3 py-1',
                    (shown ? 'day' : 'overall') === key
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <Contributors
              title={shown ? 'Top performers of the day' : 'Top performers'}
              list={performers}
              currency={currency}
              onOpen={onOpen}
            />
            <Contributors
              title={shown ? 'Top decliners of the day' : 'Top decliners'}
              list={decliners}
              currency={currency}
              onOpen={onOpen}
            />
          </div>
        </Card>
      </div>
    </div>
  );
}

function Contributors({
  title,
  list,
  currency,
  onOpen,
}: {
  title: string;
  list: (RankedHolding & { pnl: number; changeBp: number | null })[];
  currency: string;
  onOpen: (id: string) => void;
}) {
  return (
    <section aria-label={title}>
      <h3 className="mb-2 text-sm font-medium text-slate-500">{title}</h3>
      {list.length === 0 ? (
        <p className="text-sm text-slate-500">None</p>
      ) : (
        <ol className="space-y-2 text-sm">
          {list.map((r) => (
            <li key={r.holding.id} className="flex items-baseline justify-between gap-3">
              <button
                type="button"
                className="min-w-0 truncate text-left hover:underline"
                onClick={() => onOpen(r.holding.id)}
              >
                {r.holding.name}
              </button>
              <span className={clsx('shrink-0 text-right tabular-nums', gainClass(r.pnl))}>
                {signed(r.pnl, currency)}
                <span className="block text-xs">
                  {r.changeBp === null ? '' : formatPercent(r.changeBp)}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
