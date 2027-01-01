import { expect, test, type Browser, type Page } from '@playwright/test';

/** Screenshots go here, for people to look at (SHOTS_DIR overrides). */
const SHOTS = process.env.SHOTS_DIR ?? 'test-results/screens';
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` });

/**
 * A separate phone: its own storage, nothing shared except the server.
 * On a deployed site Netlify injects a "Powered by Netlify" badge (#nl-badge-frame) that
 * sits over the bottom of the screen and swallows taps on buttons under it. It isn't part
 * of Sen, so it's hidden here to test the app itself; the badge should be turned off in
 * the Netlify project settings rather than worked around in the app.
 */
async function newPhone(browser: Browser) {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    const style = document.createElement('style');
    style.textContent = '#nl-badge-frame { display: none !important; }';
    document.addEventListener('DOMContentLoaded', () => document.head.appendChild(style));
  });
  return context.newPage();
}

async function addExpense(page: Page, rupees: string, category: string, note: string) {
  await page.getByRole('link', { name: 'Add', exact: true }).click();
  await page.getByLabel('Amount in rupees').fill(rupees);
  await page.getByRole('button', { name: category, exact: true }).click();
  await page.getByLabel('Note (optional)').fill(note);
  await page.getByRole('button', { name: /^Save ₹/ }).click();
  await expect(page.getByRole('status')).toContainText('Listo! Entry saved');
}

test('two phones share a household: create, join with the code, see each other’s spending', async ({ browser }) => {
  const phoneA = await newPhone(browser);
  const phoneB = await newPhone(browser);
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
  await phoneA.getByRole('button', { name: 'Go to Home' }).click();

  // Phone B joins with the code as Asha.
  await phoneB.goto('/');
  await phoneB.getByRole('link', { name: 'Join with a 6-digit code' }).click();
  await phoneB.getByLabel('Family code').fill(code);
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

  // Both phones show the same month total: ₹2,840.50 + ₹1,200.00 (no money in yet, so Home shows what was spent).
  for (const page of [phoneA, phoneB]) {
    const month = page.getByRole('region', { name: 'This month' });
    await expect(month.getByText('Spent this month')).toBeVisible();
    await expect(month.getByText('₹4,040.50').first()).toBeVisible();
  }
  await shot(phoneA, '3-phoneA-home');
  await shot(phoneB, '4-phoneB-home');

  // The family list shows Asha on her phone now.
  await phoneA.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Family' }).click();
  await expect(phoneA.getByText('On their phone')).toBeVisible();
  await expect(phoneA.getByText(/Not on a phone/)).toHaveCount(0);
  await shot(phoneA, '5-phoneA-family');

  console.log(`household "${family}" code ${code}`);
});
