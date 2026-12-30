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
   setTimeout(()=>c.getContext('2d').fillRect(0,0,100,100),150);
   return window.trackStream;
  };
 });
 await p.click('#shareLiveTab');
 await p.waitForFunction(()=>document.querySelector('#liveTabVideo').readyState>=2);
 await p.click('#compView');await p.click('#quickNote');
 await p.fill('#liveNoteText','Test snapshot');await p.click('#confirmLiveAnnotation');
 await p.click('#backLive');
 assert(await p.evaluate(()=>document.querySelector('#liveTabVideo').srcObject===window.trackStream&&window.trackStream.active));
 await p.click('#compView');await p.click('#endShare');
 assert(!await p.evaluate(()=>window.trackStream.active));
 await p.reload({waitUntil:'domcontentloaded'});
 await p.click('#reviewView');
 await p.getByText('Test snapshot',{exact:true}).first().click();
 await p.waitForSelector('#savedLiveText');
 const download=async locator=>{
  const [d]=await Promise.all([p.waitForEvent('download'),locator.click()]);
  return fs.readFileSync(await d.path()).toString('latin1');
 };
 assert.match(await download(p.locator('#downloadLiveNote')),/Test snapshot/);
 await p.keyboard.press('Escape');
 console.log('Live notes passed');
 await p.click('#compView');
 await p.fill('[name=event] >> visible=true','RE-V5RC-26-4498');
 await p.locator('#eventSearch').evaluate(f=>f.requestSubmit());
 await p.click('#compBoard-schedule-tab');
 const pdf=p.getByText('Download PDF',{exact:true});
 assert.match(await download(pdf),/\/Count 2 /);
 await p.selectOption('[aria-label="Match status"]',{label:'Upcoming'});
 assert.match(await download(pdf),/\/Count 1 /);
 const [tab]=await Promise.all([ctx.waitForEvent('page'),p.locator('.schedule-profile').first().click({modifiers:['Control']})]);
 await tab.waitForSelector('#teams');
 assert.equal(await tab.evaluate(()=>document.getElementById('profileSearch').elements.number.value),'1A');
 assert(await p.isVisible('#compBoard-schedule'));
 assert.deepEqual(errors,[]);
 console.log('PDF pagination, filtering and Ctrl-click passed');
 }finally{await b.close()}
}
test();
