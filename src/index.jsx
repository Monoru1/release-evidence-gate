import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge, Box, Button, DynamicTable, Heading, Inline, Link, SectionMessage, Spinner,
  Stack, Strong, Text, useProductContext,
} from '@forge/react';
import { requestJira } from '@forge/bridge';
import { inspectRelease, JiraReadError } from './gate.mjs';

const DISPLAY = {
  ready: ['Evidence ready for review','success','success'],
  pending: ['Evidence incomplete','warning','warning'],
  blocked: ['Release blocked','error','removed'],
  passes: ['Pass','success','added'],
  failed: ['Fail','error','removed'],
  stale: ['Stale','warning','moved'],
  unverified: ['Unverified','warning','moved'],
};
const cols = [
  {key:'issue',content:'Jira evidence'},
  {key:'owner',content:'Assignee'},
  {key:'observed',content:'Observed (UTC)'},
  {key:'result',content:'Check result'},
];
const Issue = ({issueKey})=><Link href={`/browse/${issueKey}`}>{issueKey}</Link>;

function Result({data}) {
  if(data.state==='not-configured') return <SectionMessage title="This issue is not configured" appearance="information">
    <Text>In Jira, add the <Strong>release-gate</Strong> label to the release issue, then link evidence or blockers. This panel never changes an issue.</Text>
  </SectionMessage>;
  return <Stack space="space.200">
    <SectionMessage title={DISPLAY[data.state][0]} appearance={DISPLAY[data.state][1]}>
      <Text>{data.subject.key} · {data.subject.summary}</Text>
      <Text>Checked {data.checkedAt.slice(0,16).replace('T',' ')} UTC. A human makes the release decision.</Text>
    </SectionMessage>
    {!!data.blockers.length && <Stack space="space.100"><Heading as="h4">Open Jira blockers</Heading>
      {data.blockers.map(b=><Inline key={b.key} space="space.100" alignBlock="center"><Issue issueKey={b.key}/><Text>{b.summary}</Text><Badge appearance="removed">{b.status}</Badge></Inline>)}
    </Stack>}
    {!!(data.restricted.length+data.ambiguous.length+data.truncated) && <SectionMessage title="Some linked records could not be evaluated" appearance="warning">
      {data.restricted.map(r=><Text key={r.key}><Issue issueKey={r.key}/> — {r.reason}</Text>)}
      {data.ambiguous.map(r=><Text key={r.key}><Issue issueKey={r.key}/> — more than one evidence check label</Text>)}
      {data.truncated>0&&<Text>{data.truncated} additional linked records were not inspected (20-record safety cap).</Text>}
    </SectionMessage>}
    {data.checks.map(check=><Stack key={check.id} space="space.100">
      <Inline space="space.100" alignBlock="center">
        <Heading as="h4">{check.title}</Heading>
        <Badge appearance={check.state==='passes'?'added':check.state==='blocked'?'removed':'moved'}>{check.state==='passes'?'Passed':check.state==='blocked'?'Blocked':'Pending'}</Badge>
      </Inline>
      <Text>Maximum observation age: {check.maxAgeDays} UTC days.</Text>
      {!check.candidates.length ? <Text>No matching evidence linked. Use a “relates to” issue with the gate-{check.id} label.</Text>
        : <DynamicTable head={{cells:cols}} rows={check.candidates.map(c=>({key:c.key,cells:[
          {key:c.key,content:<Stack space="space.050"><Issue issueKey={c.key}/><Text>{c.summary}</Text></Stack>},
          {key:c.owner||'no owner',content:c.owner||'No assignee'},
          {key:c.observed||'no date',content:c.observed||'Missing/ambiguous'},
          {key:c.state,content:<Stack space="space.050"><Badge appearance={DISPLAY[c.state][2]}>{DISPLAY[c.state][0]}</Badge><Text>{c.detail}</Text></Stack>},
        ]}))} />}
    </Stack>)}
    <Text>Read-only · Uses the current Jira user’s permissions. It evaluates Jira metadata, not the underlying system or whether the test was actually run.</Text>
  </Stack>;
}
function App() {
  const issueKey = useProductContext()?.extension?.issue?.key;
  const [revision,setRevision]=useState(0);
  const [view,setView]=useState({key:null, revision:-1});
  useEffect(()=>{
    if(!issueKey) return undefined;
    let active=true;
    inspectRelease(requestJira,issueKey).then(
      data=>{if(active)setView({key:issueKey,revision,data});},
      error=>{if(active)setView({key:issueKey,revision,error});}
    );
    return ()=>{active=false;};
  },[issueKey,revision]);
  if(!issueKey) return <Box><Text>Open from a Jira issue to inspect the release evidence.</Text></Box>;
  const busy=view.key!==issueKey||view.revision!==revision;
  return <Stack space="space.200">
    <Inline space="space.100" alignBlock="center">
      <Heading as="h3">Release readiness</Heading>
      <Button onClick={()=>setRevision(n=>n+1)} isDisabled={busy}>Refresh evidence</Button>
    </Inline>
    {busy?<Inline space="space.100" alignBlock="center"><Spinner/><Text>Reading Jira evidence…</Text></Inline>
    :view.error?<SectionMessage title="Could not read this Jira issue" appearance="error">
      <Text>{view.error instanceof JiraReadError ? view.error.message : 'Jira did not return usable evidence. Refresh to try again.'}</Text>
    </SectionMessage>:<Result data={view.data}/>}
  </Stack>;
}
ForgeReconciler.render(<React.StrictMode><App/></React.StrictMode>);
