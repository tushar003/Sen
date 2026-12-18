import { useSearchParams } from 'react-router';
import { addMonths, monthKey, monthLabel } from '../domain/dates';
import { expensesInMonth, monthTotal, nonSpendingTotals, totalsByCategory, totalsByPerson } from '../domain/ledger';
import { formatINR } from '../domain/money';
import type { MonthKey } from '../domain/types';
import { useHousehold } from '../state/appContext';
import { categoryName, memberColor, memberName } from '../ui/helpers';
import { BackIcon, NextIcon } from '../ui/icons';
import { Segmented } from '../ui/Segmented';

type View = 'cat' | 'person';

interface BarRow {
  id: string;
  name: string;
  total: number;
  color: string;
}

export function Report() {
  const { state, today } = useHousehold();
  const { household: h, entries } = state;
  const [params, setParams] = useSearchParams();
  const thisMonth = monthKey(today());

  const rawMonth = params.get('m') ?? '';
  const month: MonthKey = /^\d{4}-\d{2}$/.test(rawMonth) && rawMonth <= thisMonth ? rawMonth : thisMonth;
  const view: View = params.get('view') === 'person' ? 'person' : 'cat';
  const rawWho = params.get('who');
  const who = rawWho && h.members.some((m) => m.id === rawWho) ? rawWho : 'all';
  const memberId = who === 'all' ? undefined : who;

  const update = (next: Partial<{ m: string; view: View; who: string }>) => {
    const p = { m: month, view, who, ...next };
    setParams({ ...(p.m !== thisMonth ? { m: p.m } : {}), ...(p.view !== 'cat' ? { view: p.view } : {}), ...(p.who !== 'all' ? { who: p.who } : {}) }, { replace: true });
  };

  const total = monthTotal(entries, month, memberId);
  const count = expensesInMonth(entries, month, memberId).length;

  let rows: BarRow[];
  if (view === 'cat') {
    rows = totalsByCategory(entries, month, memberId).map((t) => ({ id: t.id, name: categoryName(h, t.id), total: t.total, color: 'var(--acc)' }));
  } else {
    const byPerson = new Map(totalsByPerson(entries, month).map((t) => [t.id, t.total]));
    rows = h.members
      .filter((m) => !memberId || m.id === memberId)
      .map((m) => ({ id: m.id, name: m.name, total: byPerson.get(m.id) ?? 0, color: memberColor(h, m.id) }))
      .sort((a, b) => b.total - a.total);
  }
  const max = rows.length ? Math.max(...rows.map((r) => r.total)) : 0;
  const other = nonSpendingTotals(entries, month, memberId);
  const atNow = month >= thisMonth;

  return (
    <main className="page">
      <div className="row between">
        <button type="button" className="icon" aria-label="Previous month" onClick={() => update({ m: addMonths(month, -1) })}>
          <BackIcon />
        </button>
        <h1 style={{ fontSize: 22 }}>{monthLabel(month)}</h1>
        <button type="button" className="icon" aria-label="Next month" disabled={atNow} onClick={() => update({ m: addMonths(month, 1) })}>
          <NextIcon />
        </button>
      </div>

      <Segmented<View> label="Group spending" value={view} onChange={(v) => update({ view: v })} options={[['cat', 'By category'], ['person', 'By person']]} />
      <Segmented
        label="Whose spending"
        variant="chips"
        value={who}
        onChange={(v) => update({ who: v })}
        options={[['all', 'Everyone'], ...h.members.map((m) => [m.id, m.name] as const)]}
      />

      <section className="card" style={{ gap: 4 }}>
        <div className="lbl">{memberId ? memberName(h, memberId) : 'Everyone'} · spent</div>
        <div className="big num">{formatINR(total)}</div>
        <div className="muted small">
          {count} {count === 1 ? 'expense' : 'expenses'}
        </div>
      </section>

      <section className="card" style={{ gap: 14 }} aria-label={view === 'cat' ? 'Spending by category' : 'Spending by person'}>
        {total ? (
          rows.map((r) => (
            <div className="bar-row" key={r.id}>
              <div className="row between small">
                <b style={{ fontWeight: 600 }}>{r.name}</b>
                <span className="num">
                  <b>{formatINR(r.total)}</b> <span className="muted">· {Math.round((r.total / total) * 100)}%</span>
                </span>
              </div>
              <div className="bar" aria-hidden="true" style={{ width: `${max ? (r.total / max) * 100 : 0}%`, background: r.color }} />
            </div>
          ))
        ) : (
          <p className="muted center" style={{ padding: '18px 0' }}>
            No spending this month.
          </p>
        )}
      </section>

      <section className="card">
        <b style={{ fontSize: 15 }}>Not counted as spending</b>
        {(
          [
            ['ATM withdrawals (moved to cash)', other.atm],
            ['Credit card bills paid', other.cardBills],
            ['Money between members', other.memberTransfers],
          ] as const
        ).map(([label, amount]) => (
          <div className="row between small muted" key={label}>
            <span>{label}</span>
            <span className="num">{formatINR(amount)}</span>
          </div>
        ))}
      </section>
    </main>
  );
}
