// One finite season backfill. Never edit config, timing holds or the bundled index.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {execFileSync} from 'node:child_process';
import {associate,eligible,skuPattern,completed,utc} from './core.mjs';
const read=f=>fs.readFileSync(f,'utf8');
const dir=process.env.REPLAY_DIR||'replay-daily/local';
const path=k=>dir+'/'+k+'.json';
const load=(k,def)=>fs.existsSync(path(k))?JSON.parse(read(path(k))):def;
const write=(k,v)=>{fs.writeFileSync(path(k)+'.tmp',JSON.stringify(v)+'\n');fs.renameSync(path(k)+'.tmp',path(k))};
const js=f=>JSON.parse(read(f).split('=').slice(1).join('=').trim().replace(/;$/,''));
const index=js('replay-index.js'),flags=js('replay-timing.js'),cfg=JSON.parse(read('replay-daily/config.json'));
const key=process.env.YOUTUBE_API_KEY;
assert(key,'YouTube secret not configured');
const state=load('backlog',{done:{},errors:{},scheduled:[],pending:[],windows:{}});
const catalog=load('catalog',{events:{}});
const today=new Date().toISOString().slice(0,10);
const period=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(new Date());
if(state.complete){console.log('Backlog complete');process.exit(0)}
if(state.period!==period){state.period=period;state.search=0}
const counter={vex:0,videos:0,search:0};
const base='https://robocoach-vex-events.bhuvannaru5.workers.dev/api/';
const urls='https://www.googleapis.com/youtube/v3/';
let next=0,stopped=false;
async function get(route,kind='vex'){
 for(let attempt=0;attempt<3;attempt++){
  if(stopped)throw Error('Stopped');
  if(kind==='vex'){
   if(counter.vex>=2200)throw Error('VEX budget');
   const start=Math.max(Date.now(),next);next=start+360;await wait(start-Date.now());
  }
  if(kind==='search'){
   if(state.search>=70)throw Error('Search budget');
   state.search++;
  }
  if(kind==='videos'&&counter.videos>=125)throw Error('Video budget');
  counter[kind]++;
  const res=await fetch((kind==='vex'?base:urls)+route,{redirect:'error',signal:AbortSignal.timeout(20000),headers:kind==='vex'?{}:{'X-Goog-Api-Key':key}});
  if(res.ok)return res.json();
  if(res.status===403||res.status===429){
   const reason=kind==='vex'?'':(await res.json().catch(()=>null))?.error?.errors?.[0]?.reason;
   stopped=true;throw Error(kind+' '+res.status+' '+(/^[a-zA-Z]+$/.test(reason||'')?reason:''));
  }
  if(res.status<500||attempt===2)throw Error(kind+' HTTP '+res.status);
  await wait(1500*2**attempt);
 }
}
async function pages(route){
 const items=[];let last,total;
 for(let p=1;;p++){
  const result=await get(route+'?page='+p);
  last??=+result.meta.last_page;
  assert(last===+result.meta.last_page&&last>=p&&last<=50&&Array.isArray(result.data));
  if(route!=='calendar'){
   total??=+result.meta.total;assert(+result.meta.current_page===p&&+result.meta.total===total);
  }else assert(result.data.length);
  items.push(...result.data);
  if(last===p)break;
 }
 if(route!=='calendar')assert(total===items.length&&new Set(items.map(x=>x.id)).size===total);
 return items;
}
const held=Object.keys(index.events).filter(k=>skuPattern.test(k));
const known=sku=>[...new Set([index.events[sku]?.id,...(index.events[sku]?.broadcasts||[]).map(v=>v.id),...(cfg.candidates[sku]||[]).map(v=>v.id),...Object.values(cfg.sources).filter(v=>v.sku===sku).map(v=>v.id),...Object.values(cfg.decisions).filter(v=>v.sku===sku).map(v=>v.id)].filter(id=>/^[\w-]{11}$/.test(id)))];
const metadata=new Map();
async function lookup(ids){
 const todo=[...new Set(ids)].filter(id=>!metadata.has(id));
 while(todo.length){
  const batch=todo.splice(0,50);
  const x=await get('videos?'+new URLSearchParams({part:'snippet,status,liveStreamingDetails',id:batch.join(',')}),'videos');
  assert(Array.isArray(x.items));
  for(const id of batch)metadata.set(id,null);
  for(const v of x.items)metadata.set(v.id,v);
 }
}
function checkpoint(){
 state.remaining=state.scheduled.filter(k=>!state.done[k]);
 state.complete=!state.remaining.length&&state.scheduled.length>0;
 state.requests=counter;
 write('catalog',catalog);write('backlog',state);
 console.log('Checkpoint',state.scheduled.length-state.remaining.length,'of',state.scheduled.length,'searches',state.search,'errors',Object.keys(state.errors).length);
 if(process.env.PUBLISH_BACKLOG==='1'){
  const git=(...args)=>execFileSync('git',args,{cwd:dir,stdio:'inherit',env:{...process.env,YOUTUBE_API_KEY:''}});
  git('add','--','*.json');
  git('-c','user.name=RoboCoach','-c','user.email=github-actions[bot]@users.noreply.github.com','commit','--allow-empty','-m','Checkpoint replay backlog '+(state.scheduled.length-state.remaining.length));
  git('push','origin','HEAD:refs/heads/replay-data');
 }
}
async function processEvent(sku,search){
 const old=load(sku,null);
 if(old?.discovery==='YouTube checked'&&old.checked>=state.started&&!state.errors[sku]){state.done[sku]='daily';return}
 const e=(await get('events?sku='+sku)).data.find(x=>x.sku===sku);
 if(!e)throw Error('Missing event');
 if(!completed(e,Date.now())||!e.divisions?.length){
  state.done[sku]=!completed(e,Date.now())?'open':'no divisions';return;
 }
 const matches=[];
 for(const d of e.divisions){
  const rows=await pages('events/'+e.id+'/divisions/'+d.id+'/matches');
  for(const m of rows){
   assert(m.event?.code===sku&&m.division?.id===d.id);
   if(m.round!==1)matches.push(m);
  }
 }
 if(!matches.length){
  assert(!old?.rows||!Object.keys(old.rows).length);
  state.done[sku]='no matches';return;
 }
 const ids=known(sku);
 if(search){
  const query=async q=>{
   const x=await get('search?'+new URLSearchParams({part:'snippet',type:'video',eventType:'completed',videoEmbeddable:'true',q,maxResults:10}),'search');
   assert(Array.isArray(x.items));
   for(const v of x.items)if(v.id?.videoId)ids.push(v.id.videoId);
   return x.items.length;
  };
  if(!await query(sku))await query(e.name+' VEX '+e.start.slice(0,4));
 }
 await lookup(ids);
 const candidates=[],suggestions=[];
 for(const id of new Set(ids)){
  const v=metadata.get(id);if(!v||!eligible(v)||cfg.sources[id])continue;
  const {actualStartTime:start,actualEndTime:end}=v.liveStreamingDetails;
  if(!matches.some(m=>utc(m.started)>=utc(start)&&utc(m.started)<utc(end)))continue;
  const exact=new RegExp('\\b'+sku+'\\b','i').test(v.snippet.title+' '+v.snippet.description);
  const proof=known(sku).includes(id)?'Previous stream':exact&&cfg.channels[sku]?.includes(v.snippet.channelId)?'Organizer channel and SKU':exact?'SKU only':'Time overlap only';
  suggestions.push({id,proof});candidates.push({id,start,end,proof});
 }
 const data=associate(e,matches,index,flags,cfg,old,metadata);
 data.checked=today;data.discovery=search?'YouTube checked':'Saved recordings checked. Search pending.';data.suggestions=suggestions;
 for(const r of Object.values(data.rows)){
  const possible=candidates.filter(b=>utc(r.actual)>=utc(b.start)&&utc(r.actual)<utc(b.end));
  r.discovered=possible.map(x=>x.id);
  if(r.confidence==='estimated'&&possible.some(x=>x.proof==='Organizer channel and SKU')){
   r.previous=r.clip;delete r.clip;r.confidence='review';r.reason='Overlapping organizer feed';data.queue.push(r.id);
  }
  if(r.confidence==='review'&&!r.proposal&&possible.length===1&&r.reason==='No compatible broadcast'){
   const b=possible[0],at=Math.round((utc(r.actual)-utc(b.start))/1000);
   if(at>=0&&utc(r.actual)+135000<=utc(b.end))r.proposal={id:b.id,at:Math.max(0,at-5),end:at+135};
  }
 }
 write(sku,data);
 const subset=records=>Object.entries(records).filter(([,r])=>r.sku===sku);
 const config=createHash('sha256').update(JSON.stringify([subset(cfg.sources),subset(cfg.decisions),cfg.channels?.[sku],cfg.candidates?.[sku],index.events[sku]])).digest('hex');
 catalog.events[sku]={...catalog.events[sku],config,name:e.name,checked:today,total:matches.length,review:data.queue.length,suggestions:suggestions.length,issue:undefined};
 if(search)state.done[sku]='checked';
 state.windows[sku]=true;
}
if(!state.scheduled.length){
 const calendar=await pages('calendar');
 state.started=today;
 state.scheduled=[...new Set([...held.sort((a,b)=>known(b).length-known(a).length),...calendar.filter(e=>skuPattern.test(e.sku)&&Date.parse(e.date)<Date.parse(today)).map(e=>e.sku)])];
}
await lookup(held.flatMap(known));
state.savedVideos=metadata.size;state.eligibleVideos=[...metadata.values()].filter(v=>v&&eligible(v)).length;
console.log('Known videos checked',state.savedVideos,'eligible',state.eligibleVideos);
const deadline=Date.now()+30*60000;
let batch=0;
for(const sku of state.scheduled){
 if(stopped||Date.now()>deadline||counter.vex>=2140)break;
 if(state.done[sku])continue;
 const search=state.search<=68;
 if(!search&&state.windows[sku])continue;
 if(!search&&catalog.events[sku]?.total&&!held.includes(sku))continue;
 try{
  await processEvent(sku,search);delete state.errors[sku];
 }catch(err){
  state.errors[sku]=String(err.message).replaceAll(key,'[redacted]').slice(0,100);
  console.log(sku,state.errors[sku]);
 }
 if(++batch%25===0||batch===2)checkpoint();
}
if(batch)checkpoint();
if(stopped)throw Error('Rate limit or permission error. Progress retained.');
