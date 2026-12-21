// Offline maintainer task. Only public, embeddable completed broadcasts are timed.
import {readFile,writeFile} from 'node:fs/promises';
const key=process.env.YOUTUBE_API_KEY;
if(!key)throw Error('Set YOUTUBE_API_KEY in the local environment.');
const file=new URL('./replay-index.js',import.meta.url);
const prefix='window.RCReplayIndex = ';
const db=JSON.parse((await readFile(file,'utf8')).slice(prefix.length).trim().replace(/;$/,''));
// Optional targeted searches, e.g. node refresh-replays.mjs RE-V5RC-26-4846
for(const sku of new Set(process.argv.slice(2))){
 if(!/^(RE-V5RC|VE-V5)-26-\d{4,6}$/.test(sku))throw Error('Expected a V5RC event code');
 const url=new URL('https://www.googleapis.com/youtube/v3/search');
 url.search=new URLSearchParams({part:'snippet',q:sku,type:'video',eventType:'completed',videoEmbeddable:'true',maxResults:'25'});
 const res=await fetch(url,{headers:{'X-Goog-Api-Key':key}});
 if(!res.ok)throw Error('Broadcast search failed ('+res.status+')');
 const candidates=(await res.json()).items.filter(v=>new RegExp('\\\\b'+sku+'\\\\b','i').test(v.snippet.title+' '+v.snippet.description));
 if(!candidates.length)continue;
 const event=db.events[sku]??={};
 event.candidates=[...new Set(candidates.map(v=>v.id.videoId))];
 if(!event.id&&event.candidates.length===1)event.id=event.candidates[0];
}
const ids=[...new Set(Object.values(db.events).flatMap(e=>[e.id,...(e.candidates||[])]).filter(Boolean))];
const videos=new Map();
for(let i=0;i<ids.length;i+=50){
 const url=new URL('https://www.googleapis.com/youtube/v3/videos');
 url.search=new URLSearchParams({part:'liveStreamingDetails,status',id:ids.slice(i,i+50).join(',')});
 const res=await fetch(url,{headers:{'X-Goog-Api-Key':key}});
 if(!res.ok)throw Error('YouTube lookup failed ('+res.status+')');
 for(const video of (await res.json()).items){
  const info=video.liveStreamingDetails;
  if(video.status.embeddable&&info?.actualStartTime&&info.actualEndTime)
   videos.set(video.id,{id:video.id,start:info.actualStartTime,end:info.actualEndTime});
 }
}
for(const event of Object.values(db.events)){
 event.broadcasts=[...new Set([event.id,...(event.candidates||[])])].map(id=>videos.get(id)).filter(Boolean);
}
await writeFile(file,prefix+JSON.stringify(db,null,2)+';\n');
console.log('Timed broadcasts:',videos.size);
