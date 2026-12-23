import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {associate,completed} from './core.mjs';
import {run} from './run.mjs';
const sku='RE-V5RC-26-4846',id='PAyuzVfbZIg',actual='2026-10-09T10:10:44-04:00';
const event={sku,id:64846,name:'Forge',start:'2026-10-09T00:00:00Z',end:'2026-10-10T00:00:00Z',divisions:[{id:1}]};
const now=Date.parse('2026-12-22T12:00:00Z');
const m={id:151219288,event:{code:sku},division:{id:1},name:'Qualifier #1',field:'AGN',round:2,started:actual,alliances:['red','blue'].map((color,i)=>({color,teams:(i?['7046U','2145X']:['11227S','4873G']).map(name=>({team:{name}}))}))};
const conf=JSON.parse(fs.readFileSync('replay-daily/config.json'));
const cfg={sources:{[id]:conf.sources[id]},decisions:{}};
const build=(matches=[m],config=cfg,prior)=>associate(event,matches,{events:{},matches:{}},{},config,prior);
test('UTC, roster, correction precedence, held timing and stale corrections',()=>{
 const d=build(),r=d.rows[m.id];
 assert.deepEqual(r.clip,{id,at:2351,end:2491});
 assert.deepEqual(d.teamMatches['4873G'],d.teamMatches['7046U']);
 const correction={...cfg,decisions:{[m.id]:{sku,actual,id,at:2360,end:2500,evidence:'Check'}}};
 const v=build([m],correction,d);
 assert.equal(build([m],correction,v).rows[m.id].clip.at,2360);
 assert.equal(build([m],cfg,v).rows[m.id].previous.at,2360);
 assert.equal(build([{...m,started:event.start}],correction).queue.length,1);
 assert.equal(build([m],{...cfg,decisions:{[m.id]:{hold:true}}}).queue.length,1);
 assert.equal(completed({...event,ongoing:true},now),false);
 assert.equal(completed({...event,end:'2027-01-23T00:00:00Z'},now),false);
});
test('no guesses for overlap, invalid rosters, field, time or partial feeds',()=>{
 for(const change of [{started:null},{started:'2026-10-09T10:10:44'},{alliances:[]},{field:null},{started:'2026-10-09T22:41:05Z'}])
  assert.equal(build([{...m,...change}]).queue.length,1);
 assert.equal(build([m,{...m,id:2}]).queue.length,2);
 const b={...cfg.sources[id],id:'another1234'};
 assert.equal(build([m],{...cfg,sources:{...cfg.sources,[b.id]:b}}).queue.length,1);
 assert.throws(()=>build([],cfg,build()));
});
test('daily discovery, pagination, official channel, rerun, API failure, no replacement',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rc-daily-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const body=(data,p=1)=>({meta:{current_page:p,last_page:1,total:data.length},data});
 let fail=false;
 const request=async url=>{
  const u=new URL(url),p=u.pathname;
  if(p.endsWith('/calendar'))return Response.json({meta:{last_page:1},data:[{sku,date:'2026-10-09'}]});
  if(p.endsWith('/events'))return Response.json(body([event]));
  if(p.endsWith('/matches')){
   const n=Number(u.searchParams.get('page'));
   return Response.json({meta:{current_page:n,last_page:2,total:2},data:[n===1?m:{...m,id:2,started:null}]});
  }
  if(p.endsWith('/search'))return Response.json({items:[{id:{videoId:'another1234'}}]});
  if(fail)return new Response('',{status:403});
  const b=cfg.sources[id];
  const video={id,status:{embeddable:true,privacyStatus:'public'},liveStreamingDetails:{actualStartTime:b.start,actualEndTime:b.end},snippet:{channelId:'host',title:sku}};
  return Response.json({items:[video,{...video,id:'another1234'},{...video,id:'blocked1234',status:{embeddable:false}}]});
 };
 const args={dir,now,key:'fixture',request,config:{...cfg,channels:{[sku]:['host']}}};
 const first=await run(args);
 assert.equal(first.counts.search,1);
 const file=()=>fs.readFileSync(path.join(dir,sku+'.json'),'utf8'),a=file();
 assert.equal(JSON.parse(a).suggestions.length,1);
 assert.match(JSON.parse(a).suggestions[0].proof,/Organizer/);
 assert.deepEqual(JSON.parse(a).queue,[2,m.id]);
 await run({...args,targets:[sku]});assert.equal(a,file());
 fail=true;
 await assert.rejects(run({...args,targets:[sku]}));assert.equal(a,file());
});

test('eight events share twelve searches and same-day repeat does no extra YouTube work',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rc-quotas-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const events=Array.from({length:8},(_,i)=>({...event,sku:'RE-V5RC-26-'+(8100+i),id:8100+i,date:'2026-10-09'}));
 const request=async url=>{
  const u=new URL(url),route=u.pathname;
  if(route.endsWith('/calendar'))return Response.json({meta:{last_page:1},data:events});
  if(route.endsWith('/matches')){
   const e=events.find(x=>x.id===+route.split('/')[3]);
   return Response.json({meta:{last_page:1,total:1,current_page:1},data:[{...m,event:{code:e.sku},id:e.id}]});
  }
  if(route.endsWith('/search'))return Response.json({items:[]});
  throw Error('Unexpected request');
 };
 const args={dir,now,request,key:'fixture',config:{sources:{},decisions:{}}};
 const a=await run(args);
 assert.equal(a.counts.search,12);assert.equal(Object.keys(a.state.events).length,8);
 const b=await run(args);assert.equal(b.counts.search,0);
 assert.deepEqual(JSON.parse(JSON.stringify(a.state)),b.state);
});
