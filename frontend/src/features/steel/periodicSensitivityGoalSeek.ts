/** COMFAR III "Desired IRR / Desired NPV" (Expert Manual XIII.A.2): variables are changed in 1% steps, in the
 *  order selected, each up to its maximal change; the next variable starts once the previous one is exhausted
 *  (earlier variables keep their final change) until the target is reached or the list is exhausted. */
export type GoalSeekDriver='price'|'volume'|'variableCost'|'fixedCost'|'capex'
export type GoalSeekMetric={npv:number|null;irr:number|null}
export type GoalSeekTarget={kind:'irr'|'npv';value:number}
export type GoalSeekStepInput={driver:GoalSeekDriver;maxChangePercent:number}
export type GoalSeekStepResult={driver:GoalSeekDriver;maxChangePercent:number;appliedChangePercent:number;achieved:number|null;effective:boolean}
export type GoalSeekResult={found:boolean;issues:string[];warnings:string[];baseValue:number|null;finalValue:number|null;changes:Record<GoalSeekDriver,number>;steps:GoalSeekStepResult[];iterations:number}
const ZERO:Record<GoalSeekDriver,number>={price:0,volume:0,variableCost:0,fixedCost:0,capex:0}
export function seekDesiredReturn(args:{target:GoalSeekTarget;steps:GoalSeekStepInput[];evaluate:(changes:Record<GoalSeekDriver,number>)=>GoalSeekMetric;maxIterations?:number}):GoalSeekResult{
 const {target,steps,evaluate}=args
 const maxIterations=args.maxIterations??2000
 const pick=(m:GoalSeekMetric)=>target.kind==='irr'?m.irr:m.npv
 const fail=(issues:string[]):GoalSeekResult=>({found:false,issues,warnings:[],baseValue:null,finalValue:null,changes:{...ZERO},steps:[],iterations:0})
 if(!Number.isFinite(target.value))return fail(['Enter a finite desired '+target.kind.toUpperCase()+'.'])
 const active=steps.filter(s=>Number.isFinite(s.maxChangePercent)&&s.maxChangePercent!==0)
 if(!active.length)return fail(['Define at least one maximal change different from zero.'])
 if(active.some(s=>s.maxChangePercent<=-100))return fail(['A maximal decrease must be greater than -100%.'])
 if(new Set(active.map(s=>s.driver)).size!==active.length)return fail(['Each variable may be selected only once.'])
 const changes={...ZERO}
 const base=pick(evaluate(changes))
 if(base===null||!Number.isFinite(base))return fail(['The base case has no '+target.kind.toUpperCase()+'.'])
 // A desired return is a minimum to be reached; a base case at or above it is already satisfied.
 const needUp=true
 const reached=(v:number|null)=>v!==null&&Number.isFinite(v)&&(needUp?v>=target.value:v<=target.value)
 const warnings:string[]=[],out:GoalSeekStepResult[]=[]
 let iterations=0
 if(reached(base))return {found:true,issues:[],warnings:['The target is already met by the base case.'],baseValue:base,finalValue:base,changes,steps:[],iterations:0}
 let found=false,last=base
 for(const s of active){
  const sign=s.maxChangePercent>0?1:-1
  const probe=pick(evaluate({...changes,[s.driver]:s.maxChangePercent}))
  const effective=probe!==null&&Number.isFinite(probe)&&(needUp?probe>last:probe<last)
  if(!effective)warnings.push('Changing '+s.driver+' by '+s.maxChangePercent+'% does not move the result toward the target.')
  let applied=0,value=last
  const limit=Math.abs(s.maxChangePercent)
  for(let k=1;k<=Math.ceil(limit);k++){
   if(++iterations>maxIterations){warnings.push('Iteration limit reached.');break}
   const step=Math.min(k,limit)*sign
   const v=pick(evaluate({...changes,[s.driver]:step}))
   applied=step
   if(v!==null&&Number.isFinite(v))value=v
   if(reached(v)){found=true;break}
  }
  changes[s.driver]=applied
  last=value
  out.push({driver:s.driver,maxChangePercent:s.maxChangePercent,appliedChangePercent:applied,achieved:value,effective})
  if(found||iterations>maxIterations)break
 }
 return {found,issues:[],warnings,baseValue:base,finalValue:last,changes,steps:out,iterations}
}
