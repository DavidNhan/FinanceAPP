import { isVault, maxVaultBytes } from '../src/sync-crypto.ts'

type BindValue = string | number

interface Statement {
  bind(...values: BindValue[]): Statement
  all<T>(): Promise<{ results: T[] }>
}

export interface VaultDatabase {
  prepare(query: string): Statement
  batch(statements: Statement[]): Promise<{ meta: { changes: number } }[]>
  withSession?(constraint: 'first-primary'): VaultDatabase
}

const secureHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}
const chunkSize = 256 * 1024

function response(body: string | null, status: number, headers: HeadersInit = {}) {
  return new Response(body, { status, headers: { ...secureHeaders, ...headers } })
}

function revisionHeaders(revision: number) {
  return { ETag: `"${revision}"`, 'X-Ledger-Revision': String(revision) }
}

function json(body: string, status: number, revision?: number) {
  return response(body, status, {
    'Content-Type': 'application/json',
    ...(revision === undefined ? {} : revisionHeaders(revision)),
  })
}

function parseETag(value: string | null): number | undefined {
  const match = value?.match(/^"(0|[1-9]\d*)"$/)
  if (!match) return
  const revision = Number(match[1])
  return Number.isSafeInteger(revision) && revision < Number.MAX_SAFE_INTEGER ? revision : undefined
}

async function getVault(db: VaultDatabase, owner: string, known: number | undefined) {
  const { results } = await db
    .prepare(
      `
    SELECT vault.revision, part.position, part.payload
    FROM ledger_vault vault
    LEFT JOIN ledger_vault_part part ON part.owner_id = vault.owner_id AND vault.revision <> ?
    WHERE vault.owner_id = ? ORDER BY part.position
  `,
    )
    .bind(known ?? -1, owner)
    .all<{ revision: number; position: number | null; payload: string | null }>()
  const revision = results[0]?.revision ?? 0
  if (revision === known) return response(null, 304, revisionHeaders(revision))
  if (revision === 0) return json('null', 200, 0)
  if (results.some(({ position, payload }, index) => index !== position || !payload)) {
    return json('{"error":"incomplete-vault"}', 503)
  }
  return json(results.map(({ payload }) => payload).join(''), 200, revision)
}

async function readBody(request: Request): Promise<string | undefined> {
  if (Number(request.headers.get('Content-Length')) > maxVaultBytes || !request.body) return
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const texts: string[] = []
  let bytes = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > maxVaultBytes) {
      await reader.cancel()
      return
    }
    texts.push(decoder.decode(value, { stream: true }))
  }
  texts.push(decoder.decode())
  return texts.join('')
}

async function putVault(request: Request, db: VaultDatabase, owner: string) {
  if (request.headers.get('Origin') !== new URL(request.url).origin)
    return json('{"error":"origin"}', 403)
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json')
    return json('{"error":"content-type"}', 415)
  const expected = parseETag(request.headers.get('If-Match'))
  if (expected === undefined) return json('{"error":"revision-required"}', 428)

  let serialized: string
  try {
    const body = await readBody(request)
    if (body === undefined) return json('{"error":"size"}', 413)
    const value: unknown = JSON.parse(body)
    if (!isVault(value)) return json('{"error":"vault-format"}', 400)
    const { version, salt, iv, ciphertext } = value
    serialized = JSON.stringify({ version, salt, iv, ciphertext })
  } catch {
    return json('{"error":"vault-format"}', 400)
  }

  const writeId = crypto.randomUUID()
  const next = expected + 1
  const update =
    expected === 0
      ? db
          .prepare(
            'INSERT INTO ledger_vault(owner_id, revision, write_id) VALUES (?, ?, ?) ON CONFLICT(owner_id) DO NOTHING',
          )
          .bind(owner, next, writeId)
      : db
          .prepare(
            'UPDATE ledger_vault SET revision = ?, write_id = ? WHERE owner_id = ? AND revision = ?',
          )
          .bind(next, writeId, owner, expected)
  // Every part change is conditional on this write winning the revision check in the same D1 batch.
  const statements = [
    update,
    db
      .prepare(
        `
    DELETE FROM ledger_vault_part WHERE owner_id = ?
      AND EXISTS (SELECT 1 FROM ledger_vault WHERE owner_id = ? AND write_id = ?)
  `,
      )
      .bind(owner, owner, writeId),
  ]
  for (let offset = 0; offset < serialized.length; offset += chunkSize) {
    statements.push(
      db
        .prepare(
          `
      INSERT INTO ledger_vault_part(owner_id, position, payload)
      SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM ledger_vault WHERE owner_id = ? AND write_id = ?)
    `,
        )
        .bind(owner, offset / chunkSize, serialized.slice(offset, offset + chunkSize), owner, writeId),
    )
  }
  const [updated] = await db.batch(statements)
  if (updated.meta.changes !== 1) return json('{"error":"revision-conflict"}', 412)
  return response(null, 204, revisionHeaders(next))
}

export async function handleVault(
  request: Request,
  binding: VaultDatabase | undefined,
): Promise<Response> {
  // The private Sites gateway supplies this header after sign-in. The request body supplies no owner ID.
  const owner = request.headers.get('oai-authenticated-user-id')
  if (!owner || !owner.trim()) return json('{"error":"sign-in-required"}', 401)
  if (!binding) return json('{"error":"storage-unavailable"}', 503)
  try {
    const db = binding.withSession?.('first-primary') ?? binding
    if (request.method === 'GET')
      return await getVault(db, owner, parseETag(request.headers.get('If-None-Match')))
    if (request.method === 'PUT') return await putVault(request, db, owner)
    return response(null, 405, { Allow: 'GET, PUT' })
  } catch {
    return json('{"error":"storage-unavailable"}', 503)
  }
}
