import { currencies } from './currency.ts'
import {
  calendarDate,
  maxCategories,
  maxEntries,
  starterCategories,
  validateCategory,
  validateEntry,
} from './ledger.ts'
import type { Backup, Category, CategoryKind, Entry, EntryInput, Ledger, Period } from './ledger.ts'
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
import type { Limit, LimitInput, Schedule, ScheduleInput } from './planning.ts'

interface Meta {
  id: 'ledger'
  currency: string | null
  revision: number
}

const databaseName = `personal-ledger:${window.location.pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '')}`
const storeNames = ['meta', 'categories', 'entries', 'schedules', 'limits']
const defaultMeta: Meta = { id: 'ledger', currency: null, revision: 0 }
let connection: Promise<IDBDatabase> | undefined

export class StaleLedgerError extends Error {
  constructor() {
    super('The ledger changed in another tab. Review the refreshed data and try again.')
  }
}

function openDatabase(): Promise<IDBDatabase> {
  if (connection) return connection
  connection = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 2)
    let blocked = false
    request.onupgradeneeded = (event) => {
      const db = request.result
      if (event.oldVersion === 0) {
        db.createObjectStore('meta', { keyPath: 'id' })
        db.createObjectStore('categories', { keyPath: 'id' })
        db.createObjectStore('entries', { keyPath: 'id' }).createIndex('date', 'date')
      }
      db.createObjectStore('schedules', { keyPath: 'id' })
      db.createObjectStore('limits', { keyPath: 'id' })
      request.transaction
        ?.objectStore('entries')
        .createIndex('occurrence', 'occurrenceKey', { unique: true })
    }
    request.onblocked = () => {
      blocked = true
      reject(new Error('Another tab is blocking the ledger. Close it and retry.'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      if (blocked) {
        db.close()
        return
      }
      db.onversionchange = () => {
        db.close()
        connection = undefined
      }
      db.onclose = () => {
        connection = undefined
      }
      resolve(db)
    }
  }).catch((error: unknown) => {
    connection = undefined
    throw error
  })
  return connection
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function inTransaction<T>(
  mode: IDBTransactionMode,
  operation: (transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const transaction = (await openDatabase()).transaction(storeNames, mode)
  const complete = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('The storage operation was canceled.'))
  })
  const pending = operation(transaction).catch((error: unknown) => {
    try {
      transaction.abort()
    } catch {
      /* A failed request can already have aborted the transaction. */
    }
    throw error
  })
  const [value] = await Promise.all([pending, complete])
  return value
}

async function getMeta(transaction: IDBTransaction): Promise<Meta> {
  return (await result<Meta | undefined>(transaction.objectStore('meta').get('ledger'))) ?? defaultMeta
}

export async function readLedger(): Promise<Ledger> {
  return inTransaction('readonly', async (transaction) => {
    const [meta, categories, entries, schedules, limits] = await Promise.all([
      getMeta(transaction),
      result<Category[]>(transaction.objectStore('categories').getAll()),
      result<Entry[]>(transaction.objectStore('entries').index('date').getAll()),
      result<Schedule[]>(transaction.objectStore('schedules').getAll()),
      result<Limit[]>(transaction.objectStore('limits').getAll()),
    ])
    entries.sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.createdAt.localeCompare(a.createdAt) ||
        a.id.localeCompare(b.id),
    )
    categories.sort((a, b) => a.name.localeCompare(b.name))
    schedules.sort((a, b) => a.name.localeCompare(b.name))
    return { currency: meta.currency, revision: meta.revision, entries, categories, schedules, limits }
  })
}

async function changeLedger(
  revision: number,
  operation: (transaction: IDBTransaction, meta: Meta) => Promise<Meta['currency'] | void>,
) {
  await inTransaction('readwrite', async (transaction) => {
    const meta = await getMeta(transaction)
    if (meta.revision !== revision) throw new StaleLedgerError()
    const currency = await operation(transaction, meta)
    transaction.objectStore('meta').put({
      ...meta,
      currency: currency === undefined ? meta.currency : currency,
      revision: revision + 1,
    })
  })
}

export function setCurrency(currency: string, revision: number) {
  return changeLedger(revision, async (transaction, meta) => {
    if (!currencies.includes(currency)) throw new Error('Choose a supported currency.')
    const counts = await Promise.all(
      ['entries', 'schedules', 'limits'].map((store) => result(transaction.objectStore(store).count())),
    )
    if (counts.some(Boolean))
      throw new Error('Currency is locked while the ledger has transactions or budget plans.')
    if (!meta.currency) {
      for (const category of starterCategories()) transaction.objectStore('categories').add(category)
    }
    return currency
  })
}

