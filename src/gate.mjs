export const GATE_LABEL = 'release-gate';
export const CHECKS = Object.freeze([
  { id: 'restore', title: 'Restore verified', maxAgeDays: 7 },
  { id: 'rollback', title: 'Rollback verified', maxAgeDays: 7 },
  { id: 'service', title: 'Service smoke test', maxAgeDays: 2 },
]);
const DAY = 86_400_000;
const LIMIT = 20;
const KEY = /^[A-Z][A-Z0-9_]{0,80}-[1-9][0-9]{0,13}$/;
const FIELDS = 'summary,status,labels,assignee';
const dateLabel = /^gate-observed-(\d{4}-\d{2}-\d{2})$/;
const byKey = (a,b) => a.key.localeCompare(b.key,'en',{numeric:true});
const labels = issue => new Set(Array.isArray(issue?.fields?.labels) ? issue.fields.labels : []);
const done = issue => issue?.fields?.status?.statusCategory?.key === 'done';
function asDate(value) {
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().slice(0,10) === value ? ms : null;
}
function utcAge(date, now) {
  return Math.floor(now / DAY) - Math.floor(date / DAY);
}
function classify(issue, requirement, now) {
  const tags = labels(issue);
  const observed = [...tags].map(t=>t.match(dateLabel)?.[1]).filter(Boolean);
  const result = () => tags.has('gate-fail') ? 'failed' : 'unverified';
  const base = {
    key: issue.key,
    summary: issue.fields?.summary || issue.key,
    owner: issue.fields?.assignee?.displayName || null,
    observed: observed.length === 1 ? observed[0] : null,
    state: result(),
    detail: '',
  };
  if (base.state === 'failed') return {...base, detail:'Explicitly failed. A fresh pass does not erase a linked failure.'};
  if (!done(issue) || !tags.has('gate-pass')) return {...base, detail:'Evidence must be Done and labelled gate-pass.' };
  if (!base.owner) return {...base, detail:'No accountable assignee.'};
  const date = base.observed ? asDate(base.observed) : null;
  if (date === null || date > now) return {...base, detail:'One valid, non-future observation date is required.'};
  const ageDays = utcAge(date, now);
  if (ageDays > requirement.maxAgeDays) return {...base, state:'stale', ageDays, detail:`Observed ${ageDays} days ago; policy allows ${requirement.maxAgeDays}.`};
  return {...base, state:'passes', ageDays, detail:`Done with an explicit pass and observation ${ageDays} days ago.`};
}
export function normalizeLinks(links) {
  const index = new Map();
  for (const link of Array.isArray(links) ? links : []) {
    const incident = link?.inwardIssue || link?.outwardIssue;
    const key = incident?.key;
    if (typeof key !== 'string' || !KEY.test(key)) continue;
    const type = link.type || {};
    const incoming = Boolean(link.inwardIssue);
    const directionName = incoming ? type.inward : type.outward;
    const blocksRelease = incoming && (type.inward?.trim().toLowerCase() === 'is blocked by');
    const evidence = /^(relate|relation)/i.test(type.name || '') || directionName?.trim().toLowerCase() === 'relates to';
    const old = index.get(key);
    if (!blocksRelease && !evidence && !old) continue;
    index.set(key,{key,blocksRelease:Boolean(old?.blocksRelease || blocksRelease),evidence:Boolean(old?.evidence || evidence)});
  }
  return [...index.values()].sort((a,b)=>Number(b.blocksRelease)-Number(a.blocksRelease)||byKey(a,b));
}
export function assess({ issue, links, restricted = [], truncated = 0, now = Date.now() }) {
  const subject = {key:issue.key,summary:issue.fields?.summary || issue.key};
  if (!labels(issue).has(GATE_LABEL)) return {subject, state:'not-configured'};
  const byIssue = new Map(links.map(entry=>[entry.link.key,entry]));
  const blockers = [...byIssue.values()]
    .filter(x=>x.link.blocksRelease && !done(x.issue))
    .map(x=>({key:x.issue.key,summary:x.issue.fields?.summary||x.issue.key,status:x.issue.fields?.status?.name || 'Unknown status'}))
    .sort(byKey);
  const evidence = [...byIssue.values()].filter(x=>x.link.evidence).map(x=>x.issue);
  const ambiguous = evidence.filter(row=>CHECKS.filter(c=>labels(row).has('gate-'+c.id)).length > 1)
    .map(row=>({key:row.key,summary:row.fields?.summary||row.key})).sort(byKey);
  const checks = CHECKS.map(requirement=>{
    const candidates = evidence.filter(row=>labels(row).has('gate-'+requirement.id)
      && !ambiguous.some(a=>a.key===row.key))
      .map(row=>classify(row,requirement,now)).sort(byKey);
    const state = candidates.some(c=>c.state==='failed') ? 'blocked' : candidates.some(c=>c.state==='passes') ? 'passes' : 'pending';
    return {...requirement,candidates,state};
  });
  const state = blockers.length || checks.some(c=>c.state==='blocked') ? 'blocked'
    : restricted.length || truncated || ambiguous.length || checks.some(c=>c.state!=='passes') ? 'pending' : 'ready';
  return {subject,state,checks,blockers,ambiguous,restricted,truncated,checkedAt:new Date(now).toISOString()};
}
export class JiraReadError extends Error {
  constructor(key,status) {
    super(`Could not read ${key}: Jira returned ${status}.`);
    this.name = 'JiraReadError';
    this.status = status;
  }
}
async function read(requestJira,key,root) {
  if (typeof key !== 'string' || !KEY.test(key)) throw new Error('Invalid Jira issue key.');
  const response = await requestJira(`/rest/api/3/issue/${encodeURIComponent(key)}?fields=${FIELDS}${root?',issuelinks':''}`, {
    method:'GET',headers:{Accept:'application/json'},
  });
  if (!response.ok) throw new JiraReadError(key,response.status);
  const result = await response.json();
  if (result?.key !== key || !result.fields) throw new JiraReadError(key,'unexpected response');
  return result;
}
export async function inspectRelease(requestJira,key,{now=Date.now()}={}) {
  const issue = await read(requestJira,key,true);
  if (!labels(issue).has(GATE_LABEL)) return assess({issue,links:[],now});
  const all = normalizeLinks(issue.fields.issuelinks);
  const links = [], restricted = [];
  const selected = all.slice(0,LIMIT);
  for (let index=0;index<selected.length;index+=4) {
    const batch = selected.slice(index,index+4);
    await Promise.all(batch.map(async link=>{
      try { links.push({link,issue:await read(requestJira,link.key,false)}); }
      catch (error) {
        const status = error instanceof JiraReadError ? error.status : null;
        const reason = status===403 || status===404 ? 'Not readable in your Jira session'
          : status===429 ? 'Jira rate limited this check; retry later'
          : 'Jira response unavailable; retry';
        restricted.push({key:link.key,reason});
      }
    }));
  }
  return assess({issue,links,restricted:restricted.sort(byKey),truncated:Math.max(0,all.length-LIMIT),now});
}
