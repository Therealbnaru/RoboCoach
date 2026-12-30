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
 games[0].scheduled=new Date(Date.now()+600000).toISOString();
 await ctx.route('**/api/**',r=>{
  const u=r.request().url();
  return r.fulfill({json:u.includes('skills?')?[]:{data:u.includes('rankings')?[{team:{name:'3C'},rank:4}]:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:'RE-V5RC-26-4498',divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());


 await p.click('#compView');
 await p.locator('#eventSearch').evaluate(f=>{f.elements.event.value='RE-V5RC-26-4498';f.requestSubmit()});
 await p.getByText('Set home team',{exact:true}).click();
 await p.locator('#profileForm').evaluate(f=>{f.elements.team.value='3C';f.requestSubmit()});
 await p.click('#compView');
 const desk=p.locator('.match-desk');
 const text=await desk.innerText();
 assert.match(text,/Rank #4/);assert.match(text,/BLUE PARTNER/);assert.match(text,/4D/);
 assert.match(text,/L 100-110/);assert.match(text,/in 00:/);
 await p.click('.desk-match');await p.waitForSelector('dialog[open]');
 await p.keyboard.press('Escape');
 for(const width of [1280,390]){
  await p.setViewportSize({width,height:850});
  assert(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(!process.argv[2])await desk.screenshot({path:'../dashboard-'+width+'.png'});
 }
 await p.reload({waitUntil:'domcontentloaded'});
 await p.waitForSelector('.desk-match');
 await p.click('#allEvents');
 await p.locator('.desk-return').getByRole('button').click();
 await p.waitForSelector('.desk-match');
 assert.deepEqual(errors,[]);
 console.log('Dashboard, profile, score, countdown, match detail and return passed');
 }finally{await b.close()}
}
test();
