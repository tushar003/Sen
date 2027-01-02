/** Sen, the capture chat: the tab, typed lists, the proposal card, screenshots (fake reader) and the About page. */
import { act, screen, waitFor, within } from '@testing-library/react';
import { CHAT_KEY, CONSENT_KEY, COUNT_KEY } from '../bot/chat';
import { COPY } from '../bot/copy';
import { FOUNDER_LIST, SEN_TODAY, sharmaState } from '../domain/__fixtures__/senBot';
import type { ReadResult } from '../domain/receiptRead';
import type { Entry } from '../domain/types';
import type { FakeReader, MemoryStoreBot } from '../storage/memoryStore';
import { ConnectionError, type Store } from '../storage/store';
import { renderApp } from '../test/renderApp';

const coffeeYesterday: Entry = {
  id: 'old-coffee', kind: 'expense', date: '2027-01-01', amount: 48800, cat: 'eatingout', mode: 'upi', from: 'household', by: 'rahul', note: 'Coffee', createdAt: 1,
};
/** A small January spend, so Home shows a month total before and after. */
const milk: Entry = { id: 'milk', kind: 'expense', date: '2027-01-01', amount: 10000, cat: 'groceries', mode: 'cash', from: 'cash', by: 'rahul', note: 'Milk', createdAt: 2 };

function bot(reader: FakeReader = async () => ({ kind: 'unreadable' }), screenshots = true): MemoryStoreBot & { calls: string[] } {
  const calls: string[] = [];
  return {
    screenshots,
    calls,
    reader: async (d) => {
      calls.push(d);
      return reader(d);
    },
  };
}

async function openSen(opts: { entries?: Entry[]; bot?: MemoryStoreBot; wrapStore?: (s: Store) => Store; path?: string } = {}) {
  const r = await renderApp({ state: sharmaState(opts.entries ?? []), path: opts.path ?? '/sen', today: SEN_TODAY, bot: opts.bot, wrapStore: opts.wrapStore });
  return r;
}

const composer = () => screen.getByRole('textbox', { name: 'Message to Sen' });
const log = () => screen.getByRole('log', { name: 'Chat with Sen' });

async function sendText(user: Awaited<ReturnType<typeof openSen>>['user'], text: string) {
  await user.click(composer());
  await user.paste(text);
  await user.click(screen.getByRole('button', { name: 'Send' }));
}

const pngFile = () => new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])], 'synthetic.png', { type: 'image/png' });

async function sendScreenshot(user: Awaited<ReturnType<typeof openSen>>['user']) {
  await user.upload(screen.getByTestId('screenshot-input'), pngFile());
}

