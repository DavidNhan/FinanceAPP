import { useState } from 'react'
import { ArrowLeft, ArrowRight, CalendarDays, ChevronDown } from 'lucide-react'
import { BudgetSummary, BudgetTable, UpcomingItems, YearBudget } from './Budget.tsx'
import { formatMoney, getPeriodRange, shiftPeriod, summarize, yearBreakdown } from './ledger.ts'
import type { Entry, Ledger, Period } from './ledger.ts'
import { buildPlan } from './planning.ts'
import type { RunChange } from './Transactions.tsx'
import { EntryTable, Modal, locale } from './ui.tsx'

export interface TransactionFilters {
  search: string
  kind: string
  category: string
  start: string
  end: string
}

export const emptyFilters: TransactionFilters = {
  search: '',
  kind: '',
  category: '',
  start: '',
  end: '',
}

function monthName(month: number, style: 'short' | 'long' = 'long') {
  return new Intl.DateTimeFormat(locale, { month: style, calendar: 'gregory', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2024, month - 1, 1)),
  )
}

function periodTitle(period: Period) {
  return period.month ? `${monthName(period.month)} ${period.year}` : String(period.year)
}

export function PeriodPicker({
  period,
  change,
  current,
}: {
  period: Period
  change: (period: Period) => void
  current: Period
}) {
  const [showPicker, setShowPicker] = useState(false)
  const [year, setYear] = useState(period.year)
  const [month, setMonth] = useState(period.month ?? current.month ?? 1)
  const monthly = period.month !== null
  return (
    <div className="period-tools">
      <div className="segmented" aria-label="Report interval">
        <button
          type="button"
          aria-pressed={monthly}
          onClick={() => change({ year: period.year, month: period.month ?? current.month })}
        >
          Month
        </button>
        <button
          type="button"
          aria-pressed={!monthly}
          onClick={() => change({ year: period.year, month: null })}
        >
          Year
        </button>
      </div>
      <div className="period-stepper">
        <button
          type="button"
          className="icon-button"
          aria-label={`Previous ${monthly ? 'month' : 'year'}`}
          disabled={period.year === 1 && (period.month === 1 || !monthly)}
          onClick={() => change(shiftPeriod(period, -1))}
        >
          <ArrowLeft size={17} />
        </button>
        <button
          type="button"
          className="button period-label"
          onClick={() => {
            setYear(period.year)
            setMonth(period.month ?? current.month ?? 1)
            setShowPicker(true)
          }}
        >
          <CalendarDays size={16} />
          {periodTitle(period)}
          <ChevronDown size={14} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={`Next ${monthly ? 'month' : 'year'}`}
          disabled={period.year === 9999 && (period.month === 12 || !monthly)}
          onClick={() => change(shiftPeriod(period, 1))}
        >
          <ArrowRight size={17} />
        </button>
      </div>
      <button
        type="button"
        className="text-button current-period"
        onClick={() => change({ year: current.year, month: monthly ? current.month : null })}
      >
        Today
      </button>
      {showPicker && (
        <Modal title="Choose a period" close={() => setShowPicker(false)}>
          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault()
              change({ year, month: monthly ? month : null })
              setShowPicker(false)
            }}
          >
            {monthly && (
              <label>
                Month
                <select value={month} onChange={(event) => setMonth(Number(event.target.value))}>
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {monthName(i + 1)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Year
              <input
                type="number"
                min="1"
                max="9999"
                required
                value={year || ''}
                onChange={(event) => setYear(Number(event.target.value))}
              />
            </label>
            <div className="form-actions">
              <button className="button primary">Show report</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}

type Summary = ReturnType<typeof summarize>

function CashFlowChart({
  values,
  currency,
  year,
  selected,
  inspectMonth,
  viewMonth,
}: {
  values: Summary[]
  currency: string
  year: number
  selected: number | null
  inspectMonth: (month: number) => void
  viewMonth: (month: number) => void
}) {
  const amounts = values.flatMap(({ income, spending }) => [
    income,
    spending < 0n ? -spending : spending,
  ])
  const max = amounts.reduce((maximum, amount) => (amount > maximum ? amount : maximum), 1n)
  const hasNegative = values.some(({ spending }) => spending < 0n)
  function height(amount: bigint) {
    const absolute = amount < 0n ? -amount : amount
    return `${absolute === 0n ? 0 : Math.max(3, Number((absolute * 100n) / max))}%`
  }
  return (
    <section className="surface chart-card" aria-labelledby="chart-heading">
      <div className="section-heading chart-heading">
        <div>
          <h2 id="chart-heading">Cash flow by month</h2>
          <p>{year}</p>
        </div>
        <div className="legend">
          <span>
            <i className="income-key" />
            Income
          </span>
          <span>
            <i className="spending-key" />
            Spending
          </span>
        </div>
      </div>
      <div className={`chart ${hasNegative ? 'with-negatives' : ''}`}>
        {values.map(({ income, spending }, index) => (
          <button
            type="button"
            key={index}
            className={`chart-column ${selected === index + 1 ? 'selected' : ''}`}
            aria-label={`View ${monthName(index + 1)} ${year} report`}
            onClick={() => viewMonth(index + 1)}
          >
            <span className="bar-area" aria-hidden="true">
              <span className="bars above">
                <i className="income-bar" style={{ height: height(income) }} />
                <i className="spending-bar" style={{ height: height(spending > 0n ? spending : 0n) }} />
              </span>
              {hasNegative && (
                <span className="bars below">
                  <i />
                  <i
                    className="spending-bar"
                    style={{ height: height(spending < 0n ? spending : 0n) }}
                  />
                </span>
              )}
            </span>
            <span className="month-marker">{monthName(index + 1, 'short')}</span>
          </button>
        ))}
      </div>
      <details
        className="chart-data"
        open={selected === null ? true : undefined}
        key={selected === null ? 'year' : 'month'}
      >
        <summary>Monthly breakdown</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col" className="numeric">
                  Income
                </th>
                <th scope="col" className="numeric">
                  Spending
                </th>
                <th scope="col" className="numeric">
                  Net cash flow
                </th>
              </tr>
            </thead>
            <tbody>
              {values.map((summary, index) => (
                <tr key={index}>
                  <th scope="row">
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => inspectMonth(index + 1)}
                    >
                      {monthName(index + 1)}
                    </button>
                  </th>
                  <td className="numeric">{formatMoney(summary.income, currency, locale)}</td>
                  <td className="numeric">{formatMoney(summary.spending, currency, locale)}</td>
                  <td className="numeric">{formatMoney(summary.net, currency, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}

export function Dashboard({
  ledger,
  period,
  current,
  changePeriod,
  edit,
  inspect,
  run,
  openPlanner,
}: {
  ledger: Ledger & { currency: string }
  period: Period
  current: Period
  changePeriod: (period: Period) => void
  edit: (entry: Entry) => void
  inspect: (filters: TransactionFilters) => void
  run: RunChange
  openPlanner: () => void
}) {
  const { categories, currency, entries } = ledger
  const { start, end } = getPeriodRange(period)
  const periodEntries = entries.filter(({ date }) => date >= start && date < end)
  const plan = buildPlan(ledger, period)
  const filterPeriod = (target: Period, category = '') => {
    const range = getPeriodRange(target)
    const lastDate = new Date(`${range.end === '9999-12-32' ? '9999-12-31' : range.end}T00:00:00Z`)
    if (range.end !== '9999-12-32') lastDate.setUTCDate(lastDate.getUTCDate() - 1)
    inspect({ ...emptyFilters, start: range.start, end: lastDate.toISOString().slice(0, 10), category })
  }
  return (
    <>
      <div className="page-title">
        <div>
          <h1>Budget</h1>
          <p>Plan what’s coming in and compare it with what you actually spend.</p>
        </div>
      </div>
      <PeriodPicker period={period} current={current} change={changePeriod} />
      <BudgetSummary plan={plan} currency={currency} />
      <BudgetTable
        ledger={ledger}
        plan={plan}
        period={period}
        run={run}
        inspect={(category) => filterPeriod(period, category)}
      />
      {period.month === null && <YearBudget plan={plan} currency={currency} />}
      <div className="dashboard-panels">
        <CashFlowChart
          values={yearBreakdown(entries, period.year)}
          currency={currency}
          year={period.year}
          selected={period.month}
          inspectMonth={(month) => filterPeriod({ year: period.year, month })}
          viewMonth={(month) => changePeriod({ year: period.year, month })}
        />
        <UpcomingItems plan={plan} currency={currency} openPlanner={openPlanner} />
      </div>
      <section className="surface recent">
        <div className="section-heading">
          <div>
            <h2>Period transactions</h2>
            <p>{periodTitle(period)}</p>
          </div>
          {periodEntries.length > 0 && (
            <button
              type="button"
              className="text-button section-link"
              onClick={() => filterPeriod(period)}
            >
              View transactions <ArrowRight size={16} />
            </button>
          )}
        </div>
        {periodEntries.length ? (
          <EntryTable
            entries={periodEntries.slice(0, 5)}
            categories={categories}
            currency={currency}
            edit={edit}
          />
        ) : (
          <div className="empty">
            <strong>No transactions in this period</strong>
          </div>
        )}
      </section>
    </>
  )
}
