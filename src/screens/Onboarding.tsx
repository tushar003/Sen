import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { MAX_MEMBERS } from '../domain/household';
import { formMessage, useApp, useHousehold } from '../state/appContext';
import type { JoinInfo } from '../storage/store';
import { monthKey, monthLabel } from '../domain/dates';
import { copyText, formatCode, joinNames } from '../ui/helpers';
import { BackIcon, CloseIcon } from '../ui/icons';

export function Start() {
  return (
    <main className="flow" style={{ justifyContent: 'space-between', paddingTop: 'max(96px, env(safe-area-inset-top))' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="brand" aria-hidden="true">
          Sen
        </div>
        <h1>Every rupee your household spends, in one place.</h1>
        <p className="muted" style={{ fontSize: 17 }}>
          UPI, cards, bank and cash, for everyone at home. See the month by category and by person.
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Link to="/create" className="btn" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }}>
          Create a household
        </Link>
        <Link to="/join" className="btn alt" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }}>
          Join with a 6-digit code
        </Link>
        <p className="muted small center">No sign-up. Everyone in the family sees every entry.</p>
        <Link to="/about" className="link" style={{ alignSelf: 'center' }}>
          About your data
        </Link>
      </div>
    </main>
  );
}

function BackLink() {
  return (
    <Link to="/start" className="icon" aria-label="Back" style={{ marginLeft: -10 }}>
      <BackIcon />
    </Link>
  );
}

export function Create() {
  const { actions } = useApp();
  const [householdName, setHouseholdName] = useState('');
  const [myName, setMyName] = useState('');
  const [others, setOthers] = useState<string[]>(['']);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      // The router then moves /create → /ready (see App.tsx).
      await actions.createHousehold({ householdName, myName, otherNames: others });
    } catch (e) {
      setError(formMessage(e) ?? '');
      setBusy(false);
    }
  };

  return (
    <form className="flow" onSubmit={submit} noValidate>
      <BackLink />
      <h1>Create your household</h1>
      <div className="field">
        <label htmlFor="hh-name">Household name</label>
        <input id="hh-name" className="in" value={householdName} onChange={(e) => setHouseholdName(e.target.value)} placeholder="e.g. Agarwal Family" autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="my-name">Your name</label>
        <input id="my-name" className="in" value={myName} onChange={(e) => setMyName(e.target.value)} placeholder="e.g. Priya" autoComplete="given-name" />
      </div>
      <div className="field">
        <span className="label">Who else spends on the house?</span>
        <p className="muted small">Add Dadi even without a phone. You can mark that she paid.</p>
        {others.map((v, i) => (
          <div className="row" key={i}>
            <input
              className="in"
              value={v}
              onChange={(e) => setOthers(others.map((o, j) => (j === i ? e.target.value : o)))}
              placeholder="Name, e.g. Asha"
              aria-label={`Member ${i + 2}`}
              autoComplete="off"
            />
            <button type="button" className="icon" aria-label={`Remove member ${i + 2}`} onClick={() => setOthers(others.filter((_, j) => j !== i))}>
              <CloseIcon />
            </button>
          </div>
        ))}
        {others.length < MAX_MEMBERS - 1 && (
          <button type="button" className="chip add" onClick={() => setOthers([...others, ''])}>
            + Add member
          </button>
        )}
      </div>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="grow" />
      <button className="btn" type="submit" disabled={busy}>
        {busy ? 'Creating…' : 'Create household'}
      </button>
    </form>
  );
}

