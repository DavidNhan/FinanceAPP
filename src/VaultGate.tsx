import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { LockKeyhole } from 'lucide-react'
import { hasRemoteLedger, lockLedger, SignInRequiredError, unlockLedger } from './sync.ts'
import { errorMessage } from './ui.tsx'

export const privateLedgerUrl = 'https://ledger-finance-preview.wiseagate10.chatgpt.site/'

export function LedgerLanding() {
  return (
    <main className="vault-page">
      <section className="surface vault-card">
        <span className="brand-mark">
          <LockKeyhole size={23} />
        </span>
        <h1>Ledger</h1>
        <p>Open your private ledger to save and sync your budget across computers.</p>
        <a className="button primary" href={privateLedgerUrl}>
          Open private synced Ledger
        </a>
        <p>
          Have entries from the original version? Open the browser ledger and download a backup from
          Settings.
        </p>
        <a className="text-button" href="?local=1#settings">
          Open browser ledger to export
        </a>
      </section>
    </main>
  )
}

export function VaultGate({ renderLedger }: { renderLedger: (lock: () => void) => ReactNode }) {
  const [unlocked, setUnlocked] = useState(false)
  const [exists, setExists] = useState<boolean | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [passphrase, setPassphrase] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<{ text: string; signIn: boolean } | null>(null)

  useEffect(() => {
    let active = true
    hasRemoteLedger().then(
      (found) => {
        if (active) {
          setFailure(null)
          setExists(found)
        }
      },
      (error: unknown) => {
        if (active)
          setFailure({ text: errorMessage(error), signIn: error instanceof SignInRequiredError })
      },
    )
    return () => {
      active = false
    }
  }, [attempt])

  const lock = useCallback(() => {
    lockLedger()
    setExists(null)
    setFailure(null)
    setUnlocked(false)
    setAttempt((current) => current + 1)
  }, [])

  async function submit() {
    if (exists === null || busy) return
    setFailure(null)
    if (!exists && passphrase !== confirmation) {
      setFailure({ text: 'The passphrases do not match.', signIn: false })
      return
    }
    setBusy(true)
    try {
      await unlockLedger(passphrase, !exists)
      setPassphrase('')
      setConfirmation('')
      setUnlocked(true)
    } catch (error) {
      setFailure({ text: errorMessage(error), signIn: error instanceof SignInRequiredError })
    } finally {
      setBusy(false)
    }
  }

  if (unlocked) return renderLedger(lock)
  return (
    <main className="vault-page">
      <section className="surface vault-card">
        <span className="brand-mark">
          <LockKeyhole size={23} />
        </span>
        <h1>Private ledger</h1>
        {exists === null && !failure && <p role="status">Checking your encrypted ledger…</p>}
        {exists !== null && !failure?.signIn && (
          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault()
              void submit()
            }}
          >
            <p>
              {exists
                ? 'Enter your ledger passphrase to open your synced budget.'
                : 'Choose a separate passphrase. Your browser uses it to encrypt the ledger before saving it to the server.'}
            </p>
            <label>
              Ledger passphrase
              <input
                required
                type="password"
                autoComplete={exists ? 'current-password' : 'new-password'}
                minLength={exists ? 1 : 12}
                maxLength={1024}
                value={passphrase}
                onChange={(event) => setPassphrase(event.target.value)}
              />
            </label>
            {!exists && (
              <>
                <label>
                  Confirm passphrase
                  <input
                    required
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={1024}
                    value={confirmation}
                    onChange={(event) => setConfirmation(event.target.value)}
                  />
                </label>
                <p className="inline-note">
                  Use at least 12 characters and save the passphrase somewhere safe. You’ll need it on
                  each device, and it can’t be recovered.
                </p>
              </>
            )}
            <button className="button primary" disabled={busy}>
              {busy ? 'Connecting…' : exists ? 'Unlock ledger' : 'Create private ledger'}
            </button>
          </form>
        )}
        {failure && (
          <p className="field-error" role="alert">
            {failure.text}
          </p>
        )}
        {failure?.signIn && (
          <a className="button primary" href="/signin-with-chatgpt?return_to=%2F" target="_top">
            Sign in with ChatGPT
          </a>
        )}
        {failure && !failure.signIn && (
          <button
            type="button"
            className="button"
            onClick={() => {
              setFailure(null)
              setExists(null)
              setAttempt((current) => current + 1)
            }}
          >
            Check the server again
          </button>
        )}
      </section>
    </main>
  )
}
