import { calculatePeriodicNpv, calculatePeriodicIrr, calculatePeriodicMirr, type PeriodCashFlowTiming, type PeriodDiscountConvention } from '../steel/periodicFinancialEngine'
import type { ProjectCalendarPeriod } from './projectFoundation'
import type { PartnerCashFlowAllocation } from './partnerFinance'

/** COMFAR III "Discounted cash flow - partner (equity) capital invested" (Expert Manual X.C, XI.E). */
export type PartnerReturnRow={period:number;inflow:number;outflow:number;netCashReturn:number;cumulativeNetCashReturn:number;npv:number;cumulativeNpv:number}
export type PartnerReturnResult={
 partnerId:string;partnerName:string;rows:PartnerReturnRow[]
 npv:number|null;irr:number|null;mirr:number|null;shortNpv:number|null
 normalPaybackYears:number|null;dynamicPaybackYears:number|null
}
export type PartnerReturnSettings={
 periods:ProjectCalendarPeriod[];discountRatePercent:number|null;dayCountBasis:360|365;timing:PeriodCashFlowTiming
 valuationDate?:string;convention?:PeriodDiscountConvention;periodsPerYear?:1|2|4|12
 shortNpvYears?:number|null;mirrFinanceRatePercent?:number|null;mirrReinvestmentRatePercent?:number|null
}
export function buildPartnerReturns(partner:PartnerCashFlowAllocation,s:PartnerReturnSettings):PartnerReturnResult{
 const n=s.periods.length
 const flows=s.periods.map((_,i)=>partner.periods.find(p=>p.period===i+1)?.allocatedCashFlow??0)
 const empty:PartnerReturnResult={partnerId:partner.partnerId,partnerName:partner.partnerName,rows:[],npv:null,irr:null,mirr:null,shortNpv:null,normalPaybackYears:null,dynamicPaybackYears:null}
 if(!n||flows.length!==n||flows.some(v=>!Number.isFinite(v)))return empty
 const rate=s.discountRatePercent
 const conv=s.convention??'actual-days',ppy=s.periodsPerYear??1
 const npvOf=(f:number[])=>rate===null||!Number.isFinite(rate)?null:calculatePeriodicNpv(f,s.periods,rate,s.dayCountBasis,s.timing,s.valuationDate,conv,ppy)
 const unit=(i:number)=>flows.map((_,k)=>k===i?1:0)
 const factors=rate===null?null:flows.map((_,i)=>npvOf(unit(i)) as number)
 const years=s.periods.map(p=>p.days/s.dayCountBasis)
 const payback=(f:number[])=>{let c=0,el=0;for(let i=0;i<f.length;i++){const prev=c;c+=f[i];if(prev<0&&c>=0&&f[i]>0)return el+years[i]*(-prev/f[i]);el+=years[i]}return null}
 let cum=0,cumNpv=0
 const rows=flows.map((f,i)=>{
  cum+=f;const pv=factors?f*factors[i]:0;cumNpv+=pv
  return {period:i+1,inflow:Math.max(f,0),outflow:Math.max(-f,0),netCashReturn:f,cumulativeNetCashReturn:cum,npv:pv,cumulativeNpv:cumNpv}
 })
 let shortNpv:number|null=null
 if(s.shortNpvYears&&s.shortNpvYears>=1){let el=0;const kept=flows.map((f,i)=>{el+=years[i];return el<=Math.floor(s.shortNpvYears as number)+0.01?f:0});shortNpv=npvOf(kept)}
 return {...empty,rows,npv:factors?cumNpv:null,irr:calculatePeriodicIrr(flows,s.periods,s.dayCountBasis,s.timing,s.valuationDate,conv,ppy),
  mirr:s.mirrFinanceRatePercent!=null&&s.mirrReinvestmentRatePercent!=null?calculatePeriodicMirr(flows,s.periods,s.mirrFinanceRatePercent,s.mirrReinvestmentRatePercent,s.dayCountBasis,s.timing):null,
  shortNpv,normalPaybackYears:payback(flows),dynamicPaybackYears:factors?payback(flows.map((f,i)=>f*factors[i])):null}
}
