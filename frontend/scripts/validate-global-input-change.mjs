import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const src=await readFile(new URL('../src/features/projects/globalInputChange.ts',import.meta.url),'utf8')
const G=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src.replace(/import type[^\n]*\n/,''),{compilerOptions:{}}).outputText).toString('base64'))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
const forms={assets:[{id:'a1',acquisitionPeriods:[{period:'1',quantity:2,unitPrice:100,total:200},{period:'2',quantity:null,unitPrice:null,total:50}]}],
 productionCosts:[{id:'c1',standardQuantity:3,standardUnitPrice:10,standardTotal:null,adjustments:[{quantity:1,unitPrice:5,total:5}]}],
 sales:[{productId:'p',periods:[{salesQuantity:100,netUnitPrice:10},{salesQuantity:null,netUnitPrice:12}]}],
 economic:{adjustments:[{id:'e1',financialAmount:100,economicAmount:80,unitPrice:4}]}}
const r=G.applyGlobalInputChanges(forms,[{group:'fixedInvestment',id:'a1',quantityPercent:10,pricePercent:-20},{group:'productionCosts',id:'c1',quantityPercent:0,pricePercent:50},{group:'sales',id:'p',quantityPercent:-10,pricePercent:5},{group:'economic',id:'e1',quantityPercent:10,pricePercent:0}])
assert.ok(r.valid,r.issues.join())
const a=r.forms.assets[0].acquisitionPeriods
near(a[0].quantity,2.2);near(a[0].unitPrice,80);near(a[0].total,200*1.1*0.8);near(a[1].total,50*1.1*0.8);assert.equal(a[1].quantity,null)
near(r.forms.productionCosts[0].standardUnitPrice,15);near(r.forms.productionCosts[0].standardQuantity,3);assert.equal(r.forms.productionCosts[0].standardTotal,null);near(r.forms.productionCosts[0].adjustments[0].unitPrice,7.5)
near(r.forms.sales[0].periods[0].salesQuantity,90);near(r.forms.sales[0].periods[0].netUnitPrice,10.5);assert.equal(r.forms.sales[0].periods[1].salesQuantity,null)
near(r.forms.economic.adjustments[0].financialAmount,110);near(r.forms.economic.adjustments[0].economicAmount,88)
assert.equal(r.changedItems,4);assert.equal(forms.assets[0].acquisitionPeriods[0].quantity,2)
for(const bad of [[{group:'sales',id:'zz',quantityPercent:1,pricePercent:0}],[{group:'sales',id:'p',quantityPercent:-100,pricePercent:0}],[{group:'sales',id:'p',quantityPercent:NaN,pricePercent:0}],[{group:'sales',id:'p',quantityPercent:1,pricePercent:0},{group:'sales',id:'p',quantityPercent:2,pricePercent:0}]])assert.equal(G.applyGlobalInputChanges(forms,bad).valid,false)
assert.equal(G.applyGlobalInputChanges(forms,[{group:'sales',id:'p',quantityPercent:0,pricePercent:0}]).changedItems,0)
console.log('global input change passed')
