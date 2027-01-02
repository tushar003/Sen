import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';

/**
 * Sen, the capture chat, end to end against `netlify dev` (or SEN_URL).
 * Made-up data only: the Sharma family, the founder's typed list of spends, and
 * a generated "Atlas Visa Services" picture. Screenshots go to SHOTS_DIR.
 */
const SHOTS = process.env.SHOTS_DIR ?? 'test-results/screens';
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` });
const SESSION_KEY = 'sen-session-v1';
const FOUNDER_LIST = 'Tickets - 80\nCoffee - 488\nMandir - 10\nChap - 190\nDal - 136';

interface Household {
  token: string;
  code: string;
  rahulId: string;
}

async function makeHousehold(request: APIRequestContext): Promise<Household> {
  const res = await request.post('/api/households', {
    data: { householdName: `Sharma E2E ${Date.now().toString(36)}`, myName: 'Sunita', otherNames: ['Rahul'] },
  });
  expect(res.status()).toBe(201);
  const body = await res.json();
  const rahul = body.snapshot.household.members.find((m: { name: string }) => m.name === 'Rahul');
  return { token: body.token, code: body.snapshot.household.code, rahulId: rahul.id };
}

/** A phone already signed in with `token` (its own storage). */
async function phoneWith(browser: Browser, token: string): Promise<Page> {
  const context = await browser.newContext();
  await context.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    },
    [SESSION_KEY, JSON.stringify({ token, lastMode: 'upi' })],
  );
  return context.newPage();
}

async function sendToSen(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Message to Sen' }).fill(text);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}

test('phone A sends the founder’s list to Sen and saves it; phone B sees ₹904.00 more', async ({ browser, request }) => {
  const h = await makeHousehold(request);
  const joined = await request.post('/api/join', { data: { code: h.code, memberId: h.rahulId } });
  expect(joined.status()).toBe(200);
  const phoneA = await phoneWith(browser, h.token);
  const phoneB = await phoneWith(browser, (await joined.json()).token);

  await phoneB.goto('/');
  await expect(phoneB.getByRole('region', { name: 'This month' })).toContainText('How much does the house have');

  await phoneA.goto('/sen');
  await expect(phoneA.getByText("Hi Sunita, I'm Sen.", { exact: false })).toBeVisible();
  await sendToSen(phoneA, FOUNDER_LIST);
  await expect(phoneA.getByRole('heading', { name: '5 spends · ₹904.00' })).toBeVisible();
  await phoneA.getByRole('button', { name: '＋ Make a “Donations” category' }).click();
  await expect(phoneA.getByText('Added Donations for the family.')).toBeVisible();
  await phoneA.getByRole('button', { name: 'Save 5 · ₹904.00' }).click();
  await expect(phoneA.getByTestId('saved-tick')).toBeVisible();
  await expect(phoneA.getByRole('heading', { name: '✓ Saved 5 spends · ₹904.00' })).toBeVisible();
  await expect(phoneA.getByText('Got it. Next time, Mandir goes to Donations.')).toBeVisible();
  await shot(phoneA, 'sen-e2e-saved');

  await phoneB.reload();
  await expect(phoneB.getByRole('region', { name: 'This month' })).toContainText('₹904.00');
  await phoneB.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'History' }).click();
  for (const note of ['Tickets', 'Coffee', 'Mandir', 'Chap', 'Dal']) {
    await expect(phoneB.getByRole('link', { name: new RegExp(`^${note}`) })).toBeVisible();
  }
  await shot(phoneB, 'sen-e2e-phoneB-history');
});

/** A made-up receipt picture, drawn in the browser at test time. */
async function syntheticReceipt(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 600;
    c.height = 800;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 600, 800);
    g.fillStyle = '#111';
    g.font = 'bold 36px sans-serif';
    g.fillText('Atlas Visa Services', 60, 160);
    g.font = 'bold 80px sans-serif';
    g.fillText('₹15,600', 120, 320);
    g.font = '28px sans-serif';
    g.fillText('Paid successfully', 170, 400);
    g.fillText('24 Dec, 11:40 AM', 180, 460);
    return c.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

test('screenshot path through the server and a fake OpenAI: read, confirm, Listo!', async ({ browser, request }) => {
  test.skip(!!process.env.SEN_URL, 'SEN_URL is a deployed site: it would call the real OpenAI.');
  test.skip(
    process.env.SEN_E2E_FAKE_OPENAI !== '1',
    'Set SEN_E2E_FAKE_OPENAI=1 only when this run starts netlify dev itself (nothing already on SEN_PORT), so the API uses the fake OpenAI and never a real key.',
  );
  // playwright.config.ts refuses this flag unless the port was free, so this netlify dev was
  // started by this run with OPENAI_API_KEY=fake-key-for-e2e and OPENAI_BASE_URL → the fake.
  const fakeUrl = `http://127.0.0.1:${process.env.FAKE_OPENAI_PORT ?? '8899'}/calls`;
  const before = await (await request.get(fakeUrl)).json();
  const h = await makeHousehold(request);
  const status = await request.get('/api/bot/status', { headers: { authorization: `Bearer ${h.token}` } });
  expect((await status.json()).screenshots).toBe(true);
  const page = await phoneWith(browser, h.token);
  await page.goto('/sen');
  const picture = await syntheticReceipt(page);
  await page.getByTestId('screenshot-input').setInputFiles({ name: 'synthetic-receipt.png', mimeType: 'image/png', buffer: picture });
  await page.getByRole('dialog', { name: 'Send this to be read?' }).getByRole('button', { name: 'Send screenshot' }).click();
  await expect(page.getByText('Found a payment to Atlas Visa Services. Check it, then save.')).toBeVisible();
  // Proof the server read it through the fake, with the fake key and model, and sent the picture.
  const after = await (await request.get(fakeUrl)).json();
  expect(after.calls).toBe(before.calls + 1);
  expect(after).toMatchObject({ lastAuthIsFake: true, lastModel: 'fake-model', lastHadImage: true });
  await shot(page, 'sen-e2e-screenshot-card');
  await page.getByRole('button', { name: 'Save ₹15,600.00' }).click();
  await expect(page.getByTestId('saved-tick')).toBeVisible();
  await expect(page.getByRole('heading', { name: '✓ Saved 1 spend · ₹15,600.00' })).toBeVisible();
  await shot(page, 'sen-e2e-screenshot-saved');
});

