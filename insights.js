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
let skillsIndex;
async function skills(){
 const grades=await Promise.allSettled(['High School','Middle School'].map(g=>get('skills?grade='+encodeURIComponent(g))));
 // Reuse the parsed index only while both source responses are unchanged.
 if(skillsIndex&&grades.every((g,i)=>g.status==='fulfilled'&&skillsIndex.sources[i]===g.value))return skillsIndex.list;
 const list=new Map();
 for(const g of grades)if(g.status==='fulfilled')for(const row of g.value.data??g.value){
  const t=row.team,s=row.scores??row,n=String(t.team??t.number??'').toUpperCase();
  if(!n||s.score==null||!Number.isFinite(+s.score))continue;
  list.set(n,{number:n,name:t.teamName,rank:row.rank,grade:t.gradeLevel,score:+s.score,driving:s.driver,programming:s.programming});
 }
 if(!list.size)throw Error('World Skills unavailable.');
 // Compute once per Skills response. Equal scores share their midpoint rank.
 const gradesByName=new Map();
 for(const team of list.values()){
  if(!gradesByName.has(team.grade))gradesByName.set(team.grade,[]);
  gradesByName.get(team.grade).push(team);
 }
 for(const group of gradesByName.values()){
  group.sort((a,b)=>a.score-b.score);
  for(let i=0;i<group.length;){
   let end=i+1;
   while(end<group.length&&group[end].score===group[i].score)end++;
   const percentile=group.length>1?50*(i+end-1)/(group.length-1):null;
   while(i<end)group[i++].percentile=percentile;
  }
 }
 list.partial=grades.some(g=>g.status==='rejected');
 if(!list.partial)skillsIndex={sources:grades.map(g=>g.value),list};
 return list;
}
function game(m){
 const side=c=>m.alliances?.find(x=>x.color===c);
 const nums=a=>a?.teams?.filter(t=>!t.sitting).map(t=>String(t.team?.name??'').toUpperCase())??[];
 const r=side('red'),b=side('blue');
 const played=Number.isFinite(r?.score)&&Number.isFinite(b?.score)&&r.score>=0&&b.score>=0&&!!(r.score||b.score||m.scored);
 return {id:m.id,instance:m.instance,field:m.field?.name||String(m.field||''),scheduled:m.scheduled||'',actual:m.started||'',division:m.division?.id??'',order:m.matchnum,name:m.name,code:m.event?.code,event:m.event?.name,round:m.round,time:m.started||m.scheduled||'',red:nums(r),blue:nums(b),r:r?.score,b:b?.score,played};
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
// Keep panels mounted so filters, edits and media state survive tab changes.
function rememberPanel(id,data){
 history.replaceState({...history.state,[id]:data},'');
}
function sections(parent,label,items){
 const deck=add(parent,'div',null,'section-deck');
 const rail=add(deck,'div',null,'section-tabs');
 rail.setAttribute('role','tablist');rail.setAttribute('aria-label',label);
 const views={},tabs=[];
 const paths={
  report:'M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h4',
  picks:'M3 6l2 2 4-5 M12 6h9 M3 14l2 2 4-5 M12 14h9 M12 21h9',
  predictions:'M3 17l6-7 4 4 8-10 M15 4h6v6 M3 21h18',
  bracket:'M2 4h5v6H2 M2 14h5v6H2 M7 7h5v10H7 M12 12h9',
  overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  teams:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M3 21a7 7 0 0 1 14 0 M17 5q6 3 0 6 M19 15q3 1 3 6',
  schedule:'M3 6h18v15H3z M7 3v6 M17 3v6 M3 11h18 M7 15h2 M14 15h2',
  skills:'M7 3h10v6a5 5 0 0 1-10 0z M7 5H3q0 6 5 6 M17 5h4q0 6-5 6 M12 14v6 M7 21h10',
  ratings:'M4 20v-6h3v6z M11 20V9h3v11z M18 20V4h3v16z',
  videos:'M2 4h20v16H2z M10 9l5 3-5 3z',
  photos:'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M15 8h1',
  history:'M3 5v5h5 M4 9a9 9 0 1 1 0 7 M12 7v5l4 2',
  routes:'M6 16a3 3 0 1 0 0 6 3 3 0 1 0 0-6 M18 2a3 3 0 1 0 0 6 3 3 0 1 0 0-6 M9 19h8a3.5 3.5 0 0 0 0-7H7a3.5 3.5 0 0 1 0-7h8'
 };
 const vertical=window.matchMedia?.('(min-width: 960px)');
 function select(key){
  for(const tab of tabs){
   const on=tab.dataset.section===key,panel=views[tab.dataset.section];
   if(!on&&!panel.hidden)panel.querySelector('.rc-watch button')?.click();
   panel.hidden=!on;
   if(on)panel.dispatchEvent(new Event('sectionopen'));
   tab.tabIndex=on?0:-1;tab.setAttribute('aria-selected',String(on));
  }
 }
 for(const [key,title] of items){
  const tab=add(rail,'button');tabs.push(tab);tab.type='button';tab.dataset.section=key;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[key]||paths.overview);svg.append(path);
  tab.append(svg,title);
  const pane=views[key]=add(deck,'div',null,'section-pane');
  pane.id=parent.id+'-'+key;tab.id=pane.id+'-tab';
  tab.setAttribute('role','tab');tab.setAttribute('aria-controls',pane.id);
  pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',tab.id);
  tab.onclick=()=>{
   rememberPanel(parent.id,{...history.state?.[parent.id],section:key});
   select(key);
   if(deck.getBoundingClientRect().top<0)deck.scrollIntoView?.({block:'start'});
  };
  tab.onkeydown=e=>{
   const index=tabs.indexOf(tab),delta={ArrowDown:1,ArrowRight:1,ArrowUp:-1,ArrowLeft:-1}[e.key];
   const next=e.key==='Home'?tabs[0]:e.key==='End'?tabs.at(-1):delta?tabs[(index+delta+tabs.length)%tabs.length]:null;
   if(next){e.preventDefault();next.focus();next.click()}
  };
 }
 const orient=()=>rail.setAttribute('aria-orientation',vertical?.matches?'vertical':'horizontal');
 orient();
 if(window.ResizeObserver)new ResizeObserver(orient).observe(rail);
 select(items[0][0]);return {...views,select,deck};
}
window.RCSections=sections;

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
// Reconstruct from this division only. Never use final rankings or the target score.
function scheduleStrength(games){
 const schedules=new Map();
 for(const g of games){
  const lineup=[...g.red,...g.blue];
  if(g.round!==2||g.red.length!==2||g.blue.length!==2||!lineup.every(Boolean)||new Set(lineup).size!==4)continue;
  for(const n of lineup){
   if(!schedules.has(n))schedules.set(n,[]);
   schedules.get(n).push(g);
  }
 }
 const ratings=new Map();
 for(const [n,schedule] of schedules){
  // A team's own matches cannot influence the ratings of its partners or opponents.
  const shared=new Set(schedule),cache=new Map();
  let known=0;
  function rate(other){
   if(!cache.has(other)){
    let count=0,wins=0;
    for(const g of schedules.get(other)){
     if(!g.played||shared.has(g))continue;
     count++;
     const margin=g.red.includes(other)?g.r-g.b:g.b-g.r;
     wins+=margin>0?1:margin===0?0.5:0;
    }
    cache.set(other,{count,value:100*(wins+1)/(count+2)});
   }
   const stat=cache.get(other);
   if(stat.count)known++;
   return stat.value;
  }
  let partners=0,opponents=0;
  for(const g of schedule){
   const red=g.red.includes(n);
   partners+=rate((red?g.red:g.blue).find(t=>t!==n));
   const [a,b]=red?g.blue:g.red;
   opponents+=(rate(a)+rate(b))/2;
  }
  partners/=schedule.length;
  opponents/=schedule.length;
  ratings.set(n,{n,partners,opponents,known,slots:3*schedule.length,games:schedule.length,
   strength:known?opponents-partners:null});
 }
 return ratings;
}
function matchup(g,games){
 const start=Date.parse(g.actual||g.time||g.scheduled);
 const complete=m=>m.red.length===2&&m.blue.length===2&&
  new Set([...m.red,...m.blue].filter(Boolean)).size===4;
 const prior=games.filter(m=>{
  if(m===g||(g.id!=null&&m.id===g.id)||m.round!==2||!m.played||!complete(m))return false;
  if(g.division&&m.division&&g.division!==m.division)return false;
  const time=Date.parse(m.actual||m.time||m.scheduled);
  if(Number.isFinite(start)&&Number.isFinite(time))return time<start;
  return g.round>2||(g.round===2&&m.order<g.order);
 });
 const baseline=prior.reduce((total,m)=>total+m.r+m.b,0)/(2*prior.length||1);
 const teams=[...g.red,...g.blue].map(n=>({n,...api.stats(prior,n)}));
 const model={teams,count:prior.length,baseline,projection:null};
 if(!complete(g)||!prior.length)return model;

 // Ridge regression on alliance scores centered at the division mean.
 // Each observation has two scoring terms and two opponent terms.
 const terms=new Map(),observations=[];
 function term(key){
  if(!terms.has(key))terms.set(key,{value:0,rows:[]});
  return terms.get(key);
 }
 function observe(side,opponents,score){
  const row={target:score-baseline,terms:[...side.map(n=>term('for/'+n)),...opponents.map(n=>term('vs/'+n))]};
  observations.push(row);
  for(const t of row.terms)t.rows.push(row);
 }
 for(const m of prior){
  observe(m.red,m.blue,m.r);
  observe(m.blue,m.red,m.b);
 }
 // Simultaneous updates keep the result independent of alliance ordering.
 const penalty=3;
 for(let i=0;i<80;i++){
  for(const row of observations)row.error=row.target-row.terms.reduce((sum,t)=>sum+t.value,0);
  let change=0;
  for(const t of terms.values()){
   const gradient=t.rows.reduce((sum,row)=>sum+row.error,0)-penalty*t.value;
   const step=gradient/(penalty+4*t.rows.length);
   t.value+=step;
   change=Math.max(change,Math.abs(step));
  }
  if(change<0.0001)break;
 }
 const sum=(side,key)=>side.reduce((a,n)=>a+(terms.get(key+n)?.value??0),0);
 model.attack=[sum(g.red,'for/'),sum(g.blue,'for/')];
 model.opposition=[sum(g.blue,'vs/'),sum(g.red,'vs/')];
 model.projection=model.attack.map((value,i)=>Math.max(0,Math.round(baseline+value+model.opposition[i])));
 return model;
}
function briefingTeam(parent,t,g,names,scouting,profile,home){
 const n=t.n,red=g.red.includes(n);
 const ours=home&&(red?g.red:g.blue).includes(home);
 const role=home===n?'Your team':ours?'Partner':home&&[...g.red,...g.blue].includes(home)?'Opponent':'';
 const row=add(parent,'article',null,'match-team '+(red?'red-side':'blue-side'));
 const photo=add(row,'div',null,'brief-photo');
 photo.textContent='No photo';
 robotPhoto(photo,n,true);
 const info=add(row,'div',null,'brief-info');
 const identity=add(info,'div',null,'brief-identity');
 profileLink(identity,n,'rc-link',()=>{parent.closest('dialog').close();teamLink(n)});
 if(role)add(identity,'span',role);
 const film=add(identity,'a','Match videos');
 film.href='?view=videos&team='+encodeURIComponent(n);
 film.target='_blank';film.rel='noopener';
 film.setAttribute('aria-label','Match videos for '+n+' in new tab');
 if(names.get(n))add(info,'small',names.get(n));
 const stats=add(info,'div',null,'brief-stats');
 for(const [key,value] of [['W-L-T',t.count?t.record:'\u2014'],['Avg for',fmt(t.avg)],['Against',fmt(t.against)],['Margin',fmt(t.margin)]]){
  const cell=add(stats,'div');add(cell,'small',key);add(cell,'strong',value);
 }
 const details=add(row,'details');
 const summary=add(details,'summary','Checking scouting notes...');
 scouting.then(entries=>{
  if(!row.isConnected)return;
  const saved=(entries||[]).filter(e=>String(e.team).trim().toUpperCase()===n);
  const hasProfile=profile&&(profile.notes||profile.robotType||profile.strengths||profile.autonomous||
   profile.autonRoutes?.some(r=>r.name||r.strokes?.length||r.file));
  const records=home===n&&hasProfile?[{...profile,homeProfile:true},...saved]:saved;
  if(!records.length){
   details.replaceWith(Object.assign(document.createElement('small'),{className:'brief-empty',textContent:entries?'No scouting notes on this device':'Scouting unavailable'}));
   return;
  }
  summary.textContent='Scouting & routes ('+records.length+')';
  details.ontoggle=()=>{
   if(!details.open||details.childElementCount>1)return;
   for(const e of records){
    const block=add(details,'section');
    add(block,'strong',e.homeProfile?'My profile':[e.event,e.match,e.scout].filter(Boolean).join(' / ')||'Saved observation');
    const fields=[['Robot',e.robotType],['Strengths',e.strengths],['Autonomous',e.homeProfile?e.autonomous:null],['Notes',e.notes]];
    for(const [label,value] of fields)if(value){
     const p=add(block,'p');add(p,'b',label+'  ');p.append(String(value));
    }
    if(typeof appendScoutRoutes==='function')appendScoutRoutes(block,e);
   }
   if(!entries)add(details,'small','Could not load scouting entries.');
  };
 });
}
const savedPredictions=new WeakMap();
function predictionTracker(panel,ev,names,offline){
 const box=add(panel,'section',null,'rc-panel prediction-log');
 const header=add(box,'div',null,'rc-head');
 add(header,'h3','Prediction accuracy');
 const source=add(header,'select');
 source.setAttribute('aria-label','Forecast source');
 add(source,'option','Saved before play').value='saved';
 add(source,'option','Reconstructed').value='history';
 const note=add(box,'p',null,'hint'),body=add(box,'div');
 const key='robocoach.forecasts.v1.'+ev.id;
 let rows=[],dirty=true,chosen=false,failed=false;
 function draw(){
  if(panel.hidden||!dirty)return;
  dirty=false;
  const saved=source.value==='saved';
  note.textContent=saved?'First forecast saved in this browser for each of the next three scheduled matches per division while the event is open. Only finals count.':'Replayed using earlier qualifiers. Corrections can change these estimates. Choose Saved before play to see forecasts captured in this browser.';
  const scroll=body.querySelector('.rc-scroll')?.scrollTop||0;
  body.replaceChildren();
  if(failed)add(body,'p','Browser storage unavailable. New forecasts could not be saved.');
  const list=[];
  for(const row of rows){
   const {g,games,snapshot}=row;
   if(!saved&&!g.played)continue;
   const pair=saved?snapshot?.pair:matchup(g,games).projection;
   if(!pair)continue;
   const [r,b]=pair;
   const hit=g.played?Math.sign(r-b)===Math.sign(g.r-g.b):null;
   const error=g.played?(Math.abs(r-g.r)+Math.abs(b-g.b))/2:null;
   list.push({...row,r,b,hit,error});
  }
  const finals=list.filter(x=>x.g.played),hits=finals.filter(x=>x.hit).length;
  const count=finals.length;
  if(count){
   cards(body,{'Correct outcomes':hits+' / '+count,'Accuracy':fmt(100*hits/count)+'%','Avg error per alliance':fmt(finals.reduce((sum,x)=>sum+x.error,0)/count)+' pts','Exact scores':finals.filter(x=>!x.error).length});
   add(body,'p','Outcomes include red wins, blue wins and ties. Error averages the absolute difference for each alliance. Scores show red first.','hint');
  }else add(body,'p',saved?'No saved forecasts have a final score yet.':'No completed matches with enough earlier results yet.');
  if(!list.length){
   if(saved)add(body,'p','Keep the event open before matches begin. A forecast needs a start time, four teams and an earlier qualifier. Choose Reconstructed for past results.');
   return;
  }
  table(body,['Match',saved?'Saved locally':'Division','Forecast','Final','Outcome','Avg error'],list.map(({g,division,snapshot,r,b,hit,error})=>[
   g.name,saved?new Date(snapshot.at).toLocaleString():division,r+' - '+b,g.played?g.r+' - '+g.b:'Pending',
   hit==null?'Pending':hit?'Correct':'Miss',error==null?'-':fmt(error)
  ]));
  body.querySelectorAll('tbody tr').forEach((tr,i)=>{
   const {g,games,division}=list[i],cell=tr.cells[0];
   cell.replaceChildren();
   add(cell,'button',g.name,'rc-link').onclick=()=>matchDetails(g,games,division,names);
   if(saved)add(cell,'small',division).style.display='block';
  });
  body.querySelector('.rc-scroll').scrollTop=scroll;
 }
 source.onchange=()=>{chosen=true;dirty=true;draw()};
 panel.addEventListener('sectionopen',draw);
 return groups=>{
  let records={};
  failed=false;
  try{
   records=JSON.parse(localStorage.getItem(key)||'{}');
   if(!records||typeof records!=='object'||Array.isArray(records))throw Error();
  }catch{failed=true;records={}}
  rows=[];
  const pending=[];
  groups.forEach(([division,games,,missing],index)=>{
   let remaining=3;
   for(const g of [...games].sort(scheduleOrder)){
    const row={g,games,division};
    rows.push(row);
    if(g.id==null)continue;
    const id=JSON.stringify([ev.divisions[index].id,g.id,[...g.red].sort(),[...g.blue].sort()]);
    const prior=records[id],start=Date.parse(g.scheduled),actual=Date.parse(g.actual);
    savedPredictions.delete(g);
    if(prior){
     if(Number.isFinite(prior.at)&&prior.at<start&&(!g.actual||prior.at<actual)&&
        Array.isArray(prior.pair)&&prior.pair.length===2&&prior.pair.every(Number.isFinite)){
      row.snapshot=prior;savedPredictions.set(g,prior);
     }
    }
    if(offline||missing||failed||g.played||g.actual||!(start>Date.now())||remaining<=0)continue;
    remaining--;
    if(prior)continue;
    const pair=matchup(g,games).projection,at=Date.now();
    if(!pair||at>=start)continue;
    records[id]={at,pair};
    pending.push([row,records[id]]);
   }
  });
  if(pending.length){
   try{
    localStorage.setItem(key,JSON.stringify(records));
    for(const [row,snapshot] of pending){
     row.snapshot=snapshot;savedPredictions.set(row.g,snapshot);
    }
   }catch{failed=true}
  }
  if(!chosen)source.value=rows.some(r=>r.snapshot)||!rows.some(r=>r.g.played)?'saved':'history';
  dirty=true;draw();
 };
}
function matchDetails(g,games,division,names){
 const model=matchup(g,games),pred=model.projection;
 const dlg=add(document.body,'dialog',null,'match-detail');
 dlg.setAttribute('aria-label',g.name+' match details');
 dlg.onclose=()=>dlg.remove();
 const head=add(dlg,'div',null,'rc-head');
 const title=add(head,'div');
 add(title,'small',division+' · '+(g.played?'Final':g.actual?'Started':'Upcoming'));
 add(title,'h2',[g.name,g.field].filter(Boolean).join(' / '));
 const close=add(head,'button','×');close.setAttribute('aria-label','Close match details');close.onclick=()=>dlg.close();
 if(Number.isFinite(Date.parse(g.time)))add(dlg,'small',(g.actual?'Started ':'Scheduled ')+new Date(g.time).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}));
 const grid=add(dlg,'div',null,'match-score');
 function line(left,label,right,cls){
  const row=add(grid,'div',null,cls);add(row,'strong',left);add(row,'span',label);add(row,'strong',right);
 }
 line(g.red.join(' + ')||'TBD','vs',g.blue.join(' + ')||'TBD','match-sides');
 if(g.played)line(g.r,'Final score',g.b,'match-final');
 const saved=savedPredictions.get(g);
 if(saved)line(saved.pair[0],'Saved before play',saved.pair[1],'match-saved');
 line(pred?.[0]??'—',saved?(g.played?'Reconstructed':'Current projection'):'Projected score',pred?.[1]??'—','match-prediction');
 const margin=(a,b)=>a===b?'Even':(a>b?'Red':'Blue')+' by '+Math.abs(a-b);
 if(pred){
  const signed=v=>(v>=0.05?'+':'')+fmt(Math.abs(v)<0.05?0:v);
  const adjustment=(values,label)=>line(signed(values[0]),label,signed(values[1]),'match-adjustment');
  adjustment(model.attack,'Scoring effect');
  adjustment(model.opposition,'Opponent effect');
  const rail=add(grid,'div',null,'match-rail');
  add(rail,'i').style.width=(100*pred[0]/(pred[0]+pred[1]||1))+'%';
  rail.title='Projected share of total points';
  if(model.teams.some(t=>t.count<3))add(grid,'small','Limited data | At least one team has fewer than three earlier matches.');
  add(grid,'p','Projection · '+margin(...pred)+(g.played?'   /   Result · '+margin(g.r,g.b):''));
 }
 add(dlg,'h3','Pre-match briefing');
 const coverage=model.teams.filter(t=>t.count).length;
 if(g.played&&pred)add(dlg,'small','Projection reconstructed from earlier results');
 add(dlg,'p',model.count?model.count+(model.count===1?' earlier qualifier · ':' earlier qualifiers · ')+fmt(model.baseline)+' pts per alliance · '+coverage+' of '+model.teams.length+' teams with results':'No earlier qualification results. Neither alliance has an established edge.');
 const scouting=typeof read==='function'?read('scouting','getAll').catch(()=>null):Promise.resolve([]);
 let profile;
 try{profile=JSON.parse(localStorage.getItem('robocoach.profile'))}catch{}
 const home=homeNumber();
 const lineup=add(dlg,'div',null,'brief-lineup');
 for(const color of ['red','blue']){
  const group=add(lineup,'section',null,'brief-'+color);
  add(group,'h3',color==='red'?'Red alliance':'Blue alliance');
  for(const t of model.teams.filter(t=>g[color].includes(t.n)))briefingTeam(group,t,g,names,scouting,profile,home);
  if(!g[color].length)add(group,'p','Lineup pending');
 }
 const note=add(dlg,'details');note.open=!pred||coverage<4;
 add(note,'summary',g.played?'How this projection was reconstructed':'How the projection works');
 add(note,'p','Start with the division average per alliance. Add the scoring effect of the two teammates and the opponent effect of the two teams facing them. A negative opponent effect lowers the forecast. Scores are rounded and cannot fall below zero.');
 add(note,'p','RoboCoach fits all four contributions together using earlier completed qualifiers with full lineups in this division. It uses start times, then scheduled times or match order when needed. Regularization pulls uncertain contributions toward zero. Unseen teams start at zero adjustment. These estimates do not measure individual robot points.');
 if(g.played)add(note,'p','Recalculated from available records. Corrections to earlier matches can change this estimate.');
 dlg.showModal();
}
async function localStandings(id){
 const scores=new Map();
 for(const r of await api.pages('events/'+id+'/skills')){
  const n=r.team?.name?.toUpperCase();
  if(!n||!['driver','programming'].includes(r.type)||!Number.isFinite(r.score)||r.score<0)continue;
  const s=scores.get(n)||{rank:r.rank,grade:({HS:'High School',MS:'Middle School'})[r.team.code]};
  const key=r.type==='driver'?'driving':'programming';
  if(r.attempts!==0)s[key]=Math.max(s[key]??0,r.score);
  s[key+'Runs']=r.attempts;
  if(s.driving!=null||s.programming!=null)s.score=(s.driving??0)+(s.programming??0);
  scores.set(n,s);
 }
 return scores;
}
function eventSkills(panel,teams,id,snapshot){
 const box=add(panel,'section',null,'rc-panel');
 const title=add(box,'h3','Event Skills'),note=add(box,'p');
 const tools=add(box,'div',null,'rc-actions');
 function choice(label,options){
  const select=add(tools,'select');select.setAttribute('aria-label',label);
  for(const name of options)add(select,'option',name);
  return select;
 }
 const source=choice('Skills standings',['Event Skills','World Skills']);
 const search=add(tools,'input');search.type='search';search.placeholder='Team number or name';search.setAttribute('aria-label','Search Skills teams');
 const sort=choice('Sort Skills by',['Highest total','Highest driver','Highest autonomous']);
 const grade=choice('Skills grade',['All grades','High School','Middle School']);
 const refresh=add(tools,'button','Refresh');
 const info=add(box,'p');info.setAttribute('role','status');
 const list=add(box,'div');
 let run=0;
 if(snapshot){source.disabled=true;refresh.hidden=true}
 async function load(background){
  const token=++run,local=source.selectedIndex===0;
  title.textContent=source.value;
  note.textContent=local?'Results posted for this competition. Total combines the best Driver and Autonomous scores. Updates may take a few minutes.':'2026–27 season scores for registered teams. World rank is within grade. Scores may come from other events or later dates.';
  refresh.disabled=true;
  if(background!==true){
  list.replaceChildren();info.textContent='Loading...';
  search.oninput=sort.onchange=grade.onchange=null;
  }
  try{
   if(snapshot&&!snapshot.skills){info.textContent="Skills were unavailable when saved.";return}
   const scores=snapshot?new Map(snapshot.skills):local?await localStandings(id):await api.skills();
   if(token!==run)return;
   const roster=new Map((teams||[]).filter(t=>t.number).map(t=>[t.number.toUpperCase(),t]));
   if(local)for(const n of scores.keys())if(!roster.has(n))roster.set(n,{});
   const rows=Array.from(roster,([n,t])=>{
    const s=scores.get(n);
    return {...s,n,name:t.team_name||s?.name||'',grade:s?.grade||t.grade};
   });
   if(local&&!scores.size){list.replaceChildren();info.textContent='No Skills results posted for this event yet.';return}
   function draw(){
    const key=['score','driving','programming'][sort.selectedIndex];
    const q=simplify(search.value);
    const shown=rows.filter(t=>(!grade.selectedIndex||grade.value===t.grade)&&simplify(t.n+' '+t.name).includes(q))
     .sort((a,b)=>(b[key]??-1)-(a[key]??-1)||(b.score??-1)-(a.score??-1)||(a.rank??Infinity)-(b.rank??Infinity)||a.n.localeCompare(b.n,'en',{numeric:true}));
    info.textContent=shown.filter(t=>t.score!=null).length+' of '+shown.length+' teams with scores · — means unavailable'+(scores.partial?' · Some grades unavailable':'');
    list.replaceChildren();
    if(!shown.length){add(list,'p','No teams match these filters.');return}
    table(list,['Team','Grade','Total','Driver','Autonomous',local?'Event rank':'World rank'],shown.map(t=>[t.n,t.grade,t.score,t.driving,t.programming,t.rank]));
    list.querySelectorAll('tbody tr').forEach((row,i)=>{
     const t=shown[i],cell=row.cells[0];cell.replaceChildren();
     profileLink(cell,t.n);
     if(t.name)add(cell,'small',t.name);
     if(local)[t.drivingRuns,t.programmingRuns].forEach((v,j)=>{
      if(v!=null)add(row.cells[j+3],'small',v+(v===1?' run':' runs'));
     });
     row.cells[sort.selectedIndex+2].style.color='#ffbd62';
    });
   }
   search.oninput=sort.onchange=grade.onchange=draw;draw();
  }catch{
   if(token===run)info.textContent=background===true?'Update failed. Showing previous results.':source.value+' unavailable. Try refreshing in a minute.';
  }finally{if(token===run)refresh.disabled=false}
 }
 refresh.onclick=source.onchange=load;
 panel.addEventListener('sectionopen',load);
 return ()=>{if(!panel.hidden&&!source.selectedIndex&&!refresh.disabled)load(true)};
}

