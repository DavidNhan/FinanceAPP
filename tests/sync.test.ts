import assert from 'node:assert/strict'
import test from 'node:test'
import { handleVault } from '../server/vault-api.ts'
import { deriveVaultKey, emptyLedger, newSalt, openLedger, sealLedger } from '../src/sync-crypto.ts'
import { testVaultDatabase } from './vault-db.mjs'

test('a valid vault opens on another device under the same passphrase and revision', async () => {
  const salt = newSalt()
  const password = 'my fictional personal vault passphrase'
  const key = await deriveVaultKey(password, salt)
  const ledger = { ...emptyLedger(2), currency: 'CHF' }
  const encrypted = await sealLedger(ledger, key, salt)
  assert.notEqual((await sealLedger(ledger, key, salt)).iv, encrypted.iv)
  assert.equal(JSON.stringify(encrypted).includes('"currency":"CHF"'), false)
  assert.deepEqual(await openLedger(encrypted, await deriveVaultKey(password, salt), 2), ledger)
  await assert.rejects(
    openLedger(encrypted, await deriveVaultKey('incorrect passphrase', salt), 2),
    /could not be unlocked/,
  )
  await assert.rejects(openLedger(encrypted, key, 3), /could not be unlocked/)
})

test('the API requires identity, uses one record per account, and rejects stale saves', async () => {
  const database = testVaultDatabase()
  const url = 'https://ledger.test/api/ledger'
  const vault = await sealLedger(
    emptyLedger(1),
    await deriveVaultKey('example-testing-secret-2026', 'AAECAwQFBgcICQoLDA0ODw=='),
    'AAECAwQFBgcICQoLDA0ODw==',
  )
  const send = (
    owner?: string,
    method = 'GET',
    expected = 0,
    origin = 'https://ledger.test',
    body = vault,
  ) =>
    handleVault(
      new Request(url, {
        method,
        headers: {
          ...(owner ? { 'oai-authenticated-user-id': owner } : {}),
          Origin: origin,
          'Content-Type': 'application/json',
          'If-Match': `"${expected}"`,
        },
        ...(method === 'PUT' ? { body: JSON.stringify(body) } : {}),
      }),
      database,
    )
  assert.equal((await send()).status, 401)
  assert.equal((await send(undefined, 'PUT')).status, 401)
  assert.equal((await send('account-a', 'PUT', 0, 'https://other.test')).status, 403)
  const firstSave = await send('account-a', 'PUT')
  assert.equal(firstSave.status, 204)
  assert.equal(firstSave.headers.get('ETag'), '"1"')
  assert.equal((await send('account-a', 'PUT')).status, 412)
  const secondAccount = await send('account-b')
  assert.equal(secondAccount.headers.get('ETag'), '"0"')
  assert.equal(await secondAccount.json(), null)
  const original = await send('account-a')
  assert.deepEqual(await original.json(), vault)
  assert.equal(original.headers.get('Cache-Control'), 'private, no-store')
  assert.equal(
    (
      await handleVault(
        new Request(url, {
          headers: { 'oai-authenticated-user-id': 'account-a', 'If-None-Match': '"1"' },
        }),
        database,
      )
    ).status,
    304,
  )

  // A payload larger than one D1 row is split, read in order, and replaced atomically.
  const replacement = { ...vault, ciphertext: 'A'.repeat(700_000) }
  assert.equal((await send('account-a', 'PUT', 1, 'https://ledger.test', replacement)).status, 204)
  assert.deepEqual(await (await send('account-a')).json(), replacement)
  assert.equal(await (await send('account-b')).json(), null)
  database.db.close()
})
