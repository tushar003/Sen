/**
 * "Open Sen on Add", kept per phone. When it is on, opening the app on Home goes
 * straight to Add, once per app session (so coming back to Home later stays there).
 */
export const OPEN_ON_ADD_KEY = 'sen.openOnAdd';
/** Set in sessionStorage once this app session has decided where it opens. */
export const LAUNCHED_KEY = 'sen.launched';

export function readOpenOnAdd(): boolean {
  try {
    return localStorage.getItem(OPEN_ON_ADD_KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveOpenOnAdd(on: boolean): void {
  try {
    if (on) localStorage.setItem(OPEN_ON_ADD_KEY, 'on');
    else localStorage.removeItem(OPEN_ON_ADD_KEY);
  } catch {
    // Private mode: nothing to remember it in.
  }
}

/**
 * Call once when the app first shows a household. True only on the first call
 * of the session, when the setting is on and the app opened on Home.
 */
export function takeLaunchRedirect(pathname: string): boolean {
  try {
    if (sessionStorage.getItem(LAUNCHED_KEY)) return false;
    sessionStorage.setItem(LAUNCHED_KEY, '1');
  } catch {
    return false;
  }
  return pathname === '/' && readOpenOnAdd();
}
