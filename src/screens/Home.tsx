import { Link } from 'react-router';
import { daysBetween, monthKey, monthLabel } from '../domain/dates';
import { isEveryday, lastDay, monthSummary, recentEntries, walletBalance } from '../domain/ledger';
import { formatINR } from '../domain/money';
import { CASH_WALLET, HOUSEHOLD_WALLET } from '../domain/types';
import { useHousehold } from '../state/appContext';
import { EntryRow } from '../ui/EntryRow';
import { memberName } from '../ui/helpers';

const money = (paise: number) => <span className={`num ${paise < 0 ? 'neg' : ''}`}>{formatINR(paise)}</span>;

export function Home() {
  const { state, today, actions } = useHousehold();
  const { household: h, entries, me } = state;
  const todayDate = today();
  const month = monthKey(todayDate);

  const s = monthSummary(entries, h.wallets, month);
  const daysLeft = daysBetween(todayDate, lastDay(month));
  const reserved = h.wallets.filter((w) => !w.closed && !isEveryday(w.id));
  const recent = recentEntries(entries, 10);
  const myName = memberName(h, me);
  const percent = s.ratio === null ? 0 : Math.max(0, Math.min(100, Math.round(s.ratio * 100)));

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

      <section className={`card level-${s.level}`} aria-label="Remaining this month">
        <div className="lbl">Remaining this month</div>
        {s.level === 'empty' ? (
          <>
            <div className="big num">{formatINR(0)}</div>
            <p className="muted">Nothing in Household yet. Start the month by adding what each of you puts in.</p>
            <Link to="/add?kind=contribution" className="btn sm" style={{ alignSelf: 'flex-start', textDecoration: 'none' }}>
              + Contribute
            </Link>
          </>
        ) : (
          <>
            <div className="big num remaining-amount">{formatINR(s.remaining)}</div>
            <div
              className="meter"
              role="meter"
              aria-label="Share of this month’s money left"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <div style={{ width: `${percent}%` }} />
            </div>
            <p className="small" style={{ margin: 0 }}>
              <b>{percent}% left</b>
              <span className="muted">
                {' · '}
                {daysLeft === 0 ? 'last day of the month' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to go`}
                {s.level === 'red' ? ' · running low' : ''}
              </span>
            </p>
          </>
        )}
        <div className="stats" style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
          <div>
            <span className="lbl">Spent this month</span>
            <b className="num">{formatINR(s.spent)}</b>
          </div>
          <div>
            <span className="lbl">Available this month</span>
            <b className="num">{formatINR(s.available)}</b>
          </div>
        </div>
        {s.opening !== 0 && (
          <p className="muted small" style={{ margin: 0 }}>
            Includes {formatINR(s.opening)} carried over from last month.
          </p>
        )}
      </section>

      <section aria-label="Wallets">
        <div className="list">
          {[HOUSEHOLD_WALLET, CASH_WALLET].map((id) => (
            <Link key={id} to={`/wallet/${id}`} className="wallet-row">
              <span className="grow">
                <b>{h.wallets.find((w) => w.id === id)?.name}</b>
              </span>
              <b>{money(walletBalance(entries, id))}</b>
            </Link>
          ))}
        </div>
        <div className="chips-wrap" style={{ marginTop: 10 }}>
          <Link to="/add?kind=contribution" className="chip strong">
            + Contribute
          </Link>
          <Link to="/add?kind=atm" className="chip strong">
            ATM withdrawal
          </Link>
          <Link to="/add?kind=deposit" className="chip strong">
            Deposit cash
          </Link>
          <Link to="/add?kind=move" className="chip strong">
            Move money
          </Link>
        </div>
      </section>

      <section aria-label="Set aside">
        <div className="row between" style={{ alignItems: 'baseline' }}>
          <h2>Set aside</h2>
          <Link to="/wallet/new" className="link">
            + New wallet
          </Link>
        </div>
        {reserved.length ? (
          <div className="list" style={{ marginTop: 8 }}>
            {reserved.map((w) => (
              <Link key={w.id} to={`/wallet/${encodeURIComponent(w.id)}`} className="wallet-row">
                <span className="grow">
                  <b>{w.name}</b>
                </span>
                <b>{money(walletBalance(entries, w.id))}</b>
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted small" style={{ margin: '6px 4px 0' }}>
            Make a wallet like Travel or Savings to keep money aside from daily spending.
          </p>
        )}
      </section>

      <div className="row between" style={{ alignItems: 'baseline' }}>
        <h2>Recent</h2>
        {recent.length > 0 && (
          <Link to="/history" className="link">
            See all
          </Link>
        )}
      </div>
      {recent.length ? (
        <div className="list">
          {recent.map((e) => (
            <EntryRow key={e.id} entry={e} household={h} today={todayDate} onDelete={actions.removeEntry} />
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
