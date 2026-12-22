import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const src=await readFile(new URL('../src/features/projects/economicForeignLoans.ts',import.meta.url),'utf8')
const L=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src.replace(/import type[^\n]*\n/,''),{compilerOptions:{}}).outputText).toString('base64'))
const row=(p,d,pr,i,ci,f,cf)=>({period:p,drawdown:d,principal:pr,interestExpense:i,capitalizedInterest:ci,financingFeeExpense:f,capitalizedFinancingFees:cf})
const loans=[{id:'f',name:'EUR loan',marketOrigin:'foreign',currencyCode:'EUR',schedule:[row(1,100,0,0,5,0,1),row(2,50,0,8,0,2,0),row(3,0,75,6,0,0,0)]},{id:'l',name:'Local',marketOrigin:'local',currencyCode:'IRR',schedule:[row(1,10,0,0,0,0,0)]}]
const info=L.listForeignLoans(loans,[]);assert.equal(info.length,1);assert.equal(info[0].totalDisbursement,150);assert.equal(info[0].transferred,false)
const r=L.transferForeignLoansToEconomic(loans,['f'],[])
assert.deepEqual(r.issues,[]);const ben=r.items.filter(x=>x.treatment==='benefit'),cost=r.items.filter(x=>x.treatment==='cost')
assert.deepEqual(ben.map(x=>x.financialAmount),[100,50]);assert.deepEqual(cost.map(x=>[x.period,x.financialAmount]),[['1',6],['2',10],['3',81]])
// idempotent
const again=L.transferForeignLoansToEconomic(loans,['f'],r.items);assert.equal(again.added,0)
assert.equal(L.listForeignLoans(loans,r.items)[0].transferred,true)
assert.equal(L.removeForeignLoanFromEconomic('f',[...r.items,{id:'other'}]).length,1)
// balance: total benefit 150 vs total service 97 (principal 75 + interest 19 + fees 3 = 97 -> 5 interest cap +1 fee counted)
assert.equal(cost.reduce((a,x)=>a+x.financialAmount,0),97)
for(const bad of [['l'],['zz']])assert.ok(L.transferForeignLoansToEconomic(loans,bad,[]).issues.length)
assert.ok(L.transferForeignLoansToEconomic([{...loans[0],schedule:[]}],['f'],[]).issues.length)
console.log('economic foreign loans passed')
