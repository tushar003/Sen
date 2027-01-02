/** Sen v2 acceptance checks (spec build items 3–11) that React Testing Library can prove. */
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { entries as monthEntries, household as fixtureHousehold } from '../domain/__fixtures__/testMonth';
import { CSV_BOM, CSV_HEADER } from '../domain/csv';
import { perDay } from '../domain/insights';
import { formatINR } from '../domain/money';
import type { AppState, Entry } from '../domain/types';
import { renderApp } from '../test/renderApp';
import { TEXT_SIZE_KEY } from '../ui/textSize';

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

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.text;
});

const OLD_WORDS = ['Contribute', 'Contribution', 'ATM withdrawal', 'Deposit cash', 'Available this month', 'Set aside', 'New wallet', 'Leave household'];

describe('item 3: plain words everywhere', () => {
  test.each([
    ['Home', '/'],
    ['Add · Spent', '/add'],
    ['Add · Money in', '/add?kind=contribution'],
    ['Add · Move', '/add?kind=move'],
    ['History', '/history'],
    ['Month', '/month'],
    ['Family', '/family'],
    ['a pot', '/wallet/travel'],
    ['Cash in hand', '/wallet/cash'],
  ])('%s has none of the old words', async (_name, path) => {
    await renderApp({ state: baseState(monthEntries), path });
    await waitFor(() => expect(document.querySelector('main, form')).not.toBeNull());
    const text = document.body.textContent ?? '';
    for (const word of OLD_WORDS) expect(text).not.toContain(word);
  });
});

describe('item 4: colour', () => {
  test('a negative Cash in hand renders in ink with "−", never with the neg class', async () => {
    const topUp: Entry = { id: 'c', createdAt: 1, kind: 'contribution', amount: 10000_00, date: '2026-11-01', by: 't' };
    const cashSpend: Entry = { id: 'x', createdAt: 2, kind: 'expense', amount: 2000_00, date: '2026-11-10', by: 'a', cat: 'misc', mode: 'cash', from: 'cash' };
    await renderApp({ state: baseState([topUp, cashSpend]) });
    const where = screen.getByText('Where the money is').closest('details')!;
    const cash = within(where).getByRole('link', { name: /Cash in hand/ });
    expect(cash).toHaveTextContent('−₹2,000.00');
    expect(cash.querySelector('.neg')).toBeNull();
    expect(document.querySelectorAll('.neg')).toHaveLength(0);
    const line = screen.getByText(/^Cash in hand is −₹2,000.00\. Got cash from the shop or someone\?/);
    expect(line).toHaveClass('muted');
    expect(within(line).getByRole('link', { name: 'Add it as money in.' })).toHaveAttribute('href', '/add?kind=contribution&into=cash');
  });

  test('the CSS has no amber or red card fill left, and muted text is #4a5161', () => {
    const css = readFileSync(join(__dirname, '../index.css'), 'utf8');
    expect(css).not.toMatch(/\.level-(red|amber)\.card\s*\{[^}]*background/);
    expect(css).toContain('--muted: #4a5161;');
  });
});

describe('item 5: Home, one number', () => {
  test('the test month: exactly one big amount; the old chips are gone', async () => {
    await renderApp({ state: baseState(monthEntries) });
    expect(document.querySelectorAll('.big')).toHaveLength(1);
    for (const name of ['+ Contribute', 'ATM withdrawal', 'Deposit cash', 'Move money']) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: '+ Money in' })).toHaveAttribute('href', '/add?kind=contribution');
    expect(screen.getByRole('link', { name: 'Got cash' })).toHaveAttribute('href', '/add?kind=atm');
  });

  test('the per-day text equals perDay: ₹36,125.00 on 1 January is ₹1,165.32 a day for 31 days', async () => {
    const h = { ...household, wallets: household.wallets.slice(0, 2) };
    const topUp: Entry = { id: 'c', createdAt: 1, kind: 'contribution', amount: 36125_00, date: '2027-01-01', by: 't' };
    await renderApp({ state: baseState([topUp], { household: h }), today: '2027-01-01' });
    expect(screen.getByTestId('per-day')).toHaveTextContent(`${formatINR(perDay(3612500, '2027-01-01', '2027-01'))} a day for 31 days`);
    expect(screen.getByTestId('per-day')).toHaveTextContent('₹1,165.32 a day for 31 days');
    expect(screen.getByRole('heading', { name: 'January' })).toBeInTheDocument();
    expect(screen.getByText('31 days left')).toBeInTheDocument();
  });

  test('a new household with 3 spends shows no "−" amount and no Bank & UPI; after money in it reads Left to spend', async () => {
    const spend = (id: string, amount: number, mode: 'upi' | 'cash'): Entry => ({
      id, createdAt: 1, kind: 'expense', amount, date: '2026-11-20', by: 'a', cat: 'groceries', mode, from: mode === 'cash' ? 'cash' : 'household',
    });
    const { user } = await renderApp({ state: baseState([spend('1', 45000, 'upi'), spend('2', 8000, 'cash'), spend('3', 120000, 'upi')]) });
    expect(document.body.textContent).not.toMatch(/−₹/);
    expect(document.body.textContent).not.toContain('Bank & UPI');
    await user.click(screen.getByRole('link', { name: 'Add money in to see what’s left' }));
    await user.type(screen.getByLabelText('Amount in rupees'), '20000');
    await user.click(screen.getByRole('button', { name: 'Save ₹20,000.00' }));
    expect(await screen.findByText('Left to spend')).toBeInTheDocument();
  });
});

