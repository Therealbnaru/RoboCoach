async function test(){
 const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs');
 const b=await chromium.launch();
 try{
 const ctx=await b.newContext(),p=await ctx.newPage(),errors=[];
 ctx.setDefaultTimeout(6500);
 ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
 p.on('pageerror',e=>errors.push(e.message));
 if(!process.argv[2])await ctx.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)||'index.html'}));
 const nums=['1A','2B','3C','4D'];
 const games=Array.from({length:240},(_,i)=>({id:i,name:'Q'+i,matchnum:i,round:2,event:{name:'Test'},alliances:['red','blue'].map((color,j)=>({color,score:i?(j?100:110):0,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
 await ctx.route('**/api/**',async r=>{
  await new Promise(resolve=>setTimeout(resolve,300));
  const u=r.request().url();
  return r.fulfill({json:u.includes('skills?')?[]:{data:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:'RE-V5RC-26-4498',divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await ctx.route('https://raw.githubusercontent.com/**',r=>r.abort());
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());


 const ms=await p.evaluate(async()=>{
  const start=performance.now();
  document.getElementById('teamsView').click();
  const f=document.getElementById('profileSearch');
  f.elements.number.value='1A'; f.requestSubmit();
  return new Promise(resolve=>{
   const observer=new MutationObserver(()=>{
    if(document.getElementById('insights-overview')){
     observer.disconnect();resolve(Math.round(performance.now()-start));
    }
   });
   observer.observe(document.body,{childList:true,subtree:true});
   setTimeout(()=>resolve(-1),5000);
  });
 });
 console.log('Team lookup ms',ms);
 assert(ms>0);
 assert.equal(await p.locator('.rc-replays').count(),0);
 await p.click('#insights-videos-tab');
 await p.waitForSelector('.rc-replays');
 await p.click('#insights-schedule-tab');
 await p.waitForSelector('#insights-schedule');
 await p.click('#compView');
 await p.locator('#eventSearch').evaluate(f=>{f.elements.event.value='RE-V5RC-26-4498';f.requestSubmit()});
 await p.click('#compBoard-schedule-tab');
 const rows=p.locator('#compBoard-schedule tbody tr');
 assert.equal(await rows.count(),240);
 assert.match(await rows.last().innerText(),/1A 238.0.0/);
 console.log('240 schedule rows correct');
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
}
test();
