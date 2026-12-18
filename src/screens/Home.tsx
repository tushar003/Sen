import { Link } from 'react-router';
import { monthKey, monthLabel } from '../domain/dates';
import { cashActivity, cashWallet, monthTotal, recentEntries, totalsByPerson } from '../domain/ledger';
import { formatINR } from '../domain/money';
import { useHousehold } from '../state/appContext';
import { EntryRow } from '../ui/EntryRow';
import { memberColor, memberName } from '../ui/helpers';

export function Home() {
  const { state, today } = useHousehold();
  const { household: h, entries, me } = state;
  const todayDate = today();
  const month = monthKey(todayDate);

  const total = monthTotal(entries, month);
  const byPerson = new Map(totalsByPerson(entries, month).map((t) => [t.id, t.total]));
  const myCash = cashWallet(entries, me);
  const { withdrawn, cashSpent } = cashActivity(entries, me, month);
  const recent = recentEntries(entries, 40);
  const myName = memberName(h, me);

  return (
    <main className="page">
      <div className="row between">
        <div>
          <div className="lbl">
            {h.name} · {myName}
          </div>
          <h1>{monthLabel(month)}</h1>
        </div>
        <Link to="/household" className="icon avatar-link" aria-label="Household">
          {myName.charAt(0).toUpperCase()}
        </Link>
      </div>

      <section className="card" aria-label="This month’s spending">
        <div className="lbl">Spent this month</div>
        <div className="big num">{formatINR(total)}</div>
        <div className="split" aria-hidden="true">
          {h.members
            .filter((m) => byPerson.get(m.id))
            .map((m) => (
              <div key={m.id} style={{ width: `${((byPerson.get(m.id) ?? 0) / total) * 100}%`, background: memberColor(h, m.id) }} />
            ))}
        </div>
        {h.members.map((m) => (
          <div className="row" style={{ gap: 8 }} key={m.id}>
            <span className="dot" style={{ background: memberColor(h, m.id) }} />
            <span className="grow">{m.name}</span>
            <b className="num" style={{ fontWeight: 600 }}>
              {formatINR(byPerson.get(m.id) ?? 0)}
            </b>
          </div>
        ))}
      </section>

      <section className="card" aria-label="Your cash wallet">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="lbl">Your cash wallet</div>
            <div className={`num ${myCash < 0 ? 'neg' : ''}`} style={{ fontSize: 28, fontWeight: 700 }}>
              {formatINR(myCash)}
            </div>
          </div>
          <Link to="/add?kind=atm" className="chip strong" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>
            + ATM withdrawal
          </Link>
        </div>
        <p className="muted small">
          {myCash < 0
            ? 'Below zero: was an ATM withdrawal missed?'
            : `This month: withdrew ${formatINR(withdrawn)}, spent ${formatINR(cashSpent)} in cash`}
        </p>
        {h.members
          .filter((m) => m.id !== me)
          .map((m) => {
            const b = cashWallet(entries, m.id);
            return (
              <div key={m.id} className="row between small" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
                <span className="muted">{m.name}’s cash</span>
                <b className={`num ${b < 0 ? 'neg' : ''}`} style={{ fontWeight: 600 }}>
                  {formatINR(b)}
                </b>
              </div>
            );
          })}
      </section>

      <div className="row between" style={{ alignItems: 'baseline' }}>
        <h2>Recent</h2>
        {recent.length > 0 && <span className="muted small">Tap to edit</span>}
      </div>
      {recent.length ? (
        <div className="list">
          {recent.map((e) => (
            <EntryRow key={e.id} entry={e} household={h} today={todayDate} />
          ))}
        </div>
      ) : (
        <div className="card muted empty">
          Nothing yet. Tap <b style={{ color: 'var(--ink)' }}>Add</b> to record your first spend. Auto fares and chai count too.
        </div>
      )}
    </main>
  );
}