test('screenshot UI with the API answer stubbed in the browser (nothing reaches OpenAI)', async ({ browser, request }) => {
  const h = await makeHousehold(request);
  const page = await phoneWith(browser, h.token);
  let reads = 0;
  await page.route('**/api/bot/status', (route) => route.fulfill({ json: { screenshots: true } }));
  await page.route('**/api/bot/read', (route) => {
    reads += 1;
    return route.fulfill({
      json: { kind: 'payment', amount: 1560000, amountCheck: false, payee: 'Atlas Visa Services', date: '2026-12-24', dateCheck: false, mode: 'upi', modeCheck: false },
    });
  });
  await page.goto('/sen');
  const picture = await syntheticReceipt(page);
  await page.getByTestId('screenshot-input').setInputFiles({ name: 'synthetic-receipt.png', mimeType: 'image/png', buffer: picture });
  const consent = page.getByRole('dialog', { name: 'Send this to be read?' });
  await expect(consent).toBeVisible();
  await consent.getByRole('button', { name: 'Send screenshot' }).click();
  await expect(page.getByText('Found a payment to Atlas Visa Services. Check it, then save.')).toBeVisible();
  await expect(page.getByRole('group', { name: /^Atlas Visa Services,/ })).toContainText('UPI · Sunita');
  expect(reads).toBe(1);
});
