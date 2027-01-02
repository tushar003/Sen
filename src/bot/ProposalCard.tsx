import { useState } from 'react';
import { Link } from 'react-router';
import {
  applyDraft,
  blockReason,
  cardTotal,
  countedRows,
  effective,
  markDuplicates,
  rowToDraft,
  spendsLabel,
  type CardDefaults,
  type CardRow,
} from '../domain/botCard';
import { addDays, dateLabel } from '../domain/dates';
import { visibleCategories } from '../domain/household';
import { formatINR } from '../domain/money';
import type { PaymentMode } from '../domain/types';
import { useHousehold } from '../state/appContext';
import { DraftEditor } from '../screens/EntryForm';
import { categoryIcon, categoryName, memberName, MODE_LABEL, shortDate } from '../ui/helpers';
import { CloseIcon } from '../ui/icons';
import { Segmented } from '../ui/Segmented';
import type { Card } from './chat';
import { FullLayer, Sheet } from './Sheet';

const MODE_OPTIONS = (['upi', 'card', 'bank', 'cash'] as const).map((m) => [m, MODE_LABEL[m]] as const);

/** "Today", "Yesterday", or "Thu 24 Dec". */
function dayWords(date: string, today: string): string {
  const l = dateLabel(date, today);
  return l === 'Today' || l === 'Yesterday' ? l : shortDate(date);
}

/** D1's {day}: "today", "yesterday" or "on 31 Dec". */
function dayPhrase(date: string, today: string): string {
  const l = dateLabel(date, today);
  return l === 'Today' || l === 'Yesterday' ? l.toLowerCase() : `on ${l}`;
}

export interface ProposalCardProps {
  card: Card;
  /** Undo shows only on the latest saved card. */
  latestSaved: boolean;
  busy: boolean;
  /** Why the last Save or Undo failed. */
  error: string;
  onChange: (card: Card) => void;
  onSave: () => void;
  onUndo: () => void;
  onMakeCategory: (name: string) => Promise<void>;
}

/** The card of spends Sen found: check, fix, then Save all (or, once saved, the summary). */
export function ProposalCard(props: ProposalCardProps) {
  const { card } = props;
  if (card.status === 'saved') return <SavedSummary {...props} />;
  if (card.status === 'undone') {
    return (
      <div className="card pcard muted small" data-testid="undone-card">
        Undone · {spendsLabel(card.saved?.entries.length ?? 0, card.saved?.total ?? 0)}
      </div>
    );
  }
  return <OpenCard {...props} />;
}

function SavedSummary({ card, latestSaved, busy, error, onUndo }: ProposalCardProps) {
  const { state, today } = useHousehold();
  const h = state.household;
  const saved = card.saved!;
  // Undo only while every saved entry is still exactly as saved (nobody changed or deleted one since).
  const unchanged = saved.entries.every((e) => {
    const now = state.entries.find((x) => x.id === e.id);
    return now !== undefined && JSON.stringify(now) === JSON.stringify(e);
  });
  const n = saved.entries.length;
  const notes = saved.entries.map((e) => e.note || (e.kind === 'expense' ? categoryName(h, e.cat) : '')).join(', ');
  return (
    <section className="card pcard saved-card" aria-labelledby={`saved-${saved.entries[0]?.id}`} tabIndex={-1} data-testid="saved-card">
      <h2 id={`saved-${saved.entries[0]?.id}`} className="saved-lead">
        ✓ Saved {spendsLabel(n, saved.total)}
      </h2>
      <p className="muted small">
        {dayWords(card.defaults.date, today())} · {memberName(h, card.defaults.by)}
      </p>
      <p className="muted small clamp2">{notes}</p>
      {error && (
        <p className="err small" role="alert">
          {error}
        </p>
      )}
      <div className={latestSaved && unchanged ? 'actions-2' : ''}>
        <Link to="/history" className="btn alt sm">
          View in History
        </Link>
        {latestSaved && unchanged && (
          <button type="button" className="btn alt sm" disabled={busy} onClick={onUndo}>
            {busy ? 'Undoing…' : 'Undo'}
          </button>
        )}
      </div>
    </section>
  );
}

