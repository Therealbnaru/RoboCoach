import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {associate,completed,eligible,skuPattern,utc} from './core.mjs';

const read=f=>fs.readFileSync(f,'utf8');
const json=f=>JSON.parse(read(f));
const js=f=>JSON.parse(read(f).split('=').slice(1).join('=').trim().replace(/;$/,''));
function save(file,value){
 const data=JSON.stringify(value)+'\n';
 if(fs.existsSync(file)&&read(file)===data)return;
 fs.writeFileSync(file+'.tmp',data);
 fs.renameSync(file+'.tmp',file);
}
export async function run({dir=process.env.REPLAY_DIR||'replay-daily/local',key=process.env.YOUTUBE_API_KEY,request=fetch,
 targets=[],now=Date.now(),config=json('replay-daily/config.json')}={}){
 const api='https://robocoach-vex-events.bhuvannaru5.workers.dev/api/';
 const counts={vex:0,search:0,videos:0},limit={vex:80,search:12,videos:12};
 async function get(url,type='vex'){
  for(let i=0;i<3;i++){
   if(counts[type]>=limit[type])throw Error(type+' request budget reached');
   counts[type]++;
   const res=await request(url,{signal:AbortSignal.timeout(20000),redirect:'error',headers:type==='vex'?{}:{'X-Goog-Api-Key':key}});
   if(res.ok)return res.json();
   if((res.status!==429&&res.status<500)||i===2)throw Error(type+' HTTP '+res.status);
   const pause=Number(res.headers.get('retry-after')||0);
   if(pause>30)throw Error('Rate limited');
   await sleep(Math.max(2**i,pause)*1000);
  }
 }
 async function pages(route){
  const items=[];let total,last;
  for(let p=1;;p++){
   const x=await get(api+route+'?page='+p);
   if(route==='calendar'){
    last??=+x.meta.last_page;
    assert(last===+x.meta.last_page&&p<=last&&last<=50&&x.data.length>0,'Invalid calendar page');
    items.push(...x.data);
    if(p===last)return [...new Map(items.map(e=>[e.sku,e])).values()];
    continue;
   }
   assert(Array.isArray(x.data)&&+x.meta.current_page===p&&+x.meta.last_page>=p&&+x.meta.last_page<=50,'Bad pagination');
   total??=+x.meta.total;last??=+x.meta.last_page;
   assert(last===+x.meta.last_page&&total===+x.meta.total,'Paging changed');
   items.push(...x.data);
   if(p===last)break;
  }
  assert(items.length===total&&new Set(items.map(x=>x.id)).size===total,'Partial response');
  return items;
 }
 fs.mkdirSync(dir,{recursive:true});
 const file=x=>path.join(dir,x+'.json');
 const index=js('replay-index.js'),flags=js('replay-timing.js');
 const state=fs.existsSync(file('catalog'))?json(file('catalog')):{events:{}};
 const today=new Date(now).toISOString().slice(0,10);
 const calendar=(await pages('calendar')).filter(e=>skuPattern.test(e.sku)&&Date.parse(e.date)<Date.parse(today));
 const due=calendar.filter(e=>state.events[e.sku]?.checked!==today);
 const recent=due.filter(e=>!state.events[e.sku]).sort((a,b)=>b.date.localeCompare(a.date));
 const stale=due.filter(e=>state.events[e.sku]).sort((a,b)=>state.events[a.sku].checked.localeCompare(state.events[b.sku].checked));
 
 const seed=calendar.filter(e=>!state.events[e.sku]&&(config.priority?.includes(e.sku)||Object.values(config.sources).some(s=>s.sku===e.sku)));
 const changes=calendar.filter(e=>state.events[e.sku]&&state.events[e.sku].config!==signature(e.sku));
 function signature(sku){
  const subset=records=>Object.entries(records).filter(([,r])=>r.sku===sku);
  return createHash('sha256').update(JSON.stringify([subset(config.sources),subset(config.decisions),config.channels?.[sku],config.candidates?.[sku],index.events[sku]])).digest('hex');
 }
 const mode=key?'YouTube API':'Reviewed sources only';
 const selection=targets.length?targets:[...new Set([...changes,...seed,...recent.slice(0,5),...stale.slice(0,3),...recent,...stale].map(e=>e.sku))].slice(0,8);
 const errors=[],pending=[];
 if(!changes.length&&!targets.length&&state.daily?.day===today&&state.daily?.mode===mode)return {counts,state};
 let youtube=!!key;
 for(const [position,sku] of [...new Set(selection)].entries()){
  assert(skuPattern.test(sku),'Invalid SKU');
  try{
   let e=calendar.find(e=>e.sku===sku);
   if(!e||!e.divisions?.length)e=(await get(api+'events?sku='+sku)).data.find(v=>v.sku===sku);
   assert(e,'Missing event');
   if(!completed(e,now)||!e.divisions?.length){
    if(!state.events[sku]?.total)state.events[sku]={config:signature(sku),name:e.name,checked:today,issue:completed(e,now)?'No divisions':'Event still open',total:0,review:0};
    continue;
   }
   const matches=[];
   for(const d of e.divisions){
    const list=await pages('events/'+e.id+'/divisions/'+d.id+'/matches');
    for(const m of list){
     assert(m.event?.code===sku&&m.division?.id===d.id,'Mismatched event or division');
     if(m.round!==1)matches.push(m);
    }
   }
   const old=fs.existsSync(file(sku))?json(file(sku)):undefined;
   if(!matches.length&&old?.rows&&Object.keys(old.rows).length)throw Error('Empty replacement');
   const ids=new Set([...(config.candidates?.[sku]||[]).map(b=>b.id),...(index.events[sku]?.broadcasts||[]).map(b=>b.id),...Object.values(config.sources).filter(b=>b.sku===sku).map(b=>b.id),...Object.values(config.decisions).filter(b=>b.sku===sku&&b.id).map(b=>b.id)]);
   let metadata,discovery='No YouTube key. Check organizer links manually.';
   const suggestions=[];
   if(youtube&&matches.length){
    const query=async q=>{
     const x=await get('https://www.googleapis.com/youtube/v3/search?'+new URLSearchParams({part:'snippet',type:'video',eventType:'completed',videoEmbeddable:'true',q,maxResults:'10'}),'search');
     assert(Array.isArray(x.items));for(const v of x.items)if(v.id?.videoId)ids.add(v.id.videoId);
     return x.items.length;
    };
    if(!await query(sku)&&counts.search<limit.search-(selection.length-position-1))await query(e.name+' VEX '+e.start.slice(0,4));
    metadata=new Map();
    const all=[...ids];
    while(all.length){
     const x=await get('https://www.googleapis.com/youtube/v3/videos?'+new URLSearchParams({part:'snippet,status,liveStreamingDetails',id:all.splice(0,50).join(',')}),'videos');
     for(const v of x.items)metadata.set(v.id,v);
    }
    for(const v of metadata.values()){
     if(!eligible(v)||config.sources[v.id])continue;
     const {actualStartTime:start,actualEndTime:end}=v.liveStreamingDetails;
     if(!matches.some(m=>utc(m.started)>=utc(start)&&utc(m.started)<utc(end)))continue;
     const exact=new RegExp('\\b'+sku+'\\b','i').test(v.snippet.title+' '+v.snippet.description);
     const official=exact&&Array.isArray(config.channels?.[sku])&&config.channels[sku].includes(v.snippet.channelId);
     suggestions.push({id:v.id,channel:v.snippet.channelId,start,end,proof:official?'Organizer channel and SKU':exact?'SKU only':'Time overlap only'});
    }
    discovery='YouTube checked';
   }
   const data=associate(e,matches,index,flags,config,old,metadata);
   for(const r of Object.values(data.rows)){
    const possible=suggestions.filter(s=>utc(r.actual)>=utc(s.start)&&utc(r.actual)<utc(s.end));
    if(!possible.length)continue;
    r.discovered=possible.map(s=>s.id);
    if(r.confidence==='estimated'&&possible.some(s=>s.proof==='Organizer channel and SKU')){
     r.previous=r.clip;delete r.clip;r.confidence='review';r.reason='Overlapping organizer feed';data.queue.push(r.id);
    }
   }
   data.discovery=discovery;data.suggestions=suggestions.map(({id,proof})=>({id,proof}));
   if(process.env.GITHUB_STEP_SUMMARY&&suggestions.length){
    for(const s of suggestions)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,sku+' '+s.proof+' https://youtu.be/'+s.id+' '+s.start+' to '+s.end+'\n\n');
   }
   data.checked=today;
   if(!matches.length)data.issue='No non-practice matches returned';
   const entry={config:signature(sku),name:e.name,checked:today,total:matches.length,review:data.queue.length,issue:data.issue,suggestions:suggestions.length};
   pending.push([file(sku),data]);
   state.events[sku]=entry;
   console.log(sku,entry.total,'starts/rows,',entry.review,'to review,',suggestions.length,'candidate feeds');
  }catch(err){
   const reason=err.message.replaceAll(key||'__no_key__','[redacted]').slice(0,160);
   errors.push({sku,reason});console.error(sku,reason);
   if(/HTTP 403|budget reached|HTTP 429/.test(reason))break;
  }
 }
 if(!targets.length)state.daily={day:today,calendarCandidates:calendar.length,mode};
 if(errors.length){save(file('failures'),errors);throw Error('Incomplete refresh. Do not publish.')}
 for(const [dest,data] of pending)save(dest,data);
 save(file('catalog'),state);
 save(file('failures'),[]);
 console.log('Calendar candidates',calendar.length,'Requests',counts);
 return {counts,state};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const targets=process.argv.slice(2);
 if(process.env.TARGET_SKU)targets.push(process.env.TARGET_SKU);
 await run({targets});
}