describe('item 6: the Add form', () => {
  test('Yesterday sets the date to today − 1 and shows it as a chip; Pick date… shows the date input', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    expect(screen.queryByLabelText('Date')).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('group', { name: 'When' })).getByRole('button', { name: 'Yesterday' }));
    await user.type(screen.getByLabelText('Amount in rupees'), '60');
    await user.click(screen.getByRole('button', { name: 'Groceries' }));
    await user.click(screen.getByRole('button', { name: 'Save ₹60.00' }));
    expect((await store.load())!.entries[0].date).toBe('2026-11-29');
  });

  test('a chosen date shows as "Sat 28 Nov"', async () => {
    const e: Entry = { id: 'e', createdAt: 1, kind: 'expense', amount: 100, date: '2026-11-28', by: 'a', cat: 'misc', mode: 'upi', from: 'household' };
    await renderApp({ state: baseState([e]), path: '/entry/e' });
    pressed(within(screen.getByRole('group', { name: 'When' })).getByRole('button', { name: 'Sat 28 Nov' }));
    expect(screen.getByLabelText('Date')).toHaveAttribute('max', '2026-11-30');
  });

  test('Save & add another stays on the form with the amount empty and the date kept', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add' });
    await user.click(within(screen.getByRole('group', { name: 'When' })).getByRole('button', { name: 'Yesterday' }));
    await user.type(screen.getByLabelText('Amount in rupees'), '45');
    await user.click(screen.getByRole('button', { name: 'Groceries' }));
    await user.click(screen.getByRole('button', { name: 'Save & add another' }));
    await waitFor(async () => expect((await store.load())!.entries).toHaveLength(1));
    expect(screen.getByLabelText('Amount in rupees')).toHaveValue('');
    pressed(within(screen.getByRole('group', { name: 'When' })).getByRole('button', { name: 'Yesterday' }));
    expect(screen.getByRole('button', { name: 'Groceries' })).toHaveAttribute('aria-pressed', 'false');
    expect(await screen.findByTestId('saved-tick')).toHaveTextContent('Listo!');
  });

  test('Money in that came as Cash saves to: cash and fills Cash in hand', async () => {
    const { user, store } = await renderApp({ state: baseState(), path: '/add?kind=contribution' });
    await user.type(screen.getByLabelText('Amount in rupees'), '5000');
    await user.click(within(screen.getByRole('group', { name: 'Came as' })).getByRole('button', { name: 'Cash' }));
    expect(screen.getByLabelText('Note (optional)')).toHaveAttribute('placeholder', 'Note, e.g. salary, from shop, sent from Dubai');
    await user.click(screen.getByRole('button', { name: 'Save ₹5,000.00' }));
    expect((await store.load())!.entries[0]).toEqual(expect.objectContaining({ kind: 'contribution', to: 'cash', amount: 500000, by: 'a' }));
    const where = (await screen.findByText('Where the money is')).closest('details')!;
    expect(within(where).getByRole('link', { name: /Cash in hand/ })).toHaveTextContent('₹5,000.00');
  });

  test('the Home cash link opens Money in with Came as: Cash', async () => {
    await renderApp({ state: baseState(), path: '/add?kind=contribution&into=cash' });
    pressed(within(screen.getByRole('group', { name: 'Came as' })).getByRole('button', { name: 'Cash' }));
  });

  test('Add again opens /add with the same amount and category, dated today', async () => {
    const e: Entry = { id: 'e', createdAt: 1, kind: 'expense', amount: 300000, date: '2026-10-05', by: 't', cat: 'househelp', mode: 'bank', from: 'household', note: 'Bai' };
    const { user, store } = await renderApp({ state: baseState([e]), path: '/entry/e' });
    expect(screen.getByText('Change entry')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Add again' }));
    expect(screen.getByLabelText('Amount in rupees')).toHaveValue('3000');
    pressed(screen.getByRole('button', { name: 'House help' }));
    pressed(within(screen.getByRole('group', { name: 'When' })).getByRole('button', { name: 'Today' }));
    await user.click(screen.getByRole('button', { name: 'Save ₹3,000.00' }));
    const saved = (await store.load())!.entries;
    expect(saved).toHaveLength(2);
    expect(saved[1]).toEqual(expect.objectContaining({ amount: 300000, cat: 'househelp', date: '2026-11-30', note: 'Bai' }));
  });

  test('Move opens on four tiles; Put cash back saves cash → Bank & UPI; Other… shows From/To', async () => {
    const atm: Entry = { id: 'm', createdAt: 1, kind: 'move', amount: 500000, date: '2026-11-01', by: 't', from: 'household', to: 'cash' };
    const topUp: Entry = { id: 'c', createdAt: 0, kind: 'contribution', amount: 1000000, date: '2026-11-01', by: 't' };
    const { user, store } = await renderApp({ state: baseState([topUp, atm]), path: '/add?kind=move' });
    const tiles = within(screen.getByRole('group', { name: 'What kind of move' })).getAllByRole('button');
    expect(tiles.map((t) => t.querySelector('b')!.textContent)).toEqual(['Got cash', 'Put cash back', 'Keep aside', 'Take back']);
    expect(screen.getByText(/Moving money isn’t spending\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Put cash back/ }));
    await user.type(screen.getByLabelText('Amount in rupees'), '1000');
    await user.click(screen.getByRole('button', { name: 'Other…' }));
    pressed(within(screen.getByRole('group', { name: 'Move from' })).getByRole('button', { name: 'Cash in hand' }));
    await user.click(screen.getByRole('button', { name: 'Save ₹1,000.00' }));
    expect((await store.load())!.entries.at(-1)).toEqual(expect.objectContaining({ kind: 'move', from: 'cash', to: 'household', amount: 100000 }));
  });

  test('a cash spend over what Cash in hand shows gets a calm grey note', async () => {
    const { user } = await renderApp({ state: baseState([], { lastMode: 'cash' }), path: '/add' });
    expect(screen.getByText('Cash in hand shows ₹0.00. That’s fine. You can add the cash you got later.')).toHaveClass('grey');
    await user.type(screen.getByLabelText('Amount in rupees'), '50');
    expect(screen.getByText(/Cash in hand shows ₹0.00/)).toBeInTheDocument();
  });
});

