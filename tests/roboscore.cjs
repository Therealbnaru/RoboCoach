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
 const games=Array.from({length:3},(_,i)=>({id:i,name:'Q'+i,matchnum:i,round:2,event:{name:'Test'},alliances:['red','blue'].map((color,j)=>({color,score:i===1?(j?10:20):i===2?(j?200:100):0,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
 await ctx.route('**/api/**',async r=>{
  await new Promise(resolve=>setTimeout(resolve,300));
  const u=r.request().url();
  return r.fulfill({json:u.includes('skills?')?nums.slice(0,3).map((team,i)=>({team:{team,gradeLevel:'HS'},scores:{score:i===2?10:20}})):{data:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:'RE-V5RC-26-4498',divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await ctx.route('https://raw.githubusercontent.com/**',r=>r.abort());
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());



 await p.click('#teamsView');
 await p.locator('#profileSearch').evaluate(f=>{f.elements.number.value='1A,4D';f.requestSubmit()});
 const cards=p.locator('.score-details');
 await cards.first().waitFor({state:'attached'});
 await p.click('#insights-overview-tab');
 // Tied leaders at percentile 75. Mirrored margins cancel despite different totals.
 assert.match(await cards.first().innerText(),/RoboScore 60 .*Provisional/);
 assert.match(await cards.last().innerText(),/RoboScore 50 /);
 await cards.first().locator('summary').click();
 assert.equal(await cards.first().locator('meter').count(),3);
 await p.setViewportSize({width:375,height:800});
 assert.ok(await cards.first().evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await p.setViewportSize({width:1280,height:800});
 await p.click('#insights-ratings-tab');
 assert.match(await p.locator('#insights-ratings tbody tr').first().innerText(),/1A\s+60/);
 await p.click('#compView');
 await p.locator('#eventSearch').evaluate(f=>{f.elements.event.value='RE-V5RC-26-4498';f.requestSubmit()});
 await p.click('#compBoard-teams-tab');

 await p.waitForFunction(()=>document.querySelector('.rank-score b')?.textContent==='60');
 assert.deepEqual(await p.locator('.rank-score b').allTextContents(),['60','60','50','30']);
 assert.deepEqual(errors,[]);
 console.log('RoboScore breakdown, ties, missing Skills, comparison and roster passed');
 }finally{await b.close()}
}
test();
