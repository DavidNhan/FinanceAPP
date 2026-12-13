import { currencies } from './currency.ts'
import {
  calendarDate,
  maxCategories,
  maxEntries,
  starterCategories,
  validateCategory,
  validateEntry,
} from './ledger.ts'
import type { Backup, CategoryKind, Entry, EntryInput, Ledger, Period } from './ledger.ts'
import { changeLocalLedger, readLocalLedger } from './local-store.ts'
import {
  indexUnlinkedEntries,
  limitId,
  listOccurrences,
  looksRecorded,
  maxLimits,
  maxSchedules,
  toEntryInput,
  validateLimit,
  validateSchedule,
} from './planning.ts'
import type { LimitInput, Schedule, ScheduleInput } from './planning.ts'
import { changeSyncedLedger, hostedLedger, readSyncedLedger, StaleLedgerError } from './sync.ts'

export async function readLedger(): Promise<Ledger> {
  const ledger = await (hostedLedger ? readSyncedLedger() : readLocalLedger())
  return {
    ...ledger,
    entries: ledger.entries.toSorted(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.createdAt.localeCompare(a.createdAt) ||
        a.id.localeCompare(b.id),
    ),
    categories: ledger.categories.toSorted((a, b) => a.name.localeCompare(b.name)),
    schedules: ledger.schedules.toSorted((a, b) => a.name.localeCompare(b.name)),
  }
}

function changeLedger(
  revision: number,
  operation: (ledger: Ledger) => Partial<Omit<Ledger, 'revision'>>,
  replace = false,
) {
  const apply = (before: Ledger): Ledger => {
    if (before.revision !== revision) throw new StaleLedgerError()
    return { ...before, ...operation(before), revision: revision + 1 }
  }
  return hostedLedger ? changeSyncedLedger(revision, apply) : changeLocalLedger(apply, replace)
}

function put<T extends { id: string }>(records: T[], item: T): T[] {
  return [...records.filter(({ id }) => id !== item.id), item]
}

export function setCurrency(currency: string, revision: number) {
  return changeLedger(revision, (ledger) => {
    if (!currencies.includes(currency)) throw new Error('Choose a supported currency.')
    if (ledger.entries.length || ledger.schedules.length || ledger.limits.length) {
      throw new Error('Currency is locked while the ledger has transactions or budget plans.')
    }
    return { currency, categories: ledger.currency ? ledger.categories : starterCategories() }
  })
}

export function saveEntry(
  input: EntryInput,
  revision: number,
  { id, repeatMonthly = false }: { id?: string; repeatMonthly?: boolean } = {},
) {
  return changeLedger(revision, (ledger) => {
    if (!ledger.currency) throw new Error('Choose a ledger currency first.')
    const existing = ledger.entries.find((entry) => entry.id === id)
    if (id && !existing) throw new Error('This transaction has already been deleted.')
    if (input.kind === 'refund' && existing?.kind !== 'refund')
      throw new Error('Choose income or expense.')
    if (existing?.occurrenceKey && input.kind !== existing.kind)
      throw new Error('The type of a linked transaction is fixed.')
    if (!existing && ledger.entries.length >= maxEntries)
      throw new Error('The ledger has reached its transaction limit.')
    validateEntry(input, ledger.categories, existing?.categoryId)
    const now = new Date().toISOString()
    let occurrenceKey = existing?.occurrenceKey
    let schedules = ledger.schedules
    if (repeatMonthly && !existing && input.kind !== 'refund') {
      if (schedules.length >= maxSchedules)
        throw new Error('The ledger has reached its planned item limit.')
      const name =
        input.description ||
        ledger.categories.find(({ id: categoryId }) => categoryId === input.categoryId)!.name
      const schedule: Schedule = {
        id: crypto.randomUUID(),
        name,
        kind: input.kind,
        amountMinor: input.amountMinor,
        categoryId: input.categoryId,
        frequency: 'monthly',
        firstDate: input.date,
        lastMonth: null,
      }
      schedules = [...schedules, schedule]
      occurrenceKey = `${schedule.id}:${input.date.slice(0, 7)}`
    }
    return {
      schedules,
      entries: put(ledger.entries, {
        ...input,
        id: existing?.id ?? crypto.randomUUID(),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        ...(occurrenceKey ? { occurrenceKey } : {}),
      }),
    }
  })
}

export function deleteEntry(id: string, revision: number) {
  return changeLedger(revision, ({ entries }) => ({
    entries: entries.filter((entry) => entry.id !== id),
  }))
}

export function saveSchedule(input: ScheduleInput, revision: number, id?: string) {
  return changeLedger(revision, (ledger) => {
    if (!ledger.currency) throw new Error('Choose a ledger currency first.')
    const existing = ledger.schedules.find((schedule) => schedule.id === id)
    if (id && !existing) throw new Error('This planned item is no longer available.')
    if (!existing && ledger.schedules.length >= maxSchedules)
      throw new Error('The ledger has reached its planned item limit.')
    validateSchedule(input, ledger.categories, existing?.categoryId)
    if (existing) {
      if (input.kind !== existing.kind) throw new Error('The type of an existing plan is fixed.')
      const posted = ledger.entries.filter(({ occurrenceKey }) =>
        occurrenceKey?.startsWith(`${existing.id}:`),
      )
      if (
        posted.length &&
        (input.amountMinor !== existing.amountMinor ||
          input.categoryId !== existing.categoryId ||
          input.frequency !== existing.frequency ||
          input.firstDate !== existing.firstDate)
      ) {
        throw new Error(
          'Set a final month and create a new item to change the amount, category, or schedule of a recorded plan.',
        )
      }
      const finalMonth = input.lastMonth
      if (finalMonth && posted.some(({ occurrenceKey }) => occurrenceKey!.split(':')[1] > finalMonth)) {
        throw new Error('The final month must include every occurrence already recorded.')
      }
    }
    return {
      schedules: put(ledger.schedules, {
        ...input,
        id: id ?? crypto.randomUUID(),
        ...(existing?.skippedMonths ? { skippedMonths: existing.skippedMonths } : {}),
      }),
    }
  })
}

