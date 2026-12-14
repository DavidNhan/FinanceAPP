import { currencies } from './currency.ts'
import { maxCategories, maxEntries, validateCategory, validateEntry } from './ledger.ts'
import type { Backup, Category, Entry } from './ledger.ts'
import {
  limitId,
  maxLimits,
  maxSchedules,
  validMonth,
  validateLimit,
  validateSchedule,
} from './planning.ts'
import type { Limit, Schedule } from './planning.ts'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
}

function isTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))
    return false
  const timestamp = new Date(value)
  return !Number.isNaN(timestamp.valueOf()) && timestamp.toISOString() === value
}

export function parseBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Choose a valid Ledger JSON backup.')
  }
  if (!isRecord(data) || (data.version !== 1 && data.version !== 2) || !isTimestamp(data.exportedAt))
    throw new Error('This backup format is unsupported.')
  if (typeof data.currency !== 'string' || !currencies.includes(data.currency))
    throw new Error('This backup uses an unsupported currency.')
  if (
    !Array.isArray(data.categories) ||
    data.categories.length > maxCategories ||
    !Array.isArray(data.entries) ||
    data.entries.length > maxEntries
  ) {
    throw new Error('This backup has an invalid number of categories or transactions.')
  }
  const categories: Category[] = []
  const categoryIds = new Set<string>()
  for (const item of data.categories as unknown[]) {
    if (
      !isRecord(item) ||
      !isId(item.id) ||
      categoryIds.has(item.id) ||
      typeof item.name !== 'string' ||
      typeof item.archived !== 'boolean' ||
      (item.kind !== 'income' && item.kind !== 'spending')
    ) {
      throw new Error('This backup contains an invalid or duplicate category.')
    }
    const name = validateCategory(item.name, item.kind, categories)
    categoryIds.add(item.id)
    categories.push({ id: item.id, name, kind: item.kind, archived: item.archived })
  }
  const { schedules, limits } =
    data.version === 2 ? parsePlan(data, categories) : { schedules: [], limits: [] }
  const scheduleById = new Map(schedules.map((schedule) => [schedule.id, schedule]))
  const usedOccurrences = new Set<string>()
  const entryIds = new Set<string>()
  const entries: Entry[] = []
  for (const item of data.entries as unknown[]) {
    if (
      !isRecord(item) ||
      !isId(item.id) ||
      entryIds.has(item.id) ||
      !isTimestamp(item.createdAt) ||
      !isTimestamp(item.updatedAt) ||
      typeof item.date !== 'string' ||
      typeof item.amountMinor !== 'number' ||
      typeof item.categoryId !== 'string' ||
      typeof item.description !== 'string' ||
      typeof item.note !== 'string' ||
      (item.kind !== 'income' && item.kind !== 'expense' && item.kind !== 'refund')
    ) {
      throw new Error('This backup contains an invalid or duplicate transaction.')
    }
    const entry: Entry = {
      id: item.id,
      date: item.date,
      kind: item.kind,
      amountMinor: item.amountMinor,
      categoryId: item.categoryId,
      description: item.description,
      note: item.note,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }
    validateEntry(entry, categories, entry.categoryId)
    if (data.version === 2 && item.occurrenceKey !== undefined) {
      if (typeof item.occurrenceKey !== 'string')
        throw new Error('A transaction has an invalid planned item link.')
      const [id, month, extra] = item.occurrenceKey.split(':')
      const schedule = scheduleById.get(id)
      if (
        extra !== undefined ||
        !validMonth(month) ||
        schedule?.kind !== entry.kind ||
        schedule.skippedMonths?.includes(month) ||
        usedOccurrences.has(item.occurrenceKey)
      ) {
        throw new Error('A transaction has an invalid or duplicate planned item link.')
      }
      usedOccurrences.add(item.occurrenceKey)
      entry.occurrenceKey = item.occurrenceKey
    }
    entryIds.add(entry.id)
    entries.push(entry)
  }
  return {
    version: 2,
    exportedAt: data.exportedAt,
    currency: data.currency,
    categories,
    entries,
    schedules,
    limits,
  }
}

function parsePlan(data: Record<string, unknown>, categories: Category[]) {
  if (
    !Array.isArray(data.schedules) ||
    data.schedules.length > maxSchedules ||
    !Array.isArray(data.limits) ||
    data.limits.length > maxLimits
  ) {
    throw new Error('This backup has an invalid number of planned items or budget limits.')
  }
  const scheduleIds = new Set<string>()
  const schedules = (data.schedules as unknown[]).map((item): Schedule => {
    if (
      !isRecord(item) ||
      !isId(item.id) ||
      scheduleIds.has(item.id) ||
      typeof item.categoryId !== 'string' ||
      typeof item.name !== 'string' ||
      typeof item.amountMinor !== 'number' ||
      typeof item.firstDate !== 'string' ||
      (item.lastMonth !== null && typeof item.lastMonth !== 'string') ||
      (item.kind !== 'income' && item.kind !== 'expense') ||
      (item.frequency !== 'once' && item.frequency !== 'monthly' && item.frequency !== 'yearly')
    ) {
      throw new Error('This backup contains an invalid or duplicate planned item.')
    }
    const { id, name, kind, categoryId, amountMinor, firstDate, frequency, lastMonth, skippedMonths } =
      item
    const schedule: Schedule = {
      id,
      name,
      kind,
      categoryId,
      amountMinor,
      firstDate,
      frequency,
      lastMonth,
      ...(item.paymentDay !== undefined ? { paymentDay: item.paymentDay as number } : {}),
    }
    if (skippedMonths !== undefined) {
      if (
        !Array.isArray(skippedMonths) ||
        !skippedMonths.every(validMonth) ||
        new Set(skippedMonths).size !== skippedMonths.length
      ) {
        throw new Error('A planned item has an invalid skipped month.')
      }
      schedule.skippedMonths = skippedMonths
    }
    validateSchedule(schedule, categories, categoryId)
    scheduleIds.add(id)
    return schedule
  })
  const limitIds = new Set<string>()
  const limits = (data.limits as unknown[]).map((item): Limit => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      limitIds.has(item.id) ||
      typeof item.categoryId !== 'string' ||
      typeof item.month !== 'string' ||
      typeof item.amountMinor !== 'number' ||
      (item.scope !== 'monthly' && item.scope !== 'one-month')
    ) {
      throw new Error('This backup contains an invalid or duplicate budget limit.')
    }
    const { id, categoryId, month, amountMinor, scope } = item
    const limit: Limit = { id, categoryId, month, amountMinor, scope }
    if (limitId(limit) !== id) throw new Error('This backup contains a budget limit with an invalid ID.')
    validateLimit(limit, categories, true)
    limitIds.add(id)
    return limit
  })
  return { schedules, limits }
}
