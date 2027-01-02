import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { addDays } from '../domain/dates';
import { draftFromEntry, draftToEntry, newDraft, walletForMode, type EntryDraft, type EntryKind } from '../domain/entryDraft';
import { isEveryday } from '../domain/ledger';
import { newId, openWallets, visibleCategories } from '../domain/household';
import { availableToMove, walletBalance } from '../domain/ledger';
import { formatINR, paiseToInput, parsePaise, sanitizeAmountInput } from '../domain/money';
import { guessFromNote, quickAddSuggestions, type NoteGuess, type QuickAddSuggestion } from '../domain/quickAdd';
import { CASH_WALLET, HOUSEHOLD_WALLET, type AppState, type PaymentMode } from '../domain/types';
import { MAX_NOTE_LENGTH } from '../domain/validate';
import { formMessage, useHousehold } from '../state/appContext';
import { categoryIcon, MODE_LABEL, moveTitle, shortDate, walletName } from '../ui/helpers';
import { CloseIcon } from '../ui/icons';
import { Segmented } from '../ui/Segmented';

const KIND_OPTIONS = [['expense', 'Spent'], ['contribution', 'Money in'], ['move', 'Move']] as const;
const MODE_OPTIONS = (['upi', 'card', 'bank', 'cash'] as const).map((m) => [m, MODE_LABEL[m]] as const);
const INTO_OPTIONS = [['household', 'Bank & UPI'], ['cash', 'Cash']] as const;

/** The other end of a move when only one end is known: Household, or Cash when leaving Household. */
const otherEnd = (wallet: string) => (wallet === HOUSEHOLD_WALLET ? CASH_WALLET : HOUSEHOLD_WALLET);

type Preset = 'got' | 'back' | 'keep' | 'take' | 'other';

/** Which Move tile a pair of wallets is. */
function presetOf(from: string, to: string): Preset {
  if (from === HOUSEHOLD_WALLET && to === CASH_WALLET) return 'got';
  if (from === CASH_WALLET && to === HOUSEHOLD_WALLET) return 'back';
  if (from === HOUSEHOLD_WALLET && !isEveryday(to)) return 'keep';
  if (!isEveryday(from) && to === HOUSEHOLD_WALLET) return 'take';
  return 'other';
}

/**
 * How /add?kind=… opens: a spend (default), money in (`into=cash` for cash),
 * or a move. ATM and deposit are the Got cash / Put cash back moves; `from` and
 * `to` pick any pair. `again=<id>` copies an entry, dated today.
 */
function initialFromParams(state: AppState, today: string, params: URLSearchParams): EntryDraft {
  const open = new Set(openWallets(state.household).map((w) => w.id));
  const param = (name: string) => {
    const v = params.get(name);
    return v !== null && open.has(v) ? v : null;
  };
  const again = params.get('again');
  const source = again ? state.entries.find((e) => e.id === again) : undefined;
  if (source) {
    const d = draftFromEntry(source, state);
    // A wallet closed since then can't be used again; fall back to the everyday one.
    const from = open.has(d.from) ? d.from : walletForMode(d.mode);
    const to = open.has(d.to) && d.to !== from ? d.to : otherEnd(from);
    return { ...d, date: today, from, to };
  }
  switch (params.get('kind')) {
    case 'contribution':
      return { ...newDraft(state, today, 'contribution'), into: params.get('into') === 'cash' ? 'cash' : 'household' };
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

/**
 * The add form in "draft mode", for Sen's card: it edits one proposed spend and
 * returns it with Done, without saving anything. No kind switch, Delete, quick
 * add or "Save & add another".
 */
export function DraftEditor({ initial, onDone, onCancel }: { initial: EntryDraft; onDone: (d: EntryDraft) => void; onCancel: () => void }) {
  const { state, today, actions } = useHousehold();
  return (
    <EntryFormInner
      state={state}
      today={today()}
      initial={initial}
      fresh={false}
      actions={actions}
      draft={{ onDone, onCancel }}
    />
  );
}

/** Add a new entry (/add, /add?kind=atm …) or change one (/entry/:id). */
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
      fresh={!editing && !params.has('again')}
      actions={actions}
    />
  );
}

