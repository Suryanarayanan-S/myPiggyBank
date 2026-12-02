import { useEffect, useId, useRef, useState } from 'react';
import clsx from 'clsx';
import { ArrowDownRight, ArrowUpRight, ChevronDown, Upload } from 'lucide-react';
import { Gauge } from '../charts/Ring';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { gainClass, signed, type Holding } from '../../lib/investments';
import { formatMoney } from '../../lib/money';
import { formatPercent } from '../../lib/percent';
import { dayMovers } from '../../lib/portfolio';

/**
 * One button for the ways holdings come in, each opening its own import: a disclosure that
 * focuses its first choice when opened and gives the focus back to the button when closed with
 * Escape; it closes when the focus or a click goes elsewhere.
 */
export function ImportMenu({ items }: { items: { label: string; onSelect: () => void }[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useId();
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLButtonElement>('[data-choice]')?.focus();
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);
  return (
    <div
      ref={box}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          setOpen(false);
          button.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (open && !box.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <Button
        ref={button}
        variant="secondary"
        aria-expanded={open}
        aria-controls={list}
        onClick={() => setOpen((o) => !o)}
      >
        <Upload size={16} aria-hidden /> Import
        <ChevronDown
          size={14}
          className={clsx('transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </Button>
      {open && (
        <ul
          id={list}
          className="absolute right-0 z-20 mt-1 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {items.map((i) => (
            <li key={i.label}>
              <button
                type="button"
                data-choice
                className="block w-full px-4 py-2 text-left text-sm hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none dark:hover:bg-slate-800 dark:focus-visible:bg-slate-800"
                onClick={() => {
                  setOpen(false);
                  i.onSelect();
                }}
              >
                {i.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One figure of the Returns card, with its label and a line under it. */
function Row({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: number;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="text-right">
        <span
          className={clsx(
            'block font-semibold tabular-nums',
            tone !== undefined && gainClass(tone),
          )}
        >
          {value}
        </span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
    </div>
  );
}

/**
 * What the holdings earned: a gauge of the yearly return (XIRR, when the trades' real dates are
 * known; else the gain on what is held), and what was put in, the gain and the payouts.
 */
export function ReturnsCard({
  summary: s,
  xirr,
  xirrNote,
  split,
}: {
  summary: {
    currency: string;
    value: number;
    invested: number;
    unrealised: number;
    realised: number;
    dividends: number;
  };
  xirr: { rate: number; since: string } | null;
  /** when the XIRR is counted from, and what it leaves out */
  xirrNote: string | null;
  split: { profit: number; loss: number };
}) {
  const gainBp = s.invested > 0 ? Math.round((s.unrealised * 10_000) / s.invested) : null;
  // the gauge is full at 25 % a year (or a 100 % gain)
  const fraction = xirr ? xirr.rate / 0.25 : gainBp !== null ? gainBp / 10_000 : 0;
  const shown = xirr ? Math.round(xirr.rate * 10_000) : gainBp;
  return (
    <Card title="Returns">
      <div className="flex items-center gap-4">
        <Gauge fraction={Math.min(1, Math.max(0, fraction))} size={84}>
          <span
            className={clsx('text-sm font-semibold tabular-nums', gainClass(shown ?? 0))}
            aria-hidden
          >
            {shown === null
              ? '—'
              : `${shown > 0 ? '+' : shown < 0 ? '−' : ''}${(Math.abs(shown) / 100).toFixed(Math.abs(shown) >= 1000 ? 0 : 1)} %`}
          </span>
        </Gauge>
        <div className="min-w-0 text-sm">
          {xirr ? (
            <section aria-label="XIRR">
              <p className="font-medium">XIRR</p>
              <p className={clsx('font-semibold tabular-nums', gainClass(xirr.rate))}>
                {`${xirr.rate >= 0 ? '+' : ''}${formatPercent(Math.round(xirr.rate * 10_000))}`}
              </p>
              <p className="text-xs text-slate-500">{xirrNote}</p>
            </section>
          ) : (
            <p className="text-slate-500">
              Gain on what you hold
              <span className="block text-xs">a yearly return (XIRR) needs the tradebook</span>
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        <section aria-label="Value">
          <Row label="Value" value={formatMoney(s.value, s.currency)} />
        </section>
        <section aria-label="Invested">
          <Row label="Invested" value={formatMoney(s.invested, s.currency)} />
        </section>
        <section aria-label="Gain / loss">
          <Row
            label="Gain / loss"
            value={signed(s.unrealised, s.currency)}
            hint={[
              gainBp === null ? null : formatPercent(gainBp),
              `${split.profit} in profit · ${split.loss} in loss`,
            ]
              .filter(Boolean)
              .join(' · ')}
            tone={s.unrealised}
          />
        </section>
        <section aria-label="Dividends & interest">
          <Row
            label="Dividends & interest"
            value={formatMoney(s.dividends, s.currency)}
            hint={`profit booked on sales: ${signed(s.realised, s.currency)}`}
          />
        </section>
      </div>
    </Card>
  );
}

const shortDay = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** The latest market day: what rose most and what fell most. Hidden without a day's prices. */
export function TodayCard({
  holdings,
  currency,
  onOpen,
}: {
  holdings: Holding[];
  /** the summary currency the money moves are in */
  currency: string;
  onOpen: (id: string) => void;
}) {
  const day = dayMovers(holdings, 1);
  const up = day.performers[0];
  const down = day.decliners[0];
  if (!day.date || (!up && !down)) return null;
  const row = (r: NonNullable<typeof up>, rise: boolean) => {
    const Icon = rise ? ArrowUpRight : ArrowDownRight;
    return (
      <li className="flex items-center gap-3 py-1.5">
        <span
          aria-hidden
          className={clsx(
            'flex size-8 shrink-0 items-center justify-center rounded-lg',
            rise
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
          )}
        >
          <Icon size={16} />
        </span>
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:underline"
          onClick={() => onOpen(r.holding.id)}
        >
          {r.holding.symbol ?? r.holding.name}
        </button>
        <span className={clsx('text-right text-sm tabular-nums', gainClass(r.pnl))}>
          {`${r.changeBp > 0 ? '+' : ''}${formatPercent(r.changeBp)}`}
          <span className="block text-xs">{signed(r.pnl, currency)}</span>
        </span>
      </li>
    );
  };
  return (
    <Card title={`Day · ${shortDay(day.date)}`}>
      <ul className="-my-1.5 divide-y divide-slate-100 dark:divide-slate-800">
        {up && row(up, true)}
        {down && row(down, false)}
      </ul>
    </Card>
  );
}
