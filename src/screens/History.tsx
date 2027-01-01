import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { addMonths, dateLabel, monthKey, monthLabel } from '../domain/dates';
import { filterEntries, groupByDay, type EntryFilter } from '../domain/ledger';
import { formatINR } from '../domain/money';
import type { MonthKey } from '../domain/types';
import { useHousehold } from '../state/appContext';
import { EntryRow } from '../ui/EntryRow';
import { walletName } from '../ui/helpers';
import { BackIcon, NextIcon } from '../ui/icons';

const ALL = '';
export const TIP_KEY = 'sen.tipHistory';

function readTip(): boolean {
  try {
    return localStorage.getItem(TIP_KEY) !== 'done';
  } catch {
    return true;
  }
}

/** /history: every entry of a month, grouped by day, filterable by wallet, person and category. */
export function History() {
  const { state, today, actions } = useHousehold();
  const { household: h, entries } = state;
  const [params, setParams] = useSearchParams();
  const todayDate = today();
  const thisMonth = monthKey(todayDate);

  const rawMonth = params.get('m') ?? '';
  const month: MonthKey = /^\d{4}-\d{2}$/.test(rawMonth) && rawMonth <= thisMonth ? rawMonth : thisMonth;
  const pick = (name: string, ids: string[]) => {
    const v = params.get(name);
    return v !== null && ids.includes(v) ? v : ALL;
  };
  const wallet = pick('wallet', h.wallets.map((w) => w.id));
  const member = pick('who', h.members.map((m) => m.id));
  const cat = pick('cat', h.categories.map((c) => c.id));

  const update = (next: Partial<Record<'m' | 'wallet' | 'who' | 'cat', string>>) => {
    const p = { m: month === thisMonth ? ALL : month, wallet, who: member, cat, ...next };
    if (p.m === thisMonth) p.m = ALL;
    setParams(Object.fromEntries(Object.entries(p).filter(([, v]) => v !== ALL)), { replace: true });
  };

  const filter: EntryFilter = {
    period: month,
    ...(wallet ? { wallet } : {}),
    ...(member ? { member } : {}),
    ...(cat ? { cat } : {}),
  };
  const shown = filterEntries(entries, filter);
  const days = groupByDay(shown);
  const spent = days.reduce((t, d) => t + d.spent, 0);
  const filtered = Boolean(wallet || member || cat);
  const hasPots = h.wallets.some((w) => w.kind === 'reserved');
  const [showTip, setShowTip] = useState(() => readTip());
  const dismissTip = () => {
    try {
      localStorage.setItem(TIP_KEY, 'done');
    } catch {
      // Private mode: the tip just comes back next time.
    }
    setShowTip(false);
  };

  return (
    <main className="page">
      <title>History · Sen</title>
      <h1>History</h1>
      <div className="row between">
        <button type="button" className="icon" aria-label="Previous month" onClick={() => update({ m: addMonths(month, -1) })}>
          <BackIcon />
        </button>
        <h2 style={{ margin: 0, fontSize: 21 }}>{monthLabel(month)}</h2>
        <button
          type="button"
          className="icon"
          aria-label="Next month"
          disabled={month >= thisMonth}
          onClick={() => update({ m: addMonths(month, 1) })}
        >
          <NextIcon />
        </button>
      </div>

      <div className="filters">
        <select aria-label="Person" value={member} onChange={(e) => update({ who: e.target.value })}>
          <option value={ALL}>Everyone</option>
          {h.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <select aria-label="Category" value={cat} onChange={(e) => update({ cat: e.target.value })}>
          <option value={ALL}>All categories</option>
          {h.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {hasPots && (
          <select aria-label="Wallet" value={wallet} onChange={(e) => update({ wallet: e.target.value })}>
            <option value={ALL}>Everywhere</option>
            {h.wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {walletName(h, w.id)}
                {w.closed ? ' (closed)' : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {showTip && (
        <div className="note grey row between" role="note">
          <span>Tap an entry to change it. Swipe left to delete.</span>
          <button type="button" className="btn sm alt" onClick={dismissTip}>
            Got it
          </button>
        </div>
      )}

      <p className="muted small" style={{ margin: '0 4px' }} aria-live="polite">
        {shown.length} {shown.length === 1 ? 'entry' : 'entries'} · spent {formatINR(spent)}
      </p>

      {days.length ? (
        days.map((day) => (
          <section key={day.date} aria-label={dateLabel(day.date, todayDate)}>
            <div className="day-head">
              <b>{dateLabel(day.date, todayDate)}</b>
              {day.spent > 0 && <span className="muted small num">spent {formatINR(day.spent)}</span>}
            </div>
            <div className="list">
              {day.entries.map((e) => (
                <EntryRow key={e.id} entry={e} household={h} today={todayDate} onDelete={actions.removeEntry} />
              ))}
            </div>
          </section>
        ))
      ) : (
        <div className="card muted empty">
          {filtered ? 'Nothing matches these filters this month.' : `Nothing recorded in ${monthLabel(month)}.`}
          {filtered && (
            <button type="button" className="link" onClick={() => update({ wallet: ALL, who: ALL, cat: ALL })}>
              Clear filters
            </button>
          )}
        </div>
      )}
    </main>
  );
}
