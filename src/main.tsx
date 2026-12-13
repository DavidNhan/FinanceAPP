import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  CircleCheck,
  LayoutDashboard,
  List,
  LockKeyhole,
  Plus,
  Settings2,
  Tag,
  Wallet,
  X,
} from 'lucide-react'
import { Dashboard, emptyFilters } from './Dashboard.tsx'
import type { TransactionFilters } from './Dashboard.tsx'
import { calendarDate, getPeriodRange } from './ledger.ts'
import type { Entry, Ledger, Period } from './ledger.ts'
import { Categories, LedgerSetup, Settings } from './Settings.tsx'
import { readLedger } from './storage.ts'
import { TransactionEditor, TransactionList } from './Transactions.tsx'
import type { RunChange } from './Transactions.tsx'
import { errorMessage } from './ui.tsx'
import './styles.css'

const pages = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: List },
  { id: 'categories', label: 'Categories', icon: Tag },
  { id: 'settings', label: 'Settings', icon: Settings2 },
] as const

type Page = (typeof pages)[number]['id']

function pageFromHash(): Page {
  return pages.find(({ id }) => `#${id}` === window.location.hash)?.id ?? 'overview'
}

function App() {
  const [ledger, setLedger] = useState<Ledger | null>(null)
  const [page, setPage] = useState(pageFromHash)
  const [filters, setFilters] = useState<TransactionFilters>(emptyFilters)
  const current = { year: new Date().getFullYear(), month: new Date().getMonth() + 1 }
  const [period, setPeriod] = useState<Period>(current)
  const [editor, setEditor] = useState<{ existing: Entry | null } | null>(null)
  const [notice, setNotice] = useState('')
  const [loadError, setLoadError] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)

  const refresh = useCallback(async () => {
    try {
      const next = await readLedger()
      setLedger((previous) => (previous && previous.revision > next.revision ? previous : next))
      setLoadError('')
    } catch (error) {
      setLoadError(errorMessage(error))
    }
  }, [])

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
    window.addEventListener('hashchange', onHash)
    const changes =
      typeof BroadcastChannel === 'function' ? new BroadcastChannel('personal-ledger-changes') : null
    if (changes) changes.onmessage = read
    channel.current = changes
    return () => {
      window.removeEventListener('focus', read)
      window.removeEventListener('hashchange', onHash)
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
  const add = () => setEditor({ existing: null })
  const edit = (existing: Entry) => setEditor({ existing })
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
      >
        Skip to content
      </a>
      <aside className="sidebar">
        <a className="brand" href="#overview">
          <span className="brand-mark">
            <Wallet size={22} />
          </span>
          <span>
            Ledger<small>Personal finance</small>
          </span>
        </a>
        <nav aria-label="Main navigation">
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
            <strong>Local storage</strong>
            <span>Data stays in this browser</span>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span>
            {ready ? (
              <>
                <span className="status-dot" />
                {ready.currency} ledger
              </>
            ) : (
              'Personal ledger'
            )}
          </span>
          {ready && (
            <button type="button" className="button primary add-transaction" onClick={add}>
              <Plus size={18} />
              Add transaction
            </button>
          )}
        </header>
        <main className="main-content" id="main-content" tabIndex={-1}>
          {notice && (
            <div className="status-banner" role="status">
              <CircleCheck size={17} />
              <span>{notice}</span>
              <button
                type="button"
                className="icon-button"
                aria-label="Dismiss message"
                onClick={() => setNotice('')}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {loadError && (
            <div className="status-banner error-banner" role="alert">
              <span>{loadError}</span>
              <button type="button" className="button" onClick={() => void refresh()}>
                Retry storage
              </button>
            </div>
          )}
          {!ledger && !loadError && <p role="status">Opening your ledger…</p>}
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
              add={add}
              edit={edit}
              inspect={(nextFilters) => {
                setFilters(nextFilters)
                navigate('transactions')
              }}
            />
          )}
          {ready && effectivePage === 'transactions' && (
            <TransactionList
              ledger={ready}
              filters={filters}
              changeFilters={setFilters}
              add={add}
              edit={edit}
            />
          )}
          {ready && effectivePage === 'categories' && <Categories ledger={ready} run={run} />}
        </main>
      </div>
      {ready && editor && (
        <TransactionEditor
          ledger={ready}
          existing={editor.existing}
          initialDate={initialDate}
          run={run}
          close={() => setEditor(null)}
        />
      )}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