/** Shown once, right after creating the household. */
export function Ready() {
  const { state, today } = useHousehold();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const h = state.household;
  const others = h.members.filter((m) => m.id !== state.me).map((m) => m.name);

  const month = monthLabel(monthKey(today())).split(' ')[0];
  const shareText = `Join ${h.name} on Sen: code ${formatCode(h.code)}`;
  return (
    <main className="flow">
      <h1>{h.name} is ready</h1>
      <div className="card code-card">
        <div className="lbl">Family code</div>
        <div className="code large num">{formatCode(h.code)}</div>
      </div>
      <a
        className="btn"
        href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => {
          if (navigator.share) {
            e.preventDefault();
            navigator.share({ text: shareText }).catch(() => {});
          }
        }}
      >
        Share on WhatsApp
      </a>
      <button
        type="button"
        className="btn alt"
        onClick={async () => {
          await copyText(h.code);
          setCopied(true);
        }}
      >
        {copied ? 'Code copied' : 'Copy code'}
      </button>
      <ol className="steps">
        <li>Add the money the house has for {month}</li>
        <li>Add spends as they happen, or at night</li>
        <li>Send the code to the family{others.length ? ` (${joinNames(others)})` : ''}</li>
      </ol>
      <div className="grow" />
      <button type="button" className="btn alt" onClick={() => navigate('/', { replace: true })}>
        Go to Home
      </button>
    </main>
  );
}

export function Join() {
  const { actions } = useApp();
  const [code, setCode] = useState('');
  const [info, setInfo] = useState<JoinInfo | null>(null);
  // A member's id, or 'new' to join as someone new.
  const [who, setWho] = useState('');
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (f: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await f();
    } catch (e) {
      setError(formMessage(e) ?? '');
    }
    setBusy(false);
  };

  const findHousehold = (ev: FormEvent) => {
    ev.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError('Type the 6-digit code.');
      return;
    }
    void run(async () => {
      const found = await actions.lookupCode(code);
      setInfo(found);
      setWho(found.members.find((m) => !m.joined)?.id ?? '');
    });
  };

  const join = (ev: FormEvent) => {
    ev.preventDefault();
    if (!who) {
      setError('Pick who you are.');
      return;
    }
    // On success the router switches to the household's screens.
    void run(() => actions.join(code, who === 'new' ? { name: newName } : { memberId: who }));
  };

  if (!info) {
    return (
      <form className="flow" onSubmit={findHousehold} noValidate>
        <BackLink />
        <h1>Join a household</h1>
        <p className="muted">Ask someone in the family for the code. They’ll find it on the Family tab.</p>
        <div className="field">
          <label htmlFor="join-code">Family code</label>
          <input
            id="join-code"
            className="in code-input num"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="482 913"
            value={formatCode(code)}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
              setError('');
            }}
          />
        </div>
        {error && (
          <p className="err" role="alert">
            {error}
          </p>
        )}
        <div className="grow" />
        <button className="btn" type="submit" disabled={busy}>
          {busy ? 'Checking…' : 'Continue'}
        </button>
      </form>
    );
  }

  const full = info.members.length >= MAX_MEMBERS;
  return (
    <form className="flow" onSubmit={join} noValidate>
      <button type="button" className="icon" aria-label="Back" style={{ marginLeft: -10 }} onClick={() => setInfo(null)}>
        <BackIcon />
      </button>
      <h1>Who are you in {info.householdName}?</h1>
      <div className="list" role="radiogroup" aria-label="Who are you">
        {info.members.map((m) => (
          <label className="lrow" key={m.id}>
            <input type="radio" name="who" value={m.id} checked={who === m.id} onChange={() => setWho(m.id)} />
            <span className="grow">{m.name}</span>
            {m.joined && <span className="muted small">On another phone</span>}
          </label>
        ))}
        {!full && (
          <label className="lrow">
            <input type="radio" name="who" value="new" checked={who === 'new'} onChange={() => setWho('new')} />
            <span className="grow">I’m not on the list</span>
          </label>
        )}
      </div>
      {who === 'new' && (
        <div className="field">
          <label htmlFor="new-name">Your name</label>
          <input id="new-name" className="in" value={newName} onChange={(e) => setNewName(e.target.value)} autoComplete="given-name" autoFocus />
        </div>
      )}
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="grow" />
      <button className="btn" type="submit" disabled={busy}>
        {busy ? 'Joining…' : `Join ${info.householdName}`}
      </button>
    </form>
  );
}
