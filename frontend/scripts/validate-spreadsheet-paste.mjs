import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const src=await readFile(new URL('../src/core/spreadsheetPaste.ts',import.meta.url),'utf8')
const js=ts.transpileModule(src,{compilerOptions:{target:'ES2020',module:'ES2020'}}).outputText
const M=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
const n=M.parseSpreadsheetNumber
assert.equal(n('1,234.5'),1234.5);assert.equal(n('1٬234٫5'),1234.5);assert.equal(n('۱٬۲۳۴٫۵'),1234.5)
assert.equal(n('(1,234)'),-1234);assert.equal(n('−12'),-12);assert.equal(n('12%'),12);assert.equal(n(' 7 '),7)
assert.equal(n('1.234.567,5'),1234567.5);assert.equal(n('1,234,567'),1234567);assert.equal(n('3,5'),3.5);assert.equal(n('1 234 567'),1234567)
assert.equal(n(''),null);assert.equal(n('abc'),null);assert.equal(n('12abc'),null);assert.equal(n('-'),null);assert.equal(n('۰'),0)
for(const [j,g] of [[[1401,7,1],'2022-09-23'],[[1401,12,29],'2023-03-20'],[[1402,12,29],'2024-03-19'],[[1403,1,1],'2024-03-20'],[[1403,12,30],'2025-03-20'],[[1404,12,29],'2026-03-20'],[[1417,12,29],'2039-03-20']]){assert.equal(M.parseSpreadsheetDate(j.join('/')),g,j.join('/'))}
assert.equal(M.parseSpreadsheetDate('۱۴۰۲/۷/۵'),'2023-09-27');assert.equal(M.parseSpreadsheetDate('۱۴۰۴/۰۲/۱۱'),'2025-05-01');assert.equal(M.parseSpreadsheetDate('2024-13-01'),null);assert.equal(M.parseSpreadsheetDate('2024-03-01'),'2024-03-01');assert.equal(M.parseSpreadsheetDate('x'),null)
assert.deepEqual(M.parseClipboardGrid('1\t2\n3\t4\n'),[['1','2'],['3','4']])
assert.deepEqual(M.parseClipboardGrid('a\r\nb\r\n'),[['a'],['b']])
assert.deepEqual(M.parseClipboardGrid('"x\ny"\t"q""r"\n5\t6'),[['x\ny','q"r'],['5','6']])
assert.deepEqual(M.parseClipboardGrid('7'),[['7']]);assert.deepEqual(M.parseClipboardGrid('1\t\t3'),[['1','','3']])
assert.equal(M.describeSummary({filled:6,skipped:0,addedRows:2,truncatedRows:0}).tone,'ok')
assert.equal(M.describeSummary({filled:6,skipped:1,addedRows:0,truncatedRows:0}).tone,'warn')
assert.equal(M.normalizeHeader('مالیات فروش (%)'),M.normalizeHeader('مالیات  فروش'));assert.equal(M.normalizeHeader('قيمت واحد'),M.normalizeHeader('قیمت واحد'))
const keys=['text:دوره','number:مقدار فروش','number:قیمت خالص واحد','number:مالیات فروش (%)','text:مرجع قانونی نرخ مالیات فروش']
assert.equal(M.matchHeader('مقدار فروش',keys),'number:مقدار فروش');assert.equal(M.matchHeader('قیمت',keys),'number:قیمت خالص واحد','a unique partial match is accepted');assert.equal(M.matchHeader('فروش',keys),null,'an ambiguous partial match must not be guessed');assert.equal(M.matchHeader('x',keys),null)
assert.equal(M.matchHeader('قیمت خالص',keys),'number:قیمت خالص واحد');assert.equal(M.matchHeader('مالیات فروش %',keys),'number:مالیات فروش (%)')
assert.equal(M.matchHeader('نامشخص',keys),null)
assert.equal(M.looksLikeHeaderRow([['دوره','مقدار فروش'],['1','100']]),true);assert.equal(M.looksLikeHeaderRow([['1','100'],['2','200']]),false);assert.equal(M.looksLikeHeaderRow([['دوره','مقدار فروش']]),false)
console.log('spreadsheet paste parsing passed')
