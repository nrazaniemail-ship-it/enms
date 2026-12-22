import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const src=await readFile(new URL('../src/features/projects/employmentEffects.ts',import.meta.url),'utf8')
const M=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{}}).outputText).toString('base64'))
const d=M.createBlankEmploymentEffects()
assert.equal(M.buildEmploymentEffects(d).valid,false)
d.direct={unskilledJobs:100,skilledJobs:20,unskilledWageBill:500,skilledWageBill:300,investment:10000}
d.inputSupplying={unskilledJobs:30,skilledJobs:5,unskilledWageBill:100,skilledWageBill:80,investment:1000}
d.outputUsing={unskilledJobs:10,skilledJobs:0,unskilledWageBill:40,skilledWageBill:null,investment:null}
const r=M.buildEmploymentEffects(d);assert.equal(r.valid,true,r.issues.join())
const row=l=>r.rows.find(x=>x.line===l)
assert.equal(row('direct').tl,120);assert.equal(row('indirect').ul,40);assert.equal(row('total').tl,165)
assert.equal(row('total').investment,11000)
assert.ok(Math.abs(row('total').tlPerInvestment-165/11000)<1e-12)
assert.ok(Math.abs(row('total').investmentPerTotalWage-11000/1020)<1e-9)
assert.ok(Math.abs(row('direct').investmentPerUnskilledWage-20)<1e-12)
assert.equal(row('outputUsing').investmentPerSkilledWage,null)
d.outputUsing.unskilledWageBill=null;assert.equal(M.buildEmploymentEffects(d).valid,false)
d.outputUsing.unskilledWageBill=1;d.direct.investment=0;assert.equal(M.buildEmploymentEffects(d).valid,false)
console.log('employment effects passed')
