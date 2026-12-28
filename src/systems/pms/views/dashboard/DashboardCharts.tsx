// Small HTML bar charts: no chart library, so the dashboard stays light.
// Series colors are a colour-blind-checked pair (blue, orange).
import React from 'react';

const BLUE = 'bg-[#2a78d6] dark:bg-[#3987e5]';
const ORANGE = 'bg-[#eb6834] dark:bg-[#d95926]';
const num = (v: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(v);
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const width = (v: number, max: number) => ({ width: `${max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0}%` });

const Empty = ({ text }: { text: string }) => <p className="py-8 text-center text-sm text-muted-foreground">{text}</p>;

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="mb-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
      {items.map(([label, color]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className={`size-2.5 rounded-sm ${color}`} />
          {label}
        </span>
      ))}
    </div>
  );
}

/** Metres of pipe laid per entry date, for the 30 days ending at the last entry (empty days stay empty). */
export function DailyChart({ daily }: { daily: { day: string; metres: number }[] }) {
  if (!daily.length) return <Empty text="No entries yet" />;
  const byDay = new Map(daily.map((d) => [d.day, d.metres]));
  const end = Date.parse(`${daily[daily.length - 1].day}T00:00:00Z`);
  const days = Array.from({ length: 30 }, (_, i) => {
    const day = new Date(end - (29 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day, metres: byDay.get(day) ?? 0 };
  });
  const max = Math.max(...days.map((d) => d.metres), 1);
  return (
    <div>
      <p className="mb-2 text-xs text-muted-foreground">Highest day: {num(max)} m</p>
      <div className="flex h-40 items-end gap-0.5 border-b">
        {days.map((d, i) => (
          <div key={d.day} tabIndex={0} aria-label={`${shortDay(d.day)}: ${num(d.metres)} metres`} className="group relative flex h-full flex-1 items-end">
            <div className={`w-full rounded-t ${BLUE} group-hover:opacity-70`} style={{ height: `${(d.metres / max) * 100}%` }} />
            <span className={`pointer-events-none absolute -top-1 z-10 hidden whitespace-nowrap rounded border bg-popover px-2 py-1 text-xs shadow-sm group-hover:block group-focus:block ${i > 20 ? 'right-0' : 'left-0'}`}>
              {shortDay(d.day)}: <b>{num(d.metres)} m</b>
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{shortDay(days[0].day)}</span>
        <span>{shortDay(days[14].day)}</span>
        <span>{shortDay(days[29].day)}</span>
      </div>
    </div>
  );
}

/** One row per category. With a `total` the grey track shows its size and the bar how much of it is done. */
export function ProgressBars({ rows }: { rows: { name: string; done: number; total: number }[] }) {
  if (!rows.length) return <Empty text="No design or entries yet" />;
  const max = Math.max(...rows.map((r) => Math.max(r.done, r.total)));
  return (
    <div>
      <Legend items={[['Pipe laid', BLUE], ['Remaining design', 'bg-muted border']]} />
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.name} className="flex items-center gap-2 text-xs" title={`${r.name}: ${num(r.done)} of ${num(r.total)} m`}>
            <span className="w-24 shrink-0 truncate">{r.name}</span>
            <div className="h-4 flex-1">
              <div className="h-full rounded-r bg-muted" style={width(Math.max(r.done, r.total), max)}>
                <div className={`h-full rounded-r ${BLUE}`} style={width(r.done, Math.max(r.done, r.total))} />
              </div>
            </div>
            <span className="w-28 shrink-0 text-right tabular-nums">{num(r.done)} / {num(r.total)} m</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Two values side by side per category, on one shared scale. */
export function PairBars({ rows, labels, format }: { rows: { name: string; a: number; b: number }[]; labels: [string, string]; format: (v: number) => string }) {
  const max = Math.max(0, ...rows.flatMap((r) => [r.a, r.b]));
  if (max <= 0) return <Empty text="Nothing to show yet" />;
  return (
    <div>
      <Legend items={[[labels[0], BLUE], [labels[1], ORANGE]]} />
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.name} className="flex items-center gap-2 text-xs">
            <span className="w-24 shrink-0 truncate" title={r.name}>{r.name}</span>
            <div className="flex-1 space-y-0.5">
              {([[r.a, BLUE, labels[0]], [r.b, ORANGE, labels[1]]] as const).map(([v, color, label]) => (
                <div key={label} className="flex items-center gap-2" title={`${r.name}, ${label}: ${format(v)}`}>
                  <div className="h-2.5 flex-1">
                    <div className={`h-full rounded-r ${color}`} style={width(v, max)} />
                  </div>
                  <span className="w-20 shrink-0 text-right tabular-nums">{format(v)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CountBars({ rows }: { rows: { name: string; count: number }[] }) {
  if (!rows.length) return <Empty text="No indents yet" />;
  const max = Math.max(...rows.map((r) => r.count));
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.name} className="flex items-center gap-2 text-xs" title={`${r.name}: ${r.count}`}>
          <span className="w-32 shrink-0 truncate">{r.name}</span>
          <div className="h-4 flex-1">
            <div className={`h-full rounded-r ${BLUE}`} style={width(r.count, max)} />
          </div>
          <span className="w-8 shrink-0 text-right tabular-nums">{r.count}</span>
        </div>
      ))}
    </div>
  );
}
