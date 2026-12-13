import assert from 'node:assert/strict'
import test from 'node:test'
import {
  amountForInput,
  breakdownByCategory,
  formatMoney,
  getPeriodRange,
  parseAmountToMinor,
  parseBackup,
  shiftPeriod,
  summarize,
  validDate,
  validateCategory,
  validateEntry,
  yearBreakdown,
} from '../src/ledger.ts'
import type { Backup, Category, Entry, Kind } from '../src/ledger.ts'

const timestamp = '2026-12-01T12:00:00.000Z'
const income: Category = {
  id: '12345678-0000-0000-0000-000000000001',
  name: 'Salary',
  kind: 'income',
  archived: false,
}
const spending: Category = {
  id: '12345678-0000-0000-0000-000000000002',
  name: 'Groceries',
  kind: 'spending',
  archived: true,
}
const categories = [income, spending]

function entry(sequence: number, kind: Kind, date: string, amountMinor: number): Entry {
  return {
    id: `12345678-1111-0000-0000-${String(sequence).padStart(12, '0')}`,
    kind,
    date,
    amountMinor,
    categoryId: kind === 'income' ? income.id : spending.id,
    description: '',
    note: '',
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

const history = [
  entry(1, 'income', '2026-12-01', 400000),
  entry(2, 'expense', '2026-12-31', 125075),
  entry(3, 'refund', '2027-01-01', 2575),
]
const backup: Backup = {
  version: 1,
  exportedAt: timestamp,
  currency: 'CHF',
  categories,
  entries: history,
}

test('money input respects decimal separators, currency precision, and the safe integer limit', () => {
  assert.equal(parseAmountToMinor('10.50', 'CHF', 'en-CH'), 1050)
  assert.equal(parseAmountToMinor('10,50', 'EUR', 'de-DE'), 1050)
  assert.equal(parseAmountToMinor('١٠٫٥٠', 'EUR', 'ar-EG'), 1050)
  assert.equal(parseAmountToMinor('1050', 'JPY', 'en-US'), 1050)
  assert.equal(parseAmountToMinor('0.001', 'BHD', 'en-US'), 1)
  assert.equal(parseAmountToMinor('0.001', 'IQD', 'en-US'), 1)
  assert.match(formatMoney(1n, 'IQD', 'en-US'), /0\.001/)
  assert.equal(parseAmountToMinor('90071992547409.91', 'CHF', 'en-US'), Number.MAX_SAFE_INTEGER)
  for (const input of ['90071992547409.92', '1.005', '0', '-1', '+1', '1e2', '1,000', '1.', '']) {
    assert.throws(() => parseAmountToMinor(input, 'CHF', 'en-US'))
  }
  assert.throws(() => parseAmountToMinor('0.5', 'JPY', 'en-US'))
  assert.equal(amountForInput(Number.MAX_SAFE_INTEGER, 'CHF', 'de-DE'), '90071992547409,91')
  assert.match(formatMoney(-1n, 'CHF', 'en-US'), /-CHF\s0\.01/)
  assert.match(
    formatMoney(BigInt(Number.MAX_SAFE_INTEGER) * 2n, 'CHF', 'en-US'),
    /180,143,985,094,819\.82/,
  )
})

test('calendar validation and reporting ranges handle year boundaries and leap years', () => {
  assert.equal(validDate('2024-02-29'), true)
  for (const date of ['2025-02-29', '2026-04-31', '0000-01-01', '26-01-01'])
    assert.equal(validDate(date), false)
  assert.deepEqual(getPeriodRange({ year: 2026, month: 12 }), { start: '2026-12-01', end: '2027-01-01' })
  assert.deepEqual(shiftPeriod({ year: 2026, month: 12 }, 1), { year: 2027, month: 1 })
  assert.deepEqual(shiftPeriod({ year: 1, month: 1 }, -1), { year: 1, month: 1 })
  assert.deepEqual(shiftPeriod({ year: 9999, month: 12 }, 1), { year: 9999, month: 12 })
})

test('monthly and yearly totals agree and refunds belong to the receiving month', () => {
  const months = yearBreakdown(history, 2026)
  assert.equal(months.length, 12)
  assert.equal(months[0].net, 0n)
  assert.deepEqual(months[11], {
    income: 400000n,
    expenses: 125075n,
    refunds: 0n,
    spending: 125075n,
    net: 274925n,
  })
  assert.deepEqual(yearBreakdown(history, 2027)[0], {
    income: 0n,
    expenses: 0n,
    refunds: 2575n,
    spending: -2575n,
    net: 2575n,
  })
  assert.equal(
    months.reduce((net, month) => net + month.net, 0n),
    summarize(history.slice(0, 2)).net,
  )
  assert.equal(
    summarize([entry(4, 'expense', '2026-01-01', 10), entry(5, 'expense', '2026-01-01', 20)]).spending,
    30n,
  )
  assert.equal(
    breakdownByCategory(history, categories).find((group) => group.category.id === spending.id)
      ?.spending,
    122500n,
  )
})

test('archived categories can stay on existing entries and cannot be newly assigned', () => {
  assert.throws(() => validateEntry(history[1], categories))
  assert.doesNotThrow(() => validateEntry(history[1], categories, spending.id))
  assert.throws(() => validateEntry({ ...history[1], categoryId: income.id }, categories))
  assert.throws(() => validateCategory(' groceries ', 'spending', categories))
  assert.equal(validateCategory(' groceries ', 'income', categories), 'groceries')
})

test('backup parsing preserves a valid ledger and rejects bad versions, duplicates, and broken references', () => {
  assert.deepEqual(parseBackup(JSON.stringify(backup)), backup)
  assert.throws(() => parseBackup('not JSON'))
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, version: 2 })))
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, entries: [...history, history[0]] })))
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, categories: [income] })))
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, currency: 'ZZZ' })))
  assert.throws(() =>
    parseBackup(JSON.stringify({ ...backup, entries: [{ ...history[0], amountMinor: 1.5 }] })),
  )
})