export function deleteSchedule(id: string, revision: number) {
  return changeLedger(revision, (ledger) => {
    if (ledger.entries.some(({ occurrenceKey }) => occurrenceKey?.startsWith(`${id}:`))) {
      throw new Error('This plan has recorded transactions. Set a final month to end it.')
    }
    return { schedules: ledger.schedules.filter((schedule) => schedule.id !== id) }
  })
}

export function saveLimit(limit: LimitInput, revision: number) {
  return changeLedger(revision, (ledger) => {
    if (!ledger.currency) throw new Error('Choose a ledger currency first.')
    const id = limitId(limit)
    validateLimit(
      limit,
      ledger.categories,
      ledger.limits.some(({ categoryId }) => categoryId === limit.categoryId),
    )
    if (ledger.limits.length >= maxLimits && !ledger.limits.some((previous) => previous.id === id)) {
      throw new Error('The ledger has reached its budget limit count.')
    }
    return { limits: put(ledger.limits, { ...limit, id }) }
  })
}

export function deleteLimit(id: string, revision: number) {
  return changeLedger(revision, ({ limits }) => ({ limits: limits.filter((limit) => limit.id !== id) }))
}

export function recordPlanned(period: Period, keys: string[], revision: number, matchId?: string) {
  return changeLedger(revision, (ledger) => {
    if (!ledger.currency) throw new Error('Choose a ledger currency first.')
    const requested = new Set(keys)
    const today = calendarDate()
    const due = listOccurrences(ledger.schedules, ledger.entries, period).filter(
      ({ key, date, entry, skipped }) => requested.has(key) && date <= today && !entry && !skipped,
    )
    if (!due.length || due.length !== requested.size)
      throw new Error('Some planned items changed. Review the updated list before recording them.')
    const now = new Date().toISOString()
    const findMatches = indexUnlinkedEntries(ledger.entries)
    if (matchId) {
      const match = due.length === 1 && findMatches(due[0]).find(({ id }) => id === matchId)
      if (!match) throw new Error('The matching transaction is no longer available.')
      return { entries: put(ledger.entries, { ...match, occurrenceKey: due[0].key, updatedAt: now }) }
    }
    if (ledger.entries.length + due.length > maxEntries)
      throw new Error('The ledger has reached its transaction limit.')
    const posted = due.map((occurrence): Entry => {
      if (looksRecorded(occurrence, findMatches(occurrence))) {
        throw new Error(
          'A similar transaction already exists. Review the suggested match before recording the item.',
        )
      }
      return {
        ...toEntryInput(occurrence.schedule, occurrence.date),
        id: crypto.randomUUID(),
        occurrenceKey: occurrence.key,
        createdAt: now,
        updatedAt: now,
      }
    })
    return { entries: [...ledger.entries, ...posted] }
  })
}

export function setOccurrenceSkipped(period: Period, key: string, skip: boolean, revision: number) {
  return changeLedger(revision, (ledger) => {
    const schedule = ledger.schedules.find(({ id }) => id === key.split(':')[0])
    const entry = ledger.entries.find(({ occurrenceKey }) => occurrenceKey === key)
    const occurrence =
      schedule && listOccurrences([schedule], [], period).find((item) => item.key === key)
    if (!occurrence || entry) throw new Error('Only an unrecorded planned item can be skipped.')
    const month = occurrence.date.slice(0, 7)
    const skippedMonths = new Set(occurrence.schedule.skippedMonths)
    if (skip) skippedMonths.add(month)
    else skippedMonths.delete(month)
    return {
      schedules: put(ledger.schedules, {
        ...occurrence.schedule,
        skippedMonths: [...skippedMonths].sort(),
      }),
    }
  })
}

export function saveCategory(name: string, kind: CategoryKind, revision: number, id?: string) {
  return changeLedger(revision, (ledger) => {
    if (!ledger.currency) throw new Error('Choose a ledger currency first.')
    const existing = ledger.categories.find((category) => category.id === id)
    if (id && !existing) throw new Error('This category is no longer available.')
    if (!existing && ledger.categories.length >= maxCategories)
      throw new Error('The ledger has reached its category limit.')
    const categoryKind = existing?.kind ?? kind
    return {
      categories: put(ledger.categories, {
        id: id ?? crypto.randomUUID(),
        name: validateCategory(name, categoryKind, ledger.categories, id),
        kind: categoryKind,
        archived: existing?.archived ?? false,
      }),
    }
  })
}

export function archiveCategory(id: string, archived: boolean, revision: number) {
  return changeLedger(revision, (ledger) => {
    const existing = ledger.categories.find((category) => category.id === id)
    if (!existing) throw new Error('This category is no longer available.')
    return { categories: put(ledger.categories, { ...existing, archived }) }
  })
}

export async function exportBackup(): Promise<Backup> {
  const { currency, entries, categories, schedules, limits } = await readLedger()
  if (!currency) throw new Error('Choose a currency before creating a backup.')
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    currency,
    entries,
    categories,
    schedules,
    limits,
  }
}

export function restoreBackup(
  { currency, entries, categories, schedules, limits }: Backup,
  revision: number,
) {
  return changeLedger(revision, () => ({ currency, entries, categories, schedules, limits }), true)
}

export function resetLedger(revision: number) {
  return changeLedger(
    revision,
    () => ({ currency: null, entries: [], categories: [], schedules: [], limits: [] }),
    true,
  )
}
