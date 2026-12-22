import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const tr=async f=>ts.transpileModule(await readFile(new URL('../src/features/projects/'+f,import.meta.url),'utf8'),{compilerOptions:{}}).outputText
const url=c=>'data:text/javascript;base64,'+Buffer.from(c).toString('base64')
const val=url(await tr('economicItemValuation.ts'))
const M=await import(url((await tr('economicItemTransfer.ts')).replace("'./economicItemValuation'",JSON.stringify(val))))
const forms={economic:{adjustments:[]},
 sales:[{productId:'p',periods:[{period:'1',salesQuantity:10,netUnitPrice:5},{period:'2',salesQuantity:0,netUnitPrice:5}]}],
 assets:[{id:'a',metadata:{description:'Mill'},acquisitionPeriods:[{period:'1',quantity:2,unitPrice:50,total:null}]}],
 productionCosts:[{id:'c',metadata:{description:'Ore'},basis:'nominal-capacity',adjustments:[]},{id:'d',metadata:{description:'Gas'},basis:'period-adjustments',adjustments:[{period:'1',quantity:3,unitPrice:4,total:null}]}]}
const r=M.transferFinancialItemsToEconomic(forms)
assert.equal(r.added,3);assert.deepEqual(r.skipped,['Ore'])
assert.equal(r.items.find(x=>x.id==='xfer:sales:p:1').financialAmount,50)
assert.equal(r.items.find(x=>x.id==='xfer:asset:a:1').financialAmount,100)
assert.equal(r.items.find(x=>x.id==='xfer:cost:d:1').treatment,'cost')
forms.economic.adjustments=r.items
assert.equal(M.transferFinancialItemsToEconomic(forms).added,0)
console.log('economic item transfer passed')
