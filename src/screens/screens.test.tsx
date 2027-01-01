import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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
    expect((await store.load())!.entries).toHaveLength(40);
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
      expect.objectContaining({ kind: 'expense', amount: 284050, cat: 'groceries', mode: 'upi', from: 'household', by: 'p', date: '2026-11-30', note: 'BigBasket' }),
    ]);
    expect(saved?.lastMode).toBe('upi');

    const remaining = screen.getByRole('region', { name: 'Remaining this month' });
    expect(within(remaining).getByText('Spent this month').nextSibling).toHaveTextContent('₹2,840.50');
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

describe('Where an expense is paid from', () => {
  test('cash is always paid from the Cash wallet; switching back goes to Household', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    await user.type(screen.getByLabelText('Amount in rupees'), '80');
    await user.click(screen.getByRole('button', { name: 'Transport' }));
    pressed(within(screen.getByRole('group', { name: 'From wallet' })).getByRole('button', { name: 'Household' }));
    expect(within(screen.getByRole('group', { name: 'From wallet' })).queryByRole('button', { name: 'Cash' })).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('group', { name: 'Payment mode' })).getByRole('button', { name: 'Cash' }));
    expect(screen.queryByRole('group', { name: 'From wallet' })).not.toBeInTheDocument();
    expect(screen.getByText(/cash is always paid from Cash/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect((await store.load())?.entries[0]).toEqual(expect.objectContaining({ mode: 'cash', from: 'cash' }));
  });

  test('an expense can be paid from a reserved wallet, and stays out of Spent this month', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    await user.type(screen.getByLabelText('Amount in rupees'), '12000');
    await user.click(screen.getByRole('button', { name: 'Transport' }));
    await user.click(within(screen.getByRole('group', { name: 'From wallet' })).getByRole('button', { name: 'Travel' }));
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect((await store.load())?.entries[0]).toEqual(expect.objectContaining({ from: 'travel', amount: 1200000 }));
    const remaining = await screen.findByRole('region', { name: 'Remaining this month' });
    expect(within(remaining).getByText('Spent this month').nextSibling).toHaveTextContent('₹0.00');
    expect(screen.getByRole('link', { name: /Transport/ })).toHaveTextContent('from Travel');
  });
});

