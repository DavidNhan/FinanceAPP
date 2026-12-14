import { getPeriodRange, validDate, validateEntry } from './ledger.ts'
import type { Category, Entry, EntryInput, Ledger, Period, TransactionKind } from './ledger.ts'

export type Frequency = 'monthly' | 'yearly' | 'once'

export interface ScheduleInput {
  kind: TransactionKind
  amountMinor: number
  categoryId: string
  name: string
  frequency: Frequency
  firstDate: string
  lastMonth: string | null
  paymentDay?: number
}

export interface Schedule extends ScheduleInput {
  id: string
  skippedMonths?: string[]
}

export interface LimitInput {
  categoryId: string
  month: string
  scope: 'monthly' | 'one-month'
  amountMinor: number
}

export interface Limit extends LimitInput {
  id: string
}

export interface Occurrence {
  key: string
  date: string
  schedule: Schedule
  entry?: Entry
  skipped: boolean
}

export const maxSchedules = 500
export const maxLimits = 6000
export const frequencies: Record<Frequency, string> = {
  monthly: 'Monthly',
  yearly: 'Yearly',
  once: 'One time',
}

export function monthOf(period: Period): string {
  return getPeriodRange(period).start.slice(0, 7)
}

export function validMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}$/.test(value) && validDate(`${value}-01`)
}

export function limitId({ categoryId, month, scope }: LimitInput): string {
  return `${categoryId}:${month}:${scope}`
}

export function validateSchedule(input: ScheduleInput, categories: Category[], archivedId?: string) {
  if (input.paymentDay !== undefined && (input.frequency !== 'monthly' || !Number.isInteger(input.paymentDay) || input.paymentDay < 1 || input.paymentDay > 31)) {
    throw new Error('Choose a monthly payment day between 1 and 31.')
  }
  if (input.kind !== 'income' && input.kind !== 'expense') throw new Error('Choose income or expense.')
  if (typeof input.name !== 'string' || !input.name.trim() || input.name.length > 100) {
    throw new Error('Use between 1 and 100 characters for the planned item name.')
  }
  validateEntry(toEntryInput(input, input.firstDate), categories, archivedId)
  if (!Object.hasOwn(frequencies, input.frequency)) throw new Error('Choose a repeat interval.')
  if (
    input.lastMonth !== null &&
    (!validMonth(input.lastMonth) ||
      input.lastMonth < input.firstDate.slice(0, 7) ||
      input.frequency === 'once')
  ) {
    throw new Error('Choose a final month on or after the first occurrence, or clear the final month.')
  }
}

export function validateLimit(limit: LimitInput, categories: Category[], allowArchived = false) {
  if (!validMonth(limit.month) || (limit.scope !== 'monthly' && limit.scope !== 'one-month')) {
    throw new Error('Choose a valid month and budget interval.')
  }
  if (!Number.isSafeInteger(limit.amountMinor) || limit.amountMinor < 0)
    throw new Error('Enter a valid budget limit.')
  if (
    !categories.some(
      ({ id, kind, archived }) =>
        id === limit.categoryId && kind === 'spending' && (!archived || allowArchived),
    )
  ) {
    throw new Error('Choose an available spending category.')
  }
}

export function toEntryInput(schedule: ScheduleInput, date: string): EntryInput {
  return {
    date,
    kind: schedule.kind,
    amountMinor: schedule.amountMinor,
    categoryId: schedule.categoryId,
    description: schedule.name,
    note: '',
  }
}

function scheduledDate(schedule: Schedule, month: string): string | undefined {
  const firstMonth = schedule.firstDate.slice(0, 7)
  if (month < firstMonth || (schedule.lastMonth !== null && month > schedule.lastMonth)) return
  if (schedule.frequency === 'once' && month !== firstMonth) return
  if (schedule.frequency === 'yearly' && month.slice(5) !== firstMonth.slice(5)) return
  const lastDay = new Date(`${month}-01T00:00:00Z`)
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0)
  const day = Math.min(schedule.paymentDay ?? Number(schedule.firstDate.slice(8)), lastDay.getUTCDate())
  return `${month}-${String(day).padStart(2, '0')}`
}

function monthsInPeriod(period: Period): string[] {
  return period.month === null
    ? Array.from({ length: 12 }, (_, index) => monthOf({ year: period.year, month: index + 1 }))
    : [monthOf(period)]
}

export function listOccurrences(schedules: Schedule[], entries: Entry[], period: Period): Occurrence[] {
  const posted = new Map(
    entries.filter(({ occurrenceKey }) => occurrenceKey).map((entry) => [entry.occurrenceKey, entry]),
  )
  return monthsInPeriod(period)
    .flatMap((month) =>
      schedules.flatMap((schedule) => {
        const date = scheduledDate(schedule, month)
        const key = `${schedule.id}:${month}`
        return date
          ? [
              {
                key,
                date,
                schedule,
                entry: posted.get(key),
                skipped: schedule.skippedMonths?.includes(month) ?? false,
              },
            ]
          : []
      }),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.schedule.name.localeCompare(b.schedule.name))
}

