import { Link, NavLink, Outlet } from 'react-router';
import { HomeIcon, PeopleIcon, PlusIcon, ReportIcon } from '../ui/icons';

/** Main screens: content, the floating Add button, and the bottom tab bar. */
export function Layout() {
  return (
    <>
      <Outlet />
      <Link to="/add" className="fab">
        <PlusIcon />
        Add
      </Link>
      <nav className="tabs" aria-label="Main">
        <NavLink to="/" end>
          <HomeIcon />
          Home
        </NavLink>
        <NavLink to="/report">
          <ReportIcon />
          Report
        </NavLink>
        <NavLink to="/household">
          <PeopleIcon />
          Household
        </NavLink>
      </nav>
    </>
  );
}
