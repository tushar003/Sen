import { screen, waitFor, within } from '@testing-library/react';
import { entries as monthEntries, household as fixtureHousehold } from '../domain/__fixtures__/testMonth';
import type { AppState, Entry } from '../domain/types';
import { ConnectionError } from '../storage/store';
import { renderApp } from '../test/renderApp';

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

describe('Create a household', () => {
  test('creates the household with its members, shows the code, then opens Home', async () => {
    const { user, store } = await renderApp();
    // No household yet, so / redirects to the Start screen.
    await user.click(await screen.findByRole('link', { name: 'Create a household' }));
    await user.type(screen.getByLabelText('Household name'), 'Agarwal Family');
    await user.type(screen.getByLabelText('Your name'), 'Tushar');
    await user.type(screen.getByLabelText('Member 2'), 'Asha');
    await user.click(screen.getByRole('button', { name: '+ Add member' }));
    await user.type(screen.getByLabelText('Member 3'), 'Maa');
    await user.click(screen.getByRole('button', { name: 'Create household' }));

    expect(await screen.findByRole('heading', { name: 'Agarwal Family is ready' })).toBeInTheDocument();
    const saved = await store.load();
    expect(saved?.household.members.map((m) => [m.name, m.joined])).toEqual([
      ['Tushar', true],
      ['Asha', false],
      ['Maa', false],
    ]);
    expect(screen.getByText(`${saved!.household.code.slice(0, 3)} ${saved!.household.code.slice(3)}`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Start using Sen' }));
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(screen.getByText('Agarwal Family · Tushar')).toBeInTheDocument();
  });

  test('explains what is wrong instead of creating a bad household', async () => {
    const { user, store } = await renderApp({ path: '/create' });
    await user.type(screen.getByLabelText('Household name'), 'Home');
    await user.click(screen.getByRole('button', { name: 'Create household' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Your name can’t be empty.');
    expect(await store.load()).toBeNull();
  });

});

describe('Join with a code', () => {
  const othersPhone = (): AppState => ({ ...baseState(monthEntries), me: 't' });

  test('a wrong code says so; the right code lets you pick who you are and opens the shared household', async () => {
    const { user, store } = await renderApp({ path: '/join', joinable: othersPhone() });
    await user.type(screen.getByLabelText('Household code'), '111111');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No household has that code.');

    await user.clear(screen.getByLabelText('Household code'));
    await user.type(screen.getByLabelText('Household code'), '482913');
    expect(screen.getByLabelText('Household code')).toHaveValue('482 913');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { name: 'Who are you in Agarwal Family?' })).toBeInTheDocument();
    // Maa hasn't joined yet, so she is picked first.
    expect(screen.getByRole('radio', { name: 'Maa' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Join Agarwal Family' }));

    expect(await screen.findByText('Agarwal Family · Maa')).toBeInTheDocument();
    expect((await store.load())!.entries).toHaveLength(35);
    expect((await store.load())!.household.members.find((m) => m.id === 'p')!.joined).toBe(true);
  });

  test('can join as someone new', async () => {
    const { user, store } = await renderApp({ path: '/join', joinable: othersPhone() });
    await user.type(screen.getByLabelText('Household code'), '482913');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('radio', { name: 'Someone new' }));
    await user.type(screen.getByLabelText('Your name'), 'Asha');
    await user.click(screen.getByRole('button', { name: 'Join Agarwal Family' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('There is already a member called “Asha”.');
    await user.clear(screen.getByLabelText('Your name'));
    await user.type(screen.getByLabelText('Your name'), 'Ravi');
    await user.click(screen.getByRole('button', { name: 'Join Agarwal Family' }));
    expect(await screen.findByText('Agarwal Family · Ravi')).toBeInTheDocument();
    expect((await store.load())!.household.members.map((m) => m.name)).toEqual(['Tushar', 'Asha', 'Maa', 'Ravi']);
  });

  test('asks for all 6 digits before checking', async () => {
    const { user } = await renderApp({ path: '/join' });
    await user.type(screen.getByLabelText('Household code'), '48a29');
    expect(screen.getByLabelText('Household code')).toHaveValue('482 9');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Type the 6-digit code.');
  });
});

describe('When the connection drops', () => {
  test('a save that fails stays on the form, says so, and saves nothing', async () => {
    const { user, store } = await renderApp({
      state: baseState(),
      path: '/add',
      wrapStore: (s) => ({ ...s, saveEntry: () => Promise.reject(new ConnectionError()) }),
    });
    await user.type(screen.getByLabelText('Amount in rupees'), '80');
    await user.click(screen.getByRole('button', { name: 'Groceries' }));
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect(await screen.findByText('Couldn’t save — check your connection.')).toBeInTheDocument();
    expect(screen.getByLabelText('Amount in rupees')).toHaveValue('80');
    expect(screen.getByRole('button', { name: 'Save expense' })).toBeEnabled();
    expect((await store.load())!.entries).toEqual([]);
  });
});

describe('Add an expense', () => {
  test('defaults to today, the last-used payment mode and me as payer', async () => {
    await renderApp({ state: baseState(), path: '/add' });
    expect(screen.getByLabelText('Date')).toHaveValue('2026-11-30');
    pressed(within(screen.getByRole('group', { name: 'Payment mode' })).getByRole('button', { name: 'Card' }));
    pressed(within(screen.getByRole('group', { name: 'Paid by' })).getByRole('button', { name: 'Asha' }));
    expect(screen.getByLabelText('Amount in rupees')).toHaveFocus();
  });

  test('saves in paise, remembers the payment mode and shows it on Home', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    await user.type(screen.getByLabelText('Amount in rupees'), '2840.505');
    expect(screen.getByLabelText('Amount in rupees')).toHaveValue('2840.50');
    await user.click(screen.getByRole('button', { name: 'Groceries' }));
    await user.click(within(screen.getByRole('group', { name: 'Payment mode' })).getByRole('button', { name: 'UPI' }));
    await user.click(within(screen.getByRole('group', { name: 'Paid by' })).getByRole('button', { name: 'Maa' }));
    await user.type(screen.getByLabelText('Note (optional)'), 'BigBasket');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));

    expect(await screen.findByText(/Saved in \d+\.\d s/)).toBeInTheDocument();
    const saved = await store.load();
    expect(saved?.entries).toEqual([
      expect.objectContaining({ kind: 'expense', amount: 284050, cat: 'groceries', mode: 'upi', by: 'p', date: '2026-11-30', note: 'BigBasket' }),
    ]);
    expect(saved?.lastMode).toBe('upi');

    const spent = screen.getByRole('region', { name: 'This month’s spending' });
    expect(within(spent).getAllByText('₹2,840.50')).toHaveLength(2); // the total and Maa's line
    expect(screen.getByRole('link', { name: /BigBasket/ })).toHaveTextContent('Groceries · Maa · UPI');
  });

  test('asks for an amount and a category', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Type an amount first.');
    await user.type(screen.getByLabelText('Amount in rupees'), '80');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Pick a category.');
    expect((await store.load())?.entries).toEqual([]);
  });

  test('can add a new category on the spot', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    await user.type(screen.getByLabelText('Amount in rupees'), '450');
    await user.click(screen.getByRole('button', { name: '+ New' }));
    await user.type(screen.getByLabelText('New category name'), 'Pet care');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    pressed(screen.getByRole('button', { name: 'Pet care' }));
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    const saved = await store.load();
    const pet = saved!.household.categories.find((c) => c.name === 'Pet care');
    expect(saved!.entries[0]).toEqual(expect.objectContaining({ cat: pet!.id, amount: 45000 }));
  });
});

test('money handed to a member defaults to cash, and expense keeps the last-used mode', async () => {
  const { user, store } = await renderApp({ state: baseState(), path: '/add' });
  await user.type(screen.getByLabelText('Amount in rupees'), '2000');
  await user.click(screen.getByRole('button', { name: 'Transfer' }));
  await user.click(screen.getByRole('button', { name: 'To a member' }));
  pressed(within(screen.getByRole('group', { name: 'Given as' })).getByRole('button', { name: 'Cash' }));
  expect(screen.getByText(/Cash moves from Asha’s wallet to Tushar’s/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Expense' }));
  pressed(within(screen.getByRole('group', { name: 'Payment mode' })).getByRole('button', { name: 'Card' }));
  await user.click(screen.getByRole('button', { name: 'Transfer' }));
  await user.click(screen.getByRole('button', { name: 'Save transfer' }));
  expect((await store.load())?.entries[0]).toEqual(
    expect.objectContaining({ kind: 'transfer', tkind: 'member', by: 'a', to: 't', mode: 'cash', amount: 200000 }),
  );
});

describe('Edit and delete', () => {
  const existing: Entry = { id: 'e1', createdAt: 1, kind: 'expense', amount: 64000, date: '2026-11-08', by: 't', cat: 'groceries', mode: 'cash', note: 'Vegetables' };

  test('editing keeps the entry and updates it', async () => {
    const { user, store } = await renderApp({ state: baseState([existing]) });
    await user.click(screen.getByRole('link', { name: /Vegetables/ }));
    const amount = screen.getByLabelText('Amount in rupees');
    expect(amount).toHaveValue('640');
    await user.clear(amount);
    await user.type(amount, '720');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Entry updated')).toBeInTheDocument();
    expect((await store.load())?.entries).toEqual([{ ...existing, amount: 72000 }]);
  });

  test('delete asks for confirmation first', async () => {
    const { user, store } = await renderApp({ state: baseState([existing]), path: '/entry/e1' });
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete this entry?' });
    await user.click(within(dialog).getByRole('button', { name: 'Keep' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect((await store.load())?.entries).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Entry deleted')).toBeInTheDocument();
    expect((await store.load())?.entries).toEqual([]);
  });

  test('an unknown entry address goes back Home', async () => {
    await renderApp({ state: baseState(), path: '/entry/nope' });
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
  });
});

describe('Cash wallet', () => {
  test('ATM withdrawal adds to the wallet and is not spending', async () => {
    const { user } = await renderApp({ state: baseState() });
    await user.click(screen.getByRole('link', { name: '+ ATM withdrawal' }));
    pressed(screen.getByRole('button', { name: 'ATM' }));
    await user.type(screen.getByLabelText('Amount in rupees'), '5000');
    expect(screen.getByText(/Adds ₹5,000.00 to Asha’s cash wallet/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save ATM withdrawal' }));

    const wallet = await screen.findByRole('region', { name: 'Your cash wallet' });
    expect(within(wallet).getByText('₹5,000.00')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'This month’s spending' })).getAllByText('₹0.00').length).toBeGreaterThan(0);
  });

  test('a negative wallet is flagged', async () => {
    const cash: Entry = { id: 'c', createdAt: 1, kind: 'expense', amount: 25000, date: '2026-11-13', by: 'a', cat: 'misc', mode: 'cash' };
    await renderApp({ state: baseState([cash]) });
    const wallet = screen.getByRole('region', { name: 'Your cash wallet' });
    expect(within(wallet).getByText('−₹250.00')).toHaveClass('neg');
    expect(within(wallet).getByText('Below zero: was an ATM withdrawal missed?')).toBeInTheDocument();
  });
});

describe('Report with the confirmed test month', () => {
  test('shows the hand-checked totals by category and by person', async () => {
    const { user } = await renderApp({ state: baseState(monthEntries), path: '/report' });
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(screen.getByText('₹92,551.00')).toBeInTheDocument();
    expect(screen.getByText('30 expenses')).toBeInTheDocument();
    const bars = screen.getByRole('region', { name: 'Spending by category' });
    expect(within(bars).getByText('₹8,607.00')).toBeInTheDocument();
    expect(screen.getByText('₹24,310.00')).toBeInTheDocument(); // card bill, not counted

    await user.click(screen.getByRole('button', { name: 'By person' }));
    const people = screen.getByRole('region', { name: 'Spending by person' });
    expect(within(people).getByText('₹50,169.00')).toBeInTheDocument();
    expect(within(people).getByText('₹41,313.00')).toBeInTheDocument();
    expect(within(people).getByText('₹1,069.00')).toBeInTheDocument();

    await user.click(within(screen.getByRole('group', { name: 'Whose spending' })).getByRole('button', { name: 'Maa' }));
    expect(screen.getByText('3 expenses')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('heading', { name: 'October 2026' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeEnabled();
  });

  test('cannot go past the current month', async () => {
    await renderApp({ state: baseState(monthEntries), path: '/report' });
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
  });
});

describe('Household', () => {
  test('rename and hide a category', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/household' });
    await user.click(screen.getByRole('button', { name: 'Rename Groceries' }));
    const input = screen.getByLabelText('New name for Groceries');
    await user.clear(input);
    await user.type(input, 'Kirana');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: 'Hide Gym' }));
    await waitFor(async () => {
      const cats = (await store.load())!.household.categories;
      expect(cats.find((c) => c.id === 'groceries')?.name).toBe('Kirana');
      expect(cats.find((c) => c.id === 'gym')?.hidden).toBe(true);
    });
  });

  test('leaving asks first, then signs this phone out', async () => {
    const { user, store } = await renderApp({ state: baseState(monthEntries), path: '/household' });
    await user.click(screen.getByRole('button', { name: 'Leave household' }));
    expect(screen.getByText(/its 35 entries stay for the other members/)).toBeInTheDocument();
    expect(screen.getByText(/join again with the code 482 913/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Leave' }));
    expect(await screen.findByRole('link', { name: 'Create a household' })).toBeInTheDocument();
    expect(await store.load()).toBeNull();
  });
});
