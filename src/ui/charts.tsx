import { formatCompactINR } from '../domain/money';
import type { Paise } from '../domain/types';

export interface BarDatum {
  key: string;
  /** Under the bar; may be empty so labels don't crowd. */
  label: string;
  /** What a screen reader says for the bar. */
  description: string;
  everyday: Paise;
  reserved: Paise;
}

/**
 * Stacked bars, one button each: everyday spending solid, reserved spending a
 * lighter segment on top, and a dashed line at the everyday average. Tapping a
 * bar selects it; the others dim while one is selected.
 */
export function BarChart({
  label,
  data,
  selected,
  onSelect,
  average,
}: {
  label: string;
  data: readonly BarDatum[];
  selected: string | null;
  onSelect: (key: string) => void;
  average: Paise;
}) {
  const max = Math.max(1, ...data.map((d) => d.everyday + d.reserved));
  const pct = (p: Paise) => `${(p / max) * 100}%`;
  return (
    <div className="chart">
      <div className="chart-plot">
        <span className="chart-max num" aria-hidden="true">
          {formatCompactINR(max === 1 ? 0 : max)}
        </span>
        {average > 0 && (
          <>
            {/* The label sits in the strip above the bars, so it never covers one. */}
            <span className="chart-avg-label num" aria-hidden="true">
              - - avg {formatCompactINR(average)}
            </span>
            <div className="chart-avg" style={{ bottom: pct(average) }} aria-hidden="true" />
          </>
        )}
        <div className="chart-bars" role="group" aria-label={label}>
          {data.map((d) => (
            <button
              key={d.key}
              type="button"
              className={`chart-col ${selected && selected !== d.key ? 'dim' : ''}`}
              aria-pressed={selected === d.key}
              aria-label={d.description}
              onClick={() => onSelect(d.key)}
            >
              {d.reserved > 0 && <span className="bar-seg reserved" style={{ height: pct(d.reserved) }} />}
              {d.everyday > 0 && <span className={`bar-seg everyday ${d.reserved > 0 ? 'under' : ''}`} style={{ height: pct(d.everyday) }} />}
            </button>
          ))}
        </div>
      </div>
      <div className="chart-x" aria-hidden="true">
        {data.map((d) => (
          <span key={d.key} className={selected === d.key ? 'on' : ''}>
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export interface Slice {
  id: string;
  total: Paise;
  /** A CSS colour, e.g. var(--c1). */
  color: string;
}

const point = (cx: number, cy: number, r: number, turn: number) => {
  const a = turn * 2 * Math.PI - Math.PI / 2; // start at 12 o'clock, go clockwise
  return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
};

/** A pie of the given slices, clockwise from 12 o'clock, with a thin surface gap between slices. */
export function PieChart({ slices, size = 150, label }: { slices: readonly Slice[]; size?: number; label: string }) {
  const total = slices.reduce((t, s) => t + s.total, 0);
  const c = size / 2;
  const r = c - 1;
  if (total <= 0) return null;
  // Each slice's start and end, as fractions of a turn.
  const arcs = slices.map((s, i) => {
    const from = slices.slice(0, i).reduce((t, x) => t + x.total, 0) / total;
    return { ...s, from, to: from + s.total / total };
  });
  return (
    <svg className="pie" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      {slices.length === 1 ? (
        <circle cx={c} cy={c} r={r} fill={slices[0].color} />
      ) : (
        arcs.map((s) => (
          <path
            key={s.id}
            d={`M ${c} ${c} L ${point(c, c, r, s.from)} A ${r} ${r} 0 ${s.to - s.from > 0.5 ? 1 : 0} 1 ${point(c, c, r, s.to)} Z`}
            fill={s.color}
          />
        ))
      )}
    </svg>
  );
}
