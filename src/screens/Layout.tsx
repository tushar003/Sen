import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { HistoryIcon, HomeIcon, PeopleIcon, PlusIcon, ReportIcon } from '../ui/icons';

/** Main screens: content, the floating Add button, and the bottom tab bar (Home · History · Month · Family). */
export function Layout() {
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
