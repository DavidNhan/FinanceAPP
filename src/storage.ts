import { currencies } from './currency.ts'
import { maxCategories, maxEntries, starterCategories, validateCategory, validateEntry } from './ledger.ts'
import type { Backup, Category, CategoryKind, Entry, EntryInput, Ledger } from './ledger.ts'

interface Meta {
  id: 'ledger'
  currency: string | null
  revision: number
}

const databaseName = `personal-ledger:${window.location.pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '')}`
const storeNames = ['meta', 'categories', 'entries']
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
    const request = indexedDB.open(databaseName, 1)
    let blocked = false
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('meta', { keyPath: 'id' })
      db.createObjectStore('categories', { keyPath: 'id' })
      db.createObjectStore('entries', { keyPath: 'id' }).createIndex('date', 'date')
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
    const [meta, categories, entries] = await Promise.all([
      getMeta(transaction),
      result<Category[]>(transaction.objectStore('categories').getAll()),
      result<Entry[]>(transaction.objectStore('entries').index('date').getAll()),
    ])
    entries.sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.createdAt.localeCompare(a.createdAt) ||
        a.id.localeCompare(b.id),
    )
    categories.sort((a, b) => a.name.localeCompare(b.name))
    return { currency: meta.currency, revision: meta.revision, entries, categories }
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
    transaction
      .objectStore('meta')
      .put({
        ...meta,
        currency: currency === undefined ? meta.currency : currency,
        revision: revision + 1,
      })
  })
}

export function setCurrency(currency: string, revision: number) {
  return changeLedger(revision, async (transaction, meta) => {
    if (!currencies.includes(currency)) throw new Error('Choose a supported currency.')
    if (await result(transaction.objectStore('entries').count()))
      throw new Error('Currency is locked while the ledger has transactions.')
    if (!meta.currency) {
      for (const category of starterCategories()) transaction.objectStore('categories').add(category)
    }
    return currency
  })
}

export function saveEntry(input: EntryInput, revision: number, id?: string) {
  return changeLedger(revision, async (transaction, meta) => {
    if (!meta.currency) throw new Error('Choose a ledger currency first.')
    const entries = transaction.objectStore('entries')
    const [categories, existing, count] = await Promise.all([
      result<Category[]>(transaction.objectStore('categories').getAll()),
      id ? result<Entry | undefined>(entries.get(id)) : undefined,
      id ? undefined : result(entries.count()),
    ])
    if (id && !existing) throw new Error('This transaction has already been deleted.')
    if (count !== undefined && count >= maxEntries)
      throw new Error('The ledger has reached its transaction limit.')
    validateEntry(input, categories, existing?.categoryId)
    const now = new Date().toISOString()
    entries.put({
      ...input,
      id: existing?.id ?? crypto.randomUUID(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    })
  })
}

export function deleteEntry(id: string, revision: number) {
  return changeLedger(revision, async (transaction) => {
    await result(transaction.objectStore('entries').delete(id))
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
    version: 1,
    exportedAt: new Date().toISOString(),
    currency: snapshot.currency,
    entries: snapshot.entries,
    categories: snapshot.categories,
  }
}

export function restoreBackup(backup: Backup, revision: number) {
  return changeLedger(revision, async (transaction) => {
    const entries = transaction.objectStore('entries')
    const categories = transaction.objectStore('categories')
    entries.clear()
    categories.clear()
    for (const entry of backup.entries) entries.add(entry)
    for (const category of backup.categories) categories.add(category)
    return backup.currency
  })
}

export function resetLedger(revision: number) {
  return changeLedger(revision, async (transaction) => {
    transaction.objectStore('entries').clear()
    transaction.objectStore('categories').clear()
    return null
  })
}
