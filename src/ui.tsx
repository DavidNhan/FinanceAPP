import { t } from './i18n.ts'
import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { currencies } from './currency.ts'
import { formatDate, formatMoney, kindNames } from './ledger.ts'
import type { Category, Entry } from './ledger.ts'

import { locale } from './i18n.ts'
export { locale } from './i18n.ts'

export function errorMessage(error: unknown) {
  if (error instanceof DOMException && error.name === 'QuotaExceededError')
    return t("Browser storage is full. Export a backup before freeing space.")
  if (error instanceof DOMException && error.name === 'SecurityError')
    return t("This browser blocked local storage. Allow site storage and try again.")
  return error instanceof Error ? t(error.message) : t("The operation failed. Please try again.")
}

export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-heading">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" aria-label={t("Close dialog")} onClick={close}>
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

const currencyNames = new Intl.DisplayNames([locale], { type: 'currency' })
const commonCurrencies = ['CHF', 'EUR', 'USD', 'GBP', 'CAD', 'AUD', 'JPY']

export function CurrencySelect({
  value,
  onChange,
  disabled = false,
}: {
  value: string
  onChange: (currency: string) => void
  disabled?: boolean
}) {
  function option(currency: string) {
    return (
      <option key={currency} value={currency}>
        {currency} · {currencyNames.of(currency)}
      </option>
    )
  }
  return (
    <label>{t("Ledger currency")} <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        disabled={disabled}
      >
        <option value="">{t("Choose a currency")}</option>
        <optgroup label={t("Common currencies")}>{commonCurrencies.map(option)}</optgroup>
        <optgroup label={t("Other supported currencies")}>
          {currencies.filter((currency) => !commonCurrencies.includes(currency)).map(option)}
        </optgroup>
      </select>
    </label>
  )
}

export function EntryTable({
  entries,
  categories,
  currency,
  edit,
}: {
  entries: Entry[]
  categories: Category[]
  currency: string
  edit: (entry: Entry) => void
}) {
  const names = new Map(categories.map(({ id, name }) => [id, name]))
  return (
    <div className="table-scroll">
      <table className="entry-table">
        <thead>
          <tr>
            <th scope="col">{t("Transaction")}</th>
            <th scope="col">{t("Date")}</th>
            <th scope="col">{t("Type")}</th>
            <th scope="col" className="numeric">{t("Amount")} </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const category = names.get(entry.categoryId) ?? t("Uncategorized")
            const date = formatDate(entry.date, locale)
            const amount = BigInt(entry.amountMinor) * (entry.kind === 'expense' ? -1n : 1n)
            return (
              <tr key={entry.id}>
                <th scope="row">
                  <button type="button" className="text-button entry-name" onClick={() => edit(entry)}>
                    {entry.description || category}
                  </button>
                  <small>
                    {entry.description && category}
                    <span className="entry-date">
                      {entry.description ? ' · ' : ''}
                      {date}
                    </span>
                  </small>
                </th>
                <td>{date}</td>
                <td>
                  <span className={`type-label ${entry.kind}`}>{t(kindNames[entry.kind])}</span>
                </td>
                <td className={`numeric ${entry.kind === 'expense' ? 'expense-text' : 'positive-text'}`}>
                  {amount > 0n ? '+' : ''}
                  {formatMoney(amount, currency, locale)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
