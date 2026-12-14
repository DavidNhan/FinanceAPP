import { t } from './i18n.ts'
import { useState } from 'react'
import { ReceiptText, Search, Trash2 } from 'lucide-react'
import {
  amountForInput,
  categoryKind,
  kindNames,
  parseAmountToMinor,
  transactionKinds,
} from './ledger.ts'
import type { Entry, Kind, Ledger, TransactionKind } from './ledger.ts'
import { deleteEntry, saveEntry } from './storage.ts'
import { emptyFilters } from './Dashboard.tsx'
import type { TransactionFilters } from './Dashboard.tsx'
import { EntryTable, errorMessage, locale, Modal } from './ui.tsx'

export type RunChange = (operation: () => Promise<void>, success: string) => Promise<void>

export function TransactionList({
  ledger,
  filters,
  changeFilters,
  edit,
}: {
  ledger: Ledger & { currency: string }
  filters: TransactionFilters
  changeFilters: (filters: TransactionFilters) => void
  edit: (entry: Entry) => void
}) {
  const [page, setPage] = useState(0)
  const names = new Map(ledger.categories.map(({ id, name }) => [id, name]))
  const query = filters.search.trim().toLocaleLowerCase(locale)
  const matching = ledger.entries.filter(
    (entry) =>
      (!filters.kind || entry.kind === filters.kind) &&
      (!filters.category || entry.categoryId === filters.category) &&
      (!filters.start || entry.date >= filters.start) &&
      (!filters.end || entry.date <= filters.end) &&
      (!query ||
        [entry.description, entry.note, names.get(entry.categoryId) ?? ''].some((text) =>
          text.toLocaleLowerCase(locale).includes(query),
        )),
  )
  const pageSize = 25
  const currentPage = Math.min(page, Math.max(0, Math.ceil(matching.length / pageSize) - 1))
  const visible = matching.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
  const dateError = filters.start && filters.end && filters.start > filters.end

  function update(key: keyof TransactionFilters, value: string) {
    setPage(0)
    changeFilters({ ...filters, [key]: value })
  }

  return (
    <>
      <div className="page-title">
        <div>
          <h1>{t("Transactions")}</h1>
          <p>{t("Browse and edit the entries in your ledger.")}</p>
        </div>
      </div>
      <section className="surface transaction-panel" aria-label={t("Transaction ledger")}>
        <div className="filters">
          <label className="search-label">{t("Search")} <span className="search-input">
              <Search size={17} />
              <input
                type="search"
                placeholder={t("Description, note, category")}
                value={filters.search}
                onChange={(event) => update('search', event.target.value)}
              />
            </span>
          </label>
          <label>{t("Type")} <select value={filters.kind} onChange={(event) => update('kind', event.target.value)}>
              <option value="">{t("All types")}</option>
              {Object.entries(transactionKinds).map(([kind, label]) => (
                <option key={kind} value={kind}>
                  {t(label)}
                </option>
              ))}
            </select>
          </label>
          <label>{t("Category")} <select
              value={filters.category}
              onChange={(event) => update('category', event.target.value)}
            >
              <option value="">{t("All categories")}</option>
              {ledger.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.archived ? t(" (archived)") : ''}
                </option>
              ))}
            </select>
          </label>
          <label>{t("From")} <input
              type="date"
              value={filters.start}
              onChange={(event) => update('start', event.target.value)}
            />
          </label>
          <label>{t("Through")} <input
              type="date"
              value={filters.end}
              onChange={(event) => update('end', event.target.value)}
            />
          </label>
        </div>
        {dateError && (
          <p className="field-error filter-error" role="alert">{t("The end date must be on or after the start date.")} </p>
        )}
        <div className="results-line">
          <span>
            {matching.length} {matching.length === 1 ? 'transaction' : 'transactions'}
          </span>
          <button
            className="text-button"
            type="button"
            disabled={!Object.values(filters).some(Boolean)}
            onClick={() => {
              setPage(0)
              changeFilters(emptyFilters)
            }}
          >{t("Clear filters")} </button>
        </div>
        {visible.length > 0 ? (
          <EntryTable
            entries={visible}
            categories={ledger.categories}
            currency={ledger.currency}
            edit={edit}
          />
        ) : (
          <div className="empty">
            <span className="empty-icon">
              <ReceiptText size={23} />
            </span>
            <strong>{ledger.entries.length ? t("No matching transactions") : t("No transactions yet")}</strong>
            {ledger.entries.length > 0 && <p>{t("Change the filters to find other entries.")}</p>}
          </div>
        )}
        {matching.length > pageSize && (
          <div className="pagination">
            <span>
              {currentPage * pageSize + 1}–{Math.min((currentPage + 1) * pageSize, matching.length)} {t("of")}{' '}
              {matching.length}
            </span>
            <button
              className="button"
              type="button"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >{t("Previous")} </button>
            <button
              className="button"
              type="button"
              disabled={(currentPage + 1) * pageSize >= matching.length}
              onClick={() => setPage(currentPage + 1)}
            >{t("Next")} </button>
          </div>
        )}
      </section>
    </>
  )
}

