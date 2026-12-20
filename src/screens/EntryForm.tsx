import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { draftFromEntry, draftToEntry, newDraft, type EntryDraft, type EntryKind } from '../domain/entryDraft';
import { newId, visibleCategories } from '../domain/household';
import { formatINR, parsePaise, sanitizeAmountInput } from '../domain/money';
import type { AppState, PaymentMode } from '../domain/types';
import { MAX_NOTE_LENGTH } from '../domain/validate';
import { formMessage, useHousehold } from '../state/appContext';
import { MODE_LABEL, memberName } from '../ui/helpers';
import { Segmented } from '../ui/Segmented';

const KIND_OPTIONS = [['expense', 'Expense'], ['atm', 'ATM'], ['transfer', 'Transfer']] as const;
const MODE_OPTIONS = (['upi', 'card', 'bank', 'cash'] as const).map((m) => [m, MODE_LABEL[m]] as const);
const GIVE_OPTIONS = (['cash', 'upi', 'bank'] as const).map((m) => [m, MODE_LABEL[m]] as const);

function explain(d: EntryDraft, state: AppState): string {
  const h = state.household;
  if (d.kind === 'atm') {
    const p = parsePaise(d.amount);
    return `Adds ${p ? formatINR(p) : 'this amount'} to ${memberName(h, d.by)}’s cash wallet. It isn’t counted as spending; what you spend in cash is.`;
  }
  if (d.tkind === 'card') return 'Not counted as spending. The purchases on the card are what count, so add those as expenses.';
  return `Not counted as spending.${d.mode === 'cash' ? ` Cash moves from ${memberName(h, d.by)}’s wallet to ${memberName(h, d.to)}’s.` : ''}`;
}

/** Add a new entry (/add, /add?kind=atm) or edit one (/entry/:id). */
export function EntryForm() {
  const { state, today, actions } = useHousehold();
  const { id } = useParams();
  const [params] = useSearchParams();
  const editing = id ? state.entries.find((e) => e.id === id) : undefined;
  if (id && !editing) return <Navigate to="/" replace />;
  return (
    <EntryFormInner
      key={id ?? 'new'}
      state={state}
      today={today()}
      initial={editing ? draftFromEntry(editing, state) : newDraft(state, today(), params.get('kind') === 'atm' ? 'atm' : 'expense')}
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

  const set = (patch: Partial<EntryDraft>) => {
    setD((prev) => ({ ...prev, ...patch }));
    setError('');
  };

  // Expenses default to the last-used payment mode; money handed to a member defaults to cash.
  const expenseMode: PaymentMode = initial.kind === 'expense' ? initial.mode : state.lastMode;
  const modeFor = (kind: EntryKind, tkind: EntryDraft['tkind']): PaymentMode =>
    kind === 'transfer' && tkind === 'member' ? (initial.kind === 'transfer' && initial.tkind === 'member' ? initial.mode : 'cash') : expenseMode;
  const setKind = (kind: EntryKind) => set({ kind, mode: modeFor(kind, d.tkind) });
  const setTransferKind = (tkind: EntryDraft['tkind']) => set({ tkind, mode: modeFor('transfer', tkind) });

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

  const saveLabel = editing ? 'Save changes' : { expense: 'Save expense', atm: 'Save ATM withdrawal', transfer: 'Save transfer' }[d.kind];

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
            <button
              type="button"
              className="btn sm danger grow"
              disabled={busy}
              onClick={() => remove(editing.id)}
            >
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
          <Segmented label="Payment mode" options={MODE_OPTIONS} value={d.mode} onChange={(mode) => set({ mode })} />
          <div className="labelled-row">
            <span className="lbl" style={{ width: 'auto' }}>
              Paid by
            </span>
            <Segmented label="Paid by" variant="chips" options={members} value={d.by} onChange={(by) => set({ by })} />
          </div>
        </>
      )}

      {d.kind === 'atm' && (
        <>
          <div className="lbl">Who withdrew?</div>
          <Segmented label="Who withdrew" options={members} value={d.by} onChange={(by) => set({ by })} />
          <div className="note">{explain(d, state)}</div>
        </>
      )}

      {d.kind === 'transfer' && (
        <>
          <Segmented
            label="Kind of transfer"
            options={[['card', 'Credit card bill'], ['member', 'To a member']] as const}
            value={d.tkind}
            onChange={setTransferKind}
          />
          <div className="labelled-row">
            <span className="lbl">{d.tkind === 'member' ? 'From' : 'Paid by'}</span>
            <div className="grow">
              <Segmented label={d.tkind === 'member' ? 'From' : 'Paid by'} options={members} value={d.by} onChange={(by) => set({ by })} />
            </div>
          </div>
          {d.tkind === 'member' && (
            <>
              <div className="labelled-row">
                <span className="lbl">To</span>
                <div className="grow">
                  <Segmented label="To" options={members} value={d.to} onChange={(to) => set({ to })} />
                </div>
              </div>
              <div className="labelled-row">
                <span className="lbl">Given as</span>
                <div className="grow">
                  <Segmented label="Given as" options={GIVE_OPTIONS} value={d.mode === 'card' ? 'cash' : d.mode} onChange={(mode) => set({ mode })} />
                </div>
              </div>
            </>
          )}
          <div className="note grey">{explain(d, state)}</div>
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
