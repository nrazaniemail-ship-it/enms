import type { ProductOperatingPeriodRow } from './productOperatingSchedule'
import type { ProductionCostFormDraft } from './projectModelFormDrafts'

/**
 * COMFAR III "Direct costing - contribution by product" and product break-even (Expert Manual X.C.6).
 * Cost of sales per product comes from the validated product operating schedule (weighted-average stock
 * adjusted). It is split into variable and fixed parts using each direct cost item's fixed/variable percentages
 * weighted by its cost; mixed per-unit and period-adjustment items for one product are refused because their
 * weights are not comparable. Cost-centre overhead and unallocated indirect lines are outside this schedule.
 */
export type ProductContributionRow={
 period:number;revenue:number;variableCost:number;variableMargin:number;variableMarginPercent:number|null
 fixedCost:number;directContribution:number;directContributionPercent:number|null
 breakEvenSales:number|null;breakEvenCapacityPercent:number|null;fixedCostCoverage:number|null
 /** split by COMFAR cost nature; sums equal the totals; unclassified items count as other */
 variableByNature?:Record<CostNature,number>;fixedByNature?:Record<CostNature,number>
 /** direct cost of sales by assigned cost centre id ('' = not assigned); sums to variable + fixed cost */
 directByCentre?:Record<string,number>
}
export type CostNature='material'|'personnel'|'marketing'|'other'
export type ProductContributionResult={
 valid:boolean;issues:string[]
 products:{productId:string;rows:ProductContributionRow[]}[]
 totals:ProductContributionRow[]
}
const pct=(a:number,b:number)=>b!==0?a/b*100:null
const zeroNature=():Record<CostNature,number>=>({material:0,personnel:0,marketing:0,other:0})
function derive(revenue:number,variableCost:number,fixedCost:number,period:number):ProductContributionRow{
 const variableMargin=revenue-variableCost
 const ratio=revenue!==0?variableMargin/revenue:null
 const be=ratio!==null&&ratio>0?fixedCost/ratio:null
 return {period,revenue,variableCost,variableMargin,variableMarginPercent:pct(variableMargin,revenue),fixedCost,directContribution:variableMargin-fixedCost,
  directContributionPercent:pct(variableMargin-fixedCost,revenue),breakEvenSales:be,breakEvenCapacityPercent:be!==null&&revenue>0?be/revenue*100:null,
  fixedCostCoverage:fixedCost>0?variableMargin/fixedCost:null}
}
export function buildProductContribution(rows:ProductOperatingPeriodRow[],costs:ProductionCostFormDraft[],periodCount:number):ProductContributionResult{
 const issues:string[]=[]
 const productIds=[...new Set(rows.map(r=>r.productId))]
 const variableShare=new Map<string,number>()
 const natureShare=new Map<string,{variable:Record<CostNature,number>;fixed:Record<CostNature,number>}>()
 const centreShare=new Map<string,Record<string,number>>()
 for(const id of productIds){
  const items=costs.filter(c=>c.classification==='direct'&&c.productId===id&&(c.metadata.description.trim()||c.standardTotal!==null||c.standardUnitPrice!==null||c.adjustments.length))
  const unit=items.filter(c=>c.basis!=='period-adjustments'),adj=items.filter(c=>c.basis==='period-adjustments')
  if(unit.length&&adj.length){issues.push('Product '+id+' mixes per-unit and period-adjustment cost items; a variable/fixed split needs one basis.');continue}
  let w=0,v=0,bad=false
  const nv=zeroNature(),nf=zeroNature()
  let currentNature:CostNature='other'
  let currentCentre=''
  const centreW:Record<string,number>={}
  const take=(weight:number,variable:number|null,fixed:number|null)=>{
   if(variable===null||fixed===null||!Number.isFinite(variable)||!Number.isFinite(fixed)||variable<0||fixed<0||Math.abs(variable+fixed-100)>0.0001){bad=true;return}
   w+=weight;v+=weight*variable/100
   centreW[currentCentre]=(centreW[currentCentre]??0)+weight
   nv[currentNature]+=weight*variable/100;nf[currentNature]+=weight*fixed/100
  }
  for(const c of unit){
   const uc=c.basis==='per-unit-output'?(c.standardQuantity??0)*(c.standardUnitPrice??0):c.nominalCapacity?(c.standardTotal??0)/c.nominalCapacity:0
   currentNature=c.costNature??'other';currentCentre=c.costCentreId??'';take(uc,c.variablePercent,c.fixedPercent)
  }
  for(const c of adj){currentNature=c.costNature??'other';currentCentre=c.costCentreId??'';for(const a of c.adjustments)take(a.total??((a.quantity??0)*(a.unitPrice??0)),a.variablePercent,a.fixedPercent)}
  if(bad||!(w>0)){issues.push('Product '+id+' requires fixed and variable percentages totalling 100% on every direct cost item.');continue}
  variableShare.set(id,v/w)
  centreShare.set(id,Object.fromEntries(Object.entries(centreW).map(([k,x])=>[k,x/w])))
  const scale=(o:Record<CostNature,number>)=>Object.fromEntries(Object.entries(o).map(([k,x])=>[k,x/w])) as Record<CostNature,number>
  natureShare.set(id,{variable:scale(nv),fixed:scale(nf)})
 }
 if(issues.length)return {valid:false,issues,products:[],totals:[]}
 const products=productIds.map(id=>({productId:id,rows:Array.from({length:periodCount},(_,i)=>{
  const r=rows.find(x=>x.productId===id&&x.period===i+1)
  const cos=r?.costOfSales??0,share=variableShare.get(id) as number
  const row=derive(r?.netSalesRevenue??0,cos*share,cos*(1-share),i+1)
  const ns=natureShare.get(id)
  const times=(o:Record<CostNature,number>)=>Object.fromEntries(Object.entries(o).map(([k,x])=>[k,cos*x])) as Record<CostNature,number>
  if(ns){row.variableByNature=times(ns.variable);row.fixedByNature=times(ns.fixed)}
  const cs=centreShare.get(id)
  if(cs)row.directByCentre=Object.fromEntries(Object.entries(cs).map(([k,x])=>[k,cos*x]))
  return row
 })}))
 const totals=Array.from({length:periodCount},(_,i)=>{
  const col=products.map(p=>p.rows[i])
  const row=derive(col.reduce((a,r)=>a+r.revenue,0),col.reduce((a,r)=>a+r.variableCost,0),col.reduce((a,r)=>a+r.fixedCost,0),i+1)
  const sumNature=(pick:(r:ProductContributionRow)=>Record<CostNature,number>|undefined)=>col.reduce((acc,r)=>{const n=pick(r);if(n)for(const k of Object.keys(acc) as CostNature[])acc[k]+=n[k];return acc},zeroNature())
  row.variableByNature=sumNature(r=>r.variableByNature);row.fixedByNature=sumNature(r=>r.fixedByNature)
  return row
 })
 return {valid:true,issues:[],products,totals}
}

