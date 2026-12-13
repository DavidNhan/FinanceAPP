import { parseBackup } from './backup.ts'
import type { Ledger } from './ledger.ts'

export interface Vault {
  version: 1
  salt: string
  iv: string
  ciphertext: string
}

export const maxVaultBytes = 12 * 1024 * 1024
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })

export function emptyLedger(revision = 0): Ledger {
  return { currency: null, revision, categories: [], entries: [], schedules: [], limits: [] }
}

function encode(bytes: Uint8Array): string {
  let text = ''
  for (let start = 0; start < bytes.length; start += 16384) {
    text += String.fromCharCode(...bytes.subarray(start, start + 16384))
  }
  return btoa(text)
}

function decode(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (character) => character.charCodeAt(0))
}

export function newSalt(): string {
  return encode(crypto.getRandomValues(new Uint8Array(16)))
}

export function isVault(value: unknown): value is Vault {
  if (typeof value !== 'object' || value === null) return false
  const vault = value as Partial<Vault>
  return (
    vault.version === 1 &&
    typeof vault.salt === 'string' &&
    /^[A-Za-z0-9+/]{22}==$/.test(vault.salt) &&
    typeof vault.iv === 'string' &&
    /^[A-Za-z0-9+/]{16}$/.test(vault.iv) &&
    typeof vault.ciphertext === 'string' &&
    vault.ciphertext.length >= 24 &&
    vault.ciphertext.length <= maxVaultBytes &&
    vault.ciphertext.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(vault.ciphertext)
  )
}

export async function deriveVaultKey(passphrase: string, salt: string): Promise<CryptoKey> {
  const input = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: decode(salt), iterations: 600_000, hash: 'SHA-256' },
    input,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

function associatedData(salt: string, revision: number) {
  return encoder.encode(`ledger-vault:v1:${salt}:${revision}`)
}

export async function sealLedger(ledger: Ledger, key: CryptoKey, salt: string): Promise<Vault> {
  const { revision, ...data } = ledger
  const plaintext = encoder.encode(
    JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), ...data }),
  )
  if (Math.ceil((plaintext.byteLength + 16) / 3) * 4 + 128 > maxVaultBytes) {
    throw new Error(
      'This ledger is too large for a single server save. Keep your backup before removing old entries.',
    )
  }
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: associatedData(salt, revision) },
    key,
    plaintext,
  )
  return { version: 1, salt, iv: encode(iv), ciphertext: encode(new Uint8Array(encrypted)) }
}

export async function openLedger(vault: Vault, key: CryptoKey, revision: number): Promise<Ledger> {
  let text: string
  try {
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: decode(vault.iv), additionalData: associatedData(vault.salt, revision) },
      key,
      decode(vault.ciphertext),
    )
    text = decoder.decode(decrypted)
  } catch {
    throw new Error('The ledger could not be unlocked. Check your passphrase.')
  }
  // A new or reset vault has no currency yet, but it still has an encrypted server record.
  const data = JSON.parse(text)
  if (
    data?.version === 2 &&
    data.currency === null &&
    [data.entries, data.categories, data.schedules, data.limits].every(
      (records) => Array.isArray(records) && records.length === 0,
    )
  ) {
    return emptyLedger(revision)
  }
  const { currency, entries, categories, schedules, limits } = parseBackup(text)
  return { revision, currency, entries, categories, schedules, limits }
}
