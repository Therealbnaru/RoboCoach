const RCStats=(()=>{
const base='https://robocoach-vex-events.bhuvannaru5.workers.dev/api/';
const cache=new Map();
function get(path){
 const prior=cache.get(path);
 if(prior?.until>Date.now())return prior.promise;
 const promise=fetch(base+path,{signal:AbortSignal.timeout(18000)}).then(async r=>{
  if(!r.ok)throw Error(r.status===429?'VEX is busy. Retry in a minute.':'VEX lookup unavailable ('+r.status+').');
  return r.json();
 }).catch(async e=>{
  cache.delete(path);
  if(!path.startsWith('skills?grade='))throw e;
  const r=await fetch('https://events.vex.com/api/seasons/204/skills?grade_level='+path.split('=')[1],{signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw e;
  return r.json();
 });
 cache.set(path,{promise,until:Date.now()+60000});return promise;
}
async function pages(path){
 const rows=[];
 for(let page=1;page<=50;page++){
  const result=await get(path+(path.includes('?')?'&':'?')+'page='+page);
  if(!Array.isArray(result.data))throw Error('Unexpected match data.');
  rows.push(...result.data);
  if(!result.meta?.next_page_url&&!(page<result.meta?.last_page))return rows;
 }
 throw Error('Too many pages to show complete results.');
}
let calendarLoad;
function calendar(){
 if(!calendarLoad)calendarLoad=(async()=>{
 const first=await get('calendar?page=1');
 const rest=await Promise.all(Array.from({length:first.meta.last_page-1},(_,i)=>get('calendar?page='+(i+2))));
 return [first,...rest].flatMap(p=>p.data).filter(e=>e.sku&&e.name);
 })().catch(err=>{calendarLoad=null;throw err});
 return calendarLoad;
}
async function skills(){
 const grades=await Promise.allSettled(['High School','Middle School'].map(g=>get('skills?grade='+encodeURIComponent(g))));
 const list=new Map();
 for(const g of grades)if(g.status==='fulfilled')for(const row of g.value.data??g.value){
  const t=row.team,s=row.scores??row,n=String(t.team??t.number??'').toUpperCase();
  if(!n||s.score==null||!Number.isFinite(+s.score))continue;
  list.set(n,{number:n,name:t.teamName,rank:row.rank,grade:t.gradeLevel,score:+s.score,driving:s.driver,programming:s.programming});
 }
 if(!list.size)throw Error('World Skills unavailable.');
 list.partial=grades.some(g=>g.status==='rejected');return list;
}
function game(m){
 const side=c=>m.alliances?.find(x=>x.color===c);
 const nums=a=>a?.teams?.filter(t=>!t.sitting).map(t=>String(t.team?.name??'').toUpperCase())??[];
 const r=side('red'),b=side('blue');
 const played=Number.isFinite(r?.score)&&Number.isFinite(b?.score)&&r.score>=0&&b.score>=0&&!!(r.score||b.score||m.scored);
 return {id:m.id,actual:m.started||'',division:m.division?.id??'',order:m.matchnum,name:m.name,code:m.event?.code,event:m.event?.name,round:m.round,time:m.started||m.scheduled||'',red:nums(r),blue:nums(b),r:r?.score,b:b?.score,played};
}
function stats(games,n){
 const rows=[];
 for(const g of games){
  const red=g.red.includes(n);
  if(g.round===1||!g.played||(!red&&!g.blue.includes(n)))continue;
  const own=red?g.r:g.b,opp=red?g.b:g.r;
  rows.push({...g,own,opp,diff:own-opp,outcome:own===opp?'T':own>opp?'W':'L'});
 }
 const count=rows.length,avg=k=>count?rows.reduce((a,r)=>a+r[k],0)/count:null;
 const w=rows.filter(r=>r.diff>0).length,t=rows.filter(r=>!r.diff).length;
 return {rows,count,record:[w,count-w-t,t].join('–'),win:count?100*w/count:null,avg:avg('own'),against:avg('opp'),margin:avg('diff'),best:count?Math.max(...rows.map(r=>r.own)):null};
}
async function profile(n){
 const team=(await get('teams?number='+encodeURIComponent(n))).data.find(t=>t.number.toUpperCase()===n);
 if(!team)throw Error('Team '+n+' was not found.');
 const history=await pages('teams/'+team.id+'/matches?season=204').catch(()=>null);
 const games=(history||[]).map(game).sort((a,b)=>(Date.parse(a.time)||0)-(Date.parse(b.time)||0)||a.id-b.id);
 return {team,games,...stats(games,n),historyMissing:!history};
}
async function batch(numbers){
 const queue=[...numbers],out=new Map();
 await Promise.all([1,2,3].map(async()=>{while(queue.length){const n=queue.shift();try{out.set(n,await profile(n))}catch{out.set(n,null)}}}));
 return out;
}
// Fit additive alliance ratings with a small ridge penalty for sparse schedules.
function ratings(games){
 const sides=[];
 for(const g of games)if(g.round===2&&g.played&&g.red.length===2&&g.blue.length===2){
  sides.push([g.red,g.r,g.b],[g.blue,g.b,g.r]);
 }
 const byTeam=new Map();
 for(const side of sides)for(const n of side[0]){
  if(!byTeam.has(n))byTeam.set(n,[]);
  byTeam.get(n).push(side);
 }
 function solve(k){
  const values=new Map();
  for(let i=0;i<100;i++)for(const [n,rows] of byTeam){
    const total=rows.reduce((a,row)=>a+row[k]-(values.get(row[0].find(t=>t!==n))??0),0);
    values.set(n,total/(rows.length+0.1));
  }
  return values;
 }
 const off=solve(1),def=solve(2);
 return [...byTeam.keys()].map(n=>({n,opr:off.get(n),dpr:def.get(n),ccwm:off.get(n)-def.get(n)})).sort((a,b)=>b.ccwm-a.ccwm);
}
return {calendar,ratings,get,pages,game,stats,skills,profile,batch};
})();
(()=>{
const $=id=>document.getElementById(id), api=RCStats;
function add(parent,tag,value,cls){
 const el=document.createElement(tag);if(cls)el.className=cls;
 if(value!=null)el.textContent=value;
 parent.append(el);return el;
}
const fmt=x=>x==null?'—':Number(x.toFixed(1)).toString();
function cards(parent,values){
 const grid=add(parent,'div',null,'rc-grid');
 for(const [label,v] of Object.entries(values)){
 const box=add(grid,'div');add(box,'small',label);add(box,'strong',v??'—');
 }
}
function table(parent,headers,rows){
 const t=add(add(parent,'div',null,'rc-scroll'),'table');
 const tr=add(add(t,'thead'),'tr');headers.forEach(h=>add(tr,'th',h));
 const body=add(t,'tbody');
 for(const row of rows){const r=add(body,'tr');row.forEach(v=>add(r,'td',v??'—'))}
}
function bar(parent,label,value,max,color){
 const line=add(parent,'div',null,'rc-bar');add(line,'span',label);
 const b=add(add(line,'div'),'i');b.style.width=(100*value/Math.max(1,max))+'%';b.style.background=color;
 add(line,'b',fmt(value));
}
function eventLink(parent,ev){
 const b=add(parent,'button',ev.name||ev.sku,'event-link');
 b.type='button';b.title='Open '+ev.sku;
 b.onclick=()=>{$('compView').click();comp.elements.event.value=ev.sku;comp.elements.teams.value='';comp.requestSubmit();comp.scrollIntoView?.({block:'start'})};
}
function dates(e){
 const format=s=>s?new Date(s.slice(0,10)+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
 return [...new Set([format(e.start),format(e.end)])].filter(Boolean).join(' – ');
}
function place(e){return [e.location?.city,e.location?.region,e.location?.country].filter(Boolean).join(', ')}
async function upcoming(panel,p){
 const box=add(panel,'section',null,'visit-list');
 add(box,'h4','Upcoming & ongoing');
 const message=add(box,'p','Checking registrations…','hint');
 try{
  const events=await api.pages('teams/'+p.team.id+'/events?season=204');
  const now=new Date();now.setHours(0,0,0,0);
  const next=events.filter(e=>e.sku&&e.start&&new Date((e.end||e.start).slice(0,10)+'T00:00:00')>=now).sort((a,b)=>a.start.localeCompare(b.start));
  if(!next.length){message.textContent='No upcoming registrations listed for this season.';return}
  message.remove();
  const more=next.length>3?document.createElement('details'):null;
  if(more)add(more,'summary','Show '+(next.length-3)+' more events');
  next.forEach((e,i)=>{
   const row=add(i<3?box:more,'div',null,'visit');
   add(row,'small',dates(e));eventLink(row,e);add(row,'small',place(e));
  });
  if(more)box.append(more);
 }catch{message.textContent='Could not load registrations. Try the team lookup again.'}
}
function eventInfo(ev,code){
 const info=add(board,'div',null,'event-info');
 const where=add(info,'div');
 add(where,'strong',dates(ev));add(where,'p',[ev.location?.venue,ev.location?.address_1,place(ev)].filter(Boolean).join(' · '));
 const a=add(info,'a','Official event & agenda ↗');
 a.href='https://events.vex.com/robot-competitions/vex-robotics-competition/'+encodeURIComponent(code)+'.html';a.target='_blank';a.rel='noopener noreferrer';
 if(code==='RE-V5RC-26-4952'){
  const section=add(board,'details');add(section,'summary','Agenda highlights · Orlando local time');
  add(section,'p','Snapshot of the published agenda. Check the official listing above for changes.','hint');
  table(section,['Day','Key times'],[
   ['Sun, Dec 27','5–9 pm · Check-in, inspections, Skills and practice'],
   ['Mon, Dec 28','7:30 am · Doors open   /   8:30 am · Drivers meeting   /   9:15 am–6:35 pm · Qualifiers, with a lunch break'],
   ['Tue, Dec 29','9–10:30 am · Final qualifiers   /   11 am · Alliance selection   /   Eliminations and awards follow']
  ]);
 }
}
function rosterPanel(teams,numbers){
 const wrap=add(board,'section',null,'rc-panel event-roster');
 const head=add(wrap,'div',null,'rc-head');
 add(head,'h3','Registered teams');
 if(!teams){add(wrap,'p','Registration list unavailable. Check the official event page.');return}
 const list=[...new Map(teams.filter(t=>t.number).map(t=>[t.number.toUpperCase(),t])).values()].sort((a,b)=>a.number.localeCompare(b.number,'en',{numeric:true}));
 if(!list.length){add(wrap,'p','No registrations are currently listed.');return}
 const input=add(head,'input');input.type='search';input.placeholder='Number, team, school or city';input.setAttribute('aria-label','Search registered teams');input.value=numbers.join(', ');
 const report=add(wrap,'div',null,'roster-report');report.setAttribute('role','status');
 const body=add(wrap,'div');
 const show=()=>{
  const terms=input.value.trim().split(/[,;]+/).map(simplify).filter(Boolean);
  report.replaceChildren();body.replaceChildren();
  const exact=terms.map(q=>list.find(t=>simplify(t.number)===q));
  const shown=terms.length?list.filter(t=>exact.includes(t)||terms.some((q,i)=>!exact[i]&&simplify([t.number,t.team_name,t.organization,place(t)].join(' ')).includes(q))):list;
  if(terms.length)terms.forEach((q,i)=>{
   if(exact[i])add(report,'strong',exact[i].number+' · Registered','confirmed');
   else if(/^\d+[a-z]+$/.test(q))add(report,'span',q.toUpperCase()+' · Not on the current list');
  });
  add(report,'span',shown.length+' of '+list.length+' teams');
  if(input.value)add(report,'button','Show all').onclick=()=>{input.value='';show();input.focus()};
  if(!shown.length)return;
  table(body,['Team','Name','Organization','Location'],shown.map(t=>[t.number,t.team_name,t.organization,place(t)]));
  body.querySelectorAll('td:first-child').forEach(td=>{const n=td.textContent;td.replaceChildren();add(td,'button',n,'rc-link').onclick=()=>teamLink(n)});
 };
 input.oninput=show;show();
}
function profile(parent,n,s,p,compact=false){
 const panel=add(parent,'article',null,'rc-panel');
 if(!compact&&(s||p)){
  const actions=add(panel,'div',null,'rc-actions');
  star(actions,n);
  add(actions,'button','Scout team').onclick=()=>{
   if(scout.value&&scout.value.trim().toUpperCase()!==n){status.textContent='Finish or clear your current scouting entry first.';return}
   $('scoutView').click();scout.value=n;scout.dispatchEvent(new Event('input',{bubbles:true}));
  };
  add(actions,'button','Remove').onclick=()=>{const ns=split(query.value).filter(t=>t!==n);if(ns.length)openTeams(ns);else form.reset()};
 }
 add(panel,'h3',[n,p?.team.team_name||s?.name].filter(Boolean).join('  ·  '));
 add(panel,'small',[p?.team.organization,p?.team.location?.region,s?.grade,'Override 2026–27'].filter(Boolean).join('  ·  '));
 if(!p&&!s){add(panel,'p','No data returned. Check the team number and connection.');return}
 cards(panel,{'Skills':s?.score,'Grade rank':s?'#'+s.rank:null,'W–L–T':p?.historyMissing?'—':p?.record,'Win rate':p?.count?fmt(p.win)+'%':null,'Avg scored':fmt(p?.avg),'Avg allowed':fmt(p?.against),'Avg margin':fmt(p?.margin),'High score':p?.best});
 if(s){bar(panel,'Driving',s.driving,s.score,'#a9ef80');bar(panel,'Autonomous',s.programming,s.score,'#77bcff')}
 if(!compact&&p)upcoming(panel,p);
 if(!p?.count){add(panel,'p',p&&!p.historyMissing?'No completed matches found.':'Match history unavailable.');return}
 if(compact)return;
 window.RCReplays?.mount(panel,n,p.rows);
 const recent=p.rows.slice(-12);
 add(panel,'h4','Last '+recent.length+' matches · oldest first');
 const chart=add(panel,'div',null,'rc-chart');
 const max=Math.max(1,...recent.flatMap(g=>[g.own,g.opp]));
 for(const g of recent){
  const col=add(chart,'div');col.title=[g.event,g.name,g.own+' – '+g.opp].join(' · ');col.tabIndex=0;col.setAttribute('aria-label',col.title);
  for(const v of [g.own,g.opp])add(col,'i').style.height=100*v/max+'%';
  add(col,'small',g.outcome);
 }
 add(panel,'small','Green · team alliance     Blue · opposing alliance');
 const last=api.stats(p.rows.slice(-5),n);
 add(panel,'p','Last five or fewer · '+last.record+'   /   '+fmt(last.margin)+' average margin');
 const groups=new Map();
 for(const g of p.rows){const key=g.code||g.event;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(g)}
 add(panel,'h4','By competition');
 const past=add(panel,'div',null,'visit-history');
 const history=[...groups.values()].reverse();
 table(past,['Event','W–L–T','Avg','Margin'],history.map(g=>{const a=api.stats(g,n);return [g[0].event,a.record,fmt(a.avg),fmt(a.margin)]}));
 past.querySelectorAll('td:first-child').forEach((td,i)=>{
  const g=history[i][0];if(!g.code)return;
  td.replaceChildren();eventLink(td,{sku:g.code,name:g.event});
 });
 const details=add(panel,'details');add(details,'summary','Match history ('+p.count+')');
 table(details,['Match','Alliance','Opponent','Score','Result'],p.rows.slice().reverse().map(g=>[g.name,(g.red.includes(n)?g.red:g.blue).join(' + '),(g.red.includes(n)?g.blue:g.red).join(' + '),g.own+' – '+g.opp,g.outcome]));
}
const form=$('profileSearch'),out=$('insights'),status=$('lookupMessage');

const query=form.elements.number, discovery=$('discover');
const split=value=>[...new Set(value.trim().toUpperCase().split(/[\s,;]+/).filter(Boolean))];
function openTeams(ns){query.value=ns.join(', ');form.requestSubmit()}
function includeTeam(n){
 const ns=split(query.value);
 if(ns.includes(n)){query.value=ns.filter(t=>t!==n).join(', ');refreshSelected();return}
 if(ns.length>=8){status.textContent='Remove a team before adding a ninth.';return}
 query.value=[...ns,n].join(', ');refreshSelected();
}
function refreshSelected(){
 const ns=split(query.value);
 for(const b of document.querySelectorAll('[data-compare]')){
 const yes=ns.includes(b.dataset.compare);
 b.textContent=yes?'✓ Added':'+ Compare';b.setAttribute('aria-pressed',String(yes));
 }
 $('compareNow').hidden=!ns.length;
 $('compareNow').textContent='Look up selected ('+ns.length+')';
}
const compareNow=add(discovery.querySelector('.rc-head'),'button','Look up selected');
compareNow.id='compareNow';compareNow.hidden=true;
compareNow.onclick=()=>{form.requestSubmit();form.scrollIntoView?.({block:'nearest'})};
query.addEventListener('input',refreshSelected);
let pins=[];
try{pins=JSON.parse(localStorage.getItem('rc.favorites')||'[]').filter(n=>/^\d[A-Z0-9]*$/.test(n))}catch{}
function favorites(){
 const box=$('shortlist');box.replaceChildren();
 add(box,'strong','Favorites');
 if(!pins.length)add(box,'span','Star a team to keep it here on this device.');
 for(const n of pins){
 const b=add(box,'button',n);b.onclick=()=>openTeams([n]);
 }
 if(pins.length>=2&&pins.length<=8)add(box,'button','Compare favorites').onclick=()=>openTeams(pins);
 for(const b of document.querySelectorAll('[data-fav]')){
 const pinned=pins.includes(b.dataset.fav);
 b.textContent=pinned?'★ Saved':'☆ Save';b.setAttribute('aria-pressed',String(pinned));
 }
}
function star(parent,n){
 const b=add(parent,'button',null,'rc-star');b.dataset.fav=n;
 b.setAttribute('aria-label','Favorite '+n);
 b.onclick=()=>{
 pins=pins.includes(n)?pins.filter(t=>t!==n):[...pins,n];
 try{localStorage.setItem('rc.favorites',JSON.stringify(pins))}catch{status.textContent='Favorites are available for this session only.'}
 favorites();
 };
 favorites();
}
favorites();
let count=8,leaderRun=0;
async function leaders(){
 const id=++leaderRun,box=$('topSkills'),grade=$('grade').value;
 box.textContent='Loading World Skills…';
 try{
 const s=await api.skills();if(id!==leaderRun)return;
 const list=[...s.values()].filter(t=>!grade||t.grade===grade).sort((a,b)=>b.score-a.score);
 box.replaceChildren();
 if(!list.length||s.partial)add(box,'p','Some standings are unavailable. Try again shortly.');
 for(const t of list.slice(0,count)){
 const row=add(box,'div',null,'rc-leader');
 const b=add(row,'button',t.number);b.onclick=()=>{openTeams([t.number]);form.scrollIntoView?.({block:'nearest'})};
 const label=add(row,'div');add(label,'strong',t.name||t.number);add(label,'small',(t.grade||'Skills')+' · #'+t.rank);
 add(row,'strong',t.score+' pts');const plus=add(row,'button','+ Compare');plus.setAttribute('aria-label','Add '+t.number+' to comparison');plus.dataset.compare=t.number;plus.onclick=()=>includeTeam(t.number);
 }
 refreshSelected();
 if(count<list.length)add(box,'button','Show more teams').onclick=()=>{count+=20;leaders()};
 }catch{box.textContent='Standings unavailable. You can still look up a team by number.'}
}
$('grade').onchange=()=>{count=8;leaders()};
$('teamsView').addEventListener('click',()=>{if(!discovery.hidden)leaders()});
form.onreset=()=>{closeMenu();query.value='';refreshSelected();run++;out.replaceChildren();discovery.hidden=false;status.textContent='Choose a suggestion or enter up to eight team numbers.';leaders()};
$('leaders').onclick=()=>{form.reset();count=30;leaders()};
const simplify=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const results=add(document.body,'div',null,'rc-suggest');
results.hidden=true;results.id='rc-options';results.setAttribute('role','listbox');
let owner,epoch=0,active=-1,actions=[];
function closeMenu(){
 epoch++;results.hidden=true;results.replaceChildren();active=-1;actions=[];
 if(owner){owner.setAttribute('aria-expanded','false');owner.removeAttribute('aria-activedescendant')}
 owner=null;
}
function position(){
 if(!owner)return;
 const r=owner.getBoundingClientRect(),width=Math.min(innerWidth-24,Math.max(340,r.width));
 const above=innerHeight-r.bottom<220&&r.top>innerHeight-r.bottom;
 Object.assign(results.style,{width:width+'px',left:Math.max(12,Math.min(r.left,innerWidth-width-12))+'px',top:above?'auto':r.bottom+5+'px',bottom:above?innerHeight-r.top+5+'px':'auto',maxHeight:Math.min(360,Math.max(100,(above?r.top:innerHeight-r.bottom)-16))+'px'});
}
window.addEventListener('resize',position);
window.addEventListener('scroll',position,true);
function suggest(input,kind,multiple=false){
 const event=kind==='event';
 input.autocomplete='off';input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',results.id);input.setAttribute('aria-expanded','false');
 let choosing=false;
 async function update(){
 if(choosing)return;
 closeMenu();
 const value=input.value,parts=multiple?value.split(/[,;\n]/):[value],last=parts.pop(),q=simplify(last);
 if(!q)return;
 const id=epoch;owner=input;results.hidden=false;position();input.setAttribute('aria-expanded','true');results.textContent='Searching…';
 try{
 const source=event?(input.form===comp?await filteredCalendar():await api.calendar()):[...(await api.skills()).values()];
 if(id!==epoch||value!==input.value)return;
 const options=[];
 for(const t of source){
 const code=event?t.sku:t.number,location=event?[t.city,t.region,t.country].filter(Boolean).join(', '):'';
 const key=simplify(code),name=simplify(t.name),text=key+' '+name+' '+simplify(location);
 if(!q.split(/\s+/).every(word=>text.includes(word)))continue;
 const priority=key===q?0:key.startsWith(q)?1:name.startsWith(q)?2:3;
 options.push({code,t,location,priority});
 }
 results.replaceChildren();
 if(!options.length){results.textContent=event?'No match. Try another city or enter a code.':'No Skills match. You can still enter a team number.';return}
 options.sort((a,b)=>a.priority-b.priority||String(b.t.date||'').localeCompare(String(a.t.date||'')));
 for(const {code,t,location} of options.slice(0,8)){
 const row=add(results,'div');row.setAttribute('role','option');row.id='rc-opt-'+actions.length;
 add(row,'strong',event?t.name:code+' · '+(t.name||''));
 add(row,'small',event?[code,t.date,location].filter(Boolean).join(' · '):[t.grade,t.score+' Skills points'].filter(Boolean).join(' · '));
 const select=()=>{
 closeMenu();choosing=true;
 input.value=multiple?[...new Set([...split(parts.join(',')),code])].join(', '):code;
 input.dispatchEvent(new Event('input',{bubbles:true}));choosing=false;
 if(input===query)form.requestSubmit();
 };
 actions.push(select);row.onpointerdown=e=>e.preventDefault();row.onmousedown=e=>e.preventDefault();row.onclick=select;
 }
 }catch{if(id===epoch)results.textContent='Suggestions unavailable. Enter a code directly.'}
 }
 input.addEventListener('input',update);
 input.addEventListener('focus',update);
 input.addEventListener('blur',()=>{if(owner===input)closeMenu()});
 input.addEventListener('keydown',e=>{
 if(owner!==input)return;
 if(e.key==='Escape'){e.preventDefault();closeMenu();return}
 if(!actions.length)return;
 if(e.key==='Enter'&&active>=0){e.preventDefault();actions[active]();return}
 if(!['ArrowDown','ArrowUp'].includes(e.key))return;
 e.preventDefault();active=active<0?(e.key==='ArrowDown'?0:actions.length-1):(active+(e.key==='ArrowDown'?1:-1)+actions.length)%actions.length;
 [...results.children].forEach((el,i)=>el.setAttribute('aria-selected',String(i===active)));
 const chosen=results.children[active];input.setAttribute('aria-activedescendant',chosen.id);chosen.scrollIntoView?.({block:'nearest'});
 });
}
suggest(query,'team',true);
suggest($('eventSearch').elements.event,'event');
suggest($('newScoutEvent'),'event');
suggest($('scoutForm').elements.team,'team');
suggest($('eventSearch').elements.teams,'team',true);
suggest($('scrimForm').elements.teams,'team',true);

let run=0;
form.onsubmit=async e=>{
 e.preventDefault();closeMenu();const id=++run;discovery.hidden=true;
 const q=form.elements.number.value.trim().toUpperCase().replace(/[,;]+$/,'');out.replaceChildren();
 status.textContent='Looking up teams…';
 const s=await api.skills().catch(()=>new Map());
 if(run!==id)return;
 if(!q||!/^\d[0-9A-Z]*(?:[\s,;]+\d[0-9A-Z]*)*$/.test(q)){
 const found=[...s.values()].filter(t=>!q||t.name?.toUpperCase().includes(q)).sort((a,b)=>b.score-a.score).slice(0,30);
 status.textContent=found.length?'World Skills · select a team to open its profile.':'No Skills results. Try a team number.';
 for(const t of found){
 const b=add(out,'button',t.number+' · '+t.name+' · '+t.grade+' · '+t.score,'rc-choice');b.onclick=()=>{form.elements.number.value=t.number;form.requestSubmit()};
 }return;
 }
 const nums=[...new Set(q.split(/[\s,;]+/))];
 if(nums.length>8){status.textContent='Compare up to eight teams.';return}
 const ps=await api.batch(nums);if(run!==id)return;
 status.textContent='VEX Events · Alliance scores and margins exclude practice. Skills rank is within grade.'+(!s.size||s.partial?' Some Skills results are unavailable.':'');
 if(nums.length>1)table(out,['Team','Skills','Played','W–L–T','Win %','Avg scored','Avg allowed','Margin'],nums.map(n=>{const p=ps.get(n);return [n,s.get(n)?.score,p?.count,p?.record,fmt(p?.win),fmt(p?.avg),fmt(p?.against),fmt(p?.margin)]}));
 if(nums.length>1){
  const chart=add(out,'div',null,'rc-panel');
  add(chart,'h3','Average alliance score');
  const max=Math.max(1,...nums.map(n=>ps.get(n)?.avg??0));
  for(const n of nums)if(ps.get(n)?.count)bar(chart,n,ps.get(n).avg,max,'#77bcff');
  if(nums.length>=4){
   const send=add(chart,'button','Use these teams in Scrim Maker');
   send.onclick=()=>{const f=$('scrimForm');f.elements.teams.value=nums.join(', ');f.elements.metric.value='skills';f.elements.metric.dispatchEvent(new Event('change'));$('scrimView').click();$('scrimLoad').click()};
  }
 }
 const grid=add(out,'div',null,'rc-profiles');nums.forEach(n=>profile(grid,n,s.get(n),ps.get(n)));
};
const scout=$('scoutForm').elements.team;
let timer,seq=0;
function preview(){
 clearTimeout(timer);const id=++seq,n=scout.value.trim().toUpperCase(),dest=$('scoutStats');dest.replaceChildren();
 if(!/^\d{1,8}[A-Z0-9]{0,8}$/.test(n))return;
 timer=setTimeout(async()=>{
 const [s,p]=await Promise.all([api.skills().catch(()=>new Map()),api.profile(n).catch(()=>null)]);
 if(id===seq)profile(dest,n,s.get(n),p,true);
 },550);
}
scout.addEventListener('input',preview);scout.form.addEventListener('reset',()=>setTimeout(preview));
$('scoutView').addEventListener('click',async()=>{
 preview();try{const s=await api.skills();for(const [n,row] of s)skillsRanks.set(n,row);renderScoutRows()}catch{}
});
const comp=$('eventSearch'),cs=$('eventStatus'),board=$('compBoard');
let lookup=0;
const directory=$('eventDirectory'),listing=$('eventList'),modes=$('eventModes');
let savedEvents=[],mode='Upcoming',limit=12,calendarId=0;
try{const list=JSON.parse(localStorage.getItem('rc.events')||'[]');if(Array.isArray(list))savedEvents=list}catch{}
function bookmark(parent,code){
 const b=add(parent,'button',null,'rc-star');
 function paint(){const yes=savedEvents.includes(code);b.textContent=yes?'★ Saved':'☆ Save';b.setAttribute('aria-pressed',String(yes));b.setAttribute('aria-label','Save event '+code)}
 paint();
 b.onclick=()=>{
  savedEvents=savedEvents.includes(code)?savedEvents.filter(n=>n!==code):[code,...savedEvents];
  try{localStorage.setItem('rc.events',JSON.stringify(savedEvents))}catch{cs.textContent='Saved for this session only.'}
  paint();if(mode==='Saved'&&!directory.hidden)browse();
 };
}
const attendance=new Map();
async function sharedEvents(){
 const nums=[...new Set(comp.elements.teams.value.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
 if(!nums.length)return null;
 if(nums.length>20)throw Error('Enter up to 20 teams.');
 const sets=[];
 for(const n of nums){
  if(!/^[A-Z0-9]{1,10}$/.test(n))throw Error('Use team numbers separated by commas.');
  if(!attendance.has(n))attendance.set(n,(async()=>{
   const team=(await api.get('teams?number='+encodeURIComponent(n))).data.find(t=>t.number.toUpperCase()===n);
   if(!team)throw Error('Team '+n+' not found. Check the number.');
   const events=await api.pages('teams/'+team.id+'/events?season=204');
   return new Set(events.map(e=>e.sku));
  })().catch(err=>{attendance.delete(n);throw err}));
  sets.push(await attendance.get(n));
 }
 return new Set([...sets[0]].filter(sku=>sets.every(set=>set.has(sku))));
}
async function filteredCalendar(){
 const [all,shared]=await Promise.all([api.calendar(),sharedEvents()]);
 return shared?all.filter(e=>shared.has(e.sku)):all;
}
async function browse(){
 const id=++calendarId;
 const q=simplify(comp.elements.event.value);
 for(const b of modes.children)b.setAttribute('aria-pressed',String(b.textContent===mode));
 listing.textContent='Loading events…';
 try{
 const calendar=await filteredCalendar();if(id!==calendarId)return;
 const today=new Date();today.setHours(0,0,0,0);
 const events=calendar.filter(e=>{
 const future=new Date(e.date+'T00:00:00')>=today;
 if(mode==='Saved'&&!savedEvents.includes(e.sku)||mode==='Past'&&future||mode==='Upcoming'&&!future)return false;
 const text=simplify([e.sku,e.name,e.city,e.region,e.country].join(' '));
 return q.split(/\s+/).every(w=>text.includes(w));
 }).sort((a,b)=>(mode==='Past'?-1:1)*String(a.date).localeCompare(String(b.date)));
 listing.replaceChildren();
 if(!events.length){
 add(listing,'p',mode==='Saved'&&!savedEvents.length?'Use ☆ Save to keep events on this device.':'No matches in this view. Try All or clear your search.');
 return;
 }
 add(listing,'small',events.length+' events · listed by start date');
 for(const e of events.slice(0,limit)){
 const row=add(listing,'div',null,'rc-event');
 const date=new Date(e.date+'T00:00:00');
 const day=add(row,'div',null,'rc-date');add(day,'small',date.toLocaleString('en-US',{month:'short'}));add(day,'strong',date.getDate());
 const open=add(row,'button',null,'rc-open');
 add(open,'strong',e.name);add(open,'small',[e.city,e.region,e.country,e.sku].filter(Boolean).join(' · '));
 open.onclick=()=>{comp.elements.event.value=e.sku;comp.requestSubmit();comp.scrollIntoView?.({block:'start'})};
 bookmark(row,e.sku);
 }
 if(events.length>limit)add(listing,'button','Show more events').onclick=()=>{limit+=12;browse()};
 }catch(err){if(id===calendarId)listing.textContent=err.message||'Calendar unavailable. Enter an event code above to open it directly.'}
}
function calendarView(){
 lookup++;cs.textContent='';board.replaceChildren();directory.hidden=false;limit=12;browse();
}
for(const b of modes.children)b.onclick=()=>{mode=b.textContent;limit=12;browse()};
$('compView').addEventListener('click',()=>{if(directory.hidden===false)browse()});
$('allEvents').onclick=()=>{comp.elements.event.value='';mode='All';calendarView()};
comp.onreset=()=>{comp.elements.teams.value='';closeMenu();comp.elements.event.value='';mode='Upcoming';calendarView()};
comp.elements.event.addEventListener('input',()=>{mode='All';calendarView()});
let filterDelay;
comp.elements.teams.addEventListener('input',()=>{
 clearTimeout(filterDelay);lookup++;calendarId++;mode='All';
 board.replaceChildren();directory.hidden=false;listing.textContent='Checking registrations…';
 filterDelay=setTimeout(calendarView,400);
});
function teamLink(n){$('teamsView').click();openTeams([n])}
for(const [btn,formId] of [['scoutLookup','scoutForm'],['profileLookup','profileForm']]){
 const field=$(formId).elements.team;
 $(btn).onclick=()=>{const n=field.value.trim().toUpperCase();if(n)teamLink(n);else field.focus()};
}
$('useSaved').onclick=()=>{
 const f=$('scrimForm').elements.teams;
 if(!pins.length){$('scrimStatus').textContent='Save a team in Teams to add it here.';return}
 f.value=[...new Set([...split(f.value),...pins])].join(', ');
 f.dispatchEvent(new Event('input',{bubbles:true}));
 $('scrimStatus').textContent='Favorites added. Choose a rating and generate matches.';
};

comp.onsubmit=async e=>{
 e.preventDefault();closeMenu();const id=++lookup;
 let code=comp.elements.event.value.trim().toUpperCase();const numbers=comp.elements.teams.value.toUpperCase().split(/[\s,;]+/).filter(Boolean);
 clearTimeout(filterDelay);
 if(!code){mode='All';calendarView();return}
 directory.hidden=true;calendarId++;board.replaceChildren();cs.textContent='Loading divisions…';
 try{
 if(!/^(RE-V5RC|VE-V5)-\d{2}-\d{4,6}$/.test(code)){
  const matches=(await filteredCalendar()).filter(e=>simplify(e.name).includes(simplify(code)));
  if(matches.length!==1)throw Error('Choose a competition from the suggestions or enter its full code.');
  code=matches[0].sku;if(id!==lookup)return;comp.elements.event.value=code;
 }
 if(numbers.length){
  const shared=await sharedEvents();if(id!==lookup)return;
  if(!shared.has(code)){directory.hidden=false;cs.textContent='This event is not listed for every selected team.';browse();return}
 }
 const ev=(await api.get('events?sku='+encodeURIComponent(code))).data.find(t=>t.sku===code);
 if(!ev)throw Error('Event not found. Check the event code.');
 const [teams,groups]=await Promise.all([api.pages('events/'+ev.id+'/teams').catch(()=>null),Promise.all((ev.divisions||[]).map(async d=>{
 const path='events/'+ev.id+'/divisions/'+d.id;
 const [matches,rankings]=await Promise.all([api.pages(path+'/matches').catch(()=>null),api.pages(path+'/rankings').catch(()=>[])]);
 return [d.name,(matches||[]).map(api.game).filter(g=>g.round!==1),new Map(rankings.filter(r=>r.team?.name).map(r=>[r.team.name.toUpperCase(),r])),matches===null];
 }))]);
 if(id!==lookup)return;
 cs.textContent='';
 const heading=add(board,'div',null,'rc-head');
 const title=add(heading,'div');add(title,'small',code);add(title,'h2',ev.name);bookmark(heading,code);eventInfo(ev,code);
 const all=groups.flatMap(g=>g[1]);
 const played=all.filter(g=>g.played);
 cards(board,{'Divisions':groups.length,'Registered':teams?.length??'—','Matches played':all.length?played.length+' / '+all.length:'—','High score':played.length?Math.max(...played.flatMap(g=>[g.r,g.b])):'—'});
 rosterPanel(teams,numbers);
 const incomplete=groups.some(g=>g[3]);
 if(incomplete)add(board,'p','Some match schedules could not be loaded.');
 if(!all.length){if(!incomplete)add(board,'p','The match schedule has not been posted yet.');return}
 if(numbers.length)add(board,'p','Event totals include all teams. Showing matches for '+numbers.join(', ')+'.','hint');
 let matched=false;
 for(const [name,games,ranking] of groups){
 games.sort((a,b)=>a.round-b.round||a.order-b.order||a.id-b.id);
 const previous=[],rows=[];
 for(const g of games){
 const selected=[...g.red,...g.blue].filter(n=>!numbers.length||numbers.includes(n));
 if(selected.length)rows.push([g.name,g.red.join(' + '),g.played?g.r+' – '+g.b:'Upcoming',g.blue.join(' + '),selected.map(n=>n+' '+api.stats(previous,n).record).join(' · ')]);
 if(g.round===2&&g.played)previous.push(g);
 }
 if(!rows.length)continue;
 matched=true;add(board,'h3',name+' · '+rows.length+' matches');
 const ranks=api.ratings(games).filter(r=>!numbers.length||numbers.includes(r.n));
 if(ranks.length){
  const detail=add(board,'details');detail.open=true;
  add(detail,'summary','Qualification ratings · '+ranks.length+' teams');
  add(detail,'p','Estimates from two-team alliances. OPR estimates points scored, DPR estimates opponent points, and CCWM is their difference. Early results can be noisy.','hint');
  const standings=add(detail,'div');
  const sort=add(detail,'select');sort.setAttribute('aria-label','Sort division standings');
  for(const key of ['Rank','CCWM','OPR','DPR','WP'])add(sort,'option',key);
  const showRanks=()=>{
  standings.replaceChildren();
  const value=r=>({Rank:ranking.get(r.n)?.rank??Infinity,WP:ranking.get(r.n)?.wp??-1,OPR:r.opr,DPR:r.dpr,CCWM:r.ccwm})[sort.value];
  const ordered=ranks.slice().sort((a,b)=>(['Rank','DPR'].includes(sort.value)?1:-1)*(value(a)-value(b)));
  table(standings,['Team','Rank','W–L–T','WP','AP','SP','OPR','DPR','CCWM'],ordered.map(r=>{
    const official=ranking.get(r.n);
    return [r.n,official?.rank,official?[official.wins,official.losses,official.ties].join('–'):api.stats(previous,r.n).record,official?.wp,official?.ap,official?.sp,fmt(r.opr),fmt(r.dpr),fmt(r.ccwm)];
  }));
  for(const td of standings.querySelectorAll('tbody td:first-child')){
   const n=td.textContent;td.replaceChildren();add(td,'button',n,'rc-link').onclick=()=>teamLink(n);
  }
  };
  sort.onchange=showRanks;showRanks();detail.insertBefore(sort,standings);
  const leaders=ranks.filter(r=>r.opr>0).sort((a,b)=>b.opr-a.opr).slice(0,5);
  if(leaders.length){
   add(detail,'h4','Top offensive ratings');
   for(const r of leaders)bar(detail,r.n,Math.max(0,r.opr),leaders[0].opr,'#a9ef80');
  }
  if(ranks.length>=4&&ranks.length<=80){
   const send=add(detail,'button','Build scrims with these OPRs');
   send.onclick=()=>{
    const f=$('scrimForm');
    f.elements.teams.value=ranks.map(r=>r.n).join(', ');
    f.elements.metric.value='eventOpr';
    f.elements.metric.dispatchEvent(new Event('change'));
    api.eventRatings=new Map(ranks.map(r=>[r.n,r.opr]));
    $('scrimView').click();$('scrimLoad').click();
   };
  }
 }
 const area=add(board,'section',null,'rc-panel');
 const line=add(area,'div',null,'rc-head');add(line,'h3','Match schedule');
 const stage=add(line,'select');stage.setAttribute('aria-label','Match status');
 for(const label of ['All matches','Completed','Upcoming'])add(stage,'option',label);
 add(area,'p','Prior W–L–T counts earlier qualifications in this division.','hint');
 const matches=add(area,'div');
 const draw=()=>{
  const shown=rows.filter(r=>!stage.selectedIndex||(r[2]==='Upcoming')===(stage.selectedIndex===2));
  matches.replaceChildren();
  if(!shown.length){add(matches,'p','No matches in this view.');return}
  table(matches,['Match','Red','Score','Blue','Prior W–L–T'],shown);
 };
 stage.onchange=draw;draw();
 }
 if(!matched)add(board,'p','No scheduled matches for this filter.');
 }catch(err){if(id===lookup)cs.textContent=err.message}
};
})();