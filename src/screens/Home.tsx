import { Link } from 'react-router';
import { addMonths, monthKey, monthLabel } from '../domain/dates';
import { daysLeftIncludingToday, perDay } from '../domain/insights';
import { isEveryday, monthSummary, recentEntries, walletBalance } from '../domain/ledger';
import { formatINR } from '../domain/money';
import { CASH_WALLET, HOUSEHOLD_WALLET } from '../domain/types';
import { useHousehold } from '../state/appContext';
import { EntryRow } from '../ui/EntryRow';
import { memberName, walletName } from '../ui/helpers';

/** Amounts are never red on Home: a negative one shows in ink with its "−". */
const money = (paise: number) => <span className="num">{formatINR(paise)}</span>;

export function Home() {
  const { state, today, actions } = useHousehold();
  const { household: h, entries, me } = state;
  const todayDate = today();
  const month = monthKey(todayDate);
  const monthName = monthLabel(month).split(' ')[0];
  const previousName = monthLabel(addMonths(month, -1)).split(' ')[0];

  const s = monthSummary(entries, h.wallets, month);
  const days = daysLeftIncludingToday(todayDate, month);
  const daily = perDay(s.remaining, todayDate, month);
  const pots = h.wallets.filter((w) => !w.closed && !isEveryday(w.id));
  const keptAside = pots.reduce((t, w) => t + walletBalance(entries, w.id), 0);
  const cash = walletBalance(entries, CASH_WALLET);
  const latest = recentEntries(entries, 5);
  const myName = memberName(h, me);
  const percent = s.ratio === null ? 0 : Math.max(0, Math.min(100, Math.round(s.ratio * 100)));
  // Nothing has come in yet: there is nothing to measure "left" against, so lead with spending.
  const noMoneyIn = s.available <= 0;
  const spendOnly = noMoneyIn && s.spent > 0;
  const blank = noMoneyIn && s.spent === 0;

  return (
    <main className="page">
      <div className="row between">
        <div>
          <div className="lbl">
            {h.name} · {myName}
          </div>
          <h1>{monthName}</h1>
          <div className="muted subtitle">{days <= 1 ? 'Last day of the month' : `${days} days left`}</div>
        </div>
        <Link to="/family" className="icon avatar-link" aria-label="Family">
          {myName.charAt(0).toUpperCase()}
        </Link>
      </div>

      <section className={`card home-card level-${noMoneyIn ? 'empty' : s.level}`} aria-label="This month">
        {blank ? (
          <>
            <div className="lbl">{monthName}</div>
            <p className="lead">How much does the house have for {monthName}?</p>
            <Link to="/add?kind=contribution" className="btn sm" style={{ alignSelf: 'flex-start' }}>
              + Add money in
            </Link>
            <p className="muted small">Or just add spends. Sen will show what you spent.</p>
          </>
        ) : spendOnly ? (
          <>
            <div className="lbl">Spent this month</div>
            <div className="big num">{formatINR(s.spent)}</div>
            <Link to="/add?kind=contribution" className="link" style={{ alignSelf: 'flex-start', paddingLeft: 0 }}>
              Add money in to see what’s left
            </Link>
          </>
        ) : (
          <>
            <div className="lbl">Left to spend</div>
            <div className="big num remaining-amount">{formatINR(s.remaining)}</div>
            <p className="per-day" data-testid="per-day">
              {days <= 1 ? `${formatINR(daily)} for today` : `${formatINR(daily)} a day for ${days} days`}
            </p>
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
            <p className="small">
              Spent <span className="num">{formatINR(s.spent)}</span> of <span className="num">{formatINR(s.available)}</span>
            </p>
            {s.level === 'red' && <p className="small low-note">Spend carefully.</p>}
          </>
        )}
      </section>

      {!noMoneyIn && (
        <details className="where">
          <summary>Where the money is</summary>
          <div className="list">
            {[HOUSEHOLD_WALLET, CASH_WALLET].map((id) => (
              <Link key={id} to={`/wallet/${id}`} className="wallet-row">
                <span className="grow">{walletName(h, id)}</span>
                <b>{money(walletBalance(entries, id))}</b>
              </Link>
            ))}
            {pots.length > 0 && (
              <div className="wallet-row">
                <span className="grow">Kept aside</span>
                <b>{money(keptAside)}</b>
              </div>
            )}
          </div>
          {s.opening !== 0 && (
            <p className="muted small" style={{ margin: '8px 4px 0' }}>
              {formatINR(s.opening)} left over from {previousName}
            </p>
          )}
        </details>
      )}

      {!noMoneyIn && cash < 0 && (
        <p className="muted small cash-line">
          Cash in hand is {formatINR(cash)}. Got cash from the shop or someone?{' '}
          <Link to="/add?kind=contribution&into=cash">Add it as money in.</Link>
        </p>
      )}

      <div className="actions-2">
        <Link to="/add?kind=contribution" className="btn alt">
          + Money in
        </Link>
        <Link to="/add?kind=atm" className="btn alt">
          Got cash
        </Link>
      </div>

      <section aria-label="Kept aside">
        <div className="row between" style={{ alignItems: 'baseline' }}>
          <h2>Kept aside</h2>
          <Link to="/wallet/new" className="link">
            + Keep money aside
          </Link>
        </div>
        {pots.length ? (
          <div className="list" style={{ marginTop: 8 }}>
            {pots.map((w) => (
              <Link key={w.id} to={`/wallet/${encodeURIComponent(w.id)}`} className="wallet-row">
                <span className="grow">{w.name}</span>
                <b>{money(walletBalance(entries, w.id))}</b>
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted small" style={{ margin: '6px 4px 0' }}>
            Keep money aside for Diwali, a trip or school fees, so it isn’t spent by mistake.
          </p>
        )}
      </section>

      <div className="row between" style={{ alignItems: 'baseline' }}>
        <h2>Latest</h2>
        {latest.length > 0 && (
          <Link to="/history" className="link">
            See all
          </Link>
        )}
      </div>
      {latest.length ? (
        <div className="list">
          {latest.map((e) => (
            <EntryRow key={e.id} entry={e} household={h} today={todayDate} onDelete={actions.removeEntry} />
          ))}
        </div>
      ) : (
        <div className="card muted empty">Nothing yet. Tap Add for your first spend. Chai and auto count too.</div>
      )}
    </main>
  );
}