export function indexUnlinkedEntries(entries: Entry[]) {
  const groups = new Map<string, Entry[]>()
  for (const entry of entries) {
    if (entry.occurrenceKey || entry.kind === 'refund') continue
    const key = `${entry.kind}:${entry.categoryId}:${entry.date.slice(0, 7)}`
    const group = groups.get(key)
    if (group) group.push(entry)
    else groups.set(key, [entry])
  }
  return (occurrence: Occurrence) =>
    groups.get(
      `${occurrence.schedule.kind}:${occurrence.schedule.categoryId}:${occurrence.date.slice(0, 7)}`,
    ) ?? []
}

export function looksRecorded(occurrence: Occurrence, matches: Entry[]): boolean {
  return matches.some((entry) => entry.amountMinor === occurrence.schedule.amountMinor)
}

export function effectiveLimit(limits: Limit[], month: string): Limit | undefined {
  let baseline: Limit | undefined
  for (const limit of limits) {
    if (limit.scope === 'one-month' && limit.month === month) return limit
    if (limit.scope === 'monthly' && limit.month <= month && (!baseline || limit.month > baseline.month))
      baseline = limit
  }
  return baseline
}

export interface CategoryPlan {
  category: Category
  scheduled: bigint
  planned: bigint
  actual: bigint
  limitMonths: number
  limitsTotal: bigint
  overLimit: boolean
}

export function buildPlan(ledger: Ledger, period: Period) {
  const months = monthsInPeriod(period)
  const occurrences = listOccurrences(ledger.schedules, ledger.entries, period)
  const { start, end } = getPeriodRange(period)
  const monthData = new Map(
    months.map((month) => [
      month,
      {
        plannedIncome: 0n,
        plannedSpending: 0n,
        actualIncome: 0n,
        actualSpending: 0n,
        scheduled: new Map<string, bigint>(),
        spent: new Map<string, bigint>(),
      },
    ]),
  )
  for (const occurrence of occurrences) {
    if (occurrence.skipped) continue
    const data = monthData.get(occurrence.date.slice(0, 7))!
    const { kind, categoryId, amountMinor } = occurrence.schedule
    if (kind === 'income') data.plannedIncome += BigInt(amountMinor)
    else data.scheduled.set(categoryId, (data.scheduled.get(categoryId) ?? 0n) + BigInt(amountMinor))
  }
  for (const entry of ledger.entries) {
    if (entry.date < start || entry.date >= end) continue
    const data = monthData.get(entry.date.slice(0, 7))!
    const amount = BigInt(entry.amountMinor)
    if (entry.kind === 'income') data.actualIncome += amount
    else {
      const signed = entry.kind === 'expense' ? amount : -amount
      data.actualSpending += signed
      data.spent.set(entry.categoryId, (data.spent.get(entry.categoryId) ?? 0n) + signed)
    }
  }
  const limitsByCategory = new Map<string, Limit[]>()
  for (const limit of ledger.limits) {
    const group = limitsByCategory.get(limit.categoryId)
    if (group) group.push(limit)
    else limitsByCategory.set(limit.categoryId, [limit])
  }
  const categories = ledger.categories
    .filter(({ kind }) => kind === 'spending')
    .map((category): CategoryPlan => {
      const row = {
        category,
        scheduled: 0n,
        planned: 0n,
        actual: 0n,
        limitMonths: 0,
        limitsTotal: 0n,
        overLimit: false,
      }
      const limits = limitsByCategory.get(category.id) ?? []
      for (const [month, data] of monthData) {
        const scheduled = data.scheduled.get(category.id) ?? 0n
        const actual = data.spent.get(category.id) ?? 0n
        const limit = effectiveLimit(limits, month)
        const target = BigInt(limit?.amountMinor ?? 0)
        // A category cap includes scheduled bills. A cap below commitments cannot lower projected expenses.
        const planned = scheduled > target ? scheduled : target
        data.plannedSpending += planned
        row.scheduled += scheduled
        row.planned += planned
        row.actual += actual
        row.limitsTotal += target
        if (limit) row.limitMonths++
        if (limit && (actual > target || scheduled > target)) row.overLimit = true
      }
      return row
    })
    .filter((row) => row.limitMonths || row.scheduled || row.actual)
  const breakdown = [...monthData].map(([month, data]) => ({
    month,
    plannedIncome: data.plannedIncome,
    plannedSpending: data.plannedSpending,
    actualIncome: data.actualIncome,
    actualSpending: data.actualSpending,
  }))
  const totals = breakdown.reduce(
    (sum, row) => ({
      plannedIncome: sum.plannedIncome + row.plannedIncome,
      plannedSpending: sum.plannedSpending + row.plannedSpending,
      actualIncome: sum.actualIncome + row.actualIncome,
      actualSpending: sum.actualSpending + row.actualSpending,
    }),
    { plannedIncome: 0n, plannedSpending: 0n, actualIncome: 0n, actualSpending: 0n },
  )
  return { totals, categories, breakdown, occurrences }
}
