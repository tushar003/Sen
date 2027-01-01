import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { addMonths, isISODate, monthKey, monthLabel } from '../domain/dates';
import { compareToPreviousMonth, moneyInByMember } from '../domain/insights';
import {
  averageEveryday,
  dailyBars,
  isEveryday,
  monthlyBars,
  monthSummary,
  OTHER,
  spent,
  topWithOther,
  totalsByCategory,
  totalsByPerson,
  type Bar,
  type WalletMonth,
} from '../domain/ledger';
import { formatINR } from '../domain/money';
import { comparisonText, monthShareText, whatsappLink } from '../domain/share';
import type { Entry, Household, MonthKey } from '../domain/types';
import { useHousehold } from '../state/appContext';
import { BarChart, PieChart, type BarDatum } from '../ui/charts';
import { canShare, categoryIcon, categoryName, memberColor, memberName, walletName } from '../ui/helpers';
import { BackIcon, NextIcon } from '../ui/icons';
import { Segmented } from '../ui/Segmented';

type View = 'months' | 'days';

/** Pie colours in fixed order: the four largest categories, then Other. */
const SLICE_COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)'];
const TOP = SLICE_COLORS.length;

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortMonth = (m: MonthKey) => SHORT_MONTHS[Number(m.slice(5, 7)) - 1];
const dayTitle = (day: string) => `${Number(day.slice(8, 10))} ${monthLabel(day.slice(0, 7))}`;

const describeBar = (title: string, b: Bar) =>
  `${title}: ${formatINR(b.everyday)} month’s spending${b.reserved ? `, ${formatINR(b.reserved)} from kept-aside pots` : ''}`;

/**
 * /month: one month in plain words. Spending and how it compares with the month
 * before, where it went, who paid, money in, and a Share button. The bars and
 * the full account are folded away underneath.
 */
export function Report() {
  const { state, today } = useHousehold();
  const { household: h, entries } = state;
  const [params, setParams] = useSearchParams();
  const todayDate = today();
  const thisMonth = monthKey(todayDate);

  const view: View = params.get('view') === 'days' ? 'days' : 'months';
  const rawMonth = params.get('m') ?? '';
  const month: MonthKey = /^\d{4}-\d{2}$/.test(rawMonth) && rawMonth <= thisMonth ? rawMonth : thisMonth;
  const rawDay = params.get('d') ?? '';
  const day = view === 'days' && isISODate(rawDay) && monthKey(rawDay) === month && rawDay <= todayDate ? rawDay : null;
  const name = monthLabel(month).split(' ')[0];

  const update = (next: { view?: View; m?: MonthKey; d?: string | null }) => {
    const p = { view, m: month, d: day, ...next };
    setParams(
      {
        ...(p.view === 'days' ? { view: 'days' } : {}),
        ...(p.m !== thisMonth ? { m: p.m } : {}),
        ...(p.view === 'days' && p.d ? { d: p.d } : {}),
      },
      { replace: true },
    );
  };

  const s = monthSummary(entries, h.wallets, month);
  const current = month === thisMonth;
  // Don't compare a month that isn't over with a whole one.
  const compare = current ? null : comparisonText(compareToPreviousMonth(entries, h.wallets, month), month);

  return (
    <main className="page">
      <title>Month · Sen</title>
      <h1>Month</h1>
      <div className="row between">
        <button type="button" className="icon" aria-label="Previous month" onClick={() => update({ m: addMonths(month, -1), d: null })}>
          <BackIcon />
        </button>
        <h2 style={{ margin: 0, fontSize: 21 }}>{monthLabel(month)}</h2>
        <button type="button" className="icon" aria-label="Next month" disabled={month >= thisMonth} onClick={() => update({ m: addMonths(month, 1), d: null })}>
          <NextIcon />
        </button>
      </div>

      <section className="card" aria-label={`Spent in ${monthLabel(month)}`}>
        <div className="lbl">Spent</div>
        <div className="big num">{formatINR(s.spent)}</div>
        {current ? (
          <p className="per-day muted">So far this month</p>
        ) : (
          compare && <p className="per-day" data-testid="compare">{compare}</p>
        )}
        {s.reservedSpent > 0 && (
          <p className="muted small">{formatINR(s.reservedSpent)} spent from kept-aside pots (not counted above)</p>
        )}
      </section>

      <WhereItWent h={h} entries={entries} month={month} />
      <WhoPaid h={h} entries={entries} month={month} />

      {s.contributions.length > 0 && (
        <section className="card" aria-label="Money in">
          <h3>Money in</h3>
          {s.contributions.map((c) => (
            <div className="row between" key={c.id}>
              <span>{memberName(h, c.id)}</span>
              <b className="num in-cash">+{formatINR(c.total)}</b>
            </div>
          ))}
        </section>
      )}

      <ShareMonth h={h} entries={entries} month={month} name={name} current={current} />

      <details className="fold">
        <summary>Past months</summary>
        <PastMonths
          entries={entries}
          view={view}
          month={month}
          day={day}
          thisMonth={thisMonth}
          todayDate={todayDate}
          update={update}
        />
      </details>

      <details className="fold">
        <summary>Full account</summary>
        <FullAccount h={h} entries={entries} month={month} current={month === thisMonth} />
      </details>
    </main>
  );
}