/**
 * Bridge from total direct contribution to gross profit from operations (COMFAR X.C.6 lower lines).
 * Costs of the periodic model not assigned to a product (engine cost of goods sold + abnormal waste minus the
 * product cost of sales) are shown as unallocated indirect costs; the remaining difference to the engine EBIT
 * (other income, subsidies, asset-sale and similar items) is shown separately so the bridge reconciles exactly.
 */
export type OperatingBridgeRow={
 period:number;directContribution:number;unallocatedIndirectCosts:number;contribution:number;depreciation:number
 operationalMargin:number;otherItems:number;ebit:number;depositInterest:number;financialCosts:number;grossProfitFromOperations:number
 grossProfitPercent:number|null
 breakEvenInclFinanceSales:number|null;breakEvenInclFinancePercent:number|null;fixedCostPlusFinanceCoverage:number|null
}
export function buildOperatingBridge(
 totals:ProductContributionRow[],
 engineRows:{costOfGoodsSold:number;abnormalWasteExpense:number;depreciation:number;ebit:number;shortTermDepositInterest:number;interestExpense:number}[],
):OperatingBridgeRow[]{
 if(totals.length!==engineRows.length)return []
 return totals.map((t,i)=>{
  const e=engineRows[i]
  const allocated=t.variableCost+t.fixedCost
  const unallocated=e.costOfGoodsSold+e.abnormalWasteExpense-allocated
  const contribution=t.directContribution-unallocated
  const operationalMargin=contribution-e.depreciation
  const otherItems=e.ebit-operationalMargin
  const gross=e.ebit+e.shortTermDepositInterest-e.interestExpense
  return {period:t.period,directContribution:t.directContribution,unallocatedIndirectCosts:unallocated,contribution,depreciation:e.depreciation,
   operationalMargin,otherItems,ebit:e.ebit,depositInterest:e.shortTermDepositInterest,financialCosts:e.interestExpense,grossProfitFromOperations:gross,
   grossProfitPercent:t.revenue!==0?gross/t.revenue*100:null,
   ...(()=>{
    const ratio=t.revenue!==0?t.variableMargin/t.revenue:null
    const fixedPlusFinance=t.fixedCost+e.interestExpense
    const be=ratio!==null&&ratio>0?fixedPlusFinance/ratio:null
    return {breakEvenInclFinanceSales:be,breakEvenInclFinancePercent:be!==null&&t.revenue>0?be/t.revenue*100:null,fixedCostPlusFinanceCoverage:fixedPlusFinance>0?t.variableMargin/fixedPlusFinance:null}
   })()}
 })
}

