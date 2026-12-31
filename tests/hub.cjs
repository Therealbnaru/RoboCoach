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
 await ctx.route('**/api/**',async r=>{
  await new Promise(resolve=>setTimeout(resolve,300));
  const u=r.request().url();
  return r.fulfill({json:u.includes('skills?')?nums.slice(0,3).map((team,i)=>({team:{team,gradeLevel:'HS'},scores:{score:i===2?10:20}})):{meta:{last_page:1},data:u.includes('calendar?')?[{name:'Winter Open',sku:'RE-V5RC-26-4498'}]:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:'RE-V5RC-26-4498',divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await ctx.route('https://raw.githubusercontent.com/**',r=>r.abort());
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());





 await p.waitForSelector('#empty .replay-sketch');
 if(!process.argv[2])await p.locator('#empty .replay-sketch').screenshot({path:'../review-sketch.png'});
 const bar=p.locator('header.hub');
 for(const width of [2560,1920,1271,1171,1111,1061,991,768,641,501,390,320]){
  await p.setViewportSize({width,height:820});
  if(!process.argv[2]&&[1920,390,991].includes(width))await bar.screenshot({path:'../hub-'+width+'.png'});
  assert(await bar.evaluate(e=>e.querySelector('#appVersion').getBoundingClientRect().right<=e.querySelector('#profileView').getBoundingClientRect().left));
  const icons=bar.locator('nav button svg');
  assert.equal(await icons.count(),7);
  assert(await icons.evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().width>0&&n.parentElement.scrollWidth<=n.parentElement.clientWidth+1)),String(width));
  const rect=await bar.boundingBox();
  assert(Math.abs(rect.x)<1 && Math.abs(rect.width-await p.evaluate(()=>document.documentElement.clientWidth))<1,'Full width at '+width);
  if(width>=1111){
   const library=await p.locator('.library').first().boundingBox();
   assert(Math.abs(library.x-rect.x)<1 && Math.abs(library.y-rect.y-rect.height)<1,'Library alignment at '+width);
  }
  assert(await bar.evaluate(e=>e.scrollWidth<=e.clientWidth+1),String(width));
 }
 await p.setViewportSize({width:1300,height:800});
 await p.keyboard.press('Control+k');
 assert.equal(await p.evaluate(()=>document.activeElement.id),'hubQuery');
 const q=p.locator('#hubQuery');
 await q.fill('1a');
 await p.getByRole('option',{name:/1A/}).first().click();
 await p.waitForSelector('#insights-overview');
 await q.fill('Winter');
 await p.getByRole('option',{name:/Winter Open/}).first().waitFor();
 await q.press('ArrowDown');await q.press('Enter');
 await p.waitForSelector('#compBoard-overview');
 await p.click('#profileView');
 await p.waitForSelector('#profileTitle');
 assert.deepEqual(errors,[]);
 console.log('Hub width, shortcut, team and event routing, profile passed');
 }finally{await b.close()}
}
test();
