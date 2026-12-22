import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const src=ts.transpileModule(await readFile(new URL('../src/features/projects/projectFoundation.ts',import.meta.url),'utf8'),{compilerOptions:{}}).outputText
const mod=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))
const base=()=>{const f=mod.createBlankProjectFoundation();f.currencies.localCurrencyCode='IRR';return f}
const codes=f=>mod.validateProjectFoundation(f).map(i=>i.code)
assert.ok(!codes(base()).includes('invalid-reference-year'))
const f1=base();f1.planning.referenceYear=1403;f1.planning.accountingUnitExponent=6;f1.currencies.referenceCurrencyCode='irr'
for(const c of ['invalid-reference-year','invalid-accounting-unit','unknown-reference-currency','too-many-currencies'])assert.ok(!codes(f1).includes(c),c)
const f2=base();f2.planning.referenceYear=14;f2.planning.accountingUnitExponent=10;f2.currencies.referenceCurrencyCode='USD'
for(const c of ['invalid-reference-year','invalid-accounting-unit','unknown-reference-currency'])assert.ok(codes(f2).includes(c),c)
const f3=base();f3.currencies.foreignCurrencies=Array.from({length:20},(_,i)=>({id:'c'+i,code:'C'+i,name:'n',exchangeRates:[]}))
assert.ok(codes(f3).includes('too-many-currencies'))
f3.currencies.foreignCurrencies.pop();assert.ok(!codes(f3).includes('too-many-currencies'))
console.log('Project foundation reference-field validation passed.')
{
 const f=base();f.inflation.indices=[{id:'l',name:'L',currencyCode:'IRR',rates:[]},{id:'f',name:'F',currencyCode:'EUR',rates:[]}]
 f.currencies.foreignCurrencies=[{id:'e',code:'EUR',name:'',exchangeRates:[],devaluation:{enabled:true,baseRateToLocal:null,localIndexId:'',currencyIndexId:''}}]
 assert.ok(codes(f).includes('invalid-devaluation-base-rate'));assert.ok(codes(f).includes('unknown-devaluation-index'))
 f.currencies.foreignCurrencies[0].devaluation={enabled:true,baseRateToLocal:100,localIndexId:'l',currencyIndexId:'f'}
 assert.ok(!codes(f).includes('invalid-devaluation-base-rate'));assert.ok(!codes(f).includes('unknown-devaluation-index'))
 f.currencies.foreignCurrencies[0].devaluation={enabled:false,baseRateToLocal:null,localIndexId:'',currencyIndexId:''}
 assert.ok(!codes(f).includes('unknown-devaluation-index'))
 console.log('devaluation foundation validation passed.')
}
{
 const f=base();f.inflation.indices=[{id:'l',name:'L',currencyCode:'IRR',rates:[]}]
 f.inflation.assetRevaluation=[{assetId:'a1',indexId:'zzz'}]
 assert.ok(codes(f).includes('unknown-asset-revaluation-index'))
 f.inflation.assetRevaluation=[{assetId:'a1',indexId:'l'}]
 assert.ok(!codes(f).includes('unknown-asset-revaluation-index'))
 console.log('asset revaluation foundation validation passed.')
}
{
 const f=base();f.costCentres={active:true,items:[{id:'c',code:'C1',name:'Prod',group:'production',productIds:['p1','p2']}]}
 assert.ok(!codes(f).includes('invalid-cost-centre-group'));assert.ok(!codes(f).includes('duplicate-cost-centre-product'))
 f.costCentres.items[0].group='nonsense';f.costCentres.items[0].productIds=['p1','p1']
 assert.ok(codes(f).includes('invalid-cost-centre-group'));assert.ok(codes(f).includes('duplicate-cost-centre-product'))
 console.log('cost centre group/product foundation validation passed.')
}
