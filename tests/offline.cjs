async function test(){
 const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs');
 const b=await chromium.launch();
 let server;
 try{
 const ctx=await b.newContext(),p=await ctx.newPage(),errors=[];
 ctx.setDefaultTimeout(6500);
 ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
 p.on('pageerror',e=>errors.push(e.message));
 let url=process.argv[2];
 if(!url){
  server=require('node:http').createServer((req,res)=>{
   const path=new URL(req.url,'http://localhost').pathname.replace(/^\/RoboCoach\//,'')||'index.html';
   if(!/^(index\.html|[\w.-]+\.(js|css))$/.test(path)||!fs.existsSync(path)){res.writeHead(404);res.end();return}
   res.setHeader('Content-Type',path.endsWith('js')?'application/javascript':path.endsWith('css')?'text/css':'text/html');
   res.end(fs.readFileSync(path));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  url='http://127.0.0.1:'+server.address().port+'/RoboCoach/?test=1';
 }
 const nums=['1A','2B','3C','4D'];
 const games=Array.from({length:3},(_,i)=>({id:i,name:'Q'+i,matchnum:i,round:2,event:{name:'Test'},alliances:['red','blue'].map((color,j)=>({color,score:i===1?(j?10:20):i===2?(j?200:100):0,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
 await ctx.route('**/api/**',async r=>{
  await new Promise(resolve=>setTimeout(resolve,300));
  if(!await p.evaluate(()=>navigator.onLine).catch(()=>true))return r.abort();
  const u=r.request().url();
  return r.fulfill({json:u.includes('/skills')?{data:[{team:{name:'1A'},type:'driver',score:137}]}:{data:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:new URL(u).searchParams.get('sku'),divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await ctx.route('https://raw.githubusercontent.com/**',r=>r.abort());
 await p.goto(url,{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());
 await p.click('#compView');
 await p.locator('#eventSearch').evaluate(f=>{f.elements.event.value='RE-V5RC-26-4498';f.requestSubmit()});
 await p.getByText('Save offline',{exact:true}).click();
 await p.getByText('Saved on this device',{exact:true}).waitFor({timeout:20000});
 await ctx.setOffline(true);
 await p.reload({waitUntil:'domcontentloaded'});
 await p.click('#compView');
 if(await p.locator('#eventDirectory').isVisible())await p.getByText('Test event',{exact:true}).first().click();
 await p.getByText(/Offline copy .*Updates paused/).waitFor();
 await p.click('#compBoard-report-tab');
 assert.match(await p.locator('.event-report').innerText(),/Saved .*1 pending/);
 await p.click('#compBoard-schedule-tab');
 assert.match(await p.locator('#compBoard').innerText(),/Q1 .*20 .*10/);
 await p.click('#compBoard-skills-tab');
 await p.getByText('137',{exact:true}).first().waitFor();
 await p.click('#compBoard-teams-tab');
 await p.getByText('Season ratings require a live lookup.').waitFor();
 await ctx.setOffline(false);
 await p.getByText('Open live',{exact:true}).click();
 await p.getByText('Save offline',{exact:true}).waitFor();
 await p.click('#allEvents');
 await p.getByText('Remove',{exact:true}).click();
 await p.getByText('Offline events',{exact:true}).waitFor({state:'detached'});
 assert.deepEqual(errors,[]);
 console.log('Offline reload, schedule, Skills, roster, reconnect and removal passed');
 }finally{await b.close();server?.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});
