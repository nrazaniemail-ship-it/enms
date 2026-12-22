import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
import { chromium } from 'playwright'
const baseUrl = process.env.PISHRA_HRCR200_BASE_URL ?? 'http://127.0.0.1:4178/'
const browser = await chromium.launch({ headless: true })
try {
 const page = await browser.newPage()
 const pageErrors = []
 page.on('pageerror', error => pageErrors.push(error.message))
 await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
 await page.locator('.pl-menu').getByRole('button', { name: 'پروژه‌های امکان‌سنجی' }).click()
 const project = page.locator('.project-card').filter({ hasText: 'خط نورد گرم کلاف' })
 assert.equal(await project.count(), 1, 'the HRCR200 hot-coil project must be uniquely identified')
 await project.waitFor({ state: 'visible', timeout: 20000 })
 await project.click()
 await page.locator('.fw-steps button').filter({ hasText: 'جریان نقدی و شاخص‌های مالی' }).click()
 await page.getByTestId('hrcr200-periodic-source').waitFor({ state: 'attached', timeout: 30000 })
 await page.waitForFunction(() => { const marker = document.querySelector('[data-testid="hrcr200-periodic-source"]'); return !!marker && !marker.textContent?.includes('warnings=no-result') }, null, { timeout: 30000 })
 const periodicStatus = await page.getByTestId('hrcr200-periodic-source').textContent()
 console.log('HRCR200 periodic result status:', periodicStatus)
 const inputDiagnostic = await page.getByTestId('hrcr200-engine-input-diagnostic').textContent()
 const outputDiagnostic = await page.getByTestId('hrcr200-periodic-output-diagnostic').textContent()
 const engineInput = JSON.parse(inputDiagnostic ?? '{}').input
 const engineOutput = JSON.parse(outputDiagnostic ?? '{}')
 const engineSource = await readFile(new URL('../src/features/steel/periodicFinancialEngine.ts', import.meta.url), 'utf8')
 const engineJs = ts.transpileModule(engineSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
 const financeEngine = await import('data:text/javascript;base64,' + Buffer.from(engineJs).toString('base64'))
 const statementOutput = { statements: financeEngine.buildPeriodicThreeFinancialStatements(engineOutput, {}, 0.02) }
 console.log('HRCR200 periodic input diagnostics:', inputDiagnostic)
 console.log('HRCR200 periodic engine output rows:', outputDiagnostic)
 assert.equal(engineInput?.dayCountBasis, 365, 'COMFAR annual IRR must use the 365-day basis')
 assert.equal(engineInput?.valuationDate, '2026-03-20', '12/1404 must resolve to the end of the Jalali month')
 assert.equal(engineInput?.discountRatePercent, 25)
 assert.equal(engineInput?.preOperatingCostIncludesCapitalizedInterest, true,
   'HRCR200 COMFAR pre-operating schedule already includes capitalized interest')
 assert.ok(Math.abs(engineInput?.annualPreOperatingCost?.[0] - 1258099.83) < 0.01)
 assert.ok(Math.abs(engineInput?.annualPreOperatingCost?.[1] - 2280360.23) < 0.01)
 assert.equal(engineInput?.equityDiscountRatePercent, 30)
 assert.equal(engineInput?.annualVariableCost?.[2], 30130083.97)
 assert.equal(engineInput?.annualFixedCost?.[2], 62260)
 assert.equal(Object.hasOwn(engineInput ?? {}, 'annualEquityWorkingCapitalContributions'), false,
   'No explicit equity working-capital funding schedule means the full WC change remains in shareholder cash flow')
 assert.ok(Math.abs(engineOutput.rows?.[0]?.equityFreeCashFlow - (-8905157.30)) < 0.05)
 assert.ok(Math.abs(engineOutput.rows?.[1]?.equityFreeCashFlow - (-4186827.70)) < 0.05)
 assert.ok(Math.abs(engineOutput.rows?.[2]?.equityFreeCashFlow - 6238373.52) < 0.05)
 assert.ok(Math.abs(engineOutput.rows?.[0]?.projectFreeCashFlow - (-13907805.03)) < 0.05)
 assert.ok(Math.abs(engineOutput.rows?.[1]?.projectFreeCashFlow - (-8093664.03)) < 0.05)
 assert.equal(engineOutput.rows?.length, 18, 'HRCR200 must retain all 18 financial periods')
 assert.ok(Math.abs(engineOutput.rows?.[0]?.capitalizedInterest - 1186151.73) < 0.01)
 assert.ok(Math.abs(engineOutput.rows?.[1]?.capitalizedInterest - 2112481.33) < 0.01)
 assert.ok(Math.abs(engineOutput.rows?.[0]?.cashPreOperatingCost - 71948.10) < 0.02,
   'Period 1 cash pre-operating cost must exclude non-cash capitalized interest')
 assert.ok(Math.abs(engineOutput.rows?.[1]?.cashPreOperatingCost - 167878.90) < 0.02,
   'Period 2 cash pre-operating cost must exclude non-cash capitalized interest')
 assert.ok(engineOutput.rows.slice(0,2).every(row => Math.abs(row.fundingGap) < 0.01 && Math.abs(row.closingCash) < 0.01),
   'COMFAR construction sources must cover cash uses without artificial funding gaps')
 assert.ok(engineOutput.automaticFundingSchedule?.slice(0,2).every(row => Math.abs(row.automaticEquity) < 0.01),
   'Construction shortfalls must not be silently funded by automatic shareholder equity')
 assert.ok(Math.abs(engineOutput.totalAutomaticEquity ?? Number.NaN) < 0.01,
   'No unsupported automatic shareholder contribution may remain')
 assert.equal(statementOutput.statements?.length, 18, 'three financial statements must be generated for all 18 periods')
 for (let index = 0; index < 18; index++) {
   const row = engineOutput.rows[index]
   const statement = statementOutput.statements[index]
   const loan = Object.values(engineOutput.loanSchedules ?? {})[0]?.[index]
   assert.equal(statement.period, index + 1)
   assert.ok(Math.abs(statement.incomeStatement.otherIncome - row.otherIncome) < 0.02,
     'period '+(index+1)+' other income must flow into the income statement exactly once')
   assert.equal(statement.balanceSheet.reconciled, true,
     'period '+(index+1)+' balance sheet must reconcile: '+JSON.stringify({balanceSheet:statement.balanceSheet,movementChecks:statement.movementChecks}))
   assert.ok(Object.values(statement.movementChecks).every(value => Math.abs(value) <= 0.02),
     'period '+(index+1)+' statement movements must reconcile')
   assert.ok(Math.abs(statement.balanceSheet.cash - row.closingCash) < 0.02,
     'period '+(index+1)+' cash balance must match cash-flow roll-forward')
   assert.ok(Math.abs(statement.balanceSheet.debt - (loan?.closingBalance ?? 0) - statement.balanceSheet.automaticOverdraft) < 0.02,
     'period '+(index+1)+' debt must match scheduled loan plus overdraft')
   assert.ok(Math.abs(statement.balanceSheet.deferredPreOperatingAssets - statement.openingBalances.deferredPreOperatingAssets - row.cashPreOperatingCost - row.capitalizedInterest - row.capitalizedFinancingFees) < 0.02,
     'period '+(index+1)+' pre-operating assets must recognize capitalized interest exactly once')
   const expectedPaidInCapital = statement.openingBalances.paidInCapital + row.equityContribution + row.equityWorkingCapitalContribution + (engineOutput.automaticFundingSchedule[index]?.automaticEquity ?? 0)
   assert.ok(Math.abs(statement.balanceSheet.paidInCapital - expectedPaidInCapital) < 0.02,
     'period '+(index+1)+' paid-in capital must reconcile to documented shareholder funding')
   const expectedCfads = row.revenue + row.otherIncome + row.shortTermDepositInterest - row.costOfGoodsSold - row.abnormalWasteExpense - row.tax - row.maintenanceCapex - row.changeInWorkingCapital + row.assetSaleProceeds
   assert.ok(Math.abs(row.cfads - expectedCfads) < 0.02, 'period '+(index+1)+' CFADS formula must reconcile')
   assert.ok(row.dscr === null ? row.debtService === 0 : row.debtService > 0 && Math.abs(row.dscr - row.cfads / row.debtService) < 1e-8,
     'period '+(index+1)+' DSCR must equal CFADS divided by debt service')
 }
 assert.ok(Math.abs(engineOutput.rows?.[2]?.projectFreeCashFlow - 9602342.59) < 0.05)
 assert.ok(Math.abs(engineOutput.rows?.[16]?.projectFreeCashFlow - 28443491.36) < 0.05)
 assert.ok(Math.abs((engineOutput.rows?.[17]?.projectFreeCashFlow ?? 0) - 591725.812685827) < 0.05,
  'The final calendar period must retain the final inventory sale revenue from the source schedule.')
 assert.ok(Math.abs(engineOutput.rows?.[16]?.otherIncome - 13735466.82) < 0.05)
 assert.ok(Math.abs(engineOutput.rows?.[17]?.otherIncome ?? 0) < 0.05)
 assert.ok(periodicStatus?.startsWith('periodic|valid|'), 'final periodic result must be valid and aligned; status=' + periodicStatus + '; inputs=' + inputDiagnostic)
 assert.match(periodicStatus, /rows=18\|periods=18\|first=2024-03-20\|last=2042-03-20\|/, 'HRCR200 periods must match the 18 Jalali fiscal years including liquidation')
 const parse = value => Number.parseFloat(String(value).replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٬,]/g,'').replace(/٫/g,'.').replace(/[^0-9.+-]/g,''))
 const read = async id => parse(await page.getByTestId(id).innerText())
 const values = { projectNpv: await read('hrcr200-kpi-npv'), projectIrrPercent: await read('hrcr200-kpi-irr'), equityNpv: await read('hrcr200-kpi-equity-npv'), equityIrrPercent: await read('hrcr200-kpi-equity-irr') }
 for (const [key,value] of Object.entries(values)) assert.ok(Number.isFinite(value), key+' must come from a valid periodic result')
 assert.ok(Math.abs(values.projectNpv-31399764.27)<20000, 'project NPV must remain within 20,000 currency units of COMFAR at 25%: '+values.projectNpv)
 assert.ok(Math.abs(values.projectIrrPercent-48.31)<0.05, 'project IRR must match COMFAR: '+values.projectIrrPercent)
 assert.ok(Math.abs(values.equityNpv-23579675.01)<10000, 'equity NPV must remain within 10,000 currency units of COMFAR at 30%: '+values.equityNpv)
 assert.ok(Math.abs(values.equityIrrPercent-57.99)<0.05, 'equity IRR must match COMFAR: '+values.equityIrrPercent)
 console.log('HRCR200 periodic finance browser result:', JSON.stringify({ ...values, comfarReference: { projectNpv: 31399764.27, projectIrrPercent: 48.31, equityNpv: 23579675.01, equityIrrPercent: 57.99 }, pageErrors }))
 assert.deepEqual(pageErrors, [], 'HRCR200 wizard must not emit browser runtime errors')
} finally { await browser.close() }
