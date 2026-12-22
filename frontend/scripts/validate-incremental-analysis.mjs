import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const tr=async f=>ts.transpileModule(await readFile(new URL('../src/features/'+f,import.meta.url),'utf8'),{compilerOptions:{}}).outputText
const url=c=>'data:text/javascript;base64,'+Buffer.from(c).toString('base64')
const E=url(await tr('steel/periodicFinancialEngine.ts'))
const I=await import(url((await tr('projects/incrementalAnalysis.ts')).replace("'../steel/periodicFinancialEngine'",JSON.stringify(E))))
const periods=[2025,2026,2027].map((y,i)=>({index:i+1,startDate:`${y}-01-01`,endDate:`${y}-12-31`,days:365,partial:false}))
const snap=(id,pf,eq,rate=10)=>({projectId:id,projectName:id,savedAt:'x',periods,dayCountBasis:365,timing:'period-end',convention:'actual-days',periodsPerYear:1,projectDiscountRatePercent:rate,equityDiscountRatePercent:rate,flows:{'financial-planning':[0,10,20],'dcf-total-capital':pf,'dcf-equity':eq}})
const base=snap('a',[-100,60,60],[-50,30,30]),alt=snap('b',[-300,150,200],[-150,80,100])
const r=I.buildIncrementalAnalysis(base,alt,'dcf-total-capital')
assert.ok(r.valid,r.issues.join());assert.deepEqual(r.incremental,[-200,90,140]);assert.deepEqual(r.cumulativeIncremental,[-200,-110,30])
assert.ok(r.irr>0);assert.ok(Number.isFinite(r.npv))
const direct=E_npv(r.incremental)
function E_npv(f){return f.reduce((s,v,i)=>s+v/Math.pow(1.1,i+1),0)}
assert.ok(Math.abs(r.npv-direct)<2,'npv '+r.npv+' vs '+direct)
const fp=I.buildIncrementalAnalysis(base,alt,'financial-planning');assert.equal(fp.npv,null);assert.equal(fp.irr,null)
assert.equal(I.buildIncrementalAnalysis(base,base,'dcf-equity').valid,false)
assert.equal(I.buildIncrementalAnalysis(base,{...alt,periods:periods.slice(0,2),flows:{...alt.flows,'dcf-equity':[1,2]}},'dcf-equity').valid,false)
assert.equal(I.buildIncrementalAnalysis(base,{...alt,periods:periods.map(p=>({...p,endDate:p.endDate.replace('12-31','12-30')}))},'dcf-equity').valid,false)
// snapshot builder
const res={valid:true,rows:[{projectFreeCashFlow:1,equityFreeCashFlow:2},{projectFreeCashFlow:3,equityFreeCashFlow:4},{projectFreeCashFlow:5,equityFreeCashFlow:6}]}
const st=[1,2,3].map(n=>({cashFlowStatement:{netChangeInCash:n}}))
const sn=I.buildPeriodicSnapshot({projectId:'p',projectName:'P',savedAt:'t',result:res,statements:st,periods,dayCountBasis:365,timing:'period-end',convention:'actual-days',periodsPerYear:1,projectDiscountRatePercent:12,equityDiscountRatePercent:null})
assert.deepEqual(sn.flows['dcf-equity'],[2,4,6]);assert.deepEqual(sn.flows['financial-planning'],[1,2,3])
assert.equal(I.buildPeriodicSnapshot({projectId:'p',projectName:'P',savedAt:'t',result:{valid:false,rows:[]},statements:[],periods,dayCountBasis:365,timing:'period-end',convention:'actual-days',periodsPerYear:1,projectDiscountRatePercent:null,equityDiscountRatePercent:null}),null)
console.log('incremental analysis passed')
