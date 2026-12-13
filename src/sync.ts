import type { Ledger } from './ledger.ts'
import { deriveVaultKey, emptyLedger, isVault, newSalt, openLedger, sealLedger } from './sync-crypto.ts'
import type { Vault } from './sync-crypto.ts'

interface RemoteLedger {
  revision: number
  vault: Vault | null
}

export const hostedLedger = import.meta.env.MODE === 'synced'
const endpoint = '/api/ledger'

export class StaleLedgerError extends Error {
  constructor() {
    super('The ledger changed on another tab or device. Review the updated ledger and try again.')
  }
}

export class SignInRequiredError extends Error {
  constructor() {
    super('Sign in to your private Site to access the server ledger.')
  }
}

async function send(init: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(endpoint, {
      ...init,
      credentials: 'same-origin',
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new Error('Could not reach the ledger server. Check your connection and try again.')
  }
  if (response.type === 'opaqueredirect' || response.status === 401 || response.status === 403)
    throw new SignInRequiredError()
  return response
}

function readRevision(response: Response): number {
  const value = response.headers.get('X-Ledger-Revision') ?? response.headers.get('ETag')?.match(/^(?:W\/)?"(\d+)"$/)?.[1]
  const revision = value && /^\d+$/.test(value) ? Number(value) : Number.NaN
  if (!Number.isSafeInteger(revision) || revision < 0)
    throw new Error('The server returned an invalid revision.')
  return revision
}

async function getRemote(revision?: number): Promise<RemoteLedger | null> {
  const response = await send({
    headers: revision === undefined ? {} : { 'If-None-Match': `"${revision}"` },
  })
  if (response.status === 304) return null
  if (!response.ok) throw new Error('The server could not load the ledger. Try again shortly.')
  const current = readRevision(response)
  const value: unknown = await response.json()
  if (current === 0 && value === null) return { revision: 0, vault: null }
  if (current > 0 && isVault(value)) return { revision: current, vault: value }
  throw new Error('The server returned an invalid encrypted ledger.')
}

async function putRemote(expected: number, vault: Vault): Promise<void> {
  const response = await send({
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'If-Match': `"${expected}"` },
    body: JSON.stringify(vault),
  })
  if (response.status === 409 || response.status === 412) throw new StaleLedgerError()
  if (response.status === 413) throw new Error('This ledger exceeds the server save limit.')
  if (!response.ok || readRevision(response) !== expected + 1) {
    throw new Error('The server did not confirm the save. Review your ledger before retrying.')
  }
}

interface Session {
  key: CryptoKey
  salt: string
  ledger: Ledger
}

let session: Session | undefined

export async function hasRemoteLedger(): Promise<boolean> {
  return Boolean((await getRemote())?.vault)
}

export async function unlockLedger(passphrase: string, create: boolean) {
  const remote = await getRemote()
  if (!remote) throw new Error('Could not check for an existing ledger.')
  if (remote.vault && create)
    throw new Error('A private ledger already exists. Unlock it with its existing passphrase.')
  if (!remote.vault && !create) throw new Error('Create your private ledger first.')
  const salt = remote.vault?.salt ?? newSalt()
  const key = await deriveVaultKey(passphrase, salt)
  if (remote.vault) {
    session = { salt, key, ledger: await openLedger(remote.vault, key, remote.revision) }
    return
  }
  const ledger = emptyLedger(1)
  await putRemote(0, await sealLedger(ledger, key, salt))
  session = { salt, key, ledger }
}

export function lockLedger() {
  session = undefined
}

function unlocked() {
  if (!session) throw new Error('Unlock your ledger first.')
  return session
}

export async function readSyncedLedger(): Promise<Ledger> {
  const state = unlocked()
  const remote = await getRemote(state.ledger.revision)
  if (remote && remote.revision > state.ledger.revision) {
    if (!remote.vault || remote.vault.salt !== state.salt)
      throw new Error('The encrypted ledger changed. Lock it and unlock it again.')
    const next = await openLedger(remote.vault, state.key, remote.revision)
    if (next.revision > state.ledger.revision) state.ledger = next
  }
  return state.ledger
}

export async function changeSyncedLedger(expected: number, apply: (before: Ledger) => Ledger) {
  const state = unlocked()
  if (state.ledger.revision !== expected) throw new StaleLedgerError()
  const after = apply(state.ledger)
  const vault = await sealLedger(after, state.key, state.salt)
  if (session !== state) throw new Error('The ledger was locked before this change could be saved.')
  await putRemote(expected, vault)
  if (after.revision > state.ledger.revision) state.ledger = after
}