describe('Contributions and moves', () => {
  test('an empty month asks for contributions; contributing fills Household', async () => {
    const { user, store } = await renderApp({ state: baseState() });
    const remaining = screen.getByRole('region', { name: 'Remaining this month' });
    expect(within(remaining).getByText(/Nothing in Household yet/)).toBeInTheDocument();
    await user.click(within(remaining).getByRole('link', { name: '+ Contribute' }));
    pressed(screen.getByRole('button', { name: 'Contribute' }));
    await user.type(screen.getByLabelText('Amount in rupees'), '70000');
    await user.click(within(screen.getByRole('group', { name: 'Who contributed' })).getByRole('button', { name: 'Tushar' }));
    expect(screen.getByText(/Goes into Household, on top of the ₹0.00 already there/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save contribution' }));

    expect((await store.load())?.entries[0]).toEqual(expect.objectContaining({ kind: 'contribution', by: 't', amount: 7000000 }));
    const after = await screen.findByRole('region', { name: 'Remaining this month' });
    expect(within(after).getByText('₹70,000.00', { selector: '.remaining-amount' })).toBeInTheDocument();
    expect(within(after).getByText('100% left')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Contribution/ })).toHaveTextContent('Tushar · into Household');
  });

  test('an ATM withdrawal moves money from Household to Cash, and can’t take more than Household has', async () => {
    const topUp: Entry = { id: 'c1', createdAt: 1, kind: 'contribution', amount: 10000_00, date: '2026-11-01', by: 't' };
    const { user, store } = await renderApp({ state: baseState([topUp]) });
    await user.click(screen.getByRole('link', { name: 'ATM withdrawal' }));
    pressed(screen.getByRole('button', { name: 'Move' }));
    expect(screen.getByText(/Household has ₹10,000.00 to move/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Amount in rupees'), '12000');
    await user.click(screen.getByRole('button', { name: 'Save ATM withdrawal' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Household only has ₹10,000.00 to move.');

    await user.clear(screen.getByLabelText('Amount in rupees'));
    await user.type(screen.getByLabelText('Amount in rupees'), '4000');
    await user.click(screen.getByRole('button', { name: 'Save ATM withdrawal' }));
    expect((await store.load())?.entries[1]).toEqual(expect.objectContaining({ kind: 'move', from: 'household', to: 'cash', amount: 400000 }));
    const wallets = await screen.findByRole('region', { name: 'Wallets' });
    expect(within(wallets).getByRole('link', { name: /Household/ })).toHaveTextContent('₹6,000.00');
    expect(within(wallets).getByRole('link', { name: /Cash/ })).toHaveTextContent('₹4,000.00');
    // Just money changing pockets: still all of it left.
    expect(screen.getByText('100% left')).toBeInTheDocument();
  });

  test('moving money to Travel sets it aside', async () => {
    const topUp: Entry = { id: 'c1', createdAt: 1, kind: 'contribution', amount: 10000_00, date: '2026-11-01', by: 't' };
    const { user } = await renderApp({ state: baseState([topUp]), path: '/add?kind=move&to=travel' });
    pressed(within(screen.getByRole('group', { name: 'Move from' })).getByRole('button', { name: 'Household' }));
    pressed(within(screen.getByRole('group', { name: 'Move to' })).getByRole('button', { name: 'Travel' }));
    await user.type(screen.getByLabelText('Amount in rupees'), '7000');
    await user.click(screen.getByRole('button', { name: 'Move money' }));
    const aside = await screen.findByRole('region', { name: 'Set aside' });
    expect(within(aside).getByRole('link', { name: /Travel/ })).toHaveTextContent('₹7,000.00');
    expect(screen.getByText('30% left')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Remaining this month' })).toHaveClass('level-amber');
  });
});

describe('Remaining this month with the confirmed test month', () => {
  test('₹39,450.00 left of ₹1,52,001.00 is 26%, shown amber', async () => {
    await renderApp({ state: baseState(monthEntries) });
    const card = screen.getByRole('region', { name: 'Remaining this month' });
    expect(card).toHaveClass('level-amber');
    expect(within(card).getByText('₹39,450.00')).toBeInTheDocument();
    expect(within(card).getByText('26% left')).toBeInTheDocument();
    expect(within(card).getByText(/last day of the month/)).toBeInTheDocument();
    expect(within(card).getByText('Spent this month').nextSibling).toHaveTextContent('₹92,551.00');
    expect(within(card).getByText('Available this month').nextSibling).toHaveTextContent('₹1,52,001.00');
    expect(within(card).getByText('Includes ₹49,001.00 carried over from last month.')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Set aside' })).getByRole('link', { name: /Travel/ })).toHaveTextContent('₹10,500.00');
  });

  test('a Household overspent below zero is shown in red', async () => {
    const spend: Entry = { id: 'x', createdAt: 1, kind: 'expense', amount: 25000, date: '2026-11-13', by: 'a', cat: 'misc', mode: 'upi', from: 'household' };
    await renderApp({ state: baseState([spend]) });
    const wallets = screen.getByRole('region', { name: 'Wallets' });
    expect(within(wallets).getByText('−₹250.00')).toHaveClass('neg');
    expect(screen.getByRole('region', { name: 'Remaining this month' })).toHaveClass('level-red');
  });
});

describe('History', () => {
  test('See all lists the month by day, with filters for wallet, person and category', async () => {
    const { user } = await renderApp({ state: baseState(monthEntries) });
    await user.click(screen.getByRole('link', { name: 'See all' }));
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(screen.getByText('38 entries · ₹99,051.00 spent · swipe left to delete, tap to edit')).toBeInTheDocument();
    const first = screen.getByRole('region', { name: 'Today' });
    expect(within(first).getByRole('link', { name: /Courier/ })).toBeInTheDocument();
    expect(within(first).getByText('₹500.00 spent')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Wallet'), 'travel');
    // The move in, the train tickets, and the move back.
    expect(screen.getByText(/^3 entries · ₹6,500.00 spent/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Person'), 'a');
    expect(screen.getByText(/^1 entry · ₹0.00 spent/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Category'), 'rent');
    expect(screen.getByText('Nothing matches these filters this month.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText(/^38 entries/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('heading', { name: 'October 2026' })).toBeInTheDocument();
    expect(screen.getByText(/^2 entries · ₹999.00 spent/)).toBeInTheDocument();
  });

  test('a move can be deleted from history and put back with Undo', async () => {
    const { user, store } = await renderApp({ state: baseState(monthEntries), path: '/history?wallet=travel' });
    await user.click(screen.getByRole('link', { name: /Travel → Household/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect((await store.load())!.entries.find((e) => e.id === 'back1')).toBeUndefined();
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await store.load())!.entries.find((e) => e.id === 'back1')).toBeDefined());
  });
});

describe('Wallets', () => {
  test('make a wallet, then close it with its money moved back to Household', async () => {
    const topUp: Entry = { id: 'c1', createdAt: 1, kind: 'contribution', amount: 5000_00, date: '2026-11-01', by: 't' };
    const noTravel = { ...household, wallets: household.wallets.filter((w) => w.id !== 'travel') };
    const { user, store } = await renderApp({ state: baseState([topUp], { household: noTravel }) });
    await user.click(screen.getByRole('link', { name: '+ New wallet' }));
    await user.type(screen.getByLabelText('Wallet name'), 'Goa trip');
    await user.click(screen.getByRole('button', { name: 'Make wallet' }));
    expect(await screen.findByRole('heading', { name: 'Goa trip' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Move money in' }));
    await user.type(screen.getByLabelText('Amount in rupees'), '2000');
    await user.click(screen.getByRole('button', { name: 'Move money' }));
    await user.click(within(await screen.findByRole('region', { name: 'Set aside' })).getByRole('link', { name: /Goa trip/ }));

    await user.click(screen.getByRole('button', { name: 'Close wallet' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Close Goa trip?' });
    expect(within(dialog).getByText('Where should the ₹2,000.00 left in Goa trip go?')).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: 'Household' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Close wallet' }));

    expect(await screen.findByText('Goa trip closed. ₹2,000.00 moved to Household.')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Set aside' })).queryByRole('link', { name: /Goa trip/ })).not.toBeInTheDocument();
    const saved = (await store.load())!;
    expect(saved.household.wallets.find((w) => w.name === 'Goa trip')!.closed).toBe(true);
    expect(saved.entries.at(-1)).toEqual(expect.objectContaining({ kind: 'move', amount: 200000, to: 'household', note: 'Closing Goa trip' }));
  });

  test('Household and Cash can’t be renamed or closed', async () => {
    await renderApp({ state: baseState(), path: '/wallet/cash' });
    expect(screen.getByRole('heading', { name: 'Cash' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close wallet' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename wallet' })).not.toBeInTheDocument();
  });

  test('a wallet name that is taken is refused', async () => {
    const { user } = await renderApp({ state: baseState(), path: '/wallet/new' });
    await user.type(screen.getByLabelText('Wallet name'), 'travel');
    await user.click(screen.getByRole('button', { name: 'Make wallet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('There is already a wallet called “travel”.');
  });
});

describe('Edit and delete', () => {
  const existing: Entry = { id: 'e1', createdAt: 1, kind: 'expense', amount: 64000, date: '2026-11-08', by: 't', cat: 'groceries', mode: 'cash', from: 'cash', note: 'Vegetables' };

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

  test('delete removes it straight away, and Undo puts it back as it was', async () => {
    const { user, store } = await renderApp({ state: baseState([existing]), path: '/entry/e1' });
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Entry deleted')).toBeInTheDocument();
    expect((await store.load())?.entries).toEqual([]);
    expect(screen.queryByRole('link', { name: /Vegetables/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Entry restored')).toBeInTheDocument();
    expect((await store.load())?.entries).toEqual([existing]);
    expect(screen.getByRole('link', { name: /Vegetables/ })).toBeInTheDocument();
  });

  test('swiping a row left far enough deletes it; a short swipe springs back and opens nothing', async () => {
    const { store } = await renderApp({ state: baseState([existing]) });
    const row = screen.getByRole('link', { name: /Vegetables/ });
    const swipe = (to: number) => {
      fireEvent.pointerDown(row, { clientX: 300, clientY: 20, pointerId: 1 });
      fireEvent.pointerMove(row, { clientX: 280, clientY: 21, pointerId: 1 });
      fireEvent.pointerMove(row, { clientX: to, clientY: 22, pointerId: 1 });
      fireEvent.pointerUp(row, { clientX: to, clientY: 22, pointerId: 1 });
      fireEvent.click(row);
    };
    swipe(250); // 50 px: not far enough
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument(); // still on Home
    expect((await store.load())?.entries).toHaveLength(1);

    swipe(150); // 150 px
    expect(await screen.findByText('Entry deleted')).toBeInTheDocument();
    expect((await store.load())?.entries).toEqual([]);
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
  });

  test('an unknown entry address goes back Home', async () => {
    await renderApp({ state: baseState(), path: '/entry/nope' });
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
  });
});

describe('Report with the confirmed test month', () => {
  test('Months: 12 bars, this month picked, with its pie, category list and closing statement', async () => {
    await renderApp({ state: baseState(monthEntries), path: '/report' });
    const bars = within(screen.getByRole('group', { name: 'Spending per month' })).getAllByRole('button');
    expect(bars).toHaveLength(12);
    const nov = screen.getByRole('button', { name: 'November 2026: ₹92,551.00 everyday, ₹6,500.00 from set-aside wallets' });
    expect(nov).toHaveAttribute('aria-pressed', 'true');

    const detail = screen.getByRole('region', { name: 'Spending in November 2026' });
    expect(within(detail).getByText('₹99,051.00')).toBeInTheDocument();
    expect(within(detail).getByText('₹92,551.00 everyday · ₹6,500.00 from set-aside wallets')).toBeInTheDocument();
    // Rent, School fees, Transport (with the train tickets), Groceries, then everything else as Other.
    expect(within(detail).getByRole('img').getAttribute('aria-label')).toBe(
      'Spending by category: Rent 35%, School fees 18%, Transport 9%, Groceries 9%, Other 29%',
    );
    const list = within(detail).getByRole('list', { name: 'By category' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(11);
    expect(within(list).getAllByRole('listitem')[2]).toHaveTextContent('Transport · 5₹8,950.00 9%');

    const statement = screen.getByRole('region', { name: 'November closing statement' });
    expect(within(statement).getByText('November so far')).toBeInTheDocument();
    const household = within(statement).getByLabelText('Household');
    expect(household).toHaveTextContent('Opened with₹49,001.00');
    expect(household).toHaveTextContent('Contributed+₹1,00,000.00Tushar₹70,000.00Asha₹30,000.00');
    expect(household).toHaveTextContent('Now₹35,965.50');
    expect(within(statement).getByLabelText('Cash')).toHaveTextContent('Now₹3,484.50');
    expect(within(statement).getByLabelText('Travel')).toHaveTextContent('Now₹10,500.00');
  });

  test('tapping October shows its closing, which November opened with', async () => {
    const { user } = await renderApp({ state: baseState(monthEntries), path: '/report' });
    await user.click(screen.getByRole('button', { name: /^October 2026:/ }));
    expect(screen.getByRole('region', { name: 'Spending in October 2026' })).toHaveTextContent('₹999.00');
    const statement = screen.getByRole('region', { name: 'October closing statement' });
    expect(within(statement).getByText('October closing')).toBeInTheDocument();
    expect(within(statement).getByLabelText('Household')).toHaveTextContent('Closed with₹49,001.00');
    // Travel had nothing in October, so it isn't listed.
    expect(within(statement).queryByLabelText('Travel')).not.toBeInTheDocument();
  });

  test('Days: one bar per day; tapping a day shows that day, tapping it again the whole month', async () => {
    const { user } = await renderApp({ state: baseState(monthEntries), path: '/report' });
    await user.click(screen.getByRole('button', { name: 'Days' }));
    expect(within(screen.getByRole('group', { name: 'Spending per day in November 2026' })).getAllByRole('button')).toHaveLength(30);
    const day = screen.getByRole('button', { name: '18 November 2026: ₹450.00 everyday, ₹6,500.00 from set-aside wallets' });
    await user.click(day);
    const detail = screen.getByRole('region', { name: 'Spending in 18 November 2026' });
    expect(within(detail).getByText('₹6,950.00', { selector: '.big' })).toBeInTheDocument();
    expect(within(detail).getByRole('img').getAttribute('aria-label')).toBe('Spending by category: Transport 100%');
    expect(screen.queryByRole('region', { name: 'November closing statement' })).not.toBeInTheDocument();

    await user.click(day);
    expect(screen.getByRole('region', { name: 'Spending in November 2026' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByText('October 2026')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Spending per day in October 2026' })).getAllByRole('button')).toHaveLength(31);
  });

  test('cannot go past the current month', async () => {
    await renderApp({ state: baseState(monthEntries), path: '/report?view=days' });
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
    expect(screen.getByText(/its 40 entries stay for the other members/)).toBeInTheDocument();
    expect(screen.getByText(/join again with the code 482 913/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Leave' }));
    expect(await screen.findByRole('link', { name: 'Create a household' })).toBeInTheDocument();
    expect(await store.load()).toBeNull();
  });
});
