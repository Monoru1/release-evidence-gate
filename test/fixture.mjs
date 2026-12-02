export const AS_OF = '2026-12-02T18:00:00Z';
const REL = {name:'Relates',inward:'relates to',outward:'relates to'};
const BLOCK = {name:'Blocks',inward:'is blocked by',outward:'blocks'};
export const issue = (key,summary,{closed=true,labels=[],owner='Sam Example',issuelinks=[]}={}) => ({
  key,fields:{summary,labels,assignee:owner?{displayName:owner}:null,
    status:{name:closed?'Done':'In progress',statusCategory:{key:closed?'done':'indeterminate'}},issuelinks},
});
export const evidence = (key,direction='outward')=>({type:REL,[direction+'Issue']:{key}});
export const blocker = (key,direction='inward')=>({type:BLOCK,[direction+'Issue']:{key}});
export function makeFixture(profile) {
  const full = profile==='ready';
  const partially = profile==='incomplete';
  const root = issue('DEMO-20','Restore checkout service after a regional outage',{
    closed:false,labels:['release-gate'],issuelinks:[evidence('DEMO-21'),evidence('DEMO-22','inward'),evidence('DEMO-23'),blocker('DEMO-24'),blocker('DEMO-25','outward')],
  });
  const fixtures = new Map([
    [root.key,root],
    ['DEMO-21',issue('DEMO-21','Independent restore drill',{owner:'Avery Example',labels:['gate-restore','gate-pass','gate-observed-2026-11-30']})],
    ['DEMO-22',issue('DEMO-22','Rollback drill',{owner:'Jamie Example',labels:['gate-rollback','gate-pass',full?'gate-observed-2026-11-29':'gate-observed-2026-11-20']})],
    ['DEMO-23',issue('DEMO-23','Checkout and queue smoke',{owner:'Dana Example',labels:['gate-service',full||partially?'gate-pass':'gate-fail','gate-observed-2026-12-01']})],
    ['DEMO-24',issue('DEMO-24','Remove unresolved dependency',{closed:full||partially})],
    ['DEMO-25',issue('DEMO-25','Future work this release blocks',{closed:false})],
  ]);
  return {root, fixtures};
}
export function mockJira(records, calls=[]) {
  return async (url,options)=>{
    calls.push({url,method:options.method});
    const key=/\/issue\/([^?]+)/.exec(url)?.[1];
    const record = records.get(key);
    if(!record || typeof record==='number') return {ok:false,status:record||404};
    return {ok:true,status:200,json:async()=>structuredClone(record)};
  };
}
