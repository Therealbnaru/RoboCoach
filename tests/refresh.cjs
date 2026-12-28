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
 const games=Array.from({length:32},(_,i)=>({id:i,name:'Q'+i,matchnum:i,round:2,event:{name:'Test'},alliances:['red','blue'].map((color,j)=>({color,score:i?(j?100:110):0,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
 await ctx.route('**/api/**',r=>{
  const u=r.request().url();
  return r.fulfill({json:u.includes('skills?')?[]:{data:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:'RE-V5RC-26-4498',divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());

 for(const view of ['scout','rules','profile','scrim','videos','teams','review','comp']){
  await p.click('#'+view+'View');
  await p.reload({waitUntil:'domcontentloaded'});
  await p.waitForSelector('#'+view+'View[aria-pressed=true]');
  console.log(view,'restored');
 }

 await p.reload({waitUntil:'domcontentloaded'});
 await p.fill('[name=event] >> visible=true','RE-V5RC-26-4498');
 await p.locator('#eventSearch').evaluate(f=>f.requestSubmit());
 await p.click('#compBoard-schedule-tab');

 await p.reload({waitUntil:'domcontentloaded'});
 await p.waitForSelector('#compBoard-schedule');


 const [tab]=await Promise.all([ctx.waitForEvent('page'),p.locator('.schedule-profile').first().click({modifiers:['Control']})]);
 await tab.waitForSelector('#teams');
 assert.equal(await tab.evaluate(()=>document.getElementById('profileSearch').elements.number.value),'1A');
 assert(await p.isVisible('#compBoard-schedule'));
 assert.deepEqual(errors,[]);

 await tab.click('#insights-history-tab');
 await tab.reload({waitUntil:'domcontentloaded'});
 await tab.waitForSelector('#insights-history');
 await tab.click('#rulesView');
 await tab.reload({waitUntil:'domcontentloaded'});
 await tab.waitForSelector('#rules');
 assert(await p.isVisible('#compBoard-schedule'));
 assert.deepEqual(errors,[]);
 console.log('Event schedule and team history restored independently');
 }finally{await b.close()}
}
test();
