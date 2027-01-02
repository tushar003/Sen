import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import App from '../App';
import type { AppState, ISODate } from '../domain/types';
import { AppProvider } from '../state/AppProvider';
import { createMemoryStore, type MemoryStoreBot } from '../storage/memoryStore';
import type { Store } from '../storage/store';

/**
 * Render the whole app at a path, with an in-memory store and a fixed "today".
 * `joinable` is a household another phone made, which this one can join by code.
 */
export async function renderApp({
  state = null,
  joinable = null,
  path = '/',
  today = '2026-11-30',
  wrapStore = (s) => s,
  bot,
}: {
  state?: AppState | null;
  joinable?: AppState | null;
  path?: string;
  today?: ISODate;
  /** e.g. to make one call fail like a dropped connection. */
  wrapStore?: (s: Store) => Store;
  /** The fake screenshot reader and whether screenshots are switched on. */
  bot?: MemoryStoreBot;
} = {}) {
  const fixedToday = () => today;
  const store = wrapStore(createMemoryStore(state, joinable, fixedToday, bot));
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProvider store={store} today={fixedToday} refreshMs={0}>
        <App />
      </AppProvider>
    </MemoryRouter>,
  );
  // Wait for the store to load.
  await waitFor(() => expect(screen.queryByText('Loading Sen…')).not.toBeInTheDocument());
  return { store, user };
}
