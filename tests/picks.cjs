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
 const games=Array.from({length:3},(_,i)=>({id:i,name:'Q'+i,matchnum:i,round:2,event:{name:'Test'},alliances:['red','blue'].map((color,j)=>({color,score:i===1?(j?10:20):i===2?(j?200:100):0,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
 await ctx.route('**/api/**',async r=>{
  await new Promise(resolve=>setTimeout(resolve,300));
  const u=r.request().url();
  return r.fulfill({json:u.includes('skills?')?nums.slice(0,3).map((team,i)=>({team:{team,gradeLevel:'HS'},scores:{score:i===2?10:20}})):{data:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:new URL(u).searchParams.get('sku'),divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await ctx.route('https://raw.githubusercontent.com/**',r=>r.abort());
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());




 async function event(sku){
  await p.click('#compView');
  await p.locator('#eventSearch').evaluate((f,sku)=>{f.elements.event.value=sku;f.requestSubmit()},sku);
  await p.click('#compBoard-picks-tab');
 }
 const rows=p.locator('.pick-row');
 await p.evaluate(async()=>{
  localStorage.setItem('robocoach.profile',JSON.stringify({team:'1A'}));
  const entries=[
   {team:'2B',event:'RE-V5RC-26-4498',compatibility:'9',notes:'Left lane'},
   {team:'2b',event:'Test event',compatibility:'7'},
   {team:'2B',event:'Other',compatibility:'1'},
   {team:'3C',event:'Other',fit:3}
  ];
  await write(entries.map((e,i)=>['scouting',{id:'fit-'+i,...e}]));
 });
 await event('RE-V5RC-26-4498');
 await p.getByText('Add teams',{exact:true}).click();
 for(const n of ['1A','2B','3C'])await p.locator('[data-pick="'+n+'"]').click();
 await p.click('#compBoard-picks-tab');
 const fit=p.locator('[data-partner="2B"]');
 await fit.getByText('Compatibility 8/10',{exact:true}).waitFor();
 assert.match(await fit.innerText(),/2 ratings.*this event/);
 assert.match(await fit.innerText(),/1.1.0 with 1A/);
 assert.match(await rows.last().innerText(),/6\/10.*1 rating.*all scouting/s);
 await fit.locator('summary').click();
 assert.match(await fit.innerText(),/Left lane/);
 await p.getByLabel('Notes for 2B').fill('Strong defense');
 await p.getByLabel('Move 2B up').click();
 await rows.last().getByText('Available').click();
 await p.reload();
 await rows.first().waitFor();
 assert.equal(await rows.first().locator('input').inputValue(),'Strong defense');
 assert.equal(await rows.last().getByText('Taken').count(),1);
 await p.setViewportSize({width:375,height:820});
 assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
 await event('RE-V5RC-26-4499');
 assert.equal(await rows.count(),0);
 await event('RE-V5RC-26-4498');
 assert.equal(await rows.count(),3);
 await p.getByLabel('Remove 3C').click();
 assert.equal(await rows.count(),2);
 await p.getByText('Compare available',{exact:true}).click();
 await p.waitForSelector('#insights-ratings');
 assert.equal(await p.locator('#profileSearch input[name=number]').inputValue(),'2B, 1A');
 assert.deepEqual(errors,[]);
 console.log('Roster, ranking, availability, notes, reload, mobile, event isolation and comparison passed');
 }finally{await b.close()}
}
test();
