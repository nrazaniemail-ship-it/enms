import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
const compile=async(rel,rep=[])=>{let o=ts.transpileModule(await readFile(new URL(rel,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;for(const [a,b] of rep)o=o.replace(a,b);return 'data:text/javascript;base64,'+Buffer.from(o).toString('base64')}
const rules=await compile('../src/features/projects/projectModelFormulaRules.ts')
const fm=await compile('../src/features/steel/financialModel.ts',[["from '../projects/projectModelFormulaRules'",`from '${rules}'`]])
const engine=await compile('../src/features/steel/periodicFinancialEngine.ts')
const adj=await compile('../src/features/projects/periodicAdjustmentsIntegration.ts',[["'../steel/periodicFinancialEngine'",JSON.stringify(engine)]])
const M=await import(await compile('../src/features/projects/assetRevaluation.ts',[["'../steel/financialModel'",JSON.stringify(fm)],["'./periodicAdjustmentsIntegration'",JSON.stringify(adj)]]))
const F=await import(fm)
const periods=[2025,2026,2027,2028].map((y,i)=>({index:i+1,startDate:y+'-01-01',endDate:y+'-12-31',days:y===2028?366:365,partial:false}))
const asset=(id,value)=>({id,name:id,originalValue:value,initialBookValue:value,scrapPercent:0,lengthYears:4,lengthMonths:0,ratePercent:25,method:'linear-to-zero',acquisitionPeriod:0,startingAtPeriod:1,acquisitionDate:'2025-01-01',startingAtDate:'2025-01-01',firstDepreciationMonths:12})
const assets=[asset('a',400),asset('b',400)]
const dep=a=>F.calculateComfarCalendarAssetLifecycle([a],[],periods,1).depreciation.periods.map(r=>r.depreciation)
const da=dep(assets[0]),db=dep(assets[1])
assert.ok(da[0]>0)
const yearIdx=[0,1,2,3]
const plan=[{assetId:'a',ratesPercent:[10,10,10]}]
let r=M.buildAssetRevaluationFactors({assets,sales:[],periods,fiscalYearStartMonth:1,plan,defaultRatesPercent:null,fiscalYearIndexOfPeriod:yearIdx})
assert.ok(r.factors,r.issues.join())
const fa=[1,1.1,1.21,1.331]
for(let i=0;i<4;i++){const exp=(da[i]*fa[i]+db[i])/(da[i]+db[i]);assert.ok(Math.abs(r.factors[i]-exp)<1e-9,'factor '+i)}
assert.equal(r.factors[0],1)
// default rates apply to unmapped assets
r=M.buildAssetRevaluationFactors({assets,sales:[],periods,fiscalYearStartMonth:1,plan,defaultRatesPercent:[5,5,5],fiscalYearIndexOfPeriod:yearIdx})
const fb=[1,1.05,1.1025,1.157625]
for(let i=0;i<4;i++){const exp=(da[i]*fa[i]+db[i]*fb[i])/(da[i]+db[i]);assert.ok(Math.abs(r.factors[i]-exp)<1e-9,'default '+i)}
// missing rates
r=M.buildAssetRevaluationFactors({assets,sales:[],periods,fiscalYearStartMonth:1,plan:[{assetId:'a',ratesPercent:[10]}],defaultRatesPercent:null,fiscalYearIndexOfPeriod:yearIdx})
assert.equal(r.factors,null);assert.ok(r.issues.length)
assert.equal(M.buildAssetRevaluationFactors({assets,sales:[],periods,fiscalYearStartMonth:1,plan:[],fiscalYearIndexOfPeriod:yearIdx}).factors,null)
console.log('asset revaluation passed')