function WhereItWent({ h, entries, month }: { h: Household; entries: readonly Entry[]; month: MonthKey }) {
  const cats = totalsByCategory(entries, month, 'everyday');
  const total = cats.reduce((t, c) => t + c.total, 0);
  const slices = topWithOther(cats, TOP).map((t, i) => ({ id: t.id, total: t.total, color: t.id === OTHER ? 'var(--cother)' : SLICE_COLORS[i] }));
  const colorOf = (id: string) => slices.find((s) => s.id === id)?.color ?? 'var(--cother)';
  const share = (p: number) => `${Math.round((p / total) * 100)}%`;
  const max = Math.max(1, ...cats.map((c) => c.total));
  return (
    <section className="card" aria-label="Where it went">
      <h3>Where it went</h3>
      {total > 0 ? (
        <>
          <div className="pie-row">
            <PieChart
              slices={slices}
              label={`Spending by category: ${slices.map((s) => `${s.id === OTHER ? 'Other' : categoryName(h, s.id)} ${share(s.total)}`).join(', ')}`}
            />
            <div className="grow">
              {slices.map((s) => (
                <div className="cat-row" key={s.id}>
                  <i style={{ background: s.color }} />
                  <span className="grow">{s.id === OTHER ? 'Other' : categoryName(h, s.id)}</span>
                  <b className="num">{share(s.total)}</b>
                </div>
              ))}
            </div>
          </div>
          <div aria-label="By category" role="list" className="ranked">
            {cats.map((c) => (
              <div className="ranked-row" role="listitem" key={c.id}>
                <span className="ranked-name">
                  <span aria-hidden="true">{categoryIcon(categoryName(h, c.id))} </span>
                  {categoryName(h, c.id)}
                </span>
                <b className="num">{formatINR(c.total)}</b>
                <span className="ranked-bar" aria-hidden="true">
                  <i style={{ width: `${(c.total / max) * 100}%`, background: colorOf(c.id) }} />
                </span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="muted">No spending yet.</p>
      )}
    </section>
  );
}

function WhoPaid({ h, entries, month }: { h: Household; entries: readonly Entry[]; month: MonthKey }) {
  const people = totalsByPerson(entries, month, 'everyday');
  if (!people.length) return null;
  const max = Math.max(1, ...people.map((p) => p.total));
  return (
    <section className="card" aria-label="Who paid">
      <h3>Who paid</h3>
      {people.map((p) => (
        <div className="ranked-row" key={p.id}>
          <span className="ranked-name">{memberName(h, p.id)}</span>
          <b className="num">{formatINR(p.total)}</b>
          <span className="ranked-bar" aria-hidden="true">
            <i style={{ width: `${(p.total / max) * 100}%`, background: memberColor(h, p.id) }} />
          </span>
        </div>
      ))}
    </section>
  );
}

function ShareMonth({ h, entries, month, name, current }: { h: Household; entries: readonly Entry[]; month: MonthKey; name: string; current: boolean }) {
  const [totalsOnly, setTotalsOnly] = useState(false);
  const text = monthShareText(entries, h, month, { totalsOnly, current });
  const label = `Share ${name} on WhatsApp`;
  return (
    <section className="card" aria-label="Share this month">
      {canShare() ? (
        <button type="button" className="btn" onClick={() => void navigator.share({ text }).catch(() => {})}>
          {label}
        </button>
      ) : (
        <a className="btn" href={whatsappLink(text)} target="_blank" rel="noreferrer">
          {label}
        </a>
      )}
      <label className="switch-row">
        <input type="checkbox" role="switch" checked={totalsOnly} onChange={(e) => setTotalsOnly(e.target.checked)} />
        <span>Totals only</span>
      </label>
      <details>
        <summary className="small">See the message</summary>
        <pre className="share-preview" data-testid="share-text">
          {text}
        </pre>
      </details>
    </section>
  );
}

function PastMonths({
  entries,
  view,
  month,
  day,
  thisMonth,
  todayDate,
  update,
}: {
  entries: readonly Entry[];
  view: View;
  month: MonthKey;
  day: string | null;
  thisMonth: MonthKey;
  todayDate: string;
  update: (next: { view?: View; m?: MonthKey; d?: string | null }) => void;
}) {
  let data: BarDatum[];
  let average: number;
  if (view === 'months') {
    const bars = monthlyBars(entries as Entry[], thisMonth, 12);
    average = averageEveryday(bars, entries as Entry[]);
    data = bars.map((b) => ({ key: b.period, label: shortMonth(b.period), description: describeBar(monthLabel(b.period), b), everyday: b.everyday, reserved: b.reserved }));
  } else {
    const bars = dailyBars(entries as Entry[], month);
    average = averageEveryday(bars, entries as Entry[], month === thisMonth ? todayDate : undefined);
    data = bars.map((b) => {
      const n = Number(b.period.slice(8, 10));
      return { key: b.period, label: n === 1 || n % 7 === 1 ? String(n) : '', description: describeBar(dayTitle(b.period), b), everyday: b.everyday, reserved: b.reserved };
    });
  }
  const select = (key: string) => {
    if (view === 'months') update({ m: key });
    else update({ d: key === day || key > todayDate ? null : key });
  };
  return (
    <div className="card" style={{ marginTop: 8 }}>
      <Segmented<View> label="Bars per" value={view} onChange={(v) => update({ view: v, d: null })} options={[['months', 'Months'], ['days', 'Days']]} />
      <b>{view === 'months' ? 'Last 12 months' : monthLabel(month)}</b>
      <BarChart
        label={view === 'months' ? 'Spending per month' : `Spending per day in ${monthLabel(month)}`}
        data={data}
        selected={view === 'months' ? month : day}
        onSelect={select}
        average={average}
      />
      <div className="legend" aria-hidden="true">
        <span>
          <i style={{ background: 'var(--bar-everyday)' }} />
          Month’s spending
        </span>
        <span>
          <i className="swatch-reserved" />
          From kept-aside pots
        </span>
        <span>- - usual month</span>
      </div>
      {day ? (
        <p className="small">
          {dayTitle(day)}: spent <b className="num">{formatINR(spent(entries as Entry[], day, 'all'))}</b>
        </p>
      ) : (
        <p className="muted small">{view === 'months' ? 'Tap a month to see it above.' : 'Tap a day to see what was spent.'}</p>
      )}
    </div>
  );
}

function FullAccount({ h, entries, month, current }: { h: Household; entries: readonly Entry[]; month: MonthKey; current: boolean }) {
  const s = monthSummary(entries, h.wallets, month);
  const active = (w: WalletMonth) =>
    isEveryday(w.id) || w.opening !== 0 || w.closing !== 0 || w.spent !== 0 || w.movedIn.length > 0 || w.movedOut.length > 0;
  const shown = s.wallets.filter(active);
  const setAside = s.wallets.filter((w) => !isEveryday(w.id)).reduce((t, w) => t + w.closing, 0);
  const row = (label: string, amount: number, className = '', sign = '') => (
    <>
      <span className={`label ${className}`}>{label}</span>
      <span className={`num ${className}`}>
        {sign}
        {formatINR(amount)}
      </span>
    </>
  );
  return (
    <section className="card" style={{ marginTop: 8 }} aria-label="Full account">
      <p className="small">
        Left: <b className="num">{formatINR(s.remaining)}</b>
        {setAside !== 0 && (
          <>
            {' · '}Kept aside: <span className="num">{formatINR(setAside)}</span>
          </>
        )}
      </p>
      {shown.map((w) => (
        <div key={w.id} className="statement" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }} aria-label={walletName(h, w.id)}>
          <b style={{ gridColumn: '1 / -1' }}>{walletName(h, w.id)}</b>
          {row('Start of month', w.opening)}
          {w.contributed !== 0 && row('Money in', w.contributed, '', '+')}
          {moneyInByMember(entries, month, w.id).map((c) => (
            <span key={c.id} style={{ display: 'contents' }}>
              {row(memberName(h, c.id), c.total, 'sub')}
            </span>
          ))}
          {w.movedIn.map((m) => (
            <span key={`in-${m.id}`} style={{ display: 'contents' }}>
              {row(`Moved from ${walletName(h, m.id)}`, m.total, '', '+')}
            </span>
          ))}
          {w.spent !== 0 && row('Spent', w.spent, '', '−')}
          {w.movedOut.map((m) => (
            <span key={`out-${m.id}`} style={{ display: 'contents' }}>
              {row(`Moved to ${walletName(h, m.id)}`, m.total, '', '−')}
            </span>
          ))}
          {row(current ? 'Now' : 'End of month', w.closing, 'total')}
        </div>
      ))}
    </section>
  );
}
