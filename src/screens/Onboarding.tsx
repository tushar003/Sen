import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { HouseholdError, MAX_MEMBERS } from '../domain/household';
import { useApp, useHousehold } from '../state/appContext';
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
        <p className="muted small center">No sign-up. Your data stays on this phone.</p>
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

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    try {
      // The router then moves /create → /ready (see App.tsx).
      actions.createHousehold({ householdName, myName, otherNames: others });
    } catch (e) {
      if (e instanceof HouseholdError) setError(e.message);
      else throw e;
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
        <input id="my-name" className="in" value={myName} onChange={(e) => setMyName(e.target.value)} placeholder="e.g. Tushar" autoComplete="given-name" />
      </div>
      <div className="field">
        <span className="label">Other members</span>
        <p className="muted small">Add everyone whose spending you’ll track. You can pick any of them as the one who paid.</p>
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
      <button className="btn" type="submit">
        Create household
      </button>
    </form>
  );
}

/** Shown once, right after creating the household. */
export function Ready() {
  const { state } = useHousehold();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const h = state.household;
  const others = h.members.filter((m) => m.id !== state.me).map((m) => m.name);

  return (
    <main className="flow">
      <h1>{h.name} is ready</h1>
      <p className="muted">
        {others.length
          ? `Add spending for ${joinNames(others)} from this phone and pick who paid. `
          : 'Add your spending from this phone. '}
        When sync arrives, family members will join with this code on their own phones.
      </p>
      <div className="card code-card">
        <div className="lbl">Household code</div>
        <div className="code large num">{formatCode(h.code)}</div>
      </div>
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
      <div className="grow" />
      <button type="button" className="btn" onClick={() => navigate('/', { replace: true })}>
        Start using Sen
      </button>
    </main>
  );
}

export function Join() {
  return (
    <main className="flow">
      <BackLink />
      <h1>Join a household</h1>
      <div className="note grey">
        Joining with a code needs sync between phones, which is coming soon. For now, Sen keeps a household on one phone.
      </div>
      <p className="muted">
        Until then, one person can create the household and add everyone’s spending, picking who paid each time.
      </p>
      <div className="grow" />
      <Link to="/create" className="btn" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }}>
        Create a household instead
      </Link>
    </main>
  );
}
