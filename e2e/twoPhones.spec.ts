import { expect, test, type Page } from '@playwright/test';

/** Screenshots go here, for people to look at (SHOTS_DIR overrides). */
const SHOTS = process.env.SHOTS_DIR ?? 'test-results/screens';
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` });

async function addExpense(page: Page, rupees: string, category: string, note: string) {
  await page.getByRole('link', { name: 'Add', exact: true }).click();
  await page.getByLabel('Amount in rupees').fill(rupees);
  await page.getByRole('button', { name: category, exact: true }).click();
  await page.getByLabel('Note (optional)').fill(note);
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page.getByRole('status')).toContainText('Listo! Entry saved');
}

test('two phones share a household: create, join with the code, see each other’s spending', async ({ browser }) => {
  // Two separate phones: separate storage, nothing shared except the server.
  const phoneA = await (await browser.newContext()).newPage();
  const phoneB = await (await browser.newContext()).newPage();
  const family = `E2E Family ${Date.now().toString(36)}`;

  // Phone A creates the household.
  await phoneA.goto('/');
  await phoneA.getByRole('link', { name: 'Create a household' }).click();
  await phoneA.getByLabel('Household name').fill(family);
  await phoneA.getByLabel('Your name').fill('Tushar');
  await phoneA.getByLabel('Member 2', { exact: true }).fill('Asha');
  await phoneA.getByRole('button', { name: 'Create household' }).click();
  await expect(phoneA.getByRole('heading', { name: `${family} is ready` })).toBeVisible();
  const code = (await phoneA.locator('.code').innerText()).replace(/\s/g, '');
  expect(code).toMatch(/^\d{6}$/);
  await shot(phoneA, '1-phoneA-created');
  await phoneA.getByRole('button', { name: 'Start using Sen' }).click();

  // Phone B joins with the code as Asha.
  await phoneB.goto('/');
  await phoneB.getByRole('link', { name: 'Join with a 6-digit code' }).click();
  await phoneB.getByLabel('Household code').fill(code);
  await phoneB.getByRole('button', { name: 'Continue' }).click();
  await expect(phoneB.getByRole('heading', { name: `Who are you in ${family}?` })).toBeVisible();
  await phoneB.getByRole('radio', { name: 'Asha' }).check();
  await shot(phoneB, '2-phoneB-pick-name');
  await phoneB.getByRole('button', { name: `Join ${family}` }).click();
  await expect(phoneB.getByText(`${family} · Asha`)).toBeVisible();

  // A adds an expense; B sees it after refreshing.
  await addExpense(phoneA, '2840.50', 'Groceries', 'BigBasket from A');
  await phoneB.reload();
  await expect(phoneB.getByRole('link', { name: /BigBasket from A/ })).toBeVisible();

  // B adds one; A sees it when it comes back to the front (focus refresh).
  await addExpense(phoneB, '1200', 'Eating out', 'Swiggy from B');
  await phoneA.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(phoneA.getByRole('link', { name: /Swiggy from B/ })).toBeVisible();

  // Both phones show the same month total: ₹2,840.50 + ₹1,200.00.
  for (const page of [phoneA, phoneB]) {
    await expect(page.getByRole('region', { name: 'This month’s spending' }).getByText('₹4,040.50').first()).toBeVisible();
  }
  await shot(phoneA, '3-phoneA-home');
  await shot(phoneB, '4-phoneB-home');

  // The members list shows Asha as joined now.
  await phoneA.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Household' }).click();
  await expect(phoneA.getByText('Not joined yet')).toHaveCount(0);
  await shot(phoneA, '5-phoneA-household');

  console.log(`household "${family}" code ${code}`);
});
