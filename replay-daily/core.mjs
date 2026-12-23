import assert from 'node:assert/strict';
export const skuPattern=/^(?:RE-V5RC|VE-V5)-26-\d{4,6}$/;
const video=/^[\w-]{11}$/;
export const utc=s=>typeof s==='string'&&/(Z|[+-]\d\d:\d\d)$/.test(s)?Date.parse(s):NaN;
export function completed(e,now){
 return skuPattern.test(e.sku)&&!e.ongoing&&utc(e.end)+86400000<=now;
}
export function roster(m){
 const teams=color=>(m.alliances?.find(a=>a.color===color)?.teams||[]).filter(t=>!t.sitting).map(t=>String(t.team?.name||'').toUpperCase()).sort();
 return {id:m.id,name:m.name,division:m.division?.id,field:m.field??null,round:m.round,actual:m.started||null,red:teams('red'),blue:teams('blue')};
}
export function eligible(v){
 return video.test(v.id)&&v.status?.privacyStatus==='public'&&v.status.embeddable===true&&
 utc(v.liveStreamingDetails?.actualEndTime)>utc(v.liveStreamingDetails?.actualStartTime);
}
export function associate(e,matches,index,flags,config,prior,metadata){
 const sku=e.sku,rows={},queue=[],sources={},teamMatches={};
 const previous=prior?.rows||{};
 const ids=new Set(matches.map(m=>m.id));
 assert(ids.size===matches.length&&Object.keys(previous).every(id=>ids.has(+id)),'Incomplete or duplicated schedule');
 for(const b of [...(index.events[sku]?.broadcasts||[]),...(config.candidates?.[sku]||[])])sources[b.id]={...b,evidence:'Existing broadcast window'};
 for(const [id,b] of Object.entries(config.sources)){
  if(b.sku!==sku)continue;
  assert(video.test(id)&&id===b.id&&utc(b.end)>utc(b.start)&&b.evidence&&Number.isInteger(b.offset),'Invalid approved broadcast');
  sources[id]={...b,approved:true};
 }
 const feeds=Object.values(sources);
 const list=matches.map(roster).sort((a,b)=>a.id-b.id);
 const overlaps=new Set();
 for(const b of feeds){
  const candidates=list.filter(r=>matchesFeed(r,b)).sort((a,c)=>utc(a.actual)-utc(c.actual));
  for(let i=1;i<candidates.length;i++){
   const a=candidates[i-1],c=candidates[i];
   if(utc(c.actual)-utc(a.actual)<120000){overlaps.add(a.id);overlaps.add(c.id)}
  }
 }
 function matchesFeed(r,b){
  return utc(r.actual)>=utc(b.start)&&utc(r.actual)<utc(b.end)&&
    (!b.division||!r.division||r.division===b.division)&&
    (!b.fields||b.fields==='all'||!r.field||b.fields.includes(r.field));
 }
 for(const r of list){
  assert(Number.isSafeInteger(r.id)&&r.id>0);
  rows[r.id]=r;
  const all=[...r.red,...r.blue];
  const valid=r.red.length===2&&r.blue.length===2&&new Set(all).size===4&&all.every(t=>/^[A-Z0-9]{1,16}$/.test(t));
  if(valid)for(const team of all)(teamMatches[team]??=[]).push(r.id);
  const old=previous[r.id],manual=config.decisions[r.id],flag=flags[r.id];
  function hold(reason){
   r.confidence='review';r.reason=reason;queue.push(r.id);
   if(old?.clip||old?.previous)r.previous=old.clip||old.previous;
  }
  const t=utc(r.actual);
  if(!valid){hold('Incomplete or conflicting alliance roster');continue}
  if(!Number.isFinite(t)){hold('Missing actual start with time zone');continue}
  if(manual){
   if(manual.hold){hold('Manual hold');continue}
   if(manual.sku!==sku||utc(manual.actual)!==t||!manual.evidence||!video.test(manual.id)||!Number.isInteger(manual.at)||!Number.isInteger(manual.end)||manual.at<0||manual.end<=manual.at){
    hold('Stale or invalid correction');continue;
   }
   if(metadata&&!eligible(metadata.get(manual.id)||{})){hold('Corrected video unavailable');continue}
   r.clip={id:manual.id,at:manual.at,end:manual.end};r.confidence='verified';r.reason=manual.evidence;continue;
  }
  if(index.matches[r.id]){r.confidence='direct';r.reason='Existing match mapping';continue}
  const hits=feeds.filter(b=>matchesFeed(r,b));
  r.candidates=hits.map(b=>b.id);
  if(hits.length!==1){hold(hits.length?'Multiple compatible streams':'No compatible broadcast');continue}
  const b=hits[0],v=metadata?.get(b.id);
  const at=Math.round((t-utc(b.start))/1000)+(b.offset||0);
  const duration=Math.floor((utc(b.end)-utc(b.start))/1000);
  r.proposal={id:b.id,at:Math.max(0,at-5),end:Math.min(duration,at+135)};
  if(flag?.hold){hold('Existing timing hold');continue}
  if(!r.division||!r.field){hold('Unknown field or division');continue}
  if(overlaps.has(r.id)){hold('Starts less than 120 seconds apart');continue}
  if(at<0||at+135>duration){hold('Truncated window');continue}
  if(!b.approved||!b.division||!b.fields){hold('Needs source and timing confirmation');continue}
  if(metadata&&(!eligible(v||{})||utc(v.liveStreamingDetails.actualStartTime)!==utc(b.start)||utc(v.liveStreamingDetails.actualEndTime)!==utc(b.end))){
   hold('Unavailable or changed broadcast');continue;
  }
  const saved=old?.clip||old?.previous;
  if(saved&&(saved.id!==b.id||saved.at!==r.proposal.at||saved.end!==r.proposal.end||old.confidence==='verified')){
   hold('Changed saved timing requires approval');continue;
  }
  r.clip=r.proposal;r.confidence='estimated';r.reason='Actual start minus approved broadcast start plus calibrated offset';
 }
 return {schema:1,sku,name:e.name,eventId:e.id,sources,rows,teamMatches,queue};
}
