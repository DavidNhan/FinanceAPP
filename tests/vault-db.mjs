import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const schema = readFileSync(new URL('../drizzle/0000_ledger_vault.sql', import.meta.url), 'utf8')

export function testVaultDatabase() {
  const db = new DatabaseSync(':memory:')
  db.exec(schema)
  return {
    db,
    prepare(query) {
      const statement = db.prepare(query)
      return {
        bind(...values) {
          return {
            all: async () => ({ results: statement.all(...values) }),
            run: () => statement.run(...values),
          }
        },
      }
    },
    async batch(statements) {
      db.exec('BEGIN')
      try {
        const results = statements.map((statement) => ({ meta: statement.run() }))
        db.exec('COMMIT')
        return results
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
}