const atlas: ReadResult = {
  kind: 'payment', amount: 1560000, amountCheck: false, payee: 'Atlas Visa Services', date: '2026-12-24', dateCheck: false, mode: 'upi', modeCheck: false,
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('B7: the Sen tab and chat', () => {
  test('first visit: the welcome, word for word, with example chips; no floating Add', async () => {
    await openSen();
    expect(within(log()).getByText(COPY.W1('Sunita'))).toBeInTheDocument();
    expect(COPY.W1('Sunita')).toBe("Hi Sunita, I'm Sen. Tell me what you spent and I'll add it to the family's month.");
    expect(within(log()).getByText('Write one spend on each line, like this:')).toBeInTheDocument();
    for (const chip of ['Coffee - 488', 'Sabzi 450 cash', 'Auto 120 yesterday', 'Send a payment screenshot']) {
      expect(within(log()).getByRole('button', { name: chip })).toBeInTheDocument();
    }
    expect(within(log()).getByText('Nothing is saved until you tap Save.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sen' })).toBeInTheDocument();
    expect(screen.getByText('Type what you spent, or send a payment screenshot.')).toBeInTheDocument();
    expect(document.querySelector('a.fab')).toBeNull();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  test('tapping “Coffee - 488” fills the composer and adds no message', async () => {
    const { user } = await openSen();
    const before = within(log()).getAllByText(/./).length;
    await user.click(within(log()).getByRole('button', { name: 'Coffee - 488' }));
    expect(composer()).toHaveValue('Coffee - 488');
    expect(within(log()).getAllByText(/./).length).toBe(before);
  });

  test('“hi” gets W4; a question gets Q0 with a link to Month', async () => {
    const { user } = await openSen();
    await sendText(user, 'hi');
    expect(within(log()).getByText(COPY.W4)).toBeInTheDocument();
    await sendText(user, 'In January which is my highest spend category?');
    expect(within(log()).getByText(/I can't answer questions yet/)).toBeInTheDocument();
    expect(within(log()).getByRole('link', { name: 'Month tab' })).toHaveAttribute('href', '/month');
  });

  test('the chat survives a remount; pictures are never stored', async () => {
    const reader = bot(async () => atlas);
    localStorage.setItem(CONSENT_KEY, '1');
    const { user } = await openSen({ bot: reader });
    await sendText(user, 'hi');
    await sendScreenshot(user);
    await screen.findByText(COPY.P3('Atlas Visa Services'));
    expect(reader.calls[0]).toMatch(/^data:image\/png;base64,/);
    const stored = localStorage.getItem(CHAT_KEY)!;
    expect(stored).not.toContain('data:');
    expect(stored).toContain('Atlas Visa Services');
    document.body.innerHTML = '';
    await openSen({ bot: reader });
    expect(within(log()).getByText(COPY.W4)).toBeInTheDocument();
    expect(within(log()).getByText('hi')).toBeInTheDocument();
    // Same page, so the thumbnail is still in memory; a real reload loses it (nothing image-like is stored).
    expect(within(log()).getByRole('img', { name: 'Your screenshot' })).toBeInTheDocument();
    expect(within(log()).getByRole('button', { name: 'Save ₹15,600.00' })).toBeInTheDocument();
  });

  test('“Tell Sen” on the Add form links to the chat', async () => {
    await openSen({ path: '/add' });
    expect(screen.getByRole('link', { name: 'Tell Sen' })).toHaveAttribute('href', '/sen');
  });

  test('Clear chat empties the log; W4 shows', async () => {
    const { user } = await openSen();
    await sendText(user, 'hi');
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(screen.getByRole('button', { name: 'Clear chat' }));
    expect(within(log()).queryByText('hi')).not.toBeInTheDocument();
    expect(within(log()).getByText(COPY.W4)).toBeInTheDocument();
  });
});

describe('B8: the proposal card', () => {
  test('the founder’s list: guessed pills, a new Donations category, Save all, Listo!, Home total, Undo', async () => {
    const { user, store } = await openSen({ entries: [milk] });
    await sendText(user, FOUNDER_LIST);
    expect(within(log()).getByText(COPY.P2(5))).toBeInTheDocument();
    expect(COPY.P2(5)).toBe('Found 5 spends. Check the amber ones, then save.');
    expect(within(log()).getByRole('heading', { name: '5 spends · ₹904.00' })).toBeInTheDocument();
    expect(within(log()).getByText('Today · UPI · Sunita')).toBeInTheDocument();
    for (const [note, cat] of [['Tickets', 'Transport'], ['Mandir', 'Misc'], ['Chap', 'Eating out']]) {
      const row = within(log()).getByRole('group', { name: new RegExp(`^${note},`) });
      expect(within(row).getByRole('button', { name: `Category: ${cat}, guessed. Change` })).toHaveTextContent(`${cat} · guessed`);
    }
    const coffee = within(log()).getByRole('group', { name: /^Coffee,/ });
    expect(within(coffee).getByRole('button', { name: 'Category: Eating out. Change' })).not.toHaveTextContent('guessed');

    // The tab shows a dot while the card waits.
    expect(screen.getByRole('link', { name: 'Sen: 1 list waiting to be saved' })).toBeInTheDocument();

    await user.click(within(log()).getByRole('button', { name: '＋ Make a “Donations” category' }));
    expect(await within(log()).findByText(COPY.S4('Donations'))).toBeInTheDocument();
    const household = (await store.load())!.household;
    const donations = household.categories.find((c) => c.name === 'Donations')!;
    expect(donations).toBeDefined();
    const mandir = within(log()).getByRole('group', { name: /^Mandir,/ });
    expect(within(mandir).getByRole('button', { name: 'Category: Donations. Change' })).toBeInTheDocument();

    await user.click(within(log()).getByRole('button', { name: 'Save 5 · ₹904.00' }));
    expect(await screen.findByText('Listo! 5 spends saved, ₹904.00.')).toBeInTheDocument();
    expect(screen.getByTestId('saved-tick')).toHaveTextContent('Listo!');
    const saved = (await store.load())!.entries.filter((e) => e.id !== 'milk');
    expect(saved).toHaveLength(5);
    expect(saved.map((e) => e.kind === 'expense' && [e.note, e.amount, e.cat, e.mode, e.from, e.by, e.date])).toEqual([
      ['Tickets', 8000, 'transport', 'upi', 'household', 'sunita', SEN_TODAY],
      ['Coffee', 48800, 'eatingout', 'upi', 'household', 'sunita', SEN_TODAY],
      ['Mandir', 1000, donations.id, 'upi', 'household', 'sunita', SEN_TODAY],
      ['Chap', 19000, 'eatingout', 'upi', 'household', 'sunita', SEN_TODAY],
      ['Dal', 13600, 'groceries', 'upi', 'household', 'sunita', SEN_TODAY],
    ]);
    const summary = within(log()).getByTestId('saved-card');
    expect(within(summary).getByRole('heading', { name: '✓ Saved 5 spends · ₹904.00' })).toBeInTheDocument();
    expect(summary).toHaveTextContent('Today · Sunita');
    expect(summary).toHaveTextContent('Tickets, Coffee, Mandir, Chap, Dal');
    expect(within(summary).getByRole('link', { name: 'View in History' })).toHaveAttribute('href', '/history');
    expect(within(log()).getByText('Got it. Next time, Mandir goes to Donations.')).toBeInTheDocument();
    expect(screen.queryByTestId('sen-dot')).toBeNull();

    // Home: ₹100.00 of milk before, ₹1,004.00 after.
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Home' }));
    expect(within(screen.getByRole('region', { name: 'This month' })).getByText('₹1,004.00')).toBeInTheDocument();
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Sen' }));

    await user.click(within(log()).getByRole('button', { name: 'Undo' }));
    expect(await within(log()).findByText(COPY.U1)).toBeInTheDocument();
    expect((await store.load())!.entries.map((e) => e.id)).toEqual(['milk']);
    expect(composer()).toHaveValue(FOUNDER_LIST);
  });

  test('Home before the list shows the milk only', async () => {
    await openSen({ entries: [milk], path: '/' });
    expect(within(screen.getByRole('region', { name: 'This month' })).getByText('₹100.00')).toBeInTheDocument();
  });

  test('a Coffee ₹488.00 already saved yesterday: that row starts skipped; Add anyway counts it', async () => {
    const { user, store } = await openSen({ entries: [coffeeYesterday] });
    await sendText(user, FOUNDER_LIST);
    expect(within(log()).getByText('Found 5 spends. 1 looks already saved, so I skipped it.')).toBeInTheDocument();
    expect(within(log()).queryByText(COPY.P2(5))).not.toBeInTheDocument();
    const coffee = within(log()).getByRole('group', { name: /^Coffee,.*skipped/ });
    expect(coffee).toHaveTextContent('Already in Sen? Rahul added “Coffee” ₹488.00 yesterday. Skipping it.');
    expect(within(log()).getByRole('heading', { name: '4 spends · ₹416.00' })).toBeInTheDocument();
    expect(within(log()).getByRole('button', { name: 'Save 4 · ₹416.00' })).toBeEnabled();
    await user.click(within(coffee).getByRole('button', { name: 'Add anyway' }));
    await user.click(within(log()).getByRole('button', { name: 'Save 5 · ₹904.00' }));
    await screen.findByText('Listo! 5 spends saved, ₹904.00.');
    expect((await store.load())!.entries).toHaveLength(6);
  });

  test('“2 chai 40” blocks Save until an amount is picked', async () => {
    const { user, store } = await openSen();
    await sendText(user, '2 chai 40');
    const save = within(log()).getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    expect(within(log()).getByText('Pick the amount for 1 spend first')).toBeInTheDocument();
    const choices = within(log()).getByRole('group', { name: 'Which amount for Chai?' });
    await user.click(within(choices).getByRole('button', { name: '₹40.00' }));
    await user.click(within(log()).getByRole('button', { name: 'Save ₹40.00' }));
    await screen.findByText('Listo! 1 spend saved, ₹40.00.');
    expect((await store.load())!.entries.map((e) => e.amount)).toEqual([4000]);
  });

  test('a failed save says E2, keeps the card and saves nothing', async () => {
    const { user, store } = await openSen({
      wrapStore: (s) => ({ ...s, saveEntries: async () => Promise.reject(new ConnectionError()) }),
    });
    await sendText(user, FOUNDER_LIST);
    await user.click(within(log()).getByRole('button', { name: 'Save 5 · ₹904.00' }));
    expect(await within(log()).findByRole('alert')).toHaveTextContent(COPY.E2);
    expect((await store.load())!.entries).toEqual([]);
    expect(within(log()).getByRole('button', { name: 'Save 5 · ₹904.00' })).toBeEnabled();
  });

  test('“Sabzi 450 cash” saves as cash from Cash in hand', async () => {
    const { user, store } = await openSen();
    await sendText(user, 'Sabzi 450 cash');
    expect(within(log()).getByRole('group', { name: /^Sabzi,/ })).toHaveTextContent('Cash');
    await user.click(within(log()).getByRole('button', { name: 'Save ₹450.00' }));
    await screen.findByText('Listo! 1 spend saved, ₹450.00.');
    expect((await store.load())!.entries).toEqual([expect.objectContaining({ note: 'Sabzi', amount: 45000, mode: 'cash', from: 'cash', cat: 'groceries' })]);
  });

  test('the row editor: Done with a new amount changes the card and writes nothing', async () => {
    const { user, store } = await openSen();
    await sendText(user, FOUNDER_LIST);
    await user.click(within(log()).getByRole('button', { name: 'Change Coffee' }));
    expect(screen.getByText('Change before saving')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Kind of entry' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save & add another/ })).not.toBeInTheDocument();
    const amount = screen.getByLabelText('Amount in rupees');
    await user.clear(amount);
    await user.type(amount, '500');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByText('Change before saving')).not.toBeInTheDocument();
    expect(within(log()).getByRole('heading', { name: '5 spends · ₹916.00' })).toBeInTheDocument();
    expect((await store.load())!.entries).toEqual([]);
  });

  test('the category sheet: one tap picks, and Sen says what it learned after saving', async () => {
    const { user } = await openSen();
    await sendText(user, 'Chap 190');
    await user.click(within(log()).getByRole('button', { name: 'Category: Eating out, guessed. Change' }));
    const sheet = screen.getByRole('dialog', { name: 'Category for Chap' });
    expect(within(sheet).getByText('Sen will remember this for Chap.')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'Groceries' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(within(log()).getByRole('button', { name: 'Save ₹190.00' }));
    expect(await within(log()).findByText('Got it. Next time, Chap goes to Groceries.')).toBeInTheDocument();
  });

  test('removing rows updates the total; removing all says X2', async () => {
    const { user } = await openSen();
    await sendText(user, 'Dal 136\nChap 190');
    await user.click(within(log()).getByRole('button', { name: 'Remove Chap ₹190.00' }));
    expect(within(log()).getByText('Removed Chap')).toBeInTheDocument();
    expect(within(log()).getByRole('button', { name: 'Save ₹136.00' })).toBeEnabled();
    await user.click(within(log()).getByRole('button', { name: 'Remove Dal ₹136.00' }));
    expect(within(log()).getByRole('button', { name: 'Nothing to save' })).toBeDisabled();
    expect(within(log()).getByText(COPY.X2)).toBeInTheDocument();
  });

  test('a line with no amount gets P5 and [Add an amount]', async () => {
    const { user } = await openSen();
    await sendText(user, 'Dal 136\nmilk');
    expect(within(log()).getByText(COPY.P5('milk'))).toBeInTheDocument();
    await user.click(within(log()).getByRole('button', { name: 'Add an amount' }));
    expect(composer()).toHaveValue('milk ');
  });

  test('no amount anywhere → E10; 31 spends → E11', async () => {
    const { user } = await openSen();
    await sendText(user, 'milk');
    expect(within(log()).getByText(COPY.E10)).toBeInTheDocument();
    await sendText(user, Array.from({ length: 31 }, (_, i) => `Thing ${i} - 10`).join('\n'));
    expect(within(log()).getByText(COPY.E11)).toBeInTheDocument();
  });
});

describe('B9: screenshots (fake reader)', () => {
  test('consent shows once; Cancel sends nothing', async () => {
    const reader = bot(async () => atlas);
    const { user } = await openSen({ bot: reader });
    await sendScreenshot(user);
    const sheet = await screen.findByRole('dialog', { name: 'Send this to be read?' });
    expect(sheet).toHaveTextContent("To read a screenshot, Sen sends the picture to OpenAI. Sen doesn't keep it.");
    expect(sheet).toHaveTextContent("Crop out anything you don't want to share first.");
    expect(within(sheet).getByRole('link', { name: 'How Sen uses your data →' })).toHaveAttribute('href', '/about');
    await user.click(within(sheet).getByRole('button', { name: 'Cancel' }));
    expect(reader.calls).toHaveLength(0);
    expect(localStorage.getItem(CONSENT_KEY)).toBeNull();

    await sendScreenshot(user);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send screenshot' }));
    await screen.findByText(COPY.P3('Atlas Visa Services'));
    expect(reader.calls).toHaveLength(1);
    expect(localStorage.getItem(CONSENT_KEY)).toBe('1');

    await sendScreenshot(user);
    await waitFor(() => expect(reader.calls).toHaveLength(2));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('a payment becomes a one-row card: date, mode and payer shown, Misc guessed, Make “Travel”', async () => {
    localStorage.setItem(CONSENT_KEY, '1');
    const { user, store } = await openSen({ bot: bot(async () => atlas) });
    await sendScreenshot(user);
    expect(await within(log()).findByText('Found a payment to Atlas Visa Services. Check it, then save.')).toBeInTheDocument();
    expect(within(log()).getByRole('heading', { name: 'From your screenshot' })).toBeInTheDocument();
    const row = within(log()).getByRole('group', { name: /^Atlas Visa Services,/ });
    expect(row).toHaveTextContent('Thu 24 Dec · UPI · Sunita');
    expect(within(row).getByRole('button', { name: 'Category: Misc, guessed. Change' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: '＋ Make a “Travel” category' })).toBeInTheDocument();
    await user.click(within(log()).getByRole('button', { name: 'Save ₹15,600.00' }));
    await screen.findByText('Listo! 1 spend saved, ₹15,600.00.');
    expect((await store.load())!.entries).toEqual([
      expect.objectContaining({ note: 'Atlas Visa Services', amount: 1560000, date: '2026-12-24', mode: 'upi', by: 'sunita', cat: 'misc' }),
    ]);
  });

  test('an amount to check shows “· check” in amber', async () => {
    localStorage.setItem(CONSENT_KEY, '1');
    const { user } = await openSen({ bot: bot(async () => ({ ...atlas, amountCheck: true })) });
    await sendScreenshot(user);
    const row = await within(log()).findByRole('group', { name: /^Atlas Visa Services,/ });
    expect(row).toHaveTextContent('₹15,600.00 · check');
  });

  test.each([
    [{ kind: 'failed' } as ReadResult, COPY.E4('Failed')],
    [{ kind: 'pending' } as ReadResult, COPY.E4('Pending')],
    [{ kind: 'received' } as ReadResult, COPY.E5],
    [{ kind: 'not_payment' } as ReadResult, COPY.E3],
    [{ kind: 'multiple' } as ReadResult, COPY.E12],
    [{ kind: 'unreadable' } as ReadResult, COPY.E3],
    [{ kind: 'unavailable' } as ReadResult, COPY.E7],
  ])('%o → its message', async (result, message) => {
    localStorage.setItem(CONSENT_KEY, '1');
    const { user } = await openSen({ bot: bot(async () => result) });
    await sendScreenshot(user);
    expect(await within(log()).findByText(message)).toBeInTheDocument();
  });

  test('E4 reads “This payment says Failed…”', () => {
    expect(COPY.E4('Failed')).toBe("This payment says Failed. I won't add it. If money did leave your account, type it in.");
  });

  test('no amount → E6 and a row waiting for an amount', async () => {
    localStorage.setItem(CONSENT_KEY, '1');
    const { payee, date, dateCheck, mode, modeCheck } = atlas as Extract<ReadResult, { kind: 'payment' }>;
    const { user } = await openSen({ bot: bot(async () => ({ kind: 'no_amount', payee, date, dateCheck, mode, modeCheck })) });
    await sendScreenshot(user);
    expect(await within(log()).findByText(COPY.E6)).toBeInTheDocument();
    expect(within(log()).getByText('Type the amount')).toBeInTheDocument();
    expect(within(log()).getByRole('button', { name: /^Save/ })).toBeDisabled();
  });

  test('screenshots switched off: tapping the picture button says E7 and opens no picker', async () => {
    const reader = bot(async () => atlas, false);
    const { user } = await openSen({ bot: reader });
    const input = screen.getByTestId('screenshot-input') as HTMLInputElement;
    const click = jest.spyOn(input, 'click');
    await user.click(screen.getByRole('button', { name: 'Send a screenshot' }));
    expect(await within(log()).findByText(COPY.E7)).toBeInTheDocument();
    expect(click).not.toHaveBeenCalled();
    expect(reader.calls).toHaveLength(0);
  });

  test('OpenAI failing → E13 with Try again, and it doesn’t use up one of today’s 20', async () => {
    localStorage.setItem(CONSENT_KEY, '1');
    localStorage.setItem(COUNT_KEY, JSON.stringify({ day: SEN_TODAY, n: 5 }));
    let answer: ReadResult = { kind: 'error' };
    const reader = bot(async () => answer);
    const { user } = await openSen({ bot: reader });
    await sendScreenshot(user);
    expect(await within(log()).findByText(COPY.E13)).toBeInTheDocument();
    expect(COPY.E13).toBe("I couldn't read it right now. Try again, or type it, like Coffee - 488.");
    expect(within(log()).queryByText(COPY.E3)).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(COUNT_KEY)!)).toEqual({ day: SEN_TODAY, n: 5 });
    answer = atlas;
    await user.click(within(log()).getByRole('button', { name: 'Try again' }));
    expect(await within(log()).findByText(COPY.P3('Atlas Visa Services'))).toBeInTheDocument();
    expect(reader.calls).toHaveLength(2);
    // A read that worked does count.
    expect(JSON.parse(localStorage.getItem(COUNT_KEY)!)).toEqual({ day: SEN_TODAY, n: 6 });
  });

  test('the 21st screenshot today says E8 and doesn’t call the reader', async () => {
    localStorage.setItem(CONSENT_KEY, '1');
    localStorage.setItem(COUNT_KEY, JSON.stringify({ day: SEN_TODAY, n: 20 }));
    const reader = bot(async () => atlas);
    const { user } = await openSen({ bot: reader });
    await sendScreenshot(user);
    expect(await within(log()).findByText(COPY.E8)).toBeInTheDocument();
    expect(reader.calls).toHaveLength(0);
  });

  test('offline: the picture says “Not sent · Retry” and E1', async () => {
    localStorage.setItem(CONSENT_KEY, '1');
    let fail = true;
    const reader = bot(async () => {
      if (fail) throw new ConnectionError();
      return atlas;
    });
    const { user } = await openSen({ bot: reader });
    await sendScreenshot(user);
    expect(await within(log()).findByText(COPY.E1)).toBeInTheDocument();
    expect(within(log()).getByText(/Not sent/)).toBeInTheDocument();
    fail = false;
    await user.click(within(log()).getByRole('button', { name: 'Retry' }));
    expect(await within(log()).findByText(COPY.P3('Atlas Visa Services'))).toBeInTheDocument();
  });

  test('a slow read shows R1, then R2 after 6 s', async () => {
    localStorage.setItem(CONSENT_KEY, '1');
    let finish: (r: ReadResult) => void = () => undefined;
    const { user } = await openSen({ bot: bot(() => new Promise<ReadResult>((r) => (finish = r))) });
    jest.useFakeTimers({ advanceTimers: true });
    try {
      await sendScreenshot(user);
      expect(await within(log()).findByText(COPY.R1)).toBeInTheDocument();
      act(() => {
        jest.advanceTimersByTime(6100);
      });
      expect(within(log()).getByText(COPY.R2)).toBeInTheDocument();
      await act(async () => finish(atlas));
      expect(await within(log()).findByText(COPY.P3('Atlas Visa Services'))).toBeInTheDocument();
      expect(screen.queryByTestId('reading')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('B10: About', () => {
  test('the About page names OpenAI and links its privacy policy', async () => {
    await openSen({ path: '/about' });
    expect(screen.getByText(/the picture goes to OpenAI to read the payment/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Who else handles your data' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'OpenAI’s privacy policy' })).toHaveAttribute('href', 'https://openai.com/policies/privacy-policy');
  });
});
