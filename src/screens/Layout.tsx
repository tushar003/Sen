import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { openCards, useChat } from '../bot/chat';
import { ChatIcon, HistoryIcon, HomeIcon, PeopleIcon, PlusIcon, ReportIcon } from '../ui/icons';

/** Main screens: content, the floating Add button, and the bottom tab bar (Home · History · Sen · Month · Family). */
export function Layout() {
  // A dot on Sen's tab while a card of spends is waiting to be saved.
  const waiting = openCards(useChat());
  // Add floats only where entries are listed (Home, History). Month and Family are for reading and
  // settings, so the button would only cover their content there.
  const { pathname } = useLocation();
  const showAdd = pathname === '/' || pathname === '/history';
  return (
    <>
      <Outlet />
      {showAdd && (
        <Link to="/add" className="fab" aria-label="Add">
          <PlusIcon />
          <span className="fab-label">Add</span>
        </Link>
      )}
      <nav className="tabs" aria-label="Main">
        <NavLink to="/" end>
          <HomeIcon />
          Home
        </NavLink>
        <NavLink to="/history">
          <HistoryIcon />
          History
        </NavLink>
        <NavLink
          to="/sen"
          aria-label={waiting ? `Sen: ${waiting} list${waiting === 1 ? '' : 's'} waiting to be saved` : undefined}
        >
          <span className="tab-icon">
            <ChatIcon />
            {waiting > 0 && <span className="tab-dot" data-testid="sen-dot" />}
          </span>
          Sen
        </NavLink>
        <NavLink to="/month">
          <ReportIcon />
          Month
        </NavLink>
        <NavLink to="/family">
          <PeopleIcon />
          Family
        </NavLink>
      </nav>
    </>
  );
}
