import { currencyPrecision } from './currency.ts'
import type { Ledger } from './ledger.ts'
import { effectiveLimit, listOccurrences } from './planning.ts'

// A browser-only Office Open XML export. No ledger data leaves the device.
const xml = (value: unknown) => String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const relationships = (items: { id: string; type: string; target: string }[]) => `${declaration}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(i => `<Relationship Id="${i.id}" Type="${rel}/${i.type}" Target="${xml(i.target)}"/>`).join('')}</Relationships>`

// ZIP STORE keeps the exporter small and dependency-free. CRCs are required by Excel.
export function zipFiles(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder()
  const parts: Uint8Array[] = [], central: Uint8Array[] = []
  let offset = 0
  const header = (size: number) => new Uint8Array(size)
  const crc32 = (bytes: Uint8Array) => {
    let crc = 0xffffffff
    for (const byte of bytes) {
      crc ^= byte
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
    }
    return (crc ^ 0xffffffff) >>> 0
  }
  for (const [path, source] of Object.entries(files)) {
    const name = encoder.encode(path), data = encoder.encode(source), crc = crc32(data)
    const local = header(30), lv = new DataView(local.buffer)
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true)
    lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true)
    parts.push(local, name, data)
    const directory = header(46), dv = new DataView(directory.buffer)
    dv.setUint32(0, 0x02014b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 20, true)
    dv.setUint32(16, crc, true); dv.setUint32(20, data.length, true); dv.setUint32(24, data.length, true); dv.setUint16(28, name.length, true); dv.setUint32(42, offset, true)
    central.push(directory, name)
    offset += local.length + name.length + data.length
  }
  const end = header(22), ev = new DataView(end.buffer)
  const centralSize = central.reduce((sum, p) => sum + p.length, 0)
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, central.length / 2, true); ev.setUint16(10, central.length / 2, true); ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true)
  const result = new Uint8Array(offset + centralSize + end.length)
  let cursor = 0
  for (const part of [...parts, ...central, end]) { result.set(part, cursor); cursor += part.length }
  return result
}

