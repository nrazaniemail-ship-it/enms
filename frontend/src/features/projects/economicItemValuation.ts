/**
 * COMFAR III economic item valuation (Expert Manual, chapter XII.D, VIII.E/F):
 * FV -> AMV (AF) -> FEA (numeraire-dependent, SCF = OER/SER) -> EV1 -> EV2 (+ indirect effects),
 * calculation support for transport/other ancillary costs, and conversion to the numeraire.
 * All values of one item are per unit of price in local currency unless noted.
 */
export type EconomicNumeraire='local-domestic'|'local-border'|'foreign-border'
export type EconomicTradeCategory='traded'|'tradable'|'non-traded'
export type EconomicFlowDirection='output'|'input'
export type EconomicTradeType='exported'|'exportable'|'importable'|'imported'
export type EconomicRateRow={currencyCode:string;oer:number|null;ser:number|null}
export type EconomicAncillaryCost={financialValue:number|null;adjustmentFactor:number|null;fcePercent:number|null}
export type EconomicItemValuationDraft={
 category:EconomicTradeCategory|null
 tradeType:EconomicTradeType|null
 currencyCode:string
 /** border price (FOB/CIF) in local currency at OER; traded/tradable only */
 borderPrice:number|null
 /** non-traded: consumer price (FV incl. taxes) or user-defined producer price, local currency */
 nonTradedPriceBasis:'consumer'|'producer'|null
 producerPrice:number|null
 fcePercent:number|null
 useCalculationSupport:boolean
 transport:EconomicAncillaryCost
 other:EconomicAncillaryCost
 /** monetary indirect effect in local currency (+ merit/benefit, - demerit/cost), already per item and period */
 indirectEffectLocal:number|null
 indirectEffectForeign:number|null
 indirectEffectCurrencyCode:string
 /** % of the item that is exportable/importable/import-substituting (manual XII.B: FE = P x Q x f); default 100 */
 tradablePercent?:number|null
}
export type EconomicItemValuationResult={valid:boolean;issues:string[];fv:number;amv:number;af:number;fce:number;scf:number;fea:number;ev1:number;ev2:number;conversionFactor:number}

export function standardConversionFactor(oer:number|null,ser:number|null):number|null{
 if(oer===null||ser===null||!Number.isFinite(oer)||!Number.isFinite(ser)||oer<=0||ser<=0)return null
 return oer/ser
}
/** FEA exactly per manual XII.D.3. fce in percent. */
export function foreignExchangeAdjustment(numeraire:EconomicNumeraire,amv:number,fcePercent:number,scf:number):number{
 return numeraire==='local-domestic'
  ?amv*(fcePercent/100)*(1/scf-1)
  :amv*(1-fcePercent/100)*(scf-1)
}
/** Sign of ancillary costs on the border price (manual figures 116-119). +1 adds, -1 deducts. */
export function ancillarySign(direction:EconomicFlowDirection,tradeType:EconomicTradeType):1|-1{
 if(direction==='output')return tradeType==='importable'?1:-1
 return tradeType==='exportable'?-1:1
}
export type CalculationSupportResult={amv:number;af:number;fce:number;amvTransport:number;amvOther:number}
/** Composite AMV/AF/FCE for traded/tradable items with transport and other costs. */
export function calculationSupport(direction:EconomicFlowDirection,tradeType:EconomicTradeType,
 borderPrice:number,fv:number,transport:EconomicAncillaryCost,other:EconomicAncillaryCost):CalculationSupportResult{
 const amvOf=(c:EconomicAncillaryCost)=>(c.financialValue??0)*(c.adjustmentFactor??1)
 const fceOf=(c:EconomicAncillaryCost)=>(c.fcePercent??0)/100
 const sign=ancillarySign(direction,tradeType)
 const amvT=amvOf(transport),amvO=amvOf(other)
 const amv=borderPrice+sign*(amvT+amvO)
 const fce=amv===0?0:(borderPrice+sign*(amvT*fceOf(transport)+amvO*fceOf(other)))/amv
 return {amv,af:fv===0?0:amv/fv,fce:fce*100,amvTransport:amvT,amvOther:amvO}
}
/** Convert a local-currency value to the numeraire: EVn = EV x OER*. */
export const toNumeraire=(localValue:number,numeraireOer:number):number=>localValue*numeraireOer