function EntryFormInner({
  state,
  today,
  initial,
  editing,
  fresh,
  actions,
  draft,
}: {
  state: AppState;
  today: string;
  initial: EntryDraft;
  editing?: { id: string; createdAt: number };
  /** A brand-new entry (not editing, not Add again): offers quick-add chips and guesses the category from the note. */
  fresh: boolean;
  actions: ReturnType<typeof useHousehold>['actions'];
  /** Draft mode (Sen's card): Done returns the checked draft; nothing is saved. */
  draft?: { onDone: (d: EntryDraft) => void; onCancel: () => void };
}) {
  const navigate = useNavigate();
  const [d, setD] = useState<EntryDraft>(initial);
  const [error, setError] = useState('');
  const [addingCat, setAddingCat] = useState(false);
  const [newCat, setNewCat] = useState('');
  const [choosingFrom, setChoosingFrom] = useState(!isEveryday(initial.from) && initial.kind === 'expense');
  const [pickingDate, setPickingDate] = useState(false);
  const [otherMove, setOtherMove] = useState(initial.kind === 'move' && presetOf(initial.from, initial.to) === 'other');
  // While a save or delete is on its way to the server.
  const [busy, setBusy] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const catsRef = useRef<HTMLDivElement>(null);
  // Category from the note: stops once a category is picked by hand (or by a chip), and the
  // mode is only guessed while the user hasn't changed it. `modeBase` is the mode to go back to.
  const [catPicked, setCatPicked] = useState(!fresh);
  const [modeTouched, setModeTouched] = useState(!fresh);
  const [modeBase, setModeBase] = useState(initial.mode);
  const [guess, setGuess] = useState<NoteGuess | null>(null);
  // Bumped by a quick-add chip: focus the amount and select it, so typing replaces it.
  const [selectAmount, setSelectAmount] = useState(0);
  useEffect(() => {
    if (selectAmount === 0) return;
    amountRef.current?.focus();
    amountRef.current?.select();
  }, [selectAmount]);
  const suggestions = useMemo(
    () => (fresh ? quickAddSuggestions(state.entries, state.household, today) : []),
    [fresh, state.entries, state.household, today],
  );
  const h = state.household;
  const members = h.members.map((m) => [m.id, m.name] as const);
  const yesterday = addDays(today, -1);

  // Open wallets, plus a closed one this entry already used (so an old entry stays editable).
  const used = new Set(editing ? [initial.from, initial.kind === 'move' ? initial.to : ''] : []);
  const pickable = h.wallets.filter((w) => !w.closed || used.has(w.id));
  const pots = pickable.filter((w) => !isEveryday(w.id));

  const set = (patch: Partial<EntryDraft>) => {
    setD((prev) => ({ ...prev, ...patch }));
    setError('');
  };

  /** Switching kind keeps the amount, date and note. A spend goes back to its payment mode's wallet. */
  const setKind = (kind: EntryKind) => {
    if (kind === d.kind) return;
    if (kind === 'move') set({ kind, from: HOUSEHOLD_WALLET, to: CASH_WALLET });
    else if (kind === 'expense') set({ kind, from: walletForMode(d.mode) });
    else set({ kind, into: d.into ?? 'household' });
  };

  /** Cash always comes out of Cash in hand; switching away from cash goes back to Bank & UPI. */
  const modePatch = (mode: PaymentMode): Partial<EntryDraft> =>
    mode === 'cash' ? { mode, from: CASH_WALLET } : { mode, from: d.from === CASH_WALLET ? HOUSEHOLD_WALLET : d.from };
  const setMode = (mode: PaymentMode) => {
    setModeTouched(true);
    set(modePatch(mode));
  };

  /** A category picked by hand always wins and stops guessing for this entry. */
  const pickCategory = (cat: string | null) => {
    setCatPicked(true);
    setGuess(null);
    set({ cat });
  };

  /** Typing a note on a new spend guesses its category (and mode) until one is picked by hand. */
  const setNote = (note: string) => {
    if (!fresh || d.kind !== 'expense' || catPicked) {
      set({ note });
      return;
    }
    const g = guessFromNote(state.entries, h, note);
    setGuess(g);
    const patch: Partial<EntryDraft> = { note, cat: g?.cat ?? null };
    if (!modeTouched) Object.assign(patch, modePatch(g?.mode ?? modeBase));
    set(patch);
  };

  /** A quick-add chip fills the form (it doesn't save); the amount is selected so typing replaces it. */
  const applySuggestion = (s: QuickAddSuggestion) => {
    setCatPicked(true);
    setModeTouched(true);
    setGuess(null);
    setChoosingFrom(false);
    setPickingDate(false);
    set({ cat: s.cat, mode: s.mode, from: walletForMode(s.mode), note: s.note, amount: paiseToInput(s.amount), date: today, by: state.me });
    setSelectAmount((n) => n + 1);
  };

  const choosePreset = (p: Preset) => {
    setOtherMove(p === 'other');
    const pot = pots.find((w) => !w.closed)?.id;
    if (p === 'got') set({ from: HOUSEHOLD_WALLET, to: CASH_WALLET });
    else if (p === 'back') set({ from: CASH_WALLET, to: HOUSEHOLD_WALLET });
    else if (p === 'keep' && pot) set({ from: HOUSEHOLD_WALLET, to: isEveryday(d.to) ? pot : d.to });
    else if (p === 'take' && pot) set({ from: isEveryday(d.from) ? pot : d.from, to: HOUSEHOLD_WALLET });
  };

  const close = () => (draft ? draft.onCancel() : navigate('/', { replace: true }));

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

  const submit = (another: boolean) => {
    const result = draftToEntry(d, state, today, editing ?? { id: newId(), createdAt: Date.now() });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (draft) {
      draft.onDone(d);
      return;
    }
    void run(async () => {
      await actions.saveEntry(result.entry);
      actions.showSaved(editing ? 'Listo! Entry updated' : 'Listo! Entry saved');
      if (another) {
        // Keep the kind, date, payer and wallets; start the next one empty.
        setD((prev) => ({ ...prev, amount: '', cat: null, note: '' }));
        if (fresh) {
          setCatPicked(false);
          setModeTouched(false);
          setModeBase(d.mode);
          setGuess(null);
        }
        setBusy(false);
        amountRef.current?.focus();
      } else {
        close();
      }
    });
  };

  const save = (ev: FormEvent) => {
    ev.preventDefault();
    submit(false);
  };

  /** Delete straight away; the toast offers Undo instead of asking first. */
  const remove = () =>
    void run(async () => {
      const entry = state.entries.find((e) => e.id === editing?.id);
      if (!entry) return;
      await actions.removeEntry(entry);
      close();
    });

  const addCategory = () =>
    void run(async () => {
      const catId = await actions.addCategory(newCat);
      pickCategory(catId);
      setAddingCat(false);
      setNewCat('');
      setBusy(false);
    });

  const categories = visibleCategories(h);
  const current = d.cat ? h.categories.find((c) => c.id === d.cat) : undefined;
  if (current?.hidden) categories.push(current); // editing an entry whose category was hidden later

  // UPI, card and bank come out of Bank & UPI or a pot; cash only out of Cash in hand.
  const expenseWallets = pickable.filter((w) => w.id !== CASH_WALLET).map((w) => [w.id, walletName(h, w.id)] as const);
  const walletOptions = pickable.map((w) => [w.id, walletName(h, w.id)] as const);
  const potOptions = pots.map((w) => [w.id, w.name] as const);
  const amount = parsePaise(d.amount);
  const moveAvailable = d.kind === 'move' ? availableToMove(state.entries, d.from, d.date || today, editing?.id) : 0;
  const cashNow = walletBalance(state.entries, CASH_WALLET, d.date || today, editing?.id);
  const cashWarning =
    d.kind === 'expense' && d.mode === 'cash' && ((amount !== null && amount > cashNow) || (!editing && initial.mode === 'cash'));
  const cashEmptyMove = d.kind === 'move' && d.from === CASH_WALLET && moveAvailable <= 0;
  const preset = otherMove ? 'other' : presetOf(d.from, d.to);

  const saveLabel = draft ? 'Done' : editing ? 'Save changes' : amount !== null && amount > 0 ? `Save ${formatINR(amount)}` : 'Save';
  const dateChoice = d.date === today ? 'today' : d.date === yesterday ? 'yesterday' : 'other';

  const tile = (p: Preset, emoji: string, title: string, sub: string, disabled = false) => (
    <button type="button" className="tile" aria-pressed={preset === p} disabled={disabled} onClick={() => choosePreset(p)}>
      <span className="tile-emoji" aria-hidden="true">
        {emoji}
      </span>
      <span className="grow">
        <b>{title}</b>
        <span className="tile-sub">{sub}</span>
      </span>
    </button>
  );

  return (
    <form className="sheet" onSubmit={save} noValidate>
      {!draft && <title>{editing ? 'Change entry · Sen' : 'Add · Sen'}</title>}
      <div className="row between">
        <button type="button" className="icon" style={{ marginLeft: -10 }} aria-label="Close" onClick={close}>
          <CloseIcon />
        </button>
        {draft ? (
          <b style={{ fontSize: 18 }}>Change before saving</b>
        ) : editing ? (
          <b style={{ fontSize: 18 }}>Change entry</b>
        ) : (
          <span />
        )}
        {editing ? (
          <button type="button" className="link danger" style={{ paddingRight: 0 }} disabled={busy} onClick={() => remove()}>
            Delete
          </button>
        ) : (
          <span style={{ width: 44 }} />
        )}
      </div>

      <label className="amtbox">
        <span aria-hidden="true">₹</span>
        <input
          ref={amountRef}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={d.amount}
          onChange={(e) => set({ amount: sanitizeAmountInput(e.target.value) })}
          aria-label="Amount in rupees"
          style={{ width: `${Math.max(1, d.amount.length) + 0.5}ch` }}
          enterKeyHint="done"
          autoFocus={!editing}
        />
      </label>

      {!draft && <Segmented label="Kind of entry" options={KIND_OPTIONS} value={d.kind} onChange={setKind} />}

      {d.kind === 'expense' && suggestions.length > 0 && (
        <div className="field-row">
          <span className="lbl" id="quick-add-label">
            Quick add
          </span>
          <div className="quick" role="group" aria-labelledby="quick-add-label">
            {suggestions.map((s) => (
              <button type="button" key={s.key} className="chip" onClick={() => applySuggestion(s)}>
                <span aria-hidden="true">{categoryIcon(h.categories.find((c) => c.id === s.cat)?.name ?? '')} </span>
                {s.label} {formatINR(s.amount)} · {MODE_LABEL[s.mode]}
              </button>
            ))}
          </div>
        </div>
      )}

      {fresh && d.kind === 'expense' && (
        <p className="hint tell-sen">
          Have a list or a screenshot? <Link to="/sen">Tell Sen</Link>
        </p>
      )}

      <div className="field-row">
        <span className="lbl">When</span>
        <div className="chips" role="group" aria-label="When">
          <button type="button" className="chip" aria-pressed={dateChoice === 'today'} onClick={() => { set({ date: today }); setPickingDate(false); }}>
            Today
          </button>
          <button type="button" className="chip" aria-pressed={dateChoice === 'yesterday'} onClick={() => { set({ date: yesterday }); setPickingDate(false); }}>
            Yesterday
          </button>
          <button type="button" className="chip" aria-pressed={dateChoice === 'other'} onClick={() => setPickingDate(true)}>
            {dateChoice === 'other' ? shortDate(d.date) : 'Pick date…'}
          </button>
        </div>
      </div>
      {(pickingDate || dateChoice === 'other') && (
        <input className="in compact" type="date" value={d.date} max={today} onChange={(e) => set({ date: e.target.value })} aria-label="Date" />
      )}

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
          <div className="cats" role="group" aria-label="Category" ref={catsRef}>
            {categories.map((c) => (
              <button type="button" key={c.id} aria-pressed={c.id === d.cat} aria-label={c.name} onClick={() => pickCategory(c.id)}>
                <span className="cat-emoji" aria-hidden="true">
                  {categoryIcon(c.name)}
                </span>
                <span className="cat-name" aria-hidden="true">
                  {c.name}
                </span>
              </button>
            ))}
            <button type="button" className="new" aria-pressed={addingCat} onClick={() => setAddingCat(!addingCat)}>
              + New
            </button>
          </div>
          {guess && guess.cat === d.cat && current && (
            <p className="hint row guessed" style={{ gap: 4 }}>
              <span>
                <b>{current.name}</b> · guessed from “{guess.from}” ·
              </span>
              <button
                type="button"
                className="link"
                style={{ paddingLeft: 2 }}
                aria-label="Change the guessed category"
                onClick={() => {
                  pickCategory(null);
                  catsRef.current?.querySelector('button')?.focus();
                }}
              >
                change
              </button>
            </p>
          )}
          <div className="field-row inline">
            <span className="lbl">Paid with</span>
            <Segmented label="Paid with" options={MODE_OPTIONS} value={d.mode} onChange={setMode} />
          </div>
          {d.mode === 'card' && <p className="hint">Counts on the day you swipe. Don’t add the card bill.</p>}
          {cashWarning && (
            <div className="note grey">
              {cashNow < 0
                ? `Cash in hand is short by ${formatINR(-cashNow)}. You can add it as money in (cash).`
                : `Cash in hand shows ${formatINR(cashNow)}. That’s fine. You can add the cash you got later.`}
            </div>
          )}
          {d.mode !== 'cash' && pots.length > 0 && (
            <div className="field-row">
              {choosingFrom ? (
                <>
                  <span className="lbl">Pay from</span>
                  <Segmented label="Pay from" variant="chips" options={expenseWallets} value={d.from} onChange={(from) => set({ from })} />
                </>
              ) : (
                <p className="small row" style={{ gap: 4 }}>
                  Paying from {walletName(h, d.from)} ·
                  <button type="button" className="link" style={{ paddingLeft: 2 }} onClick={() => setChoosingFrom(true)}>
                    change
                  </button>
                </p>
              )}
            </div>
          )}
          <div className="field-row inline">
            <span className="lbl">Paid by</span>
            <Segmented label="Paid by" variant="chips" options={members} value={d.by} onChange={(by) => set({ by })} />
          </div>
        </>
      )}

      {d.kind === 'contribution' && (
        <>
          <div className="field-row inline">
            <span className="lbl">Who gave it?</span>
            <Segmented label="Who gave it" variant="chips" options={members} value={d.by} onChange={(by) => set({ by })} />
          </div>
          <div className="field-row inline">
            <span className="lbl">Came as</span>
            <Segmented label="Came as" variant="chips" options={INTO_OPTIONS} value={d.into ?? 'household'} onChange={(into) => set({ into })} />
          </div>
        </>
      )}

      {d.kind === 'move' && (
        <>
          <div className="tiles" role="group" aria-label="What kind of move">
            {tile('got', '💵', 'Got cash', 'From ATM or bank')}
            {tile('back', '🏦', 'Put cash back', 'Cash in hand → Bank & UPI')}
            {tile('keep', '🎯', 'Keep aside', pots.length ? 'Into a pot' : 'Make a pot first', pots.length === 0)}
            {tile('take', '↩', 'Take back', pots.length ? 'From a pot' : 'No pots yet', pots.length === 0)}
          </div>
          {preset === 'keep' && (
            <Segmented label="Into pot" variant="chips" options={potOptions} value={d.to} onChange={(to) => set({ to })} />
          )}
          {preset === 'take' && (
            <Segmented label="From pot" variant="chips" options={potOptions} value={d.from} onChange={(from) => set({ from })} />
          )}
          {preset === 'other' ? (
            <>
              <div className="field-row">
                <span className="lbl">From</span>
                <Segmented
                  label="Move from"
                  variant="chips"
                  options={walletOptions}
                  value={d.from}
                  onChange={(from) => set({ from, to: from === d.to ? otherEnd(from) : d.to })}
                />
              </div>
              <div className="field-row">
                <span className="lbl">To</span>
                <Segmented
                  label="Move to"
                  variant="chips"
                  options={walletOptions.filter(([id]) => id !== d.from)}
                  value={d.to}
                  onChange={(to) => set({ to })}
                />
              </div>
            </>
          ) : (
            <button type="button" className="link" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={() => setOtherMove(true)}>
              Other…
            </button>
          )}
          {cashEmptyMove ? (
            <div className="note grey">
              {moveAvailable < 0 ? `Cash in hand is short by ${formatINR(-moveAvailable)}. ` : 'Cash in hand is at ₹0.00. '}
              <Link to="/add?kind=contribution&into=cash" replace>
                You can add it as money in (cash).
              </Link>
            </div>
          ) : (
            <div className="note grey">
              <b>{moveTitle(h, d.from, d.to)}.</b> {walletName(h, d.from)} has {formatINR(moveAvailable)}. Moving money isn’t spending.
            </div>
          )}
        </>
      )}

      <input
        className="in compact"
        value={d.note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={d.kind === 'contribution' ? 'Note, e.g. salary, from shop, sent from Dubai' : 'Note, e.g. sabzi, Swiggy'}
        aria-label="Note (optional)"
        maxLength={MAX_NOTE_LENGTH}
      />
      {d.kind === 'contribution' && <div className="note">Money in isn’t spending. The month’s spending comes out of it.</div>}

      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="grow" />
      {/* Kept at the bottom of the screen, so Save is always in reach without scrolling. */}
      <div className="save-bar">
        <button className="btn save grow" type="submit" disabled={busy}>
          {busy ? 'Saving…' : saveLabel}
        </button>
        {draft ? null : editing ? (
          <Link to={`/add?again=${encodeURIComponent(editing.id)}`} replace className="btn alt save-second">
            Add again
          </Link>
        ) : (
          <button type="button" className="btn alt save-second" disabled={busy} onClick={() => submit(true)}>
            Save &amp; add another
          </button>
        )}
      </div>
    </form>
  );
}
