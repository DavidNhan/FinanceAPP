import test from 'node:test'
import assert from 'node:assert/strict'
import { excelFiles, zipFiles } from '../src/excel.ts'
import { fixture } from './excel-fixture.ts'

test('Excel exports a complete year in monthly order with formula totals and live charts', () => {
  const files = excelFiles(fixture, 'en', 2027)
  const sheet = files['xl/worksheets/sheet1.xml']
  assert.match(files['xl/workbook.xml'], /name="2027"/)
  assert.match(files['xl/workbook.xml'], /calcMode="auto"/)
  assert.equal(Object.keys(files).filter(f => /^xl\/charts\/chart\d+.xml$/.test(f)).length, 12)
  assert.equal(Object.keys(files).filter(f => /^xl\/tables\/table\d+.xml$/.test(f)).length, 12)
  assert.ok(sheet.indexOf('January 2027') < sheet.indexOf('February 2027'))
  assert.ok(sheet.indexOf('February 2027') < sheet.indexOf('December 2027'))
  assert.match(sheet, /SUMIF\(Month1\[Status\],E27,Month1\[Income\]\)/)
  assert.match(sheet, /<c r="I27" s="4"><f>F27-G27\+H27<\/f><v>2749.25<\/v>/)
  assert.match(sheet, /A &amp; B &lt;test&gt;/)
  assert.match(sheet, /t="inlineStr"><is><t xml:space="preserve">=HYPERLINK/)
  assert.equal((sheet.match(/>Rent<\/t>/g) ?? []).length, 11, 'the recorded January plan is not duplicated')
  assert.match(files['xl/charts/chart1.xml'], /&apos;|2027/)
  assert.match(files['xl/charts/chart1.xml'], /\$L\$9:\$L\$11/)
  assert.match(files['xl/tables/table1.xml'], /calculatedColumnFormula/)
  const bytes = zipFiles(files)
  assert.equal(new DataView(bytes.buffer).getUint32(0, true), 0x04034b50)
})

test('exports preserve history, language, empty months, and currency precision', () => {
  const files = excelFiles({ ...fixture, entries: [...fixture.entries, { ...fixture.entries[0], id: 'old', date: '2026-12-31' }, { ...fixture.entries[0], id: 'future', date: '2030-01-01' }] }, 'de', 2028)
  for (const year of [2026, 2027, 2028, 2030]) assert.match(files['xl/workbook.xml'], new RegExp(`name="${year}"`))
  assert.ok(Object.values(files).some(xml => xml.includes('Januar 2027')))
  assert.ok(Object.values(files).some(xml => xml.includes('Month1[Status]')))
  assert.match(excelFiles({ ...fixture, currency: 'JPY' }, 'en', 2027)['xl/styles.xml'], /#,##0;/)
  assert.match(excelFiles({ ...fixture, currency: 'KWD' }, 'en', 2027)['xl/styles.xml'], /#,##0.000;/)
  assert.throws(() => excelFiles(fixture, 'en', 2026))
  assert.throws(() => excelFiles(fixture, 'en', 2101))
  assert.throws(() => excelFiles({ ...fixture, entries: [{ ...fixture.entries[0], amountMinor: Number.MAX_SAFE_INTEGER }] }), /precision/)
})
