import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { entries as monthEntries, household as fixtureHousehold } from '../domain/__fixtures__/testMonth';
import type { AppState, Entry } from '../domain/types';
import { compareToPreviousMonth } from '../domain/insights';
import { comparisonText, monthShareText } from '../domain/share';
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

    await user.click(screen.getByRole('button', { name: 'Go to Home' }));
    expect(await screen.findByRole('heading', { name: 'November' })).toBeInTheDocument();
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
    await user.type(screen.getByLabelText('Family code'), '111111');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No household has that code.');

    await user.clear(screen.getByLabelText('Family code'));
    await user.type(screen.getByLabelText('Family code'), '482913');
    expect(screen.getByLabelText('Family code')).toHaveValue('482 913');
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
    await user.type(screen.getByLabelText('Family code'), '482913');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('radio', { name: 'I’m not on the list' }));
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
    await user.type(screen.getByLabelText('Family code'), '48a29');
    expect(screen.getByLabelText('Family code')).toHaveValue('482 9');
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
    await user.click(screen.getByRole('button', { name: 'Save ₹80.00' }));
    expect(await screen.findByText('Couldn’t save — check your connection.')).toBeInTheDocument();
    expect(screen.getByLabelText('Amount in rupees')).toHaveValue('80');
    expect(screen.getByRole('button', { name: 'Save ₹80.00' })).toBeEnabled();
    expect((await store.load())!.entries).toEqual([]);
  });
});
describe('Add an expense', () => {
  test('defaults to Spent, today, the last-used payment mode and me as payer', async () => {
    await renderApp({ state: baseState(), path: '/add' });
    pressed(within(screen.getByRole('group', { name: 'Kind of entry' })).getByRole('button', { name: 'Spent' }));
    pressed(within(screen.getByRole('group', { name: 'When' })).getByRole('button', { name: 'Today' }));
    pressed(within(screen.getByRole('group', { name: 'Paid with' })).getByRole('button', { name: 'Card' }));
    pressed(within(screen.getByRole('group', { name: 'Paid by' })).getByRole('button', { name: 'Asha' }));
    expect(screen.getByText('Counts on the day you swipe. Don’t add the card bill.')).toBeInTheDocument();
    expect(screen.getByLabelText('Amount in rupees')).toHaveFocus();
  });

  test('saves in paise, remembers the payment mode and shows it on Home', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    await user.type(screen.getByLabelText('Amount in rupees'), '2840.505');
    expect(screen.getByLabelText('Amount in rupees')).toHaveValue('2840.50');
    await user.click(screen.getByRole('button', { name: 'Groceries' }));
    await user.click(within(screen.getByRole('group', { name: 'Paid with' })).getByRole('button', { name: 'UPI' }));
    await user.click(within(screen.getByRole('group', { name: 'Paid by' })).getByRole('button', { name: 'Maa' }));
    await user.type(screen.getByLabelText('Note (optional)'), 'BigBasket');
    await user.click(screen.getByRole('button', { name: 'Save ₹2,840.50' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Listo! Entry saved');
    const saved = await store.load();
    expect(saved?.entries).toEqual([
      expect.objectContaining({ kind: 'expense', amount: 284050, cat: 'groceries', mode: 'upi', from: 'household', by: 'p', date: '2026-11-30', note: 'BigBasket' }),
    ]);
    expect(saved?.lastMode).toBe('upi');

    const card = screen.getByRole('region', { name: 'This month' });
    expect(within(card).getByText('Spent this month').nextSibling).toHaveTextContent('₹2,840.50');
    expect(screen.getByRole('link', { name: /BigBasket/ })).toHaveTextContent('Groceries · Maa · UPI');
  });

  test('saving shows a big tick with Listo! on Home instead of a message, then it goes', async () => {
    const { user } = await renderApp({ state: baseState(), path: '/add' });
    await user.type(screen.getByLabelText('Amount in rupees'), '450');
    await user.click(screen.getByRole('button', { name: 'Groceries' }));
    await user.click(screen.getByRole('button', { name: 'Save ₹450.00' }));

    const tick = await screen.findByTestId('saved-tick');
    expect(tick.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(within(screen.getByRole('status')).getByText('Listo! Entry saved')).toHaveClass('visually-hidden');
    expect(within(tick).getByText('Listo!')).toHaveAttribute('lang', 'es');
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.getByRole('region', { name: 'This month' })).toBeInTheDocument(); // landed on Home
    await waitFor(() => expect(screen.queryByTestId('saved-tick')).not.toBeInTheDocument(), { timeout: 2500 });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  test('asks for an amount and a category', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Type an amount first.');
    await user.type(screen.getByLabelText('Amount in rupees'), '80');
    await user.click(screen.getByRole('button', { name: 'Save ₹80.00' }));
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
    await user.click(screen.getByRole('button', { name: 'Save ₹450.00' }));
    const saved = await store.load();
    const pet = saved!.household.categories.find((c) => c.name === 'Pet care');
    expect(saved!.entries[0]).toEqual(expect.objectContaining({ cat: pet!.id, amount: 45000 }));
  });
});
describe('Where an expense is paid from', () => {
  test('cash is always paid from Cash in hand; switching back goes to Bank & UPI', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    await user.type(screen.getByLabelText('Amount in rupees'), '80');
    await user.click(screen.getByRole('button', { name: 'Transport' }));
    expect(screen.getByText(/Paying from Bank & UPI/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'change' }));
    pressed(within(screen.getByRole('group', { name: 'Pay from' })).getByRole('button', { name: 'Bank & UPI' }));
    expect(within(screen.getByRole('group', { name: 'Pay from' })).queryByRole('button', { name: 'Cash in hand' })).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('group', { name: 'Paid with' })).getByRole('button', { name: 'Cash' }));
    expect(screen.queryByRole('group', { name: 'Pay from' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save ₹80.00' }));
    expect((await store.load())?.entries[0]).toEqual(expect.objectContaining({ mode: 'cash', from: 'cash' }));
  });

  test('a spend can be paid from a pot, and stays out of Spent this month', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    await user.type(screen.getByLabelText('Amount in rupees'), '12000');
    await user.click(screen.getByRole('button', { name: 'Transport' }));
    await user.click(screen.getByRole('button', { name: 'change' }));
    await user.click(within(screen.getByRole('group', { name: 'Pay from' })).getByRole('button', { name: 'Travel' }));
    await user.click(screen.getByRole('button', { name: 'Save ₹12,000.00' }));
    expect((await store.load())?.entries[0]).toEqual(expect.objectContaining({ from: 'travel', amount: 1200000 }));
    const card = await screen.findByRole('region', { name: 'This month' });
    expect(within(card).getByText('How much does the house have for November?')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Transport/ })).toHaveTextContent('from Travel');
  });
});
describe('Money in and moves', () => {
  test('an empty month asks for money in; adding it fills Bank & UPI', async () => {
    const { user, store } = await renderApp({ state: baseState() });
    const card = screen.getByRole('region', { name: 'This month' });
    expect(within(card).getByText('How much does the house have for November?')).toBeInTheDocument();
    expect(within(card).getByText('Or just add spends. Sen will show what you spent.')).toBeInTheDocument();
    await user.click(within(card).getByRole('link', { name: '+ Add money in' }));
    pressed(screen.getByRole('button', { name: 'Money in' }));
    await user.type(screen.getByLabelText('Amount in rupees'), '70000');
    await user.click(within(screen.getByRole('group', { name: 'Who gave it' })).getByRole('button', { name: 'Tushar' }));
    pressed(within(screen.getByRole('group', { name: 'Came as' })).getByRole('button', { name: 'Bank & UPI' }));
    expect(screen.getByText('Money in isn’t spending. The month’s spending comes out of it.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save ₹70,000.00' }));

    expect((await store.load())?.entries[0]).toEqual(expect.objectContaining({ kind: 'contribution', by: 't', amount: 7000000 }));
    expect((await store.load())?.entries[0]).not.toHaveProperty('to');
    const after = await screen.findByRole('region', { name: 'This month' });
    expect(within(after).getByText('Left to spend')).toBeInTheDocument();
    expect(within(after).getByText('₹70,000.00', { selector: '.remaining-amount' })).toBeInTheDocument();
    expect(within(after).getByRole('meter')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByRole('link', { name: /Money in · Tushar/ })).toHaveTextContent('into Bank & UPI');
  });

  test('Got cash moves money from Bank & UPI to Cash in hand, and can’t take more than Bank & UPI has', async () => {
    const topUp: Entry = { id: 'c1', createdAt: 1, kind: 'contribution', amount: 10000_00, date: '2026-11-01', by: 't' };
    const { user, store } = await renderApp({ state: baseState([topUp]) });
    await user.click(screen.getByRole('link', { name: 'Got cash' }));
    pressed(screen.getByRole('button', { name: 'Move' }));
    pressed(screen.getByRole('button', { name: /^Got cash/ }));
    expect(screen.getByText(/Bank & UPI has ₹10,000.00\. Moving money isn’t spending\./)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Amount in rupees'), '12000');
    await user.click(screen.getByRole('button', { name: 'Save ₹12,000.00' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Bank & UPI only has ₹10,000.00 to move.');

    await user.clear(screen.getByLabelText('Amount in rupees'));
    await user.type(screen.getByLabelText('Amount in rupees'), '4000');
    await user.click(screen.getByRole('button', { name: 'Save ₹4,000.00' }));
    expect((await store.load())?.entries[1]).toEqual(expect.objectContaining({ kind: 'move', from: 'household', to: 'cash', amount: 400000 }));
    const where = (await screen.findByText('Where the money is')).closest('details')!;
    expect(within(where).getByRole('link', { name: /Bank & UPI/ })).toHaveTextContent('₹6,000.00');
    expect(within(where).getByRole('link', { name: /Cash in hand/ })).toHaveTextContent('₹4,000.00');
    // Just money changing pockets: still all of it left.
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '100');
  });

  test('Keep aside moves money into a pot', async () => {
    const topUp: Entry = { id: 'c1', createdAt: 1, kind: 'contribution', amount: 10000_00, date: '2026-11-01', by: 't' };
    const { user } = await renderApp({ state: baseState([topUp]), path: '/add?kind=move&to=travel' });
    pressed(screen.getByRole('button', { name: /^Keep aside/ }));
    pressed(within(screen.getByRole('group', { name: 'Into pot' })).getByRole('button', { name: 'Travel' }));
    await user.type(screen.getByLabelText('Amount in rupees'), '7000');
    await user.click(screen.getByRole('button', { name: 'Save ₹7,000.00' }));
    const aside = await screen.findByRole('region', { name: 'Kept aside' });
    expect(within(aside).getByRole('link', { name: /Travel/ })).toHaveTextContent('₹7,000.00');
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '30');
    expect(screen.getByRole('region', { name: 'This month' })).toHaveClass('level-amber');
  });
});
describe('Left to spend with the confirmed test month', () => {
  test('₹39,450.00 left of ₹1,52,001.00, shown amber, with the per-day figure', async () => {
    await renderApp({ state: baseState(monthEntries) });
    const card = screen.getByRole('region', { name: 'This month' });
    expect(card).toHaveClass('level-amber');
    expect(within(card).getByText('Left to spend')).toBeInTheDocument();
    expect(within(card).getByText('₹39,450.00')).toBeInTheDocument();
    expect(within(card).getByRole('meter')).toHaveAttribute('aria-valuenow', '26');
    expect(screen.getByText('Last day of the month')).toBeInTheDocument();
    expect(within(card).getByTestId('per-day')).toHaveTextContent('₹39,450.00 for today');
    expect(within(card).getByText(/^Spent/)).toHaveTextContent('Spent ₹92,551.00 of ₹1,52,001.00');
    expect(screen.getByText('₹49,001.00 left over from October')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Kept aside' })).getByRole('link', { name: /Travel/ })).toHaveTextContent('₹10,500.00');
  });

  test('spending with nothing put in shows Spent this month: no Bank & UPI, no negative, no meter', async () => {
    const spend: Entry = { id: 'x', createdAt: 1, kind: 'expense', amount: 25000, date: '2026-11-13', by: 'a', cat: 'misc', mode: 'upi', from: 'household' };
    await renderApp({ state: baseState([spend]) });
    const card = screen.getByRole('region', { name: 'This month' });
    expect(card).not.toHaveClass('level-red');
    expect(within(card).getByText('Spent this month')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Add money in to see what’s left' })).toBeInTheDocument();
    expect(screen.queryByText(/Bank & UPI/)).not.toBeInTheDocument();
    expect(screen.queryByText(/−₹/)).not.toBeInTheDocument();
    expect(screen.queryByRole('meter')).not.toBeInTheDocument();
  });
});
describe('History', () => {
  test('the History tab lists the month by day, with filters for person, category and wallet', async () => {
    const { user } = await renderApp({ state: baseState(monthEntries) });
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'History' }));
    expect(screen.getByRole('heading', { name: 'History' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '‹ Home' })).not.toBeInTheDocument();
    expect(screen.getByText('38 entries · spent ₹99,051.00')).toBeInTheDocument();
    const first = screen.getByRole('region', { name: 'Today' });
    expect(within(first).getByRole('link', { name: /Courier/ })).toBeInTheDocument();
    expect(within(first).getByText('spent ₹500.00')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Everyone' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'All categories' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Everywhere' })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Wallet'), 'travel');
    // The move in, the train tickets, and the move back.
    expect(screen.getByText(/^3 entries · spent ₹6,500.00/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Person'), 'a');
    expect(screen.getByText(/^1 entry · spent ₹0.00/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Category'), 'rent');
    expect(screen.getByText('Nothing matches these filters this month.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText(/^38 entries/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('heading', { name: 'October 2026' })).toBeInTheDocument();
    expect(screen.getByText(/^2 entries · spent ₹999.00/)).toBeInTheDocument();
  });

  test('a move can be deleted from history and put back with Undo', async () => {
    const { user, store } = await renderApp({ state: baseState(monthEntries), path: '/history?wallet=travel' });
    await user.click(screen.getByRole('link', { name: /Took back from Travel/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect((await store.load())!.entries.find((e) => e.id === 'back1')).toBeUndefined();
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await store.load())!.entries.find((e) => e.id === 'back1')).toBeDefined());
  });
});
describe('Pots', () => {
  test('make a pot, put money in, then close it with its money moved back to Bank & UPI', async () => {
    const topUp: Entry = { id: 'c1', createdAt: 1, kind: 'contribution', amount: 5000_00, date: '2026-11-01', by: 't' };
    const noTravel = { ...household, wallets: household.wallets.filter((w) => w.id !== 'travel') };
    const { user, store } = await renderApp({ state: baseState([topUp], { household: noTravel }) });
    await user.click(screen.getByRole('link', { name: '+ Keep money aside' }));
    expect(screen.getByText('For Diwali, a trip or school fees. Money you keep aside isn’t counted in “Left to spend”.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Pot name'), 'Goa trip');
    await user.click(screen.getByRole('button', { name: 'Make pot' }));
    expect(await screen.findByRole('heading', { name: 'Goa trip' })).toBeInTheDocument();
    expect(screen.getByText('In this pot')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Put money in' }));
    await user.type(screen.getByLabelText('Amount in rupees'), '2000');
    await user.click(screen.getByRole('button', { name: 'Save ₹2,000.00' }));
    await user.click(within(await screen.findByRole('region', { name: 'Kept aside' })).getByRole('link', { name: /Goa trip/ }));
    expect(screen.getByRole('link', { name: 'Take money out' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close pot' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Close Goa trip?' });
    expect(within(dialog).getByText('Where should the ₹2,000.00 left in Goa trip go?')).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: 'Bank & UPI' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Close pot' }));

    expect(await screen.findByText('Goa trip closed. ₹2,000.00 moved to Bank & UPI.')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Kept aside' })).queryByRole('link', { name: /Goa trip/ })).not.toBeInTheDocument();
    const saved = (await store.load())!;
    expect(saved.household.wallets.find((w) => w.name === 'Goa trip')!.closed).toBe(true);
    expect(saved.entries.at(-1)).toEqual(expect.objectContaining({ kind: 'move', amount: 200000, to: 'household', note: 'Closing Goa trip' }));
  });

  test('Bank & UPI and Cash in hand can’t be renamed or closed', async () => {
    await renderApp({ state: baseState(), path: '/wallet/cash' });
    expect(screen.getByRole('heading', { name: 'Cash in hand' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close pot' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename pot' })).not.toBeInTheDocument();
  });

  test('a pot name that is taken is refused', async () => {
    const { user } = await renderApp({ state: baseState(), path: '/wallet/new' });
    await user.type(screen.getByLabelText('Pot name'), 'travel');
    await user.click(screen.getByRole('button', { name: 'Make pot' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('There is already a pot called “travel”.');
  });

  test('a pot that went below zero shows a grey “is short by” line, not red', async () => {
    const spendTravel: Entry = { id: 's', createdAt: 1, kind: 'expense', amount: 50000, date: '2026-11-10', by: 't', cat: 'transport', mode: 'upi', from: 'travel' };
    await renderApp({ state: baseState([spendTravel]), path: '/wallet/travel' });
    expect(screen.getByText('Travel is short by ₹500.00. Put money in or take it from Bank & UPI.')).toHaveClass('muted');
    expect(screen.getByText('−₹500.00', { selector: '.big' })).not.toHaveClass('neg');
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
    expect(await screen.findByRole('status')).toHaveTextContent('Listo! Entry updated');
    expect(screen.getByTestId('saved-tick')).toBeInTheDocument();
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
    expect(screen.getByRole('heading', { name: 'November' })).toBeInTheDocument(); // still on Home
    expect((await store.load())?.entries).toHaveLength(1);

    swipe(150); // 150 px
    expect(await screen.findByText('Entry deleted')).toBeInTheDocument();
    expect((await store.load())?.entries).toEqual([]);
    expect(screen.getByRole('heading', { name: 'November' })).toBeInTheDocument();
  });

  test('an unknown entry address goes back Home', async () => {
    await renderApp({ state: baseState(), path: '/entry/nope' });
    expect(await screen.findByRole('heading', { name: 'November' })).toBeInTheDocument();
  });
});

describe('Month with the confirmed test month', () => {
  test('the Month tab opens on this month: spent, the comparison, where it went, who paid, money in; the bars are folded away', async () => {
    const { user } = await renderApp({ state: baseState(monthEntries) });
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Month' }));
    expect(screen.getByRole('heading', { name: 'Month' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    const spentCard = screen.getByRole('region', { name: 'Spent in November 2026' });
    expect(within(spentCard).getByText('₹92,551.00', { selector: '.big' })).toBeInTheDocument();
    // November is the month in progress (today is 30 Nov), so there is no comparison yet.
    expect(within(spentCard).getByText('So far this month')).toBeInTheDocument();
    expect(within(spentCard).queryByTestId('compare')).not.toBeInTheDocument();
    expect(within(spentCard).queryByText(/ than /)).not.toBeInTheDocument();
    expect(within(spentCard).getByText('₹6,500.00 spent from kept-aside pots (not counted above)')).toBeInTheDocument();

    const list = within(screen.getByRole('region', { name: 'Where it went' })).getByRole('list', { name: 'By category' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(11);
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('Rent₹35,000.00');
    expect(screen.getByRole('region', { name: 'Who paid' })).toHaveTextContent('Tushar₹50,169.00Asha₹41,313.00Maa₹1,069.00');
    expect(screen.getByRole('region', { name: 'Money in' })).toHaveTextContent('Tushar+₹70,000.00Asha+₹30,000.00');

    const chart = screen.getByRole('group', { name: 'Spending per month' });
    expect(chart.closest('details')).not.toHaveAttribute('open');
    expect(screen.getByText('Past months').closest('details')).toBe(chart.closest('details'));
  });

  test('Share: without a share sheet it is a WhatsApp link; Totals only drops the detail lines', async () => {
    const { user } = await renderApp({ state: baseState(monthEntries), path: '/month' });
    const link = screen.getByRole('link', { name: 'Share November on WhatsApp' });
    const href = link.getAttribute('href')!;
    expect(href.startsWith('https://wa.me/?text=')).toBe(true);
    expect(href).toContain(encodeURIComponent('Spent so far ₹')); // the month in progress: no comparison
    const sent = decodeURIComponent(href.slice('https://wa.me/?text='.length));
    expect(sent).toBe(monthShareText(monthEntries, household, '2026-11', { current: true }));
    expect(sent).toContain('Spent so far ₹92,551.00');
    expect(sent).not.toContain(' than ');
    expect(screen.getByTestId('share-text').textContent).toContain('Paid:');
    await user.click(screen.getByRole('switch', { name: 'Totals only' }));
    expect(screen.getByTestId('share-text').textContent).not.toContain('Paid:');
    expect(decodeURIComponent(screen.getByRole('link', { name: 'Share November on WhatsApp' }).getAttribute('href')!)).not.toContain('Paid:');
  });

  test('a month that is over keeps the comparison, on screen and in the share text', async () => {
    await renderApp({ state: baseState(monthEntries), path: '/month?m=2026-11', today: '2026-12-05' });
    const spentCard = screen.getByRole('region', { name: 'Spent in November 2026' });
    expect(within(spentCard).getByTestId('compare')).toHaveTextContent(comparisonText(compareToPreviousMonth(monthEntries, household.wallets, '2026-11'), '2026-11')!);
    expect(within(spentCard).getByTestId('compare')).toHaveTextContent('₹91,552.00 more than October');
    expect(within(spentCard).queryByText('So far this month')).not.toBeInTheDocument();
    const sent = decodeURIComponent(screen.getByRole('link', { name: 'Share November on WhatsApp' }).getAttribute('href')!.slice('https://wa.me/?text='.length));
    expect(sent).toContain('Spent ₹92,551.00 (₹91,552.00 more than October)');
  });

  test('Full account: start of month, money in, moved, spent, now', async () => {
    await renderApp({ state: baseState(monthEntries), path: '/month' });
    const account = screen.getByRole('region', { name: 'Full account' });
    const bank = within(account).getByLabelText('Bank & UPI');
    expect(bank).toHaveTextContent('Start of month₹49,001.00');
    expect(bank).toHaveTextContent('Money in+₹1,00,000.00Tushar₹70,000.00Asha₹30,000.00');
    expect(bank).toHaveTextContent('Moved from Travel+₹3,000.00');
    expect(bank).toHaveTextContent('Now₹35,965.50');
    expect(within(account).getByLabelText('Cash in hand')).toHaveTextContent('Now₹3,484.50');
    expect(within(account).getByLabelText('Travel')).toHaveTextContent('Now₹10,500.00');
  });

  test('tapping October in Past months shows October, which closed with what November opened with', async () => {
    const { user } = await renderApp({ state: baseState(monthEntries), path: '/month' });
    await user.click(screen.getByText('Past months'));
    await user.click(screen.getByRole('button', { name: /^October 2026:/ }));
    expect(screen.getByRole('heading', { name: 'October 2026' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Spent in October 2026' })).toHaveTextContent('₹999.00');
    expect(screen.queryByTestId('compare')).not.toBeInTheDocument(); // September had no spending
    const account = screen.getByRole('region', { name: 'Full account' });
    expect(within(account).getByLabelText('Bank & UPI')).toHaveTextContent('End of month₹49,001.00');
    expect(within(account).queryByLabelText('Travel')).not.toBeInTheDocument();
  });

  test('Days: one bar per day; tapping a day says what was spent', async () => {
    const { user } = await renderApp({ state: baseState(monthEntries), path: '/month' });
    await user.click(screen.getByText('Past months'));
    await user.click(screen.getByRole('button', { name: 'Days' }));
    expect(within(screen.getByRole('group', { name: 'Spending per day in November 2026' })).getAllByRole('button')).toHaveLength(30);
    await user.click(screen.getByRole('button', { name: '18 November 2026: ₹450.00 month’s spending, ₹6,500.00 from kept-aside pots' }));
    expect(screen.getByText(/^18 November 2026: spent/)).toHaveTextContent('18 November 2026: spent ₹6,950.00');
  });

  test('cannot go past the current month; the old /report address opens Month', async () => {
    await renderApp({ state: baseState(monthEntries), path: '/report' });
    expect(await screen.findByRole('heading', { name: 'Month' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
  });
});
describe('Family', () => {
  test('rename and hide a category', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/family' });
    await user.click(screen.getByText('Categories'));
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

  test('signing out asks first, then signs this phone out', async () => {
    const { user, store } = await renderApp({ state: baseState(monthEntries), path: '/family' });
    await user.click(screen.getByRole('button', { name: 'Sign out this phone' }));
    expect(screen.getByText('Agarwal Family and its 40 entries stay for the others. Join again any time with code 482 913.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('link', { name: 'Create a household' })).toBeInTheDocument();
    expect(await store.load()).toBeNull();
  });
});
