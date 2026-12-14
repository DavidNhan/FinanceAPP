import assert from 'node:assert/strict'
import test from 'node:test'
import {
  amountForInput,
  breakdownByCategory,
  formatMoney,
  getPeriodRange,
  parseAmountToMinor,
  shiftPeriod,
  summarize,
  validDate,
  validateCategory,
  validateEntry,
  yearBreakdown,
} from '../src/ledger.ts'
import type { Backup, Category, Entry, Kind, Ledger } from '../src/ledger.ts'
import { parseBackup } from '../src/backup.ts'
import {
  buildPlan,
  indexUnlinkedEntries,
  limitId,
  listOccurrences,
  looksRecorded,
} from '../src/planning.ts'
import type { Limit, LimitInput, Schedule } from '../src/planning.ts'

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
  version: 2,
  exportedAt: timestamp,
  currency: 'CHF',
  categories,
  entries: history,
  schedules: [],
  limits: [],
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
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, version: 3 })))
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, entries: [...history, history[0]] })))
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, categories: [income] })))
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, currency: 'ZZZ' })))
  assert.throws(() =>
    parseBackup(JSON.stringify({ ...backup, entries: [{ ...history[0], amountMinor: 1.5 }] })),
  )
})

test('version one backups preserve past adjustments while upgrading their format', () => {
  const { schedules, limits, ...legacy } = backup
  assert.deepEqual(parseBackup(JSON.stringify({ ...legacy, version: 1 })), {
    ...backup,
    schedules,
    limits,
  })
})

const rent: Schedule = {
  id: '12345678-1111-0000-0000-000000000031',
  name: 'Rent',
  kind: 'expense',
  categoryId: spending.id,
  firstDate: '2026-01-31',
  lastMonth: null,
  frequency: 'monthly',
  amountMinor: 100_000,
}
const pay: Schedule = {
  ...rent,
  id: '12345678-1111-0000-0000-000000000032',
  name: 'Pay',
  kind: 'income',
  categoryId: income.id,
  amountMinor: 300_000,
}

test('planned dates keep their original day after short months and stop in the final month', () => {
  const year = { year: 2026, month: null }
  const items = listOccurrences([{ ...rent, lastMonth: '2026-03' }], [], year)
  assert.deepEqual(
    items.map(({ date }) => date),
    ['2026-01-31', '2026-02-28', '2026-03-31'],
  )
  const annual = { ...rent, firstDate: '2024-02-29', frequency: 'yearly' } as const
  assert.equal(listOccurrences([annual], [], year)[0].date, '2026-02-28')
  assert.equal(listOccurrences([annual], [], { ...year, year: 2028 })[0].date, '2028-02-29')
  assert.equal(listOccurrences([{ ...rent, frequency: 'once' }], [], year).length, 1)
  assert.equal(listOccurrences([rent], [], { ...year, year: 2025 }).length, 0)
})

test('plans sum to the year, apply monthly overrides, and include scheduled costs inside the cap', () => {
  function cap(month: string, amountMinor: number, scope: LimitInput['scope']): Limit {
    const value = { categoryId: spending.id, month, amountMinor, scope }
    return { ...value, id: limitId(value) }
  }
  const entries = [entry(7, 'expense', '2026-03-01', 110_000)]
  const ledger: Ledger = {
    currency: 'CHF',
    revision: 1,
    categories,
    entries,
    schedules: [rent, pay],
    limits: [
      cap('2026-01', 100_000, 'monthly'),
      cap('2026-02', 150_000, 'one-month'),
      cap('2026-03', 90_000, 'monthly'),
    ],
  }
  const year = buildPlan(ledger, { year: 2026, month: null })
  assert.deepEqual(year.totals, {
    plannedIncome: 3_600_000n,
    plannedSpending: 1_250_000n,
    actualIncome: 0n,
    actualSpending: 110_000n,
  })
  assert.equal(year.categories[0].overLimit, true)
  assert.equal(year.breakdown[2].plannedSpending, 100_000n)
  assert.equal(buildPlan(ledger, { year: 2026, month: 2 }).totals.plannedSpending, 150_000n)
  assert.equal(buildPlan(ledger, { year: 2026, month: 3 }).categories[0].limitsTotal, 90_000n)
  assert.equal(buildPlan(ledger, { year: 2027, month: 2 }).totals.plannedSpending, 100_000n)
  const skipped = { ...ledger, schedules: [{ ...rent, skippedMonths: ['2026-02'] }, pay], limits: [] }
  assert.equal(buildPlan(skipped, { year: 2026, month: 2 }).totals.plannedSpending, 0n)
})

test('planned item links survive a backup and manual recording is detected without comparing posting day', () => {
  const manual = entry(5, 'expense', '2026-02-26', rent.amountMinor)
  const period = { year: 2026, month: 2 }
  const occurrence = listOccurrences([rent], [], period)[0]
  const matches = indexUnlinkedEntries([manual, ...history])(occurrence)
  assert.deepEqual(matches, [manual])
  assert.equal(looksRecorded(occurrence, matches), true)
  const linked = { ...manual, occurrenceKey: occurrence.key }
  const snapshot = { ...backup, schedules: [rent], entries: [linked] }
  assert.deepEqual(parseBackup(JSON.stringify(snapshot)), snapshot)
  assert.equal(listOccurrences([rent], [linked], period)[0].entry?.id, linked.id)
  assert.equal(indexUnlinkedEntries([linked])(occurrence).length, 0)
  assert.throws(() => parseBackup(JSON.stringify({ ...snapshot, schedules: [] })))
  assert.throws(() =>
    parseBackup(JSON.stringify({ ...snapshot, entries: [linked, { ...linked, id: history[0].id }] })),
  )
})

test('monthly payment day changes preserve recorded entries, links, skips, and backup compatibility', () => {
  const changed = { ...rent, paymentDay: 15, skippedMonths: ['2026-03'] }
  const linked = { ...entry(9, 'expense', '2026-01-31', rent.amountMinor), occurrenceKey: `${rent.id}:2026-01` }
  const items = listOccurrences([changed], [linked], { year: 2026, month: null })
  assert.equal(items[0].entry?.date, '2026-01-31')
  assert.equal(items[1].date, '2026-02-15')
  assert.equal(items[2].skipped, true)
  assert.equal(items[0].key, linked.occurrenceKey)
  assert.deepEqual(parseBackup(JSON.stringify({ ...backup, schedules: [changed], entries: [linked] })).schedules, [changed])
  for (const paymentDay of [0, 32, 1.5, '15', null]) {
    assert.throws(() => parseBackup(JSON.stringify({ ...backup, schedules: [{ ...rent, paymentDay }] })))
  }
  assert.equal(listOccurrences([{ ...rent, paymentDay: 31 }], [], { year: 2028, month: 2 })[0].date, '2028-02-29')
  assert.equal(listOccurrences([{ ...rent, paymentDay: 31 }], [], { year: 2027, month: 2 })[0].date, '2027-02-28')
})
