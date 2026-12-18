import { Link } from 'react-router';
import { dateLabel } from '../domain/dates';
import { formatINR } from '../domain/money';
import type { Entry, Household, ISODate } from '../domain/types';
import { categoryName, MODE_LABEL, memberName } from './helpers';

/** One line in the Recent list. Tapping it opens the entry for editing. */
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
    detail = `${e.note ? `${cat} · ` : ''}${memberName(h, e.by)} · ${MODE_LABEL[e.mode]}`;
  } else if (e.kind === 'atm') {
    avatar = '₹';
    avatarClass = 'atm';
    title = 'ATM withdrawal';
    detail = `Into ${memberName(h, e.by)}’s cash · not spending`;
    amount = `+${amount}`;
    amountClass = 'in-cash';
  } else {
    avatar = '⇄';
    avatarClass = 'tr';
    amountClass = 'not-spend';
    if (e.tkind === 'card') {
      title = e.note || 'Card bill payment';
      detail = `Card bill · ${memberName(h, e.by)} · not spending`;
    } else {
      title = `${memberName(h, e.by)} → ${memberName(h, e.to)}`;
      detail = `${e.note || 'Between members'} · ${MODE_LABEL[e.mode]} · not spending`;
    }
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
