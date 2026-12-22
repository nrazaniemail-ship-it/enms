import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const src=await readFile(new URL('../src/features/projects/comfarStockModel.ts',import.meta.url),'utf8')
const S=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{}}).outputText).toString('base64'))
const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,(m||'')+' '+a+' vs '+b)
near(S.stockTurnoverCoefficient(12,30),12);near(S.stockTurnoverCoefficient(6,60),3);assert.equal(S.stockTurnoverCoefficient(12,0),null)
// value algorithm: Mdc 30 -> c=12 for a year; basis 1200 => RV=100
let r=S.calculateStockItem({id:'a',name:'a',category:'material',mode:'value',daysCoverage:30,periodMonths:[12,12,12],basis:[1200,1200,1200]})
assert.ok(r.valid);near(r.rows[0].closingValue,100);near(r.rows[0].deltaValue,100);near(r.rows[1].deltaValue,0)
// initial stock 500 + starting 300 = 800: consumed in period 1 (X=800-1200<0 => RV=100), released = 700
r=S.calculateStockItem({id:'a',name:'a',category:'material',mode:'value',daysCoverage:30,periodMonths:[12,12,12],basis:[1200,1200,1200],startingBalance:300,initialStocks:[200,300]})
near(r.initialStock,800);near(r.rows[0].closingValue,100);near(r.rows[0].deltaValue,-700);near(r.rows[0].releasedAsOtherIncome,700);near(r.rows[0].initialStockConsumed,800)
// big initial stock lasts several periods: IVT 3000, basis 1000/yr, c=12 -> RV=83.33; X1=2000, X2=1000, X3=0 -> RV
r=S.calculateStockItem({id:'b',name:'b',category:'material',mode:'value',daysCoverage:30,periodMonths:[12,12,12,12],basis:[1000,1000,1000,1000],initialStocks:[3000]})
near(r.rows[0].closingValue,2000);near(r.rows[1].closingValue,1000);near(r.rows[2].closingValue,1000/12);near(r.rows[3].closingValue,1000/12);near(r.rows[3].deltaValue,0)
near(r.rows[2].deltaValue,1000/12-1000)
// quantity algorithm with price change: opening 100 units at price 5, production price 8; usage 120/yr, c=12 -> RS=10
r=S.calculateStockItem({id:'q',name:'q',category:'material',mode:'quantity',daysCoverage:30,periodMonths:[12,12],productionQuantity:[60,60],quantityPerUnit:[2,2],price:[8,8],startingBalance:100,initialPrice:5})
// X1=100-120<0 -> RS=10 units; value 80; delta 80-500
near(r.rows[0].closingStock,10);near(r.rows[0].closingValue,80);near(r.rows[0].deltaValue,80-500);near(r.rows[1].deltaValue,0)
// partial consumption: opening 300 units, usage 120: X=180>RS=10
r=S.calculateStockItem({id:'q',name:'q',category:'material',mode:'quantity',daysCoverage:30,periodMonths:[12,12],productionQuantity:[60,60],quantityPerUnit:[2,2],price:[8,8],startingBalance:300,initialPrice:8})
near(r.rows[0].closingStock,180);near(r.rows[1].closingStock,60);near(r.rows[0].initialStockConsumed,120)
// receivable/payable: value mode only, start at 0
r=S.calculateStockItem({id:'r',name:'r',category:'receivable',mode:'value',daysCoverage:60,periodMonths:[12],basis:[1200]});near(r.rows[0].closingValue,200)
assert.equal(S.calculateStockItem({id:'r',name:'r',category:'receivable',mode:'value',daysCoverage:60,periodMonths:[12],basis:[1200],startingBalance:5}).valid,false)
assert.equal(S.calculateStockItem({id:'r',name:'r',category:'payable',mode:'quantity',daysCoverage:60,periodMonths:[12]}).valid,false)
assert.equal(S.calculateStockItem({id:'r',name:'r',category:'work-in-progress',mode:'value',daysCoverage:60,periodMonths:[12],basis:[1200],initialStocks:[5]}).valid,false)
assert.equal(S.calculateStockItem({id:'r',name:'r',category:'material',mode:'value',daysCoverage:0,periodMonths:[12],basis:[1]}).valid,false)
assert.equal(S.calculateStockItem({id:'r',name:'r',category:'material',mode:'value',daysCoverage:30,periodMonths:[12,12],basis:[1]}).valid,false)
// net working capital
const nwc=S.calculateStockNetWorkingCapital([
 {id:'m',name:'m',category:'material',mode:'value',daysCoverage:30,periodMonths:[12,12],basis:[1200,1200]},
 {id:'ar',name:'ar',category:'receivable',mode:'value',daysCoverage:60,periodMonths:[12,12],basis:[1200,2400]},
 {id:'ap',name:'ap',category:'payable',mode:'value',daysCoverage:30,periodMonths:[12,12],basis:[1200,1200]}])
assert.ok(nwc.valid,nwc.issues.join())
near(nwc.currentAssets[0],300);near(nwc.currentAssets[1],500);near(nwc.currentLiabilities[0],100)
near(nwc.netWorkingCapital[0],200);near(nwc.changeInNetWorkingCapital[0],200);near(nwc.changeInNetWorkingCapital[1],200)
assert.equal(S.calculateStockNetWorkingCapital([]).valid,false)
console.log('comfar stock model passed')
