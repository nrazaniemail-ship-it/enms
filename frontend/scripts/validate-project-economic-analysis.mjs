import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const transpile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
const engine=transpile(await readFile(new URL('../src/features/steel/periodicFinancialEngine.ts',import.meta.url),'utf8'))
const engineUrl='data:text/javascript;base64,'+Buffer.from(engine).toString('base64')
let economic=transpile(await readFile(new URL('../src/features/projects/projectEconomicAnalysis.ts',import.meta.url),'utf8'))
const valUrl='data:text/javascript;base64,'+Buffer.from(transpile(await readFile(new URL('../src/features/projects/economicItemValuation.ts',import.meta.url),'utf8'))).toString('base64')
economic=economic.replace("'../steel/periodicFinancialEngine'",JSON.stringify(engineUrl)).replace("'./economicItemValuation'",JSON.stringify(valUrl))
const module=await import('data:text/javascript;base64,'+Buffer.from(economic).toString('base64'))
const periods=[
 {index:1,startDate:'2025-01-01',endDate:'2025-12-31',days:365,partial:false},
 {index:2,startDate:'2026-01-01',endDate:'2026-12-31',days:365,partial:false},
]
const finance=await import(engineUrl)
const result=finance.calculateIntegratedPeriodicFinance({
 periods,fiscalYearStartMonth:1,dayCountBasis:365,cashFlowTiming:'period-end',
 annualRevenue:[100,100],annualVariableCost:[20,20],annualFixedCost:[10,10],
 annualDepreciation:[0,0],annualFixedInvestment:[0,0],annualPreOperatingCost:[0,0],
 annualMaintenanceCapex:[0,0],annualTaxRates:[20,20],annualEquityContributions:[0,0],
 workingCapitalByPeriod:[0,0],periodSubsidyIncome:[5,0],loans:[],discountRatePercent:10,
})
assert.equal(result.valid,true,result.warnings.join('; '))
assert.deepEqual(result.rows.map(row=>row.subsidyIncome),[5,0])
const adjustments=[
 {id:'fx',name:'Imported equipment FX shadow adjustment',period:'1',treatment:'cost',effectType:'foreign-exchange',financialAmount:10,economicAmount:8,sourceReference:'shadow-price-study-page-12',sourceVerified:true},
 {id:'jobs',name:'Employment shadow benefit',period:'2',treatment:'benefit',effectType:'employment',financialAmount:0,economicAmount:5,sourceReference:'employment-study-page-8',sourceVerified:true},
]
const report=module.buildProjectEconomicAnalysis(result,periods,adjustments,10,365,'period-end',undefined,'actual-days',1,null,false,'economic-discount-rate-study',true)
assert.equal(report.valid,true,report.issues.join('; '))
assert.deepEqual(report.rows.map(row=>row.taxTransferRemoved),result.rows.map(row=>row.unleveredTax))
assert.deepEqual(report.rows.map(row=>row.subsidyTransferRemoved),[5,0])
assert.deepEqual(report.rows.map(row=>row.economicAdjustment),[2,5])
assert.deepEqual(report.economicCashFlows,[67,75])
// actual-days discounts at the elapsed calendar-day intervals from 2025-01-01.
// Period-end cash flows on 2025-12-31 and 2026-12-31 occur after 364 and 729 elapsed days.
const expectedEconomicNpv=67/Math.pow(1.1,364/365)+75/Math.pow(1.1,729/365)
assert.ok(Math.abs(report.economicNpv-expectedEconomicNpv)<0.01)
assert.equal(report.totalForeignExchangeAdjustment,2)
assert.equal(report.totalEmploymentAdjustment,5)

const salesTaxLedger={
 valid:true,issues:[],totalOutputTax:50,totalRecoverableInputTax:0,totalSettlements:30,closingBalance:20,
 rows:[
  {period:1,openingBalance:0,outputTax:50,recoverableInputTax:0,netTaxAccrued:50,settlement:0,closingBalance:50},
  {period:2,openingBalance:50,outputTax:0,recoverableInputTax:0,netTaxAccrued:0,settlement:30,closingBalance:20},
 ],
}
const economicWithIndirectTax=module.buildProjectEconomicAnalysis(
 result,periods,adjustments,10,365,'period-end',undefined,'actual-days',1,salesTaxLedger,true,'economic-discount-rate-study',true)
assert.equal(economicWithIndirectTax.valid,true,economicWithIndirectTax.issues.join('; '))
assert.deepEqual(economicWithIndirectTax.rows.map(row=>row.indirectTaxTransferRemoved),[-50,30])
assert.deepEqual(economicWithIndirectTax.economicCashFlows,[17,105])
assert.equal(economicWithIndirectTax.totalIndirectTaxTransferRemoved,-20)

const invalidIndirectTax=module.buildProjectEconomicAnalysis(
 result,periods,adjustments,10,365,'period-end',undefined,'actual-days',1,{...salesTaxLedger,valid:false},true,'economic-discount-rate-study',true)