export function saveEntry(
  input: EntryInput,
  revision: number,
  { id, repeatMonthly = false }: { id?: string; repeatMonthly?: boolean } = {},
) {
  return changeLedger(revision, async (transaction, meta) => {
    if (!meta.currency) throw new Error('Choose a ledger currency first.')
    const entries = transaction.objectStore('entries')
    const [categories, existing, count] = await Promise.all([
      result<Category[]>(transaction.objectStore('categories').getAll()),
      id ? result<Entry | undefined>(entries.get(id)) : undefined,
      id ? undefined : result(entries.count()),
    ])
    if (id && !existing) throw new Error('This transaction has already been deleted.')
    if (input.kind === 'refund' && existing?.kind !== 'refund')
      throw new Error('Choose income or expense.')
    if (existing?.occurrenceKey && input.kind !== existing.kind)
      throw new Error('The type of a linked transaction is fixed.')
    if (count !== undefined && count >= maxEntries)
      throw new Error('The ledger has reached its transaction limit.')
    validateEntry(input, categories, existing?.categoryId)
    const now = new Date().toISOString()
    let occurrenceKey = existing?.occurrenceKey
    if (repeatMonthly && !existing && input.kind !== 'refund') {
      const schedules = transaction.objectStore('schedules')
      if ((await result(schedules.count())) >= maxSchedules)
        throw new Error('The ledger has reached its planned item limit.')
      const name =
        input.description ||
        categories.find(({ id: categoryId }) => categoryId === input.categoryId)!.name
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
      schedules.add(schedule)
      occurrenceKey = `${schedule.id}:${input.date.slice(0, 7)}`
    }
    entries.put({
      ...input,
      id: existing?.id ?? crypto.randomUUID(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      ...(occurrenceKey ? { occurrenceKey } : {}),
    })
  })
}

export function deleteEntry(id: string, revision: number) {
  return changeLedger(revision, async (transaction) => {
    await result(transaction.objectStore('entries').delete(id))
  })
}

export function saveSchedule(input: ScheduleInput, revision: number, id?: string) {
  return changeLedger(revision, async (transaction, meta) => {
    if (!meta.currency) throw new Error('Choose a ledger currency first.')
    const store = transaction.objectStore('schedules')
    const [categories, existing, entries, count] = await Promise.all([
      result<Category[]>(transaction.objectStore('categories').getAll()),
      id ? result<Schedule | undefined>(store.get(id)) : undefined,
      id ? result<Entry[]>(transaction.objectStore('entries').getAll()) : [],
      id ? 0 : result(store.count()),
    ])
    if (id && !existing) throw new Error('This planned item is no longer available.')
    if (count >= maxSchedules) throw new Error('The ledger has reached its planned item limit.')
    validateSchedule(input, categories, existing?.categoryId)
    if (existing) {
      if (input.kind !== existing.kind) throw new Error('The type of an existing plan is fixed.')
      const posted = entries.filter(({ occurrenceKey }) => occurrenceKey?.startsWith(`${existing.id}:`))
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
    store.put({
      ...input,
      id: id ?? crypto.randomUUID(),
      ...(existing?.skippedMonths ? { skippedMonths: existing.skippedMonths } : {}),
    })
  })
}

export function deleteSchedule(id: string, revision: number) {
  return changeLedger(revision, async (transaction) => {
    const entries = await result<Entry[]>(transaction.objectStore('entries').getAll())
    if (entries.some(({ occurrenceKey }) => occurrenceKey?.startsWith(`${id}:`))) {
      throw new Error('This plan has recorded transactions. Set a final month to end it.')
    }
    transaction.objectStore('schedules').delete(id)
  })
}

export function saveLimit(limit: LimitInput, revision: number) {
  return changeLedger(revision, async (transaction, meta) => {
    if (!meta.currency) throw new Error('Choose a ledger currency first.')
    const store = transaction.objectStore('limits')
    const id = limitId(limit)
    const [categories, limits] = await Promise.all([
      result<Category[]>(transaction.objectStore('categories').getAll()),
      result<Limit[]>(store.getAll()),
    ])
    validateLimit(
      limit,
      categories,
      limits.some(({ categoryId }) => categoryId === limit.categoryId),
    )
    if (limits.length >= maxLimits && !limits.some((previous) => previous.id === id))
      throw new Error('The ledger has reached its budget limit count.')
    store.put({ ...limit, id })
  })
}

export function deleteLimit(id: string, revision: number) {
  return changeLedger(revision, async (transaction) => {
    await result(transaction.objectStore('limits').delete(id))
  })
}

export function recordPlanned(period: Period, keys: string[], revision: number, matchId?: string) {
  return changeLedger(revision, async (transaction, meta) => {
    if (!meta.currency) throw new Error('Choose a ledger currency first.')
    const store = transaction.objectStore('entries')
    const [existing, schedules] = await Promise.all([
      result<Entry[]>(store.getAll()),
      result<Schedule[]>(transaction.objectStore('schedules').getAll()),
    ])
    const requested = new Set(keys)
    const today = calendarDate()
    const due = listOccurrences(schedules, existing, period).filter(
      ({ key, date, entry, skipped }) => requested.has(key) && date <= today && !entry && !skipped,
    )
    if (!due.length || due.length !== requested.size)
      throw new Error('Some planned items changed. Review the updated list before recording them.')
    const now = new Date().toISOString()
    const findMatches = indexUnlinkedEntries(existing)
    if (matchId) {
      const match = due.length === 1 && findMatches(due[0]).find(({ id }) => id === matchId)
      if (!match) throw new Error('The matching transaction is no longer available.')
      store.put({ ...match, occurrenceKey: due[0].key, updatedAt: now })
      return
    }
    if (existing.length + due.length > maxEntries)
      throw new Error('The ledger has reached its transaction limit.')
    for (const occurrence of due) {
      if (looksRecorded(occurrence, findMatches(occurrence))) {
        throw new Error(
          'A similar transaction already exists. Review the suggested match before recording the item.',
        )
      }
      store.add({
        ...toEntryInput(occurrence.schedule, occurrence.date),
        id: crypto.randomUUID(),
        occurrenceKey: occurrence.key,
        createdAt: now,
        updatedAt: now,
      })
    }
  })
}

export function setOccurrenceSkipped(period: Period, key: string, skip: boolean, revision: number) {
  return changeLedger(revision, async (transaction) => {
    const store = transaction.objectStore('schedules')
    const [schedule, entry] = await Promise.all([
      result<Schedule | undefined>(store.get(key.split(':')[0])),
      result<Entry | undefined>(transaction.objectStore('entries').index('occurrence').get(key)),
    ])
    const occurrence =
      schedule && listOccurrences([schedule], [], period).find((item) => item.key === key)
    if (!occurrence || entry) throw new Error('Only an unrecorded planned item can be skipped.')
    const month = occurrence.date.slice(0, 7)
    const skipMonths = new Set(occurrence.schedule.skippedMonths)
    if (skip) skipMonths.add(month)
    else skipMonths.delete(month)
    store.put({ ...occurrence.schedule, skippedMonths: [...skipMonths].sort() })
  })
}

export function saveCategory(name: string, kind: CategoryKind, revision: number, id?: string) {
  return changeLedger(revision, async (transaction, meta) => {
    if (!meta.currency) throw new Error('Choose a ledger currency first.')
    const store = transaction.objectStore('categories')
    const categories = await result<Category[]>(store.getAll())
    const existing = categories.find((category) => category.id === id)
    if (id && !existing) throw new Error('This category is no longer available.')
    if (!id && categories.length >= maxCategories)
      throw new Error('The ledger has reached its category limit.')
    const categoryKind = existing?.kind ?? kind
    store.put({
      id: id ?? crypto.randomUUID(),
      name: validateCategory(name, categoryKind, categories, id),
      kind: categoryKind,
      archived: existing?.archived ?? false,
    })
  })
}

export function archiveCategory(id: string, archived: boolean, revision: number) {
  return changeLedger(revision, async (transaction) => {
    const store = transaction.objectStore('categories')
    const existing = await result<Category | undefined>(store.get(id))
    if (!existing) throw new Error('This category is no longer available.')
    store.put({ ...existing, archived })
  })
}

export async function exportBackup(): Promise<Backup> {
  const snapshot = await readLedger()
  if (!snapshot.currency) throw new Error('Choose a currency before creating a backup.')
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    currency: snapshot.currency,
    entries: snapshot.entries,
    categories: snapshot.categories,
    schedules: snapshot.schedules,
    limits: snapshot.limits,
  }
}

export function restoreBackup(backup: Backup, revision: number) {
  return changeLedger(revision, async (transaction) => {
    const entries = transaction.objectStore('entries')
    const categories = transaction.objectStore('categories')
    const schedules = transaction.objectStore('schedules')
    const limits = transaction.objectStore('limits')
    entries.clear()
    categories.clear()
    schedules.clear()
    limits.clear()
    for (const entry of backup.entries) entries.add(entry)
    for (const category of backup.categories) categories.add(category)
    for (const schedule of backup.schedules) schedules.add(schedule)
    for (const limit of backup.limits) limits.add(limit)
    return backup.currency
  })
}

export function resetLedger(revision: number) {
  return changeLedger(revision, async (transaction) => {
    transaction.objectStore('entries').clear()
    transaction.objectStore('categories').clear()
    transaction.objectStore('schedules').clear()
    transaction.objectStore('limits').clear()
    return null
  })
}
