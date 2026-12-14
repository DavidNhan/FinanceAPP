import { t } from './i18n.ts'
import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CircleCheck,
  LayoutDashboard,
  List,
  LockKeyhole,
  Settings2,
  Tag,
  Wallet,
  X,
} from 'lucide-react'
import { Dashboard, emptyFilters } from './Dashboard.tsx'
import type { TransactionFilters } from './Dashboard.tsx'
import { calendarDate, getPeriodRange } from './ledger.ts'
import type { Entry, Ledger, Period, TransactionKind } from './ledger.ts'
import { Planner } from './Planner.tsx'
import { Categories, LedgerSetup, Settings } from './Settings.tsx'
import { readLedger } from './storage.ts'
import { TransactionEditor, TransactionList } from './Transactions.tsx'
import type { RunChange } from './Transactions.tsx'
import { errorMessage } from './ui.tsx'
import { hostedLedger, SignInRequiredError } from './sync.ts'
import { LedgerLanding, privateLedgerUrl, VaultGate } from './VaultGate.tsx'
import './styles.css'
import { language } from './i18n.ts'

document.documentElement.lang = language

const pages = [
  { id: 'overview', label: t("Budget"), icon: LayoutDashboard },
  { id: 'planner', label: t("Planned items"), icon: CalendarDays },
  { id: 'transactions', label: t("Transactions"), icon: List },
  { id: 'categories', label: t("Categories"), icon: Tag },
  { id: 'settings', label: t("Settings"), icon: Settings2 },
] as const

type Page = (typeof pages)[number]['id']

function pageFromHash(): Page {
  return pages.find(({ id }) => `#${id}` === window.location.hash)?.id ?? 'overview'
}