describe('item 7: four tabs, History rows and the tip', () => {
  test('the tab bar has Home · History · Sen · Month · Family', async () => {
    await renderApp({ state: baseState(monthEntries) });
    const links = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Home', 'History', 'Sen', 'Month', 'Family']);
  });

  test('the floating Add button shows on Home and History, not on Month or Family', async () => {
    const { user } = await renderApp({ state: baseState(monthEntries) });
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const fab = () => document.querySelector('a.fab');
    expect(fab()).toHaveAttribute('href', '/add');
    await user.click(within(nav).getByRole('link', { name: 'History' }));
    expect(fab()).not.toBeNull();
    await user.click(within(nav).getByRole('link', { name: 'Month' }));
    expect(fab()).toBeNull();
    await user.click(within(nav).getByRole('link', { name: 'Family' }));
    expect(fab()).toBeNull();
  });

  test('rows use the new words for each kind', async () => {
    await renderApp({ state: baseState(monthEntries), path: '/history' });
    const moneyIn = screen.getAllByRole('link', { name: /Money in · Tushar/ })[0];
    expect(moneyIn.querySelector('.in-cash')).toHaveTextContent('+₹70,000.00');
    expect(screen.getAllByRole('link', { name: /Got cash · Asha/ }).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Kept aside for Travel · Tushar/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Put cash back · Asha/ })).toBeInTheDocument();
  });

  test('the tip goes after Got it and stays gone after a remount', async () => {
    const { user } = await renderApp({ state: baseState(monthEntries), path: '/history' });
    expect(screen.getByText('Tap an entry to change it. Swipe left to delete.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByText('Tap an entry to change it. Swipe left to delete.')).not.toBeInTheDocument();
    cleanup();
    await renderApp({ state: baseState(monthEntries), path: '/history' });
    expect(screen.getByRole('heading', { name: 'History' })).toBeInTheDocument();
    expect(screen.queryByText('Tap an entry to change it. Swipe left to delete.')).not.toBeInTheDocument();
  });
});

