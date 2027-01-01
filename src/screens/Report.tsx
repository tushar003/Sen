import { useSearchParams } from 'react-router';
import { addMonths, isISODate, monthKey, monthLabel } from '../domain/dates';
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
  type Period,
  type WalletMonth,
} from '../domain/ledger';
import { formatINR } from '../domain/money';
import type { Household, MonthKey } from '../domain/types';
import { useHousehold } from '../state/appContext';
import { BarChart, PieChart, type BarDatum } from '../ui/charts';
import { categoryName, memberName, walletName } from '../ui/helpers';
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
  `${title}: ${formatINR(b.everyday)} everyday${b.reserved ? `, ${formatINR(b.reserved)} from set-aside wallets` : ''}`;

/**
 * /report: spending as bars (Months | Days, like Screen Time). Tapping a bar
 * shows that month's or day's spending by category as a pie with a ranked
 * list, and for a month, its closing statement.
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

  let data: BarDatum[];
  let average: number;
  if (view === 'months') {
    const bars = monthlyBars(entries, thisMonth, 12);
    average = averageEveryday(bars, entries);
    data = bars.map((b) => ({
      key: b.period,
      label: shortMonth(b.period),
      description: describeBar(monthLabel(b.period), b),
      everyday: b.everyday,
      reserved: b.reserved,
    }));
  } else {
    const bars = dailyBars(entries, month);
    average = averageEveryday(bars, entries, month === thisMonth ? todayDate : undefined);
    data = bars.map((b) => {
      const n = Number(b.period.slice(8, 10));
      return {
        key: b.period,
        label: n === 1 || n % 7 === 1 ? String(n) : '',
        description: describeBar(dayTitle(b.period), b),
        everyday: b.everyday,
        reserved: b.reserved,
      };
    });
  }

  const period: Period = day ?? month;
  const select = (key: string) => {
    if (view === 'months') update({ m: key });
    else update({ d: key === day || key > todayDate ? null : key });
  };

  return (
    <main className="page">
      <title>Report · Sen</title>
      <h1>Report</h1>
      <Segmented<View>
        label="Bars per"
        value={view}
        onChange={(v) => update({ view: v, d: null })}
        options={[['months', 'Months'], ['days', 'Days']]}
      />

      <section className="card" aria-label="Spending chart">
        {view === 'days' ? (
          <div className="row between">
            <button type="button" className="icon" aria-label="Previous month" onClick={() => update({ m: addMonths(month, -1), d: null })}>
              <BackIcon />
            </button>
            <b>{monthLabel(month)}</b>
            <button
              type="button"
              className="icon"
              aria-label="Next month"
              disabled={month >= thisMonth}
              onClick={() => update({ m: addMonths(month, 1), d: null })}
            >
              <NextIcon />
            </button>
          </div>
        ) : (
          <b>Last 12 months</b>
        )}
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
            Everyday
          </span>
          <span>
            <i style={{ background: 'var(--bar-reserved)' }} />
            Set-aside wallets
          </span>
          <span>- - average</span>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          {view === 'months' ? 'Tap a month to see where the money went.' : day ? 'Tap the day again to see the whole month.' : 'Tap a day to see where the money went.'}
        </p>
      </section>

      <PeriodDetail h={h} entries={entries} period={period} title={day ? dayTitle(day) : monthLabel(month)} />

      {!day && <ClosingStatement h={h} entries={entries} month={month} current={month === thisMonth} />}
    </main>
  );
}

function PeriodDetail({
  h,
  entries,
  period,
  title,
}: {
  h: Household;
  entries: Parameters<typeof spent>[0];
  period: Period;
  title: string;
}) {
  const everyday = spent(entries, period, 'everyday');
  const reserved = spent(entries, period, 'reserved');
  const total = everyday + reserved;
  const cats = totalsByCategory(entries, period, 'all');
  const slices = topWithOther(cats, TOP).map((t, i) => ({
    id: t.id,
    total: t.total,
    color: t.id === OTHER ? 'var(--cother)' : SLICE_COLORS[i],
  }));
  const colorOf = (id: string) => slices.find((s) => s.id === id)?.color ?? 'var(--cother)';
  const people = totalsByPerson(entries, period, 'all');
  const share = (p: number) => `${Math.round((p / total) * 100)}%`;

  return (
    <section className="card" aria-label={`Spending in ${title}`}>
      <div className="lbl">{title} · spent</div>
      <div className="big num">{formatINR(total)}</div>
      {reserved > 0 && (
        <p className="muted small" style={{ margin: 0 }}>
          {formatINR(everyday)} everyday · {formatINR(reserved)} from set-aside wallets
        </p>
      )}
      {total > 0 ? (
        <>
          <div className="pie-row">
            <PieChart
              slices={slices}
              label={`Spending by category: ${slices
                .map((s) => `${s.id === OTHER ? 'Other' : categoryName(h, s.id)} ${share(s.total)}`)
                .join(', ')}`}
            />
            <div className="grow small">
              {slices.map((s) => (
                <div className="cat-row" key={s.id}>
                  <i style={{ background: s.color }} />
                  <span className="grow">{s.id === OTHER ? 'Other' : categoryName(h, s.id)}</span>
                  <b className="num">{share(s.total)}</b>
                </div>
              ))}
            </div>
          </div>
          <div aria-label="By category" role="list">
            {cats.map((c) => (
              <div className="cat-row" role="listitem" key={c.id} style={{ borderTop: '1px solid var(--line)' }}>
                <i style={{ background: colorOf(c.id) }} />
                <span className="grow">
                  {categoryName(h, c.id)} <span className="muted">· {c.count}</span>
                </span>
                <span className="num">
                  <b>{formatINR(c.total)}</b> <span className="muted">{share(c.total)}</span>
                </span>
              </div>
            ))}
          </div>
          <div className="small muted">
            Paid by:{' '}
            {people.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ' · '}
                {memberName(h, p.id)} <span className="num">{formatINR(p.total)}</span>
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="muted center" style={{ padding: '12px 0' }}>
          No spending.
        </p>
      )}
    </section>
  );
}

function ClosingStatement({
  h,
  entries,
  month,
  current,
}: {
  h: Household;
  entries: Parameters<typeof spent>[0];
  month: MonthKey;
  current: boolean;
}) {
  const s = monthSummary(entries, h.wallets, month);
  const active = (w: WalletMonth) =>
    isEveryday(w.id) || w.opening !== 0 || w.closing !== 0 || w.spent !== 0 || w.movedIn.length > 0 || w.movedOut.length > 0;
  const shown = s.wallets.filter(active);
  const setAside = s.wallets.filter((w) => !isEveryday(w.id)).reduce((t, w) => t + w.closing, 0);
  const name = monthLabel(month).split(' ')[0];
  const row = (label: string, amount: number, className = '', sign = '') => (
    <>
      <span className={`label ${className}`}>{label}</span>
      <span className={`num ${className} ${amount < 0 ? 'neg' : ''}`}>
        {sign}
        {formatINR(amount)}
      </span>
    </>
  );

  return (
    <section className="card" aria-label={`${name} closing statement`}>
      <b>{current ? `${name} so far` : `${name} closing`}</b>
      <p className="muted small" style={{ margin: 0 }}>
        Left {current ? 'now' : `at the end of ${name}`}: <b className="num">{formatINR(s.remaining)}</b> in Household and Cash
        {setAside !== 0 && (
          <>
            {' · '}
            <span className="num">{formatINR(setAside)}</span> set aside
          </>
        )}
      </p>
      {shown.map((w) => (
        <div key={w.id} className="statement" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }} aria-label={walletName(h, w.id)}>
          <b style={{ gridColumn: '1 / -1' }}>{walletName(h, w.id)}</b>
          {row('Opened with', w.opening)}
          {w.contributed !== 0 && row('Contributed', w.contributed, '', '+')}
          {w.id === 'household' &&
            s.contributions.map((c) => (
              <span key={c.id} style={{ display: 'contents' }}>
                {row(memberName(h, c.id), c.total, 'sub')}
              </span>
            ))}
          {w.movedIn.map((m) => (
            <span key={`in-${m.id}`} style={{ display: 'contents' }}>
              {row(`From ${walletName(h, m.id)}`, m.total, '', '+')}
            </span>
          ))}
          {w.spent !== 0 && row('Spent', w.spent, '', '−')}
          {w.movedOut.map((m) => (
            <span key={`out-${m.id}`} style={{ display: 'contents' }}>
              {row(`To ${walletName(h, m.id)}`, m.total, '', '−')}
            </span>
          ))}
          {row(current ? 'Now' : 'Closed with', w.closing, 'total')}
        </div>
      ))}
    </section>
  );
}
