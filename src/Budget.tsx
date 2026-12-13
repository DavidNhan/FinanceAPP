import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign, Target } from 'lucide-react'
import { amountForInput, calendarDate, formatDate, formatMoney, parseAmountToMinor } from './ledger.ts'
import type { Ledger, Period } from './ledger.ts'
import { buildPlan, effectiveLimit, limitId, monthOf } from './planning.ts'
import type { LimitInput } from './planning.ts'
import { deleteLimit, saveLimit } from './storage.ts'
import type { RunChange } from './Transactions.tsx'
import { errorMessage, locale, Modal } from './ui.tsx'

type ReadyLedger = Ledger & { currency: string }
type Plan = ReturnType<typeof buildPlan>

function LimitEditor({
  ledger,
  firstMonth,
  firstCategory,
  run,
  close,
}: {
  ledger: ReadyLedger
  firstMonth: string
  firstCategory: string
  run: RunChange
  close: () => void
}) {
  const [categoryId, setCategoryId] = useState(firstCategory)
  const [month, setMonth] = useState(firstMonth)
  const initial =
    ledger.limits.find(
      (limit) =>
        limit.categoryId === firstCategory && limit.month === firstMonth && limit.scope === 'one-month',
    ) ??
    ledger.limits.find(
      (limit) =>
        limit.categoryId === firstCategory && limit.month === firstMonth && limit.scope === 'monthly',
    )
  const [scope, setScope] = useState<LimitInput['scope']>(initial?.scope ?? 'monthly')
  const [amount, setAmount] = useState(
    initial ? amountForInput(initial.amountMinor, ledger.currency, locale) : '',
  )
  const [currency] = useState(ledger.currency)
  const [revision, setRevision] = useState(ledger.revision)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const budget = ledger.limits.find(
    (limit) => limit.categoryId === categoryId && limit.month === month && limit.scope === scope,
  )
  const effective = effectiveLimit(
    ledger.limits.filter((limit) => limit.categoryId === categoryId),
    month,
  )
  const categories = ledger.categories.filter(
    (category) => category.kind === 'spending' && (!category.archived || category.id === firstCategory),
  )
  const stale = revision !== ledger.revision

  function select(nextCategory: string, nextMonth: string, nextScope: LimitInput['scope']) {
    const exact = ledger.limits.find(
      (limit) =>
        limit.categoryId === nextCategory && limit.month === nextMonth && limit.scope === nextScope,
    )
    setCategoryId(nextCategory)
    setMonth(nextMonth)
    setScope(nextScope)
    setAmount(exact ? amountForInput(exact.amountMinor, currency, locale) : '')
    setConfirmRemove(false)
    setError('')
  }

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
      title="Set spending limit"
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
              saveLimit(
                {
                  categoryId,
                  month,
                  scope,
                  amountMinor: parseAmountToMinor(amount, currency, locale, true),
                },
                revision,
              ),
            'Spending limit saved.',
          )
        }}
      >
        <p>The limit includes any scheduled expenses in the category.</p>
        <label>
          Category
          <select
            required
            value={categoryId}
            onChange={(event) => select(event.target.value, month, scope)}
          >
            <option value="">Choose a spending category</option>
            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
                {item.archived ? ' (archived)' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="form-grid">
          <label>
            Budget month
            <input
              type="month"
              required
              min="0001-01"
              max="9999-12"
              placeholder="YYYY-MM"
              value={month}
              onChange={(event) => select(categoryId, event.target.value, scope)}
            />
          </label>
          <label>
            Applies to
            <select
              value={scope}
              onChange={(event) => select(categoryId, month, event.target.value as LimitInput['scope'])}
            >
              <option value="monthly">This and following months</option>
              <option value="one-month">This month only</option>
            </select>
          </label>
        </div>
        {effective && (
          <p className="inline-note">
            Current limit for this month · {formatMoney(BigInt(effective.amountMinor), currency, locale)}
          </p>
        )}
        <label>
          Limit ({currency})
          <input
            required
            inputMode="decimal"
            maxLength={24}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {stale && (
          <div className="confirmation">
            <p>Your ledger changed. Review the draft limit before saving.</p>
            <button
              type="button"
              className="button"
              onClick={() => {
                setRevision(ledger.revision)
                setConfirmRemove(false)
                setError('')
              }}
            >
              Continue with draft
            </button>
          </div>
        )}
        {currency !== ledger.currency && (
          <p className="field-error" role="alert">
            Reopen this form to use the ledger’s new currency.
          </p>
        )}
        {confirmRemove && budget && (
          <div className="confirmation danger">
            <p>Remove this limit setting? An earlier monthly limit may apply again.</p>
            <button
              type="button"
              className="button danger-button"
              disabled={busy || stale}
              onClick={() =>
                void finish(() => deleteLimit(limitId(budget), revision), 'Spending limit removed.')
              }
            >
              Confirm removal
            </button>
          </div>
        )}
        <div className="form-actions">
          {budget && !confirmRemove && (
            <button
              type="button"
              className="text-button delete-action"
              disabled={busy}
              onClick={() => setConfirmRemove(true)}
            >
              Remove limit
            </button>
          )}
          <button type="button" className="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="button primary" disabled={busy || stale || currency !== ledger.currency}>
            Save limit
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function BudgetSummary({ plan, currency }: { plan: Plan; currency: string }) {
  const { plannedIncome, plannedSpending, actualIncome, actualSpending } = plan.totals
  const money = (amount: bigint) => formatMoney(amount, currency, locale)
  return (
    <div className="metrics">
      <section className="metric balance">
        <div className="metric-top">
          <h2>Left in plan</h2>
          <span className="metric-icon">
            <CircleDollarSign size={19} />
          </span>
        </div>
        <strong>{money(plannedIncome - plannedSpending)}</strong>
        <p>
          Actual net <b>{money(actualIncome - actualSpending)}</b>
        </p>
      </section>
      <section className="metric">
        <div className="metric-top">
          <h2>Planned income</h2>
          <span className="metric-icon income">
            <ArrowDownLeft size={19} />
          </span>
        </div>
        <strong>{money(plannedIncome)}</strong>
        <p>
          Received <b>{money(actualIncome)}</b>
        </p>
      </section>
      <section className="metric">
        <div className="metric-top">
          <h2>Planned spending</h2>
          <span className="metric-icon spending">
            <ArrowUpRight size={19} />
          </span>
        </div>
        <strong>{money(plannedSpending)}</strong>
        <p>
          Spent <b>{money(actualSpending)}</b>
        </p>
      </section>
    </div>
  )
}

export function BudgetTable({
  ledger,
  plan,
  period,
  run,
  inspect,
}: {
  ledger: ReadyLedger
  plan: Plan
  period: Period
  run: RunChange
  inspect: (categoryId: string) => void
}) {
  const [limitEditor, setLimitEditor] = useState<string | null>(null)
  const currency = ledger.currency
  const money = (amount: bigint) => formatMoney(amount, currency, locale)
  const defaultMonth =
    period.month === null && Number(calendarDate().slice(0, 4)) === period.year
      ? calendarDate().slice(0, 7)
      : monthOf(period)
  return (
    <section className="surface plan-panel" aria-labelledby="budget-heading">
      <div className="section-heading">
        <div>
          <h2 id="budget-heading">Category budgets</h2>
          <p>
            {period.month === null
              ? 'Totals across all 12 months.'
              : 'See what’s committed, what you’ve spent, and how much remains.'}
          </p>
        </div>
        <button type="button" className="button" onClick={() => setLimitEditor('')}>
          <Target size={17} />
          Set spending limit
        </button>
      </div>
      {plan.categories.length ? (
        <div className="table-scroll">
          <table className="plan-table budget-table">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col" className="numeric">
                  Scheduled
                </th>
                <th scope="col" className="numeric">
                  Plan
                </th>
                <th scope="col" className="numeric">
                  Spent
                </th>
                <th scope="col" className="numeric">
                  Remaining
                </th>
                <th scope="col">Limit</th>
              </tr>
            </thead>
            <tbody>
              {plan.categories.map((row) => (
                <tr key={row.category.id}>
                  <th scope="row">
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => inspect(row.category.id)}
                    >
                      {row.category.name}
                    </button>
                  </th>
                  <td className="numeric">{money(row.scheduled)}</td>
                  <td className="numeric">{money(row.planned)}</td>
                  <td className="numeric">{money(row.actual)}</td>
                  <td className={`numeric ${row.planned < row.actual ? 'field-error-text' : ''}`}>
                    {money(row.planned - row.actual)}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="text-button"
                      aria-label={`Set spending limit for ${row.category.name}`}
                      onClick={() => setLimitEditor(row.category.id)}
                    >
                      {row.limitMonths ? money(row.limitsTotal) : 'Set limit'}
                    </button>
                    {period.month === null && row.limitMonths > 0 && row.limitMonths < 12 && (
                      <small>{row.limitMonths} months capped</small>
                    )}
                    {row.overLimit && (
                      <small className="field-error-text">
                        {period.month === null ? 'Over limit in at least one month' : 'Over limit'}
                      </small>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          <strong>No category budgets yet</strong>
          <p>Set limits for flexible spending such as groceries or dining.</p>
        </div>
      )}
      {limitEditor !== null && (
        <LimitEditor
          ledger={ledger}
          firstMonth={defaultMonth}
          firstCategory={limitEditor}
          run={run}
          close={() => setLimitEditor(null)}
        />
      )}
    </section>
  )
}

export function YearBudget({ plan, currency }: { plan: Plan; currency: string }) {
  const money = (amount: bigint) => formatMoney(amount, currency, locale)
  return (
    <section className="surface plan-panel" aria-labelledby="year-budget-heading">
      <div className="section-heading">
        <h2 id="year-budget-heading">Year at a glance</h2>
      </div>
      <div className="table-scroll">
        <table className="plan-table">
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col" className="numeric">
                Planned income
              </th>
              <th scope="col" className="numeric">
                Planned spending
              </th>
              <th scope="col" className="numeric">
                Left in plan
              </th>
              <th scope="col" className="numeric">
                Actual net
              </th>
            </tr>
          </thead>
          <tbody>
            {plan.breakdown.map((row) => (
              <tr key={row.month}>
                <th scope="row">
                  {new Intl.DateTimeFormat(locale, {
                    month: 'long',
                    timeZone: 'UTC',
                    calendar: 'gregory',
                  }).format(new Date(`${row.month}-01T00:00:00Z`))}
                </th>
                <td className="numeric">{money(row.plannedIncome)}</td>
                <td className="numeric">{money(row.plannedSpending)}</td>
                <td className="numeric">{money(row.plannedIncome - row.plannedSpending)}</td>
                <td className="numeric">{money(row.actualIncome - row.actualSpending)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function UpcomingItems({
  plan,
  currency,
  openPlanner,
}: {
  plan: Plan
  currency: string
  openPlanner: () => void
}) {
  const today = calendarDate()
  const pending = plan.occurrences.filter(({ entry, skipped }) => !entry && !skipped)
  return (
    <section className="surface category-panel" aria-labelledby="pending-heading">
      <div className="section-heading">
        <div>
          <h2 id="pending-heading">Pending planned items</h2>
          <p>{pending.filter(({ date }) => date <= today).length} due in this period</p>
        </div>
      </div>
      {pending.length > 0 ? (
        <ul className="pending-list">
          {pending.slice(0, 4).map(({ key, date, schedule }) => (
            <li key={key}>
              <span>
                <b>{schedule.name}</b>
                <small>
                  {formatDate(date, locale)} · {schedule.kind === 'income' ? 'Income' : 'Expense'}
                </small>
              </span>
              <span>{formatMoney(BigInt(schedule.amountMinor), currency, locale)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <strong>Nothing to record for this period</strong>
        </div>
      )}
      <button type="button" className="text-button" onClick={openPlanner}>
        View planned items
      </button>
    </section>
  )
}
