import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const transpile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
const load=async f=>transpile(await readFile(new URL(f,import.meta.url),'utf8'))
const url=src=>'data:text/javascript;base64,'+Buffer.from(src).toString('base64')
const ie=await import(url(await load('../src/features/projects/indirectEffects.ts')))
const engineUrl=url(await load('../src/features/steel/periodicFinancialEngine.ts'))
const valUrl=url(await load('../src/features/projects/economicItemValuation.ts'))
const eco=await import(url((await load('../src/features/projects/projectEconomicAnalysis.ts')).replace("'../steel/periodicFinancialEngine'",JSON.stringify(engineUrl)).replace("'./economicItemValuation'",JSON.stringify(valUrl))))

const mk=(over)=>({...ie.createBlankIndirectEffect('benefit-monetary','x'),name:'item',...over})
// 1. sign by category, escalation per elapsed year, exchange rate
const r=ie.buildIndirectEffects([
 mk({id:'b',values:[0,100,100],escalationPercent:10}),
 mk({id:'c',category:'cost-monetary',name:'eco',values:[10,10,10],currencyCode:'USD',market:'foreign',exchangeRate:2}),
 mk({id:'m',category:'merit',name:'jobs',unit:'person',values:[5,5,5]}),
 mk({id:'d',category:'demerit',name:'dust',unit:'t',values:[1,2,3]}),
],3,1)
assert.equal(r.valid,true,r.issues.join(';'))
assert.deepEqual(r.benefitsByPeriod.map(x=>+x.toFixed(6)),[0,110,121])
assert.deepEqual(r.costsByPeriod,[20,20,20])
assert.deepEqual(r.netByPeriod.map(x=>+x.toFixed(6)),[-20,90,101])
assert.equal(r.nonMonetary.length,2)
assert.equal(r.nonMonetary.find(x=>x.id==='d').total,6)
assert.ok(Math.abs(r.totalNet-171)<1e-9)
// 2. quarterly: escalation compounds once per year
const q=ie.buildIndirectEffects([mk({id:'q',values:[100,100,100,100,100],escalationPercent:10})],5,4)
assert.deepEqual(q.benefitsByPeriod.map(x=>+x.toFixed(6)),[100,100,100,100,110])
// 3. validation
assert.equal(ie.buildIndirectEffects([mk({values:[-1]})],2).valid,false)
assert.equal(ie.buildIndirectEffects([mk({name:' '})],2).valid,false)
assert.equal(ie.buildIndirectEffects([mk({market:'foreign',exchangeRate:null})],2).valid,false)
assert.equal(ie.buildIndirectEffects([mk({values:[1,1,5]})],2).valid,false)
assert.equal(ie.buildIndirectEffects([mk({id:'a'}),mk({id:'a'})],2).valid,false)
assert.equal(ie.buildIndirectEffects([mk({category:'merit',values:[-2]})],2).valid,false)
// 4. economic analysis keeps direct result and adds a separate "including indirect" window
const periods=[{index:1,startDate:'2025-01-01',endDate:'2025-12-31',days:365,partial:false},{index:2,startDate:'2026-01-01',endDate:'2026-12-31',days:365,partial:false}]
const finance=await import(engineUrl)
const result=finance.calculateIntegratedPeriodicFinance({periods,fiscalYearStartMonth:1,dayCountBasis:365,cashFlowTiming:'period-end',annualRevenue:[100,100],annualVariableCost:[20,20],annualFixedCost:[10,10],annualDepreciation:[0,0],annualFixedInvestment:[0,0],annualPreOperatingCost:[0,0],annualMaintenanceCapex:[0,0],annualTaxRates:[20,20],annualEquityContributions:[0,0],workingCapitalByPeriod:[0,0],periodSubsidyIncome:[0,0],loans:[],discountRatePercent:10})
assert.equal(result.valid,true)
const args=[result,periods,[],10,365,'period-end',undefined,'actual-days',1,null,false,'src',true,{}]
const base=eco.buildProjectEconomicAnalysis(...args)
const ind=ie.buildIndirectEffects([mk({id:'b',values:[50,0]}),mk({id:'c',category:'cost-monetary',name:'c',values:[0,30]})],2)
const withI=eco.buildProjectEconomicAnalysis(...args,ind)
assert.equal(base.valid,true,base.issues.join(';'))
assert.equal(withI.valid,true,withI.issues.join(';'))
assert.equal(base.economicCashFlowsWithIndirect,undefined)
assert.deepEqual(withI.economicCashFlows,base.economicCashFlows,'direct economic result must be unchanged')
assert.deepEqual(withI.economicCashFlowsWithIndirect,base.economicCashFlows.map((v,i)=>v+[50,-30][i]))
assert.equal(withI.totalIndirectEffects,20)
assert.ok(Number.isFinite(withI.economicNpvWithIndirect))
assert.ok(Math.abs((withI.economicNpvWithIndirect-withI.economicNpv)-(50/Math.pow(1.1,364/365)-30/Math.pow(1.1,729/365)))<0.01)
const bad=eco.buildProjectEconomicAnalysis(...args,ie.buildIndirectEffects([mk({values:[-1]})],2))
assert.equal(bad.valid,false)
assert.equal(eco.buildProjectEconomicAnalysis(...args,ie.buildIndirectEffects([],3)).valid,false,'length mismatch rejected')
console.log('Indirect effects validation passed.')
