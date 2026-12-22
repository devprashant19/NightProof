import { it } from 'node:test'; import assert from 'node:assert/strict';
import { segments, score } from './evaluation.mjs';
it('splits resets and skipped audits',()=>{
  const events=[1,2,1,3].map((n,i)=>({ts:new Date(i*1000).toISOString(), message:'[ShiftAudit] cycle='+n+'/3'}));
  assert.deepEqual(segments(events).map(g=>g.seconds),[1,0,0]);
});
it('keeps unknowns visible without inventing rates',()=>{
  const s=score([{expected:'UNKNOWN',actual:'UNREACHABLE'},{expected:'REACHABLE',actual:'UNKNOWN'}]);
  assert.equal(s.precision,null);
  assert.equal(s.coverage,0.5);
  assert.equal(s.unsafeDismissals,1);
  assert.equal(s.recall,0);
  assert.throws(()=>score([{expected:'UNKNOWN',actual:'invalid'}]));
});
