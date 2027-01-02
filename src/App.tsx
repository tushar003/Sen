import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { About } from './screens/About';
import { EntryForm } from './screens/EntryForm';
import { Home } from './screens/Home';
import { History } from './screens/History';
import { Household } from './screens/Household';
import { Layout } from './screens/Layout';
import { Create, Join, Ready, Start } from './screens/Onboarding';
import { Report } from './screens/Report';
import { Sen } from './screens/Sen';
import { NewWallet, WalletScreen } from './screens/Wallet';
import { useApp } from './state/appContext';
import { takeLaunchRedirect } from './ui/openOnAdd';
import { SavedTick } from './ui/SavedTick';

export default function App() {
  const { state, loading, loadError, toast, saved } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const hasHousehold = state !== null;

  // "Open Sen on Add" (Family tab): the first time this session shows a household, go to Add if it opened on Home.
  // takeLaunchRedirect answers true at most once per session, so later navigations never bounce.
  const pathname = location.pathname;
  useEffect(() => {
    if (hasHousehold && takeLaunchRedirect(pathname)) navigate('/add', { replace: true });
  }, [hasHousehold, pathname, navigate]);

  if (loading) {
    return (
      <div className="app">
        <p className="flow muted">Loading Sen…</p>
      </div>
    );
  }

  if (loadError && !state) {
    return (
      <div className="app">
        <main className="flow">
          <h1>Can’t reach Sen</h1>
          <p className="muted">{loadError} Your household is safe on the server.</p>
          <div className="grow" />
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            Try again
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <Routes>
        {state ? (
          <>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="month" element={<Report />} />
              <Route path="history" element={<History />} />
              <Route path="sen" element={<Sen />} />
              <Route path="family" element={<Household />} />
            </Route>
            <Route path="report" element={<Navigate to="/month" replace />} />
            <Route path="household" element={<Navigate to="/family" replace />} />
            <Route path="about" element={<About />} />
            <Route path="wallet/:id" element={<WalletScreen />} />
            <Route path="wallet/new" element={<NewWallet />} />
            <Route path="add" element={<EntryForm />} />
            <Route path="entry/:id" element={<EntryForm />} />
            <Route path="ready" element={<Ready />} />
            {/* Creating the household re-renders on /create with a household now present:
                show the code screen next. (Navigating from the Create screen can lose a race.) */}
            <Route path="create" element={<Navigate to="/ready" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          <>
            <Route path="start" element={<Start />} />
            <Route path="create" element={<Create />} />
            <Route path="join" element={<Join />} />
            <Route path="about" element={<About />} />
            <Route path="*" element={<Navigate to="/start" replace />} />
          </>
        )}
      </Routes>
      <div className="toast-region" role="status" aria-live="polite">
        {saved && <SavedTick key={saved.id} message={saved.message} />}
        {toast && (
          <div className="toast">
            <span>{toast.message}</span>
            {toast.action && (
              <button type="button" className="toast-action" onClick={toast.action.run}>
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
