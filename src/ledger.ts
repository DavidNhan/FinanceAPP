import { currencies, currencyPrecision } from './currency.ts'

export type Kind = 'income' | 'expense' | 'refund'
export type CategoryKind = 'income' | 'spending'

export interface Category {
  id: string
  name: string
  kind: CategoryKind
  archived: boolean
}

export interface EntryInput {
  date: string
  kind: Kind
  amountMinor: number
  categoryId: string
  description: string
  note: string
}

export interface Entry extends EntryInput {
  id: string
  createdAt: string
  updatedAt: string
}

export interface Ledger {
  currency: string | null
  categories: Category[]
  entries: Entry[]
  revision: number
}

export interface Backup {
  version: 1
  exportedAt: string
  currency: string
  categories: Category[]
  entries: Entry[]
}

export interface Period {
  year: number
  month: number | null
}

export const kindNames: Record<Kind, string> = { income: 'Income', expense: 'Expense', refund: 'Refund' }
export const maxEntries = 20_000
export const maxCategories = 500
export const maxBackupBytes = 128 * 1024 * 1024

export function categoryKind(kind: Kind): CategoryKind {
  return kind === 'income' ? 'income' : 'spending'
}

export function starterCategories(): Category[] {
  const defaults: [string, CategoryKind][] = [
    ['Salary', 'income'],
    ['Freelance', 'income'],
    ['Other income', 'income'],
    ['Groceries', 'spending'],
    ['Housing', 'spending'],
    ['Transport', 'spending'],
    ['Dining', 'spending'],
    ['Shopping', 'spending'],
    ['Health', 'spending'],
    ['Bills', 'spending'],
    ['Entertainment', 'spending'],
    ['Other spending', 'spending'],
  ]
  return defaults.map(([name, kind]) => ({ id: crypto.randomUUID(), name, kind, archived: false }))
}

