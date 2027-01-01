import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { draftFromEntry, draftToEntry, newDraft, walletForMode, type EntryDraft, type EntryKind } from '../domain/entryDraft';
import { newId, openWallets, visibleCategories } from '../domain/household';
import { availableToMove } from '../domain/ledger';
import { formatINR, parsePaise, sanitizeAmountInput } from '../domain/money';
import { CASH_WALLET, HOUSEHOLD_WALLET, type AppState, type PaymentMode } from '../domain/types';
import { MAX_NOTE_LENGTH } from '../domain/validate';
import { formMessage, useHousehold } from '../state/appContext';
import { MODE_LABEL, moveTitle, walletName } from '../ui/helpers';
import { Segmented } from '../ui/Segmented';

const KIND_OPTIONS = [['expense', 'Expense'], ['contribution', 'Contribute'], ['move', 'Move']] as const;
const MODE_OPTIONS = (['upi', 'card', 'bank', 'cash'] as const).map((m) => [m, MODE_LABEL[m]] as const);

/** The other end of a move when only one end is known: Household, or Cash when leaving Household. */
const otherEnd = (wallet: string) => (wallet === HOUSEHOLD_WALLET ? CASH_WALLET : HOUSEHOLD_WALLET);

/**
 * How /add?kind=… opens: an expense (default), a contribution, or a move. ATM
 * and deposit are moves between Household and Cash; `from` and `to` pick any pair.
 */
function initialFromParams(state: AppState, today: string, params: URLSearchParams): EntryDraft {
  const open = new Set(openWallets(state.household).map((w) => w.id));
  const param = (name: string) => {
    const v = params.get(name);
    return v !== null && open.has(v) ? v : null;
  };
  switch (params.get('kind')) {
    case 'contribution':
      return newDraft(state, today, 'contribution');
    case 'atm':
      return newDraft(state, today, 'move', { from: HOUSEHOLD_WALLET, to: CASH_WALLET });
    case 'deposit':
      return newDraft(state, today, 'move', { from: CASH_WALLET, to: HOUSEHOLD_WALLET });
    case 'move': {
      const from = param('from') ?? (param('to') === HOUSEHOLD_WALLET ? CASH_WALLET : HOUSEHOLD_WALLET);
      const to = param('to');
      return newDraft(state, today, 'move', { from, to: to && to !== from ? to : otherEnd(from) });
    }
    default:
      return newDraft(state, today, 'expense');
  }
}

/** Add a new entry (/add, /add?kind=atm …) or edit one (/entry/:id). */
export function EntryForm() {
  const { state, today, actions } = useHousehold();
  const { id } = useParams();
  const [params] = useSearchParams();
  const editing = id ? state.entries.find((e) => e.id === id) : undefined;
  if (id && !editing) return <Navigate to="/" replace />;
  return (
    <EntryFormInner
      key={id ?? `new-${params.toString()}`}
      state={state}
      today={today()}
      initial={editing ? draftFromEntry(editing, state) : initialFromParams(state, today(), params)}
      editing={editing ? { id: editing.id, createdAt: editing.createdAt } : undefined}
      actions={actions}
    />
  );
}

