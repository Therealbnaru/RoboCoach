// Match IDs link every participant to the same replay. Only the active player loads YouTube.
window.RCReplays = (() => {
 const el=(parent,tag,label,cls)=>{
  const x=document.createElement(tag);
  if(label!=null)x.textContent=label;
  if(cls)x.className=cls;
  if(tag==='button')x.type='button';
  parent.append(x);return x;
 };
 const videoId=url=>{
  try{
   const u=new URL(url),host=u.hostname.replace(/^(www|m|music)\./,'');
   const id=host==='youtu.be'?u.pathname.slice(1):host==='youtube.com'?
    (u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]+)/)?.[1]):'';
   return /^[\w-]{11}$/.test(id||'')?id:null;
  }catch{return null}
 };
 const stamp=t=>[Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(v=>String(v).padStart(2,'0')).join(':');
 const seconds=s=>{
  if(!/^(?:\d{1,2}:)?\d{1,3}:[0-5]\d$/.test(s))return NaN;
  const parts=s.split(':').map(Number);
  if(parts.length===3&&parts[1]>59)return NaN;
  return parts.reduce((a,b)=>60*a+b,0)
 };
 const key=g=>'rc.video.1.'+g.code+'.'+g.time.slice(0,10)+'.'+g.division;
// Public records contain team numbers, match timing and reviewed video IDs only.
const dailyRoot='https://raw.githubusercontent.com/Therealbnaru/RoboCoach-Videos/replay-data/';
let indexRequest;
function loadVideoIndex(){
 if(!indexRequest){
  indexRequest=Promise.all(['replay-index','replay-timing'].map(async name=>{
   const response=await fetch('https://raw.githubusercontent.com/Therealbnaru/RoboCoach-Videos/main/'+name+'.js',{signal:AbortSignal.timeout(8000),credentials:'omit'});
   if(!response.ok)throw Error('Video index unavailable');
   const source=await response.text();
   return JSON.parse(source.slice(source.indexOf('=')+1).trim().replace(/;$/,''));
  })).then(([index,timing])=>{
   window.RCReplayIndex=index;
   window.RCReplayTiming=timing;
   return true;
  }).catch(()=>{indexRequest=null;return false});
 }
 return indexRequest;
}
const dailyRequests=new Map(),dailyEvents=new Map();
function dailyGet(name,revision=""){
 const request=name+":"+revision;
 if(!dailyRequests.has(request)){
  const pending=fetch(dailyRoot+name+'.json'+(revision?'?rev='+encodeURIComponent(revision):''),{signal:AbortSignal.timeout(6500),credentials:'omit'})
    .then(r=>{if(!r.ok)throw Error('Daily replay data unavailable');return r.json()})
    .catch(()=>{dailyRequests.delete(request);return null});
  dailyRequests.set(request,pending);
 }
 return dailyRequests.get(request);
}
let pointsRequest;
function applyPoints(event,rows,points){
 for(const [mid,r] of Object.entries(rows)){
  const a=points?.[mid];
  if(!Array.isArray(a)||r.confidence!=='review'||r.reason!=='Needs source and timing confirmation'||r.previous||r.hold||r.clip||r.conflict)continue;
  const [sku,id,at,proposal,actual,name,red,blue]=a,b=event.sources?.[id];
  if(sku!==event.sku||!b||b.id!==id||!Number.isSafeInteger(at)||at<0||Math.abs(at-proposal)>300||
    r.proposal?.id!==id||r.proposal.at!==proposal||r.actual!==actual||r.name!==name||
    r.candidates?.join()!==id||r.discovered?.some(x=>x!==id)||window.RCReplayTiming?.[mid]||window.RCReplayIndex?.matches?.[mid]||
    JSON.stringify([red,blue])!==JSON.stringify([r.red,r.blue]))continue;
  const duration=Math.floor((Date.parse(b.end)-Date.parse(b.start))/1000);
  if(!(at<duration))continue;
  rows[mid]={...r,confidence:'located',clip:{id,at,end:Math.min(duration,at+140),duration},reason:'Qualification number matched. Playback may start mid-match.'};
 }
}
async function loadDaily(games){
 pointsRequest??=fetch('https://raw.githubusercontent.com/Therealbnaru/RoboCoach-Videos/main/replay-daily/match-points.json',{signal:AbortSignal.timeout(4500),credentials:'omit'}).then(r=>r.ok?r.json():{}).catch(()=>({}));
 const catalog=await dailyGet('catalog');
 if(!catalog?.events)return false;
 await Promise.all([...new Set(games.map(g=>g.code))].filter(sku=>/^(RE-V5RC|VE-V5)-26-\d{4,6}$/.test(sku)&&catalog.events[sku]?.total).map(async sku=>{
  const event=await dailyGet(sku,catalog.events[sku].config+"-"+catalog.events[sku].checked+'-c'+(catalog.events[sku].calibrated||0));
  if(event?.schema===1&&event.sku===sku&&event.rows){
   const rows={...event.rows};
   for(const [id,c] of Object.entries(event.calibrations||{})){
    const r=rows[id],b=event.sources?.[c?.id];
    if(!r||r.confidence!=='review'||r.previous||r.clip||r.hold||!b||r.proposal?.id!==c.id||
       !Array.isArray(c.anchors)||c.anchors.length!==2||!Number.isInteger(c.correction)||
       Math.abs(c.correction)>10||c.at!==r.proposal.at+c.correction||c.end!==c.at+140||
       !(c.end<=(Date.parse(b.end)-Date.parse(b.start))/1000))continue;
    const [left,right]=c.anchors.map(k=>event.rows[k]);
    if(![left,right].every(a=>a?.confidence==='verified'&&a.clip?.id===c.id&&a.division===r.division)||
       !(left.clip.at<c.at&&c.at<right.clip.at))continue;
    rows[id]={...r,confidence:'calibrated',clip:{id:c.id,at:c.at,end:c.end},reason:c.reason,anchors:c.anchors};
   }
   applyPoints(event,rows,await pointsRequest);
   dailyEvents.set(sku,{...event,rows});
  }
 }));
 return true;
}
// Set to false to withdraw previews without changing the replay database.
const showPreviews=true;
function previews(g){
 const d=dailyEvents.get(g.code),r=d?.rows?.[g.id];
 if(!showPreviews||!r||r.confidence!=='review'||g.conflict||g.hold||r.clip||
    /manual hold|correction|conflict|changed saved/i.test(r.reason||'')||
    r.id!==Number(g.id)||Date.parse(r.actual)!==Date.parse(g.actual)||r.division!==Number(g.division))return [];
 for(const side of ['red','blue']){
  if(!r[side]?.length||!Array.isArray(g[side])||[...g[side]].sort().join('|')!==[...r[side]].sort().join('|'))return [];
 }
 const p=r.proposal,result=[];
 const ids=new Set([p?.id,...(r.candidates||[]),...(r.discovered||[])]);
 for(const id of ids){
  if(!/^[\w-]{11}$/.test(id||'')||id==='dejfCm5zZVg')continue;
  const b=d.sources?.[id],duration=(Date.parse(b?.end)-Date.parse(b?.start))/1000;
  const timed=p?.id===id&&Number.isSafeInteger(p.at)&&p.at>=0&&Number.isSafeInteger(p.end)&&p.end>p.at&&p.end<=duration;
  if(timed)result.push({id,at:p.at,end:p.end,kind:'Unverified preview'});
  else if(b||d.suggestions?.some(s=>s.id===id))result.push({id,at:null,kind:'Unverified stream'});
 }
 return result;
}
function dailyClip(g){
 const r=dailyEvents.get(g.code)?.rows[g.id];
 if(!r)return null;
 const hold={kind:'Check timing'};
 if(r.id!==Number(g.id)||!g.actual||Date.parse(r.actual)!==Date.parse(g.actual)||Number(g.division)!==r.division)return hold;
 for(const color of ['red','blue']){
  if(!Array.isArray(g[color])||!Array.isArray(r[color])||[...g[color]].sort().join('|')!==r[color].join('|'))return hold;
 }
 const c=r.clip;
 if(!c||!['verified','estimated','calibrated','located'].includes(r.confidence)||!/^[-\w]{11}$/.test(c.id)||!Number.isSafeInteger(c.at)||!Number.isSafeInteger(c.end)||c.at<0||c.end<=c.at)return hold;
 if(r.confidence==='located')return window.RCReplayTiming?.[r.id]||window.RCReplayIndex?.matches?.[r.id]?hold:{...c,kind:'Match found'};
 if(r.confidence==='calibrated'){
  if([r.id,...r.anchors].some(id=>window.RCReplayTiming?.[id]||window.RCReplayIndex?.matches?.[id]))return hold;
  return {...c,kind:'Calibrated replay'};
 }
 if(r.confidence==='verified')return {...c,kind:'Verified replay'};
 const b=dailyEvents.get(g.code).sources?.[c.id];
 if(!b?.approved)return hold;
 const at=Math.round((Date.parse(g.actual)-Date.parse(b.start))/1000)+b.offset;
 const duration=Math.floor((Date.parse(b.end)-Date.parse(b.start))/1000);
 if(!Number.isInteger(at)||!Number.isFinite(duration)||at<0||Math.max(0,at-5)!==c.at||at+135!==c.end||c.end>duration)return hold;
 return {id:c.id,at,duration,kind:'Estimated'};
}
 const sunshineEvent='RE-V5RC-26-4952',sunshineVideo='o2bHFNjSfkM';
 let sunshinePoints={},sunshinePending,sunshineChecked=0;
 function refreshSunshine(){
  if(sunshinePending)return sunshinePending;
  if(Date.now()-sunshineChecked<20000)return Promise.resolve();
  sunshineChecked=Date.now();
  const url='https://raw.githubusercontent.com/Therealbnaru/RoboCoach-Videos/main/replay-daily/sunshine-2026.json?rev='+Math.floor(Date.now()/30000);
  sunshinePending=fetch(url,{cache:'no-store',signal:AbortSignal.timeout(9000)})
   .then(r=>r.ok?r.json():null).then(feed=>{
    if(feed?.event===sunshineEvent&&feed.video===sunshineVideo&&feed.matches)sunshinePoints=feed.matches;
   }).catch(()=>{}).finally(()=>{sunshinePending=null});
  return sunshinePending;
 }
 function sunshineClip(g){
  if(g.code!==sunshineEvent||window.RCReplayTiming?.[g.id])return;
  const n=/^Qualifier #(\d+)$/.exec(g.name)?.[1],p=sunshinePoints[n];
  if(!n||!Number.isSafeInteger(p?.at)||p.at<0||p.at>86400)return;
  for(const side of ['red','blue']){
   if(!Array.isArray(g[side])||!Array.isArray(p[side])||p[side].length!==2||
      [...g[side]].sort().join('|')!==[...p[side]].sort().join('|'))return;
  }
  return {id:sunshineVideo,at:p.at,kind:'Match found · '+stamp(p.at)};
 }
 function source(g){
  const db=window.RCReplayIndex||{},event=db.events?.[g.code]||{};
  let clip=db.matches?.[g.id],custom;
  try{custom=JSON.parse(localStorage.getItem('rc.clip.'+g.id));
   if(custom)clip=custom;
   if(clip?.id&&/^[\w-]{11}$/.test(clip.id))return {...clip,kind:custom?'Saved clip':'Match video'};
   const sync=JSON.parse(localStorage.getItem(key(g)));
   if(sync&&/^[\w-]{11}$/.test(sync.id)&&g.actual){
    const at=sync.at+Math.round((Date.parse(g.actual)-sync.time)/1000);
    if(at>=0&&Number.isFinite(at))return {id:sync.id,at,kind:sync.match===g.id?'Synced':'Estimated'};
   }
  }catch{}
  if(clip?.id&&/^[\w-]{11}$/.test(clip.id))return {...clip,kind:'Match video'};
  const daily=dailyClip(g);
  if(daily)return daily;
  const ms=Date.parse(g.actual);
  const timing=window.RCReplayTiming?.[g.id];
  const same=timing?.sku===g.code&&Date.parse(timing?.actual)===ms;
  if(same&&timing.hold)return {kind:'Check timing'};
  const runs=event.broadcasts?.filter(x=>ms>=Date.parse(x.start)&&ms<Date.parse(x.end));
  if(runs?.length>1)return {kind:'Check timing'};
  const run=runs?.length===1?runs[0]:null;
  if(run){
   const at=Math.round((ms-Date.parse(run.start))/1000);
   const duration=Math.floor((Date.parse(run.end)-Date.parse(run.start))/1000);
   const start=Math.max(0,at-5),end=Math.min(duration,at+135);
   if(end-start<135)return {kind:'Check timing'};
   const verified=same&&timing.id===run.id&&timing.at===start&&timing.end===end;
   return {id:run.id,at,duration,kind:verified?'Verified replay':'Estimated'};
  }
  return sunshineClip(g)||{kind:'Unavailable'};
 }
 let active;
 document.addEventListener('keydown',e=>{if(e.key==='Escape')active?.close()});
 document.addEventListener('click',e=>{if(active&&!active.panel.getClientRects().length)active.close()});
 function grab(g,v){
  active?.close();
  window.openMatchReplay(v.id,g.id,g.name+' · '+g.event,v.at==null?0:Math.max(0,v.at-(v.end?0:5)),v.at==null?null:(v.end||Math.min(v.duration??Infinity,v.at+135)));
 }
 function play(g,v,refresh,box){
  active?.close();
  const d=el(box,'section',null,'rc-watch');
  box.querySelector('.replay-list').before(d);
  const head=el(d,'div',null,'replay-head');el(head,'b',g.name+' · '+v.kind);
  const close=el(head,'button','Close ×');
  active={panel:d,close(){clearInterval(check);player?.destroy();d.remove();active=null}};
  close.onclick=active.close;
  el(d,'p',g.event);const frame=el(d,'iframe');frame.title=g.name+' match replay';
  frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
  let player;
  const sync=el(d,'button','Sync this match to current playback time');
  sync.hidden=!g.actual||!g.code||v.kind==='Match video'||v.kind==='Saved clip'||v.kind==='Verified replay';
  sync.disabled=true;
  const note=el(d,'small');
  if(!sync.hidden)note.textContent=(v.kind==='Estimated'?'Estimated from broadcast timing. ':'')+'Pause at the start of '+g.name+' to estimate the rest of this session.';
  if(v.kind.startsWith('Match found')){sync.hidden=true;note.textContent='Playback may start mid-match. Use −10s or +10s to adjust.'}
  const origin='https://www.youtube-nocookie.com';
  if(!window.YT&&!document.getElementById('rc-yt-api')){
   const script=el(document.head,'script');script.id='rc-yt-api';script.src='https://www.youtube.com/iframe_api';
  }
  let check;
  function attach(){
   const fallback=()=>{note.textContent="Playback unavailable here. ";const link=el(note,"a","Open on YouTube");link.href="https://www.youtube.com/watch?v="+v.id+"&t="+Math.max(0,at||0);link.target="_blank";link.rel="noopener"};
   clearInterval(check);let tries=0;
   check=setInterval(()=>{
    if(!d.isConnected||++tries>80){clearInterval(check);if(d.isConnected)fallback();return}
    if(window.YT?.Player){
     clearInterval(check);
     player=new YT.Player(frame,{events:{onReady:()=>{sync.disabled=false},onError:fallback}});
    }
   },150)
  }
  sync.onclick=()=>{
   const position=Math.floor(player?.getCurrentTime());
   if(!Number.isFinite(position))return;
   if(position==null||!confirm('Use '+stamp(position)+' for '+g.name+' and estimate other matches in this division on '+g.time.slice(0,10)+'?'))return;
   try{
    localStorage.setItem(key(g),JSON.stringify({id:v.id,at:position,time:Date.parse(g.actual),match:g.id}));
    at=position;refresh();note.textContent='Synced at '+stamp(position)+' on this device.';
   }catch{note.textContent='Could not save. Check browser storage.'}
  };
  frame.referrerPolicy='strict-origin-when-cross-origin';
  let at=v.at;const foot=el(d,'div',null,'replay-head');
  const draw=()=>{
   const start=at==null?0:Math.max(0,at-(v.end?0:5));
   const end=v.end?at+(v.end-v.at):Math.min(v.duration??Infinity,at+135);
   sync.disabled=true;
   if(player&&player.loadVideoById)player.loadVideoById({videoId:v.id,startSeconds:start,endSeconds:end});
   else frame.src=origin+'/embed/'+v.id+'?autoplay=1&playsinline=1&enablejsapi=1&origin='+encodeURIComponent(location.origin)+(at==null?'':'&start='+start+'&end='+end);
   if(!player)attach();else sync.disabled=false;
   foot.replaceChildren();
   if(g.id)el(foot,'button','Review match').onclick=()=>grab(g,{...v,at,end:v.end?end:null});
   if(at!=null){
    el(foot,'button','−10s').onclick=()=>{at=Math.max(0,at-10);draw()};
    el(foot,'b',stamp(at));
    el(foot,'button','+10s').onclick=()=>{at=Math.min(at+10,(v.duration??Infinity)-1);draw()};
   }
  };
  draw();d.scrollIntoView({block:'nearest'});
 }
 const dayFormat=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
 function matchDate(g){
  // Keep the calendar date in the event's original time zone.
  const day=(g.actual||g.time||'').slice(0,10);
  return Number.isFinite(Date.parse(day))?dayFormat.format(new Date(day)):'Date unavailable';
 }
 function matchOrder(a,b,oldest=false){
  const x=Date.parse(a.actual||a.time),y=Date.parse(b.actual||b.time);
  if(isNaN(x)!==isNaN(y))return isNaN(x)?1:-1;
  return (oldest?1:-1)*((x-y)||(a.id-b.id));
 }
 function mount(parent,n,rows){
  const box=el(parent,'section',null,'rc-replays');
  const top=el(box,'div',null,'replay-head');el(top,'h3','Match videos');
  const select=el(top,'select');select.setAttribute('aria-label','Replay competition for '+n);
  const order=el(top,'select');order.setAttribute('aria-label','Sort match videos for '+n);
  for(const label of ['Verified first','Newest first','Oldest first'])el(order,'option',label);
  const games=rows.slice().sort(matchOrder),events=new Map();
  for(const g of games)events.set(g.code||g.event,g.event);
  el(select,'option','All events').value='';
  events.forEach((title,id)=>el(select,'option',title).value=id);
  const info=el(box,'div',null,'hint'),list=el(box,'div',null,'replay-list');
  const editor=el(box,'details');el(editor,'summary','Adjust replay links and timing');
  const form=el(editor,'form');const pick=el(form,'select');pick.setAttribute('aria-label','Match to link');
  const url=el(form,'input');url.type='url';url.placeholder='YouTube video or livestream URL';url.required=true;url.setAttribute('aria-label',url.placeholder);
  const at=el(form,'input');at.placeholder='Start time · 1:23:45 or 06:20';at.setAttribute('aria-label',at.placeholder);
  const until=el(form,'input');until.placeholder='End time · optional, e.g. 1:25:55';until.setAttribute('aria-label',until.placeholder);
  const label=el(form,'label'),sync=el(label,'input');sync.type='checkbox';
  label.append(' Estimate other matches in this division on the same day');
  sync.onchange=()=>{until.disabled=sync.checked};
  const msg=el(form,'small');msg.role='status';
  const buttons=el(form,'div',null,'replay-head');
  el(buttons,'button','Save link').type='submit';
  const remove=el(buttons,'button','Remove saved link');
  const target=()=>games.find(g=>String(g.id)===pick.value);
  function load(){
   const g=target(),v=source(g);sync.checked=false;sync.disabled=!g.actual||!g.code;
   url.value=v.id?'https://www.youtube.com/watch?v='+v.id:'';
   at.value=v.at==null?'':stamp(v.at);
   until.value=v.end?stamp(v.end):'';until.disabled=false;
   msg.textContent='Enter stream times for an exact clip. Changing the start opens a separate review. Sync uses the start only. Saved on this device.';
   remove.hidden=true;
   try{
    const direct=localStorage.getItem('rc.clip.'+g.id);
    remove.hidden=!direct&&!localStorage.getItem(key(g));
    remove.textContent=direct?'Remove saved link':'Remove day sync';
   }catch{}
  }
  function render(reset){
   const visible=games.filter(g=>!select.value||(g.code||g.event)===select.value);
   const sorted=visible.map(g=>{
    const v=source(g),candidates=v.id?[]:previews(g);
    const priority=['Verified replay','Match video'].includes(v.kind)?3:v.id?2:candidates.length?1:0;
    return {g,v,candidates,priority,available:priority>0};
   }).sort((a,b)=>(order.selectedIndex===0&&b.priority-a.priority)||
     matchOrder(a.g,b.g,order.selectedIndex===2));
   if(reset){
    pick.replaceChildren();
    for(const {g} of sorted)el(pick,'option',matchDate(g)+' · '+g.name+' · '+g.event).value=g.id;
   }
   const available=sorted.filter(x=>x.available).length;
   const unverified=sorted.filter(x=>x.candidates.length).length;
   info.textContent=available+' of '+visible.length+' matches with video'+(unverified?' · '+unverified+' unverified':'')+' · Scores shown for '+n+' first';
   list.replaceChildren();
   let limit=4;
   function show(){
    list.replaceChildren();
    for(const {g,v,candidates} of sorted.slice(0,limit)){
     const row=el(list,'div',null,'replay-row'),meta=el(row,'div');
     el(meta,'b',g.name+'  ·  '+g.outcome+'  '+g.own+'–'+g.opp);
     el(meta,'small',matchDate(g)+' · '+g.event);
     el(meta,'small',g.red.join(' + ')+'  vs  '+g.blue.join(' + '));
     const actions=el(row,'div',null,'replay-actions');
     if(v.id)el(actions,'button','▶ '+(v.kind==='Estimated'?'Estimated replay':v.kind),'watch-btn').onclick=()=>play(g,v,()=>render(false),box);
     else {
      for(const candidate of candidates)el(actions,'button',candidate.kind,'watch-btn').onclick=()=>play(g,candidate,()=>render(false),box);
      el(actions,'small',candidates.length||v.kind==='Check timing'?'Timing needs review':'Replay unavailable');
      el(actions,'button','Link replay').onclick=()=>{pick.value=g.id;editor.open=true;load();url.focus()};
     }
     if(v.id){
      el(actions,'button','Review match').onclick=()=>grab(g,v);
      el(actions,'button','Trim').onclick=()=>{pick.value=g.id;editor.open=true;load();at.focus()};
     }
    }
    if(limit<sorted.length)el(list,'button','Show more ('+(sorted.length-limit)+')').onclick=()=>{limit+=12;show()};
   }
   show();load()
  }
  form.onsubmit=e=>{
   e.preventDefault();const g=target(),id=videoId(url.value.trim()),t=at.value.trim()?seconds(at.value.trim()):null;
   const end=until.value.trim()&&!sync.checked?seconds(until.value.trim()):null;
   if(end!=null&&(t==null||!Number.isFinite(end)||end<=t)){msg.textContent='Enter a start and a later end time in mm:ss or h:mm:ss.';return}
   if(!id||Number.isNaN(t)||(sync.checked&&(t==null||!Number.isFinite(Date.parse(g.actual))))){
    msg.textContent='Check the YouTube URL and enter the match start as mm:ss or h:mm:ss for sync.';return
   }
   try{
    if(sync.checked){
     localStorage.setItem(key(g),JSON.stringify({id,at:t,time:Date.parse(g.actual),match:g.id}));
     localStorage.removeItem('rc.clip.'+g.id);
    }else localStorage.setItem('rc.clip.'+g.id,JSON.stringify({id,at:t,end}));
    render(false);msg.textContent='Saved on this device. Check estimated times for stream breaks.';
   }catch{msg.textContent='Could not save. Check browser storage.'}
  };
  remove.onclick=()=>{const g=target(),direct='rc.clip.'+g.id;
   if(localStorage.getItem(direct))localStorage.removeItem(direct);
   else if(confirm('Remove the stream sync for this division and day?'))localStorage.removeItem(key(g));
   render(false)
  };
  if(typeof fetch==='function'&&typeof AbortSignal!=='undefined'){
   if(games.some(g=>g.code===sunshineEvent)){
    let shown='';
    const update=async()=>{
     await refreshSunshine();
     if(!box.isConnected||editor.open||box.querySelector('.rc-watch'))return;
     const next=JSON.stringify(sunshinePoints);
     if(next!==shown){shown=next;render(true)}
    };
    update();
    if(Date.now()<Date.parse('2026-12-29T02:00:00Z')){
     const poll=setInterval(()=>{
      if(!box.isConnected||Date.now()>=Date.parse('2026-12-29T02:00:00Z'))clearInterval(poll);
      else if(!document.hidden)update();
     },30000);
    }
   }
   Promise.all([loadDaily(games),loadVideoIndex()]).then(([ok,loaded])=>{
    if(!box.isConnected||editor.open||box.querySelector('.rc-watch'))return;
    render(true);
    if(!ok||!loaded)info.textContent+=' · Some replay data is unavailable.';
   }).catch(()=>{});
  }
  pick.onchange=load;order.onchange=select.onchange=()=>{box.querySelector('.rc-watch button')?.click();render(true)};render(true)
 }
 return {mount,matchDate,matchOrder,previews,loadVideoIndex,dailyGet,loadDaily,dailyClip,play,grab,stamp,detail:sku=>dailyEvents.get(sku),close:()=>active?.close()};
})();
