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
 const games=Array.from({length:15},(_,i)=>({id:i,name:'Q'+i,matchnum:i,round:2,event:{name:i<3?'First':'Second'},alliances:['red','blue'].map((color,j)=>({color,score:j?100:70+i*5,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
 if(!process.argv[3])await ctx.route('**/api/**',async r=>{
  await new Promise(resolve=>setTimeout(resolve,300));
  const u=r.request().url();
  return r.fulfill({json:u.includes('skills?')?nums.slice(0,3).map((team,i)=>({team:{team,gradeLevel:'HS'},scores:{score:i===2?10:20}})):{data:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:'RE-V5RC-26-4498',divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await ctx.route('https://raw.githubusercontent.com/**',r=>r.abort());
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());



 await p.click('#teamsView');
 await p.locator('#profileSearch').evaluate((f,n)=>{f.elements.number.value=n;f.requestSubmit()},process.argv[3]||'1A');

 const chart=p.locator('.rc-chart'),box=p.locator('.team-trend');
 await chart.waitFor({timeout:20000});
 if(process.argv[3]){
  await box.locator('select').selectOption({index:1});
  await chart.press('End');
  assert.equal(await chart.locator('.trend-marker').count(),2);
  console.log('Live team season matches',await chart.getAttribute('aria-valuemax'));
  assert.deepEqual(errors,[]);return;
 }
 assert.equal(await chart.getAttribute('aria-valuemax'),'12');
 assert.equal(await chart.locator('polyline').count(),2);
 await chart.press('Home');
 assert.match(await box.locator('.trend-detail').innerText(),/Q3/);
 await box.getByText('Margin',{exact:true}).click();
 assert.equal(await chart.locator('polyline').count(),1);
 await box.locator('select').selectOption({index:1});
 assert.equal(await chart.getAttribute('aria-valuemax'),'15');
 await box.getByText('Win rate',{exact:true}).click();
 await chart.press('End');
 assert.match(await box.locator('.trend-detail').innerText(),/100% wins/);
 await box.locator('select').selectOption({label:'First'});
 assert.equal(await chart.getAttribute('aria-valuemax'),'3');
 assert.match(await box.locator('.trend-detail').innerText(),/0% wins/);
 await p.setViewportSize({width:375,height:810});
 await box.locator('select').selectOption({index:0});
 await box.getByText('Scores',{exact:true}).click();
 assert.ok(await box.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 if(!process.argv[2])await box.screenshot({path:'../trend.png'});
 assert.deepEqual(errors,[]);
 console.log('Range, score, margin, rolling wins, keyboard and mobile passed');
 }finally{await b.close()}
}
test();
