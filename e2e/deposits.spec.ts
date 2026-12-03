import { expect, test, type Page } from '@playwright/test';
import { openSection } from './sections';

const shot = async (page: Page, name: string) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `e2e/screenshots/${name}-${scheme}.png`, fullPage: true });
  }
  await page.emulateMedia({ colorScheme: 'light' });
};
const day = (shiftDays: number, shiftYears = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + shiftDays);
  d.setFullYear(d.getFullYear() + shiftYears);
  return d.toISOString().slice(0, 10);
};

test('a fixed deposit linked to an account: valued, shown on the account, paid out', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Surya');
  await page.getByLabel('Email').fill(`deposits-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('e2e-test-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Surya' })).toBeVisible();

  await openSection(page, 'Transactions');
  await page.getByRole('link', { name: 'Accounts' }).first().click();
  await page.getByRole('button', { name: 'Add account' }).click();
  const acc = page.getByRole('dialog');
  await acc.getByLabel('Name').fill('Savings');
  await acc.getByRole('button', { name: 'Save' }).click();
  await expect(acc).toBeHidden();

  // Investments has tabs: Overview, Market, Deposits.
  await openSection(page, 'Investments');
  const tabs = page.getByRole('navigation', { name: 'Investments pages' });
  await expect(tabs.getByRole('link', { name: 'Overview' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByText('Nothing invested yet')).toBeVisible();
  await tabs.getByRole('link', { name: 'Deposits' }).click();
  await page.getByRole('button', { name: 'Add deposit' }).click();
  const form = page.getByRole('dialog', { name: 'Add deposit' });
  await expect(form.getByLabel('Type')).toHaveValue('fd');
  // the kind is added to the name
  await form.getByLabel('Name').fill('Bank');
  await expect(form.getByText('Saved as “Bank FD”')).toBeVisible();
  await form.getByLabel(/Bank account/).selectOption({ label: 'Savings (EUR)' });
  await form.getByLabel('Amount deposited').fill('10.000,00');
  await form.getByLabel('Yearly rate (%)').fill('7');
  // started 100 days ago, for a year, compounded quarterly
  await form.getByLabel('Start date').fill(day(-100));
  await form.getByLabel('Maturity date').fill(day(-100, 1));
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();

  const card = page.getByRole('listitem').filter({ hasText: 'Bank FD' });
  await expect(card).toContainText('Running');
  await expect(card).toContainText('10.718,59 €'); // 10.000 × 1.0175⁴ at maturity
  await expect(card).toContainText(/Worth today 10\.\d{3},\d{2}\s€/);
  await shot(page, '37-deposits');

  // On the overview, and on its account.
  await tabs.getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByText('Fixed deposits', { exact: true })).toBeVisible();
  // each type in one list beside the chart, opening its page
  const byType = page.locator('section', { has: page.getByRole('heading', { name: 'By type' }) });
  await expect(byType.getByRole('link', { name: /Fixed deposits/ })).toHaveAttribute(
    'href',
    '/investments/deposits',
  );
  await shot(page, '43-investments-overview');
  // the account is in euros, the totals in rupees (no rate here): named, not dropped
  await expect(page.getByText(/Not in the totals .*10\.\d{3},\d{2}\s€/)).toBeVisible();
  await expect(page.getByText('Nothing invested yet')).toHaveCount(0);
  await openSection(page, 'Transactions');
  await page.getByRole('link', { name: 'Accounts' }).first().click();
  await expect(page.getByText('1 fixed deposit')).toBeVisible();

  // Maturing in a month and a half: the dashboard reminds of it as the overview does.
  await openSection(page, 'Investments');
  await tabs.getByRole('link', { name: 'Deposits' }).click();
  await page.getByRole('button', { name: 'Edit Bank FD' }).click();
  const soon = page.getByRole('dialog', { name: 'Edit fixed deposit' });
  await soon.getByLabel('Start date').fill(day(-400));
  await soon.getByLabel('Maturity date').fill(day(45));
  await soon.getByRole('button', { name: 'Save' }).click();
  await expect(soon).toBeHidden();
  await tabs.getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByRole('heading', { name: 'Maturing soon' })).toBeVisible();
  await openSection(page, 'Dashboard');
  await expect(
    page
      .locator('section', { has: page.getByRole('heading', { name: 'Needs your attention' }) })
      // (44 just after midnight, while the server's day, in UTC, is still yesterday)
      .getByRole('link', { name: /^Bank FD matures in 4[45] days$/ }),
  ).toBeVisible();

  // Matured: it is due on the overview, and once paid out it no longer counts.
  await openSection(page, 'Investments');
  await tabs.getByRole('link', { name: 'Deposits' }).click();
  await page.getByRole('button', { name: 'Edit Bank FD' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit fixed deposit' });
  await edit.getByLabel('Start date').fill(day(-400));
  await edit.getByLabel('Maturity date').fill(day(-35));
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
  await expect(card).toContainText('Matured');
  await tabs.getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByRole('heading', { name: 'Maturing soon' })).toBeVisible();
  await tabs.getByRole('link', { name: 'Deposits' }).click();
  await page.getByRole('button', { name: 'Mark Bank FD as paid out' }).click();
  await expect(card).toContainText('Paid out');
  await expect(page.getByRole('heading', { name: 'Paid out and closed' })).toBeVisible();

  // Returns on the overview: shown in euros (no rate to the rupee default), the deposit
  // paid out with its interest and about 7 % a year.
  await tabs.getByRole('link', { name: 'Overview' }).click();
  const showIn = page.getByRole('combobox', { name: 'Show amounts in' }).filter({ visible: true });
  await showIn.selectOption('EUR');
  const returns = page.getByRole('table', { name: /Returns of each kind of investment, in EUR/ });
  const fdRow = returns.getByRole('row').filter({ hasText: 'Fixed deposits' });
  await expect(fdRow).toContainText(/\+7\.\d %/);
  await expect(fdRow).toContainText('0,00 €'); // worth today: paid out
  // the paid-out amount opens the payment it is made of
  await fdRow.getByRole('button', { name: /show the money back out of Fixed deposits/ }).click();
  const paid = page.getByRole('dialog', { name: 'Back out · Fixed deposits' });
  await expect(paid.getByRole('row').filter({ hasText: 'Bank FD' })).toContainText('10.718,59 €');
  await shot(page, '41-returns-payments');
  await paid.getByRole('button', { name: /close/i }).click();
  await expect(paid).toBeHidden();
  await shot(page, '40-returns');
  await showIn.selectOption('default');
  await tabs.getByRole('link', { name: 'Deposits' }).click();

  // A recurring deposit: 100 € a month for a year, booked from the account each month.
  // (the same page: one button, the type chosen in the form)
  await page.getByRole('button', { name: 'Add deposit' }).click();
  const rd = page.getByRole('dialog', { name: 'Add deposit' });
  await rd.getByLabel('Type').selectOption('rd');
  await rd.getByLabel('Name').fill('Post RD');
  await rd.getByLabel(/Bank account/).selectOption({ label: 'Savings (EUR)' });
  const book = rd.getByLabel('Book the instalment from this account each month');
  await expect(book).not.toBeChecked();
  await book.click();
  await expect(book).toBeChecked();
  await rd.getByLabel('Monthly instalment').fill('100,00');
  await rd.getByLabel('Yearly rate (%)').fill('7');
  await rd.getByLabel('Months').fill('12');
  await rd.getByRole('button', { name: 'Save' }).click();
  await expect(rd).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Recurring deposits' })).toBeVisible();
  const rdCard = page.getByRole('listitem').filter({ hasText: 'Post RD' });
  await expect(rdCard).toContainText('100,00 € a month × 12');
  await expect(rdCard).toContainText('1.246,21 €'); // Σ 100 × 1.0175^(i/3) at maturity
  await expect(rdCard).toContainText('1 of 12 instalments paid');
  await expect(rdCard).toContainText('booked from the account each month');
  await shot(page, '38-recurring-deposits');
  // today's instalment is booked, and the rule is among the recurring transactions
  await openSection(page, 'Transactions');
  await expect(page.getByText('Post RD').first()).toBeVisible();
  await page.getByRole('link', { name: 'Recurring' }).first().click();
  await expect(page.getByText('Post RD').first()).toBeVisible();

  // Old addresses of the holdings list still work.
  await page.goto('/investments?tab=holdings');
  await expect(page).toHaveURL(/\/investments\/market\?tab=holdings$/);
});

test('instant-access savings: money linked from transactions, interest every day, closed when empty', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Surya');
  await page.getByLabel('Email').fill(`savings-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('e2e-test-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Surya' })).toBeVisible();

  await openSection(page, 'Transactions');
  await page.getByRole('link', { name: 'Accounts' }).first().click();
  await page.getByRole('button', { name: 'Add account' }).click();
  const acc = page.getByRole('dialog');
  await acc.getByLabel('Name').fill('Girokonto');
  await acc.getByRole('button', { name: 'Save' }).click();
  await expect(acc).toBeHidden();

  // Instant access is a type on the one deposits page.
  // Two payments from the current account, before the savings exist in the app.
  const addPayment = async (amount: string, date: string, merchant: string) => {
    await page.getByRole('button', { name: 'Add transaction' }).click();
    const txn = page.getByRole('dialog');
    await txn.getByLabel(/^Amount/).fill(amount);
    await txn.getByLabel('Date').fill(date);
    await txn.getByLabel('Merchant').fill(merchant);
    await txn.getByRole('button', { name: 'Save' }).click();
    await expect(txn).toBeHidden();
  };
  await page.goto('/transactions');
  await addPayment('5000', day(-40), 'Tagesgeld Einzahlung');
  await addPayment('1000', day(0), 'Top-up');

  // Added from the deposit page, opened with the first payment: no trip to Transactions.
  // (the old address of the instant-access tab lands on the deposits page)
  await page.goto('/investments/deposits/savings');
  await expect(page).toHaveURL(/\/investments\/deposits$/);
  await page.getByRole('button', { name: 'Add deposit' }).click();
  const form = page.getByRole('dialog', { name: 'Add deposit' });
  await form.getByLabel('Type').selectOption('savings');
  await form.getByLabel('Name').fill('Tagesgeld');
  await form.getByLabel(/Bank account/).selectOption({ label: 'Girokonto (EUR)' });
  await expect(form.getByLabel('Amount on the start day')).toHaveValue('0');
  await expect(form.getByLabel('Counts as')).toHaveValue('liquid');
  const opening = await form
    .locator('#d-payment option', { hasText: 'Einzahlung' })
    .getAttribute('value');
  await form.getByLabel('Opened with a payment (optional)').selectOption(opening!);
  await expect(form.getByLabel('Earning interest from')).toHaveValue(day(-40));
  await expect(form.getByLabel('Amount on the start day')).toHaveValue('0');
  await form.getByLabel('Yearly rate (%)').fill('2,25');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  // (the card, not one of its linked transactions)
  const card = page.getByRole('listitem').filter({ hasText: 'Tagesgeld' }).first();
  await expect(card).toContainText('5.000,00 € put in');
  // 40 days at 2.25 % on 5,000 € is about 12 €
  await expect(card).toContainText(/Worth today 5\.01\d,\d{2}\s€/);
  await expect(card).toContainText(/Interest so far 1\d,\d{2}\s€/);

  // More money linked from the card itself, and unlinked again.
  await card.getByRole('button', { name: 'Link transactions to Tagesgeld Instant' }).click();
  const link = page.getByRole('dialog', { name: 'Link transactions to Tagesgeld Instant' });
  await expect(link.getByText('Einzahlung')).toHaveCount(0); // linked already
  await link.getByRole('checkbox', { name: /Top-up/ }).check();
  await shot(page, '39-link-transactions');
  await link.getByRole('button', { name: 'Link 1 transaction' }).click();
  await expect(link).toBeHidden();
  await expect(card).toContainText('6.000,00 € put in');
  await card.getByText('2 linked transactions').click();
  await expect(card).toContainText('+5.000,00 €');
  await shot(page, '38-instant-access');
  await card.getByRole('button', { name: /Unlink Top-up/ }).click();
  await expect(card).toContainText('5.000,00 € put in');

  // Everything taken out, interest too: it can be closed.
  await openSection(page, 'Spending');
  await openSection(page, 'Transactions');
  await page.getByRole('button', { name: 'Add transaction' }).click();
  const txn = page.getByRole('dialog');
  await txn.getByRole('tab', { name: 'income' }).click();
  await txn.getByLabel(/^Amount/).fill('5012');
  await txn.getByLabel('Came back from a deposit').selectOption({ label: 'Tagesgeld Instant' });
  await txn.getByRole('button', { name: 'Save' }).click();
  await expect(txn).toBeHidden();
  // the transaction says where its money came from
  await expect(page.getByText('from Tagesgeld')).toBeVisible();
  await page.goto('/investments/deposits');
  await card.getByRole('button', { name: 'Close Tagesgeld Instant' }).click();
  await expect(card).toContainText('Closed');
});

