async function test(){
 const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs');
 const b=await chromium.launch();
 try{
 const ctx=await b.newContext(),p=await ctx.newPage(),errors=[];
 ctx.setDefaultTimeout(6500);
 ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
 p.on('pageerror',e=>errors.push(e.message));
 if(!process.argv[2])await ctx.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)||'index.html'}));


 const games=[];
 function series(round,instance,red,blue){
  games.push({id:games.length,round,instance,matchnum:1,name:'Round '+round+' #'+instance,alliances:[red,blue].map((n,i)=>({color:i?'blue':'red',score:i?70:90,teams:['A','B'].map(x=>({team:{name:n+x}}))}))});
 }
 for(let i=1;i<=4;i++){series(6,2*i,i+4,i+8);series(3,i,i,i+4)}
 series(4,1,1,2);series(4,2,3,4);series(5,1,1,3);
 let data=process.argv[3]&&!process.argv.includes("--live")?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):games;
 if(!process.argv.includes('--live'))await ctx.route('**/api/**',r=>{
  const u=r.request().url();
  return r.fulfill({json:{meta:{last_page:1},data:u.includes('/matches?')?data:u.includes('/events?')?[{id:64599,name:'Event',sku:'RE-V5RC-26-4599',divisions:[{id:1,name:'Division 1'}]}]:[]}});
 });
 await p.clock.install();
 await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());
 await p.click('#compView');
 await p.locator('#eventSearch').evaluate(f=>{f.elements.event.value='RE-V5RC-26-4599';f.requestSubmit()});
 await p.click('#compBoard-bracket-tab',{timeout:15000}).catch(async e=>{console.log(errors,await p.innerText('#eventStatus'));throw e});
 const rail=p.locator('.bracket-rail');
 assert.equal(await p.locator('.bracket-game').count(),11);
 assert.equal(await p.getByText(/Bye$/).count(),4);
 for(const width of [1280,390]){
  await p.setViewportSize({width,height:870});
  assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
  if(!process.argv[2])await rail.screenshot({path:'../bracket-'+width+'.png'});
 }
 await p.locator('.bracket-game').last().click();
 await p.waitForSelector('dialog[open]');
 await p.keyboard.press('Escape');
 if(!process.argv[3]){
  data=[{...games[0],round:2,id:100},...games.slice(0,-1),{...games.at(-1),alliances:games.at(-1).alliances.map(a=>({...a,score:0}))}];
  await p.clock.fastForward(70000);
  await p.getByText('Projected',{exact:true}).waitFor();
  data=[...games,{...games.at(-1),matchnum:2,id:110,name:'Final game two'}];
  await p.clock.fastForward(70000);
  await p.locator('.bracket-rail').getByText('Final game two').waitFor();
  assert.equal(await p.locator('.bracket-series').count(),11);
 }
 assert.deepEqual(errors,[]);
 console.log('Bracket, 11 matches, 4 byes, match detail, mobile passed');
 }finally{await b.close()}
}
test();
