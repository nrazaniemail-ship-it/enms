import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const src=await readFile(new URL('../src/features/projects/planningHorizonTransfer.ts',import.meta.url),'utf8')
const H=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{}}).outputText).toString('base64'))
const years=(y0,n)=>Array.from({length:n},(_,i)=>({startDate:`${y0+i}-01-01`,endDate:`${y0+i}-12-31`}))
const half=(y0,n)=>Array.from({length:n},(_,i)=>{const y=y0+Math.floor(i/2);return i%2?{startDate:`${y}-07-01`,endDate:`${y}-12-31`}:{startDate:`${y}-01-01`,endDate:`${y}-06-30`}})
assert.equal(H.countConstructionPeriods(years(2025,5),'2027-01-01'),2)
// identical horizon is the identity
let t=H.buildHorizonTransferMap(years(2025,5),years(2025,5),2,2)
assert.deepEqual(H.transferSeries([1,2,3,4,5],t),[1,2,3,4,5]);assert.deepEqual(t.warnings,[])
// construction longer (3 instead of 2): new construction period zero, production shifted in the new phase
t=H.buildHorizonTransferMap(years(2025,5),years(2025,6),2,3)
assert.deepEqual(H.transferSeries([1,2,3,4,5],t),[1,2,0,3,4,5])
// construction shorter: data beyond goes to the last new construction period (summed)
t=H.buildHorizonTransferMap(years(2025,6),years(2025,5),3,1)
assert.deepEqual(H.transferSeries([1,2,3,10,20,30],t),[6,10,20,30,30])
// production shorter: data beyond ignored
t=H.buildHorizonTransferMap(years(2025,6),years(2025,4),2,2)
assert.deepEqual(H.transferSeries([1,2,3,4,5,6],t),[1,2,3,4])
// production longer: last old year duplicated
t=H.buildHorizonTransferMap(years(2025,4),years(2025,6),2,2)
assert.deepEqual(H.transferSeries([1,2,3,4],t),[1,2,3,4,4,4]);assert.equal(t.map[5].kind,'duplicated')
// finer new structure (half-yearly): old data to the period commencing at the same date, the rest zero
t=H.buildHorizonTransferMap(years(2025,3),half(2025,6),1,2)
assert.deepEqual(H.transferSeries([10,20,30],t),[10,0,20,0,30,0])
// coarser new structure: collisions reported, first kept
t=H.buildHorizonTransferMap(half(2025,4),years(2025,2),0,0)
assert.deepEqual(H.transferSeries([1,2,3,4],t),[1,3]);assert.ok(t.warnings.length)
// production longer when old production is a partial year list
t=H.buildHorizonTransferMap(years(2025,3),years(2025,5),1,1)
assert.deepEqual(H.transferSeries([1,2,3],t),[1,2,3,3,3])
// invalid
assert.equal(H.buildHorizonTransferMap([],years(2025,2),0,0).valid,false)
assert.equal(H.buildHorizonTransferMap(years(2025,2),years(2025,2),5,0).valid,false)
assert.equal(H.buildHorizonTransferMap([{startDate:'2025-01-01',endDate:'2025-12-31'},{startDate:'2026-02-01',endDate:'2026-12-31'}],years(2025,2),0,0).valid,false)
// form migration
t=H.buildHorizonTransferMap(years(2025,4),years(2025,6),2,2)
const forms={sales:[{productId:'p',productionStartPeriod:3,productionEndPeriod:4,periods:[1,2,3,4].map(i=>({period:String(i),salesQuantity:i*10,note:'x'}))}],
 ledger:[{id:'a',period:2,amount:5},{id:'b',period:9,amount:7}]}
const m=H.migratePeriodicFormData(forms,t)
assert.equal(m.value.sales[0].periods.length,6);assert.deepEqual(m.value.sales[0].periods.map(p=>p.salesQuantity),[10,20,30,40,40,40]);assert.deepEqual(m.value.sales[0].periods.map(p=>p.period),['1','2','3','4','5','6'])
assert.equal(m.value.sales[0].productionStartPeriod,3);assert.equal(m.value.sales[0].productionEndPeriod,4)
assert.equal(m.value.ledger.length,1);assert.equal(m.value.ledger[0].period,2)
assert.equal(forms.sales[0].periods.length,4)
// construction longer inserts zero rows
t=H.buildHorizonTransferMap(years(2025,4),years(2025,5),2,3)
const z=H.migratePeriodicFormData({periods:[1,2,3,4].map(i=>({period:String(i),amount:i,label:'l'}))},t).value.periods
assert.deepEqual(z.map(p=>p.amount),[1,2,0,3,4]);assert.equal(z[2].label,'l')
console.log('planning horizon transfer passed')
// indirect-effect rows follow the horizon transfer
{
 const src=await (await import('node:fs/promises')).readFile(new URL('../src/features/projects/planningHorizonTransfer.ts',import.meta.url),'utf8')
 void src
}
// indirect-effect rows follow the horizon transfer (COMFAR VIII.K)
{
 const tt=H.buildHorizonTransferMap(years(2025,5),years(2025,6),2,3)
 const r=H.migratePeriodicFormData({economic:{indirectEffects:[{id:'a',values:[1,2,3,4,5]}]}},tt).value.economic.indirectEffects[0].values
 assert.deepEqual(r.map(x=>x??0),[1,2,0,3,4,5])
}
