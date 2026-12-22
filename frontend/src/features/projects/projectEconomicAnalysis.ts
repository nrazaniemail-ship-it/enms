import type { ProjectCalendarPeriod, ProjectDiscountConvention } from './projectFoundation'
import type { EconomicAdjustmentFormDraft } from './projectModelFormDrafts'
import { valuateEconomicItem, toNumeraire, netForeignExchangeEffect, type EconomicNumeraire, type EconomicRateRow } from './economicItemValuation'
import type { IndirectEffectsResult } from './indirectEffects'
import type { SalesTaxLedgerResult } from './salesTaxLedger'
import { calculatePeriodicIrr, calculatePeriodicNpv, type PeriodicProjectFinanceResult, type PeriodCashFlowTiming } from '../steel/periodicFinancialEngine'

export type ProjectEconomicAnalysisResult = {
  valid:boolean
  issues:string[]
  rows:{period:number;financialProjectCashFlow:number;taxTransferRemoved:number;indirectTaxTransferRemoved:number;subsidyTransferRemoved:number;economicAdjustment:number;economicCashFlow:number;indirectEffects?:number;economicCashFlowWithIndirect?:number}[]
  economicCashFlows:number[]
  economicNpv:number|null
  economicIrr:number|null
  totalTaxTransferRemoved:number
  totalIndirectTaxTransferRemoved:number
  totalSubsidyTransferRemoved:number
  totalForeignExchangeAdjustment:number
  totalEmploymentAdjustment:number
  totalGeneralAdjustment:number
  netForeignExchangeByPeriod?:number[]
  totalNetForeignExchange?:number
  /** COMFAR VIII.K: economic value including the monetary indirect effects (benefits - costs) as a separate window. */
  totalIndirectEffects?:number
  economicCashFlowsWithIndirect?:number[]
  economicNpvWithIndirect?:number|null
  economicIrrWithIndirect?:number|null
}

