/** Quick-add chips, the category guessed from the note, and "Open Sen on Add". */
import { screen, waitFor, within } from '@testing-library/react';
import { addDays } from '../domain/dates';
import { household as fixtureHousehold } from '../domain/__fixtures__/testMonth';
import type { AppState, Entry, PaymentMode } from '../domain/types';
import { renderApp } from '../test/renderApp';
import { LAUNCHED_KEY, OPEN_ON_ADD_KEY } from '../ui/openOnAdd';

const TODAY = '2026-11-30';
const household = { ...fixtureHousehold, members: fixtureHousehold.members.map((m) => ({ ...m })) };
const baseState = (entries: Entry[] = [], over: Partial<AppState> = {}): AppState => ({
  v: 1,
  household,
  me: 'a',
  lastMode: 'card',
  entries,
  ...over,
});
const pressed = (el: HTMLElement) => expect(el).toHaveAttribute('aria-pressed', 'true');

let n = 0;
const E = (ago: number, cat: string, amount: number, mode: PaymentMode, note: string, by = 't'): Entry => {
  n += 1;
  return { id: `h${n}`, kind: 'expense', date: addDays(TODAY, -ago), cat, amount, mode, note, by, from: mode === 'cash' ? 'cash' : 'household', createdAt: n };
};
/** Three weeks of a family's repeat spends. */
const history = (): Entry[] => [
  E(1, 'groceries', 450_00, 'cash', 'Sabzi'),
  E(4, 'groceries', 450_00, 'cash', 'Sabzi'),
  E(8, 'groceries', 380_00, 'cash', 'sabzi'),
  E(2, 'transport', 80_00, 'cash', 'Auto'),
  E(9, 'transport', 80_00, 'cash', 'Auto'),
  E(3, 'eatingout', 620_00, 'upi', 'Swiggy'),
  E(10, 'eatingout', 540_00, 'upi', 'Swiggy'),
  E(5, 'shopping', 1999_00, 'card', 'Amazon'), // once: no chip
];

const quickRow = () => screen.queryByRole('group', { name: 'Quick add' });

beforeEach(() => {
  n = 0;
  localStorage.clear();
  sessionStorage.clear();
});

describe('Quick-add chips', () => {
  test('come from the family’s repeat spends, most used first; none for a new household', async () => {
    await renderApp({ state: baseState(history()), path: '/add' });
    const chips = within(quickRow()!).getAllByRole('button');
    expect(chips.map((c) => c.textContent)).toEqual(['🥦 Sabzi ₹450.00 · Cash', '🚕 Auto ₹80.00 · Cash', '🍽️ Swiggy ₹620.00 · UPI']);
    expect(chips[0]).toHaveAccessibleName('Sabzi ₹450.00 · Cash');
  });

  test('no chips for a household without history', async () => {
    await renderApp({ state: baseState(), path: '/add' });
    expect(screen.getByLabelText('Amount in rupees')).toBeInTheDocument();
    expect(quickRow()).not.toBeInTheDocument();
    expect(screen.queryByText('Quick add')).not.toBeInTheDocument();
  });

  test('tapping a chip fills the form and selects the amount; it saves nothing', async () => {
    const { user, store } = await renderApp({ state: baseState(history(), { lastMode: 'card' }), path: '/add' });
    await user.click(within(screen.getByRole('group', { name: 'When' })).getByRole('button', { name: 'Yesterday' }));
    await user.click(screen.getByRole('button', { name: 'Sabzi ₹450.00 · Cash' }));

    const amount = screen.getByLabelText<HTMLInputElement>('Amount in rupees');
    expect(amount).toHaveValue('450');
    expect(amount).toHaveFocus();
    expect([amount.selectionStart, amount.selectionEnd]).toEqual([0, 3]);
    pressed(screen.getByRole('button', { name: 'Groceries' }));
    pressed(within(screen.getByRole('group', { name: 'Paid with' })).getByRole('button', { name: 'Cash' }));
    pressed(within(screen.getByRole('group', { name: 'Paid by' })).getByRole('button', { name: 'Asha' }));
    pressed(within(screen.getByRole('group', { name: 'When' })).getByRole('button', { name: 'Today' }));
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('Sabzi');
    expect((await store.load())!.entries).toHaveLength(history().length);
  });

  test('typing after a chip replaces the amount; Save creates the entry in paise with the Listo tick', async () => {
    const { user, store } = await renderApp({ state: baseState(history()), path: '/add' });
    await user.click(screen.getByRole('button', { name: 'Sabzi ₹450.00 · Cash' }));
    await user.keyboard('520');
    expect(screen.getByLabelText('Amount in rupees')).toHaveValue('520');
    await user.click(screen.getByRole('button', { name: 'Save ₹520.00' }));

    expect(await screen.findByText('Listo! Entry saved')).toBeInTheDocument();
    const saved = (await store.load())!.entries.filter((e) => !e.id.startsWith('h'));
    expect(saved).toEqual([
      expect.objectContaining({ kind: 'expense', amount: 520_00, cat: 'groceries', mode: 'cash', from: 'cash', by: 'a', date: TODAY, note: 'Sabzi' }),
    ]);
  });

  test.each([
    ['editing', '/entry/h1'],
    ['Add again', '/add?again=h1'],
    ['Money in', '/add?kind=contribution'],
    ['Move', '/add?kind=move'],
  ])('no chips when %s', async (_name, path) => {
    await renderApp({ state: baseState(history()), path });
    expect(screen.getByLabelText('Amount in rupees')).toBeInTheDocument();
    expect(quickRow()).not.toBeInTheDocument();
  });

  test('switching to Money in hides them, back to Spent shows them', async () => {
    const { user } = await renderApp({ state: baseState(history()), path: '/add' });
    const kind = screen.getByRole('group', { name: 'Kind of entry' });
    await user.click(within(kind).getByRole('button', { name: 'Money in' }));
    expect(quickRow()).not.toBeInTheDocument();
    await user.click(within(kind).getByRole('button', { name: 'Spent' }));
    expect(quickRow()).toBeInTheDocument();
  });
});

