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
 const games=Array.from({length:12},(_,i)=>({id:i,name:'Q'+i,matchnum:i,round:2,event:{name:'Test'},alliances:['red','blue'].map((color,j)=>({color,score:j?100:i<7?60:120,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
 if(!process.argv[3])await ctx.route('**/api/**',async r=>{
  await new Promise(resolve=>setTimeout(resolve,300));
  const u=r.request().url();
  return r.fulfill({json:u.includes('skills?')?nums.slice(0,3).map((team,i)=>({team:{team,gradeLevel:'HS'},scores:{score:i===2?10:20}})):{data:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:'RE-V5RC-26-4498',divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await ctx.route('https://raw.githubusercontent.com/**',r=>r.abort());
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());



 await p.click('#teamsView');
 await p.locator('#profileSearch').evaluate((f,q)=>{f.elements.number.value=q;f.requestSubmit()},process.argv[3]||'1A,4D,2B');

 const box=p.locator('.team-compare');
 await box.waitFor({timeout:24000});
 if(process.argv[3]){
  await box.getByLabel('Match range').selectOption('last10');
  await box.getByText('Margin',{exact:true}).click();
  assert.equal(await box.locator('.compare-line').count(),2);
  console.log('Live comparison',await box.locator('.compare-bars').innerText());
  assert.deepEqual(errors,[]);return;
 }
 const tables=box.locator('table');
 const first=()=>tables.first().locator('tbody tr').first().locator('td').allTextContents();
 const original=await first();
 assert.equal(original[2],'12');
 const shared=tables.last();
 assert.match(await shared.innerText(),/5.7.0/);
 await box.getByLabel('From',{exact:true}).selectOption('4D');
 assert.match(await shared.innerText(),/7.5.0/);
 await box.getByText('Margin',{exact:true}).click();
 assert.equal((await first())[0],'4D');
 assert.equal(await box.locator('.below').count(),2);
 await box.getByLabel('Match range').selectOption('last5');
 const recent=await first();
 assert.equal(recent[0],'1A');
 assert.equal(recent[1],original[1]);
 assert.equal(recent[2],'5');
 await box.getByText('Avg allowed',{exact:true}).click();
 assert.equal((await first())[0],'1A');
 await box.getByText('Skills',{exact:true}).click();
 assert.equal(await tables.first().locator('tbody tr').last().locator('td').first().innerText(),'4D');
 await box.getByLabel('Order',{exact:true}).selectOption('original');
 assert.equal(await tables.first().locator('tbody tr').nth(1).locator('td').first().innerText(),'4D');
 await p.setViewportSize({width:375,height:800});
 assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
 assert.deepEqual(errors,[]);
 console.log('Sort, missing Skills, recent form, shared matches, original order and mobile passed');
 }finally{await b.close()}
}
test();