export function TransactionEditor({
  ledger,
  existing,
  type,
  initialDate,
  close,
  run,
}: {
  ledger: Ledger & { currency: string }
  existing: Entry | null
  type: TransactionKind
  initialDate: string
  close: () => void
  run: RunChange
}) {
  const [revision, setRevision] = useState(ledger.revision)
  const [openingCurrency] = useState(ledger.currency)
  const [kind, setKind] = useState<Kind>(existing?.kind ?? type)
  const [repeatMonthly, setRepeatMonthly] = useState(false)
  const [date, setDate] = useState(existing?.date ?? initialDate)
  const [amount, setAmount] = useState(
    existing ? amountForInput(existing.amountMinor, ledger.currency, locale) : '',
  )
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [error, setError] = useState('')
  const [amountError, setAmountError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const categories = ledger.categories.filter(
    (category) =>
      category.kind === categoryKind(kind) &&
      (!category.archived || category.id === existing?.categoryId),
  )
  const selectedId = categories.some((category) => category.id === categoryId) ? categoryId : ''
  const currencyChanged = openingCurrency !== ledger.currency
  const latest = existing && ledger.entries.find((entry) => entry.id === existing.id)

  async function finish(operation: () => Promise<void>, success: string) {
    setError('')
    setBusy(true)
    try {
      await run(operation, success)
      close()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={existing ? t("Edit transaction") : t(type === 'income' ? 'Add income' : 'Add expense')}
      close={() => {
        if (!busy) close()
      }}
    >
      <form
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault()
          if (revision !== ledger.revision || currencyChanged) return
          let amountMinor: number
          try {
            amountMinor = parseAmountToMinor(amount, ledger.currency, locale)
          } catch (failure) {
            setAmountError(errorMessage(failure))
            return
          }
          void finish(
            () =>
              saveEntry(
                {
                  kind,
                  date,
                  amountMinor,
                  categoryId: selectedId,
                  description: description.trim(),
                  note: note.trim(),
                },
                revision,
                { id: existing?.id, repeatMonthly },
              ),
            existing
              ? t("Transaction updated.")
              : repeatMonthly
                ? t("Transaction added and monthly plan created.")
                : t("Transaction added."),
          )
        }}
      >
        {existing &&
          (existing.occurrenceKey || existing.kind === 'refund' ? (
            <p className="inline-note">
              {t(kindNames[kind])}
              {existing.occurrenceKey && t(" · Linked to a planned item")}
            </p>
          ) : (
            <label>{t("Type")} <select value={kind} onChange={(event) => setKind(event.target.value as TransactionKind)}>
                {Object.entries(transactionKinds).map(([value, label]) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        <div className="form-grid">
          <label>{t("Date")} <input
              type="date"
              required
              min="0001-01-01"
              max="9999-12-31"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          <div>
            <label>{t("Amount (")}{openingCurrency})
              <input
                type="text"
                inputMode="decimal"
                required
                maxLength={24}
                value={amount}
                aria-invalid={Boolean(amountError)}
                aria-describedby={amountError ? 'amount-error' : undefined}
                onChange={(event) => {
                  setAmount(event.target.value)
                  setAmountError('')
                }}
                placeholder={amountForInput(0, openingCurrency, locale)}
              />
            </label>
            {amountError && (
              <span id="amount-error" className="field-error" role="alert">
                {amountError}
              </span>
            )}
          </div>
        </div>
        <label>{t("Category")} <select required value={selectedId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">{t("Choose a category")}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
                {category.archived ? t(" (archived)") : ''}
              </option>
            ))}
          </select>
        </label>
        {categories.length === 0 && (
          <p className="inline-note">{t("Add or reactivate a matching category from Categories.")}</p>
        )}
        <label>{t("Description")} <span className="optional">{t("(optional)")}</span>
          <input
            type="text"
            maxLength={100}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <label>{t("Note")} <span className="optional">{t("(optional)")}</span>
          <textarea
            maxLength={500}
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        {!existing && (
          <label className="check-field">
            <input
              type="checkbox"
              checked={repeatMonthly}
              onChange={(event) => setRepeatMonthly(event.target.checked)}
            />
            <span>{t("Repeat monthly")}<small>{t("Record this transaction and add it to future budgets.")}</small>
            </span>
          </label>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {currencyChanged && (
          <p className="field-error" role="alert">{t("The ledger currency changed. Reopen the form to enter amounts in")} {ledger.currency}.
          </p>
        )}
        {revision !== ledger.revision && !currencyChanged && (
          <div className="confirmation" role="status">
            <p>
              {existing && !latest
                ? t("This transaction was removed in another tab.")
                : t("The ledger changed. Your draft is still here.")}
            </p>
            {latest && latest.updatedAt !== existing?.updatedAt && (
              <p>{t("Current saved entry ·")} {latest.description || t(kindNames[latest.kind])} · {latest.date} ·{' '}
                {amountForInput(latest.amountMinor, ledger.currency, locale)} {ledger.currency}
              </p>
            )}
            {(!existing || latest) && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  setRevision(ledger.revision)
                  setError('')
                  setConfirmDelete(false)
                }}
              >{t("Continue with draft")} </button>
            )}
          </div>
        )}
        {confirmDelete && (
          <div className="confirmation danger" role="group" aria-label={t("Confirm transaction deletion")}>
            <p>{t("Delete this transaction and remove it from your reports?")}</p>
            <button
              type="button"
              className="button danger-button"
              disabled={busy || revision !== ledger.revision}
              onClick={() =>
                existing && void finish(() => deleteEntry(existing.id, revision), t("Transaction deleted."))
              }
            >{t("Confirm deletion")} </button>
          </div>
        )}
        <div className="form-actions">
          {existing && !confirmDelete && (
            <button
              type="button"
              className="text-button delete-action"
              disabled={busy || revision !== ledger.revision || currencyChanged}
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={16} />{t("Delete")} </button>
          )}
          <button type="button" className="button" onClick={close} disabled={busy}>{t("Cancel")} </button>
          <button
            className="button primary"
            disabled={busy || currencyChanged || revision !== ledger.revision}
          >
            {busy ? t("Saving…") : t("Save transaction")}
          </button>
        </div>
      </form>
    </Modal>
  )
}
