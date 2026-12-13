import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { chromium } from 'playwright'
import worker from '../dist-sync/server/index.js'
import { testVaultDatabase } from './vault-db.mjs'

const database = testVaultDatabase()
const server = createServer(async (incoming, outgoing) => {
  try {
    const url = `http://${incoming.headers.host}${incoming.url}`
    const headers = new Headers(incoming.headers)
    // Simulate Sites sign-in in this local test. The production gateway supplies the identity.
    if (headers.get('X-Fixture-Account'))
      headers.set('oai-authenticated-user-id', headers.get('X-Fixture-Account'))
    const request = new Request(url, {
      method: incoming.method,
      headers,
      ...(incoming.method === 'PUT' ? { body: Readable.toWeb(incoming), duplex: 'half' } : {}),
    })
    const result = await worker.fetch(request, { DB: database })
    outgoing.writeHead(result.status, Object.fromEntries(result.headers))
    outgoing.end(Buffer.from(await result.arrayBuffer()))
  } catch {
    outgoing.writeHead(500).end()
  }
})
await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject))
const url = `http://127.0.0.1:${server.address().port}/`
const passphrase = 'fixture-only long vault phrase'
let browser

async function device(account = 'owner') {
  const context = await browser.newContext({
    extraHTTPHeaders: { 'X-Fixture-Account': account },
    locale: 'en-US',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  await page.goto(url)
  return page
}

try {
  browser = await chromium.launch({ executablePath: process.env.FINANCE_BROWSER_PATH || undefined })
  const first = await device()
  await first.getByLabel('Ledger passphrase', { exact: true }).fill(passphrase)
  await first.getByLabel('Confirm passphrase', { exact: true }).fill(passphrase)
  await first.getByRole('button', { name: 'Create private ledger' }).click()
  await first.getByLabel('Ledger currency').selectOption('CHF')
  await first.getByRole('button', { name: 'Create ledger', exact: true }).click()
  await first.getByRole('button', { name: 'Add expense', exact: true }).click()
  const editor = first.getByRole('dialog')
  await editor.getByLabel('Amount').fill('1050')
  await editor.getByRole('combobox', { name: 'Category' }).selectOption({ label: 'Housing' })
  await editor.getByLabel('Description').fill('Private rent fixture')
  await editor.getByRole('checkbox', { name: /repeat monthly/i }).check()
  await editor.getByRole('button', { name: 'Save transaction' }).click()
  await editor.waitFor({ state: 'hidden' })
  assert.equal(await first.evaluate(async () => (await indexedDB.databases()).length), 0)
  const encrypted = database.db
    .prepare('SELECT payload FROM ledger_vault_part')
    .all()
    .map(({ payload }) => payload)
    .join('')
  assert.equal(encrypted.includes('Private rent fixture'), false)
  assert.equal(encrypted.includes(passphrase), false)

  const second = await device()
  await second.getByLabel('Ledger passphrase', { exact: true }).fill('wrong passphrase')
  await second.getByRole('button', { name: 'Unlock ledger' }).click()
  await second
    .getByRole('alert')
    .getByText(/could not be unlocked/)
    .waitFor()
  await second.getByLabel('Ledger passphrase', { exact: true }).fill(passphrase)
  await second.getByRole('button', { name: 'Unlock ledger' }).click()
  await second.getByRole('navigation').getByRole('link', { name: 'Transactions' }).click()
  await second.getByRole('button', { name: 'Private rent fixture' }).waitFor()
  await first.getByRole('button', { name: 'Add income', exact: true }).click()
  await editor.getByLabel('Amount').fill('4050')
  await editor.getByRole('combobox', { name: 'Category' }).selectOption({ label: 'Salary' })
  await editor.getByLabel('Description').fill('Synced pay fixture')
  await editor.getByRole('button', { name: 'Save transaction' }).click()
  await second.getByRole('button', { name: 'Synced pay fixture' }).waitFor({ timeout: 15000 })
  await second.getByRole('button', { name: 'Lock ledger', exact: true }).click()
  await second.getByRole('button', { name: 'Unlock ledger' }).waitFor()
  await second.getByLabel('Ledger passphrase', { exact: true }).fill(passphrase)
  await second.getByRole('button', { name: 'Unlock ledger' }).click()
  await second.getByRole('heading', { name: 'Transactions', exact: true }).waitFor()
  await second.context().setExtraHTTPHeaders({})
  await second.evaluate(() => window.dispatchEvent(new Event('focus')))
  await second.getByRole('link', { name: 'Sign in with ChatGPT' }).waitFor()
  assert.equal(await second.getByText('Private rent fixture', { exact: true }).count(), 0)

  const other = await device('separate-account')
  await other.getByRole('button', { name: 'Create private ledger' }).waitFor()
  assert.equal(await other.getByText('Private rent fixture', { exact: true }).count(), 0)
  const anonymous = await fetch(`${url}api/ledger`)
  assert.equal(anonymous.status, 401)
  console.log(
    'Verified encrypted server saves, unlock and sync across two browsers, and account isolation.',
  )
} finally {
  await browser?.close()
  await new Promise((resolve) => server.close(resolve))
  database.db.close()
}