function OpenCard({ card, busy, error, onChange, onSave, onMakeCategory }: ProposalCardProps) {
  const { state, today, actions } = useHousehold();
  const h = state.household;
  const todayDate = today();
  const [catFor, setCatFor] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [changingDefaults, setChangingDefaults] = useState(false);
  const [making, setMaking] = useState<string | null>(null);

  const d = card.defaults;
  const setRows = (rows: CardRow[], defaults: CardDefaults = d) =>
    onChange({ ...card, defaults, rows: markDuplicates(rows, state.entries, defaults) });
  const updateRow = (id: string, f: (r: CardRow) => CardRow) => setRows(card.rows.map((r) => (r.id === id ? f(r) : r)));

  const counted = countedRows(card.rows);
  const total = cardTotal(card.rows);
  const reason = blockReason(card.rows, d, todayDate);
  const guessedCount = counted.filter((r) => r.guessed).length;
  const screenshot = card.source === 'screenshot';
  const missing = counted.some((r) => r.amount === null);
  const saveLabel = busy
    ? 'Saving…'
    : counted.length === 0
      ? 'Nothing to save'
      : missing
        ? 'Save'
        : counted.length === 1
        ? `Save ${formatINR(total)}`
        : `Save ${counted.length} · ${formatINR(total)}`;

  const rowCat = catFor ? card.rows.find((r) => r.id === catFor) : undefined;
  const rowEdit = editing ? card.rows.find((r) => r.id === editing) : undefined;

  const make = async (name: string) => {
    setMaking(name);
    try {
      await onMakeCategory(name);
    } finally {
      setMaking(null);
    }
  };

  const defaultsLine = `${dayWords(d.date, todayDate)} · ${MODE_LABEL[d.mode]} · ${memberName(h, d.by)}`;

  return (
    <section className="card pcard" aria-labelledby={`lead-${card.rows[0]?.id}`}>
      <p className="visually-hidden">
        Sen found {spendsLabel(counted.length, total).replace(' · ', ', ')}.
        {guessedCount > 0 ? ` ${guessedCount} guessed categor${guessedCount === 1 ? 'y' : 'ies'}.` : ''} Review and save.
      </p>
      {screenshot ? (
        <div className="pcard-head">
          <h2 id={`lead-${card.rows[0]?.id}`} className="lbl">
            From your screenshot
          </h2>
        </div>
      ) : (
        <div className="pcard-head">
          <h2 id={`lead-${card.rows[0]?.id}`} className="pcard-lead">
            {missing ? `${counted.length} spend${counted.length === 1 ? '' : 's'}` : spendsLabel(counted.length, total)}
          </h2>
          <div className="row between pcard-defaults">
            <span className="muted small">{defaultsLine}</span>
            <button type="button" className="link" aria-label={`Change date, payment and payer for all: ${defaultsLine}`} disabled={busy} onClick={() => setChangingDefaults(true)}>
              Change
            </button>
          </div>
        </div>
      )}

      <div className="prows">
        {card.rows.map((r) => (
          <Row
            key={r.id}
            row={r}
            defaults={d}
            screenshot={screenshot}
            locked={busy}
            making={making}
            onCategory={() => setCatFor(r.id)}
            onEdit={() => setEditing(r.id)}
            onRemove={(removed) => updateRow(r.id, (x) => ({ ...x, removed }))}
            onPick={(amount) => updateRow(r.id, (x) => ({ ...x, amount, amountChoices: undefined }))}
            onAddAnyway={() => updateRow(r.id, (x) => (x.dup ? { ...x, dup: { ...x.dup, add: true } } : x))}
            onMake={make}
          />
        ))}
      </div>

      <div className="pcard-save">
        {reason && counted.length > 0 && <p className="block-reason">{reason}</p>}
        {error && (
          <p className="err small" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="btn save" disabled={busy || reason !== null} onClick={onSave}>
          {saveLabel}
        </button>
      </div>

      {rowCat && (
        <CategorySheet
          note={rowCat.note || 'this spend'}
          current={rowCat.cat}
          onClose={() => setCatFor(null)}
          onPick={(cat) => {
            updateRow(rowCat.id, (x) => ({ ...x, cat, guessed: false }));
            setCatFor(null);
          }}
          addCategory={actions.addCategory}
        />
      )}

      {changingDefaults && (
        <DefaultsSheet
          defaults={d}
          onChange={(defaults) => setRows(card.rows, defaults)}
          onClose={() => setChangingDefaults(false)}
        />
      )}

      {rowEdit && (
        <FullLayer>
          <DraftEditor
            initial={rowToDraft(rowEdit, d)}
            onCancel={() => setEditing(null)}
            onDone={(draft) => {
              updateRow(rowEdit.id, (x) => applyDraft(x, draft, d));
              setEditing(null);
            }}
          />
        </FullLayer>
      )}
    </section>
  );
}

function Row({
  row,
  defaults,
  screenshot,
  locked,
  making,
  onCategory,
  onEdit,
  onRemove,
  onPick,
  onAddAnyway,
  onMake,
}: {
  row: CardRow;
  defaults: CardDefaults;
  screenshot: boolean;
  locked: boolean;
  making: string | null;
  onCategory: () => void;
  onEdit: () => void;
  onRemove: (removed: boolean) => void;
  onPick: (amount: number) => void;
  onAddAnyway: () => void;
  onMake: (name: string) => void;
}) {
  const { state, today } = useHousehold();
  const h = state.household;
  const todayDate = today();
  const cat = categoryName(h, row.cat);
  const title = row.note || cat;

  if (row.removed) {
    return (
      <div className="prow removed-row">
        <span className="muted small">Removed {title}</span>
        <span className="muted small" aria-hidden="true">
          ·
        </span>
        <button type="button" className="link" disabled={locked} onClick={() => onRemove(false)} aria-label={`Undo removing ${title}`}>
          Undo
        </button>
      </div>
    );
  }

  const skipped = row.dup !== undefined && !row.dup.add;
  const e = effective(row, defaults);
  // The muted line says only how this row differs from the card (a screenshot always shows all three).
  const bits: string[] = [];
  if (screenshot || row.date) bits.push(dayWords(e.date, todayDate));
  if (screenshot || row.mode) bits.push(MODE_LABEL[e.mode]);
  if (screenshot || row.by) bits.push(memberName(h, e.by));
  const detailCheck = row.dateCheck || row.modeCheck;
  const amountText = row.amount === null ? (row.amountChoices ? 'Pick below' : 'Type the amount') : formatINR(row.amount);
  const label = `${title}, ${row.amount === null ? 'no amount yet' : formatINR(row.amount)}, ${cat}${row.guessed ? ', guessed' : ''}${bits.length ? `, ${bits.join(', ')}` : ''}${skipped ? ', skipped as a possible duplicate' : ''}`;
  const suggest = row.suggestNew && row.cat === row.proposedCat ? row.suggestNew : undefined;

  return (
    <div className={`prow${skipped ? ' skipped' : ''}`} role="group" aria-label={label}>
      <div className="prow-main">
        <button type="button" className="prow-open" disabled={locked} onClick={onEdit} aria-label={`Change ${title}`}>
          <span className="av" aria-hidden="true">
            {categoryIcon(cat)}
          </span>
          <span className="grow t1">{title}</span>
          <span className={`amt num prow-amt${row.amount === null || row.amountCheck ? ' amber-text' : ''}`}>
            {skipped ? <s>{amountText}</s> : amountText}
            {row.amountCheck && row.amount !== null && <span className="check-word"> · check</span>}
          </span>
        </button>
        {skipped && <span className="prow-x-space" aria-hidden="true" />}
        {!skipped && (
          <button type="button" className="icon prow-x" disabled={locked} onClick={() => onRemove(true)} aria-label={`Remove ${title} ${row.amount === null ? '' : formatINR(row.amount)}`.trim()}>
            <CloseIcon />
          </button>
        )}
      </div>
      <div className="prow-sub">
        {skipped && row.dup ? (
          <div className="note warn dup-note">
            {row.dup.inCard ? (
              <>Same as “{row.dup.note}” {formatINR(row.dup.amount)} above? Skipping it. </>
            ) : (
              <>
                Already in Sen? {row.dup.by ? memberName(h, row.dup.by) : 'Someone'} added “{row.dup.note || 'a spend'}” {formatINR(row.dup.amount)}{' '}
                {dayPhrase(row.dup.date, todayDate)}. Skipping it.{' '}
              </>
            )}
            <button type="button" className="link inline" disabled={locked} onClick={onAddAnyway}>
              Add anyway
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              className={`chip pill${row.guessed ? ' guessed-pill' : ''}`}
              disabled={locked}
              onClick={onCategory}
              aria-label={`Category: ${cat}${row.guessed ? ', guessed' : ''}. Change`}
            >
              {cat}
              {row.guessed && ' · guessed'} <span aria-hidden="true">▾</span>
            </button>
            {bits.length > 0 && <p className={`small prow-detail${detailCheck ? ' amber-text' : ' muted'}`}>{bits.join(' · ')}{detailCheck ? ' · check' : ''}</p>}
            {row.amount === null && row.amountChoices && (
              <div className="chips choice-row" role="group" aria-label={`Which amount for ${title}?`}>
                <span className="small amber-text">Which amount?</span>
                {row.amountChoices.map((a) => (
                  <button key={a} type="button" className="chip" disabled={locked} onClick={() => onPick(a)}>
                    {formatINR(a)}
                  </button>
                ))}
              </div>
            )}
            {suggest && (
              <button type="button" className="chip add make-cat" disabled={locked || making !== null} onClick={() => onMake(suggest.name)}>
                {making === suggest.name
                  ? 'Adding…'
                  : suggest.hidden
                    ? `Show the ${suggest.name} category again`
                    : `＋ Make a “${suggest.name}” category`}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function CategorySheet({
  note,
  current,
  onPick,
  onClose,
  addCategory,
}: {
  note: string;
  current: string;
  onPick: (cat: string) => void;
  onClose: () => void;
  addCategory: (name: string) => Promise<string>;
}) {
  const { state } = useHousehold();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const categories = visibleCategories(state.household);
  const add = async () => {
    try {
      onPick(await addCategory(name));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t add it. Try again.');
    }
  };
  return (
    <Sheet title={`Category for ${note}`} onClose={onClose}>
      {adding && (
        <div className="row">
          <input className="in compact" value={name} onChange={(e) => setName(e.target.value)} placeholder="New category" aria-label="New category name" />
          <button type="button" className="btn sm" onClick={() => void add()}>
            Add
          </button>
        </div>
      )}
      {error && <p className="err small">{error}</p>}
      <div className="cats" role="group" aria-label="Category">
        {categories.map((c) => (
          <button type="button" key={c.id} aria-pressed={c.id === current} aria-label={c.name} onClick={() => onPick(c.id)}>
            <span className="cat-emoji" aria-hidden="true">
              {categoryIcon(c.name)}
            </span>
            <span className="cat-name" aria-hidden="true">
              {c.name}
            </span>
          </button>
        ))}
        <button type="button" className="new" aria-pressed={adding} onClick={() => setAdding(!adding)}>
          + New
        </button>
      </div>
      <p className="hint" style={{ margin: 0 }}>
        Sen will remember this for {note}.
      </p>
    </Sheet>
  );
}

function DefaultsSheet({ defaults, onChange, onClose }: { defaults: CardDefaults; onChange: (d: CardDefaults) => void; onClose: () => void }) {
  const { state, today } = useHousehold();
  const todayDate = today();
  const yesterday = addDays(todayDate, -1);
  const [picking, setPicking] = useState(defaults.date !== todayDate && defaults.date !== yesterday);
  const members = state.household.members.map((m) => [m.id, m.name] as const);
  const set = (patch: Partial<CardDefaults>) => onChange({ ...defaults, ...patch });
  const choice = defaults.date === todayDate && !picking ? 'today' : defaults.date === yesterday && !picking ? 'yesterday' : 'other';
  return (
    <Sheet title="For all spends on this card" onClose={onClose}>
      <div className="field-row">
        <span className="lbl">When</span>
        <div className="chips" role="group" aria-label="When">
          <button type="button" className="chip" aria-pressed={choice === 'today'} onClick={() => { setPicking(false); set({ date: todayDate }); }}>
            Today
          </button>
          <button type="button" className="chip" aria-pressed={choice === 'yesterday'} onClick={() => { setPicking(false); set({ date: yesterday }); }}>
            Yesterday
          </button>
          <button type="button" className="chip" aria-pressed={choice === 'other'} onClick={() => setPicking(true)}>
            {choice === 'other' ? shortDate(defaults.date) : 'Pick date…'}
          </button>
        </div>
      </div>
      {picking && (
        <input className="in compact" type="date" value={defaults.date} max={todayDate} onChange={(e) => e.target.value && set({ date: e.target.value })} aria-label="Date" />
      )}
      <div className="field-row">
        <span className="lbl">Paid with</span>
        <Segmented<PaymentMode> label="Paid with" options={MODE_OPTIONS} value={defaults.mode} onChange={(mode) => set({ mode })} />
      </div>
      <div className="field-row">
        <span className="lbl">Paid by</span>
        <Segmented label="Paid by" variant="chips" options={members} value={defaults.by} onChange={(by) => set({ by })} />
      </div>
      <p className="hint" style={{ margin: 0 }}>
        Spends you changed one by one keep their own.
      </p>
      <button type="button" className="btn" onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}
