import { t } from './i18n.ts'
import { useState } from 'react'
import { Archive, Database, Download, HardDrive, LockKeyhole, Plus, Upload } from 'lucide-react'
import { parseBackup } from './backup.ts'
import { calendarDate, maxBackupBytes } from './ledger.ts'
import type { Backup, Category, CategoryKind, Ledger } from './ledger.ts'
import {
  archiveCategory,
  exportBackup,
  resetLedger,
  restoreBackup,
  saveCategory,
  setCurrency,
} from './storage.ts'
import type { RunChange } from './Transactions.tsx'
import { CurrencySelect, errorMessage, locale, Modal } from './ui.tsx'
import { readLocalLedger } from './local-store.ts'
import { hostedLedger } from './sync.ts'
import { language, setLanguage } from './i18n.ts'

export function Categories({ ledger, run }: { ledger: Ledger; run: RunChange }) {
  const [editing, setEditing] = useState<{ category?: Category; revision: number } | null>(null)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<CategoryKind>('spending')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function start(category?: Category) {
    setEditing({ category, revision: ledger.revision })
    setName(category?.name ?? '')
    setKind(category?.kind ?? 'spending')
    setError('')
  }

  async function apply(operation: () => Promise<void>, success: string) {
    setError('')
    setBusy(true)
    try {
      await run(operation, success)
      setEditing(null)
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
          <h1>{t("Categories")}</h1>
          <p>{t("Organize the income and spending in your reports.")}</p>
        </div>
        <button type="button" className="button" onClick={() => start()}>
          <Plus size={17} />{t("New category")} </button>
      </div>
      {!editing && error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="category-grid">
        {(['spending', 'income'] as const).map((group) => (
          <section className="surface category-list" key={group}>
            <div className="section-heading">
              <h2>{group === 'spending' ? t("Spending categories") : t("Income categories")}</h2>
            </div>
            <ul>
              {ledger.categories
                .filter((category) => category.kind === group)
                .map((category) => (
                  <li key={category.id}>
                    <span>
                      {category.name}
                      {category.archived && <small>{t("Archived")}</small>}
                    </span>
                    <div>
                      <button
                        type="button"
                        className="text-button"
                        aria-label={`${t('Rename')} ${category.name}`}
                        onClick={() => start(category)}
                        disabled={busy}
                      >{t("Rename")} </button>
                      <button
                        type="button"
                        className="button"
                        aria-label={`${category.archived ? t("Reactivate") : t("Archive")} ${category.name}`}
                        onClick={() =>
                          void apply(
                            () => archiveCategory(category.id, !category.archived, ledger.revision),
                            category.archived ? t("Category reactivated.") : t("Category archived."),
                          )
                        }
                        disabled={busy}
                      >
                        <Archive size={15} />
                        {category.archived ? t("Reactivate") : t("Archive")}
                      </button>
                    </div>
                  </li>
                ))}
            </ul>
            {!ledger.categories.some(({ kind }) => kind === group) && (
              <div className="empty">
                <p>{t("No")} {t(group)} {t("categories yet.")}</p>
              </div>
            )}
          </section>
        ))}
      </div>
      {editing && (
        <Modal
          title={editing.category ? t("Rename category") : t("New category")}
          close={() => {
            if (!busy) setEditing(null)
          }}
        >
          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault()
              void apply(
                () => saveCategory(name, kind, editing.revision, editing.category?.id),
                editing.category ? t("Category renamed.") : t("Category added."),
              )
            }}
          >
            <label>{t("Name")} <input
                required
                maxLength={50}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label>{t("Type")} <select
                value={kind}
                disabled={Boolean(editing.category)}
                onChange={(event) => setKind(event.target.value as CategoryKind)}
              >
                <option value="spending">{t("Spending")}</option>
                <option value="income">{t("Income")}</option>
              </select>
            </label>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            {editing.revision !== ledger.revision && (
              <div className="confirmation">
                <p>{t("The category list changed. Review your name before saving.")}</p>
                <button
                  type="button"
                  className="button"
                  onClick={() => setEditing({ ...editing, revision: ledger.revision })}
                >{t("Continue with draft")} </button>
              </div>
            )}
            <div className="form-actions">
              <button type="button" className="button" disabled={busy} onClick={() => setEditing(null)}>{t("Cancel")} </button>
              <button className="button primary" disabled={busy || editing.revision !== ledger.revision}>{t("Save category")} </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}

export function LedgerSetup({
  revision,
  run,
  openBackups,
}: {
  revision: number
  run: RunChange
  openBackups: () => void
}) {
  const [currency, setCurrencyChoice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function create() {
    setBusy(true)
    setError('')
    try {
      await run(() => setCurrency(currency, revision), t("Your ledger is ready."))
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function importOlderLedger() {
    setBusy(true)
    setError('')
    try {
      const prior = await readLocalLedger()
      if (!prior.currency)
        throw new Error(
          t("This browser has no older ledger at this address. Choose Restore a backup to import from another address."),
        )
      const backup: Backup = {
        ...prior,
        currency: prior.currency,
        version: 2,
        exportedAt: new Date().toISOString(),
      }
      await run(
        () => restoreBackup(backup, revision),
        t("Your older ledger was copied to the private server."),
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
          <h1>{t("Set up your ledger")}</h1>
          <p>{t("Choose the currency you use for most of your spending and earnings.")}</p>
        </div>
      </div>
      <section className="surface setup-card">
        <div className="setup-content">
          <span className="empty-icon">
            <Database size={22} />
          </span>
          <h2>{t("Create a ledger")}</h2>
          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault()
              void create()
            }}
          >
            <CurrencySelect value={currency} onChange={setCurrencyChoice} />
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <button className="button primary" disabled={busy || !currency}>{t("Create ledger")} </button>
          </form>
          <button type="button" className="text-button" onClick={openBackups}>
            <Upload size={16} />{t("Restore a backup")} </button>
          {hostedLedger && (
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => void importOlderLedger()}
            >{t("Copy the older ledger on this browser")} </button>
          )}
        </div>
        <div className="setup-aside">
          <LockKeyhole size={25} />
          <h2>{hostedLedger ? t("Encrypted server storage") : t("Stored in this browser")}</h2>
          <p>
            {hostedLedger
              ? t("Open this address on another computer, sign in, and unlock the same ledger with your passphrase.")
              : t("Download a backup to move your ledger to another device or recover it if browser data is cleared.")}
          </p>
        </div>
      </section>
    </>
  )
}

export function Settings({ ledger, run }: { ledger: Ledger; run: RunChange }) {
  const [exportYear, setExportYear] = useState(Math.max(2027, new Date().getFullYear()))
  const [preview, setPreview] = useState<{ backup: Backup; revision: number } | null>(null)
  const [resetRevision, setResetRevision] = useState<number | null>(null)
  const [currencyChoice, setCurrencyChoice] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const currencyLocked = Boolean(
    ledger.entries.length || ledger.schedules.length || ledger.limits.length,
  )

  async function attempt(operation: () => Promise<void>) {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      await operation()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function download() {
    const backup = await exportBackup()
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `finance-backup-${calendarDate()}.json`
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
    setMessage(t("Backup downloaded."))
  }

  const dateRange = preview?.backup.entries.reduce<{ start: string; end: string } | null>(
    (range, { date }) => ({
      start: range && range.start < date ? range.start : date,
      end: range && range.end > date ? range.end : date,
    }),
    null,
  )
  const currency = currencyChoice ?? ledger.currency ?? ''
  const inDialog = Boolean(preview) || resetRevision !== null

  return (
    <>
      <div className="page-title">
        <div>
          <h1>{t("Settings")}</h1>
          <p>{t("Manage your language, Excel exports, currency, and backups.")}</p>
        </div>
      </div>
      <div className="settings-grid">
        <section className="surface settings-card">
          <h2>{t("Language")}</h2>
          <label>{t("Language")} <select value={language} onChange={(event) => {
              try { setLanguage(event.target.value as 'en' | 'de') } catch (failure) { setError(errorMessage(failure)) }
            }}>
              <option value="en">English</option><option value="de">Deutsch</option>
            </select>
          </label>
        </section>
        {ledger.currency && <section className="surface settings-card">
          <h2>{t("Excel export")}</h2>
          <p>{t("One sheet per year from 2027, with editable monthly tables, formulas, and charts. All recorded history is included.")}</p>
          <label>{t("Planning through year")}<input type="number" min="2027" max="2100" value={exportYear} onChange={(event) => setExportYear(Number(event.target.value))} /></label>
          <button type="button" className="button" disabled={busy} onClick={() => void attempt(async () => {
            const { exportExcel } = await import('./excel.ts')
            const snapshot = await exportBackup()
            const url = URL.createObjectURL(exportExcel({ ...snapshot, revision: ledger.revision }, language, exportYear))
            const link = document.createElement('a')
            link.href = url
            link.download = `ledger-${exportYear}.xlsx`
            document.body.append(link)
            link.click()
            link.remove()
            window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
            setMessage(t("Excel downloaded."))
          })}><Download size={17} />{t("Download Excel")}</button>
        </section>}
        {ledger.currency && (
          <section className="surface settings-card">
            <div className="section-heading">
              <div>
                <h2>{t("Ledger currency")}</h2>
                <p>{t("Formatting locale ·")} {locale}</p>
              </div>
            </div>
            <form
              className="form-stack"
              onSubmit={(event) => {
                event.preventDefault()
                void attempt(async () => {
                  await run(() => setCurrency(currency, ledger.revision), t("Currency updated."))
                  setCurrencyChoice(null)
                })
              }}
            >
              <CurrencySelect
                value={currency}
                onChange={setCurrencyChoice}
                disabled={currencyLocked || busy}
              />
              {currencyLocked ? (
                <p className="inline-note">{t("The currency is locked while the ledger contains transactions or budget plans.")} </p>
              ) : (
                <button className="button" disabled={busy || currency === ledger.currency}>{t("Save currency")} </button>
              )}
            </form>
          </section>
        )}
        <section className="surface settings-card">
          <div className="section-heading">
            <div>
              <h2>{t("Backups")}</h2>
              <p>{t("Backups contain your full ledger in an unencrypted JSON file.")}</p>
            </div>
          </div>
          <div className="settings-actions">
            {ledger.currency && (
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => void attempt(download)}
              >
                <Download size={17} />{t("Download backup")} </button>
            )}
            <label className="file-label">{t("Choose backup file")} <input
                type="file"
                accept=".json,application/json"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  void attempt(async () => {
                    if (file.size > maxBackupBytes) throw new Error(t("Choose a backup under 128 MB."))
                    setPreview({ backup: parseBackup(await file.text()), revision: ledger.revision })
                  })
                }}
              />
            </label>
          </div>
        </section>
        {!hostedLedger && (
          <section className="surface settings-card">
            <div className="section-heading">
              <div>
                <h2>{t("Browser storage")}</h2>
                <p>{t("Keep a backup in a protected location in case you clear site data or change browsers.")} </p>
              </div>
            </div>
            <button
              type="button"
              className="button"
              disabled={busy || !navigator.storage?.persist}
              onClick={() =>
                void attempt(async () => {
                  const granted =
                    (await navigator.storage.persisted()) || (await navigator.storage.persist())
                  setMessage(
                    granted
                      ? t("This browser granted persistent storage.")
                      : t("This browser did not grant persistent storage. Keep regular backups."),
                  )
                })
              }
            >
              <HardDrive size={17} />{t("Request persistent storage")} </button>
          </section>
        )}
        {ledger.currency && (
          <section className="surface settings-card">
            <div className="section-heading">
              <div>
                <h2>{t("Reset ledger")}</h2>
                <p>{t("Delete transactions, categories, planned items, and budget limits.")}</p>
              </div>
            </div>
            <button
              type="button"
              className="button danger-button"
              disabled={busy}
              onClick={() => {
                setError('')
                setMessage('')
                setResetRevision(ledger.revision)
              }}
            >{t("Reset ledger")} </button>
          </section>
        )}
      </div>
      {!inDialog && message && (
        <p className="status-banner" role="status">
          {message}
        </p>
      )}
      {!inDialog && error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {preview && (
        <Modal
          title={t("Restore a backup")}
          close={() => {
            if (!busy) {
              setPreview(null)
              setError('')
            }
          }}
        >
          <div className="form-stack">
            <p>
              {ledger.currency
                ? t("Restoring replaces all existing transactions, categories, plans, and currency settings.")
                : t("Review the ledger you are about to restore.")}
            </p>
            <dl className="preview-list">
              <div>
                <dt>{t("Currency")}</dt>
                <dd>{preview.backup.currency}</dd>
              </div>
              <div>
                <dt>{t("Transactions")}</dt>
                <dd>{preview.backup.entries.length}</dd>
              </div>
              <div>
                <dt>{t("Categories")}</dt>
                <dd>{preview.backup.categories.length}</dd>
              </div>
              <div>
                <dt>{t("Planned items")}</dt>
                <dd>{preview.backup.schedules.length}</dd>
              </div>
              <div>
                <dt>{t("Budget limits")}</dt>
                <dd>{preview.backup.limits.length}</dd>
              </div>
              {dateRange && (
                <div>
                  <dt>{t("Date range")}</dt>
                  <dd>
                    {dateRange.start} {t("to")} {dateRange.end}
                  </dd>
                </div>
              )}
            </dl>
            {preview.revision !== ledger.revision && (
              <p className="field-error" role="alert">{t("The ledger changed. Close this preview and choose the backup again.")} </p>
            )}
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            {message && <p role="status">{message}</p>}
            <div className="form-actions">
              {ledger.currency && (
                <button
                  type="button"
                  className="button"
                  disabled={busy}
                  onClick={() => void attempt(download)}
                >{t("Back up current ledger")} </button>
              )}
              <button
                type="button"
                className="button primary"
                disabled={busy || preview.revision !== ledger.revision}
                onClick={() =>
                  void attempt(async () => {
                    await run(() => restoreBackup(preview.backup, preview.revision), t("Backup restored."))
                    setPreview(null)
                  })
                }
              >{t("Restore ledger")} </button>
            </div>
          </div>
        </Modal>
      )}
      {resetRevision !== null && (
        <Modal
          title={t("Delete all ledger data?")}
          close={() => {
            if (!busy) {
              setResetRevision(null)
              setError('')
            }
          }}
        >
          <div className="form-stack">
            <p>{t("Download a backup first if you want to recover these records.")}</p>
            {resetRevision !== ledger.revision && (
              <p className="field-error" role="alert">{t("The ledger changed. Close this confirmation and review it again.")} </p>
            )}
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            {message && <p role="status">{message}</p>}
            <div className="form-actions">
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => void attempt(download)}
              >{t("Download backup")} </button>
              <button
                type="button"
                className="button danger-button"
                disabled={busy || resetRevision !== ledger.revision}
                onClick={() =>
                  void attempt(async () => {
                    await run(() => resetLedger(resetRevision), t("Ledger reset."))
                    setResetRevision(null)
                  })
                }
              >{t("Delete all data")} </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
