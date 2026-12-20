import { useState, type FormEvent } from 'react';
import { MAX_MEMBERS } from '../domain/household';
import { cashWallets } from '../domain/ledger';
import { formatINR } from '../domain/money';
import { formMessage, useHousehold } from '../state/appContext';
import { copyText, formatCode, memberColor } from '../ui/helpers';

export function Household() {
  const { state, actions } = useHousehold();
  const { household: h, entries, me } = state;
  const [copied, setCopied] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [newCat, setNewCat] = useState('');
  const [error, setError] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);
  const wallets = new Map(cashWallets(entries, h.members).map((w) => [w.id, w.balance]));

  /** Run a server action. Resolves true if it worked; otherwise shows why. */
  const attempt = async (f: () => Promise<unknown>) => {
    try {
      await f();
      setError('');
      return true;
    } catch (e) {
      setError(formMessage(e) ?? '');
      return false;
    }
  };

  const copy = async () => {
    await copyText(h.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const submitRename = async (ev: FormEvent) => {
    ev.preventDefault();
    if (renaming && (await attempt(() => actions.renameCategory(renaming, renameText)))) setRenaming(null);
  };

  const submitNewCat = async (ev: FormEvent) => {
    ev.preventDefault();
    const name = newCat.trim();
    if (name && (await attempt(() => actions.addCategory(name)))) {
      actions.showToast(`Added ${name}`);
      setNewCat('');
    }
  };

  return (
    <main className="page">
      <h1>{h.name}</h1>

      <section className="card">
        <div className="lbl">Household code</div>
        <div className="code num">{formatCode(h.code)}</div>
        <div className="row">
          <button type="button" className="btn sm grow" onClick={copy}>
            {copied ? 'Code copied' : 'Copy code'}
          </button>
          <button
            type="button"
            className="btn sm alt grow"
            onClick={async () => {
              if (await attempt(() => actions.newCode())) setCopied(false);
            }}
          >
            New code
          </button>
        </div>
        <p className="muted small">
          Family members join with this code on their own phones. A new code stops new joins with the old one; phones that
          already joined stay in.
        </p>
      </section>

      <h2>
        Members ({h.members.length} of {MAX_MEMBERS})
      </h2>
      <div className="list">
        {h.members.map((m) => {
          const cash = wallets.get(m.id) ?? 0;
          return (
            <div className="lrow" key={m.id}>
              <span className="dot" style={{ background: memberColor(h, m.id), width: 12, height: 12 }} />
              <span className="grow">
                <b style={{ fontWeight: 600 }}>{m.name}</b>{' '}
                <span className="muted small">{m.id === me ? '(you)' : m.joined ? '' : 'Not joined yet'}</span>
              </span>
              <span className={`small num ${cash < 0 ? 'neg' : 'muted'}`} style={{ paddingRight: 8 }}>
                Cash {formatINR(cash)}
              </span>
            </div>
          );
        })}
      </div>

      <h2>Categories</h2>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="list">
        {h.categories.map((c) =>
          renaming === c.id ? (
            <form className="lrow" key={c.id} onSubmit={submitRename}>
              <input
                className="in compact grow"
                value={renameText}
                onChange={(e) => setRenameText(e.target.value)}
                aria-label={`New name for ${c.name}`}
                autoFocus
              />
              <button className="btn sm" type="submit">
                Save
              </button>
            </form>
          ) : (
            <div className="lrow" key={c.id}>
              <span className={`grow ${c.hidden ? 'muted' : ''}`}>
                {c.name}
                {c.hidden ? ' · hidden' : ''}
              </span>
              <button
                type="button"
                className="link"
                aria-label={`Rename ${c.name}`}
                onClick={() => {
                  setRenaming(c.id);
                  setRenameText(c.name);
                  setError('');
                }}
              >
                Rename
              </button>
              <button
                type="button"
                className="link"
                style={{ width: 60 }}
                aria-label={`${c.hidden ? 'Show' : 'Hide'} ${c.name}`}
                onClick={() => void attempt(() => actions.setCategoryHidden(c.id, !c.hidden))}
              >
                {c.hidden ? 'Show' : 'Hide'}
              </button>
            </div>
          ),
        )}
        <form className="lrow form" onSubmit={submitNewCat}>
          <input
            className="in compact grow"
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
            placeholder="New category, e.g. Pet care"
            aria-label="New category"
          />
          <button className="btn sm" type="submit">
            Add
          </button>
        </form>
      </div>
      <p className="muted small" style={{ padding: '0 4px' }}>
        Hidden categories keep their past spending in the report.
      </p>

      {confirmLeave ? (
        <div className="confirm" role="alertdialog" aria-label={`Leave ${h.name}?`}>
          <b>Leave {h.name}?</b>
          <p className="muted small">
            This signs this phone out. {h.name} and its {entries.length} {entries.length === 1 ? 'entry' : 'entries'} stay for
            the other members. To come back, join again with the code {formatCode(h.code)}.
          </p>
          <div className="row">
            <button type="button" className="btn sm alt grow" onClick={() => setConfirmLeave(false)}>
              Stay
            </button>
            <button type="button" className="btn sm danger grow" onClick={() => void attempt(() => actions.leaveHousehold())}>
              Leave
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn alt danger-text" onClick={() => setConfirmLeave(true)}>
          Leave household
        </button>
      )}
    </main>
  );
}
