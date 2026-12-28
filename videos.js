/* Public broadcasts and reviewed clips share the Teams player. */
window.RCVideos=(()=>{
 const root=document.getElementById('videos'), api=window.RCReplays;
 const add=(p,t,value,cls)=>{
  const e=document.createElement(t);
  if(cls)e.className=cls;
  if(value!=null)e.textContent=value;
  p.append(e);return e;
 };
 const button=(p,label,fn)=>{
  const b=add(p,'button',label);b.type='button';b.onclick=fn;return b;
 };
 const header=add(root,'div',null,'vbar');
 add(header,'h1','Videos').id='videosTitle';
 const tabs=add(header,'div',null,'vbuttons');
 const form=add(root,'form',null,'video-search'),fields={};
 const search=add(form,'div',null,'video-query');
 const filters=add(form,'details');
 const toggle=add(filters,'summary','More filters');
 const advanced=add(filters,'div',null,'video-extra');
 function field(key,label,options,hint){
  const l=add(['team','event'].includes(key)?search:advanced,'label',label),input=fields[key]=add(l,options?'select':'input');
  if(options)for(const item of options)input.add(new Option(item,item.startsWith('All ')?'':item));
  else {input.type=key==='date'?'date':'search';input.placeholder=hint||''}
 }
 field('event','Competition',null,'Title or SKU');
 field('team','Teams',null,'2862B, 1234A');
 field('join','In the same match',['Any','All']);
 field('season','Season',['All seasons','2026–27']);
 field('date','Event date');
 field('round','Round',['All rounds','Qualification','Elimination','Final']);
 field('timing','Timing',['All statuses','Verified only','Calibrated','Match found','Estimated','Unverified','Needs review']);
 const summary=add(root,'div',null,'vbar'),count=add(summary,'b');
 count.setAttribute('role','status');
 const clear=button(summary,'Clear all',()=>{form.reset();filters.open=false;type='All videos';change()});
 const selected=add(root,'small'),notice=add(root,'div',null,'vnotice');
 const player=add(root,'div');add(player,'div',null,'replay-list');
 const results=add(root,'div',null,'video-results');
 let type='All videos',active=false,restoring=false,serial=0,delay,cache;
 const modes=['All videos','Full streams','Match clips'];
 for(const name of modes)button(tabs,name,()=>{type=name;change()});
 const valid=id=>/^[-\w]{11}$/.test(id||'')&&id!=='dejfCm5zZVg';
 const day=s=>s?.slice(0,10)||'';
 const supernova='RE-V5RC-26-4961';
 const open=new Set();
 async function library(){
  const [ok,catalog,calendar]=await Promise.all([api.loadVideoIndex(),api.dailyGet('catalog'),RCStats.calendar().catch(()=>null)]);
  const events=new Map(),owners=new Map(),errors=[];
  if(!ok||!catalog?.events||!calendar)errors.push('Some video data is unavailable. Results may be incomplete.');
  const dates=new Map(calendar?.map(e=>[e.sku,e]));
  function record(e,v){
   if(!valid(v.id)||!(Date.parse(v.end)>Date.parse(v.start)))return;
   const owner=owners.get(v.id);
   if(owner&&owner!==e){
    owner.streams.delete(v.id);errors.push('Conflicting recording held for review · '+v.id);return;
   }
   owners.set(v.id,e);e.streams.set(v.id,v);
   if(!e.date)e.date=day(v.start);
  }
  const index=window.RCReplayIndex?.events||{};
  for(const sku of new Set([...Object.keys(index),...Object.keys(catalog?.events||{})])){
   const meta=catalog?.events?.[sku],info=dates.get(sku);
   const e={sku,name:meta?.name||info?.name||sku,date:info?.date,channel:index[sku]?.channel,streams:new Map(),games:new Map(),meta};
   events.set(sku,e);
   for(const b of index[sku]?.broadcasts||[])record(e,b);
   if(sku===supernova){
    e.date='2026-11-07';e.channel='Supernova Robotics';
    record(e,{id:'j-dU0etZXFE',start:'2026-11-08T00:27:15Z',end:'2026-11-08T01:41:54Z'});
   }
  }
  return {events,errors,record};
 }
 function insert(e,g){
  if(!g.actual||!g.red?.length||!g.blue?.length)return;
  const old=e.games.get(String(g.id));
  if(old){
   if(['red','blue'].some(c=>[...old[c]].sort().join()!==[...g[c]].sort().join()))old.conflict=true;
   return;
  }
  e.games.set(String(g.id),{...g,code:e.sku,event:e.name,time:g.actual});
  e.date ||= day(g.actual);
 }
 async function detail(e,lib){
  if(e.loaded)return;
  if(e.meta?.total){
   await api.loadDaily([{code:e.sku}]);
   const d=api.detail(e.sku);
   if(!d)throw Error();
   for(const b of Object.values(d.sources||{}))if(b.approved)lib.record(e,b);
   for(const [id,r] of Object.entries(d.rows)){
    if(String(r.id)!==id)continue;
    const b=d.sources?.[r.clip?.id];
    if(b&&b.id===r.clip.id&&['verified','calibrated','located'].includes(r.confidence)&&api.dailyClip({...r,code:e.sku}).id)lib.record(e,b);
    insert(e,r);
   }
  }else{
   const event=(await RCStats.get('events?sku='+encodeURIComponent(e.sku))).data.find(x=>x.sku===e.sku);
   if(!event?.divisions?.length)throw Error();
   for(const d of event.divisions){
    const rows=await RCStats.pages('events/'+event.id+'/divisions/'+d.id+'/matches');
    rows.map(RCStats.game).filter(g=>g.played&&g.round!==1).forEach(g=>insert(e,g));
   }
  }
  e.loaded=true;
 }
 function mapping(e,g){
  const t=window.RCReplayTiming?.[g.id],c=g.clip;
  if(g.conflict||t?.hold||g.hold||t&&(t.sku!==e.sku||Date.parse(t.actual)!==Date.parse(g.actual)||t.id&&c&&
    (t.id!==c.id||t.at!==c.at||t.end!==c.end)))return {status:'Needs review',reason:'Timing hold or conflicting records'};
  const direct=window.RCReplayIndex?.matches?.[g.id];
  if(g.confidence==='direct'&&valid(direct?.id)&&!c)return {status:'Match video',clip:{id:direct.id,at:null,kind:'Match video'},reason:'Direct match recording'};
  const v=e.streams.get(c?.id),b=api.detail(e.sku)?.sources?.[c?.id];
  const checked=api.dailyClip(g);
  if(!v||!b||b.id!==c.id||checked?.id!==c.id||!(c.end<=(Date.parse(b.end)-Date.parse(b.start))/1000))
   return {status:'Needs review',reason:g.reason||'No approved timestamp'};
  const status=g.confidence==='located'?'Match found':g.confidence==='verified'?'Verified':g.confidence==='calibrated'?'Calibrated':'Estimated';
  return {status,clip:{...c,kind:status+' replay'},reason:g.reason||b.evidence};
 }
 function watch(g,v){
  api.play({...g,actual:null},v,()=>{},player);
  player.querySelector('button')?.focus({preventScroll:true});
 }
 function row(p,{g,m}){
  const line=add(p,'div',null,'vrow'),left=add(line,'div');
  add(left,'b',g.name+' · '+m.status);add(left,'small',api.matchDate(g));
  const teams=add(left,'div');
  add(teams,'span',g.red.join(' + '),'vred');add(teams,'span',' vs ');add(teams,'span',g.blue.join(' + '),'vblue');
  if(m.reason){const why=add(left,'details');add(why,'summary','Timing notes');add(why,'small',m.reason)}
  if(!m.clip){
   if(m.previews?.length){
    const actions=add(line,'div',null,'vbuttons');
    for(const v of m.previews)button(actions,v.at==null?'Unverified stream': 'Preview '+api.stamp(v.at),()=>watch(g,v));
   }
   return;
  }
  const actions=add(line,'div',null,'vbuttons');
  button(actions,m.clip.at==null?'Watch match':'Watch '+api.stamp(m.clip.at),()=>watch(g,m.clip));
  button(actions,'Review match',()=>api.grab(g,m.clip));
  try{
   const saved=JSON.parse(localStorage.getItem('rc.clip.'+g.id));
   if(valid(saved?.id)&&Number.isFinite(saved.at)&&saved.at>=0&&saved.end>saved.at)
    button(actions,'My saved clip',()=>api.grab(g,{...saved,kind:'Saved clip'}));
  }catch{}

 }
 function stream(p,e,b,i,rows,possible){
  const line=add(p,'div',null,'vrow'),left=add(line,'div');
  const name=e.streams.size>1?'Part '+(i+1):'Full broadcast';
  add(left,'b',name);if(e.channel)add(left,'small',e.channel);
  const actions=add(line,'div',null,'vbuttons');
  button(actions,'Watch stream',()=>watch({name,event:e.name},{id:b.id,at:null,kind:'Full stream'}));
  const link=add(actions,'a','YouTube ↗');link.href='https://www.youtube.com/watch?v='+b.id;link.target='_blank';link.rel='noopener';
  if(possible)return;
  const d=add(p,'details'),key=e.sku+b.id;
  const verified=rows.filter(r=>r.m.clip?.id===b.id&&r.m.status==='Verified').length;
  add(d,'summary',verified?'Match details · '+verified+' verified':'Match details');
  const show=()=>{
   const mapped=rows.filter(r=>r.m.clip?.id===b.id);
   if(!mapped.length)add(d,'small','No approved match timestamps for this recording.');
   mapped.forEach(r=>row(d,r));
  };
  if(open.has(key)){d.open=true;show()}
  d.ontoggle=()=>{
   if(!d.isConnected)return;
   if(!d.open){open.delete(key);return}
   if(open.has(key))return;open.add(key);
   if(!e.loaded)render();else if(d.childElementCount===1)show();
  };
 }
 async function render(y){
  const token=++serial;
  count.textContent='Loading videos…';
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.textContent===type));
  const f=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]));
  const teams=[...new Set(f.team.toUpperCase().split(/[,\s]+/).filter(Boolean))];
  const extra=[f.join==='All'?'All teams':'',f.season,f.date,f.round,f.timing].filter(Boolean);
 toggle.textContent='More filters'+(extra.length?' ('+extra.length+')':'');
 selected.textContent=extra.join(' · ');
 clear.hidden=!extra.length&&!f.team&&!f.event&&type===modes[0];
  const lib=await (cache ||= library());
  if(token!==serial)return;
  const errors=new Set(lib.errors.filter(x=>!x.startsWith("Conflicting")));
  const events=[...lib.events.values()].filter(e=>(e.name+' '+e.sku).toLowerCase().includes(f.event.toLowerCase()));
  const needed=events.filter(e=>!e.loaded&&(e.meta?.total&&(f.timing||teams.length||f.round||e.meta.suggestions||e.meta.total>e.meta.review||e.streams.size)||
   [...e.streams.keys()].some(id=>open.has(e.sku+id))));
  await Promise.all(Array.from({length:4},async()=>{
   while(needed.length&&token===serial){
    const e=needed.shift();
    try{await detail(e,lib)}catch{errors.add('Some match details are unavailable.')}
   }
  }));
  if(token!==serial)return;
  if(teams.length&&events.some(e=>e.streams.size&&!e.meta?.total)){
   await Promise.all(teams.slice(0,12).map(async n=>{
    try{
     const profile=await RCStats.profile(n);
     for(const g of profile.games){
      const e=lib.events.get(g.code);
      if(e&&!e.meta?.total&&g.played&&g.round!==1)insert(e,g);
     }
    }catch{errors.add('Some team histories are unavailable.')}
   }));
   if(teams.length>12)errors.add('Team history lookup limited to the first 12 teams.');
  }
  if(token!==serial)return;
  results.replaceChildren();notice.replaceChildren();
  for(const msg of new Set([...errors,...lib.errors]))add(notice,'small',msg);
  if(errors.size)button(notice,'Retry',()=>{cache=null;render()});
  let streams=0,matches=0,pending=0,possibleCount=0;
  const filtered=teams.length||f.round||f.timing;
  const cards=[];
 const priority=({m})=>({'Verified':8,'Match video':7,'Calibrated':6,'Match found':5,'Estimated':4}[m.status]||
  (m.previews?.some(v=>v.at!=null)?2:m.previews?.length?1:0));
  for(const e of events.sort((a,b)=>(b.date||'').localeCompare(a.date||''))){
   if(f.date&&f.date!==e.date||f.season&&!(e.date>='2026-05-01'&&e.date<'2027-06-01'))continue;
   const rows=[];
   for(const g of e.games.values()){
    const played=[...g.red,...g.blue].map(n=>n.trim().toUpperCase());
    if(teams.length&&!teams[f.join==='All'?'every':'some'](n=>played.includes(n)))continue;
    if(f.round&&f.round!==(g.round===2?'Qualification':g.round===5?'Final':'Elimination'))continue;
    const m=mapping(e,g);
    if(!m.clip)m.previews=api.previews(g);
    if(f.timing==='Unverified'?!m.previews?.length:f.timing&&!f.timing.startsWith(m.status))continue;
    rows.push({g,m});
   }
   rows.sort((a,b)=>priority(b)-priority(a)||api.matchOrder(a.g,b.g));
   // In clip view, group across events by evidence before breaking ties by date.
   const tiers=type==='Match clips'?[...new Set(rows.map(priority))].map(rank=>rows.filter(r=>priority(r)===rank)):[rows];
   for(const tier of tiers){
    const clips=tier.filter(r=>r.m.clip),held=tier.filter(r=>!r.m.clip&&!r.m.previews?.length);
    const previews=tier.filter(r=>r.m.previews?.length);
    const feeds=new Map();
    for(const r of previews)for(const v of r.m.previews)feeds.set(v.id,v);
    const parts=[...e.streams.values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
    const direct=parts.filter(b=>!filtered||rows.some(r=>r.m.clip?.id===b.id));
    const possible=filtered&&held.length&&type!=='Match clips'?parts.filter(b=>!direct.includes(b)):[];
    const showPending=f.timing==='Needs review'||teams.length||f.round||e.streams.size;
    if(!previews.length&&type==='Full streams'&&!direct.length&&!possible.length)continue;
    if(!previews.length&&!clips.length&&(!direct.length||type==='Match clips')&&!possible.length&&!(showPending&&held.length&&type!=='Full streams'))continue;
    const playable=(type!=='Match clips'&&direct.length)||possible.length||clips.length||previews.length;
    const card=document.createElement('article');
    const verified=clips.filter(r=>r.m.status==='Verified').length;
    const rank=Math.max(tier.length?priority(tier[0]):0,direct.length&&type!=='Match clips'?3:0,possible.length?1:0);
    cards.push({card,rank,verified});
    const badge=add(card,'span',verified?verified+' verified':rank===7?'Match video':rank>=4?tier[0].m.status:rank===3?'Broadcast':playable?'Unverified':'Needs review','video-badge');
    if(verified)badge.classList.add('verified');
    add(card,'small',[e.date,e.sku].filter(Boolean).join(' · '));add(card,'h2',e.name);
    if(tier===tiers[0])streams+=direct.length;
    matches+=clips.length;
    if(type!=='Match clips'){
     const best=b=>priority(rows.find(r=>r.m.clip?.id===b.id)||{m:{}});
     direct.sort((a,b)=>best(b)-best(a));
     direct.forEach(b=>stream(card,e,b,parts.indexOf(b),rows,false));
    }
    if(type!=='Full streams')clips.filter(r=>type==='Match clips'||r.m.status==='Match video').forEach(r=>row(card,r));
    if(possible.length){
     possibleCount+=possible.length;
     add(card,'p','Possible event streams · no confirmed match timestamp or team appearance');
     possible.forEach(b=>stream(card,e,b,parts.indexOf(b),rows,true));
    }
    if(previews.length){
     const section=add(card,'div');
     add(section,'small','Unverified · Check the teams and timing before reviewing.');
     const actions=add(section,'div',null,'vbuttons');
     if(type!=='Match clips')for(const [id] of feeds){
      if(direct.some(b=>b.id===id)||possible.some(b=>b.id===id))continue;
      possibleCount++;
      button(actions,'Unverified stream '+(actions.childElementCount+1),()=>watch({name:e.name},{id,at:null,kind:'Unverified stream'}));
     }
     if(type!=='Full streams'){
      pending+=previews.length;
      const group=add(section,'details');
      add(group,'summary','Unverified previews ('+previews.length+')');
      const show=()=>{if(group.open&&group.childElementCount===1)previews.forEach(r=>row(group,r))};
      group.ontoggle=show;
      if(type==='Match clips'&&previews.length<=5||f.timing==='Unverified'){group.open=true;show()}
     }
    }
    if(showPending&&held.length&&type!=='Full streams'){
     pending+=held.length;
     const d=add(card,'details');add(d,'summary',held.length+' matches need review · no approved clip');
     d.ontoggle=()=>{if(d.open&&d.childElementCount===1)held.forEach(r=>row(d,r))};
    }
   }
  }
  // Stable sort preserves newest event first for equal evidence.
  cards.sort((a,b)=>b.rank-a.rank||b.verified-a.verified);
  let previous=-1;
  for(const {card,rank} of cards){
   if(type==='Match clips'&&rank!==previous){
    add(results,'h3',['Needs review','Unverified streams','Unverified previews','Broadcasts','Estimated timing','Match found','Calibrated timing','Direct match videos','Verified clips'][rank]);
    previous=rank;
   }
   results.append(card);
  }
  count.textContent=streams+(streams===1?' recording':' recordings')+' · '+matches+(matches===1?' match clip':' match clips')+(possibleCount?' · '+possibleCount+' possible streams':'')+(pending?' · '+pending+' need review':'');
  if(!results.children.length)add(results,'p','No videos match these filters. Try another team or clear all filters.');
  if(y!=null)requestAnimationFrame(()=>{if(token===serial&&active)scrollTo(0,y)});
 }
 function url(on){
  const u=new URL(location.href);
  for(const k of ['view','type',...Object.keys(fields)])u.searchParams.delete(k);
  if(on){
   u.searchParams.set('view','videos');
   if(type!==modes[0])u.searchParams.set('type',type);
   for(const [k,v] of Object.entries(fields))if(v.value&&v.value!=='Any')u.searchParams.set(k,v.value);
  }
  return u;
 }
 function change(){
  if(player.querySelector('.rc-watch'))api.close();
  clearTimeout(delay);serial++;
  history.replaceState(history.state,'',url(true));
  delay=setTimeout(()=>render(),280);
 }
 form.oninput=change;form.onsubmit=e=>e.preventDefault();
 function view(name){
  if(active===(name==='videos'))return;
  active=name==='videos';
  if(!active){
   clearTimeout(delay);serial++;if(player.querySelector('.rc-watch'))api.close();
   if(!restoring){
    history.replaceState({videosY:scrollY},'',location.href);
    history.pushState({other:name},'',url(false));
   }
   return;
  }
  api.close();
  if(!restoring){
   const previous=document.querySelector('nav [aria-pressed=true]')?.id?.replace(/View$/,'')||'review';
   history.replaceState({...history.state,other:previous},'',location.href);
   history.pushState({},'',url(true));
  }
  render(restoring?history.state?.videosY:0);
 }
 function restore(){
  const q=new URLSearchParams(location.search),on=q.get('view')==='videos';
  if(!on&&!active)return;
  restoring=true;
  if(on){
   form.reset();
   for(const [k,v] of Object.entries(fields))if(q.has(k))v.value=q.get(k);
   type=modes.includes(q.get('type'))?q.get('type'):modes[0];
   if(active)render(history.state?.videosY);else document.getElementById('videosView').click();
  }else document.getElementById((history.state?.other||'review')+'View')?.click();
  restoring=false;
 }
 addEventListener('popstate',restore);queueMicrotask(restore);
 return {view};
})();
