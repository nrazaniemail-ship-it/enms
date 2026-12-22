import type { PeriodicFinancialStatement, PeriodicProjectFinanceResult } from './periodicFinancialEngine'

/**
 * COMFAR III "Financial ratios" and "Efficiency ratios" schedules (Expert Manual X.C.7).
 * Ratios whose inputs are not available return null (COMFAR prints zero; null avoids a misleading 0).
 * Current ratio and debtors/creditors require gross receivables, payables and current liabilities, which the
 * periodic engine keeps net; they are only calculated when the caller supplies those balances.
 */
export type PeriodicRatioExtras={
 /** per period; gross balances from the projected balance sheet */
 currentAssets?:number[];currentLiabilities?:number[];receivables?:number[];payables?:number[]
 /** variable + fixed personnel costs per period (net income statement) */
 personnelCosts?:number[]
}
export type PeriodicRatioRow={
 period:number
 ltDebtToNetWorth:number|null;currentRatio:number|null;cashFlowToLtDebt:number|null;debtorsToCreditors:number|null;ltDebtServiceCoverage:number|null
 outputToCapital:number|null;investmentToPersonnelCost:number|null;inventoryTurnover:number|null;netCashFlowToOutput:number|null
 cashFlowBeforeDebtService:number;cumulativeInvestment:number
}
const div=(a:number,b:number|undefined)=>b!==undefined&&Number.isFinite(b)&&b!==0&&Number.isFinite(a)?a/b:null
export function buildPeriodicRatios(result:PeriodicProjectFinanceResult,statements:PeriodicFinancialStatement[],extras:PeriodicRatioExtras={}):PeriodicRatioRow[]{
 if(!result.valid||statements.length!==result.rows.length)return []
 let cumulativeInvestment=0
 return result.rows.map((row,i)=>{
  const st=statements[i]
  const prevDebt=i===0?st.openingBalances.debt:statements[i-1].balanceSheet.debt
  // manual: surplus (deficit) + repayment + interest payable + other financial costs
  const cashFlowBeforeDebtService=st.cashFlowStatement.netChangeInCash+row.principal+row.cashInterestExpense+row.financingFeeExpense
  cumulativeInvestment+=row.fixedInvestment+row.preOperatingCost
  const inventory=row.rawMaterialsInventory+row.workInProgressInventory+row.finishedGoodsInventory
  const debtService=row.principal+row.cashInterestExpense+row.financingFeeExpense
  return {
   period:row.period,
   ltDebtToNetWorth:div(st.balanceSheet.debt,st.balanceSheet.totalEquity),
   currentRatio:extras.currentAssets&&extras.currentLiabilities?div(extras.currentAssets[i],extras.currentLiabilities[i]):null,
   cashFlowToLtDebt:div(cashFlowBeforeDebtService,prevDebt),
   debtorsToCreditors:extras.receivables&&extras.payables?div(extras.receivables[i],extras.payables[i]):null,
   ltDebtServiceCoverage:div(cashFlowBeforeDebtService,debtService),
   outputToCapital:div(row.revenue,cumulativeInvestment),
   investmentToPersonnelCost:extras.personnelCosts?div(cumulativeInvestment,extras.personnelCosts[i]):null,
   inventoryTurnover:div(inventory,row.revenue),
   netCashFlowToOutput:div(row.projectFreeCashFlow,row.revenue),
   cashFlowBeforeDebtService,cumulativeInvestment,
  }
 })
}
