import type { EconomicAdjustmentFormDraft } from './projectModelFormDrafts'

/**
 * COMFAR VIII.J "Foreign loans": a loan of foreign origin whose availability is contingent on the project can be transferred
 * to the economic browser. Its financial flows (foreign-currency disbursements, principal repayments, interest and fees)
 * enter the cost-benefit analysis: disbursements are benefits, debt service is a cost, which shifts the cost of the items
 * bought with the foreign currency to the time of repayment.
 */
export type ForeignLoanSource = {
  id: string; name: string; marketOrigin: string | null; currencyCode: string | null
  schedule: { period: number; drawdown: number; principal: number; interestExpense: number; capitalizedInterest: number; financingFeeExpense: number; capitalizedFinancingFees: number }[]
}
export type ForeignLoanInfo = { id: string; name: string; currencyCode: string | null; totalDisbursement: number; transferred: boolean }
const prefix = (loanId: string) => 'xfer:loan:' + loanId + ':'

export function listForeignLoans(loans: ForeignLoanSource[], existing: EconomicAdjustmentFormDraft[]): ForeignLoanInfo[] {
  return loans.filter(l => l.marketOrigin === 'foreign').map(l => ({
    id: l.id, name: l.name || l.id, currencyCode: l.currencyCode, totalDisbursement: l.schedule.reduce((a, r) => a + r.drawdown, 0),
    transferred: existing.some(x => x.id.startsWith(prefix(l.id))),
  }))
}

export function transferForeignLoansToEconomic(loans: ForeignLoanSource[], selectedIds: string[], existing: EconomicAdjustmentFormDraft[]): { items: EconomicAdjustmentFormDraft[]; added: number; issues: string[] } {
  const issues: string[] = []
  const ids = new Set(existing.map(x => x.id))
  const out = [...existing]
  for (const id of selectedIds) {
    const loan = loans.find(l => l.id === id)
    if (!loan) { issues.push('Unknown loan ' + id + '.'); continue }
    if (loan.marketOrigin !== 'foreign') { issues.push('Loan ' + (loan.name || id) + ' is not of foreign origin and cannot be transferred.'); continue }
    if (!loan.schedule.length || loan.schedule.some(r => ![r.drawdown, r.principal, r.interestExpense, r.capitalizedInterest, r.financingFeeExpense, r.capitalizedFinancingFees].every(Number.isFinite))) { issues.push('Loan ' + (loan.name || id) + ' has no valid periodic schedule.'); continue }
    const push = (key: string, label: string, period: number, treatment: 'benefit' | 'cost', amount: number) => {
      const rowId = prefix(id) + key + ':' + period
      if (ids.has(rowId) || !(amount > 0)) return
      ids.add(rowId)
      out.push({ id: rowId, name: label + ' ' + (loan.name || id), period: String(period), treatment, effectType: 'general', financialAmount: amount, economicAmount: amount, sourceReference: 'foreign-loan:' + id, sourceVerified: false })
    }
    for (const r of loan.schedule) {
      push('disbursement', 'Foreign loan disbursement', r.period, 'benefit', r.drawdown)
      push('service', 'Foreign loan service', r.period, 'cost', r.principal + r.interestExpense + r.capitalizedInterest + r.financingFeeExpense + r.capitalizedFinancingFees)
    }
  }
  return { items: out, added: out.length - existing.length, issues }
}

export function removeForeignLoanFromEconomic(loanId: string, existing: EconomicAdjustmentFormDraft[]): EconomicAdjustmentFormDraft[] {
  return existing.filter(x => !x.id.startsWith(prefix(loanId)))
}
