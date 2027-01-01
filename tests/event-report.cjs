async function test(){
 const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs');
 const b=await chromium.launch();
 try{
 const ctx=await b.newContext(),p=await ctx.newPage(),errors=[];
 ctx.setDefaultTimeout(6500);
 ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
 p.on('pageerror',e=>errors.push(e.message));
 if(!process.argv[2])await ctx.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)||'index.html'}));
 const nums=['1A','2B','3C','4D','5E'];
 const games=Array.from({length:3},(_,i)=>({id:i,name:'Q'+i,matchnum:i,round:i===2?3:2,event:{name:'Test'},alliances:['red','blue'].map((color,j)=>({color,score:i===1?(j?10:20):i===2?(j?200:100):0,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
 await ctx.route('**/api/**',async r=>{
  await new Promise(resolve=>setTimeout(resolve,300));
  const u=r.request().url();
  return r.fulfill({json:u.includes('skills?')?nums.slice(0,3).map((team,i)=>({team:{team,gradeLevel:'HS'},scores:{score:i===2?10:20}})):{data:u.includes('matches')?games:u.includes('events?')?[{id:1,name:'Test event',sku:new URL(u).searchParams.get('sku'),divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))}});
 });
 await ctx.route('https://raw.githubusercontent.com/**',r=>r.abort());
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());




 await p.click('#compView');
 await p.locator('#eventSearch').evaluate(f=>{f.elements.event.value='RE-V5RC-26-4498';f.requestSubmit()});
 await p.click('#compBoard-report-tab');
 const panel=p.locator('.event-report'),team=p.getByLabel('Report team');
 const download=p.getByRole('button',{name:'Download report PDF'});
 assert.match(await panel.innerText(),/1 pending for this team/);
 assert.match(await panel.innerText(),/Qualifying 1.0.0\s+\/\s+Playoffs 0.1.0/);
 assert.match(await panel.innerText(),/Largest loss .*Q2 .*L 100 - 200/);
 await p.getByText(/Largest loss .*Q2/).click();
 await p.locator('.match-detail').waitFor();
 await p.keyboard.press('Escape');
 await team.selectOption('5E');
 assert(await download.isDisabled());
 await team.selectOption('3C');
 assert.match(await panel.innerText(),/W 200 - 100/);
 const [pdf]=await Promise.all([p.waitForEvent('download'),download.click()]);
 assert.equal(pdf.suggestedFilename(),'RE-V5RC-26-4498-3C-report.pdf');
 const bytes=fs.readFileSync(await pdf.path());
 assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
 assert(bytes.length>10000);
 await p.setViewportSize({width:360,height:740});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 games.push(...Array.from({length:24},(_,i)=>({...games[1],id:100+i,matchnum:100+i,name:'Q'+(100+i)})));
 await p.reload({waitUntil:'domcontentloaded'});
 await p.click('#compView');
 await p.locator('#eventSearch').evaluate(f=>{f.elements.event.value='RE-V5RC-26-4498';f.requestSubmit()});
 await p.click('#compBoard-report-tab');
 const [long]=await Promise.all([p.waitForEvent('download'),download.click()]);
 const raw=fs.readFileSync(await long.path()).toString('latin1');
 assert(raw.includes('/Count 2'));
 console.log('26 scored matches exported on two pages');
 assert.deepEqual(errors,[]);
 console.log('Records, pending matches, review links, no results, team switch, PDF and mobile passed');
 }finally{await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});
