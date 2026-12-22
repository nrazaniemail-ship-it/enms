import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const tr=async f=>ts.transpileModule(await readFile(new URL('../src/features/steel/'+f,import.meta.url),'utf8'),{compilerOptions:{}}).outputText
const url=c=>'data:text/javascript;base64,'+Buffer.from(c).toString('base64')
const R=await import(url(await tr('periodicRatios.ts')))
const row=(o)=>({period:1,revenue:100,principal:10,cashInterestExpense:5,financingFeeExpense:1,fixedInvestment:0,preOperatingCost:0,rawMaterialsInventory:5,workInProgressInventory:3,finishedGoodsInventory:2,projectFreeCashFlow:20,...o})
const st=(debt,eq,net)=>({openingBalances:{debt:100},cashFlowStatement:{netChangeInCash:net},balanceSheet:{debt,totalEquity:eq}})
const result={valid:true,rows:[row({period:1,fixedInvestment:200,preOperatingCost:50}),row({period:2,fixedInvestment:50})]}
const stm=[st(90,60,24),st(80,70,30)]
const r=R.buildPeriodicRatios(result,stm,{personnelCosts:[10,25],currentAssets:[50,60],currentLiabilities:[25,20],receivables:[10,12],payables:[5,0]})
assert.equal(r[0].cashFlowBeforeDebtService,24+10+5+1)
assert.equal(r[0].ltDebtToNetWorth,90/60)
assert.equal(r[0].cashFlowToLtDebt,40/100);assert.equal(r[1].cashFlowToLtDebt,46/90)
assert.equal(r[0].ltDebtServiceCoverage,40/16)
assert.equal(r[0].outputToCapital,100/250);assert.equal(r[1].outputToCapital,100/300)
assert.equal(r[1].investmentToPersonnelCost,300/25)
assert.equal(r[0].inventoryTurnover,0.1);assert.equal(r[0].netCashFlowToOutput,0.2)
assert.equal(r[0].currentRatio,2);assert.equal(r[1].debtorsToCreditors,null)
const n=R.buildPeriodicRatios(result,stm)
assert.equal(n[0].currentRatio,null);assert.equal(n[0].investmentToPersonnelCost,null)
assert.deepEqual(R.buildPeriodicRatios({valid:false,rows:[]},[]),[])
console.log('periodic ratios passed')
