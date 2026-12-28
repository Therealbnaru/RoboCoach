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
 await p.evaluate(()=>{
  const c=document.createElement('canvas');
  navigator.mediaDevices.getDisplayMedia=async()=>{
   window.trackStream=c.captureStream(10);
   setInterval(()=>{const g=c.getContext('2d');g.fillStyle='rgb('+Math.floor(Math.random()*255)+',0,0)';g.fillRect(0,0,100,100)},50);
   return window.trackStream;
  };
 });
 await p.click('#shareLiveTab');
 await p.waitForFunction(()=>document.querySelector('#liveTabVideo').readyState>=2);


 await p.click('#recordTab');
 await p.waitForTimeout(1300);
 await p.click('#addLiveNote');
 await p.fill('#liveNoteText','First play');await p.click('#confirmLiveAnnotation');
 await p.waitForTimeout(950);
 await p.click('#freezeLiveTab');
 const box=await p.locator('#ink').boundingBox();
 await p.mouse.move(box.x+20,box.y+20);await p.mouse.down();
 await p.mouse.move(box.x+50,box.y+50);await p.mouse.up();
 await p.click('#saveLiveAnnotation');await p.fill('#liveAnnotationName','Second play');
 await p.click('#confirmLiveAnnotation');
 await p.click('#freezeLiveTab');
 await p.waitForTimeout(1350);
 await p.click('#notesSummary');
 await p.getByRole('button',{name:/Jump to/}).last().click();
 await p.waitForSelector('#replayInk');
 await p.waitForFunction(()=>document.getElementById('liveReplay').readyState>=2);
 assert.equal(await p.innerText('#dvrText'),'Second play');
 await p.click('#prevLive');assert.equal(await p.innerText('#dvrText'),'First play');
 await p.click('#nextLive');assert.equal(await p.innerText('#dvrText'),'Second play');
 await p.click('#goLive');
 await p.locator('#dvrSeek').evaluate(el=>{el.value='0.4';el.dispatchEvent(new Event('change'))});
 await p.waitForFunction(()=>Math.abs(document.getElementById('liveReplay').currentTime-.4)<.1);
 await p.click('#goLive');assert(await p.isVisible('#liveTabVideo'));
 await p.locator('#dvrMarks .marker').first().click();
 await p.waitForFunction(()=>document.getElementById('liveReplay').readyState>=2);
 await p.click('#dvrPlay');await p.waitForTimeout(350);
 assert(await p.evaluate(()=>!document.getElementById('liveReplay').paused));
 await p.click('#goLive');
 await p.click('#recordTab');
 assert(await p.isVisible('#liveTabVideo'));
 await p.click('#shareLiveTab');
 await p.waitForFunction(()=>document.getElementById('libraryStatus').textContent.startsWith('Saved Live'));
 await p.reload({waitUntil:'domcontentloaded'});
 await p.getByText(/^Live [0-9]/).first().click();
 await p.waitForSelector('#timeline .marker');
 assert.equal(await p.locator('#timeline .marker').count(),2);
 await p.locator('#timeline .marker').first().click();
 assert.equal(await p.innerText('#noteReadout'),'First play');
 await p.waitForFunction(()=>document.getElementById('video').readyState>=2);
 assert.deepEqual(errors,[]);
 console.log('Recorded VOD, live seek and notes passed');
 }finally{await b.close()}
}
test();