/** Shadow-price adjustment report based on the validated unlevered periodic cash flow. */
export function buildProjectEconomicAnalysis(
  finance:PeriodicProjectFinanceResult,
  periods:ProjectCalendarPeriod[],
  adjustments:EconomicAdjustmentFormDraft[],
  discountRatePercent:number|null,
  dayCountBasis:360|365,
  timing:PeriodCashFlowTiming,
  valuationDate:string|undefined,
  discountConvention:ProjectDiscountConvention,
  periodsPerYear:1|2|4|12,
  salesTaxLedger:SalesTaxLedgerResult|null=null,
  salesTaxLedgerActive=false,
  discountRateSourceReference='',
  discountRateSourceVerified=false,
  globals:{numeraire?:EconomicNumeraire;numeraireOer?:number|null;rates?:EconomicRateRow[]}={},
  indirect:IndirectEffectsResult|null=null,
):ProjectEconomicAnalysisResult {
  const issues:string[]=[]
  const empty=():ProjectEconomicAnalysisResult=>({
    valid:false,issues,rows:[],economicCashFlows:[],economicNpv:null,economicIrr:null,
    totalTaxTransferRemoved:0,totalIndirectTaxTransferRemoved:0,totalSubsidyTransferRemoved:0,totalForeignExchangeAdjustment:0,
    totalEmploymentAdjustment:0,totalGeneralAdjustment:0,
  })
  if(!finance.valid)issues.push('A valid periodic financial model is required for economic appraisal.')
  if(salesTaxLedgerActive&&(!salesTaxLedger?.valid||salesTaxLedger.rows.length!==periods.length))
    issues.push('A valid period-aligned indirect sales-tax ledger is required to remove tax transfers from economic cash flow.')
  if(periods.length!==finance.rows.length||!periods.length)issues.push('Economic appraisal requires one financial result for every project period.')
  if(discountRatePercent===null||!Number.isFinite(discountRatePercent)||discountRatePercent<=-100)
    issues.push('Enter an explicit economic discount rate greater than -100%.')
  if(!discountRateSourceReference.trim()||!discountRateSourceVerified)
    issues.push('The economic discount rate requires an independently verified source reference.')
  if((dayCountBasis!==360&&dayCountBasis!==365)||!['period-end','mid-period'].includes(timing))
    issues.push('A valid economic discount timing and day-count basis are required.')
  if(indirect){
    if(!indirect.valid)issues.push(...indirect.issues.map(x=>'Indirect effects: '+x))
    else if(indirect.netByPeriod.length!==periods.length)issues.push('Indirect effects must have one value per project period.')
  }
  const adjustmentByPeriod=periods.map(()=>0)
  const fxByPeriod=periods.map(()=>0)
  let totalForeignExchangeAdjustment=0,totalEmploymentAdjustment=0,totalGeneralAdjustment=0
  for(const item of adjustments){
    if(!item.name.trim()||!item.treatment||!item.effectType){
      issues.push('Every economic adjustment requires a description, treatment and effect category.')
      continue
    }
    if(!item.sourceReference.trim()||!item.sourceVerified){
      issues.push('Economic adjustment '+item.name+' requires a verified shadow-price source reference.')
      continue
    }
    const matches:number[]=[]
    periods.forEach((period,index)=>{
      if(item.period===String(index+1)||item.period===String(period.index)||
        item.period===period.startDate||item.period===period.endDate)matches.push(index)
    })
    if(matches.length!==1){issues.push('Economic adjustment '+item.name+' has an unknown or ambiguous project period.');continue}
    if(item.financialAmount===null||item.economicAmount===null||
      !Number.isFinite(item.financialAmount)||!Number.isFinite(item.economicAmount)||
      item.financialAmount<0||item.economicAmount<0){
      issues.push('Economic adjustment '+item.name+' requires non-negative financial and economic amounts.')
      continue
    }
    let economicAmount=item.economicAmount
    if(item.valuation){
      const direction=item.treatment==='benefit'?'output':'input'
      const res=valuateEconomicItem({direction,numeraire:globals.numeraire??'local-domestic',
        financialValue:item.unitPrice??null,valuation:item.valuation,rates:globals.rates??[]})
      if(!res.valid){issues.push('Economic item '+item.name+': '+res.issues.join(' '));continue}
      economicAmount=item.financialAmount*res.conversionFactor
      if(globals.numeraire==='foreign-border'){
        if(!globals.numeraireOer||globals.numeraireOer<=0){issues.push('A numeraire exchange rate (OER*) is required.');continue}
        economicAmount=toNumeraire(economicAmount,globals.numeraireOer)
      }
    }
    if(item.valuation)fxByPeriod[matches[0]]+=netForeignExchangeEffect(item.treatment==='benefit'?'output':'input',item.valuation.category,item.financialAmount,item.valuation.tradablePercent)
    const difference=economicAmount-item.financialAmount
    const signed=item.treatment==='benefit'?difference:-difference
    const index=matches[0]
    adjustmentByPeriod[index]+=signed
    if(item.effectType==='foreign-exchange')totalForeignExchangeAdjustment+=signed
    else if(item.effectType==='employment')totalEmploymentAdjustment+=signed
    else totalGeneralAdjustment+=signed
  }
  if(issues.length)return empty()
  const rows=finance.rows.map((row,index)=>{
    const taxTransferRemoved=row.unleveredTax
    const taxBalanceChange=salesTaxLedgerActive
      ?salesTaxLedger!.rows[index].closingBalance-salesTaxLedger!.rows[index].openingBalance:0
    // The financial NWC cash flow includes the movement in VAT payable/receivable.
    // Remove that transfer from economic cash flow; settlements are already reflected in the balance movement.
    const indirectTaxTransferRemoved=-taxBalanceChange
    const subsidyTransferRemoved=row.subsidyIncome??0
    const economicAdjustment=adjustmentByPeriod[index]
    const economicCashFlow=row.projectFreeCashFlow+taxTransferRemoved+indirectTaxTransferRemoved-subsidyTransferRemoved+economicAdjustment
    const indirectEffects=indirect?indirect.netByPeriod[index]:undefined
    return {period:index+1,financialProjectCashFlow:row.projectFreeCashFlow,taxTransferRemoved,
      indirectTaxTransferRemoved,subsidyTransferRemoved,economicAdjustment,economicCashFlow,
      ...(indirect?{indirectEffects,economicCashFlowWithIndirect:economicCashFlow+(indirectEffects??0)}:{})}
  })
  const economicCashFlows=rows.map(row=>row.economicCashFlow)
  const economicNpv=calculatePeriodicNpv(economicCashFlows,periods,discountRatePercent as number,
    dayCountBasis,timing,valuationDate,discountConvention,periodsPerYear)
  const economicIrr=calculatePeriodicIrr(economicCashFlows,periods,dayCountBasis,timing,valuationDate,discountConvention,periodsPerYear)
  const withIndirect=indirect?rows.map(r=>r.economicCashFlowWithIndirect as number):undefined
  const economicNpvWithIndirect=withIndirect?calculatePeriodicNpv(withIndirect,periods,discountRatePercent as number,dayCountBasis,timing,valuationDate,discountConvention,periodsPerYear):undefined
  const economicIrrWithIndirect=withIndirect?calculatePeriodicIrr(withIndirect,periods,dayCountBasis,timing,valuationDate,discountConvention,periodsPerYear):undefined
  if(economicNpvWithIndirect!==undefined&&!Number.isFinite(economicNpvWithIndirect))issues.push('Economic NPV including indirect effects could not be calculated.')
  if(!Number.isFinite(economicNpv))issues.push('Economic NPV could not be calculated from the supplied dates, rate and cash flows.')
  if(issues.length)return empty()
  return {valid:true,issues:[],netForeignExchangeByPeriod:fxByPeriod,totalNetForeignExchange:fxByPeriod.reduce((a,b)=>a+b,0),rows,economicCashFlows,economicNpv,economicIrr,
    totalTaxTransferRemoved:rows.reduce((sum,row)=>sum+row.taxTransferRemoved,0),
    totalIndirectTaxTransferRemoved:rows.reduce((sum,row)=>sum+row.indirectTaxTransferRemoved,0),
    totalSubsidyTransferRemoved:rows.reduce((sum,row)=>sum+row.subsidyTransferRemoved,0),
    totalForeignExchangeAdjustment,totalEmploymentAdjustment,totalGeneralAdjustment,
    ...(withIndirect?{totalIndirectEffects:indirect!.totalNet,economicCashFlowsWithIndirect:withIndirect,economicNpvWithIndirect,economicIrrWithIndirect}:{})}
}