assert.equal(invalidIndirectTax.valid,false)
assert.ok(invalidIndirectTax.issues.some(issue=>issue.includes('indirect sales-tax ledger')))

const missingDiscount=module.buildProjectEconomicAnalysis(result,periods,adjustments,null,365,'period-end',undefined,'actual-days',1,null,false,'economic-discount-rate-study',true)
assert.equal(missingDiscount.valid,false)
const invalidAmount=module.buildProjectEconomicAnalysis(result,periods,[{...adjustments[0],economicAmount:-1}],10,365,'period-end',undefined,'actual-days',1,null,false,'economic-discount-rate-study',true)
assert.equal(invalidAmount.valid,false)
const unknownPeriod=module.buildProjectEconomicAnalysis(result,periods,[{...adjustments[0],period:'2035'}],10,365,'period-end',undefined,'actual-days',1,null,false,'economic-discount-rate-study',true)
assert.equal(unknownPeriod.valid,false)
const missingAdjustmentSource=module.buildProjectEconomicAnalysis(result,periods,[{...adjustments[0],sourceVerified:false}],10,365,'period-end',undefined,'actual-days',1,null,false,'economic-discount-rate-study',true)
assert.equal(missingAdjustmentSource.valid,false)
assert.ok(missingAdjustmentSource.issues.some(issue=>issue.includes('verified shadow-price source')))
const missingDiscountSource=module.buildProjectEconomicAnalysis(result,periods,adjustments,10,365,'period-end',undefined,'actual-days',1,null,false,'',false)
assert.equal(missingDiscountSource.valid,false)
assert.ok(missingDiscountSource.issues.some(issue=>issue.includes('discount rate requires an independently verified source')))
const panelSource=await readFile(new URL('../src/features/projects/AdvancedFinancePanel.tsx',import.meta.url),'utf8')
const wizardSource=await readFile(new URL('../src/features/projects/FeasibilityWizard.tsx',import.meta.url),'utf8')
assert.ok(panelSource.includes('onSalesTaxLedgerResult?.(salesTaxLedgerResult)'))
assert.ok(wizardSource.includes('onSalesTaxLedgerResult={setReportSalesTaxLedgerResult}'))
assert.ok(wizardSource.includes('reportSalesTaxLedgerResult,reportSalesTaxLedgerResult!==null'))
assert.ok(wizardSource.includes('row.indirectTaxTransferRemoved'))
assert.ok(panelSource.includes('economicDiscountRateSourceReference?.trim()'))
assert.ok(wizardSource.includes('economicDiscountRateSourceReference={m.financialForms.economic.discountRateSourceReference}'))
const economicForms=await readFile(new URL('../src/features/projects/ProjectModelFinancialFormsPanel.tsx',import.meta.url),'utf8')
assert.ok(economicForms.includes('Economic discount-rate source reference'))
assert.ok(economicForms.includes('Shadow-price / adjustment source reference'))
console.log('Economic NPV/IRR, corporate and indirect-tax transfer removal, subsidy, shadow FX and employment adjustments passed.')

// COMFAR valuation chain integrated into economic cash flow
{
 const valuation={category:'traded',tradeType:'exported',currencyCode:'USD',borderPrice:200,nonTradedPriceBasis:null,producerPrice:null,fcePercent:60,useCalculationSupport:false,transport:{financialValue:null,adjustmentFactor:null,fcePercent:null},other:{financialValue:null,adjustmentFactor:null,fcePercent:null},indirectEffectLocal:null,indirectEffectForeign:null,indirectEffectCurrencyCode:''}
 const item={id:'v',name:'Export steel',period:'1',treatment:'benefit',effectType:'foreign-exchange',financialAmount:1000,economicAmount:0,sourceReference:'ref',sourceVerified:true,unitPrice:180,valuation}
 const run=(globals,adj=[item])=>module.buildProjectEconomicAnalysis(result,periods,adj,10,365,'period-end',undefined,'actual-days',1,null,false,'src',true,globals)
 const base=run({}, [])
 const a=run({numeraire:'local-domestic',rates:[{currencyCode:'USD',oer:50000,ser:62500}]})
 assert.equal(a.valid,true,a.issues.join())
 assert.ok(Math.abs(a.totalForeignExchangeAdjustment-1000*(230/180-1))<1e-6)
 assert.ok(Math.abs(a.rows[0].economicCashFlow-base.rows[0].economicCashFlow-a.totalForeignExchangeAdjustment)<1e-6)
 assert.equal(a.totalNetForeignExchange,1000)
 const imp=run({numeraire:'local-domestic',rates:[{currencyCode:'USD',oer:50000,ser:62500}]},[{...item,treatment:'cost',valuation:{...valuation,tradeType:'imported',tradablePercent:40}}])
 assert.equal(imp.totalNetForeignExchange,-400)
 const nr=run({numeraire:'local-domestic',rates:[]})
 assert.equal(nr.valid,false)
 assert.equal(run({numeraire:'foreign-border',rates:[{currencyCode:'USD',oer:50000,ser:62500}]}).valid,false)
}
console.log('economic valuation integration passed')
