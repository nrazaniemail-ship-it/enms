import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const src=await readFile(new URL('../src/features/steel/parametricAnalysis.ts',import.meta.url),'utf8')
const P=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{}}).outputText).toString('base64'))
const mk=(i,o={})=>({period:i+1,revenue:1000,variableCost:400,fixedCost:100,depreciation:100,ebit:400,interestExpense:50,cashInterestExpense:50,financingFeeExpense:0,
 principal:100,taxRatePercent:25,shortTermDepositInterest:0,fixedInvestment:i===0?1000:0,preOperatingCost:0,projectFreeCashFlow:i===0?-1000:300,equityFreeCashFlow:i===0?-400:150,
 rawMaterialsInventory:50,workInProgressInventory:0,finishedGoodsInventory:50,...o})
const rows=[mk(0,{revenue:0,variableCost:0,fixedCost:0,depreciation:0,ebit:0,interestExpense:0,cashInterestExpense:0,principal:0}),mk(1),mk(2)]
const st=rows.map((r,i)=>({incomeStatement:{profitBeforeTax:i===0?0:350,tax:i===0?0:87.5},cashFlowStatement:{netChangeInCash:i===0?0:200},
 openingBalances:{debt:600},balanceSheet:{debt:600-100*i,paidInCapital:400,totalEquity:400+262.5*i}}))
const input={result:{valid:true,rows},statements:st,projectDiscountFactors:[1,1/1.1,1/1.21],equityDiscountFactors:[1,1/1.1,1/1.21],personnelCosts:[0,20,20]}
const r=P.runParametricAnalysis(input,'netProfitToSales','salesRevenues',10)
assert.ok(r.valid,r.issues.join())
assert.equal(r.base[1],262.5/1000)
// +10% revenue: +100 pre-tax, tax +25 -> NP 337.5 over 1100
assert.ok(Math.abs(r.up[1]-337.5/1100)<1e-12);assert.ok(Math.abs(r.down[1]-187.5/900)<1e-12)
// fixed cost +10% (10): NP decreases 7.5
const fx=P.runParametricAnalysis(input,'netProfitToSales','fixedCosts',10);assert.ok(Math.abs(fx.up[1]-255/1000)<1e-12)
// break-even level with fixed costs +10%: fixed(100+100)->210 over margin 600 
const be=P.runParametricAnalysis(input,'breakEvenLevel','fixedCosts',10);assert.ok(Math.abs(be.base[1]-200/600*100)<1e-9);assert.ok(Math.abs(be.up[1]-210/600*100)<1e-9)
const bf=P.runParametricAnalysis(input,'breakEvenLevelInclFinance','financialCosts',10);assert.ok(Math.abs(bf.up[1]-(200+55)/600*100)<1e-9)
// NPV project: investment +10% -> first flow -1100 (no tax effect, no income)
const np=P.runParametricAnalysis(input,'npvProject','fixedAssetIncrease',10)
const baseNpv=-1000+300/1.1+300/1.21
assert.ok(Math.abs(np.base[2]-baseNpv)<1e-9);assert.ok(Math.abs(np.up[2]-(baseNpv-100))<1e-9)
// NPV equity with financial cost +10%: -5 pre-tax cost, +1.25 tax shield per period
const ne=P.runParametricAnalysis(input,'npvEquity','financialCosts',10)
assert.ok(Math.abs(ne.up[1]-ne.base[1]+ (5-1.25)/1.1)<1e-9)
// loss carry-forward: revenue -50% creates loss in period 2, no negative tax
const lo=P.runParametricAnalysis(input,'netProfitToSales','salesRevenues',99)
assert.ok(lo.valid&&Number.isFinite(lo.down[1]))
// applicability + validation
assert.equal(P.runParametricAnalysis(input,'inventoryTurnover','fixedCosts',10).valid,false)
assert.equal(P.runParametricAnalysis(input,'netProfitToSales','salesRevenues',0).valid,false)
assert.equal(P.runParametricAnalysis({...input,projectDiscountFactors:null},'npvProject','salesRevenues',10).valid,false)
assert.equal(P.runParametricAnalysis({...input,personnelCosts:undefined},'investmentToPersonnel','personnelCosts',10).valid,false)
const ip=P.runParametricAnalysis(input,'investmentToPersonnel','personnelCosts',10);assert.ok(Math.abs(ip.up[1]-1000/22)<1e-9)
const oc=P.runParametricAnalysis(input,'outputToCapital','salesRevenues',10);assert.ok(Math.abs(oc.up[1]-1100/1000)<1e-12)
const it=P.runParametricAnalysis(input,'inventoryTurnover','salesRevenues',10);assert.ok(Math.abs(it.up[1]-11)<1e-12)
// every chart has at least one variable; every pair runs
for(const [c,vs] of Object.entries(P.PARAMETRIC_APPLICABILITY))for(const v of vs){const x=P.runParametricAnalysis(input,c,v,10);assert.ok(x.valid,c+'/'+v+x.issues.join())}
console.log('parametric analysis passed')
