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
  return r.fulfill({json:u.includes('skills?')?nums.slice(0,3).map((team,i)=>({team:{team,gradeLevel:'HS'},scores:{score:i===2?10:20}})):{data:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:'RE-V5RC-26-4498',divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await ctx.route('https://raw.githubusercontent.com/**',r=>r.abort());
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());




 await p.click('#compView');
 await p.locator('#eventSearch').evaluate(f=>{f.elements.event.value='RE-V5RC-26-4498';f.requestSubmit()});
 await p.click('#compBoard-schedule-tab');
 const dialog=p.locator('.match-detail');
 async function open(index){
  await p.locator('.match-entry').nth(index).locator('td').nth(2).click();
  return dialog.locator('.match-prediction strong').allTextContents();
 }
 assert.deepEqual(await open(0),['\u2014','\u2014']);
 await p.keyboard.press('Escape');
 assert.deepEqual(await open(1),['116','104']);
 assert.equal(await dialog.locator('.match-adjustment').count(),2);
 assert.equal(await dialog.locator('.match-final').count(),1);
 await p.keyboard.press('Escape');
 assert.deepEqual(await open(2),['115','145']);
 assert.equal(await dialog.locator('.match-final').count(),0);
 assert.deepEqual(errors,[]);
 console.log('Historical and upcoming forecasts, cold start and score breakdown passed');
 }finally{await b.close()}
}
test();
