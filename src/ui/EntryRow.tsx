import { useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { Link } from 'react-router';
import { dateLabel } from '../domain/dates';
import { isEveryday } from '../domain/ledger';
import { formatINR } from '../domain/money';
import type { Entry, Household, ISODate } from '../domain/types';
import { categoryIcon, categoryName, MODE_LABEL, memberName, moveTitle, walletName } from './helpers';

/** How far left a row must be dragged to delete it, in pixels. */
export const SWIPE_DELETE_AT = 96;

function describe(e: Entry, h: Household) {
  if (e.kind === 'expense') {
    const cat = categoryName(h, e.cat);
    const wallet = isEveryday(e.from) ? '' : ` · from ${walletName(h, e.from)}`;
    return {
      avatar: categoryIcon(cat),
      avatarClass: '',
      title: e.note || cat,
      detail: `${e.note ? `${cat} · ` : ''}${memberName(h, e.by)} · ${MODE_LABEL[e.mode]}${wallet}`,
      amount: formatINR(e.amount),
      amountClass: '',
    };
  }
  if (e.kind === 'contribution') {
    return {
      avatar: '₹',
      avatarClass: 'in',
      title: `Money in · ${memberName(h, e.by)}`,
      detail: `${e.note ? `${e.note} · ` : ''}${e.to === 'cash' ? 'as cash' : 'into Bank & UPI'}`,
      amount: `+${formatINR(e.amount)}`,
      amountClass: 'in-cash',
    };
  }
  const title = moveTitle(h, e.from, e.to);
  return {
    avatar: title === 'Got cash' || title === 'Put cash back' ? '💵' : '🎯',
    avatarClass: 'tr',
    title: `${title} · ${memberName(h, e.by)}`,
    detail: `${e.note ? `${e.note} · ` : ''}not spending`,
    amount: formatINR(e.amount),
    amountClass: 'not-spend',
  };
}

/**
 * One line in an entry list. Tapping it opens the entry for editing; with
 * `onDelete`, swiping it left far enough deletes it.
 */
export function EntryRow({
  entry: e,
  household: h,
  today,
  onDelete,
}: {
  entry: Entry;
  household: Household;
  today: ISODate;
  onDelete?: (entry: Entry) => Promise<void>;
}) {
  const d = describe(e, h);
  const [dx, setDx] = useState(0);
  const [deleting, setDeleting] = useState(false);
  // While a finger is dragging the row: it follows without easing.
  const [dragging, setDragging] = useState(false);
  // Where the drag started, or null when not dragging (or when it turned into a vertical scroll).
  const start = useRef<{ x: number; y: number } | null>(null);
  // True once the drag moved sideways, so letting go doesn't also open the entry.
  const dragged = useRef(false);
  // The latest drag distance, for letting go before the next render.
  const offset = useRef(0);

  const down = (ev: PointerEvent) => {
    if (!onDelete || deleting) return;
    start.current = { x: ev.clientX, y: ev.clientY };
    dragged.current = false;
  };
  const move = (ev: PointerEvent<HTMLElement>) => {
    if (!start.current) return;
    const x = ev.clientX - start.current.x;
    const y = ev.clientY - start.current.y;
    if (!dragged.current) {
      if (Math.abs(y) > 10 && Math.abs(y) > Math.abs(x)) {
        start.current = null; // scrolling the list
        return;
      }
      if (x > -8) return;
      dragged.current = true;
      setDragging(true);
      ev.currentTarget.setPointerCapture?.(ev.pointerId);
    }
    offset.current = Math.min(0, x);
    setDx(offset.current);
  };
  const up = async () => {
    if (!start.current) return;
    start.current = null;
    setDragging(false);
    const distance = offset.current;
    offset.current = 0;
    if (distance <= -SWIPE_DELETE_AT && onDelete) {
      setDeleting(true);
      setDx(-600);
      try {
        await onDelete(e);
      } catch {
        // The toast or form has said why; put the row back.
        setDeleting(false);
        setDx(0);
      }
    } else {
      setDx(0);
    }
  };
  const cancel = () => {
    start.current = null;
    offset.current = 0;
    setDragging(false);
    setDx(0);
  };
  const click = (ev: MouseEvent) => {
    if (dragged.current || deleting) ev.preventDefault();
    dragged.current = false;
  };

  const past = dx <= -SWIPE_DELETE_AT;
  return (
    <div className={`swipe ${past ? 'past' : ''}`}>
      {onDelete && (
        <div className="swipe-bg" aria-hidden="true">
          {past ? 'Release to delete' : 'Delete'}
        </div>
      )}
      <Link
        to={`/entry/${encodeURIComponent(e.id)}`}
        className="entry"
        style={{
          color: 'inherit',
          textDecoration: 'none',
          transform: dx ? `translateX(${dx}px)` : undefined,
          transition: dragging ? 'none' : undefined,
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => void up()}
        onPointerCancel={cancel}
        onClick={click}
        draggable={false}
      >
        <span className={`av ${d.avatarClass}`} aria-hidden="true">
          {d.avatar}
        </span>
        <span className="grow">
          <span className="t1">{d.title}</span>
          <span className="t2" style={{ display: 'block' }}>{d.detail}</span>
        </span>
        <span className="amt num">
          <b className={d.amountClass}>{d.amount}</b>
          <span>{dateLabel(e.date, today)}</span>
        </span>
      </Link>
    </div>
  );
}