function EntryFormInner({
  state,
  today,
  initial,
  editing,
  actions,
}: {
  state: AppState;
  today: string;
  initial: EntryDraft;
  editing?: { id: string; createdAt: number };
  actions: ReturnType<typeof useHousehold>['actions'];
}) {
  const navigate = useNavigate();
  const [d, setD] = useState<EntryDraft>(initial);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [addingCat, setAddingCat] = useState(false);
  const [newCat, setNewCat] = useState('');
  // While a save or delete is on its way to the server.
  const [busy, setBusy] = useState(false);
  // When the form opened, for the "Saved in X s" message. Captured once.
  const [openedAt] = useState(() => Date.now());
  const h = state.household;
  const members = h.members.map((m) => [m.id, m.name] as const);

  // Open wallets, plus a closed one this entry already used (so an old entry stays editable).
  const used = new Set(editing ? [initial.from, initial.kind === 'move' ? initial.to : ''] : []);
  const pickable = h.wallets.filter((w) => !w.closed || used.has(w.id));

  const set = (patch: Partial<EntryDraft>) => {
    setD((prev) => ({ ...prev, ...patch }));
    setError('');
  };

  /** Switching kind keeps the amount, date and note. An expense goes back to its payment mode's wallet. */
  const setKind = (kind: EntryKind) => {
    if (kind === d.kind) return;
    if (kind === 'move') set({ kind, from: HOUSEHOLD_WALLET, to: CASH_WALLET });
    else if (kind === 'expense') set({ kind, from: walletForMode(d.mode) });
    else set({ kind });
  };

  /** Cash always comes out of the Cash wallet; switching away from cash goes back to Household. */
  const setMode = (mode: PaymentMode) => {
    if (mode === 'cash') set({ mode, from: CASH_WALLET });
    else set({ mode, from: d.from === CASH_WALLET ? HOUSEHOLD_WALLET : d.from });
  };

  const close = () => navigate('/', { replace: true });

  /** Run a server action; on failure stay on the form and say why (or let the toast say it). */
  const run = async (f: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await f();
    } catch (e) {
      const message = formMessage(e);
      if (message) setError(message);
      setBusy(false);
    }
  };

  const save = (ev: FormEvent) => {
    ev.preventDefault();
    const result = draftToEntry(d, state, today, editing ?? { id: newId(), createdAt: Date.now() });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    void run(async () => {
      await actions.saveEntry(result.entry);
      actions.showToast(editing ? 'Entry updated' : `Saved in ${((Date.now() - openedAt) / 1000).toFixed(1)} s`);
      close();
    });
  };

  const remove = (id: string) =>
    void run(async () => {
      await actions.deleteEntry(id);
      actions.showToast('Entry deleted');
      close();
    });

  const addCategory = () =>
    void run(async () => {
      const catId = await actions.addCategory(newCat);
      set({ cat: catId });
      setAddingCat(false);
      setNewCat('');
      setBusy(false);
    });

  const categories = visibleCategories(h);
  const current = d.cat ? h.categories.find((c) => c.id === d.cat) : undefined;
  if (current?.hidden) categories.push(current); // editing an entry whose category was hidden later

  // UPI, card and bank come out of Household or a reserved wallet; cash only out of Cash.
  const expenseWallets = pickable.filter((w) => w.id !== CASH_WALLET).map((w) => [w.id, w.name] as const);
  const walletOptions = pickable.map((w) => [w.id, w.name] as const);
  const amount = parsePaise(d.amount);
  const moveName = moveTitle(h, d.from, d.to);
  const moveAvailable = d.kind === 'move' ? availableToMove(state.entries, d.from, d.date || today, editing?.id) : 0;
  const householdNow = availableToMove(state.entries, HOUSEHOLD_WALLET, today, editing?.id);

  let saveLabel: string;
  if (editing) saveLabel = 'Save changes';
  else if (d.kind === 'expense') saveLabel = 'Save expense';
  else if (d.kind === 'contribution') saveLabel = 'Save contribution';
  else if (moveName === 'ATM withdrawal') saveLabel = 'Save ATM withdrawal';
  else if (moveName === 'Cash deposit') saveLabel = 'Save cash deposit';
  else saveLabel = 'Move money';

  return (
    <form className="sheet" onSubmit={save} noValidate>
      <title>{editing ? 'Edit entry · Sen' : 'Add entry · Sen'}</title>
      <div className="row between">
        <button type="button" className="link" style={{ paddingLeft: 0 }} onClick={close}>
          Cancel
        </button>
        <b style={{ fontSize: 17 }}>{editing ? 'Edit entry' : 'New entry'}</b>
        {editing ? (
          <button type="button" className="link danger" style={{ paddingRight: 0 }} onClick={() => setConfirmDelete(true)}>
            Delete
          </button>
        ) : (
          <span style={{ width: 60 }} />
        )}
      </div>

      {confirmDelete && editing && (
        <div className="confirm" role="alertdialog" aria-label="Delete this entry?">
          <b>Delete this entry?</b>
          <div className="row">
            <button type="button" className="btn sm alt grow" onClick={() => setConfirmDelete(false)}>
              Keep
            </button>
            <button type="button" className="btn sm danger grow" disabled={busy} onClick={() => remove(editing.id)}>
              Delete
            </button>
          </div>
        </div>
      )}

      <Segmented label="Kind of entry" options={KIND_OPTIONS} value={d.kind} onChange={setKind} />

      <label className="amtbox">
        <span aria-hidden="true">₹</span>
        <input
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={d.amount}
          onChange={(e) => set({ amount: sanitizeAmountInput(e.target.value) })}
          aria-label="Amount in rupees"
          enterKeyHint="done"
          autoFocus={!editing}
        />
      </label>

      {d.kind === 'expense' && (
        <>
          {addingCat && (
            <div className="row">
              <input className="in compact" value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="New category" aria-label="New category name" autoFocus />
              <button type="button" className="btn sm" onClick={addCategory}>
                Add
              </button>
            </div>
          )}
          <div className="cats" role="group" aria-label="Category">
            {categories.map((c) => (
              <button type="button" key={c.id} aria-pressed={c.id === d.cat} onClick={() => set({ cat: c.id })}>
                {c.name}
              </button>
            ))}
            <button type="button" className="new" aria-pressed={addingCat} onClick={() => setAddingCat(!addingCat)}>
              + New
            </button>
          </div>
          <Segmented label="Payment mode" options={MODE_OPTIONS} value={d.mode} onChange={setMode} />
          <div className="labelled-row">
            <span className="lbl">From</span>
            {d.mode === 'cash' ? (
              <span className="muted small">Cash wallet (cash is always paid from Cash)</span>
            ) : (
              <Segmented label="From wallet" variant="chips" options={expenseWallets} value={d.from} onChange={(from) => set({ from })} />
            )}
          </div>
          <div className="labelled-row">
            <span className="lbl">Paid by</span>
            <Segmented label="Paid by" variant="chips" options={members} value={d.by} onChange={(by) => set({ by })} />
          </div>
        </>
      )}

      {d.kind === 'contribution' && (
        <>
          <div className="lbl">Who is putting money in?</div>
          <Segmented label="Who contributed" options={members} value={d.by} onChange={(by) => set({ by })} />
          <div className="note">Goes into Household, on top of the {formatINR(householdNow)} already there. Not counted as spending.</div>
        </>
      )}

      {d.kind === 'move' && (
        <>
          <div className="labelled-row">
            <span className="lbl">From</span>
            <Segmented
              label="Move from"
              variant="chips"
              options={walletOptions}
              value={d.from}
              onChange={(from) => set({ from, to: from === d.to ? otherEnd(from) : d.to })}
            />
          </div>
          <div className="labelled-row">
            <span className="lbl">To</span>
            <Segmented
              label="Move to"
              variant="chips"
              options={walletOptions.filter(([id]) => id !== d.from)}
              value={d.to}
              onChange={(to) => set({ to })}
            />
          </div>
          <div className={`note ${amount !== null && amount > moveAvailable ? 'grey' : ''}`}>
            <b>{moveName}.</b> {walletName(h, d.from)} has {formatINR(moveAvailable)} to move. Not counted as spending.
          </div>
        </>
      )}

      <div className="row">
        <input
          className="in compact"
          type="date"
          value={d.date}
          max={today}
          onChange={(e) => set({ date: e.target.value })}
          aria-label="Date"
          style={{ width: 'auto', flex: 'none' }}
        />
        <input className="in compact" value={d.note} onChange={(e) => set({ note: e.target.value })} placeholder="Note (optional)" aria-label="Note (optional)" maxLength={MAX_NOTE_LENGTH} />
      </div>

      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="grow" />
      <button className="btn" type="submit" style={{ fontWeight: 700 }} disabled={busy}>
        {busy ? 'Saving…' : saveLabel}
      </button>
    </form>
  );
}
