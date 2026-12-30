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
 await p.clock.install();
 let fail=false;
 await ctx.route('**/api/**',r=>{
  if(fail&&r.request().url().includes('matches'))return r.fulfill({status:503});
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

 const notice=p.locator('.match-alert');
 assert.equal(await notice.isVisible(),false);
 await p.locator('.event-watch').locator('input').check();
 assert.match(await notice.innerText(),/3C.*Up next/);
 await p.getByText('Dismiss',{exact:true}).click();
 await p.getByRole('tab',{name:'Match schedule',exact:true}).click();
 const stage=p.getByLabel('Match status',{exact:true});
 await stage.selectOption('Upcoming');
 await p.locator('.my-matches').click();
 fail=true;
 await p.clock.fastForward(70000);
 await p.locator('.event-watch').getByText(/Partial/).waitFor();
 assert.equal(await stage.inputValue(),'Upcoming');
 assert.equal(await notice.isVisible(),false);
 fail=false;
 games[0].alliances[0].score=120;
 await p.clock.fastForward(70000);
 await p.getByText(/No matches fit/).waitFor();
 assert.equal(await stage.inputValue(),'Upcoming');
 assert.equal(await p.locator('.my-matches').getAttribute('aria-pressed'),'true');
 assert.equal(await notice.isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log('Live event alert, failure, recovery and filters passed');
 }finally{await b.close()}
}
test();
