import type { EconomicAdjustmentFormDraft, ProjectModelFinancialFormDrafts } from './projectModelFormDrafts'
import { createBlankEconomicItemValuation } from './economicItemValuation'

/**
 * COMFAR "assign economic analysis": copy financial items (sales = outputs, fixed assets and
 * per-period production costs = inputs) into the economic browser. Each period of an item becomes
 * one economic row with financial value = economic value until the analyst assigns the valuation.
 * Rows already present (same deterministic id) are kept untouched.
 */
export function transferFinancialItemsToEconomic(forms:Pick<ProjectModelFinancialFormDrafts,'sales'|'assets'|'productionCosts'|'economic'>):{items:EconomicAdjustmentFormDraft[];added:number;skipped:string[]}{
 const existing=forms.economic.adjustments
 const ids=new Set(existing.map(x=>x.id))
 const out=[...existing]
 const skipped:string[]=[]
 const push=(id:string,name:string,period:string,treatment:'benefit'|'cost',amount:number|null,unitPrice:number|null)=>{
  if(ids.has(id)||amount===null||!Number.isFinite(amount)||amount<=0)return
  ids.add(id)
  out.push({id,name,period,treatment,effectType:'general',financialAmount:amount,economicAmount:amount,sourceReference:'',sourceVerified:false,unitPrice:unitPrice!==null&&Number.isFinite(unitPrice)&&unitPrice>0?unitPrice:null,valuation:createBlankEconomicItemValuation()})
 }
 for(const p of forms.sales??[]){
  const first=p.periods.find(r=>r.netUnitPrice!==null&&(r.salesQuantity??0)>0)?.netUnitPrice??null
  for(const r of p.periods)
   push('xfer:sales:'+p.productId+':'+r.period,'Sales '+p.productId,r.period,'benefit',(r.salesQuantity??0)*(r.netUnitPrice??0),first)
 }
 for(const a of forms.assets??[]){
  const name=a.metadata.description||a.id
  const first=a.acquisitionPeriods.find(r=>r.unitPrice!==null)?.unitPrice??null
  for(const r of a.acquisitionPeriods)
   push('xfer:asset:'+a.id+':'+r.period,'Investment '+name,r.period,'cost',r.total??((r.quantity??0)*(r.unitPrice??0)),first)
 }
 for(const c of forms.productionCosts??[]){
  const name=c.metadata.description||c.id
  if(c.basis!=='period-adjustments'){skipped.push(name);continue}
  const first=c.adjustments.find(r=>r.unitPrice!==null)?.unitPrice??null
  for(const r of c.adjustments)
   push('xfer:cost:'+c.id+':'+r.period,'Cost '+name,r.period,'cost',r.total??((r.quantity??0)*(r.unitPrice??0)),first)
 }
 return {items:out,added:out.length-existing.length,skipped}
}
