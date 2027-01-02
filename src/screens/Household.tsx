import { useState, type FormEvent } from 'react';
import { MAX_MEMBERS } from '../domain/household';
import { formMessage, useHousehold } from '../state/appContext';
import { Link } from 'react-router';
import { csvFileName } from '../domain/csv';
import { whatsappLink } from '../domain/share';
import { csvBlob } from '../ui/download';
import { canShare, copyText, formatCode, memberColor } from '../ui/helpers';
import { Segmented } from '../ui/Segmented';
import { readOpenOnAdd, saveOpenOnAdd } from '../ui/openOnAdd';
import { applyTextSize, readTextSize, type TextSize } from '../ui/textSize';

export function Household() {
  const { state, actions, today } = useHousehold();
  const [textSize, setTextSize] = useState<TextSize>(() => readTextSize());
  const [openOnAdd, setOpenOnAdd] = useState(() => readOpenOnAdd());
  const { household: h, entries, me } = state;
  const [copied, setCopied] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [newCat, setNewCat] = useState('');
  const [error, setError] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);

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

  const shareText = `Join ${h.name} on Sen: code ${formatCode(h.code)}`;
  const download = () => {
    const blob = csvBlob(entries, h);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = csvFileName(h.name, today());
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const setSize = (size: TextSize) => {
    applyTextSize(size, true);
    setTextSize(size);
  };

  return (
    <main className="page">
      <title>Family · Sen</title>
      <h1>{h.name}</h1>

      <section className="card">
        <div className="lbl">Family code</div>
        <div className="code num">{formatCode(h.code)}</div>
        <div className="code-actions">
          <a
            className="btn sm grow"
            href={whatsappLink(shareText)}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => {
              if (canShare()) {
                e.preventDefault();
                navigator.share({ text: shareText }).catch(() => {});
              }
            }}
          >
            Share on WhatsApp
          </a>
          <button type="button" className="btn sm alt grow" onClick={copy}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <button
          type="button"
          className="link"
          style={{ alignSelf: 'flex-start', paddingLeft: 0 }}
          onClick={async () => {
            if (await attempt(() => actions.newCode())) setCopied(false);
          }}
        >
          Change code
        </button>
        <p className="muted small">Use this if the code reached someone it shouldn’t. Phones already in stay in.</p>
      </section>

      <h2>
        Family ({h.members.length} of {MAX_MEMBERS})
      </h2>
      <div className="list">
        {h.members.map((m) => (
          <div className="lrow" key={m.id}>
            <span className="dot" style={{ background: memberColor(h, m.id), width: 12, height: 12 }} />
            <span className="grow">
              <b style={{ fontWeight: 600 }}>{m.name}</b>
              <span className="muted small member-status">
                {m.id === me ? 'This phone' : m.joined ? 'On their phone' : 'Not on a phone · anyone can add for them'}
              </span>
            </span>
          </div>
        ))}
      </div>

      <section className="card">
        <h3>Text size</h3>
        <Segmented<TextSize> label="Text size" options={[['normal', 'Normal'], ['large', 'Large']]} value={textSize} onChange={setSize} />
      </section>

      <section className="card">
        <h3>Open Sen on Add</h3>
        <p className="muted small">When on, opening Sen on this phone goes straight to adding a spend.</p>
        <Segmented
          label="Open Sen on Add"
          options={[['off', 'Off'], ['on', 'On']]}
          value={openOnAdd ? 'on' : 'off'}
          onChange={(v) => {
            saveOpenOnAdd(v === 'on');
            setOpenOnAdd(v === 'on');
          }}
        />
      </section>

      <section className="card">
        <h3>Who sees what</h3>
        <p>Everyone in {h.name} sees every entry and can change or delete it. Sen has no private entries.</p>
      </section>

      <button type="button" className="btn alt" onClick={download}>
        Download all entries
      </button>

      <details className="fold">
        <summary>Categories</summary>
        {error && (
          <p className="err" role="alert">
            {error}
          </p>
        )}
        <div className="list" style={{ marginTop: 8 }}>
          {h.categories.map((c) =>
            renaming === c.id ? (
              <form className="lrow" key={c.id} onSubmit={submitRename}>
                <input className="in compact grow" value={renameText} onChange={(e) => setRenameText(e.target.value)} aria-label={`New name for ${c.name}`} autoFocus />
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
            <input className="in compact grow" value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="New category, e.g. Pet care" aria-label="New category" />
            <button className="btn sm" type="submit">
              Add
            </button>
          </form>
        </div>
        <p className="muted small" style={{ padding: '6px 4px 0' }}>
          Hidden categories keep their past spending in Month.
        </p>
      </details>

      <Link to="/about" className="wallet-row list">
        <span className="grow">About your data</span>
        <span aria-hidden="true">›</span>
      </Link>

      {confirmLeave ? (
        <div className="confirm" role="alertdialog" aria-label="Sign out this phone?">
          <b>Sign out this phone?</b>
          <p className="muted small">
            {h.name} and its {entries.length} {entries.length === 1 ? 'entry' : 'entries'} stay for the others. Join again any time with code{' '}
            {formatCode(h.code)}.
          </p>
          <div className="row">
            <button type="button" className="btn sm alt grow" onClick={() => setConfirmLeave(false)}>
              Stay
            </button>
            <button type="button" className="btn sm danger grow" onClick={() => void attempt(() => actions.leaveHousehold())}>
              Sign out
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn alt danger-text" onClick={() => setConfirmLeave(true)}>
          Sign out this phone
        </button>
      )}
    </main>
  );
}
