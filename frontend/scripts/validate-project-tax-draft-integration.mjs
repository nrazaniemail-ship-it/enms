import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const transpile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
const engine=transpile(await readFile(new URL('../src/features/steel/periodicFinancialEngine.ts',import.meta.url),'utf8'))
const engineUrl='data:text/javascript;base64,'+Buffer.from(engine).toString('base64')
const source=transpile(await readFile(new URL('../src/features/projects/projectTaxDraftIntegration.ts',import.meta.url),'utf8'))
const output=source.replace("'../steel/periodicFinancialEngine'",JSON.stringify(engineUrl))
const adapter=await import('data:text/javascript;base64,'+Buffer.from(output).toString('base64'))
const periods=[
 {index:1,startDate:'2025-01-01',endDate:'2025-12-31',days:365,partial:false},
 {index:2,startDate:'2026-01-01',endDate:'2026-12-31',days:365,partial:false},
 {index:3,startDate:'2027-01-01',endDate:'2027-12-31',days:365,partial:false},
]
const draft={
 system:'corporate',rates:[{period:'1',ratePercent:20},{period:'2',ratePercent:20},{period:'3',ratePercent:25}],
 allowances:[],lossCarryForward:true,lossCarryForwardYears:2,
 openingLossVintages:[{amount:100,originFiscalYearIndex:-1}],
}
const result=adapter.buildProjectTaxDraftSchedule(draft,periods,1)
assert.equal(result.valid,true,result.issues.join('; '))
assert.deepEqual(result.taxRatesByPeriod,[20,20,25])
assert.deepEqual(result.annualTaxRates,[20,20,25])
assert.equal(result.openingTaxLoss,100)
assert.deepEqual(result.openingTaxLossVintages,[{amount:100,originFiscalYearIndex:-1}])
assert.equal(result.taxLossCarryForwardEnabled,true)
assert.equal(result.taxLossCarryForwardYears,2)
const missingRate=adapter.buildProjectTaxDraftSchedule({...draft,rates:draft.rates.slice(0,2)},periods,1)
assert.equal(missingRate.valid,false)
assert.ok(missingRate.issues.some(issue=>issue.includes('Every project period requires one explicit tax rate')))
const missingDuration=adapter.buildProjectTaxDraftSchedule({...draft,lossCarryForwardYears:null},periods,1)
assert.equal(missingDuration.valid,false)
assert.ok(missingDuration.issues.some(issue=>issue.includes('positive carry-forward duration')))
const invalidVintage=adapter.buildProjectTaxDraftSchedule({...draft,openingLossVintages:[{amount:0,originFiscalYearIndex:-1}]},periods,1)
assert.equal(invalidVintage.valid,false)
const allowances=adapter.buildProjectTaxDraftSchedule({...draft,allowances:[{id:'allow',name:'Exemption',treatment:'deduction',periodAmounts:[{period:'1',amount:10},{period:'2',amount:20},{period:'3',amount:0}]}]},periods,1)
assert.equal(allowances.valid,true,allowances.issues.join('; '))
assert.deepEqual(allowances.taxableDeductionsByPeriod,[10,20,0])
const credit=adapter.buildProjectTaxDraftSchedule({...draft,allowances:[{id:'credit',name:'Tax credit',treatment:'credit',periodAmounts:[{period:'1',amount:10},{period:'2',amount:0},{period:'3',amount:5}]}]},periods,1)
assert.equal(credit.valid,true,credit.issues.join('; '))
assert.deepEqual(credit.taxCreditsByPeriod,[10,0,5])
assert.deepEqual(credit.taxableDeductionsByPeriod,[0,0,0])
const taxFree=adapter.buildProjectTaxDraftSchedule({system:'none',rates:[],allowances:[],lossCarryForward:false,lossCarryForwardYears:null,openingLossVintages:[]},periods,1)
assert.equal(taxFree.valid,true,taxFree.issues.join('; '))
assert.deepEqual(taxFree.taxRatesByPeriod,[0,0,0])
const brk=adapter.buildProjectTaxDraftSchedule({...draft,holidayYears:1,brackets:[{lowerLimit:0,ratePercent:10},{lowerLimit:100,ratePercent:30}]},periods,1)
assert.equal(brk.valid,true,brk.issues.join('; '))
assert.equal(brk.taxHolidayYears,1)
assert.deepEqual(brk.taxBrackets,[{lowerLimit:0,ratePercent:10},{lowerLimit:100,ratePercent:30}])
assert.equal(adapter.buildProjectTaxDraftSchedule({...draft,brackets:[{lowerLimit:50,ratePercent:10}]},periods,1).valid,false)
assert.equal(adapter.buildProjectTaxDraftSchedule({...draft,holidayYears:-1},periods,1).valid,false)
const engineMod=await import(engineUrl)
const bracketTax=engineMod.graduatedTax(250,[{lowerLimit:0,ratePercent:10},{lowerLimit:100,ratePercent:30}])
assert.equal(bracketTax,10+45)
const flat=engineMod.calculatePeriodTaxWithLossExpiry(250,20,[],0,null,false)
assert.equal(flat.tax,50)
assert.equal(engineMod.calculatePeriodTaxWithLossExpiry(250,20,[],0,null,false,[{lowerLimit:0,ratePercent:10},{lowerLimit:100,ratePercent:30}]).tax,55)
assert.equal(engineMod.calculatePeriodTaxWithLossExpiry(250,20,[],0,null,false,[],true).tax,0)
const mk=(net,paid,cash)=>({incomeStatement:{netIncome:net},balanceSheet:{paidInCapital:paid},cashFlowStatement:{closingCash:cash}})
const div=engineMod.buildPeriodicDividendSchedule([mk(100,500,1000),mk(-20,500,1000),mk(100,500,30)],{retainedPercent:40,preferredRatePercent:5,repatriationPercent:50})
assert.equal(div[0].retained,40);assert.equal(div[0].preferredPaid,25);assert.equal(div[0].ordinaryDividend,35);assert.equal(div[0].exportedDividend,30)
assert.equal(div[1].totalDividend,0);assert.equal(div[1].retained,-20)
assert.equal(div[2].totalDividend,30);assert.equal(div[2].cashConstrainedShortfall,30)
assert.equal(engineMod.buildPeriodicDividendSchedule([],{retainedPercent:120}),null)
console.log('Detailed project tax schedule and opening loss vintage validation passed.')
