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
 const games=Array.from({length:5},(_,i)=>({id:i,name:'Q'+i,matchnum:i,round:2,event:{name:'Test'},alliances:['red','blue'].map((color,j)=>({color,score:i?(j?100:110):0,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
 for(const g of games.slice(1))for(const a of g.alliances)a.score=0;
 games[0].scored=true;
 games[1].alliances[1].teams[0].team.name='5Z';
 games[2].alliances[1].teams[0].team.name='5Z';
 games[3].field='Field 2';
 games[3].scheduled=new Date(Date.now()+600000).toISOString();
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

 await p.click('#compBoard-schedule-tab');
 const rows=p.locator('.match-entry'),mine=p.locator('.my-matches');
 assert.equal(await rows.count(),5);
 assert.equal(await p.locator('.home-game').count(),3);
 await mine.click();
 assert.equal(await rows.count(),3);
 assert.match(await rows.nth(1).innerText(),/Field 2/);
 assert.match(await rows.nth(1).innerText(),/2 matches ahead/);
 assert.equal(await p.getByRole('link',{name:'4D - Partner'}).count(),3);
 await p.selectOption('[aria-label="Match status"]',{label:'Upcoming'});
 assert.equal(await rows.count(),2);
 const [pdf]=await Promise.all([p.waitForEvent('download'),p.getByText('Download PDF').click()]);
 assert.match(pdf.suggestedFilename(),/pdf$/);
 await p.setViewportSize({width:390,height:844});
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
 if(!process.argv[2])await p.locator('#compBoard-schedule').screenshot({path:'../schedule-mobile.png'});
 await mine.click();assert.equal(await rows.count(),4);
 assert.deepEqual(errors,[]);
 console.log('Personal schedule passed');
 }finally{await b.close()}
}
test();
