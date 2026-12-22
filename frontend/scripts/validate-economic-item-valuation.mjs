import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const src=await readFile(new URL('../src/features/projects/economicItemValuation.ts',import.meta.url),'utf8')
const M=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{}}).outputText).toString('base64'))
const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,m+': '+a+' vs '+b)
const rates=[{currencyCode:'USD',oer:50000,ser:62500}] // SCF = 0.8
near(M.standardConversionFactor(50000,62500),0.8,'scf')
assert.equal(M.standardConversionFactor(0,1),null)
// FEA formulas (manual XII.D.3)
near(M.foreignExchangeAdjustment('local-domestic',100,60,0.8),100*0.6*(1/0.8-1),'fea domestic')
near(M.foreignExchangeAdjustment('local-border',100,60,0.8),100*0.4*(0.8-1),'fea border')
assert.ok(M.foreignExchangeAdjustment('local-domestic',100,60,0.8)>0)
assert.ok(M.foreignExchangeAdjustment('foreign-border',100,60,0.8)<0)
// calc support signs
assert.equal(M.ancillarySign('output','exported'),-1)
assert.equal(M.ancillarySign('output','importable'),1)
assert.equal(M.ancillarySign('input','imported'),1)
assert.equal(M.ancillarySign('input','exportable'),-1)
const T={financialValue:10,adjustmentFactor:0.9,fcePercent:50},O={financialValue:5,adjustmentFactor:1,fcePercent:0}
const cs=M.calculationSupport('output','exported',200,180,T,O) // amv=200-9-5=186
near(cs.amv,186,'cs amv');near(cs.af,186/180,'cs af')
near(cs.fce,(200-9*0.5-0)/186*100,'cs fce')
const cs2=M.calculationSupport('input','imported',200,180,T,O)
near(cs2.amv,214,'cs input amv')
const blank={category:'traded',tradeType:'exported',currencyCode:'USD',borderPrice:200,nonTradedPriceBasis:null,producerPrice:null,fcePercent:60,useCalculationSupport:false,
 transport:T,other:O,indirectEffectLocal:null,indirectEffectForeign:null,indirectEffectCurrencyCode:''}
let r=M.valuateEconomicItem({direction:'output',numeraire:'local-domestic',financialValue:180,valuation:blank,rates})
assert.equal(r.valid,true,r.issues.join())
near(r.amv,200,'amv');near(r.af,200/180,'af');near(r.fea,200*0.6*0.25,'fea')
near(r.ev1,230,'ev1');near(r.ev2,230,'ev2');near(r.conversionFactor,230/180,'cf')
r=M.valuateEconomicItem({direction:'output',numeraire:'local-border',financialValue:180,valuation:blank,rates})
near(r.ev1,200+200*0.4*-0.2,'ev1 border')
// calc support path
r=M.valuateEconomicItem({direction:'output',numeraire:'local-domestic',financialValue:180,valuation:{...blank,useCalculationSupport:true},rates})
near(r.amv,186,'cs amv via item');assert.ok(r.fce>0)
// indirect effects
r=M.valuateEconomicItem({direction:'output',numeraire:'local-domestic',financialValue:180,valuation:{...blank,indirectEffectLocal:-10,indirectEffectForeign:2,indirectEffectCurrencyCode:'USD'},rates})
near(r.ev2,r.ev1-10+2*62500,'ev2 domestic ie')
r=M.valuateEconomicItem({direction:'output',numeraire:'foreign-border',financialValue:180,valuation:{...blank,indirectEffectForeign:2,indirectEffectCurrencyCode:'USD'},rates})
near(r.ev2,r.ev1+2*0.8,'ev2 border ie')
// non traded
const nt={...blank,category:'non-traded',tradeType:null,nonTradedPriceBasis:'consumer'}
r=M.valuateEconomicItem({direction:'input',numeraire:'local-domestic',financialValue:100,valuation:nt,rates})
near(r.ev1,100,'consumer');near(r.fea,0,'nt fea')
r=M.valuateEconomicItem({direction:'input',numeraire:'local-domestic',financialValue:100,valuation:{...nt,nonTradedPriceBasis:'producer',producerPrice:80},rates})
near(r.ev1,80,'producer')
// validation
for(const [d,v] of [
 ['output',{...blank,tradeType:'imported'}],['input',{...blank,tradeType:'exported'}],
 ['output',{...blank,category:'traded',tradeType:'exportable'}],['output',{...blank,borderPrice:null}],
 ['output',{...blank,fcePercent:120}],['output',{...blank,currencyCode:'EUR'}],['output',{...blank,category:null}],
]) assert.equal(M.valuateEconomicItem({direction:d,numeraire:'local-domestic',financialValue:180,valuation:v,rates}).valid,false)
assert.equal(M.valuateEconomicItem({direction:'output',numeraire:'local-domestic',financialValue:null,valuation:blank,rates}).valid,false)
near(M.toNumeraire(1000,0.02),20,'numeraire')
console.log('validate-economic-item-valuation: OK')
assert.equal(M.consumptionRateOfInterest(1.5,3,2),6.5)
assert.equal(M.consumptionRateOfInterest(null,3,2),null);assert.equal(M.consumptionRateOfInterest(-1,3,2),null)
near(M.foreignCurrencyConversionFactor(0.8),1.25,'fccf');assert.equal(M.foreignCurrencyConversionFactor(0),null)
console.log('cri ok')
