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
 const games=Array.from({length:3},(_,i)=>({id:i,name:'Q'+i,matchnum:i,round:2,event:{name:'Test'},alliances:['red','blue'].map((color,j)=>({color,score:i===0?(j?100:120):i===1?(j?200:100):0,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
 if(!process.argv[3])await p.clock.install();
 const now=Date.now();
 games.forEach((g,i)=>g.scheduled=new Date(now+(i-1.5)*60000).toISOString());
 if(!process.argv[3])await ctx.route('**/api/**',async r=>{
  await new Promise(resolve=>setTimeout(resolve,300));
  const u=r.request().url();
  return r.fulfill({json:u.includes('skills?')?nums.slice(0,3).map((team,i)=>({team:{team,gradeLevel:'HS'},scores:{score:i===2?10:20}})):{data:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:'RE-V5RC-26-4498',divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await ctx.route('https://raw.githubusercontent.com/**',r=>r.abort());
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());




 await p.click('#compView');
 await p.locator('#eventSearch').evaluate((f,sku)=>{f.elements.event.value=sku;f.requestSubmit()},process.argv[3]||'RE-V5RC-26-4498');

 await p.click('#compBoard-predictions-tab',{timeout:20000});
 const log=p.locator('.prediction-log');
 const text=()=>log.innerText();
 if(process.argv[3]){
  await log.locator('select').selectOption('history');
  const count=await log.locator('tbody tr').count();
  assert.ok(count>0);
  await p.setViewportSize({width:375,height:800});
  assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
  await log.locator('button.rc-link').first().click();
  await p.waitForSelector('.match-final');
  assert.deepEqual(errors,[]);
  console.log(count,'reconstructed matches, mobile width and match details passed');
  return;
 }
 assert.match(await text(),/115 - 145/);
 assert.match(await text(),/Pending/);
 await p.reload();
 await p.waitForSelector('.prediction-log');
 assert.match(await text(),/115 - 145/);
 games[1].alliances[0].score=300;
 games[2].alliances[0].score=110;
 games[2].alliances[1].score=150;
 games[2].started=games[2].scheduled;
 await p.clock.fastForward(70000);
 await log.getByText('110 - 150',{exact:true}).waitFor();
 assert.match(await text(),/100%/);
 assert.match(await text(),/5 pts/);
 assert.match(await text(),/115 - 145/);
 await log.locator('button.rc-link').first().click();
 assert.deepEqual(await p.locator('.match-saved strong').allTextContents(),['115','145']);
 assert.notDeepEqual(await p.locator('.match-prediction strong').allTextContents(),['115','145']);
 await p.keyboard.press('Escape');
 await log.locator('select').selectOption('history');
 assert.equal(await log.locator('tbody tr').count(),2);
 await log.locator('select').selectOption('saved');
 games[2].started=new Date(now-30000).toISOString();
 await p.clock.fastForward(70000);
 await log.getByText(/No saved forecasts/).waitFor();
 assert.equal(await log.locator('tbody tr').count(),0);
 assert.deepEqual(errors,[]);
 console.log('Saved forecast survived reload, correction, final and early-start exclusion');
 }finally{await b.close()}
}
test();
