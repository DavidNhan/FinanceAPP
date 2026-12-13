import { useState } from 'react'
import { CalendarDays, Check, Plus } from 'lucide-react'
import {
  amountForInput,
  calendarDate,
  categoryKind,
  formatDate,
  formatMoney,
  getPeriodRange,
  parseAmountToMinor,
  transactionKinds,
} from './ledger.ts'
import type { Entry, Ledger, Period, TransactionKind } from './ledger.ts'
import { frequencies, indexUnlinkedEntries, listOccurrences, looksRecorded } from './planning.ts'
import type { Frequency, Occurrence, Schedule } from './planning.ts'
import { deleteSchedule, recordPlanned, saveSchedule, setOccurrenceSkipped } from './storage.ts'
import type { RunChange } from './Transactions.tsx'
import { PeriodPicker } from './Dashboard.tsx'
import { errorMessage, locale, Modal } from './ui.tsx'

type ReadyLedger = Ledger & { currency: string }

function ScheduleEditor({
  ledger,
  schedule,
  type,
  firstDate,
  close,
  run,
}: {
  ledger: ReadyLedger
  schedule: Schedule | null
  type: TransactionKind
  firstDate: string
  close: () => void
  run: RunChange
}) {
  const kind = schedule?.kind ?? type
  const [name, setName] = useState(schedule?.name ?? '')
  const [amount, setAmount] = useState(
    schedule ? amountForInput(schedule.amountMinor, ledger.currency, locale) : '',
  )
  const [categoryId, setCategoryId] = useState(schedule?.categoryId ?? '')
  const [frequency, setFrequency] = useState<Frequency>(schedule?.frequency ?? 'monthly')
  const [starts, setStarts] = useState(schedule?.firstDate ?? firstDate)
  const [lastMonth, setLastMonth] = useState(schedule?.lastMonth ?? '')
  const [revision, setRevision] = useState(ledger.revision)
  const [currency] = useState(ledger.currency)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const hasEntries =
    schedule && ledger.entries.some(({ occurrenceKey }) => occurrenceKey?.startsWith(`${schedule.id}:`))
  const categories = ledger.categories.filter(
    (category) =>
      category.kind === categoryKind(kind) &&
      (!category.archived || category.id === schedule?.categoryId),
  )
  const category = categories.some(({ id }) => id === categoryId) ? categoryId : ''
  const stale = revision !== ledger.revision

  async function finish(operation: () => Promise<void>, message: string) {
    setBusy(true)
    setError('')
    try {
      await run(operation, message)
      close()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={schedule ? 'Edit planned item' : `Plan ${transactionKinds[kind].toLowerCase()}`}
      close={() => {
        if (!busy) close()
      }}
    >
      <form
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault()
          void finish(
            () =>
              saveSchedule(
                {
                  kind,
                  name: name.trim(),
                  amountMinor: parseAmountToMinor(amount, currency, locale),
                  categoryId: category,
                  frequency,
                  firstDate: starts,
                  lastMonth: frequency === 'once' ? null : lastMonth || null,
                },
                revision,
                schedule?.id,
              ),
            schedule ? 'Planned item updated.' : 'Planned item added.',
          )
        }}
      >
        <label>
          Name
          <input
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="form-grid">
          <label>
            Amount ({currency})
            <input
              required
              inputMode="decimal"
              maxLength={24}
              disabled={Boolean(hasEntries)}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </label>
          <label>
            Category
            <select
              required
              disabled={Boolean(hasEntries)}
              value={category}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="">Choose a category</option>
              {categories.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name}
                  {item.archived ? ' (archived)' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="form-grid">
          <label>
            Repeat
            <select
              disabled={Boolean(hasEntries)}
              value={frequency}
              onChange={(event) => setFrequency(event.target.value as Frequency)}
            >
              {Object.entries(frequencies).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            First date
            <input
              type="date"
              required
              min="0001-01-01"
              max="9999-12-31"
              disabled={Boolean(hasEntries)}
              value={starts}
              onChange={(event) => setStarts(event.target.value)}
            />
          </label>
        </div>
        {frequency !== 'once' && (
          <label>
            Final month <span className="optional">(optional)</span>
            <input
              type="month"
              placeholder="YYYY-MM"
              min={starts.slice(0, 7)}
              max="9999-12"
              value={lastMonth}
              onChange={(event) => setLastMonth(event.target.value)}
            />
          </label>
        )}
        {hasEntries && (
          <p className="inline-note">
            To change the terms, set a final month and create a new item for the following month.
          </p>
        )}
        {stale && (
          <div className="confirmation">
            <p>Your ledger changed. Review the draft before saving.</p>
            <button
              type="button"
              className="button"
              onClick={() => {
                setRevision(ledger.revision)
                setConfirmDelete(false)
                setError('')
              }}
            >
              Continue with draft
            </button>
          </div>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {currency !== ledger.currency && (
          <p className="field-error" role="alert">
            Reopen the form to use the ledger’s new currency.
          </p>
        )}
        {confirmDelete && schedule && (
          <div className="confirmation danger">
            <p>Remove this item from your budget plan?</p>
            <button
              type="button"
              className="button danger-button"
              disabled={busy || stale}
              onClick={() =>
                void finish(() => deleteSchedule(schedule.id, revision), 'Planned item removed.')
              }
            >
              Confirm removal
            </button>
          </div>
        )}
        <div className="form-actions">
          {schedule && !hasEntries && !confirmDelete && (
            <button
              type="button"
              className="text-button delete-action"
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
            >
              Remove
            </button>
          )}
          <button type="button" className="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="button primary" disabled={busy || stale || currency !== ledger.currency}>
            Save planned item
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function Planner({
  ledger,
  period,
  current,
  changePeriod,
  run,
  editEntry,
}: {
  ledger: ReadyLedger
  period: Period
  current: Period
  changePeriod: (period: Period) => void
  run: RunChange
  editEntry: (entry: Entry) => void
}) {
  const [editor, setEditor] = useState<{ schedule: Schedule | null; type: TransactionKind } | null>(null)
  const [match, setMatch] = useState<{
    occurrence: Occurrence
    options: Entry[]
    revision: number
  } | null>(null)
  const [selectedMatch, setSelectedMatch] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pageSize, setPageSize] = useState(24)
  const today = calendarDate()
  const selectedStart = getPeriodRange(period).start
  const selectedEnd = getPeriodRange(period).end
  const firstDate = today >= selectedStart && today < selectedEnd ? today : selectedStart
  const findMatches = indexUnlinkedEntries(ledger.entries)
  const occurrences = listOccurrences(ledger.schedules, ledger.entries, period).map((item) => {
    const options = !item.entry && !item.skipped && item.date <= today ? findMatches(item) : []
    return { item, options, needsReview: looksRecorded(item, options) }
  })
  const canRecord = occurrences.filter(
    ({ item, needsReview }) => !item.entry && !item.skipped && item.date <= today && !needsReview,
  )
  const categories = new Map(ledger.categories.map(({ id, name }) => [id, name]))

  async function record(keys: string[], revision: number, matchId?: string) {
    setBusy(true)
    setError('')
    try {
      await run(
        () => recordPlanned(period, keys, revision, matchId),
        matchId
          ? 'Transaction linked.'
          : `${keys.length} ${keys.length === 1 ? 'transaction' : 'transactions'} recorded.`,
      )
      setMatch(null)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function toggleSkip(item: Occurrence) {
    setBusy(true)
    setError('')
    try {
      await run(
        () => setOccurrenceSkipped(period, item.key, !item.skipped, ledger.revision),
        item.skipped ? 'Planned item included again.' : 'Planned item skipped for this month.',
      )
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-title">
        <div>
          <h1>Planned items</h1>
          <p>Set up salary, bills, and occasional costs in advance.</p>
        </div>
        <div className="action-group">
          <button
            type="button"
            className="button"
            onClick={() => setEditor({ schedule: null, type: 'income' })}
          >
            <Plus size={16} />
            Plan income
          </button>
          <button
            type="button"
            className="button primary"
            onClick={() => setEditor({ schedule: null, type: 'expense' })}
          >
            <Plus size={16} />
            Plan expense
          </button>
        </div>
      </div>
      <PeriodPicker
        period={period}
        current={current}
        change={(next) => {
          setPageSize(24)
          changePeriod(next)
        }}
      />
      <section className="surface plan-panel" aria-labelledby="occurrences-heading">
        <div className="section-heading">
          <div>
            <h2 id="occurrences-heading">Scheduled for this {period.month ? 'month' : 'year'}</h2>
            <p>Record due items when the money has actually moved.</p>
          </div>
          {canRecord.length > 0 && (
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={() =>
                void record(
                  canRecord.map(({ item }) => item.key),
                  ledger.revision,
                )
              }
            >
              Record all due <span>({canRecord.length})</span>
            </button>
          )}
        </div>
        {error && !match && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {occurrences.length === 0 ? (
          <div className="empty">
            <span className="empty-icon">
              <CalendarDays size={22} />
            </span>
            <strong>No items scheduled for this period</strong>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="plan-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Due</th>
                  <th scope="col" className="numeric">
                    Amount
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {occurrences.slice(0, pageSize).map(({ item, options, needsReview }) => (
                  <tr key={item.key}>
                    <th scope="row">
                      {item.schedule.name}
                      <small>
                        {transactionKinds[item.schedule.kind]} ·{' '}
                        {categories.get(item.schedule.categoryId)}
                      </small>
                    </th>
                    <td>{formatDate(item.date, locale)}</td>
                    <td className="numeric">
                      {formatMoney(BigInt(item.schedule.amountMinor), ledger.currency, locale)}
                    </td>
                    <td>
                      {item.entry ? (
                        <span className="plan-status paid">
                          <Check size={14} />
                          Recorded
                        </span>
                      ) : item.skipped ? (
                        'Skipped'
                      ) : needsReview ? (
                        'Possible match'
                      ) : item.date <= today ? (
                        'Due'
                      ) : (
                        'Upcoming'
                      )}
                    </td>
                    <td>
                      <div className="action-group">
                        {item.entry && (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => editEntry(item.entry!)}
                          >
                            View entry
                          </button>
                        )}
                        {!item.entry && !item.skipped && item.date <= today && !needsReview && (
                          <button
                            type="button"
                            className="button"
                            aria-label={`Record ${item.schedule.name}`}
                            disabled={busy}
                            onClick={() => void record([item.key], ledger.revision)}
                          >
                            Record
                          </button>
                        )}
                        {!item.entry && options.length > 0 && (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => {
                              const exact = options.find(
                                ({ amountMinor }) => amountMinor === item.schedule.amountMinor,
                              )
                              setSelectedMatch(exact?.id ?? (options.length === 1 ? options[0].id : ''))
                              setError('')
                              setMatch({ occurrence: item, options, revision: ledger.revision })
                            }}
                          >
                            Match existing
                          </button>
                        )}
                        {!item.entry && (
                          <button
                            type="button"
                            className="text-button"
                            disabled={busy}
                            aria-label={`${item.skipped ? 'Undo skip for' : 'Skip'} ${item.schedule.name}`}
                            onClick={() => void toggleSkip(item)}
                          >
                            {item.skipped ? 'Undo skip' : 'Skip'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {occurrences.length > pageSize && (
          <button type="button" className="button show-more" onClick={() => setPageSize(pageSize + 24)}>
            Show more items
          </button>
        )}
      </section>
      <section className="surface plan-panel" aria-labelledby="schedule-heading">
        <div className="section-heading">
          <h2 id="schedule-heading">Your planned income and expenses</h2>
        </div>
        {ledger.schedules.length ? (
          <div className="table-scroll">
            <table className="plan-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Repeat</th>
                  <th scope="col">First date</th>
                  <th scope="col">Final month</th>
                  <th scope="col" className="numeric">
                    Amount
                  </th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {ledger.schedules.map((schedule) => (
                  <tr key={schedule.id}>
                    <th scope="row">
                      {schedule.name}
                      <small>
                        {transactionKinds[schedule.kind]} · {categories.get(schedule.categoryId)}
                      </small>
                    </th>
                    <td>{frequencies[schedule.frequency]}</td>
                    <td>{formatDate(schedule.firstDate, locale)}</td>
                    <td>{schedule.lastMonth ?? '—'}</td>
                    <td className="numeric">
                      {formatMoney(BigInt(schedule.amountMinor), ledger.currency, locale)}
                    </td>
                    <td>
                      <button
                        className="text-button"
                        type="button"
                        aria-label={`Edit ${schedule.name} plan`}
                        onClick={() => setEditor({ schedule, type: schedule.kind })}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <strong>No planned items yet</strong>
            <p>Start with your regular pay, rent, or subscriptions.</p>
          </div>
        )}
      </section>
      {editor && (
        <ScheduleEditor
          ledger={ledger}
          type={editor.type}
          schedule={editor.schedule}
          firstDate={firstDate}
          close={() => setEditor(null)}
          run={run}
        />
      )}
      {match && (
        <Modal
          title={`Match ${match.occurrence.schedule.name}`}
          close={() => {
            if (!busy) {
              setMatch(null)
              setError('')
            }
          }}
        >
          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault()
              void record([match.occurrence.key], match.revision, selectedMatch)
            }}
          >
            <p>Link this plan to money you already recorded.</p>
            <label>
              Existing transaction
              <select
                required
                value={selectedMatch}
                onChange={(event) => setSelectedMatch(event.target.value)}
              >
                <option value="">Choose transaction</option>
                {match.options.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.description || formatDate(entry.date, locale)} ·{' '}
                    {formatMoney(BigInt(entry.amountMinor), ledger.currency, locale)}
                  </option>
                ))}
              </select>
            </label>
            {match.revision !== ledger.revision && (
              <p className="field-error" role="alert">
                The ledger changed. Reopen this match to review the current entries.
              </p>
            )}
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <div className="form-actions">
              <button className="button primary" disabled={busy || match.revision !== ledger.revision}>
                Link transaction
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