test('physical gold by weight: added, waits for a rate, and stops counting once gone', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Surya');
  await page.getByLabel('Email').fill(`gold-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('e2e-test-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Surya' })).toBeVisible();

  await openSection(page, 'Investments');
  await page
    .getByRole('navigation', { name: 'Investments pages' })
    .getByRole('link', { name: 'Gold' })
    .click();
  await expect(page.getByText('No gold yet')).toBeVisible();
  // the test server downloads nothing, so there is no IBJA rate to value it with
  await expect(page.getByText(/No gold rate yet/)).toBeVisible();

  await page.getByRole('button', { name: 'Add gold' }).click();
  const form = page.getByRole('dialog', { name: 'Add gold' });
  await form.getByLabel('Name').fill('Wedding necklace');
  await form.getByLabel('Weight (grams)').fill('10,5');
  await form.getByLabel('Purity').selectOption('22k');
  await form.getByLabel('Bought on (optional)').fill('2020-11-14');
  await form.getByLabel('Paid, ₹ (optional)').fill('45,000');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  const card = page.getByRole('listitem').filter({ hasText: 'Wedding necklace' });
  await expect(card).toContainText('10.5 g');
  await expect(card).toContainText('22K (916)');
  await expect(card).toContainText('Bought 14 Nov 2020 for ₹45,000.00');
  await shot(page, '39-gold');

  // On the overview, as its own kind.
  await page
    .getByRole('navigation', { name: 'Investments pages' })
    .getByRole('link', { name: 'Overview' })
    .click();
  await expect(
    page
      .locator('section', { has: page.getByRole('heading', { name: 'By type' }) })
      .getByRole('link', { name: /^Gold/ }),
  ).toHaveAttribute('href', '/investments/gold');

  // Sold or given away: kept for the record, no longer counted.
  await page
    .getByRole('navigation', { name: 'Investments pages' })
    .getByRole('link', { name: 'Gold' })
    .click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'No longer have it: Wedding necklace' }).click();
  await expect(page.getByRole('heading', { name: 'No longer held' })).toBeVisible();
  await expect(card).toContainText('No longer held since');
});
