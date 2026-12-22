import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const src=await readFile(new URL('../src/features/projects/costCentreAllocation.ts',import.meta.url),'utf8')
const M=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{}}).outputText).toString('base64'))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
const products=[{productId:'1',revenue:500,directCost:100,materialCost:60,labourCost:20},{productId:'2',revenue:300,directCost:200,materialCost:50,labourCost:100},{productId:'3',revenue:200,directCost:100,materialCost:40,labourCost:10}]
// table 2 of the manual: A: p1,p2   B: p2,p3,p4(absent)
const centres=[{id:'A',name:'A',group:'production',productIds:['1','2']},{id:'B',name:'B',group:'services',productIds:['2','3']}]
let r=M.buildCostCentreAllocation({centres,products,indirectItems:[
 {id:'i1',label:'x',centreId:'A',amount:90,key:'direct-cost'},
 {id:'i2',label:'y',centreId:'B',amount:60,key:'sales-revenue'},
 {id:'i3',label:'z',centreId:null,amount:100,key:'equal-products'}]})
assert.ok(r.valid,r.issues.join())
// i1 only to products 1,2 by direct cost 100:200
near(r.products[0].allocatedByItem.i1,30);near(r.products[1].allocatedByItem.i1,60);assert.equal(r.products[2].allocatedByItem.i1,undefined)
// i2 only to 2,3 by revenue 300:200
near(r.products[1].allocatedByItem.i2,36);near(r.products[2].allocatedByItem.i2,24)
// i3 equally
for(const p of r.products)near(p.allocatedByItem.i3,100/3)
near(r.totalAllocated,250);near(r.unallocated,0);near(r.totalIndirect,250)
near(r.products[0].margin,500-100-30-100/3)
// reconciliation: sum of product allocation = total
near(r.products.reduce((a,p)=>a+p.allocatedIndirect,0),r.totalAllocated)
// centre results
near(r.centres[0].indirect,90);near(r.centres[1].indirect,60)
// material / labour keys, eligible subset
r=M.buildCostCentreAllocation({centres,products,indirectItems:[{id:'m',label:'',centreId:'A',amount:110,key:'direct-material-cost'},{id:'l',label:'',centreId:'B',amount:110,key:'direct-labour-cost'}]})
near(r.products[0].allocatedByItem.m,60);near(r.products[1].allocatedByItem.m,50);near(r.products[1].allocatedByItem.l,100);near(r.products[2].allocatedByItem.l,10)
// user defined over eligible products
r=M.buildCostCentreAllocation({centres,products,indirectItems:[{id:'u',label:'',centreId:'A',amount:200,key:'user-defined',userPercentages:{'1':25,'2':75}}]})
near(r.products[0].allocatedByItem.u,50);near(r.products[1].allocatedByItem.u,150)
r=M.buildCostCentreAllocation({centres,products,indirectItems:[{id:'u',label:'',centreId:'A',amount:200,key:'user-defined',userPercentages:{'1':25,'2':70}}]})
assert.ok(r.valid);near(r.unallocated,200);assert.deepEqual(r.unallocatedItemIds,['u']);assert.ok(r.issues.length)
// centre without products keeps item unallocated
r=M.buildCostCentreAllocation({centres:[...centres,{id:'C',name:'C',productIds:[]}],products,indirectItems:[{id:'c',label:'',centreId:'C',amount:40,key:'direct-cost'}]})
near(r.unallocated,40)
// direct items by centre
r=M.buildCostCentreAllocation({centres,products,directItems:[{id:'d',label:'',productId:'2',centreId:'B',amount:80}],indirectItems:[]})
near(r.centres[1].direct,80);near(r.centres[1].total,80)
// invalid
for(const bad of [{centres,products:[],indirectItems:[]},{centres,products,indirectItems:[{id:'a',label:'',centreId:'Z',amount:1,key:'direct-cost'}]},{centres,products,indirectItems:[{id:'a',label:'',centreId:'A',amount:-1,key:'direct-cost'}]},{centres:[centres[0],centres[0]],products,indirectItems:[]},{centres:[{id:'A',name:'',productIds:['9']}],products,indirectItems:[]}])
 assert.equal(M.buildCostCentreAllocation(bad).valid,false)
console.log('cost centre allocation passed')
// schedule over periods (COMFAR IX/X cost by cost centre)
{
 const per=k=>({centres,products:products.map(p=>({...p,revenue:p.revenue*k,directCost:p.directCost*k})),directItems:[{id:'d',label:'',productId:'2',centreId:'B',amount:10*k}],indirectItems:[{id:'i1',label:'',centreId:'A',amount:90*k,key:'direct-cost'},{id:'i2',label:'',centreId:'B',amount:60*k,key:'sales-revenue'}]})
 const S=M.buildCostCentreSchedule([per(1),per(2),per(3)])
 assert.ok(S.valid,S.issues.join())
 assert.deepEqual(S.centres[0].indirect,[90,180,270]);assert.deepEqual(S.centres[1].direct,[10,20,30]);assert.deepEqual(S.centres[1].total,[70,140,210])
 assert.deepEqual(S.totalByPeriod,[160,320,480]);near(S.grandTotal,960)
 assert.deepEqual(S.groups.map(g=>g.group),['production','services']);assert.deepEqual(S.groups[1].total,[70,140,210])
 near(S.products.reduce((a,p)=>a+p.allocatedSum,0),S.centres.reduce((a,c)=>a+c.indirect.reduce((x,y)=>x+y,0),0))
 near(S.products[0].marginSum,S.products[0].margin.reduce((a,b)=>a+b,0))
 assert.equal(M.buildCostCentreSchedule([]).valid,false)
 const mismatch=M.buildCostCentreSchedule([per(1),{...per(2),centres:[centres[0]]}])
 assert.equal(mismatch.valid,false)
 const un=M.buildCostCentreSchedule([per(1),{...per(2),centres:[...centres,{id:'C',name:'C',productIds:[]}],indirectItems:[{id:'c',label:'',centreId:'C',amount:5,key:'direct-cost'}]}])
 assert.equal(un.valid,false,'centre list differs between periods')
 const warn=M.buildCostCentreSchedule([{...per(1),centres:[...centres,{id:'C',name:'C',productIds:[]}],indirectItems:[{id:'c',label:'',centreId:'C',amount:5,key:'direct-cost'}]}])
 assert.ok(warn.valid&&warn.unallocatedByPeriod[0]===5&&warn.issues.length===1)
}
console.log('cost-centre schedule passed')
