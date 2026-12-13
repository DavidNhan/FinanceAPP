import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'

const engines = { chromium, firefox, webkit }
const engine = process.env.FINANCE_BROWSER ?? 'chromium'
assert.ok(Object.hasOwn(engines, engine), 'Choose chromium, firefox, or webkit for FINANCE_BROWSER.')
const bind = createServer()
await new Promise((resolve, reject) => bind.listen(0, '127.0.0.1', resolve).once('error', reject))
const { port } = bind.address()
await new Promise((resolve) => bind.close(resolve))
const server = await preview({
  base: '/FinanceAPP/',
  preview: { host: '127.0.0.1', port, strictPort: true },
})
const url = `http://127.0.0.1:${port}/FinanceAPP/`
const localUrl = `${url}?local=1`
const errors = []
const unexpectedRequests = []
let browser

async function setup(context) {
  const page = await context.newPage()
  page.setDefaultTimeout(7_000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(localUrl)
  await page.getByRole('heading', { level: 1 }).waitFor()
  page.on('request', (request) => {
    const requested = new URL(request.url())
    if (requested.protocol !== 'http:' && requested.protocol !== 'https:') return
    const isAppAsset =
      requested.href === localUrl || (requested.href.startsWith(`${url}assets/`) && !requested.search)
    if (request.method() !== 'GET' || !isAppAsset) unexpectedRequests.push(request.url())
  })
  return page
}

function nav(page, name) {
  return page.getByRole('navigation').getByRole('link', { name })
}

async function goTo(page, name) {
  await nav(page, name).click()
  await page.getByRole('heading', { level: 1, name, exact: true }).waitFor()
}

async function chooseMonth(page, month, year) {
  await page.getByRole('button', { name: 'Month', exact: true }).click()
  await page.locator('.period-label').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Month').selectOption(String(month))
  await dialog.getByLabel('Year').fill(String(year))
  await dialog.getByRole('button', { name: 'Show report' }).click()
}

async function draft(
  page,
  {
    type = 'expense',
    date = '2026-12-31',
    amount,
    category = 'Groceries',
    description,
    monthly = false,
  },
) {
  await page.getByRole('button', { name: `Add ${type}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Date', { exact: true }).fill(date)
  await dialog.getByLabel('Amount').fill(amount)
  await dialog.getByRole('combobox', { name: 'Category', exact: true }).selectOption({ label: category })
  await dialog.getByLabel('Description').fill(description)
  if (monthly) await dialog.getByRole('checkbox', { name: /repeat monthly/i }).check()
  return dialog
}

async function save(dialog) {
  await dialog.getByRole('button', { name: 'Save transaction' }).click()
  await dialog.waitFor({ state: 'hidden' })
}

async function planItem(page, kind, name, amount, category, date, frequency = 'monthly') {
  await page.getByRole('button', { name: `Plan ${kind}` }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name', { exact: true }).fill(name)
  await dialog.getByLabel('Amount').fill(amount)
  await dialog.getByRole('combobox', { name: 'Category', exact: true }).selectOption({ label: category })
  await dialog.getByLabel('First date').fill(date)
  await dialog.getByRole('combobox', { name: 'Repeat', exact: true }).selectOption(frequency)
  await dialog.getByRole('button', { name: 'Save planned item' }).click()
  await dialog.waitFor({ state: 'hidden' })
}

async function setLimit(page, category, month, amount, scope) {
  await page.getByRole('button', { name: 'Set spending limit', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Category', exact: true }).selectOption({ label: category })
  await dialog.getByLabel('Budget month').fill(month)
  await dialog.getByRole('combobox', { name: 'Applies to', exact: true }).selectOption(scope)
  await dialog.getByLabel('Limit (CHF)').fill(amount)
  await dialog.getByRole('button', { name: 'Save limit' }).click()
  await dialog.waitFor({ state: 'hidden' })
}

try {
  browser = await engines[engine].launch({
    executablePath: process.env.FINANCE_BROWSER_PATH || undefined,
  })
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 1000 } })
  const landing = await context.newPage()
  await landing.goto(url)
  await landing.getByRole('link', { name: 'Open private synced Ledger' }).waitFor()
  assert.match(
    await landing.getByRole('link', { name: 'Open browser ledger to export' }).getAttribute('href'),
    /local=1/,
  )
  await landing.close()
  const page = await setup(context)
  const skipLink = page.getByRole('link', { name: 'Skip to content' })
  await skipLink.focus()
  assert.equal(await skipLink.evaluate((link) => link === document.activeElement), true)
  await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content')
  await page.getByLabel('Ledger currency').selectOption('CHF')
  await page.getByRole('button', { name: 'Create ledger' }).click()
  await page.getByRole('heading', { name: 'Budget', exact: true }).waitFor()

  await save(
    await draft(page, {
      type: 'income',
      date: '2026-12-01',
      amount: '4000.00',
      category: 'Salary',
      description: 'December salary',
      monthly: true,
    }),
  )
  await save(await draft(page, { amount: '1250.75', description: 'December groceries' }))
  await save(
    await draft(page, {
      type: 'income',
      date: '2027-01-01',
      amount: '25.75',
      category: 'Other income',
      description: 'January bonus',
    }),
  )
  await chooseMonth(page, 12, 2026)
  assert.match(await page.locator('.balance p').innerText(), /2,749\.25/)
  await page.getByRole('button', { name: 'Year', exact: true }).click()
  assert.match(await page.locator('.balance p').innerText(), /2,749\.25/)
  assert.equal(await page.locator('.chart-data tbody tr').count(), 12)
  await page.getByRole('button', { name: 'December', exact: true }).click()
  await page.getByRole('heading', { name: 'Transactions' }).waitFor()
  assert.equal(await page.locator('tbody tr').count(), 2)
  await page.getByLabel('Search').fill('groceries')
  assert.equal(await page.locator('tbody tr').count(), 1)
  await page.getByRole('button', { name: 'December groceries' }).click()
  const edit = page.getByRole('dialog')
  await edit.getByLabel('Amount').fill('1250.755')
  await edit.getByRole('button', { name: 'Save transaction' }).click()
  await edit.getByText(/2 decimal places/).waitFor()
  await edit.getByLabel('Amount').fill('1250.75')
  await edit.getByLabel('Date', { exact: true }).fill('2027-01-02')
  await save(edit)
  await page.getByText('No matching transactions').waitFor()
  await page.reload()
  await goTo(page, 'Budget')
  await chooseMonth(page, 1, 2027)
  assert.match(await page.locator('.balance p').innerText(), /-CHF\s1,225\.00/)

  const sibling = await setup(context)
  const pending = await draft(sibling, { amount: '11', description: 'Draft in another tab' })
  await goTo(page, 'Categories')
  await page.getByRole('button', { name: 'Archive Groceries' }).click()
  await page.getByRole('button', { name: 'Reactivate Groceries' }).waitFor()
  await pending.getByRole('button', { name: 'Continue with draft' }).waitFor()
  assert.equal(await pending.getByLabel('Description').inputValue(), 'Draft in another tab')
  assert.equal(await pending.getByRole('button', { name: 'Save transaction' }).isDisabled(), true)
  await pending.getByRole('button', { name: 'Cancel' }).click()
  await sibling.close()

  await goTo(page, 'Settings')
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup' }).click()
  const download = await downloading
  assert.match(download.suggestedFilename(), /^finance-backup-.*\.json$/)
  const backup = await download.path()
  assert.ok(backup)

  const recovered = await setup(
    await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 } }),
  )
  await recovered.getByRole('button', { name: 'Restore a backup' }).click()
  await recovered.getByLabel('Choose backup file').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":99}'),
  })
  await recovered.getByText(/backup format is unsupported/).waitFor()
  for (let repeat = 0; repeat < 2; repeat++) {
    await recovered.getByLabel('Choose backup file').setInputFiles(backup)
    const restore = recovered.getByRole('dialog', { name: 'Restore a backup' })
    await restore.getByText('Planned items', { exact: true }).waitFor()
    await restore.getByRole('button', { name: 'Restore ledger' }).click()
    await restore.waitFor({ state: 'hidden' })
    await recovered.getByRole('status').getByText('Backup restored.').waitFor()
  }
  await goTo(recovered, 'Transactions')
  assert.equal(await recovered.locator('tbody tr').count(), 3)
  assert.equal(
    await recovered.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  )

  const recoveredSibling = await setup(recovered.context())
  await goTo(recovered, 'Settings')
  await recovered.getByLabel('Choose backup file').setInputFiles(backup)
  const staleRestore = recovered.getByRole('dialog', { name: 'Restore a backup' })
  await staleRestore.waitFor()
  await save(
    await draft(recoveredSibling, {
      type: 'income',
      amount: '35',
      category: 'Salary',
      description: 'Saved after preview',
    }),
  )
  await staleRestore
    .getByText('The ledger changed. Close this preview and choose the backup again.')
    .waitFor()
  assert.equal(await staleRestore.getByRole('button', { name: 'Restore ledger' }).isDisabled(), true)
  await staleRestore.getByRole('button', { name: 'Close dialog' }).click()
  await recoveredSibling.close()

  await recovered.getByLabel('Choose backup file').setInputFiles(backup)
  await recovered.evaluate(() => {
    const original = IDBObjectStore.prototype.add
    let inserted = 0
    IDBObjectStore.prototype.add = function (...params) {
      if (this.name === 'entries' && ++inserted === 2) {
        IDBObjectStore.prototype.add = original
        throw new DOMException('Simulated storage quota', 'QuotaExceededError')
      }
      return original.apply(this, params)
    }
  })
  const failedRestore = recovered.getByRole('dialog', { name: 'Restore a backup' })
  await failedRestore.getByRole('button', { name: 'Restore ledger' }).click()
  await failedRestore.getByText(/Browser storage is full/).waitFor()
  await failedRestore.getByRole('button', { name: 'Close dialog' }).click()
  await goTo(recovered, 'Transactions')
  assert.equal(await recovered.locator('tbody tr').count(), 4)
  await recovered.getByRole('button', { name: 'Saved after preview' }).waitFor()

  await recovered.getByRole('button', { name: 'January bonus' }).click()
  const deleteDialog = recovered.getByRole('dialog')
  await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await deleteDialog.getByRole('button', { name: 'Confirm deletion' }).click()
  await deleteDialog.waitFor({ state: 'hidden' })
  assert.equal(await recovered.locator('tbody tr').count(), 3)
  await goTo(recovered, 'Settings')
  await recovered.getByRole('button', { name: 'Reset ledger' }).click()
  await recovered.getByRole('dialog').getByRole('button', { name: 'Delete all data' }).click()
  await nav(recovered, 'Budget').click()
  await recovered.getByRole('heading', { name: 'Set up your ledger' }).waitFor()

  const planning = await setup(
    await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } }),
  )
  await planning.getByLabel('Ledger currency').selectOption('CHF')
  await planning.getByRole('button', { name: 'Create ledger' }).click()
  await goTo(planning, 'Planned items')
  await chooseMonth(planning, 1, 2025)
  await planItem(planning, 'income', 'Monthly pay', '3000', 'Salary', '2025-01-28')
  await planItem(planning, 'expense', 'Rent', '1000', 'Housing', '2025-01-31')
  await planItem(planning, 'expense', 'Yearly insurance', '600', 'Bills', '2025-02-15', 'yearly')
  await planning.getByRole('button', { name: /Record all due.*2/ }).click()
  await planning.getByText('2 transactions recorded.', { exact: true }).waitFor()
  assert.equal(await planning.getByRole('button', { name: /Record all due/ }).count(), 0)
  await planning.reload()
  await chooseMonth(planning, 1, 2025)
  assert.equal(await planning.getByText('Recorded', { exact: true }).count(), 2)
  await goTo(planning, 'Budget')
  await setLimit(planning, 'Housing', '2025-01', '1000', 'monthly')
  await setLimit(planning, 'Groceries', '2025-01', '300', 'monthly')
  await setLimit(planning, 'Groceries', '2025-02', '450', 'one-month')
  assert.match(await planning.locator('.balance strong').innerText(), /1,700\.00/)
  await planning.getByRole('button', { name: 'Year', exact: true }).click()
  await planning.getByRole('heading', { name: 'Year at a glance' }).waitFor()
  assert.match(await planning.locator('.balance strong').innerText(), /19,650\.00/)
  await chooseMonth(planning, 2, 2025)
  await save(
    await draft(planning, {
      date: '2025-02-27',
      amount: '1000',
      category: 'Housing',
      description: 'Rent from statement',
    }),
  )
  await save(
    await draft(planning, { date: '2025-02-26', amount: '460', description: 'February groceries' }),
  )
  await planning.getByText('Over limit', { exact: true }).waitFor()
  await goTo(planning, 'Planned items')
  const rent = planning
    .getByRole('region', { name: 'Scheduled for this month' })
    .getByRole('row', { name: /Rent/ })
  await rent.getByText('Possible match').waitFor()
  assert.match(await rent.innerText(), /Feb 28, 2025/)
  await rent.getByRole('button', { name: 'Match existing' }).click()
  await planning.getByRole('dialog').getByRole('button', { name: 'Link transaction' }).click()
  await rent.getByText('Recorded').waitFor()
  await planning.getByRole('button', { name: 'Skip Yearly insurance' }).click()
  await planning.getByRole('button', { name: 'Undo skip for Yearly insurance' }).waitFor()
  await goTo(planning, 'Budget')
  assert.match(await planning.locator('.balance strong').innerText(), /1,550\.00/)
  await goTo(planning, 'Planned items')
  await planning.getByRole('button', { name: 'Undo skip for Yearly insurance' }).click()
  await planning.getByRole('button', { name: /Record all due.*2/ }).click()
  await planning.getByText('2 transactions recorded.', { exact: true }).waitFor()
  await goTo(planning, 'Transactions')
  assert.equal(await planning.locator('tbody tr').count(), 6)
  await planning.setViewportSize({ width: 390, height: 844 })
  await goTo(planning, 'Budget')
  assert.equal(
    await planning.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  )
  await goTo(planning, 'Planned items')
  assert.equal(
    await planning.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  )

  const legacy = await browser.newPage()
  await legacy.route(`${url}legacy-init`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Legacy fixture</title>' }),
  )
  await legacy.goto(`${url}legacy-init`)
  await legacy.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('personal-ledger:/FinanceAPP', 1)
        request.onupgradeneeded = () => {
          const db = request.result
          const meta = db.createObjectStore('meta', { keyPath: 'id' })
          const categories = db.createObjectStore('categories', { keyPath: 'id' })
          const entries = db.createObjectStore('entries', { keyPath: 'id' })
          entries.createIndex('date', 'date')
          meta.add({ id: 'ledger', currency: 'CHF', revision: 8 })
          categories.add({ id: 'legacy-housing', name: 'Housing', kind: 'spending', archived: false })
          entries.add({
            id: 'legacy-adjustment',
            kind: 'refund',
            amountMinor: 2500,
            date: '2025-01-04',
            categoryId: 'legacy-housing',
            description: 'Past adjustment',
            note: '',
            createdAt: '2025-01-04T00:00:00.000Z',
            updatedAt: '2025-01-04T00:00:00.000Z',
          })
        }
        request.onsuccess = () => {
          request.result.close()
          resolve()
        }
        request.onerror = () => reject(request.error)
      }),
  )
  await legacy.goto(localUrl)
  await goTo(legacy, 'Transactions')
  await legacy.getByRole('button', { name: 'Past adjustment' }).waitFor()
  await legacy.getByRole('button', { name: 'Add expense' }).click()
  assert.equal(
    await legacy
      .getByRole('dialog')
      .getByRole('option', { name: /refund/i })
      .count(),
    0,
  )
  await legacy.close()

  assert.deepEqual(errors, [])
  assert.deepEqual(unexpectedRequests, [])
  console.log(
    'Browser checks passed for budget limits, annual forecasts, recurring items, matching, skips, backups, migration, and mobile layout.',
  )
} finally {
  await browser?.close()
  await server.close()
}
