import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectRelease, normalizeLinks } from '../src/gate.mjs';
import { AS_OF, makeFixture, mockJira, blocker, evidence, issue } from './fixture.mjs';
const date = Date.parse(AS_OF);
async function run(profile, alter) {
  const {root,fixtures}=makeFixture(profile);
  alter?.(root,fixtures);
  const calls=[];
  const data=await inspectRelease(mockJira(fixtures,calls),root.key,{now:date});
  return {data,calls};
}
test('uses GET only, includes root issuelinks only, and original evidence keys',async()=>{
  const {data,calls}=await run('ready');
  assert.equal(data.state,'ready');
  assert.equal(calls.length,5);
  assert(calls.every(c=>c.method==='GET'));
  assert(calls[0].url.endsWith('issuelinks'));
  assert(calls.slice(1).every(c=>!c.url.includes('issuelinks')));
  assert.deepEqual(data.checks.map(c=>c.candidates[0].key),['DEMO-21','DEMO-22','DEMO-23']);
});
test('stale explicit date does not get refreshed by an issue edit',async()=>{
  const {data}=await run('incomplete',(_,rows)=>rows.get('DEMO-22').fields.updated=AS_OF);
  assert.equal(data.state,'pending');
  assert.equal(data.checks[1].candidates[0].state,'stale');
});
test('incoming blocker only: outward downstream ticket does not block root',async()=>{
  const {data,calls}=await run('blocked');
  assert.equal(data.state,'blocked');
  assert.deepEqual(data.blockers.map(b=>b.key),['DEMO-24']);
  assert(calls.every(c=>!c.url.includes('DEMO-25')));
  assert.equal(data.checks[2].candidates[0].state,'failed');
});
test('restricted or rate-limited issue is never interpreted as passed',async()=>{
  for (const code of [403,404,429]) {
    const {data}=await run('ready',(_,rows)=>rows.set('DEMO-22',code));
    assert.equal(data.state,'pending');
    assert.equal(data.restricted[0].key,'DEMO-22');
  }
});
test('ambiguous and malformed/future evidence does not pass',async()=>{
  const {data}=await run('ready',(_,rows)=>{
    rows.get('DEMO-21').fields.labels.push('gate-rollback');
    rows.get('DEMO-22').fields.labels[2]='gate-observed-2026-11-31';
    rows.get('DEMO-23').fields.labels[2]='gate-observed-2026-12-03';
  });
  assert.equal(data.state,'pending');
  assert.deepEqual(data.ambiguous.map(r=>r.key),['DEMO-21']);
  assert.equal(data.checks[1].candidates[0].state,'unverified');
  assert.equal(data.checks[2].candidates[0].state,'unverified');
});
test('record without an assignee does not pass',async()=>{
  const {data}=await run('ready',(_,rows)=>rows.get('DEMO-21').fields.assignee=null);
  assert.equal(data.checks[0].candidates[0].state,'unverified');
});
test('fresh pass does not suppress evidence explicitly labelled fail',async()=>{
  const {data}=await run('ready',(root,rows)=>{
    root.fields.issuelinks.push(evidence('DEMO-30'));
    rows.set('DEMO-30',issue('DEMO-30','Independent failing check',{labels:['gate-restore','gate-fail']}));
  });
  assert.equal(data.checks[0].state,'blocked');
  assert.deepEqual(data.checks[0].candidates.map(c=>c.state),['passes','failed']);
});
test('deduplicates read list while retaining blocker and evidence semantics',()=>{
  assert.deepEqual(normalizeLinks([evidence('DEMO-24'),blocker('DEMO-24'),blocker('../admin')]),
    [{key:'DEMO-24',blocksRelease:true,evidence:true}]);
});
test('validates issue context key before making any request',async()=>{
  let called=false;
  await assert.rejects(inspectRelease(()=>{called=true;},'../evil'),/Invalid Jira/);
  assert.equal(called,false);
});
test('non release issue only reads current issue',async()=>{
  const {data,calls}=await run('ready',root=>root.fields.labels=[]);
  assert.equal(data.state,'not-configured');
  assert.equal(calls.length,1);
});
test('read cap forces indeterminate result and bounds calls',async()=>{
  const {data,calls}=await run('ready',(root,rows)=>{
    for(let i=100;i<122;i++) {
      const key='DEMO-'+i;
      root.fields.issuelinks.push(evidence(key));
      rows.set(key,issue(key,'Unrelated evidence'));
    }
  });
  assert.equal(data.state,'pending');
  assert.equal(calls.length,21);
  assert.equal(data.truncated,6);
});