describe('Category from the note', () => {
  test('typing “sabzi” guesses Groceries and says so; saving keeps it', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    await user.type(screen.getByLabelText('Amount in rupees'), '60');
    await user.type(screen.getByLabelText('Note (optional)'), 'sabzi');
    pressed(screen.getByRole('button', { name: 'Groceries' }));
    expect(screen.getByText(/guessed from “sabzi”/).closest('p')).toHaveTextContent('Groceries · guessed from “sabzi” ·');
    // The keyword list doesn't guess a mode.
    pressed(within(screen.getByRole('group', { name: 'Paid with' })).getByRole('button', { name: 'Card' }));
    await user.click(screen.getByRole('button', { name: 'Save ₹60.00' }));
    expect(await screen.findByText('Listo! Entry saved')).toBeInTheDocument();
    expect((await store.load())!.entries).toEqual([expect.objectContaining({ cat: 'groceries', mode: 'card', amount: 60_00 })]);
  });

  test('learns from history: the family’s category and mode for that note', async () => {
    const { user } = await renderApp({ state: baseState(history()), path: '/add' });
    await user.type(screen.getByLabelText('Note (optional)'), 'Swiggy');
    pressed(screen.getByRole('button', { name: 'Eating out' }));
    pressed(within(screen.getByRole('group', { name: 'Paid with' })).getByRole('button', { name: 'UPI' }));
    // Clearing the note drops the guess and goes back to the mode it had.
    await user.clear(screen.getByLabelText('Note (optional)'));
    expect(screen.queryByText(/guessed from/)).not.toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Category' })).queryAllByRole('button', { pressed: true })).toEqual([]);
    pressed(within(screen.getByRole('group', { name: 'Paid with' })).getByRole('button', { name: 'Card' }));
  });

  test('a mode changed by hand is not overwritten', async () => {
    const { user } = await renderApp({ state: baseState(history()), path: '/add' });
    await user.click(within(screen.getByRole('group', { name: 'Paid with' })).getByRole('button', { name: 'Bank' }));
    await user.type(screen.getByLabelText('Note (optional)'), 'swiggy');
    pressed(screen.getByRole('button', { name: 'Eating out' }));
    pressed(within(screen.getByRole('group', { name: 'Paid with' })).getByRole('button', { name: 'Bank' }));
  });

  test('a category picked by hand is never overwritten', async () => {
    const { user } = await renderApp({ state: baseState(), path: '/add' });
    await user.click(screen.getByRole('button', { name: 'Misc' }));
    await user.type(screen.getByLabelText('Note (optional)'), 'sabzi');
    pressed(screen.getByRole('button', { name: 'Misc' }));
    expect(screen.getByRole('button', { name: 'Groceries' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText(/guessed from/)).not.toBeInTheDocument();
  });

  test('picking another category after a guess wins and stops guessing', async () => {
    const { user } = await renderApp({ state: baseState(), path: '/add' });
    await user.type(screen.getByLabelText('Note (optional)'), 'auto');
    pressed(screen.getByRole('button', { name: 'Transport' }));
    await user.click(screen.getByRole('button', { name: 'Misc' }));
    await user.type(screen.getByLabelText('Note (optional)'), ' sabzi');
    pressed(screen.getByRole('button', { name: 'Misc' }));
    expect(screen.queryByText(/guessed from/)).not.toBeInTheDocument();
  });

  test('“change” clears the guess so the user can pick', async () => {
    const { user } = await renderApp({ state: baseState(), path: '/add' });
    await user.type(screen.getByLabelText('Note (optional)'), 'doodh');
    await user.click(screen.getByRole('button', { name: 'Change the guessed category' }));
    expect(within(screen.getByRole('group', { name: 'Category' })).queryAllByRole('button', { pressed: true })).toEqual([]);
    expect(screen.getByRole('button', { name: 'Groceries' })).toHaveFocus();
    await user.type(screen.getByLabelText('Note (optional)'), ' milk');
    expect(screen.queryByText(/guessed from/)).not.toBeInTheDocument();
  });

  test('no guessing when editing an entry', async () => {
    const e: Entry = { id: 'e', kind: 'expense', date: TODAY, cat: 'misc', amount: 100_00, mode: 'upi', note: '', by: 'a', from: 'household', createdAt: 1 };
    const { user } = await renderApp({ state: baseState([e]), path: '/entry/e' });
    await user.type(screen.getByLabelText('Note (optional)'), 'sabzi');
    pressed(screen.getByRole('button', { name: 'Misc' }));
    expect(screen.queryByText(/guessed from/)).not.toBeInTheDocument();
  });
});

describe('Open Sen on Add', () => {
  test('the Family setting is Off by default and is remembered on this phone', async () => {
    const { user } = await renderApp({ state: baseState(), path: '/family' });
    const group = screen.getByRole('group', { name: 'Open Sen on Add' });
    pressed(within(group).getByRole('button', { name: 'Off' }));
    await user.click(within(group).getByRole('button', { name: 'On' }));
    pressed(within(group).getByRole('button', { name: 'On' }));
    expect(localStorage.getItem(OPEN_ON_ADD_KEY)).toBe('on');
    await user.click(within(group).getByRole('button', { name: 'Off' }));
    expect(localStorage.getItem(OPEN_ON_ADD_KEY)).toBeNull();
  });

  test('when On, opening on Home goes to Add once; closing Add stays on Home', async () => {
    localStorage.setItem(OPEN_ON_ADD_KEY, 'on');
    const { user } = await renderApp({ state: baseState() });
    expect(await screen.findByLabelText('Amount in rupees')).toBeInTheDocument();
    expect(sessionStorage.getItem(LAUNCHED_KEY)).toBe('1');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('heading', { name: 'November' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Amount in rupees')).not.toBeInTheDocument();
  });

  test('when On, a session that already opened stays on Home', async () => {
    localStorage.setItem(OPEN_ON_ADD_KEY, 'on');
    sessionStorage.setItem(LAUNCHED_KEY, '1');
    await renderApp({ state: baseState() });
    expect(await screen.findByRole('heading', { name: 'November' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Amount in rupees')).not.toBeInTheDocument();
  });

  test('when On, opening somewhere else (e.g. History) doesn’t jump to Add later', async () => {
    localStorage.setItem(OPEN_ON_ADD_KEY, 'on');
    const { user } = await renderApp({ state: baseState(), path: '/history' });
    await waitFor(() => expect(sessionStorage.getItem(LAUNCHED_KEY)).toBe('1'));
    await user.click(screen.getByRole('link', { name: /Home/ }));
    expect(await screen.findByRole('heading', { name: 'November' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Amount in rupees')).not.toBeInTheDocument();
  });

  test('when Off, Home stays Home', async () => {
    await renderApp({ state: baseState() });
    expect(await screen.findByRole('heading', { name: 'November' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Amount in rupees')).not.toBeInTheDocument();
  });
});
