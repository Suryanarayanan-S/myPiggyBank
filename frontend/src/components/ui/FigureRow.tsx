import clsx from 'clsx';
import { gainClass } from '../../lib/investments';

/** One figure of a summary card: its label, the figure (green or red by `tone`) and a line under it. */
export function FigureRow({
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