function homeNumber(){
 try{return JSON.parse(localStorage.getItem('robocoach.profile')||'{}').team?.trim().toUpperCase()||''}catch{return ''}
}
const roundOrder=[2,7,6,3,4,5];
function scheduleOrder(a,b){
 return roundOrder.indexOf(a.round)-roundOrder.indexOf(b.round)||
  Date.parse(a.scheduled||a.time)-Date.parse(b.scheduled||b.time)||
  a.order-b.order||a.instance-b.instance||a.id-b.id;
}
function fieldTime(g){
 const date=new Date(g.scheduled||g.time);
 return [g.field,isNaN(date)?'':date.toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'})].filter(Boolean).join(' / ');
}
let deskTimer,refreshDesk,refreshSchedules;
$('compView').addEventListener('click',()=>{refreshDesk?.();refreshSchedules?.()});
function teamDashboard(parent,ev,groups,names){
 const box=add(parent,'section',null,'match-desk');
 box.setAttribute('aria-label','Competition dashboard');
 function render(){
  clearInterval(deskTimer);
  box.replaceChildren();
  const team=homeNumber();
  const head=add(box,'div',null,'desk-head');
  add(head,'strong',team?team+'   /   My matches':'My matches');
  const edit=add(head,'button',team?'Edit team':'Set home team','rc-link');
  edit.onclick=()=>{$('profileView').click();$('profileForm').elements.team.focus()};
  if(!team){
   add(box,'span','Save your team number in Profile to see your next match, rank and results here.');
   return;
  }
  const list=[];
  for(const [division,games,ranks] of groups){
   for(const g of games){
    const red=g.red.includes(team);
    if(red||g.blue.includes(team))list.push({g,division,games,ranks,red});
   }
  }
  const missing=groups.some(group=>group[3]);
  if(!list.length){
   add(box,'span',missing?'Some divisions are unavailable. Check again later.':
    names.size&&!names.has(team)?team+' is missing from the posted roster.':
    'Waiting for a schedule that includes '+team+'.');
   return;
  }
  list.sort((a,b)=>scheduleOrder(a.g,b.g));
  const results=list.filter(m=>m.g.played);
  const next=list.find(m=>!m.g.played);
  const current=next||results.at(-1);
  const {g,division,ranks,red}=current;
  const rank=ranks.get(team)?.rank;
  const record=api.stats(current.games.filter(m=>m.round===2),team).record;
  add(head,'span',[division,rank?'Rank #'+rank:'Unranked',record+' qual.'].filter(Boolean).join('  /  '));
  const body=add(box,'div',null,'desk-body');
  const when=add(body,'div');
  function open(m){matchDetails(m.g,m.games,m.division,names)}
  if(next){
   add(when,'small',g.actual?'RESULT PENDING':'UP NEXT');
   const link=add(when,'button',g.name,'desk-match');
   link.onclick=()=>open(next);
   if(g.field)add(when,'strong',g.field);
   const start=Date.parse(g.time);
   const line=add(when,'span');
   const tick=()=>{
    if(!box.isConnected){clearInterval(deskTimer);return}
    const secs=Math.ceil((start-Date.now())/1000);
    if(!Number.isFinite(start)){line.textContent='Time pending';return}
    const date=new Date(start).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
    const countdown=[Math.floor(secs/3600),Math.floor(secs/60)%60,secs%60].map(v=>String(v).padStart(2,'0')).join(':');
    line.textContent=g.actual?'Started '+date:date+(secs>0?'   /   in '+countdown:'   /   Check field status');
   };
   tick();
   if(!g.actual&&start>Date.now())deskTimer=setInterval(tick,1000);
   function side(label,numbers,color){
    const block=add(body,'div',null,'desk-'+color);
    add(block,'small',label);
    if(!numbers.length)add(block,'strong','TBD');
    for(const n of numbers){
     const a=profileLink(block,n,'desk-team');
     a.title=names.get(n)||n;
     if(names.get(n))add(a,'span',names.get(n));
    }
   }
   side((red?'RED':'BLUE')+' PARTNER',(red?g.red:g.blue).filter(n=>n!==team),red?'red':'blue');
   side('OPPONENTS',red?g.blue:g.red,red?'blue':'red');
  }else add(when,'strong','No further matches posted');
  if(results.length){
   const past=add(box,'div',null,'desk-past');
   add(past,'small','RECENT / OUR SCORE FIRST');
   for(const m of results.slice(-3).reverse()){
    const own=m.red?m.g.r:m.g.b,other=m.red?m.g.b:m.g.r;
    const result=own===other?'T':own>other?'W':'L';
    add(past,'button',m.g.name+'   '+result+' '+own+'-'+other).onclick=()=>open(m);
   }
  }
  if(missing)add(box,'span','Some divisions are unavailable.');
 }
 render();
 refreshDesk=()=>{if(box.isConnected)render()};
}
function eliminationPanel(panel,ev,groups,names){
 const rounds=[[7,32],[6,16],[3,8],[4,4],[5,2]];
 const labels={32:'Round of 32',16:'Round of 16',8:'Quarterfinals',4:'Semifinals',2:'Final'};
 const top=add(panel,'div',null,'rc-head');
 const select=add(top,'select');
 select.setAttribute('aria-label','Bracket division');
 groups.forEach(([name],i)=>add(select,'option',name).value=i);
 select.hidden=groups.length<2;
 const status=add(top,'small');
 const body=add(panel,'div');
 const alliance=a=>a.slice().sort().join('/');
 function render(games){
  const [name]=groups[select.selectedIndex];
  body.replaceChildren();
  const stages=rounds.map(([round,size])=>{
   const slots=new Map();
   for(const g of games.filter(m=>m.round===round)){
    const slot=Number(g.instance)||Number(g.name?.match(/#(\d+)/)?.[1])||1;
    if(!slots.has(slot))slots.set(slot,[]);
    slots.get(slot).push(g);
   }
   return {size,slots};
  });
  const first=stages.findIndex(s=>s.slots.size);
  if(first<0){
   add(body,'p','The bracket will appear when elimination matches are posted.','hint');
   return;
  }
  const tree=stages.slice(first);
  add(body,'p','Select a match for stats. Check marks show game wins. Projections use earlier qualifiers.','hint');
  const rail=add(body,'div',null,'bracket-rail');
  rail.tabIndex=0;
  rail.setAttribute('role','region');rail.setAttribute('aria-label',name+' elimination bracket');
  // A later-round slot already spans twice as many rows as its feeders.
  const height=Math.max(92,...tree.flatMap((s,col)=>[...s.slots.values()].map(series=>
   Math.ceil((series.length*90+8)/2**col))));
  const winning=new Map();
  tree.forEach(({size,slots},col)=>{
   const stage=add(rail,'section',null,'bracket-round');
   add(stage,'h3',labels[size]);
   for(let i=1;i<=size/2;i++){
    const slot=add(stage,'div',null,'bracket-slot');
    slot.style.height=height*2**col+'px';
    const series=slots.get(i);
    const after=tree[col+1]?.slots.get(Math.ceil(i/2))?.[0];
    if(!series){
     const sibling=slots.get(i%2?i+1:i-1);
     const known=sibling?.flatMap(g=>[alliance(g.red),alliance(g.blue)]);
     const sides=after?[after.red,after.blue].filter(a=>a.length&&known?.includes(alliance(a))):[];
     const bye=col===0&&sides.length===1?[after.red,after.blue].find(a=>a.length&&a!==sides[0]):null;
     add(slot,'span',bye?bye.join(' + ')+'  /  Bye':'Awaiting matchup','bracket-empty');
     continue;
    }
    const card=add(slot,'div',null,'bracket-series');
    series.sort((a,b)=>a.order-b.order);
    for(const g of series){
     const btn=add(card,'button',null,'bracket-game');
     btn.type='button';
     btn.onclick=()=>matchDetails(g,games,name,names);
     const info=add(btn,'span',null,'bracket-label');
     add(info,'span',g.name);
     const prediction=g.played?null:matchup(g,games).projection;
     add(info,'span',g.played?'Final':g.actual?'Started':prediction?'Projected':'Upcoming');
     for(const [j,color] of ['red','blue'].entries()){
      const line=add(btn,'span',null,'bracket-side '+color);
      const score=g.played?[g.r,g.b][j]:prediction?.[j];
      const win=g.played&&(j?g.b>g.r:g.r>g.b);
      add(line,'span',g[color].join(' + ')||'TBD');
      if(win)add(line,'span','\u2713','bracket-win');
      add(line,'b',score??'\u2014');
      if(size===2&&win)winning.set(alliance(g[color]),(winning.get(alliance(g[color]))||0)+1);
     }
    }
   }
  });
  if(winning.size){
   const sorted=[...winning].sort((a,b)=>b[1]-a[1]);
   if(sorted[0][1]>(sorted[1]?.[1]||0)){
    const lead=add(top,'strong','Final leader  '+sorted[0][0].split('/').join(' + '),'bracket-leader');
    lead.title='By posted final game wins';
   }
  }
 }
 function draw(games,message){
  const left=body.firstElementChild?.nextElementSibling?.scrollLeft||0;
  top.querySelector('.bracket-leader')?.remove();
  render(games);
  const rail=body.querySelector('.bracket-rail');
  if(rail)rail.scrollLeft=left;
  status.textContent=message;
 }
 function choose(){
  if(!groups.length){status.textContent='Waiting for divisions.';return}
    const group=groups[select.selectedIndex];
  draw(group[1],group[3]?'Schedule unavailable. Retrying shortly.':'');
 }
 select.onchange=choose;
 choose();
}
function eventSnapshot(parent,teams,groups,played,names){
 const grid=add(parent,'div',null,'event-snapshot');
 const summary=add(grid,'section',null,'rc-panel');
 add(summary,'h3','Scoring trends');
 if(played.length){
  const red=played.filter(g=>g.r>g.b).length,blue=played.filter(g=>g.b>g.r).length;
  const avg=fn=>fmt(played.reduce((s,g)=>s+fn(g),0)/played.length);
  add(summary,'p',avg(g=>(g.r+g.b)/2)+' pts per alliance · '+avg(g=>Math.abs(g.r-g.b))+' average margin');
  const rail=add(summary,'div',null,'match-rail');
  for(const num of [red,played.length-red-blue,blue])add(rail,'i').style.width=100*num/played.length+'%';
  add(summary,'p',red+' red wins · '+(played.length-red-blue)+' ties · '+blue+' blue wins');
 }else add(summary,'p','Scoring trends appear after the first result.');
 const rows=groups.flatMap(([division,games])=>games.map(g=>({division,games,g})));
 const gap=x=>Math.abs(x.g.r-x.g.b);
 const next=rows.filter(x=>!x.g.played).sort((a,b)=>Date.parse(a.g.time)-Date.parse(b.g.time))[0];
 const closest=rows.filter(x=>x.g.played).sort((a,b)=>gap(a)-gap(b))[0];
 for(const item of [next,closest]){
  if(!item)continue;
  const {g,games,division}=item;
  const button=add(summary,'button',null,'match-feature');
  add(button,'span',(item===next?'Next unscored':'Closest finish')+' · '+g.name);
  add(button,'strong',g.played?g.r+' – '+g.b+' ›':'Preview ›');
  button.onclick=()=>matchDetails(g,games,division,names);
 }
 const field=add(grid,'section',null,'rc-panel');
 add(field,'h3','Where teams are from');
 const areas=new Map();
 for(const t of teams||[]){
  const region=[t.location?.region,t.location?.country].filter(Boolean).join(', ');
  if(region)areas.set(region,(areas.get(region)||0)+1);
 }
 const sorted=[...areas].sort((a,b)=>b[1]-a[1]);
 const total=sorted.reduce((sum,x)=>sum+x[1],0);
 add(field,'p',total?areas.size+(areas.size===1?' reported area · ':' reported areas · ')+total+' of '+teams.length+' teams with location data':'No team locations reported yet.');
 for(const [label,n] of sorted.slice(0,5)){
  const row=add(field,'div',null,'region-row');
  add(row,'span',label);add(row,'strong',n);
  add(add(row,'div'),'i').style.width=100*n/total+'%';
 }
}

function eventInfo(ev,code,board){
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
// Five neutral matches temper short records. Missing data never counts as a loss.
function roboScore(p,percentile){
 if(!p?.count)return null;
 let wins=0,shares=0;
 for(const {own,opp} of p.rows){
  wins+=own>opp?1:own===opp?0.5:0;
  shares+=own+opp?own/(own+opp):0.5;
 }
 const smooth=sum=>100*(sum+2.5)/(p.count+5);
 const results=smooth(wins),points=smooth(shares);
 const total=Math.round((35*results+25*points+40*(percentile??0))/(percentile==null?60:100));
 return {total,results,points,percentile,provisional:p.count<5||percentile==null||!!p.historyMissing};
}
function scoreDetails(panel,p,s){
 const rating=roboScore(p,s?.percentile);
 if(!rating)return;
 const box=add(panel,'details',null,'score-details');
 add(box,'summary','RoboScore '+rating.total+' / 100'+(rating.provisional?' | Provisional':'')+' | '+p.count+(p.count===1?' match':' matches'));
 const skills=rating.percentile!=null;
 for(const [label,value,weight] of [['World Skills',rating.percentile,40],['Results',rating.results,skills?35:58.3],['Point share',rating.points,skills?25:41.7]]){
  const row=add(box,'div');
  add(row,'span',label);
  const meter=add(row,'meter');meter.max=100;meter.value=value??0;meter.setAttribute('aria-label',label);
  add(row,'span',value==null?'Unavailable':fmt(value)+' / 100');
  add(row,'small',value==null?'Excluded':weight+'% weight');
 }
 add(box,'p',scoreMethod,'hint');
 if(!skills)add(box,'p','No comparable Skills rank. Match results and point share use the full weight.','hint');
 if(p.historyMissing)add(box,'p','Some match history is missing.','hint');
}
const scoreMethod='Unofficial season rating. World Skills compares teams in the same grade. Each played non-practice match counts equally. Ties count as half a win. Point share is your alliance score divided by both scores combined. Five neutral matches pull both match measures toward 50. Partners and opponents affect the rating.';
function partnerRatings(tabs,ev,code,getGroups){
 let observations,request=0;
 const eventKeys=new Set([code,ev.name].filter(Boolean).map(simplify));
 const teamOf=t=>String(t||'').trim().toUpperCase();
 function paint(details){
  const n=details.dataset.partner,home=homeNumber();
  details.replaceChildren();
  if(home===n){
   details.open=false;
   add(details,'summary','Your team');
   add(details,'p','Your profile team is '+home+'.');
   return;
  }
  const rated=(observations||[]).filter(e=>{
   const score=Number(scoutRating(e,'compatibility'));
   return teamOf(e.team)===n&&score>=1&&score<=10;
  });
  const local=rated.filter(e=>eventKeys.has(simplify(e.event)));
  const sample=local.length?local:rated;
  const source=local.length?'this event':'all scouting';
  const score=sample.length?average(sample,'compatibility'):null;
  const summary=add(details,'summary');
  add(summary,'strong',score!=null?'Compatibility '+fmt(score)+'/10':
   observations===undefined?'Checking scouting...':observations===null?'Scouting unavailable':'Compatibility unrated');
  if(sample.length)add(summary,'span',sample.length+(sample.length===1?' rating':' ratings')+' / '+source);
  const groups=getGroups();
  if(home){
   const paired=groups.flatMap(group=>group[1]).filter(g=>g.played&&g.round!==1&&
    [g.red,g.blue].some(side=>side.includes(n)&&side.includes(home)));
   const record=api.stats(paired,home);
   add(summary,'span',record.count?record.record+' with '+home:'No shared results with '+home);
   if(record.count)add(details,'p','Together at this event: '+record.record+' W-L-T, '+fmt(record.margin)+' average margin over '+record.count+(record.count===1?' match.':' matches.'));
   if(groups.some(group=>group[3]))add(details,'p','Some division results are unavailable.');
  }else add(details,'p','Set your team in Profile to see results together at this event.');
  if(sample.length){
   add(details,'p',local.length?'Average of compatibility ratings for this event.':'No ratings matched this event. Showing all saved compatibility ratings for this team.');
   for(const e of sample){
    const line=add(details,'div',null,'fit-entry');
    add(line,'strong',scoutRating(e,'compatibility')+'/10');
    add(line,'span',[e.event||'No event',e.match,e.scout].filter(Boolean).join(' / '));
    if(e.notes)add(line,'small',e.notes);
   }
  }else if(observations)add(details,'p','Rate this team in Scouting to add a compatibility score.');
  add(details,'button','Open Scouting','rc-link').onclick=()=>{
   $('scoutView').click();
   if(!scout.value.trim()&&!$('scoutForm').elements.notes.value.trim()){
    scout.value=n;scout.dispatchEvent(new Event('input',{bubbles:true}));
   }
  };
 }
 function refresh(){
  if(tabs.picks.isConnected&&!tabs.picks.hidden)tabs.picks.querySelectorAll('[data-partner]').forEach(paint);
 }
 async function load(){
  if(tabs.picks.hidden||!tabs.picks.isConnected)return;
  const id=++request;
  let entries;
  try{entries=await read('scouting','getAll')}catch{entries=null}
  if(id!==request)return;
  observations=entries;refresh();
 }
 tabs.picks.addEventListener('sectionopen',load);
 const onReturn=()=>{if(!tabs.picks.isConnected)$('compView').removeEventListener('click',onReturn);else load()};
 $('compView').addEventListener('click',onReturn);
 return {refresh,attach(row,n){
  const details=add(row,'details',null,'partner-fit');
  details.dataset.partner=n;
  paint(details);
 }};
}
function pickList(tabs,code,names,partners){
 const key='robocoach.picks.v1.'+code;
 const box=add(tabs.picks,'section',null,'rc-panel pick-list');
 const head=add(box,'div',null,'rc-head');
 const title=add(head,'h3','Alliance pick list');
 const actions=add(head,'div',null,'rc-actions');
 const compare=add(actions,'button','Compare available');
 const browse=add(actions,'button','Add teams');
 browse.onclick=()=>$('compBoard-teams-tab').click();
 const status=add(box,'p',null,'hint');status.setAttribute('role','status');
 const guide=add(box,'p','Use the arrows to rank teams. Select Available to mark a team taken and skip it in comparisons.','hint');
 const list=add(box,'ol');
 let picks=[],writable=true;
 try{
  const data=JSON.parse(localStorage.getItem(key)||'[]');
  if(!Array.isArray(data)||!data.every(t=>typeof t?.number==='string'&&typeof t.note==='string'))throw Error();
  picks=data;
 }catch{writable=false}
 function save(){
  try{
   if(!writable)throw Error();
   localStorage.setItem(key,JSON.stringify(picks));
   status.textContent='Saved in this browser for '+code+'.';return true;
  }catch{status.textContent='Changes are only in memory. Browser storage unavailable.'}
 }
 function paint(b){
  const selected=picks.some(t=>t.number===b.dataset.pick);
  b.textContent=selected?'On list':'+ Pick';
  b.setAttribute('aria-label',(selected?'View pick list for ':'Add to pick list ')+b.dataset.pick);
 }
 function draw(){
  guide.hidden=!picks.length;
  const available=picks.filter(t=>!t.taken);
  title.textContent='Alliance pick list ('+available.length+' available)';
  compare.hidden=available.length<2;
  compare.textContent=available.length>8?'Compare top 8':'Compare available';
  compare.onclick=()=>{$('teamsView').click();openTeams(available.slice(0,8).map(t=>t.number))};
  for(const b of tabs.teams.querySelectorAll('[data-pick]'))paint(b);
  list.replaceChildren();
  if(!picks.length){
   add(list,'li','Choose + Pick in Registered teams to rank potential partners here.','hint');
   return;
  }
  picks.forEach((item,i)=>{
   const n=item.number;
   const row=add(list,'li',null,'pick-row');
   row.classList.toggle('is-taken',!!item.taken);
   add(row,'strong',String(i+1));
   const team=add(row,'div',null,'pick-team');profileLink(team,n);
   add(team,'small',names.get(n)||'');
   const note=add(row,'input');note.placeholder='Strategy notes';note.value=item.note;
   note.setAttribute('aria-label','Notes for '+n);
   note.oninput=()=>{item.note=note.value;save()};
   const controls=add(row,'div',null,'pick-controls');
   function move(delta){
    const target=i+delta;
    if(!picks[target])return;
    picks.splice(target,0,...picks.splice(i,1));
    save();draw();
    const buttons=list.children[target].querySelectorAll('.pick-controls button');
    const next=buttons[delta<0?0:1];
    (next.disabled?buttons[delta<0?1:0]:next).focus();
   }
   for(const delta of [-1,1]){
    const b=add(controls,'button',delta<0?'\u2191':'\u2193');
    b.setAttribute('aria-label','Move '+n+(delta<0?' up':' down'));
    b.disabled=!picks[i+delta];b.onclick=()=>move(delta);
   }
   const taken=add(controls,'button',item.taken?'Taken':'Available');
   taken.setAttribute('aria-pressed',String(!!item.taken));
   taken.title=item.taken?'Mark available':'Mark taken';
   taken.onclick=()=>{item.taken=!item.taken;save();draw();list.children[i].querySelector('.pick-controls [aria-pressed]').focus()};
   partners.attach(row,n);
   const remove=add(controls,'button','\u00d7');remove.setAttribute('aria-label','Remove '+n);
   remove.onclick=()=>{
    if(item.note&&!confirm('Remove '+n+' and its pick list note?'))return;
    picks.splice(i,1);save();draw();
   };
  });
 }
 status.textContent=writable?'This list stays in this browser for '+code+'.':'Saved list unavailable. Changes will only last until you leave.';
 draw();
 return (parent,n)=>{
  const b=add(parent,'button',null,'pick-add');b.dataset.pick=n;paint(b);
  b.onclick=()=>{
   if(picks.some(t=>t.number===n)){$('compBoard-picks-tab').click();return}
   picks.push({number:n,note:'',taken:false});const saved=save();draw();
   if(!saved)$('compBoard-picks-tab').click();
  };
 };
}
function rosterPanel(teams,numbers,board,addPick,offline){
 const wrap=add(board,'section',null,'rc-panel event-roster');
 const head=add(wrap,'div',null,'rc-head');
 add(head,'h3','Registered teams');
 if(!teams){add(wrap,'p','Registration list unavailable. Check the official event page.');return}
 const list=[...new Map(teams.filter(t=>t.number).map(t=>[t.number.toUpperCase(),{...t,number:t.number.toUpperCase(),location:place(t)}])).values()];
 if(!list.length){add(wrap,'p','No registrations are currently listed.');return}
 const input=add(head,'input');input.type='search';input.placeholder='Number, team, school or city';input.setAttribute('aria-label','Search registered teams');input.value=numbers.join(', ');
 const tools=add(wrap,'div',null,'rank-tools');
 const label=add(tools,'label','Sort by ');
 const select=add(label,'select');
 const options={score:'RoboScore',number:'Team number',team_name:'Team name',organization:'Organization',location:'Location',win:'Win rate',margin:'Avg margin',avg:'Avg points',count:'Matches',skills:'World Skills points',driving:'Driver Skills',programming:'Autonomous Skills'};
 const text=['number','team_name','organization','location'];
 for(const [k,v] of Object.entries(options))add(select,'option',v).value=k;
 const direction=add(tools,'button','↓ Highest first');
 let desc=true,page=0;
 const report=add(tools,'div',null,'roster-report');report.setAttribute('role','status');
 const info=add(wrap,'details');add(info,'summary','How RoboScore works');
 add(info,'p','RoboScore 2.0 uses 40% World Skills percentile, 35% results and 25% point share. '+scoreMethod);
 add(info,'p','Provisional means fewer than five matches, incomplete history or no comparable Skills rank. Without Skills the remaining weights scale proportionally. Teams without results stay unranked. Open a team to see its breakdown.');
 const status=add(wrap,'small',null,'rank-status');
 const body=add(wrap,'div',null,'rank-body');
 const foot=add(wrap,'div',null,'rank-pages');
 const prev=add(foot,'button','Previous'),counter=add(foot,'span'),next=add(foot,'button','Next');
 const compare=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
 function show(){
  const terms=input.value.trim().split(/[,;]+/).map(simplify).filter(Boolean);
  report.replaceChildren();body.replaceChildren();
  const exact=terms.map(q=>list.find(t=>simplify(t.number)===q));
  const shown=terms.length?list.filter(t=>exact.includes(t)||terms.some((q,i)=>!exact[i]&&simplify([t.number,t.team_name,t.organization,t.location].join(' ')).includes(q))):list.slice();
  terms.forEach((q,i)=>{
   if(exact[i])add(report,'strong',exact[i].number+' · Registered','confirmed');
   else if(/^\d+[a-z]+$/.test(q))add(report,'span',q.toUpperCase()+' · Not on the current list');
  });
  add(report,'span',shown.length+' of '+list.length+' teams');
  if(input.value)add(report,'button','Show all').onclick=()=>{input.value='';page=0;show();input.focus()};
  const k=select.value,alpha=text.includes(k);
  direction.textContent=alpha?(desc?'↓ Z to A':'↑ A to Z'):(desc?'↓ Highest first':'↑ Lowest first');
  shown.sort((a,b)=>{
   const x=a[k]??null,y=b[k]??null;
   if((x==null)!==(y==null))return x==null?1:-1;
   return (desc?-1:1)*(alpha?compare.compare(x,y):x-y)||compare.compare(a.number,b.number);
  });
  foot.hidden=shown.length<=15;prev.disabled=!page;next.disabled=(page+1)*15>=shown.length;
  counter.textContent='Page '+(page+1)+' of '+Math.ceil(shown.length/15);
  if(!shown.length){add(body,'p','No teams match this search.');return}
  const extra=['margin','count','driving','programming','avg'].includes(k)?k:'skills';
  const headers=add(body,'div',null,'rank-line rank-labels');
  for(const title of ['Team','RoboScore','W–L–T','Win rate',options[extra]])add(headers,'span',title);
  for(const t of shown.slice(page*15,page*15+15)){
   const row=add(body,'div',null,'rank-line');
   const identity=add(row,'div',null,'rank-identity');
   const numberCell=add(identity,'div');
   profileLink(numberCell,t.number);
   addPick(numberCell,t.number);
   const name=add(identity,'div');add(name,'strong',t.team_name||t.organization||'—');
   add(name,'small',[t.team_name&&t.organization,t.location].filter(Boolean).join(' · '));
   const score=add(row,'div',null,'rank-score');
   add(score,'b',t.score??'—');
   if(t.score!=null){
    const meter=add(score,'div');add(meter,'i').style.width=t.score+'%';
    if(t.provisional)add(score,'small','Provisional');
   }
   for(const [key,value] of [['W–L–T',t.record],['Win rate',t.win==null?null:fmt(t.win)+'%'],[options[extra],fmt(t[extra])]]){
    const cell=add(row,'div',value??'—','rank-stat');cell.dataset.label=key;
   }
  }
 }
 select.onchange=()=>{desc=!text.includes(select.value);page=0;show()};
 direction.onclick=()=>{desc=!desc;page=0;show()};
 input.oninput=()=>{page=0;show()};
 function turn(n){page+=n;show();head.scrollIntoView({block:'start'})}
 prev.onclick=()=>turn(-1);next.onclick=()=>turn(1);
 show();
 async function load(){
  let done=0,errors=0,busy=false;
  const queue=list.filter(t=>!t.fetched);
  const progress=()=>{status.textContent='Loading season records · '+done+' / '+queue.length};
  progress();
  const skills=api.skills().then(map=>{
   for(const t of list){
    const s=map.get(t.number);if(!s)continue;
    t.percentile=s.percentile;
    t.skills=s.score;
    for(const key of ['driving','programming'])if(s[key]!=null&&Number.isFinite(+s[key]))t[key]=+s[key];
   }
   return !map.partial;
  }).catch(()=>false);
  let cursor=0;
  async function worker(){
   while(cursor<queue.length&&wrap.isConnected&&!busy){
    const t=queue[cursor++];
    try{
     const data=await api.pages('teams/'+t.id+'/matches?season=204');
     t.stats=api.stats(data.map(api.game),t.number);t.fetched=true;
    }catch(e){errors++;busy=e.message.includes('busy')||busy}
    done++;progress();
   }
  }
  const [complete]=await Promise.all([skills,worker(),worker()]);
  if(!wrap.isConnected)return;
  for(const t of list){
   const p=t.stats;
   if(!p?.count)continue;
   for(const key of ['win','margin','avg','count','record'])t[key]=p[key];
   const rating=roboScore(p,t.percentile);
   t.score=rating.total;t.provisional=rating.provisional;
  }
  show();
  status.textContent='2026–27 season · '+list.filter(t=>t.score!=null).length+' rated · — means no results available';
  if(errors||!complete){
   add(status,'span',busy?' · Request limit reached. Try again in a minute.':' · Some season data unavailable. ');
   add(status,'button','Retry').onclick=()=>load();
  }
 }
 if(offline){select.value='number';select.onchange();status.textContent='Season ratings require a live lookup.'}
 else board.addEventListener('sectionopen',load,{once:true});
}
function validDay(day){
 return typeof day==='string' && /^20\d\d-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day
}
function tooClose(a,b){
 if(a>b)return tooClose(b,a)
 const [y,m,d]=a.split('-').map(Number)
 return Date.parse(b)<Date.UTC(y,m,Math.min(d,new Date(Date.UTC(y,m+1,0)).getUTCDate()))
}
async function robotPhoto(parent,n,brief=false){
 if(!/^\d+[A-Z]$/.test(n))return;
 try{
  const response=await fetch('https://raw.githubusercontent.com/Therealbnaru/RoboCoach-Videos/main/robot-photos/'+n+'.json');
  if(!response.ok)return;
  const data=await response.json();
  if(data.team!==n)return;
  const photos=Array.isArray(data.photos)?data.photos.slice():[data];
  const day=p=>validDay(p?.date)?p.date:'';
  const shown=[];
  for(const p of photos.sort((a,b)=>day(b).localeCompare(day(a)))){
   if(!p||p.team!==n||day(p)&&shown.some(d=>tooClose(d,p.date)))continue;
   const {image,video,time}=p;
   if(typeof image!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image)||image.length>2000000||!/^[-\w]{11}$/.test(video)||!Number.isSafeInteger(time)||time<0)continue;
   const img=new Image();img.src=image;try{await img.decode()}catch{continue}
   const date=day(p)?new Date(p.date).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'Date unavailable';
   if(day(p))shown.push(p.date);
   img.alt='Team '+n+' robot · '+date;img.style.cssText='display:block;width:auto;height:min(52vh,440px);max-width:100%;object-fit:contain;border-radius:10px;margin:16px auto';
   const link=document.createElement('a');link.href='https://www.youtube.com/watch?v='+video+'&t='+time+'s';link.target='_blank';link.rel='noopener noreferrer';
   if(brief){
    img.removeAttribute('style');
    link.title='Watch source match for '+n+' / '+date;
    link.append(img);parent.replaceChildren(link);return;
   }
   link.style.cssText='display:block;text-align:center;margin-bottom:16px';link.append(img,date+' · Watch source match ↗');parent.append(link);
  }
 }catch{}
}
function comparison(parent,nums,profiles,skills){
 const box=add(parent,'section',null,'rc-panel team-compare');
 const head=add(box,'div',null,'rc-head');
 add(head,'h3','Team comparison');
 function choice(parent,name,options){
  const label=add(parent,'label',name);
  const select=add(label,'select');select.setAttribute('aria-label',name);
  for(const [key,title] of Object.entries(options))add(select,'option',title).value=key;
  return select;
 }
 const range=choice(head,'Match range',{season:'Full season',last10:'Last 10 matches',last5:'Last 5 matches'});
 const controls=add(box,'div',null,'compare-controls');
 const metrics={score:'RoboScore',win:'Win rate',margin:'Average margin',avg:'Average scored',against:'Average allowed',best:'High score',skills:'World Skills',driving:'Driver Skills',programming:'Autonomous Skills',count:'Played'};
 const metric=choice(controls,'Compare',metrics);
 const order=choice(controls,'Order',{original:'As entered',best:'Best first',reverse:'Reverse ranking'});
 const bars=add(box,'div',null,'compare-bars');
 const summary=add(box,'p',null,'hint');
 const grid=add(box,'div');
 const headToHead=add(box,'div',null,'rc-head');
 add(headToHead,'h3','Shared matches');
 const reference=choice(headToHead,'From',Object.fromEntries(nums.map(n=>[n,n])));
 reference.value=nums.includes(homeNumber())?homeNumber():nums[0];
 const shared=add(box,'div');
 function meetings(){
  const n=reference.value,p=profiles.get(n);
  shared.replaceChildren();
  if(!p||p.historyMissing){add(shared,'p','Match history unavailable for '+n+'.');return}
  const rows=[];
  for(const other of nums){
   if(other===n)continue;
   const together=[],versus=[];
   for(const g of p.rows){
    if(!g.red.includes(other)&&!g.blue.includes(other))continue;
    (g.red.includes(n)===g.red.includes(other)?together:versus).push(g);
   }
   if(!together.length&&!versus.length)continue;
   const record=games=>games.length?api.stats(games,n).record:null;
   rows.push([other,record(versus),record(together),versus.length?fmt(api.stats(versus,n).margin):null]);
  }
  if(!rows.length){add(shared,'p','No shared matches found for '+n+' this season.');return}
  add(shared,'p','Full season W-L-T for '+n+'. Only teams with shared matches appear.');
  table(shared,['Team','Against','Together','Margin against'],rows);
 }
 function draw(){
  const key=metric.value;
  const data=nums.map(n=>{
   const p=profiles.get(n),skill=skills.get(n),rating=roboScore(p,skill?.percentile);
   const games=range.value==='season'?p?.rows:p?.rows.slice(range.value==='last5'?-5:-10);
   const stats=p&&!p.historyMissing?api.stats(games,n):{};
   return {n,...stats,score:rating?.total,provisional:rating?.provisional,skills:skill?.score,driving:skill?.driving==null?null:+skill.driving,programming:skill?.programming==null?null:+skill.programming};
  });
  const sign=key==='against'?1:-1;
  if(order.value!=='original')data.sort((a,b)=>{
   if(a[key]==null||b[key]==null)return Number(a[key]==null)-Number(b[key]==null);
   return (a[key]-b[key])*sign*(order.value==='best'?1:-1);
  });
  const values=data.map(t=>t[key]).filter(Number.isFinite);
  const low=Math.min(0,...values),high=Math.max(0,...values),span=high-low||1;
  const best=sign===1?Math.min(...values):Math.max(...values);
  const pretty=(k,v)=>v==null?'\u2014':fmt(v)+(k==='win'?'%':'');
  bars.replaceChildren();grid.replaceChildren();
  for(const t of data){
   const row=add(bars,'div',null,'compare-line');
   profileLink(row,t.n);
   const track=add(row,'div',null,'compare-track');
   const v=t[key];
   track.style.setProperty('--zero',(-low/span*100)+'%');
   if(v!=null){
    const fill=add(track,'i');
    fill.style.left=(Math.min(v,0)-low)/span*100+'%';
    fill.style.width=Math.abs(v)/span*100+'%';
    if(v<0)fill.className='below';
   }
   const label=add(row,'strong',pretty(key,v)+(key==='score'&&t.provisional?'*':''));
   if(v===best&&values.length>1)label.className='compare-best';
  }
  summary.textContent=(key==='against'?'Lower is better. ':'')+'RoboScore and Skills cover the full season. * Provisional rating. A dash means unavailable.';
  const keys=['score','count','record','win','avg','against','margin','best','skills','driving','programming'];
  table(grid,['Team','RoboScore','Played','W-L-T','Win %','Avg scored','Avg allowed','Margin','High','Skills','Driver','Auto'],data.map(t=>[t.n,...keys.map(k=>k==='record'?t.record:pretty(k,t[k])+(k==='score'&&t.provisional?'*':''))]));
  grid.querySelectorAll('th').forEach((th,i)=>{
   const k=keys[i-1];if(!metrics[k])return;
   const title=th.textContent;th.replaceChildren();
   const button=add(th,'button',title,'rc-link');
   if(key===k&&order.value!=='original')th.setAttribute('aria-sort',(order.value==='best')===(sign===1)?'ascending':'descending');
   button.onclick=()=>{
    order.value=metric.value===k&&order.value==='best'?'reverse':'best';
    metric.value=k;draw();grid.querySelectorAll('th')[i].querySelector('button').focus();
   };
  });
 }
 metric.onchange=order.onchange=range.onchange=draw;
 reference.onchange=meetings;
 draw();meetings();
 return box;
}
function performanceChart(panel,n,rows,groups){
 const box=add(panel,'section',null,'team-trend');
 const head=add(box,'div',null,'rc-head');
 add(head,'h4','Match performance');
 const range=add(head,'select');
 range.setAttribute('aria-label','Match range for '+n);
 const periods=[rows.slice(-12),rows,...[...groups.values()].reverse()];
 add(range,'option','Last 12 matches');
 add(range,'option','Full season');
 const events=add(range,'optgroup');events.label='By event';
 for(const games of periods.slice(2))add(events,'option',games[0].event||games[0].code||'Unknown event');
 const modes=add(box,'div',null,'trend-modes');
 const summary=add(box,'p'),legend=add(box,'div',null,'trend-key');
 const chart=add(box,'div',null,'rc-chart');
 chart.tabIndex=0;chart.setAttribute('role','slider');
 chart.setAttribute('aria-label','Inspect matches for '+n);
 chart.setAttribute('aria-valuemin','1');
 const ends=add(box,'div',null,'trend-ends');
 const detail=add(box,'div',null,'trend-detail');
 const date=g=>window.RCReplays?.matchDate(g)||g.time?.slice(0,10)||'';
 const signed=v=>(v>0?'+':'')+fmt(v);
 let mode=0,index,games,rates,markers;
 const labels=['Scores','Margin','Win rate'];
 labels.forEach((name,i)=>{
  const b=add(modes,'button',name);b.type='button';
  b.onclick=()=>{mode=i;draw()};
 });
 function inspect(i){
  index=Math.max(0,Math.min(games.length-1,i));
  const g=games[index];
  const x=games.length===1?50:100*index/(games.length-1);
  chart.style.setProperty('--cursor',x+'%');
  for(const {marker,positions} of markers){
   marker.style.left=x+'%';marker.style.top=positions[index]+'%';
  }
  const value=g.outcome+'  '+g.own+' - '+g.opp+'  /  '+(mode===2?fmt(rates[index])+'% wins':signed(g.diff)+' pts');
  detail.replaceChildren();
  add(detail,'strong',value);
  add(detail,'span',[g.name,date(g),g.event].filter(Boolean).join(' \u00b7 '));
  chart.setAttribute('aria-valuenow',String(index+1));
  chart.setAttribute('aria-valuetext',detail.innerText||detail.textContent);
 }
 function draw(){
  games=periods[range.selectedIndex];
  const stats=api.stats(games,n);
  rates=games.map((_,i)=>{
   const sample=games.slice(Math.max(0,i-4),i+1);
   return 100*sample.filter(g=>g.diff>0).length/sample.length;
  });
  [...modes.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(mode===i)));
  summary.textContent=stats.record+' W-L-T   /   '+[fmt(stats.avg)+' avg scored',signed(stats.margin)+' avg margin',fmt(stats.win)+'% wins'][mode];
  legend.replaceChildren();chart.replaceChildren();ends.replaceChildren();
  const series=mode===0?[games.map(g=>g.own),games.map(g=>g.opp)]:[mode===1?games.map(g=>g.diff):rates];
  const top=mode===2?100:Math.max(10,Math.ceil(Math.max(...series.flat().map(Math.abs))/10)*10);
  const bottom=mode===1?-top:0;
  const y=v=>100*(top-v)/(top-bottom);
  const suffix=mode===2?'%':'';
  for(const tick of [top,(top+bottom)/2,bottom]){
   const line=add(chart,'div',tick+suffix,'trend-tick');
   line.style.top=y(tick)+'%';
  }
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');
  svg.setAttribute('aria-hidden','true');chart.append(svg);
  markers=[];
  series.forEach((values,i)=>{
   const color=i?'#86bfff':'#ffbd59';
   const marker=add(chart,'i',null,'trend-marker');marker.style.background=color;
   markers.push({marker,positions:values.map(y)});
   const key=add(legend,'span',mode===0?(i?'Opponent':n+' alliance'):mode===1?'Alliance score minus opponent':'Wins over up to five matches in this range');
   key.style.color=color;
   const path=document.createElementNS(svg.namespaceURI,'polyline');
   path.setAttribute('points',values.map((v,j)=>(values.length===1?50:j*100/(values.length-1))+','+y(v)).join(' '));
   path.setAttribute('stroke',color);svg.append(path);
   if(values.length<=24)values.forEach((v,j)=>{
    const dot=add(chart,'i');
    dot.style.cssText='background:'+color+';top:'+y(v)+'%;left:'+(values.length===1?50:j*100/(values.length-1))+'%';
   });
  });
  add(ends,'span',games[0].name||'First');
  if(games.length>1)add(ends,'span',games.at(-1).name||'Latest');
  chart.setAttribute('aria-valuemax',String(games.length));
  inspect(index??games.length-1);
 }
 chart.onpointerdown=chart.onpointermove=e=>{
  if(e.type==='pointermove'&&e.pointerType==='touch'&&!e.buttons)return;
  const rect=chart.getBoundingClientRect();
  inspect(Math.round((e.clientX-rect.left)*(games.length-1)/rect.width));
 };
 chart.onkeydown=e=>{
  const target={Home:0,End:games.length-1,ArrowLeft:index-1,ArrowRight:index+1,ArrowDown:index-1,ArrowUp:index+1}[e.key];
  if(typeof target==='number'){e.preventDefault();inspect(target)}
 };
 range.onchange=()=>{index=null;draw()};
 draw();
}
function profile(parent,n,s,p,compact=false,views){
 let panel=add(parent,'article',null,'rc-panel');
 if(!compact&&(s||p)){
  const photo=add(views.photos,'article',null,'rc-panel');
  add(photo,'h3',n+' · Robot photos');
  const hint=add(photo,'p','Checking for photos…');
  robotPhoto(photo,n).then(()=>{
   if(photo.querySelector('img'))hint.remove();else hint.textContent='No robot photos available for this team.';
  });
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
 if(!compact)scoreDetails(panel,p,s);
 if(s){bar(panel,'Driving',s.driving,s.score,'#ffbb59');bar(panel,'Autonomous',s.programming,s.score,'#77bcff')}
 function teamPanel(key){
  const section=add(views[key],'article',null,'rc-panel');
  add(section,'h3',[n,p?.team.team_name||s?.name].filter(Boolean).join(' · '));
  return section;
 }
 const eventsPanel=compact?null:teamPanel('schedule');
 if(!compact&&p)views.schedule.parentElement.addEventListener('sectionopen',()=>upcoming(eventsPanel,p),{once:true});
 if(!compact&&!p)add(eventsPanel,'p','Registration history unavailable.');
 if(!compact&&!p?.count)for(const key of ['videos','history'])add(teamPanel(key),'p','No completed matches available.');
 if(!p?.count){add(panel,'p',p&&!p.historyMissing?'No completed matches found.':'Match history unavailable.');return}
 if(compact)return;
 const videoPanel=teamPanel('videos');
 views.videos.parentElement.addEventListener('sectionopen',()=>window.RCReplays?.mount(videoPanel,n,p.rows),{once:true});
 const groups=new Map();
 for(const g of p.rows){const key=g.code||g.event;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(g)}
 performanceChart(panel,n,p.rows,groups);
 panel=eventsPanel;
 add(panel,'h4','By competition');
 const past=add(panel,'div',null,'visit-history');
 const history=[...groups.values()].reverse();
 table(past,['Event','W–L–T','Avg','Margin'],history.map(g=>{const a=api.stats(g,n);return [g[0].event,a.record,fmt(a.avg),fmt(a.margin)]}));
 past.querySelectorAll('td:first-child').forEach((td,i)=>{
  const g=history[i][0];if(!g.code)return;
  td.replaceChildren();eventLink(td,{sku:g.code,name:g.event});
 });
 const details=teamPanel('history');add(details,'h4','Match history ('+p.count+')');
 table(details,['Date','Match','Alliance','Opponent','Score','Result'],p.rows.slice().reverse().map(g=>[window.RCReplays?.matchDate(g)||g.time?.slice(0,10)||'—',g.name,(g.red.includes(n)?g.red:g.blue).join(' + '),(g.red.includes(n)?g.blue:g.red).join(' + '),g.own+' – '+g.opp,g.outcome]));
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
 profileLink(box,n,'profile-number');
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
let leaderRun=0;
async function leaders(){
 const id=++leaderRun,box=$('topSkills'),grade=$('grade').value;
 box.onscroll=null;box.scrollTop=0;
 box.textContent='Loading World Skills…';
 try{
 const s=await api.skills();if(id!==leaderRun)return;
 const list=[...s.values()].filter(t=>!grade||t.grade===grade).sort((a,b)=>b.score-a.score);
 box.replaceChildren();
 if(!list.length||s.partial)add(box,'p','Some standings are unavailable. Try again shortly.');
 let offset=0;
 function appendRows(){
 const batch=list.slice(offset,offset+40);
 offset+=batch.length;
 for(const t of batch){
 const row=add(box,'div',null,'rc-leader');
 profileLink(row,t.number,'profile-number',()=>{openTeams([t.number]);form.scrollIntoView?.({block:'nearest'})});
 const label=add(row,'div');add(label,'strong',t.name||t.number);add(label,'small',(t.grade||'Skills')+' · #'+t.rank);
 add(row,'strong',t.score+' pts');const plus=add(row,'button','+ Compare');plus.setAttribute('aria-label','Add '+t.number+' to comparison');plus.dataset.compare=t.number;plus.onclick=()=>includeTeam(t.number);
 }
 refreshSelected();
 if(offset>=list.length)box.onscroll=null;
 }
 box.onscroll=()=>{if(box.scrollHeight-box.scrollTop-box.clientHeight<480)appendRows()};
 appendRows();
 }catch{box.textContent='Standings unavailable. You can still look up a team by number.'}
}
$('grade').onchange=leaders;
$('teamsView').addEventListener('click',()=>{if(!discovery.hidden)leaders()});
form.onreset=()=>{
 const address=new URL(location.href);
 address.searchParams.delete('team');
 history.replaceState({...history.state,[out.id]:null},'',address);
 closeMenu();query.value='';refreshSelected();run++;out.replaceChildren();discovery.hidden=false;status.textContent='Choose a suggestion or enter up to eight team numbers.';leaders()};
$('leaders').onclick=()=>form.reset();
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
function suggest(input,kind,multiple=false,scheduled=null){
 const event=kind==='event',globalSearch=kind==='hub';
 input.autocomplete='off';input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',results.id);input.setAttribute('aria-expanded','false');
 let choosing=false;
 async function update(){
 if(choosing)return;
 closeMenu();
 const value=input.value,parts=multiple?value.split(/[,;\n]/):[value],last=parts.pop(),q=simplify(last);
 if(!q)return;
 const id=epoch;owner=input;results.hidden=false;position();input.setAttribute('aria-expanded','true');results.textContent='Searching…';
 try{
 const prior=scheduled?.selected;
 const source=globalSearch?await hubOptions():scheduled?.teams|| (event?(input.form===comp?await filteredCalendar():await api.calendar()):[...(await api.skills()).values()]);
 if(id!==epoch||value!==input.value)return;
 const options=[];
 for(const t of source){
 const event=kind==='event'||(globalSearch&&!!t.sku);
 const code=event?t.sku:t.number,location=event?[t.city,t.region,t.country].filter(Boolean).join(', '):'';
 const key=simplify(code),name=simplify(t.name),text=key+' '+name+' '+simplify(location);
 if(scheduled){
  if(prior.has(code)||!(key.startsWith(q)||(!/^\d/.test(q)&&name.includes(q))))continue;
 }else if(!q.split(/\s+/).every(word=>text.includes(word)))continue;
 const priority=key===q?0:key.startsWith(q)?1:name.startsWith(q)?2:3;
 options.push({code,t,location,priority,event});
 }
 results.replaceChildren();
 if(!options.length){results.textContent=globalSearch?'No match. Enter a team number or event code.':scheduled?'No matching teams in this schedule.':event?'No match. Try another city or enter a code.':'No Skills match. You can still enter a team number.';return}
 options.sort((a,b)=>a.priority-b.priority||String(b.t.date||'').localeCompare(String(a.t.date||'')));
 for(const {code,t,location,event} of options.slice(0,8)){
 const row=add(results,'div');row.setAttribute('role','option');row.id='rc-opt-'+actions.length;
 add(row,'strong',event?t.name:[code,t.name].filter(Boolean).join(' · '));
 if(!scheduled)add(row,'small',event?[code,t.date,location].filter(Boolean).join(' · '):[t.grade,t.score+' Skills points'].filter(Boolean).join(' · '));
 const select=()=>{
 closeMenu();choosing=true;
 if(globalSearch){choosing=false;openHub(code,event);return}
 if(scheduled){scheduled.choose(code);choosing=false;return}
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
 if(e.key==='Enter'&&(active>=0||scheduled)){e.preventDefault();actions[Math.max(active,0)]();return}
 if(!['ArrowDown','ArrowUp'].includes(e.key))return;
 e.preventDefault();active=active<0?(e.key==='ArrowDown'?0:actions.length-1):(active+(e.key==='ArrowDown'?1:-1)+actions.length)%actions.length;
 [...results.children].forEach((el,i)=>el.setAttribute('aria-selected',String(i===active)));
 const chosen=results.children[active];input.setAttribute('aria-activedescendant',chosen.id);chosen.scrollIntoView?.({block:'nearest'});
 });
}
const hub=$('hubQuery');
async function hubOptions(){
 const [teams,events]=await Promise.allSettled([api.skills(),api.calendar()]);
 if(teams.status==='rejected'&&events.status==='rejected')throw Error();
 return [...(teams.value?.values()||[]),...(events.value||[])];
}
function openHub(code,event){
 closeMenu();hub.value='';hub.blur();
 if(event){
  $('compView').click();
  comp.elements.teams.value='';
  comp.elements.event.value=code;comp.requestSubmit();
 }else teamLink(code.toUpperCase());
}
suggest(hub,'hub');
hub.form.onsubmit=e=>{
 e.preventDefault();
 const q=hub.value.trim();
 if(!q)return;
 if(/^(RE-V5RC|VE-V5)-/i.test(q))openHub(q,true);
 else if(/^\d+[a-z]*$/i.test(q))openHub(q,false);
 else if(owner===hub&&actions.length)actions[0]();
 else openHub(q,true);
};
if(/Mac/.test(navigator.platform))hub.form.querySelector('kbd').textContent='Cmd K';
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!e.altKey&&!document.querySelector('dialog[open]')){
  e.preventDefault();hub.focus();hub.select();
 }
},true);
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
 const restoredTeam=resumeTeam;resumeTeam=null;
 rememberPanel(out.id,{q,section:restoredTeam?.section});
 const address=new URL(location.href);
 if(address.searchParams.has('team')){
  if(/^[0-9A-Z]+$/.test(q))address.searchParams.set('team',q);
  else address.searchParams.delete('team');
  history.replaceState(history.state,'',address);
 }
 status.textContent='Looking up teams…';
 if(!q||!/^\d[0-9A-Z]*(?:[\s,;]+\d[0-9A-Z]*)*$/.test(q)){
 const s=await api.skills().catch(()=>new Map());
 if(run!==id)return;
 const found=[...s.values()].filter(t=>!q||t.name?.toUpperCase().includes(q)).sort((a,b)=>b.score-a.score).slice(0,30);
 status.textContent=found.length?'World Skills · select a team to open its profile.':'No Skills results. Try a team number.';
 for(const t of found){
 const b=add(out,'button',t.number+' · '+t.name+' · '+t.grade+' · '+t.score,'rc-choice');b.onclick=()=>{form.elements.number.value=t.number;form.requestSubmit()};
 }return;
 }
 const nums=[...new Set(q.split(/[\s,;]+/))];
 if(nums.length>8){status.textContent='Compare up to eight teams.';return}
 const [s,ps]=await Promise.all([api.skills().catch(()=>new Map()),api.batch(nums)]);
 if(run!==id)return;
 status.textContent='VEX Events · Alliance scores and margins exclude practice. Skills rank is within grade.'+(!s.size||s.partial?' Some Skills results are unavailable.':'');
 const tabs=sections(out,'Team sections',[
  ['overview','Overview'],...(nums.length>1?[['ratings','Comparison']]:[]),['videos','Match videos'],['photos','Robot photos'],['schedule','Events'],['history','Match history']
 ]);
 if(nums.length>1){
  const chart=comparison(tabs.ratings,nums,ps,s);
  if(nums.length>=4){
   const send=add(chart,'button','Use these teams in Scrim Maker');
   send.onclick=()=>{const f=$('scrimForm');f.elements.teams.value=nums.join(', ');f.elements.metric.value='skills';f.elements.metric.dispatchEvent(new Event('change'));$('scrimView').click();$('scrimLoad').click()};
  }
 }
 const views={};
 for(const key of ['overview','photos','schedule','history','videos'])views[key]=add(tabs[key],'div',null,'rc-profiles');
 nums.forEach(n=>profile(views.overview,n,s.get(n),ps.get(n),false,views));
 for(const panel of Object.values(views))if(!panel.childElementCount)add(panel,'p','No team data available.');

 if(nums.length>1)tabs.select('ratings');
 if(restoredTeam?.section&&tabs[restoredTeam.section])tabs.select(restoredTeam.section);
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
let lookup=0,eventTimer,refreshAlerts;
$('compView').addEventListener('click',()=>refreshAlerts?.());
const notice=add(document.body,'aside',null,'match-alert');
notice.hidden=true;
notice.setAttribute('role','alert');
function stopUpdates(){
 clearInterval(eventTimer);refreshAlerts=null;
 notice.hidden=true;
}
const directory=$('eventDirectory'),listing=$('eventList'),modes=$('eventModes');
let savedEvents=[],mode='Upcoming',limit=12,calendarId=0;
try{const list=JSON.parse(localStorage.getItem('rc.events')||'[]');if(Array.isArray(list))savedEvents=list}catch{}
// Return to the last opened competition without changing the saved events list.
const currentCompetition=document.createElement('div');
currentCompetition.className='desk-return';
directory.before(currentCompetition);
function rememberCompetition(event){
 currentCompetition.replaceChildren();
 if(!event?.sku)return;
 try{localStorage.setItem('rc.lastCompetition',JSON.stringify(event))}catch{}
 add(currentCompetition,'small','LAST COMPETITION');
 eventLink(currentCompetition,event);
}
try{rememberCompetition(JSON.parse(localStorage.getItem('rc.lastCompetition')))}catch{}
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
const copies=()=>caches.open('robocoach-events-v1');
const copyKey=sku=>'./offline-events/'+encodeURIComponent(sku);
let requestedCopy=null;
const shelf=document.createElement('section');
directory.prepend(shelf);
async function showCopies(){
 if(!('caches' in window))return;
 try{
  const cache=await copies(),keys=await cache.keys();
  const events=await Promise.all(keys.map(async key=>(await cache.match(key))?.json()));
  shelf.replaceChildren();
  if(events.length)add(shelf,'h3','Offline events');
  for(const item of events.filter(Boolean).sort((a,b)=>b.saved-a.saved)){
   const row=add(shelf,'div',null,'rc-head');
   add(row,'button',item.ev.name).onclick=()=>{
    requestedCopy=item;
    comp.elements.event.value=item.ev.sku;
    comp.elements.teams.value='';
    comp.requestSubmit();
   };
   add(row,'small',new Date(item.saved).toLocaleString());
   add(row,'button','Remove').onclick=async()=>{
    await cache.delete(copyKey(item.ev.sku));
    showCopies();
   };
  }
 }catch{ shelf.replaceChildren() }
}
async function saveShell(){
 await navigator.serviceWorker.register('./offline-worker.js');
 await navigator.serviceWorker.ready;
 const html=await fetch('./index.html',{cache:'reload'});
 if(!html.ok)throw Error('Page unavailable');
 const source=await html.clone().text();
 const assets=[...source.matchAll(/(?:src|href)="(\.\/[\w.-]+\.(?:css|js)\?[^"]+)"/g)].map(m=>m[1]);
 if(!assets.some(path=>path.startsWith('./insights.js?')))throw Error('Missing event app');
 const cache=await caches.open('robocoach-shell-v1');
 await cache.addAll(assets.map(path=>new Request(new URL(path,location.href),{cache:'reload'})));
 await cache.put('./index.html',html);
}
function offlineActions(heading,snapshot,ev,teams,getGroups){
 if(!('serviceWorker' in navigator)||!('caches' in window))return;
 const tools=add(heading,'div',null,'rc-head');
 const note=add(tools,'small');
 note.setAttribute('role','status');
 if(snapshot){
  note.textContent='Offline copy \u00b7 '+new Date(snapshot.saved).toLocaleString()+' \u00b7 Updates paused';
  add(tools,'button','Open live').onclick=()=>{if(navigator.onLine)comp.requestSubmit();else note.textContent='Still offline. Saved '+new Date(snapshot.saved).toLocaleString()};
  return;
 }
 const save=add(tools,'button','Save offline');
 save.onclick=async()=>{
  const groups=getGroups();
  if(!teams||groups.some(g=>g[3]||g[4])){note.textContent='Incomplete event. Retry once all divisions load.';return}
  save.disabled=true;note.textContent='Saving on this device...';
  try{
   const saved=Date.now();
   const [skills]=await Promise.all([localStandings(ev.id).catch(()=>null),saveShell()]);
   const payload=JSON.stringify({ev,teams,groups,skills,saved},(_,v)=>v instanceof Map?[...v]:v);
   await (await copies()).put(copyKey(ev.sku),new Response(payload));
   note.textContent=skills?'Saved on this device':'Saved without Skills';
   save.textContent='Update offline copy';
   showCopies();
  }catch{note.textContent='Could not save. Check connection and browser storage.'}
  finally{save.disabled=false}
 };
}
showCopies();
function calendarView(){
 showCopies();
 currentCompetition.hidden=false;
 rememberPanel(board.id,null);
 stopUpdates();lookup++;cs.textContent='';board.replaceChildren();directory.hidden=false;limit=12;browse();
}
for(const b of modes.children)b.onclick=()=>{mode=b.textContent;limit=12;browse()};
$('compView').addEventListener('click',()=>{if(directory.hidden===false)browse()});
$('allEvents').onclick=()=>{comp.elements.event.value='';mode='All';calendarView()};
comp.onreset=()=>{comp.elements.teams.value='';closeMenu();comp.elements.event.value='';mode='Upcoming';calendarView()};
comp.elements.event.addEventListener('input',()=>{mode='All';calendarView()});
let filterDelay;
comp.elements.teams.addEventListener('input',()=>{
 clearTimeout(filterDelay);stopUpdates();lookup++;calendarId++;mode='All';
 board.replaceChildren();directory.hidden=false;listing.textContent='Checking registrations…';
 filterDelay=setTimeout(calendarView,400);
});
function eventReport(panel,ev,groups,names,preferred,snapshot){
 const box=add(panel,'section',null,'rc-panel event-report');
 const head=add(box,'div',null,'rc-head');
 add(head,'h3','Post-event report');
 const select=add(head,'select');
 select.setAttribute('aria-label','Report team');
 const download=add(head,'button','Download report PDF');
 const body=add(box,'div');
 const games=groups.flatMap(([division,list])=>list.map(g=>({...g,sourceGame:g,divisionName:division,divisionGames:list})));
 const numbers=new Set([...names.keys(),...games.flatMap(g=>[...g.red,...g.blue])].filter(Boolean));
 for(const n of [...numbers].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))){
  select.add(new Option([n,names.get(n)].filter(Boolean).join(' / '),n));
 }
 if(numbers.has(preferred))select.value=preferred;
 else if(numbers.has(homeNumber()))select.value=homeNumber();
 const incomplete=groups.some(g=>g[3]);
 function draw(){
  body.replaceChildren();
  download.disabled=true;
  download.onclick=null;
  const n=select.value;
  const summary=api.stats(games,n);
  const {rows,count}=summary;
  const pending=games.filter(g=>!g.played&&(g.red.includes(n)||g.blue.includes(n))).length;
  const status=[snapshot?'Saved '+new Date(snapshot.saved).toLocaleString():'',incomplete?'Partial division data':'',pending?pending+' pending for this team':''].filter(Boolean).join(' / ');
  if(status)add(body,'p',status);
  if(!count){
   add(body,'p','No posted results for this team yet. The report will appear after a match is scored.');
   return;
  }
  const qual=rows.filter(g=>g.round===2), playoffs=rows.filter(g=>g.round!==2);
  const record=list=>list.length?api.stats(list,n).record:'\u2014';
  const signed=value=>(value>0?'+':'')+fmt(value);
  const totals={'W\u2013L\u2013T':summary.record,'Avg alliance score':fmt(summary.avg),'Avg against':fmt(summary.against),'Avg margin':signed(summary.margin)};
  cards(body,totals);
  const split='Qualifying '+record(qual)+'   /   Playoffs '+record(playoffs);
  add(body,'p',split+'   /   '+count+' scored. Scores and margins are for the whole alliance.');
  const closest=rows.reduce((a,b)=>Math.abs(a.diff)<=Math.abs(b.diff)?a:b);
  const lowest=rows.reduce((a,b)=>a.diff<=b.diff?a:b);
  const best=rows.reduce((a,b)=>a.own>=b.own?a:b);
  const highlights=new Map();
  function mark(g,label){highlights.set(g,[...(highlights.get(g)||[]),label])}
  mark(closest,'Closest match');
  if(lowest.diff<0)mark(lowest,'Largest loss');
  mark(best,'High score');
  add(body,'h4','Matches to review');
  const review=[];
  for(const [g,tags] of highlights){
   const label=tags.join(' + ')+' / '+g.divisionName+' / '+g.name+' / '+g.outcome+' '+g.own+' - '+g.opp;
   review.push(label);
   add(body,'button',label,'report-game').onclick=()=>matchDetails(g.sourceGame,g.divisionGames,g.divisionName,names);
  }
  const columns=['Division','Match','Partners','Opponents','Score','Margin'];
  const data=rows.map(g=>{
   const red=g.red.includes(n);
   return [g.divisionName,g.name,(red?g.red:g.blue).filter(t=>t!==n).join(' + ')||'-',(red?g.blue:g.red).join(' + '),g.outcome+' '+g.own+' - '+g.opp,signed(g.diff)];
  });
  add(body,'h4','Match log');
  table(body,columns,data);
  add(body,'p','Team score first. Practice and unscored matches are excluded.');
  download.disabled=false;
  download.onclick=()=>{
   const metrics=Object.entries(totals).map(([k,v])=>k+' '+v).join('   /   ');
   const lines=[metrics,split,...review];
   const pdf=eventPDF(n+' / '+ev.name,[ev.sku,status,'Alliance scores, team first'].filter(Boolean).join(' / '),data,{columns,lines});
   saveEventPDF(pdf,ev.sku+'-'+n+'-report.pdf');
  };
 }
 select.onchange=draw;
 draw();
}
function saveEventPDF(file,name){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(file);
 link.download=name;
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function eventPDF(title,subtitle,rows,report){
 const perPage=report?24:30;
 const offset=report?112:0;
 const canvas=document.createElement('canvas');
 canvas.width=1224;canvas.height=1584;
 const ctx=canvas.getContext('2d');
 ctx.scale(2,2);
 const pages=Math.ceil(rows.length/perPage),objects=['','<< /Type /Catalog /Pages 2 0 R >>',''];
 const kids=[];
 for(let i=0;i<pages;i++){
  const rect=(y,h,color)=>{ctx.fillStyle=color;ctx.fillRect(24,y,564,h)};
  const text=(v,x,y,w,size=10,color='#242830',bold=false)=>{
   ctx.fillStyle=color;ctx.font=(bold?'bold ':'')+size+'px Arial';ctx.fillText(v,x,y,w);
  };
  ctx.fillStyle='white';ctx.fillRect(0,0,612,792);
  text(report?'ROBOCOACH   /   POST-EVENT REPORT':'ROBOCOACH   /   MATCH SCHEDULE',24,31,420,10,'#925100',true);
  text((i+1)+' / '+pages,535,31,50);
  text(title,24,55,564,16,'#16181b',true);
  text(subtitle,24,74,564);
  if(report)report.lines.forEach((line,j)=>text(line,26,96+j*20,558,10,'#242830',j===0));
  rect(86+offset,22,'#20242a');
  const cols=report?[31,120,213,304,428,516,581]:[31,121,202,275,391,462,581];
  (report?.columns||['Match','Local time','Field','Red alliance','Score','Blue alliance']).forEach((v,j)=>text(v,cols[j],101+offset,cols[j+1]-cols[j]-6,10,'white',true));
  rows.slice(i*perPage,(i+1)*perPage).forEach((row,k)=>{
   const y=108+offset+21*k;
   if(k%2===0)rect(y,21,'#f1f3f5');
   if(report){
    row.forEach((v,j)=>text(v,cols[j],y+14,cols[j+1]-cols[j]-6));
    return;
   }
   const {g}=row;
   const date=new Date(g.scheduled||g.time);
   const when=g.time&&!isNaN(date)?date.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'-';
   [g.name,when,g.field||'-',g.red.join(' + '),g.played?g.r+' - '+g.b:'Upcoming',g.blue.join(' + ')].forEach((v,j)=>
    text(v,cols[j],y+14,cols[j+1]-cols[j]-6,10,j===3?'#a22232':j===5?'#105a99':'#242830',j===3||j===5));
  });
  text('Times in '+Intl.DateTimeFormat().resolvedOptions().timeZone+'   /   '+rows.length+' matches   /   Exported '+new Date().toLocaleString(),24,765,564,9);
  // Each page references a JPEG and a short PDF drawing stream. Offsets count bytes.
  const image=atob(canvas.toDataURL('image/jpeg',0.94).split(',')[1]);
  const id=objects.length,draw='q 612 0 0 792 0 0 cm /Sheet Do Q';
  kids.push(id+' 0 R');
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Sheet '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>',
   '<< /Type /XObject /Subtype /Image /Width 1224 /Height 1584 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.length+' >>\nstream\n'+image+'\nendstream',
   '<< /Length '+draw.length+' >>\nstream\n'+draw+'\nendstream');
 }
 objects[2]='<< /Type /Pages /Count '+pages+' /Kids ['+kids.join(' ')+'] >>';
 let pdf='%PDF-1.4\n',xref='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
 objects.forEach((obj,id)=>{
  if(!id)return;
  xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
  pdf+=id+' 0 obj\n'+obj+'\nendobj\n';
 });
 pdf+=xref+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF';
 return new Blob([Uint8Array.from(pdf,c=>c.charCodeAt(0))],{type:'application/pdf'});
}
function profileLink(parent,n,cls='rc-link',action=()=>teamLink(n)){
 const a=add(parent,'a',n,cls);
 a.href='?team='+encodeURIComponent(n);
 a.onclick=e=>{
  e.stopPropagation();
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button)return;
  e.preventDefault();action();
 };
 return a;
}
let resumeTeam,resumeEvent;
const initial=history.state;
const params=new URLSearchParams(location.search);
const linkedTeam=params.get('team');
window.addEventListener('DOMContentLoaded',()=>{
 if(params.get('view')==='videos')return;
 const view=initial?.other;
 if(view && ['teams','comp','scout','rules','scrim','profile'].includes(view)){
  $(view+'View').click();
  if(view==='teams'&&initial[out.id]?.q){
   resumeTeam=initial[out.id];
   query.value=resumeTeam.q;form.requestSubmit();
  }else if(view==='comp'&&initial[board.id]?.code){
   resumeEvent=initial[board.id];
   comp.elements.event.value=resumeEvent.code;
   comp.elements.teams.value=resumeEvent.teams;
   comp.requestSubmit();
  }
 }else if(linkedTeam&&/^[a-z0-9]{1,16}$/i.test(linkedTeam))teamLink(linkedTeam.toUpperCase());
},{once:true});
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
 e.preventDefault();closeMenu();stopUpdates();const id=++lookup;
 let code=comp.elements.event.value.trim().toUpperCase();const numbers=comp.elements.teams.value.toUpperCase().split(/[\s,;]+/).filter(Boolean);
 clearTimeout(filterDelay);
 if(!code){mode='All';calendarView();return}
 const restoredEvent=resumeEvent;resumeEvent=null;
 rememberPanel(board.id,{code,teams:numbers.join(', '),section:restoredEvent?.section});
 currentCompetition.hidden=true;
 const explicit=requestedCopy;requestedCopy=null;
 directory.hidden=true;calendarId++;board.replaceChildren();cs.textContent='Loading divisions…';
 try{
 if(!/^(RE-V5RC|VE-V5)-\d{2}-\d{4,6}$/.test(code)){
  const matches=(await filteredCalendar()).filter(e=>simplify(e.name).includes(simplify(code)));
  if(matches.length!==1)throw Error('Choose a competition from the suggestions or enter its full code.');
  code=matches[0].sku;if(id!==lookup)return;comp.elements.event.value=code;
 }
 let snapshot=explicit;
 if(!snapshot&&!navigator.onLine){
  const cache=await copies();
  snapshot=await (await cache.match(copyKey(code)))?.json();
  if(!snapshot)throw Error('Offline. Clear search to view saved events.');
 }
 if(numbers.length&&!snapshot){
  const shared=await sharedEvents();if(id!==lookup)return;
  if(!shared.has(code)){directory.hidden=false;cs.textContent='This event is not listed for every selected team.';browse();return}
 }
 const ev=snapshot?.ev||(await api.get('events?sku='+encodeURIComponent(code))).data.find(t=>t.sku===code);
 if(!ev)throw Error('Event not found. Check the event code.');
 const loadGroups=()=>Promise.all((ev.divisions||[]).map(async d=>{
 const path='events/'+ev.id+'/divisions/'+d.id;
 const [matches,rankings]=await Promise.all([api.pages(path+'/matches').catch(()=>null),api.pages(path+'/rankings').catch(()=>null)]);
 return [d.name,(matches||[]).map(api.game).filter(g=>g.round!==1),new Map((rankings||[]).filter(r=>r.team?.name).map(r=>[r.team.name.toUpperCase(),r])),matches===null,rankings===null];
 }));
 const [teams,initial]=snapshot?[snapshot.teams,snapshot.groups.map(([name,games,ranks,...flags])=>[name,games,new Map(ranks),...flags])]:await Promise.all([api.pages('events/'+ev.id+'/teams').catch(()=>null),loadGroups()]);
 if(id!==lookup)return;
 cs.textContent='';
 const heading=add(board,'div',null,'rc-head');
 const title=add(heading,'div');add(title,'small',code);add(title,'h2',ev.name);bookmark(heading,code);
 const tabs=sections(board,'Event sections',[
  ['overview','Overview'],['teams','Registered teams'],['picks','Pick list'],['schedule','Match schedule'],['bracket','Bracket'],['predictions','Predictions'],['ratings','Ratings'],['skills','Skills'],['report','Post-event report']
 ]);

 const names=new Map((teams||[]).map(t=>[t.number?.toUpperCase(),t.team_name]));
 rememberCompetition({sku:code,name:ev.name||code});
 const trackPredictions=predictionTracker(tabs.predictions,ev,names,!!snapshot);
 const updateSkills=eventSkills(tabs.skills,teams,ev.id,snapshot);
 let current=initial;
 offlineActions(heading,snapshot,ev,teams,()=>current);
 const partners=partnerRatings(tabs,ev,code,()=>current);
 rosterPanel(teams,numbers,tabs.teams,pickList(tabs,code,names,partners),!!snapshot);
 const selectedTeams=new Set(numbers);
 let home=homeNumber(),personal=false;
 const live=add(title,'div',null,'event-watch');
 const status=add(live,'span');
 const label=add(live,'label'),alerts=add(label,'input');
 alerts.type='checkbox';
 const caption=add(label,'span');
 const hint=add(live,'span');
 hint.textContent='Checks every 65s while visible';
 let busy=false,dismissed='';
 const signature=data=>JSON.stringify(data,(_,value)=>value instanceof Map?[...value]:value);
 let previous=signature(initial);
 function alertTeam(){
  const n=homeNumber();
  if(!n||alerts.dataset.team!==n)alerts.checked=false;
  alerts.dataset.team=n;
  alerts.disabled=!n;
  caption.textContent=n?'Match alerts for '+n:'Set a team in Profile for alerts';
  hint.textContent=alerts.checked?'In-app only, with two matches or fewer ahead':'Checks every 65s while visible';
  notice.hidden=true;
  if(!alerts.checked)return;
  for(const [division,games,,failed] of current){
   if(failed)continue;
   const queue=games.filter(g=>!g.played&&!g.actual).sort(scheduleOrder);
   const ahead=queue.findIndex(g=>[...g.red,...g.blue].includes(n));
   if(ahead<0||ahead>2)continue;
   const g=queue[ahead],key=[division,g.id,g.name,n].join('/');
   if(key===dismissed)return;
   notice.replaceChildren();
   add(notice,'strong',[n,g.name,division,fieldTime(g),ahead?ahead+' ahead':'Up next'].filter(Boolean).join(' / '));
   add(notice,'button','Dismiss').onclick=()=>{dismissed=key;notice.hidden=true};
   notice.hidden=false;
   return;
  }
 }
 if(snapshot)live.remove();else refreshAlerts=alertTeam;
 alerts.onchange=()=>{dismissed='';alertTeam()};
 function checked(){
  status.textContent=current.some(g=>g[3]||g[4])?'Partial update. Retrying soon.':'Checked '+new Date().toLocaleTimeString();
 }
 function redraw(groups){
  const panels=[tabs.overview,tabs.schedule,tabs.ratings,tabs.bracket,tabs.report];
  const scrollAreas='.rc-scroll,.bracket-rail';
  const offsets=panels.map(p=>Array.from(p.querySelectorAll(scrollAreas),e=>[e.scrollLeft,e.scrollTop]));
  const expanded=panels.map(p=>Array.from(p.querySelectorAll('details'),e=>e.open));
  const active=document.activeElement;
  const controls=panels.map(p=>[...p.querySelectorAll('select,input')].map(e=>[e.value,e===active]));
  for(const panel of panels)panel.replaceChildren();
  renderGames(groups);
  panels.forEach((p,i)=>{
   const fields=[...p.querySelectorAll('select,input')];
   controls[i].forEach(([value,focused],j)=>{
    const e=fields[j];
    if(!e)return;
    if(e.value!==value){
     e.value=value;
     if(e.tagName==='SELECT'&&e.selectedIndex<0)e.selectedIndex=0;
     e.onchange?.();
    }
    if(focused)e.focus({preventScroll:true});
   });
   p.querySelectorAll('details').forEach((e,j)=>{e.open=expanded[i][j]??e.open});
   p.querySelectorAll(scrollAreas).forEach((e,j)=>{if(offsets[i][j])e.scrollTo(...offsets[i][j])});
  });
 }
 async function updateEvent(){
  if(id!==lookup||busy||document.hidden||($('competition').hidden&&!alerts.checked))return;
  busy=true;
  try{
   if(!$('competition').hidden)updateSkills();
   const next=await loadGroups();
   if(id!==lookup)return;
   next.forEach((g,i)=>{
    if(g[3]||(!g[1].length&&current[i][1].length)){
     g[1]=current[i][1];g[3]=true;
    }
    if(g[4])g[2]=current[i][2];
   });
   const sig=signature(next);
   if(sig!==previous){
    redraw(next);
    previous=sig;current=next;partners.refresh();
   }
   checked();alertTeam();
  }catch{if(id===lookup)status.textContent='Update failed. Retrying soon.'}
  finally{busy=false}
 }
 renderGames(initial);
 if(restoredEvent?.section&&tabs[restoredEvent.section])tabs.select(restoredEvent.section);
 else if(numbers.length)tabs.select('schedule');
 if(!snapshot){checked();alertTeam();eventTimer=setInterval(updateEvent,65000)}
 function renderGames(groups){
 trackPredictions(groups);
 eventReport(tabs.report,ev,groups,names,numbers[0],snapshot);
 const all=groups.flatMap(g=>g[1]);
 const played=all.filter(g=>g.played);
 eventInfo(ev,code,tabs.overview);
 cards(tabs.overview,{'Divisions':groups.length,'Registered':teams?.length??'—','Matches played':all.length?played.length+' / '+all.length:'—','High score':played.length?Math.max(...played.flatMap(g=>[g.r,g.b])):'—'});

 teamDashboard(tabs.overview,ev,groups,names);
 tabs.overview.prepend(tabs.overview.lastElementChild);
 eventSnapshot(tabs.overview,teams,groups,played,names);
 eliminationPanel(tabs.bracket,ev,groups,names);
 if(!all.length){
  add(tabs.schedule,'p','No schedule available yet.');
  add(tabs.ratings,'p','Ratings appear after qualification results are available.');
 }else if(!played.some(g=>g.round===2))add(tabs.ratings,'p','Waiting for qualification results.');
 const incomplete=groups.some(g=>g[3]);
 if(incomplete)add(tabs.schedule,'p','Some match schedules could not be loaded.');
 if(!all.length)return;
 const schedules=[];
 refreshSchedules=()=>{
  if(!tabs.schedule.isConnected||home===homeNumber())return;
  home=homeNumber();personal=false;
  for(const s of schedules)s.draw();
 };

 const scheduled=[...new Set(all.flatMap(g=>[...g.red,...g.blue]))].filter(Boolean)
  .sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
  .map(number=>({number,name:names.get(number)}));
 for(const [name,games,ranking] of groups){
 games.sort(scheduleOrder);
 const priorRecords=new Map(),rows=[];
 let waiting=0;
 const record=n=>(priorRecords.get(n)||[0,0,0]).join('\u2013');
 for(const g of games){
 const players=[...g.red,...g.blue];
 rows.push({g,players,ahead:waiting,records:players.map(n=>n+' '+record(n))});
 if(!g.played&&!g.actual)waiting++;
 if(g.round===2&&g.played){
  for(const n of new Set(players)){
   const counts=priorRecords.get(n)||[0,0,0];
   const margin=g.red.includes(n)?g.r-g.b:g.b-g.r;
   counts[margin>0?0:margin<0?1:2]++;
   priorRecords.set(n,counts);
  }
 }
 }
 if(!rows.length)continue;
 add(tabs.schedule,'h3',name+' · '+rows.length+' matches');
 const strength=scheduleStrength(games);
 const ranks=api.ratings(games).filter(r=>!numbers.length||numbers.includes(r.n));
 const field=[...strength.values()].filter(r=>!numbers.length||numbers.includes(r.n));
 if(ranks.length||field.length){
  const detail=add(tabs.ratings,'details');detail.open=true;
  add(detail,'summary',name+' · Qualification ratings · '+field.length+' teams');
  const ratingHelp=add(detail,'p','Estimates from two-team alliances. OPR estimates points scored, DPR estimates opponent points, and CCWM is their difference. Early results can be noisy.','hint');
  const standings=add(detail,'div');
  const sort=add(detail,'select');sort.setAttribute('aria-label','Sort division standings');
  const difficulty='Schedule strength';
  for(const key of ['Rank',difficulty,'CCWM','OPR','DPR','WP'])add(sort,'option',key);
  if(!ranks.length){
   sort.value=difficulty;
   for(const opt of sort.options)opt.disabled=opt.value!==difficulty;
  }
  const help=add(detail,'details');
  add(help,'summary','How schedule strength works');
  add(help,'p','Across all posted two-on-two qualifiers, subtract average partner win rate from average opponent win rate. Positive means a harder draw. The gap is in percentage points, not a prediction of your score.');
  add(help,'p','Only completed qualifiers in this division count toward win rates. For each team, we exclude all games it played in. Ties count half. We add one win and one loss per partner or opponent to temper short records.');
  add(help,'p','Coverage counts partner and opponent slots with independent results, including repeat appearances. Unknown slots use 50%. No coverage means no rating. Early estimates may change substantially.');
  detail.insertBefore(help,standings);
  const gap=r=>r?.strength==null?null:(r.strength>=0.05?'+':'')+fmt(Math.abs(r.strength)<0.05?0:r.strength)+' pp';
  const showRanks=()=>{
  standings.replaceChildren();
  const byStrength=sort.value===difficulty;
  ratingHelp.hidden=byStrength;
  if(byStrength){
   add(standings,'p','Hardest draw first. Positive gaps mean stronger opponents than partners. Check coverage before comparing teams.','hint');
   const ordered=field.slice().sort((a,b)=>(b.strength??-Infinity)-(a.strength??-Infinity)||a.n.localeCompare(b.n,'en',{numeric:true}));
   table(standings,['Team','Strength','Opponents','Partners','Coverage','Qualifiers','Rank'],ordered.map(r=>[
    r.n,gap(r),r.known?fmt(r.opponents)+'%':null,r.known?fmt(r.partners)+'%':null,
    r.known+' / '+r.slots,r.games,ranking.get(r.n)?.rank
   ]));
  }else{
  const value=r=>({Rank:ranking.get(r.n)?.rank??Infinity,WP:ranking.get(r.n)?.wp??-1,OPR:r.opr,DPR:r.dpr,CCWM:r.ccwm})[sort.value];
  const ordered=ranks.slice().sort((a,b)=>(['Rank','DPR'].includes(sort.value)?1:-1)*(value(a)-value(b)));
  table(standings,['Team','Rank','W–L–T','Strength','WP','AP','SP','OPR','DPR','CCWM'],ordered.map(r=>{
    const official=ranking.get(r.n);
    return [r.n,official?.rank,official?[official.wins,official.losses,official.ties].join('–'):record(r.n),gap(strength.get(r.n)),official?.wp,official?.ap,official?.sp,fmt(r.opr),fmt(r.dpr),fmt(r.ccwm)];
  }));
  }
  if(!byStrength){
   const th=standings.querySelector('th:nth-child(4)');
   th.replaceChildren();
   const button=add(th,'button','Schedule strength','rc-link');
   button.onclick=()=>{sort.value=difficulty;showRanks();sort.focus({preventScroll:true})};
  }
  for(const td of standings.querySelectorAll('tbody td:first-child')){
   const n=td.textContent;td.replaceChildren();profileLink(td,n);
  }
  };
  sort.onchange=showRanks;showRanks();detail.insertBefore(sort,help);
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
 const area=add(tabs.schedule,'section',null,'rc-panel');
 const line=add(area,'div',null,'rc-head');add(line,'h3','Match schedule');
 const mine=add(line,'button','My matches','my-matches');
 mine.type='button';
 mine.onclick=()=>{
  if(!home){$('profileView').click();$('profileForm').elements.team.focus();return}
  personal=!personal;update();
 };
 const pdf=add(line,'button','Download PDF');pdf.type='button';
 const stage=add(line,'select');stage.setAttribute('aria-label','Match status');
 for(const label of ['All matches','Completed','Upcoming'])add(stage,'option',label);
 const controls=add(area,'div',null,'rc-head schedule-filter');
 const picker=add(controls,'div',null,'schedule-picker');
 const chips=add(picker,'span',null,'schedule-chips');
 const input=add(picker,'input');input.type='search';input.spellcheck=false;
 picker.onclick=e=>{if(e.target===picker||e.target===chips)input.focus()};
 input.placeholder='Search team number or name';
 input.setAttribute('aria-label','Filter matches by team number');
 const mode=add(controls,'select');mode.setAttribute('aria-label','Team matching');
 add(mode,'option','Any team').value='any';add(mode,'option','All together').value='all';
 const clear=add(controls,'button','Clear teams');clear.type='button';
 const count=add(area,'small');count.setAttribute('role','status');
 add(area,'p','Select a match for projections and team stats. Prior W–L–T counts earlier qualifications in this division.','hint');
 const matches=add(area,'div');
 function draw(){
  const wanted=selectedTeams;
  mine.textContent=home?'My matches / '+home:'Choose team in Profile';
  mine.setAttribute('aria-pressed',String(personal));
  clear.disabled=!wanted.size&&!input.value;
  const shown=rows.filter(({g,players})=>{
   if(personal&&!players.includes(home))return false;
   if(stage.selectedIndex&&g.played!==(stage.selectedIndex===1))return false;
   return !wanted.size||(mode.value==='all'?[...wanted].every(n=>players.includes(n)):players.some(n=>wanted.has(n)));
  });
  pdf.disabled=!shown.length;
  pdf.onclick=()=>{
   const filters=[code,name,stage.value,personal?home:null,wanted.size?mode.selectedOptions[0].text+' '+[...wanted].join(', '):''].filter(Boolean);
   const file=eventPDF(ev.name||code,filters.join('   /   '),shown);
   saveEventPDF(file,code+'-'+name+'-schedule.pdf');
  };
  count.textContent=shown.length+' of '+rows.length+' matches';
  matches.replaceChildren();
  if(!shown.length){add(matches,'p','No matches fit these filters. Try another team or match status.');return}
  table(matches,['Match','Red','Score','Blue','Prior W–L–T'],shown.map(({g,players,records})=>[
   g.name,g.red.join(' + '),g.played?g.r+' – '+g.b:'Upcoming',g.blue.join(' + '),
   records.filter((_,i)=>!wanted.size||wanted.has(players[i])).join(' · ')
  ]));
  matches.querySelectorAll('tbody tr').forEach((tr,i)=>{
   const {g,players,ahead}=shown[i],cell=tr.cells[0];
   const ours=home&&players.includes(home);
   tr.classList.add('match-entry');cell.replaceChildren();
   const button=add(cell,'button',g.name+' ›','rc-link');
   if(fieldTime(g))add(cell,'small',fieldTime(g),'where-play');
   if(ours){
    tr.classList.add('home-game');
    const red=g.red.includes(home);
    for(const index of [1,3])tr.cells[index].dataset.role=(index===1)===red?'Your alliance':'Opponents';
    if(!g.played){
     const note=add(cell,'small',g.actual?'Started':ahead?ahead+' match'+(ahead===1?'':'es')+' ahead':'Up next','queue-position');
     note.title='Earlier unstarted matches across all fields in this division, including filtered rows.';
    }
   }
   button.onclick=()=>matchDetails(g,games,name,names);
   tr.onclick=e=>{if(!button.contains(e.target))button.click()};
  });
  matches.querySelectorAll('tbody tr').forEach((tr,i)=>{
   for(const [column,side] of [[1,'red'],[3,'blue']]){
    const cell=tr.cells[column];cell.replaceChildren();
    shown[i].g[side].forEach((n,j)=>{
     if(j)cell.append(' + ');
     const link=profileLink(wanted.has(n)||n===home?add(cell,'mark',null,'schedule-team'):cell,n,'schedule-profile');
     if(cell.dataset.role){
      const role=n===home?'You':cell.dataset.role==='Opponents'?'Opponent':'Partner';
      link.title=role;link.setAttribute('aria-label',n+' - '+role);
     }
    });
   }
  });
 }
 function renderChips(){
  chips.replaceChildren();
  for(const code of selectedTeams){
   const chip=add(chips,'span',code,'schedule-chip');
   chip.title=names.get(code)||code;
   const remove=add(chip,'button','×');remove.type='button';
   remove.setAttribute('aria-label','Remove '+code);
   remove.onclick=()=>{selectedTeams.delete(code);update();input.focus()};
  }
  input.placeholder=selectedTeams.size?'Add another team':'Search team number or name';
 }
 schedules.push({mode,draw,renderChips});
 function update(){
  for(const schedule of schedules){
   schedule.mode.value=mode.value;schedule.renderChips();schedule.draw();
  }
 }
 function choose(code){
  selectedTeams.add(code);input.value='';update();input.focus();
 }
 input.oninput=()=>{
  const parts=input.value.split(/[\s,;]+/);
  if(parts.length>1){
   const pending=[];
   for(const part of parts){
    const code=part.toUpperCase();
    if(scheduled.some(t=>t.number===code))selectedTeams.add(code);
    else if(part)pending.push(part);
   }
   input.value=pending.join(' ');update();
  }
  clear.disabled=!selectedTeams.size&&!input.value;
 };
 input.addEventListener('keydown',e=>{
  if(e.key==='Backspace'&&!e.repeat&&!e.isComposing&&!input.value&&selectedTeams.size){
   e.preventDefault();selectedTeams.delete([...selectedTeams].at(-1));update();
  }
 });
 mode.onchange=update;
 suggest(input,'team',false,{teams:scheduled,selected:selectedTeams,choose});
 clear.onclick=()=>{selectedTeams.clear();input.value='';update();input.focus()};
 stage.onchange=draw;renderChips();draw();
 }
 if(!tabs.ratings.childElementCount)add(tabs.ratings,'p','No ratings available for these teams.');
 }
 }catch(err){if(id===lookup)cs.textContent=err.message}
};
})();