export function excelFiles(ledger: Ledger, language: 'en' | 'de' = 'en', throughYear = Math.max(2027, new Date().getFullYear())) {
  if (!ledger.currency) throw new Error('Choose a ledger currency first.')
  if (!Number.isInteger(throughYear) || throughYear < 2027 || throughYear > 2100) throw new Error('Choose an export year between 2027 and 2100.')
  const de = language === 'de'
  const words = de
    ? ['Datum', 'Status', 'Kategorie', 'Beschreibung', 'Notiz', 'Einnahmen', 'Ausgaben', 'Erstattungen', 'Saldo']
    : ['Date', 'Status', 'Category', 'Description', 'Note', 'Income', 'Expenses', 'Refunds', 'Net']
  const actual = de ? 'Gebucht' : 'Actual', planned = de ? 'Geplant' : 'Planned'
  const scale = 10 ** currencyPrecision(ledger.currency)
  const years = new Set(Array.from({ length: throughYear - 2026 }, (_, i) => i + 2027))
  // Preserve all recorded history, even outside the requested planning horizon.
  for (const entry of ledger.entries) years.add(Number(entry.date.slice(0, 4)))
  if (years.size > 100) throw new Error('Excel export supports up to 100 recorded years. Use JSON for the complete backup.')
  // Excel retains 15 significant digits. Reject amounts that would silently lose minor units.
  const largestExactMinor = 999_999_999_999_999n
  if ([...ledger.entries, ...ledger.schedules, ...ledger.limits].some(row => BigInt(row.amountMinor) > largestExactMinor)) {
    throw new Error('An amount exceeds Excel precision. Use a JSON backup to preserve the exact amounts.')
  }
  const sortedYears = [...years].sort((a, b) => Number(a < 2027) - Number(b < 2027) || a - b)
  const names = new Map(ledger.categories.map(c => [c.id, c.name]))
  const files: Record<string, string> = {}
  const overrides: string[] = []
  let tableId = 0, chartId = 0
  let exportedRows = 0
  const add = (path: string, body: string, type?: string) => {
    files[path] = declaration + body
    if (type) overrides.push(`<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`)
  }
  const text = (ref: string, value: string, style = 0) => `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`
  const number = (ref: string, value: number, style = 2) => `<c r="${ref}" s="${style}"><v>${value}</v></c>`
  const formula = (ref: string, value: string, cached = 0) => `<c r="${ref}" s="4"><f>${xml(value)}</f><v>${cached}</v></c>`
  const precision = currencyPrecision(ledger.currency)
  add('xl/styles.xml', `<styleSheet xmlns="${ns}"><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;${xml(ledger.currency)}&quot; #,##0${precision ? '.' + '0'.repeat(precision) : ''};[Red](&quot;${xml(ledger.currency)}&quot; #,##0${precision ? '.' + '0'.repeat(precision) : ''})"/><numFmt numFmtId="165" formatCode="dd.mm.yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/><color rgb="FF243746"/></font><font><b/><sz val="12"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font><font><sz val="11"/><name val="Calibri"/><color rgb="FF165DCE"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF173F50"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE4F3ED"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="164" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="165" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`, 'spreadsheetml.styles')
  sortedYears.forEach((year, sheetIndex) => {
    const sheetId = sheetIndex + 1, sheetName = String(year).padStart(4, '0')
    const rows = new Map<number, string[]>()
    const heights = new Map<number, number>()
    const put = (row: number, ...cells: string[]) => rows.set(row, [...(rows.get(row) ?? []), ...cells])
    const merges: string[] = [], tables: string[] = [], sheetRels: { id: string; type: string; target: string }[] = [], drawingRels: { id: string; type: string; target: string }[] = [], anchors: string[] = [], validations: string[] = []
    put(1, text('A1', `${de ? 'Jahresübersicht' : 'Annual ledger'} ${year} · ${ledger.currency}`, 1)); merges.push('A1:O1')
    put(2, text('A2', de ? 'Blaue Beträge bearbeiten. Neue Zeilen innerhalb der Monatstabelle einfügen; Status auswählen. Grüne Zellen und Diagramme berechnen sich automatisch.' : 'Edit blue amounts. Insert new rows inside the monthly table; select a status. Green cells and charts recalculate automatically.')); merges.push('A2:O2')
    put(3, text('A3', de ? 'Monat durch Tabellenabschnitt bestimmt. Excel-Änderungen bleiben in dieser Datei; JSON für Wiederherstellung nutzen.' : 'Month is determined by the table section. Excel edits stay in this file; use JSON for app recovery.')); merges.push('A3:O3')
    put(4, ...words.slice(5).map((word, i) => text(String.fromCharCode(70 + i) + 4, word, 1)))
    const summaryRows: number[] = []
    let yearlyMinor = 0n
    let start = 7
    for (let month = 1; month <= 12; month++) {
      const prefix = `${sheetName}-${String(month).padStart(2, '0')}`
      const monthName = new Intl.DateTimeFormat(de ? 'de-CH' : 'en-GB', { month: 'long', timeZone: 'UTC' }).format(new Date(`${prefix}-01T00:00:00Z`))
      const entries = ledger.entries.filter(e => e.date.startsWith(prefix)).map(e => ({ ...e, status: actual }))
      const future = year >= 2027 ? listOccurrences(ledger.schedules, ledger.entries, { year, month }).filter(o => !o.entry && !o.skipped).map(o => ({ ...o.schedule, date: o.date, description: o.schedule.name, note: '', status: planned })) : []
      const records = [...entries, ...future].sort((a, b) => a.date.localeCompare(b.date))
      exportedRows += Math.max(16, records.length + 10)
      if (exportedRows > 100_000) throw new Error('This Excel export is too large. Choose a shorter planning horizon.')
      yearlyMinor += records.reduce((sum, record) => sum + BigInt(record.amountMinor), 0n)
      if (yearlyMinor > largestExactMinor) {
        throw new Error('An amount exceeds Excel precision. Use a JSON backup to preserve the exact amounts.')
      }
      const top = start, header = top + 2, first = header + 1, last = first + Math.max(16, records.length + 10) - 1, total = last + 2
      summaryRows.push(total)
      const table = `Month${++tableId}`
      put(top, text(`A${top}`, `${monthName} ${year}`, 1)); merges.push(`A${top}:I${top}`)
      put(header, ...words.map((w, i) => text(`${String.fromCharCode(65 + i)}${header}`, w, 1)))
      for (let r = first; r <= last; r++) {
        const record = records[r - first]
        if (record) heights.set(r, Math.max(21, Math.ceil(Math.max(record.description.length, record.note.length) / 27) * 17))
        const amounts = record ? [record.kind === 'income' ? record.amountMinor / scale : 0, record.kind === 'expense' ? record.amountMinor / scale : 0, record.kind === 'refund' ? record.amountMinor / scale : 0] : [0, 0, 0]
        put(r, ...(record ? [number(`A${r}`, (Date.parse(`${record.date}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400000, 3), text(`B${r}`, record.status), text(`C${r}`, names.get(record.categoryId) ?? ''), text(`D${r}`, record.description, 5), text(`E${r}`, record.note, 5)] : [text(`B${r}`, actual)]), ...amounts.map((v, i) => number(`${String.fromCharCode(70 + i)}${r}`, v)), formula(`I${r}`, `F${r}-G${r}+H${r}`, amounts[0] - amounts[1] + amounts[2]))
      }
      const totals = (status: string) => records.filter(r => r.status === status).reduce((s, r) => { s[r.kind === 'income' ? 0 : r.kind === 'expense' ? 1 : 2] += r.amountMinor / scale; return s }, [0, 0, 0])
      const actualTotals = totals(actual), plannedTotals = totals(planned)
      for (const [index, status] of [actual, planned].entries()) {
        const r = total + index, cache = index ? plannedTotals : actualTotals
        put(r, text(`E${r}`, status, 1), ...[5, 6, 7].map((col, i) => formula(`${String.fromCharCode(65 + col)}${r}`, `SUMIF(${table}[${words[1]}],E${r},${table}[${words[col]}])`, cache[i])), formula(`I${r}`, `F${r}-G${r}+H${r}`, cache[0] - cache[1] + cache[2]))
      }
      put(top + 1, text(`K${top + 1}`, de ? 'Gebuchter Monatsvergleich' : 'Actual monthly comparison', 1))
      for (let i = 0; i < 3; i++) put(top + 2 + i, text(`K${top + 2 + i}`, [words[5], de ? 'Nettoausgaben' : 'Net spending', words[8]][i]), formula(`L${top + 2 + i}`, [`F${total}`, `G${total}-H${total}`, `I${total}`][i], [actualTotals[0], actualTotals[1] - actualTotals[2], actualTotals[0] - actualTotals[1] + actualTotals[2]][i]))
      // Real chart references point at formula cells, so edits update the visualization in Excel.
      const chart = ++chartId
      const range = (col: string) => `'${sheetName}'!$${col}$${top + 2}:$${col}$${top + 4}`
      const labels = [words[5], de ? 'Nettoausgaben' : 'Net spending', words[8]]
      const values = [actualTotals[0], actualTotals[1] - actualTotals[2], actualTotals[0] - actualTotals[1] + actualTotals[2]]
      add(`xl/charts/chart${chart}.xml`, `<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><c:lang val="${de ? 'de-CH' : 'en-GB'}"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/>${['259875','DF7557','4A79BA'].map((color, i) => `<c:dPt><c:idx val="${i}"/><c:spPr><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></c:spPr></c:dPt>`).join('')}<c:cat><c:strRef><c:f>${xml(range('K'))}</c:f><c:strCache><c:ptCount val="3"/>${labels.map((v,i) => `<c:pt idx="${i}"><c:v>${xml(v)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef></c:cat><c:val><c:numRef><c:f>${xml(range('L'))}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="3"/>${values.map((v,i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')}</c:numCache></c:numRef></c:val></c:ser><c:axId val="1"/><c:axId val="2"/></c:barChart><c:catAx><c:axId val="1"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:tickLblPos val="nextTo"/><c:crossAx val="2"/><c:crosses val="autoZero"/></c:catAx><c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:numFmt formatCode="#,##0.##" sourceLinked="0"/><c:tickLblPos val="nextTo"/><c:crossAx val="1"/><c:crosses val="autoZero"/></c:valAx></c:plotArea><c:plotVisOnly val="1"/></c:chart></c:chartSpace>`, 'drawingml.chart')
      anchors.push(`<xdr:twoCellAnchor><xdr:from><xdr:col>10</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${top + 5}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>15</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${top + 18}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${chart}" name="${xml(monthName)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="${rel}" r:id="chart${chart}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`)
      drawingRels.push({ id: `chart${chart}`, type: 'chart', target: `../charts/chart${chart}.xml` })
      const limits = ledger.categories.filter(c => c.kind === 'spending').flatMap(c => { const limit = effectiveLimit(ledger.limits.filter(l => l.categoryId === c.id), prefix); return limit ? [{ name: c.name, amount: limit.amountMinor / scale }] : [] })
      if (limits.length) { put(top + 20, text(`K${top + 20}`, de ? 'Ausgabenlimits' : 'Spending limits', 1)); limits.forEach((l,i) => put(top + 21 + i, text(`K${top + 21 + i}`, l.name), number(`L${top + 21 + i}`, l.amount))) }
      add(`xl/tables/table${tableId}.xml`, `<table xmlns="${ns}" id="${tableId}" name="${table}" displayName="${table}" ref="A${header}:I${last}" totalsRowShown="0"><autoFilter ref="A${header}:I${last}"/><tableColumns count="9">${words.map((w,i) => `<tableColumn id="${i+1}" name="${xml(w)}">${i === 8 ? `<calculatedColumnFormula>[[#This Row],[${words[5]}]]]-[[#This Row],[${words[6]}]]]+[[#This Row],[${words[7]}]]]</calculatedColumnFormula>`.replaceAll(']]]', ']]') : ''}</tableColumn>`).join('')}</tableColumns><tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`, 'spreadsheetml.table')
      sheetRels.push({ id: table, type: 'table', target: `../tables/table${tableId}.xml` }); tables.push(`<tablePart r:id="${table}"/>`)
      validations.push(`<dataValidation type="list" allowBlank="0" showErrorMessage="1" sqref="B${first}:B${last}"><formula1>"${actual},${planned}"</formula1></dataValidation>`)
      start = Math.max(total + 4, top + 23 + limits.length)
    }
    put(5, text('E5', de ? 'Jahressumme gebucht' : 'Annual actual total', 1), ...['F','G','H','I'].map(col => formula(`${col}5`, summaryRows.map(r => `${col}${r}`).join('+'), ledger.entries.filter(e => Number(e.date.slice(0,4)) === year).reduce((s,e) => s + (col === 'F' ? (e.kind === 'income' ? e.amountMinor : 0) : col === 'G' ? (e.kind === 'expense' ? e.amountMinor : 0) : col === 'H' ? (e.kind === 'refund' ? e.amountMinor : 0) : e.kind === 'expense' ? -e.amountMinor : e.amountMinor), 0) / scale)))
    add(`xl/drawings/drawing${sheetId}.xml`, `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${anchors.join('')}</xdr:wsDr>`, 'drawing')
    files[`xl/drawings/_rels/drawing${sheetId}.xml.rels`] = relationships(drawingRels)
    sheetRels.push({ id: 'drawing', type: 'drawing', target: `../drawings/drawing${sheetId}.xml` })
    files[`xl/worksheets/_rels/sheet${sheetId}.xml.rels`] = relationships(sheetRels)
    add(`xl/worksheets/sheet${sheetId}.xml`, `<worksheet xmlns="${ns}" xmlns:r="${rel}"><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="21"/><cols><col min="1" max="1" width="14" customWidth="1"/><col min="2" max="2" width="13" customWidth="1"/><col min="3" max="3" width="21" customWidth="1"/><col min="4" max="5" width="30" customWidth="1"/><col min="6" max="9" width="20" customWidth="1"/><col min="10" max="10" width="3" customWidth="1"/><col min="11" max="11" width="32" customWidth="1"/><col min="12" max="15" width="16" customWidth="1"/></cols><sheetData>${[...rows].sort(([a],[b]) => a-b).map(([r,cells]) => `<row r="${r}" ht="${heights.get(r) ?? 21}" customHeight="1">${cells.join('')}</row>`).join('')}</sheetData><mergeCells count="${merges.length}">${merges.map(r => `<mergeCell ref="${r}"/>`).join('')}</mergeCells><dataValidations count="${validations.length}">${validations.join('')}</dataValidations><drawing r:id="drawing"/><tableParts count="12">${tables.join('')}</tableParts></worksheet>`, 'spreadsheetml.worksheet')
  })
  add('xl/workbook.xml', `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sortedYears.map((year,i) => `<sheet name="${String(year).padStart(4,'0')}" sheetId="${i+1}" r:id="sheet${i+1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1" forceFullCalc="1" calcMode="auto"/></workbook>`, 'spreadsheetml.sheet.main')
  files['xl/_rels/workbook.xml.rels'] = relationships([...sortedYears.map((_,i) => ({ id: `sheet${i+1}`, type: 'worksheet', target: `worksheets/sheet${i+1}.xml` })), { id: 'styles', type: 'styles', target: 'styles.xml' }])
  files['_rels/.rels'] = relationships([{ id: 'workbook', type: 'officeDocument', target: 'xl/workbook.xml' }])
  files['[Content_Types].xml'] = `${declaration}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides.join('')}</Types>`
  return files
}

export function exportExcel(ledger: Ledger, language: 'en' | 'de', throughYear?: number) {
  return new Blob([zipFiles(excelFiles(ledger, language, throughYear))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
