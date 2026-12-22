import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const tr=async f=>ts.transpileModule(await readFile(new URL('../src/features/'+f,import.meta.url),'utf8'),{compilerOptions:{}}).outputText
const url=c=>'data:text/javascript;base64,'+Buffer.from(c).toString('base64')
const EU=url(await tr('steel/periodicFinancialEngine.ts'));const E=await import(EU)
const M=await import(url((await tr('projects/partnerReturns.ts')).replace("'../steel/periodicFinancialEngine'",JSON.stringify(EU))))
const periods=[2025,2026,2027,2028].map((y,i)=>({index:i+1,startDate:y+'-01-01',endDate:y+'-12-31',days:y===2028?366:365,partial:false}))
const flows=[-100,60,60,60]
const partner={partnerId:'p',partnerName:'P',periods:flows.map((f,i)=>({period:i+1,allocatedCashFlow:f}))}
const s={periods,discountRatePercent:10,dayCountBasis:365,timing:'period-end',shortNpvYears:2}
const r=M.buildPartnerReturns(partner,s)
assert.equal(r.rows.length,4)
const npv=E.calculatePeriodicNpv(flows,periods,10,365,'period-end')
assert.ok(Math.abs(r.npv-npv)<1e-9)
assert.ok(Math.abs(r.rows[3].cumulativeNpv-r.npv)<1e-9)
assert.equal(r.rows[1].cumulativeNetCashReturn,-40);assert.equal(r.rows[3].cumulativeNetCashReturn,80)
assert.ok(r.irr>0.3&&r.irr<0.5||r.irr>30&&r.irr<50)
assert.ok(Math.abs(r.normalPaybackYears-(2+40/60))<0.01)
assert.ok(r.dynamicPaybackYears>r.normalPaybackYears)
assert.ok(Math.abs(r.shortNpv-E.calculatePeriodicNpv([-100,60,0,0],periods,10,365,'period-end'))<1e-9)
assert.equal(r.mirr,null)
assert.equal(M.buildPartnerReturns(partner,{...s,discountRatePercent:null}).npv,null)
console.log('partner returns passed')
