import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { monthKey, monthLabel } from '../domain/dates';
import { openWallets } from '../domain/household';
import { walletBalance, walletMonth } from '../domain/ledger';
import { formatINR } from '../domain/money';
import { formMessage, useHousehold } from '../state/appContext';
import { BackIcon } from '../ui/icons';
import { walletName } from '../ui/helpers';

/** /wallet/new: name a reserved wallet, e.g. Travel. */
export function NewWallet() {
  const { actions } = useHousehold();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const id = await actions.addWallet(name);
      actions.showToast(`${name.trim()} made. Put money in to keep it aside.`);
      navigate(`/wallet/${encodeURIComponent(id)}`, { replace: true });
    } catch (e) {
      setError(formMessage(e) ?? '');
      setBusy(false);
    }
  };

  return (
    <form className="sheet" onSubmit={submit} noValidate>
      <title>Keep money aside · Sen</title>
      <div className="row between">
        <button type="button" className="link" style={{ paddingLeft: 0 }} onClick={() => navigate('/', { replace: true })}>
          Cancel
        </button>
        <b style={{ fontSize: 18 }}>Keep money aside</b>
        <span style={{ width: 60 }} />
      </div>
      <p className="muted">For Diwali, a trip or school fees. Money you keep aside isn’t counted in “Left to spend”.</p>
      <input className="in" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Diwali" aria-label="Pot name" autoFocus maxLength={40} />
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="grow" />
      <button className="btn" type="submit" disabled={busy}>
        {busy ? 'Making…' : 'Make pot'}
      </button>
    </form>
  );
}

/** /wallet/:id: a wallet's balance and this month's movements; reserved wallets can be renamed and closed. */
export function WalletScreen() {
  const { state, today, actions } = useHousehold();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const h = state.household;
  const wallet = h.wallets.find((w) => w.id === id);
  const [renaming, setRenaming] = useState(false);
  const [renameText, setRenameText] = useState(wallet?.name ?? '');
  const [closing, setClosing] = useState(false);
  const [closeTo, setCloseTo] = useState('household');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!wallet) return <Navigate to="/" replace />;

  const balance = walletBalance(state.entries, wallet.id);
  const month = monthKey(today());
  const m = walletMonth(state.entries, wallet.id, month);
  const reserved = wallet.kind === 'reserved';
  const others = openWallets(h).filter((w) => w.id !== wallet.id);
  const enc = encodeURIComponent(wallet.id);

  const attempt = async (f: () => Promise<void>) => {
    if (busy) return false;
    setBusy(true);
    try {
      await f();
      setError('');
      return true;
    } catch (e) {
      setError(formMessage(e) ?? '');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const rename = async (ev: FormEvent) => {
    ev.preventDefault();
    if (await attempt(() => actions.renameWallet(wallet.id, renameText))) setRenaming(false);
  };

  const close = async () => {
    const name = wallet.name;
    if (await attempt(() => actions.closeWallet(wallet.id, balance === 0 ? null : closeTo))) {
      actions.showToast(
        balance > 0 ? `${name} closed. ${formatINR(balance)} moved to ${walletName(h, closeTo)}.` : `${name} closed.`,
      );
      navigate('/', { replace: true });
    }
  };

  const line = (label: string, amount: number, sign = '') =>
    amount !== 0 && (
      <div className="row between small" key={label}>
        <span className="muted">{label}</span>
        <span className="num">
          {sign}
          {formatINR(amount)}
        </span>
      </div>
    );

  return (
    <main className="page">
      <title>{`${walletName(h, wallet.id)} · Sen`}</title>
      <div className="row between">
        <Link to="/" className="icon" aria-label="Back">
          <BackIcon />
        </Link>
        <h1 style={{ fontSize: 22 }}>{walletName(h, wallet.id)}</h1>
        <span style={{ width: 44 }} />
      </div>

      <section className="card" aria-label={`${walletName(h, wallet.id)} balance`}>
        <div className="lbl">{wallet.closed ? 'Closed' : reserved ? 'In this pot' : 'Now'}</div>
        <div className="big num">{formatINR(balance)}</div>
        {balance < 0 && reserved && (
          <p className="muted small">
            {wallet.name} is short by {formatINR(-balance)}. Put money in or take it from Bank &amp; UPI.
          </p>
        )}
        {balance < 0 && wallet.id === 'cash' && (
          <p className="muted small">
            Cash in hand is short by {formatINR(-balance)}. <Link to="/add?kind=contribution&into=cash">Add it as money in (cash).</Link>
          </p>
        )}
        {!wallet.closed && (
          <div className="chips-wrap">
            {(wallet.kind === 'household' || wallet.kind === 'cash') && (
              <Link to={wallet.kind === 'cash' ? '/add?kind=contribution&into=cash' : '/add?kind=contribution'} className="chip strong">
                + Money in
              </Link>
            )}
            <Link to={`/add?kind=move&to=${enc}`} className="chip strong">
              Put money in
            </Link>
            <Link to={`/add?kind=move&from=${enc}`} className="chip strong">
              Take money out
            </Link>
          </div>
        )}
      </section>

      <section className="card" aria-label={`${monthLabel(month)} so far`}>
        <b>{monthLabel(month)} so far</b>
        {line('Start of month', m.opening)}
        {line('Money in', m.contributed, '+')}
        {m.movedIn.map((t) => line(`Moved from ${walletName(h, t.id)}`, t.total, '+'))}
        {line('Spent', m.spent, '−')}
        {m.movedOut.map((t) => line(`Moved to ${walletName(h, t.id)}`, t.total, '−'))}
        <div className="row between" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
          <b>Now</b>
          <b className="num">{formatINR(m.closing)}</b>
        </div>
      </section>

      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}

      {reserved && !wallet.closed && (
        <>
          {renaming ? (
            <form className="row" onSubmit={rename}>
              <input className="in compact grow" value={renameText} onChange={(e) => setRenameText(e.target.value)} aria-label="New pot name" autoFocus maxLength={40} />
              <button className="btn sm" type="submit" disabled={busy}>
                Save
              </button>
            </form>
          ) : (
            <button type="button" className="btn alt" onClick={() => setRenaming(true)}>
              Rename pot
            </button>
          )}

          {closing ? (
            <div className="confirm" role="alertdialog" aria-label={`Close ${wallet.name}?`}>
              <b>Close {wallet.name}?</b>
              {balance === 0 ? (
                <p className="muted small">It’s empty. Its past entries stay in history and reports.</p>
              ) : (
                <>
                  <p className="muted small">
                    {balance > 0
                      ? `Where should the ${formatINR(balance)} left in ${wallet.name} go?`
                      : `${wallet.name} is ${formatINR(-balance)} short. Which wallet covers it?`}
                  </p>
                  <div className="list">
                    {others.map((w) => (
                      <label className="lrow" key={w.id}>
                        <input type="radio" name="close-to" checked={closeTo === w.id} onChange={() => setCloseTo(w.id)} />
                        <span className="grow">{walletName(h, w.id)}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
              <div className="row">
                <button type="button" className="btn sm alt grow" onClick={() => setClosing(false)}>
                  Keep it
                </button>
                <button type="button" className="btn sm danger grow" disabled={busy} onClick={() => void close()}>
                  Close pot
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn alt danger-text" onClick={() => setClosing(true)}>
              Close pot
            </button>
          )}
        </>
      )}
    </main>
  );
}
