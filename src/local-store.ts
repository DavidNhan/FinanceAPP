import type { Category, Entry, Ledger } from './ledger.ts'
import type { Limit, Schedule } from './planning.ts'

const databaseName = `personal-ledger:${window.location.pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '')}`
const dataStores = ['categories', 'entries', 'schedules', 'limits'] as const
type RecordByStore = { categories: Category; entries: Entry; schedules: Schedule; limits: Limit }
let connection: Promise<IDBDatabase> | undefined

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
      if (event.oldVersion < 2) {
        db.createObjectStore('schedules', { keyPath: 'id' })
        db.createObjectStore('limits', { keyPath: 'id' })
        request.transaction
          ?.objectStore('entries')
          .createIndex('occurrence', 'occurrenceKey', { unique: true })
      }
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
  const transaction = (await openDatabase()).transaction(['meta', ...dataStores], mode)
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

async function readSnapshot(transaction: IDBTransaction): Promise<Ledger> {
  const [meta, categories, entries, schedules, limits] = await Promise.all([
    result<Pick<Ledger, 'currency' | 'revision'> | undefined>(
      transaction.objectStore('meta').get('ledger'),
    ),
    result<Category[]>(transaction.objectStore('categories').getAll()),
    result<Entry[]>(transaction.objectStore('entries').getAll()),
    result<Schedule[]>(transaction.objectStore('schedules').getAll()),
    result<Limit[]>(transaction.objectStore('limits').getAll()),
  ])
  return {
    currency: meta?.currency ?? null,
    revision: meta?.revision ?? 0,
    categories,
    entries,
    schedules,
    limits,
  }
}

export function readLocalLedger() {
  return inTransaction('readonly', readSnapshot)
}

function writeStore<K extends keyof RecordByStore>(
  transaction: IDBTransaction,
  name: K,
  before: RecordByStore[K][],
  after: RecordByStore[K][],
  replace: boolean,
) {
  const store = transaction.objectStore(name)
  if (replace) {
    store.clear()
    for (const value of after) store.add(value)
    return
  }
  const previous = new Map(before.map((value) => [value.id, value]))
  const retained = new Set(after.map(({ id }) => id))
  for (const id of previous.keys()) if (!retained.has(id)) store.delete(id)
  for (const value of after) if (previous.get(value.id) !== value) store.put(value)
}

export function changeLocalLedger(apply: (before: Ledger) => Ledger, replace: boolean) {
  return inTransaction('readwrite', async (transaction) => {
    const before = await readSnapshot(transaction)
    const after = apply(before)
    for (const store of dataStores) writeStore(transaction, store, before[store], after[store], replace)
    transaction
      .objectStore('meta')
      .put({ id: 'ledger', revision: after.revision, currency: after.currency })
  })
}
