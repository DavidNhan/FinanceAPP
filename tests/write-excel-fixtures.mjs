import fs from 'node:fs/promises'
import { excelFiles, zipFiles } from '../src/excel.ts'
import { fixture } from './excel-fixture.ts'

const directory = new URL('../test-results/', import.meta.url)
await fs.mkdir(directory, { recursive: true })
for (const language of ['en', 'de']) {
  const name = language === 'en' ? 'ledger-test.xlsx' : 'ledger-de-test.xlsx'
  await fs.writeFile(new URL(name, directory), zipFiles(excelFiles(fixture, language, 2027)))
}