function App({ lock }: { lock?: () => void }) {
  const [ledger, setLedger] = useState<Ledger | null>(null)
  const [page, setPage] = useState(pageFromHash)
  const [filters, setFilters] = useState<TransactionFilters>(emptyFilters)
  const current = { year: new Date().getFullYear(), month: new Date().getMonth() + 1 }
  const [period, setPeriod] = useState<Period>(current)
  const [editor, setEditor] = useState<{ existing: Entry | null; type: TransactionKind } | null>(null)
  const [notice, setNotice] = useState('')
  const [loadError, setLoadError] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)

  const refresh = useCallback(async () => {
    try {
      const next = await readLedger()
      setLedger((previous) => (previous && previous.revision > next.revision ? previous : next))
      setLoadError('')
    } catch (error) {
      if (lock && error instanceof SignInRequiredError) {
        lock()
        return
      }
      setLoadError(errorMessage(error))
    }
  }, [lock])

  useEffect(() => {
    const read = () => {
      void refresh()
    }
    const onHash = () => {
      setPage(pageFromHash())
      window.scrollTo(0, 0)
    }
    read()
    window.addEventListener('focus', read)
    window.addEventListener('online', read)
    window.addEventListener('hashchange', onHash)
    const poll = hostedLedger
      ? window.setInterval(() => {
          if (!document.hidden) read()
        }, 8000)
      : undefined
    const changes =
      typeof BroadcastChannel === 'function' ? new BroadcastChannel('personal-ledger-changes') : null
    if (changes) changes.onmessage = read
    channel.current = changes
    return () => {
      window.removeEventListener('focus', read)
      window.removeEventListener('online', read)
      window.removeEventListener('hashchange', onHash)
      window.clearInterval(poll)
      changes?.close()
      channel.current = null
    }
  }, [refresh])

  const run: RunChange = async (operation, success) => {
    try {
      await operation()
    } catch (error) {
      await refresh()
      throw error
    }
    channel.current?.postMessage('changed')
    await refresh()
    setNotice(success)
  }

  function navigate(next: Page) {
    window.location.hash = next
    setPage(next)
    window.scrollTo(0, 0)
  }

  const ready = ledger?.currency ? { ...ledger, currency: ledger.currency } : null
  const effectivePage = ready || page === 'settings' ? page : 'overview'
  const add = (type: TransactionKind) => setEditor({ existing: null, type })
  const edit = (existing: Entry) =>
    setEditor({ existing, type: existing.kind === 'income' ? 'income' : 'expense' })
  const selectedStart = getPeriodRange(period).start
  const initialDate =
    effectivePage === 'overview' &&
    (period.year !== current.year || (period.month && period.month !== current.month))
      ? selectedStart
      : calendarDate()

  return (
    <div className="app-shell">
      <a
        href="#main-content"
        className="skip-link"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('main-content')?.focus()
        }}
      >{t("Skip to content")} </a>
      <aside className="sidebar">
        <a className="brand" href="#overview">
          <span className="brand-mark">
            <Wallet size={22} />
          </span>
          <span>
            Ledger<small>{t("Personal budget planner")}</small>
          </span>
        </a>
        <nav aria-label={t("Main navigation")}>
          {pages
            .filter(({ id }) => ready || id === 'overview' || id === 'settings')
            .map(({ id, label, icon: Icon }) => (
              <a
                key={id}
                href={`#${id}`}
                aria-current={effectivePage === id ? 'page' : undefined}
                className={effectivePage === id ? 'active' : ''}
              >
                <Icon size={19} />
                <span>{label}</span>
              </a>
            ))}
        </nav>
        <div className="sidebar-footer">
          <LockKeyhole size={17} />
          <div>
            <strong>{hostedLedger ? t("Private server sync") : t("Local storage")}</strong>
            {hostedLedger ? (
              <button type="button" className="text-button" onClick={lock}>{t("Lock ledger")} </button>
            ) : (
              <span>{t("Data stays in this browser")}</span>
            )}
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span>
            {ready ? (
              <>
                <span className="status-dot" />
                {ready.currency} {t("ledger")} </>
            ) : (
              t("Personal ledger")
            )}
          </span>
          {ready && (
            <div className="action-group">
              <button type="button" className="button income-action" onClick={() => add('income')}>
                <ArrowDownLeft size={17} />{t("Add income")} </button>
              <button type="button" className="button primary" onClick={() => add('expense')}>
                <ArrowUpRight size={17} />{t("Add expense")} </button>
            </div>
          )}
        </header>
        <main className="main-content" id="main-content" tabIndex={-1}>
          {!hostedLedger && (
            <div className="sync-banner">
              <span>{t("This copy saves to this browser.")}</span>
              <a className="text-button" href={privateLedgerUrl}>{t("Open private synced Ledger")} </a>
            </div>
          )}
          {hostedLedger && (
            <button className="text-button mobile-lock" type="button" onClick={lock}>{t("Lock ledger")} </button>
          )}
          {notice && (
            <div className="status-banner" role="status">
              <CircleCheck size={17} />
              <span>{notice}</span>
              <button
                type="button"
                className="icon-button"
                aria-label={t("Dismiss message")}
                onClick={() => setNotice('')}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {loadError && (
            <div className="status-banner error-banner" role="alert">
              <span>{loadError}</span>
              <button type="button" className="button" onClick={() => void refresh()}>{t("Retry storage")} </button>
            </div>
          )}
          {!ledger && !loadError && <p role="status">{t("Opening your ledger…")}</p>}
          {ledger && effectivePage === 'settings' && <Settings ledger={ledger} run={run} />}
          {ledger && !ready && effectivePage !== 'settings' && (
            <LedgerSetup revision={ledger.revision} run={run} openBackups={() => navigate('settings')} />
          )}
          {ready && effectivePage === 'overview' && (
            <Dashboard
              ledger={ready}
              period={period}
              current={current}
              changePeriod={setPeriod}
              edit={edit}
              run={run}
              openPlanner={() => navigate('planner')}
              inspect={(nextFilters) => {
                setFilters(nextFilters)
                navigate('transactions')
              }}
            />
          )}
          {ready && effectivePage === 'transactions' && (
            <TransactionList ledger={ready} filters={filters} changeFilters={setFilters} edit={edit} />
          )}
          {ready && effectivePage === 'categories' && <Categories ledger={ready} run={run} />}
          {ready && effectivePage === 'planner' && (
            <Planner
              ledger={ready}
              period={period}
              current={current}
              changePeriod={setPeriod}
              run={run}
              editEntry={edit}
            />
          )}
        </main>
      </div>
      {ready && editor && (
        <TransactionEditor
          ledger={ready}
          existing={editor.existing}
          type={editor.type}
          initialDate={initialDate}
          run={run}
          close={() => setEditor(null)}
        />
      )}
    </div>
  )
}

const openBrowserLedger =
  import.meta.env.DEV || new URLSearchParams(window.location.search).get('local') === '1'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {hostedLedger ? (
      <VaultGate renderLedger={(lock) => <App lock={lock} />} />
    ) : openBrowserLedger ? (
      <App />
    ) : (
      <LedgerLanding />
    )}
  </StrictMode>,
)
