import { Link } from 'react-router';
import { dateLabel } from '../domain/dates';
import { isEveryday } from '../domain/ledger';
import { formatINR } from '../domain/money';
import type { Entry, Household, ISODate } from '../domain/types';
import { categoryName, MODE_LABEL, memberName, moveTitle, walletName } from './helpers';

/** One line in an entry list. Tapping it opens the entry for editing. */
export function EntryRow({ entry: e, household: h, today }: { entry: Entry; household: Household; today: ISODate }) {
  let avatar: string;
  let avatarClass = '';
  let title: string;
  let detail: string;
  let amount = formatINR(e.amount);
  let amountClass = '';

  if (e.kind === 'expense') {
    const cat = categoryName(h, e.cat);
    avatar = cat.charAt(0);
    title = e.note || cat;
    const wallet = isEveryday(e.from) ? '' : ` · from ${walletName(h, e.from)}`;
    detail = `${e.note ? `${cat} · ` : ''}${memberName(h, e.by)} · ${MODE_LABEL[e.mode]}${wallet}`;
  } else if (e.kind === 'contribution') {
    avatar = '+';
    avatarClass = 'in';
    title = e.note || 'Contribution';
    detail = `${memberName(h, e.by)} · into Household`;
    amount = `+${amount}`;
    amountClass = 'in-cash';
  } else {
    avatar = '⇄';
    avatarClass = 'tr';
    amountClass = 'not-spend';
    title = moveTitle(h, e.from, e.to);
    detail = `${e.note ? `${e.note} · ` : ''}${memberName(h, e.by)} · not spending`;
  }

  return (
    <Link to={`/entry/${encodeURIComponent(e.id)}`} className="entry" style={{ color: 'inherit', textDecoration: 'none' }}>
      <span className={`av ${avatarClass}`} aria-hidden="true">
        {avatar}
      </span>
      <span className="grow">
        <span className="t1" style={{ display: 'block' }}>{title}</span>
        <span className="t2" style={{ display: 'block' }}>{detail}</span>
      </span>
      <span className="amt num">
        <b className={amountClass}>{amount}</b>
        <span>{dateLabel(e.date, today)}</span>
      </span>
    </Link>
  );
}