/**
 * Product profitability indicators (COMFAR X.C.6, "when Cost allocation is active and more than one product is
 * defined"): factory cost = direct product cost of sales; operating cost = factory cost + allocated indirect costs;
 * total production cost = operating cost + allocated depreciation. Margins and coverage ratios per product.
 */
export type ProductProfitabilityKey='direct-cost'|'sales-revenue'|'equal-products'|'user-defined'
export type ProductProfitabilityRow={
 productId:string;revenue:number
 factoryCost:number;factoryMargin:number;factoryMarginPercent:number|null;factoryCoverage:number|null
 operatingCost:number;operatingMargin:number;operatingMarginPercent:number|null;operatingCoverage:number|null
 totalProductionCost:number;totalMargin:number;totalMarginPercent:number|null;totalCoverage:number|null
}
export type ProductProfitabilityResult={valid:boolean;issues:string[];rows:ProductProfitabilityRow[]}
export function buildProductProfitability(args:{
 products:{productId:string;revenue:number;directCost:number}[]
 unallocatedIndirectCosts:number;depreciation:number
 key:ProductProfitabilityKey;userPercentages?:Record<string,number>
}):ProductProfitabilityResult{
 const {products,key}=args
 const issues:string[]=[]
 if(products.length<2)issues.push('Product profitability needs more than one product.')
 if(!(args.unallocatedIndirectCosts>=0))issues.push('Unallocated indirect costs must be non-negative for allocation.')
 if(!(args.depreciation>=0))issues.push('Depreciation must be non-negative.')
 let weights:number[]
 if(key==='equal-products')weights=products.map(()=>1)
 else if(key==='user-defined'){
  weights=products.map(p=>args.userPercentages?.[p.productId]??NaN)
  if(weights.some(w=>!Number.isFinite(w)||w<0)||Math.abs(weights.reduce((a,b)=>a+b,0)-100)>1e-8)issues.push('User-defined allocation percentages must be non-negative and total 100%.')
 }else weights=products.map(p=>key==='direct-cost'?p.directCost:p.revenue)
 const total=weights.reduce((a,b)=>a+b,0)
 if(!issues.length&&!(total>0))issues.push('The allocation key has a zero total.')
 if(issues.length)return {valid:false,issues,rows:[]}
 const cover=(a:number,b:number)=>b>0?a/b:null
 const rows=products.map((p,i)=>{
  const share=weights[i]/total
  const factoryCost=p.directCost
  const operatingCost=factoryCost+args.unallocatedIndirectCosts*share
  const totalProductionCost=operatingCost+args.depreciation*share
  return {productId:p.productId,revenue:p.revenue,
   factoryCost,factoryMargin:p.revenue-factoryCost,factoryMarginPercent:pct(p.revenue-factoryCost,p.revenue),factoryCoverage:cover(p.revenue,factoryCost),
   operatingCost,operatingMargin:p.revenue-operatingCost,operatingMarginPercent:pct(p.revenue-operatingCost,p.revenue),operatingCoverage:cover(p.revenue,operatingCost),
   totalProductionCost,totalMargin:p.revenue-totalProductionCost,totalMarginPercent:pct(p.revenue-totalProductionCost,p.revenue),totalCoverage:cover(p.revenue,totalProductionCost)}
 })
 return {valid:true,issues:[],rows}
}
