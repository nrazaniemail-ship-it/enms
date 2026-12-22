/** COMFAR III employment-effects schedule (Expert Manual IX.3, VIII.L, XII.C). */
export type EmploymentBlock={unskilledJobs:number|null;skilledJobs:number|null;unskilledWageBill:number|null;skilledWageBill:number|null;investment:number|null}
export type EmploymentEffectsDraft={
 referenceYear:string
 direct:EmploymentBlock
 inputSupplying:EmploymentBlock
 outputUsing:EmploymentBlock
}
export const createBlankEmploymentBlock=():EmploymentBlock=>({unskilledJobs:null,skilledJobs:null,unskilledWageBill:null,skilledWageBill:null,investment:null})
export const createBlankEmploymentEffects=():EmploymentEffectsDraft=>({referenceYear:'',direct:createBlankEmploymentBlock(),inputSupplying:createBlankEmploymentBlock(),outputUsing:createBlankEmploymentBlock()})
export type EmploymentRow={line:'direct'|'inputSupplying'|'outputUsing'|'indirect'|'total';ul:number;sl:number;tl:number;investment:number;
 ulPerInvestment:number|null;slPerInvestment:number|null;tlPerInvestment:number|null;
 investmentPerUnskilledWage:number|null;investmentPerSkilledWage:number|null;investmentPerTotalWage:number|null}
export type EmploymentEffectsResult={valid:boolean;issues:string[];rows:EmploymentRow[]}
const ok=(v:number|null)=>v===null||(Number.isFinite(v)&&v>=0)
const n=(v:number|null)=>v??0
const ratio=(a:number,b:number)=>b>0?a/b:null
/** Jobs per unit of investment; investment/wage ratios use the combined direct + indirect values (manual VIII.L.2). */
export function buildEmploymentEffects(d:EmploymentEffectsDraft):EmploymentEffectsResult{
 const issues:string[]=[]
 const blocks:[string,EmploymentBlock][]=[['direct',d.direct],['input-supplying',d.inputSupplying],['output-using',d.outputUsing]]
 for(const [name,b] of blocks){
  for(const [k,v] of Object.entries(b))if(!ok(v as number|null))issues.push('Employment '+name+' '+k+' must be finite and non-negative.')
  if(n(b.unskilledJobs)>0&&b.unskilledWageBill===null)issues.push('Employment '+name+' unskilled wage bill is required when unskilled jobs are entered.')
  if(n(b.skilledJobs)>0&&b.skilledWageBill===null)issues.push('Employment '+name+' skilled wage bill is required when skilled jobs are entered.')
 }
 if(!blocks.some(([,b])=>n(b.unskilledJobs)+n(b.skilledJobs)>0))issues.push('Enter direct or indirect jobs for the employment schedule.')
 if(!(n(d.direct.investment)>0))issues.push('Direct total investment (from the summary sheet) is required.')
 if(issues.length)return {valid:false,issues,rows:[]}
 const mk=(line:EmploymentRow['line'],bs:EmploymentBlock[]):EmploymentRow=>{
  const sum=(k:keyof EmploymentBlock)=>bs.reduce((t,b)=>t+n(b[k]),0)
  const ul=sum('unskilledJobs'),sl=sum('skilledJobs'),inv=sum('investment'),wu=sum('unskilledWageBill'),ws=sum('skilledWageBill')
  return {line,ul,sl,tl:ul+sl,investment:inv,ulPerInvestment:ratio(ul,inv),slPerInvestment:ratio(sl,inv),tlPerInvestment:ratio(ul+sl,inv),
   investmentPerUnskilledWage:ratio(inv,wu),investmentPerSkilledWage:ratio(inv,ws),investmentPerTotalWage:ratio(inv,wu+ws)}
 }
 return {valid:true,issues:[],rows:[mk('direct',[d.direct]),mk('inputSupplying',[d.inputSupplying]),mk('outputUsing',[d.outputUsing]),mk('indirect',[d.inputSupplying,d.outputUsing]),mk('total',[d.direct,d.inputSupplying,d.outputUsing])]}
}
