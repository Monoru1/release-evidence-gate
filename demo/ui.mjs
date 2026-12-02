import { inspectRelease } from '../src/gate.mjs';
import { AS_OF, makeFixture, mockJira } from '../test/fixture.mjs';
const container = document.getElementById('output');
const names={blocked:'Release blocked',pending:'Evidence incomplete',ready:'Evidence ready for review',
  passes:'Passed',failed:'Failed',stale:'Stale',unverified:'Unverified'};
function node(tag, value='', cls='') {
  const element=document.createElement(tag); element.textContent=value;
  if(cls) element.className=cls;
  return element;
}
let generation=0;
async function render(scenario) {
  const version=++generation;
  container.setAttribute('aria-busy','true');
  for(const button of document.querySelectorAll('button[data-scenario]')) button.setAttribute('aria-pressed',String(button.dataset.scenario===scenario));
  const {root,fixtures}=makeFixture(scenario);
  const assessment=await inspectRelease(mockJira(fixtures),root.key,{now:Date.parse(AS_OF)});
  if(version!==generation) return;
  const banner=node('header','', 'banner '+assessment.state);
  banner.append(node('strong',names[assessment.state]),node('p',assessment.subject.key+' · '+assessment.subject.summary));
  const grid=node('div','','grid');
  for(const check of assessment.checks) {
    const card=node('article','','check');
    const heading=node('div','','heading');
    heading.append(node('h3',check.title),node('span',names[check.state],'pill '+check.state));
    card.append(heading,node('p',`Freshness limit: ${check.maxAgeDays} UTC days`,'policy'));
    for(const evidence of check.candidates){
      const detail=node('details');
      detail.append(node('summary',evidence.key+' · '+names[evidence.state]),node('p',evidence.summary,'meta'),
        node('p',`Assignee: ${evidence.owner||'None'} · Observed: ${evidence.observed||'Unknown'} UTC`,'meta'),
        node('p',evidence.detail,'meta'));
      card.append(detail);
    }
    grid.append(card);
  }
  container.replaceChildren(banner);
  if(assessment.blockers.length){
    const block=node('section','','blocker');
    block.append(node('h2','Open Jira blockers'),...assessment.blockers.map(b=>node('p',b.key+' · '+b.summary+' · '+b.status)));
    container.append(block);
  }
  container.append(grid);
  container.setAttribute('aria-busy','false');
}
for(const button of document.querySelectorAll('button[data-scenario]')) button.addEventListener('click',()=>render(button.dataset.scenario));
render('blocked');
