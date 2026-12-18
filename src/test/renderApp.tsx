import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import App from '../App';
import type { AppState, ISODate } from '../domain/types';
import { AppProvider } from '../state/AppProvider';
import { createMemoryStore } from '../storage/memoryStore';

/** Render the whole app at a path, with an in-memory store and a fixed "today". */
export async function renderApp({
  state = null,
  path = '/',
  today = '2026-11-30',
}: { state?: AppState | null; path?: string; today?: ISODate } = {}) {
  const store = createMemoryStore(state);
  const user = userEvent.setup();
  const fixedToday = () => today;
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProvider store={store} today={fixedToday}>
        <App />
      </AppProvider>
    </MemoryRouter>,
  );
  // Wait for the store to load.
  await waitFor(() => expect(screen.queryByText('Loading Sen…')).not.toBeInTheDocument());
  return { store, user };
}
