$ErrorActionPreference = 'Stop'
$testDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../test-results'))
& node (Join-Path $PSScriptRoot 'write-excel-fixtures.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Could not create Excel test fixtures.' }
$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
function Assert-Value($actual, $expected, $message) {
  if ($actual -ne $expected) { throw "$message : expected $expected, got $actual" }
}
try {
  $book = $excel.Workbooks.Open((Join-Path $testDirectory 'ledger-test.xlsx'))
  $excel.CalculateFullRebuild()
  $sheet = $book.Worksheets.Item(1)
  Assert-Value $sheet.ListObjects.Count 12 'Monthly tables'
  Assert-Value $sheet.ChartObjects().Count 12 'Monthly charts'
  Assert-Value $sheet.Range('I27').Value2 2749.25 'January net'
  Assert-Value $sheet.Range('I5').Value2 2775 'Annual net'
  Assert-Value $sheet.Range('G52').Value2 1250.75 'February planned spending'
  Assert-Value $sheet.Range('D11').HasFormula $false 'Formula-like description remains text'
  $sheet.Range('F10').Value2 = 4500
  $excel.CalculateFullRebuild()
  Assert-Value $sheet.Range('I27').Value2 3249.25 'January recalculates after edit'
  Assert-Value $sheet.Range('I5').Value2 3275 'Annual recalculates after edit'
  $values = $sheet.ChartObjects(1).Chart.SeriesCollection(1).Values
  Assert-Value $values.GetValue($values.GetLowerBound(0)) 4500 'Chart recalculates after edit'
  $sheet.Range('F12').Value2 = 100
  $excel.CalculateFullRebuild()
  Assert-Value $sheet.Range('I5').Value2 3375 'Blank input row updates totals'
  $sheet.Range('F10').Value2 = 4000
  $sheet.Range('F12').Value2 = 0
  $excel.CalculateFullRebuild()
  $sheet.ChartObjects(1).Chart.Export((Join-Path $testDirectory 'chart.png')) | Out-Null
  $sheet.Range('A1:O28').CopyPicture(1, 2)
  Start-Sleep -Milliseconds 500
  $picture = $sheet.ChartObjects().Add(0, 0, $sheet.Range('A1:O28').Width, $sheet.Range('A1:O28').Height)
  $picture.Activate() | Out-Null
  $picture.Chart.Paste()
  Start-Sleep -Milliseconds 500
  $picture.Chart.Refresh()
  $picture.Chart.Export((Join-Path $testDirectory 'excel-preview.png')) | Out-Null
  $picture.Delete()
  $added = $sheet.ListObjects.Item(1).ListRows.Add(3)
  $added.Range.Cells.Item(1,2).Value2 = 'Actual'
  $added.Range.Cells.Item(1,6).Value2 = 500
  $excel.CalculateFullRebuild()
  Assert-Value $sheet.Range('I5').Value2 3275 'Inserted table row updates annual total'
  Assert-Value $added.Range.Cells.Item(1,9).Value2 500 'Inserted table row inherits formula'
  $errors = 0
  foreach ($cell in $sheet.UsedRange.Cells) {
    if ($cell.HasFormula -and $cell.Text -match '^#(REF!|DIV/0!|VALUE!|NAME\?|N/A|NUM!|NULL!)') { $errors++ }
  }
  Assert-Value $errors 0 'Formula errors'
  $germanBook = $excel.Workbooks.Open((Join-Path $testDirectory 'ledger-de-test.xlsx'))
  $germanSheet = $germanBook.Worksheets.Item(1)
  $excel.CalculateFullRebuild()
  Assert-Value $germanSheet.Range('I27').Value2 2749.25 'German formula totals'
  $germanSheet.Range('F10').Value2 = 5000
  $excel.CalculateFullRebuild()
  Assert-Value $germanSheet.Range('I5').Value2 3775 'German totals recalculate'
  $germanBook.Close($false)
  Write-Output 'PASS: Excel opened the workbook, recalculated edits and charts, expanded a table, and found no formula errors.'
} finally {
  if ($book) { $book.Close($false) }
  $excel.Quit()
  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel) | Out-Null
}
