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
 const games=[];
 function game(red,blue,r,b,round=2){
  games.push({id:games.length+1,name:'Q'+games.length,round,matchnum:games.length+1,
   alliances:[red,blue].map((teams,i)=>({color:i?'blue':'red',score:i?b:r,teams:teams.map(name=>({team:{name}}))}))});
 }
 game(['1A','2B'],['3C','4D'],100,20);
 game(['3C','4D'],['2B','5E'],70,30);
 game(['1A','2B'],['3C','4D'],0,0);
 game(['2B','5E'],['3C','4D'],70,30,5);
 game(['6F','7G'],['8H','9I'],0,0);
 if(!process.argv[3])await p.clock.install();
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

 await p.click('#compBoard-ratings-tab',{timeout:20000});
 const tab=p.locator('#compBoard-ratings');
 await tab.getByRole('button',{name:'Schedule strength',exact:true}).first().click();
 const rows=tab.locator('tbody tr');
 if(process.argv[3]){
  assert.ok(await rows.count()>5);
  await p.setViewportSize({width:375,height:800});
  assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
  console.log('Live schedule strength',await rows.count(),'teams',await rows.first().innerText());
  return;
 }
 const team=n=>rows.filter({has:p.getByText(n,{exact:true})});
 assert.deepEqual(await team('1A').locator('td').allTextContents(),['1A','+33.3 pp','66.7%','33.3%','6 / 6','2','\u2014']);
 assert.equal(await team('6F').locator('td').nth(1).innerText(),'\u2014');
 assert.match(await rows.first().innerText(),/1A/);
 games[0].alliances[1].score=120;
 games[2].alliances[0].score=50;
 await p.clock.fastForward(70000);
 await p.waitForFunction(()=>document.querySelector('#compBoard-overview').textContent.includes('4 / 5'));
 assert.equal(await team('1A').locator('td').nth(1).innerText(),'+33.3 pp');
 const sort=tab.locator('select').first();
 await sort.selectOption('CCWM');
 assert.equal(await rows.count(),5);
 assert.deepEqual(errors,[]);
 console.log('Strength, coverage, exclusions, refresh and ratings passed');
 }finally{await b.close()}
}
test();
