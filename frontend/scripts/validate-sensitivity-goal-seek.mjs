import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const tr=async f=>ts.transpileModule(await readFile(new URL('../src/features/'+f,import.meta.url),'utf8'),{compilerOptions:{}}).outputText
const url=c=>'data:text/javascript;base64,'+Buffer.from(c).toString('base64')
const G=await import(url(await tr('steel/periodicSensitivityGoalSeek.ts')))
// synthetic linear model: npv = 100 + 10*price - 4*variableCost + 1*volume ; irr = npv/1000
const ev=c=>{const npv=100+10*c.price-4*c.variableCost+c.volume;return {npv,irr:npv/1000}}
let r=G.seekDesiredReturn({target:{kind:'npv',value:135},steps:[{driver:'price',maxChangePercent:5}],evaluate:ev})
assert.equal(r.found,true);assert.equal(r.changes.price,4);assert.equal(r.steps[0].achieved,140)
// two-stage: price maxes at 2 (npv 120) then volume
r=G.seekDesiredReturn({target:{kind:'npv',value:125},steps:[{driver:'price',maxChangePercent:2},{driver:'volume',maxChangePercent:10}],evaluate:ev})
assert.equal(r.found,true);assert.equal(r.changes.price,2);assert.equal(r.changes.volume,5);assert.equal(r.steps.length,2);assert.equal(r.steps[0].achieved,120)
// exhausted
r=G.seekDesiredReturn({target:{kind:'npv',value:1000},steps:[{driver:'price',maxChangePercent:3}],evaluate:ev})
assert.equal(r.found,false);assert.equal(r.changes.price,3)
// ineffective direction warning + decrease direction to reduce cost
r=G.seekDesiredReturn({target:{kind:'npv',value:130},steps:[{driver:'variableCost',maxChangePercent:5},{driver:'price',maxChangePercent:5}],evaluate:ev})
assert.ok(r.warnings.some(w=>w.includes('variableCost')));
r=G.seekDesiredReturn({target:{kind:'irr',value:0.13},steps:[{driver:'variableCost',maxChangePercent:-10}],evaluate:ev})
assert.equal(r.found,true);assert.equal(r.changes.variableCost,-8)
// base already ok / invalid
assert.equal(G.seekDesiredReturn({target:{kind:'npv',value:50},steps:[{driver:'price',maxChangePercent:1}],evaluate:ev}).found,true)
assert.equal(G.seekDesiredReturn({target:{kind:'npv',value:50},steps:[],evaluate:ev}).issues.length,1)
assert.equal(G.seekDesiredReturn({target:{kind:'npv',value:50},steps:[{driver:'price',maxChangePercent:-100}],evaluate:ev}).issues.length,1)
// real engine round-trip
const E=await import(url(await tr('steel/periodicFinancialEngine.ts')))
const periods=[1,2,3].map(i=>({index:i,startDate:(2025+i-1)+'-01-01',endDate:(2025+i-1)+'-12-31',days:365,partial:false}))
const input={periods,fiscalYearStartMonth:1,dayCountBasis:365,cashFlowTiming:'period-end',annualRevenue:[0,100,120],annualVariableCost:[0,30,36],annualFixedCost:[0,10,10],annualDepreciation:[0,10,10],annualFixedInvestment:[100,0,0],annualPreOperatingCost:[0,0,0],annualMaintenanceCapex:[0,0,0],annualTaxRates:[0,20,20],annualEquityContributions:[100,0,0],workingCapitalByPeriod:[0,0,0],loans:[],discountRatePercent:10}
const ev2=c=>E.evaluatePeriodicDriverChanges(input,c)
const b=ev2({price:0,volume:0,variableCost:0,fixedCost:0,capex:0})
assert.ok(b.npv!==null)
const t=b.npv+20
r=G.seekDesiredReturn({target:{kind:'npv',value:t},steps:[{driver:'price',maxChangePercent:30}],evaluate:ev2})
assert.equal(r.found,true,JSON.stringify(r));assert.ok(r.finalValue>=t);assert.ok(ev2({...r.changes,price:r.changes.price-1}).npv<t)
console.log('sensitivity goal seek passed')
