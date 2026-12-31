async function test(){
 const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs');
 const b=await chromium.launch();
 try{
 const ctx=await b.newContext(),p=await ctx.newPage(),errors=[];
 ctx.setDefaultTimeout(6500);
 ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
 p.on('pageerror',e=>errors.push(e.message));
 if(!process.argv[2])await ctx.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)||'index.html'}));

 const url=process.argv[2]||'https://rc.test/index.html';
 await p.addInitScript(()=>Object.defineProperty(window,'LanguageModel',{configurable:true,value:undefined}));
 await p.goto(url,{waitUntil:'domcontentloaded'});
 console.log(await p.locator('#appVersion').innerText());
 await p.click('#scoutView');
 await p.click('#coachTab');
 await p.getByText(/Save a scouting observation first/).waitFor();
 await p.evaluate(async()=>{
  const entries=[
   {team:'11A',event:'West',driving:'9',autonomous:'3',notes:'Missed center',videoMoments:[{id:'missing',t:0,name:'Qualifier'}]},
   {team:'11A',event:'East',autonomous:'7',notes:'East private'},
   {team:'21B',event:'West',notes:'Other private'}
  ];
  await write(entries.map((r,i)=>['scouting',{...r,id:String(i),kind:'Match observation'}]));
 });
 await p.click('#coachTab');
 await p.getByText(/autonomous 5.0/).first().waitFor();
 await p.selectOption('#coachEvent','West');
 assert.match(await p.innerText('#coachBrief'),/autonomous 3.0/);
 assert(!await p.isVisible('#coachAI'));
 await p.getByText('Practice plan',{exact:true}).click();
 assert.match(await p.innerText('#coachChat'),/five times/);
 await p.getByPlaceholder('What should we practice?').fill('center');
 await p.getByPlaceholder('What should we practice?').press('Enter');
 assert.match(await p.innerText('#coachChat'),/Missed center/);
 await p.evaluate(()=>{
  window.LanguageModel={availability:async()=>'available',create:async()=>({
   prompt:async message=>{window.testPrompt=message;return 'Test response [1]'}, destroy(){}
  })};
 });
 await p.click('#coachTab');
 await p.click('#coachAI');
 await p.getByText(/On-device AI uses/).waitFor();
 await p.selectOption('#coachEvent','West');
 await p.getByText('Partner strategy',{exact:true}).click();
 await p.getByText('Test response [1]',{exact:true}).waitFor();
 const prompt=await p.evaluate(()=>window.testPrompt);
 assert(prompt.includes('Missed center')&&!prompt.includes('private'));
 await p.selectOption('#coachTeam','21B');
 assert.equal(await p.innerText('#coachChat'),'');
 await p.setViewportSize({width:360,height:740});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);
 console.log('Local guide, mobile, event scope, mock AI, team reset passed');
 }finally{await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});