export function valuateEconomicItem(args:{
 direction:EconomicFlowDirection;numeraire:EconomicNumeraire;financialValue:number|null
 valuation:EconomicItemValuationDraft;rates:EconomicRateRow[]
}):EconomicItemValuationResult{
 const {direction,numeraire,financialValue,valuation:v,rates}=args
 const issues:string[]=[]
 const fail=(msg:string):EconomicItemValuationResult=>({valid:false,issues:[...issues,msg],fv:0,amv:0,af:0,fce:0,scf:1,fea:0,ev1:0,ev2:0,conversionFactor:1})
 if(financialValue===null||!Number.isFinite(financialValue)||financialValue<=0)return fail('A positive financial value (price in the first period of appearance) is required.')
 if(!v.category)return fail('Select traded, tradable or non-traded.')
 let amv=0,fce=0,scf=1
 if(v.category==='non-traded'){
  if(!v.nonTradedPriceBasis)return fail('Select consumer or producer price for a non-traded item.')
  if(v.nonTradedPriceBasis==='consumer')amv=financialValue
  else{
   if(v.producerPrice===null||!Number.isFinite(v.producerPrice)||v.producerPrice<0)return fail('A producer price is required.')
   amv=v.producerPrice
  }
  fce=0
 }else{
  if(!v.tradeType)return fail('Select the trade type (exported/exportable/importable/imported).')
  if(direction==='output'&&v.tradeType==='imported')return fail('An output cannot be imported.')
  if(direction==='input'&&v.tradeType==='exported')return fail('An input cannot be exported.')
  if(v.category==='traded'&&(v.tradeType==='exportable'||v.tradeType==='importable'))return fail('Traded items must be exported or imported; use tradable for exportable/importable items.')
  if(v.category==='tradable'&&(v.tradeType==='exported'||v.tradeType==='imported'))return fail('Tradable items must be exportable or importable.')
  if(v.borderPrice===null||!Number.isFinite(v.borderPrice)||v.borderPrice<=0)return fail('A border price (FOB/CIF) is required.')
  if(v.useCalculationSupport){
   const cs=calculationSupport(direction,v.tradeType,v.borderPrice,financialValue,v.transport,v.other)
   if(!(cs.amv>0))return fail('Calculation support produced a non-positive AMV.')
   amv=cs.amv;fce=cs.fce
  }else{
   if(v.fcePercent===null||!Number.isFinite(v.fcePercent)||v.fcePercent<0||v.fcePercent>100)return fail('Foreign currency exposure must be between 0 and 100%.')
   amv=v.borderPrice;fce=v.fcePercent
  }
  if(fce>0){
   const rate=rates.find(r=>r.currencyCode===v.currencyCode)
   const s=standardConversionFactor(rate?.oer??null,rate?.ser??null)
   if(s===null)return fail('Official and shadow exchange rates are required for currency '+(v.currencyCode||'?')+'.')
   scf=s
  }
 }
 const fea=fce>0?foreignExchangeAdjustment(numeraire,amv,fce,scf):0
 const ev1=amv+fea
 let ie=v.indirectEffectLocal??0
 if(v.indirectEffectForeign){
  const rate=rates.find(r=>r.currencyCode===v.indirectEffectCurrencyCode)
  const s=standardConversionFactor(rate?.oer??null,rate?.ser??null)
  if(s===null||!rate)return fail('Rates are required to convert the foreign indirect effect.')
  ie+=numeraire==='local-domestic'?v.indirectEffectForeign*(rate.ser as number):v.indirectEffectForeign*s
 }
 const ev2=ev1+ie
 return {valid:true,issues:[],fv:financialValue,amv,af:amv/financialValue,fce,scf,fea,ev1,ev2,conversionFactor:ev2/financialValue}
}

/** Net foreign-exchange effect of one item-period (manual XII.B): FE = P x Q x f, P at OER.
 *  amountAtOer = P x Q already converted at the official rate; inputs are outflows (negative). */
export function netForeignExchangeEffect(direction:EconomicFlowDirection,category:EconomicTradeCategory|null,amountAtOer:number,tradablePercent:number|null|undefined):number{
 if(!category||category==='non-traded')return 0
 const f=tradablePercent===null||tradablePercent===undefined?1:Math.min(100,Math.max(0,tradablePercent))/100
 const fe=amountAtOer*f
 return direction==='output'?fe:-fe
}

export function createBlankEconomicItemValuation():EconomicItemValuationDraft {
 const anc=():EconomicAncillaryCost=>({financialValue:null,adjustmentFactor:null,fcePercent:null})
 return {category:null,tradeType:null,currencyCode:'',borderPrice:null,nonTradedPriceBasis:null,producerPrice:null,fcePercent:null,useCalculationSupport:false,transport:anc(),other:anc(),indirectEffectLocal:null,indirectEffectForeign:null,indirectEffectCurrencyCode:''}
}

/** Consumption rate of interest (UNIDO / COMFAR VIII.E): CRI = n x g + p, all rates in percent, n dimensionless. */
export function consumptionRateOfInterest(elasticity:number|null,growthPercent:number|null,timePreferencePercent:number|null):number|null{
 if(elasticity===null||growthPercent===null||timePreferencePercent===null)return null
 if(![elasticity,growthPercent,timePreferencePercent].every(Number.isFinite)||elasticity<0)return null
 const cri=elasticity*growthPercent+timePreferencePercent
 return cri>-100?cri:null
}
/** Foreign currency conversion factor, the reciprocal of SCF. */
export const foreignCurrencyConversionFactor=(scf:number|null):number|null=>scf!==null&&Number.isFinite(scf)&&scf>0?1/scf:null