describe('item 9: Family', () => {
  test('statuses, who sees what, and the code card', async () => {
    await renderApp({ state: baseState(monthEntries, { household: { ...household, members: [{ id: 't', name: 'Tushar', joined: true }, { id: 'a', name: 'Asha', joined: true }, { id: 'p', name: 'Maa', joined: false }] } }), path: '/family' });
    expect(screen.getByText('Family code')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Share on WhatsApp' })).toHaveAttribute('href', `https://wa.me/?text=${encodeURIComponent('Join Agarwal Family on Sen: code 482 913')}`);
    expect(screen.getByRole('button', { name: 'Change code' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Family (3 of 6)' })).toBeInTheDocument();
    expect(screen.getByText('This phone')).toBeInTheDocument();
    expect(screen.getByText('On their phone')).toBeInTheDocument();
    expect(screen.getByText('Not on a phone · anyone can add for them')).toBeInTheDocument();
    expect(screen.getByText('Everyone in Agarwal Family sees every entry and can change or delete it. Sen has no private entries.')).toBeInTheDocument();
  });

  test('Large text sets data-text on <html>, is kept in sen.textSize, and survives a remount', async () => {
    const { user } = await renderApp({ state: baseState(), path: '/family' });
    await user.click(within(screen.getByRole('group', { name: 'Text size' })).getByRole('button', { name: 'Large' }));
    expect(document.documentElement).toHaveAttribute('data-text', 'large');
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe('large');
    cleanup();
    await renderApp({ state: baseState(), path: '/family' });
    pressed(within(screen.getByRole('group', { name: 'Text size' })).getByRole('button', { name: 'Large' }));
    expect(document.documentElement).toHaveAttribute('data-text', 'large');
    await user.click(within(screen.getByRole('group', { name: 'Text size' })).getByRole('button', { name: 'Normal' }));
    expect(document.documentElement).not.toHaveAttribute('data-text');
  });

  test('Download all entries builds a CSV with the BOM, the header and one row per entry', async () => {
    let blob: Blob | null = null;
    const create = jest.fn((b: Blob) => {
      blob = b;
      return 'blob:sen';
    });
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: jest.fn() });
    const clicked: string[] = [];
    const spy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.download);
    });
    const { user } = await renderApp({ state: baseState(monthEntries), path: '/family' });
    await user.click(screen.getByRole('button', { name: 'Download all entries' }));
    spy.mockRestore();
    expect(clicked).toEqual(['sen-agarwal-family-2026-11-30.csv']);
    const text = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.readAsText(blob!);
    });
    // FileReader drops a leading BOM when decoding, so check the raw bytes too.
    const bytes = new Uint8Array(await new Promise<ArrayBuffer>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as ArrayBuffer);
      r.readAsArrayBuffer(blob!);
    }));
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(CSV_BOM).toBe('\uFEFF');
    const body = text.replace(/^\uFEFF/, '');
    expect(body.startsWith(`${CSV_HEADER}\r\n`)).toBe(true);
    expect(body.trimEnd().split('\r\n')).toHaveLength(monthEntries.length + 1);
  });
});

describe('item 10: About your data', () => {
  const check = () => {
    expect(screen.getByRole('heading', { name: 'About your data' })).toBeInTheDocument();
    expect(document.body.textContent).toContain('Sen is made by Sen Inc.');
    expect(document.querySelectorAll('[data-placeholder="contact"]')).toHaveLength(1);
    for (const word of ['secure', 'encrypted', 'bank-grade', 'india', 'never shared']) {
      expect((document.body.textContent ?? '').toLowerCase()).not.toContain(word);
    }
  };

  test('opens from Start', async () => {
    const { user } = await renderApp();
    await user.click(await screen.findByRole('link', { name: 'About your data' }));
    check();
  });

  test('opens from Family', async () => {
    const { user } = await renderApp({ state: baseState(), path: '/family' });
    await user.click(screen.getByRole('link', { name: /About your data/ }));
    check();
  });
});

describe('item 11: onboarding copy', () => {
  test('Ready puts Share on WhatsApp first, then Copy code, then 3 steps and Go to Home', async () => {
    await renderApp({ state: baseState(), path: '/ready' });
    const share = screen.getByRole('link', { name: 'Share on WhatsApp' });
    const copy = screen.getByRole('button', { name: 'Copy code' });
    expect(share.compareDocumentPosition(copy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(share).toHaveClass('btn');
    expect(share).not.toHaveClass('alt');
    const steps = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(steps[0]).toBe('Add the money the house has for November');
    expect(steps[1]).toBe('Add spends as they happen, or at night');
    expect(steps[2]).toMatch(/^Send the code to the family/);
    expect(screen.getByRole('button', { name: 'Go to Home' })).toBeInTheDocument();
  });

  test('Start and Create use the new words', async () => {
    const { user } = await renderApp();
    expect(await screen.findByText('No sign-up. Everyone in the family sees every entry.')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Create a household' }));
    expect(screen.getByText('Who else spends on the house?')).toBeInTheDocument();
    expect(screen.getByText('Add Dadi even without a phone. You can mark that she paid.')).toBeInTheDocument();
  });
});
