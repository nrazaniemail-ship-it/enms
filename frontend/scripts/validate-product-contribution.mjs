import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const src=await readFile(new URL('../src/features/projects/productContribution.ts',import.meta.url),'utf8')
const M=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{}}).outputText).toString('base64'))
const cost=(o)=>({classification:'direct',productId:'A',metadata:{description:'x'},basis:'per-unit-output',standardQuantity:2,standardUnitPrice:10,standardTotal:null,nominalCapacity:null,fixedPercent:20,variablePercent:80,adjustments:[],...o})
const rows=[{productId:'A',period:1,netSalesRevenue:1000,costOfSales:600},{productId:'A',period:2,netSalesRevenue:2000,costOfSales:900},{productId:'B',period:1,netSalesRevenue:500,costOfSales:300},{productId:'B',period:2,netSalesRevenue:0,costOfSales:0}]
const costs=[cost({}),cost({standardQuantity:1,standardUnitPrice:30,fixedPercent:100,variablePercent:0}),cost({productId:'B',fixedPercent:50,variablePercent:50})]
// A: 20*.8=16 variable of 50 -> wait unit costs 20 and 30: variable=(20*.8+30*0)/50=.32
let r=M.buildProductContribution(rows,costs,2)
assert.equal(r.valid,true,r.issues.join())
const a1=r.products[0].rows[0]
assert.ok(Math.abs(a1.variableCost-192)<1e-9);assert.ok(Math.abs(a1.fixedCost-408)<1e-9)
assert.ok(Math.abs(a1.directContribution-(1000-600))<1e-9)
assert.ok(Math.abs(a1.variableMarginPercent-80.8)<1e-9)
assert.ok(Math.abs(a1.breakEvenSales-408/0.808)<1e-6)
assert.equal(r.products[1].rows[0].variableCost,150)
{
 const cs=[cost({costNature:'material'}),cost({standardQuantity:1,standardUnitPrice:30,fixedPercent:100,variablePercent:0,costNature:'personnel'}),cost({productId:'B',fixedPercent:50,variablePercent:50})]
 const q=M.buildProductContribution(rows,cs,2)
 const a=q.products[0].rows[0]
 assert.ok(Math.abs(a.variableByNature.material-192)<1e-9);assert.ok(Math.abs(a.fixedByNature.personnel-360)<1e-9);assert.ok(Math.abs(a.fixedByNature.material-48)<1e-9)
 const sum=o=>Object.values(o).reduce((x,y)=>x+y,0)
 assert.ok(Math.abs(sum(a.variableByNature)-a.variableCost)<1e-9);assert.ok(Math.abs(sum(a.fixedByNature)-a.fixedCost)<1e-9)
 assert.ok(Math.abs(sum(q.totals[0].variableByNature)-q.totals[0].variableCost)<1e-9)
 assert.equal(q.products[1].rows[0].variableByNature.other,150)
}
assert.equal(r.products[1].rows[1].breakEvenSales,null)
assert.ok(Math.abs(r.totals[0].revenue-1500)<1e-9);assert.ok(Math.abs(r.totals[0].directContribution-600)<1e-9)
assert.equal(M.buildProductContribution(rows,[cost({fixedPercent:10})],2).valid,false)
assert.equal(M.buildProductContribution(rows,[cost({}),cost({basis:'period-adjustments',adjustments:[{total:5,fixedPercent:0,variablePercent:100}]})],2).valid,false)
console.log('product contribution passed')
{
 const t=[{period:1,revenue:1500,variableCost:342,variableMargin:1158,fixedCost:558,directContribution:600}]
 const e=[{costOfGoodsSold:950,abnormalWasteExpense:10,depreciation:100,ebit:520,shortTermDepositInterest:5,interestExpense:30}]
 const b=M.buildOperatingBridge(t,e)[0]
 assert.equal(b.unallocatedIndirectCosts,60)
 assert.equal(b.contribution,540);assert.equal(b.operationalMargin,440)
 assert.ok(Math.abs(b.breakEvenInclFinanceSales-(558+30)/(1158/1500))<1e-9);assert.equal(b.otherItems,80);assert.equal(b.grossProfitFromOperations,495)
 assert.ok(Math.abs(b.grossProfitPercent-33)<1e-9)
 assert.deepEqual(M.buildOperatingBridge(t,[]),[])
 console.log('operating bridge passed')
}
{
 const products=[{productId:'A',revenue:1000,directCost:400},{productId:'B',revenue:500,directCost:100}]
 let r=M.buildProductProfitability({products,unallocatedIndirectCosts:100,depreciation:50,key:'direct-cost'})
 assert.equal(r.valid,true)
 assert.equal(r.rows[0].operatingCost,400+80);assert.equal(r.rows[1].operatingCost,100+20)
 assert.equal(r.rows[0].totalProductionCost,400+80+40);assert.equal(r.rows[0].factoryCoverage,2.5)
 assert.ok(Math.abs(r.rows.reduce((a,x)=>a+x.totalProductionCost,0)-650)<1e-9)
 r=M.buildProductProfitability({products,unallocatedIndirectCosts:100,depreciation:0,key:'equal-products'});assert.equal(r.rows[1].operatingCost,150)
 assert.equal(M.buildProductProfitability({products,unallocatedIndirectCosts:100,depreciation:0,key:'user-defined',userPercentages:{A:70,B:20}}).valid,false)
 assert.equal(M.buildProductProfitability({products:[products[0]],unallocatedIndirectCosts:0,depreciation:0,key:'direct-cost'}).valid,false)
 console.log('product profitability passed')
}
{
 // direct costs by cost centre: A item1 (20) -> centre X, item2 (30) -> centre Y; B unassigned
 const cs=[cost({costCentreId:'X'}),cost({standardQuantity:1,standardUnitPrice:30,fixedPercent:100,variablePercent:0,costCentreId:'Y'}),cost({productId:'B',fixedPercent:50,variablePercent:50})]
 const q=M.buildProductContribution(rows,cs,2)
 const a=q.products[0].rows[0].directByCentre
 assert.ok(Math.abs(a.X-600*20/50)<1e-9);assert.ok(Math.abs(a.Y-600*30/50)<1e-9)
 assert.ok(Math.abs(Object.values(a).reduce((x,y)=>x+y,0)-600)<1e-9)
 assert.ok(Math.abs(q.products[1].rows[0].directByCentre['']-300)<1e-9)
 console.log('direct cost by centre passed')
}