export function calendarDate(date = new Date()): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}-${String(date.getDate()).padStart(2, '0')}`
}

export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000'))
    return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

export function formatDate(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    calendar: 'gregory',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))
}

export function getPeriodRange({ year, month }: Period) {
  const start = `${String(year).padStart(4, '0')}-${String(month ?? 1).padStart(2, '0')}-01`
  const end =
    month !== null && month < 12
      ? `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-01`
      : year < 9999
        ? `${String(year + 1).padStart(4, '0')}-01-01`
        : '9999-12-32'
  return { start, end }
}

export function shiftPeriod(period: Period, offset: number): Period {
  if (period.month === null)
    return { year: Math.max(1, Math.min(9999, period.year + offset)), month: null }
  const monthIndex = Math.max(12, Math.min(119999, period.year * 12 + period.month - 1 + offset))
  return { year: Math.floor(monthIndex / 12), month: (monthIndex % 12) + 1 }
}

function decimalSeparator(locale: string): string {
  return (
    new Intl.NumberFormat(locale).formatToParts(1.1).find((part) => part.type === 'decimal')?.value ??
    '.'
  )
}

export function parseAmountToMinor(input: string, currency: string, locale: string): number {
  const digits = new Intl.NumberFormat(locale, { useGrouping: false })
  let normalized = input.trim()
  for (let digit = 0; digit < 10; digit++)
    normalized = normalized.replaceAll(digits.format(digit), String(digit))
  const precision = currencyPrecision(currency)
  const [major, fraction, ...extra] = normalized.split(decimalSeparator(locale))
  if (
    extra.length ||
    !/^\d{1,16}$/.test(major) ||
    (fraction !== undefined && (!/^\d+$/.test(fraction) || fraction.length > precision))
  ) {
    throw new Error(
      precision
        ? `Use a positive amount with up to ${precision} decimal places and no grouping separators.`
        : 'Use a positive whole amount with no grouping separators.',
    )
  }
  const minor = Number(major + (fraction ?? '').padEnd(precision, '0'))
  if (!Number.isSafeInteger(minor) || minor <= 0)
    throw new Error('Enter a positive amount within the supported range.')
  return minor
}

export function formatMoney(value: bigint, currency: string, locale: string): string {
  const precision = currencyPrecision(currency)
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  })
  const scale = 10n ** BigInt(precision)
  const major = value / scale
  const remainder = (value < 0n ? -value : value) % scale
  const fraction = new Intl.NumberFormat(locale, {
    useGrouping: false,
    minimumIntegerDigits: Math.max(1, precision),
  }).format(remainder)
  return formatter
    .formatToParts(major === 0n && value < 0n ? -0 : major)
    .map((part) => (part.type === 'fraction' ? fraction : part.value))
    .join('')
}

export function amountForInput(value: number, currency: string, locale: string): string {
  const precision = currencyPrecision(currency)
  if (!precision) return String(value)
  const digits = String(value).padStart(precision + 1, '0')
  return `${digits.slice(0, -precision)}${decimalSeparator(locale)}${digits.slice(-precision)}`
}

export function validateEntry(input: EntryInput, categories: Category[], archivedId?: string) {
  if (!validDate(input.date)) throw new Error('Enter a valid transaction date.')
  if (!Object.hasOwn(kindNames, input.kind)) throw new Error('Choose a transaction type.')
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0)
    throw new Error('Enter a valid positive amount.')
  const category = categories.find(({ id }) => id === input.categoryId)
  if (
    !category ||
    category.kind !== categoryKind(input.kind) ||
    (category.archived && category.id !== archivedId)
  ) {
    throw new Error('Choose an available category for this transaction type.')
  }
  if (typeof input.description !== 'string' || input.description.length > 100)
    throw new Error('Use 100 characters or fewer for the description.')
  if (typeof input.note !== 'string' || input.note.length > 500)
    throw new Error('Use 500 characters or fewer for the note.')
}

export function validateCategory(
  name: string,
  kind: CategoryKind,
  categories: Category[],
  id?: string,
): string {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > 50)
    throw new Error('Use between 1 and 50 characters for the category name.')
  if (kind !== 'income' && kind !== 'spending') throw new Error('Choose a category type.')
  if (
    categories.some(
      (category) =>
        category.id !== id &&
        category.kind === kind &&
        category.name.toLowerCase() === trimmed.toLowerCase(),
    )
  ) {
    throw new Error('A category with that name already exists for this type.')
  }
  return trimmed
}

export function summarize(entries: Entry[]) {
  let income = 0n
  let expenses = 0n
  let refunds = 0n
  for (const entry of entries) {
    const amount = BigInt(entry.amountMinor)
    if (entry.kind === 'income') income += amount
    if (entry.kind === 'expense') expenses += amount
    if (entry.kind === 'refund') refunds += amount
  }
  const spending = expenses - refunds
  return { income, expenses, refunds, spending, net: income - spending }
}

export function breakdownByCategory(entries: Entry[], categories: Category[]) {
  const groups = new Map<string, Entry[]>()
  for (const entry of entries) {
    if (!groups.has(entry.categoryId)) groups.set(entry.categoryId, [])
    groups.get(entry.categoryId)?.push(entry)
  }
  return categories
    .flatMap((category) => {
      const group = groups.get(category.id)
      return group ? [{ category, ...summarize(group) }] : []
    })
    .sort((a, b) =>
      a.spending > b.spending
        ? -1
        : a.spending < b.spending
          ? 1
          : a.category.name.localeCompare(b.category.name),
    )
}

export function yearBreakdown(entries: Entry[], year: number) {
  const groups: Entry[][] = Array.from({ length: 12 }, () => [])
  const { start, end } = getPeriodRange({ year, month: null })
  for (const entry of entries) {
    if (entry.date >= start && entry.date < end) groups[Number(entry.date.slice(5, 7)) - 1].push(entry)
  }
  return groups.map(summarize)
}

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
  if (!isRecord(data) || data.version !== 1 || !isTimestamp(data.exportedAt))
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
    entryIds.add(entry.id)
    entries.push(entry)
  }
  return { version: 1, exportedAt: data.exportedAt, currency: data.currency, categories, entries }
}
