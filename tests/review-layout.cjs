const {chromium}=require('playwright'),assert=require('node:assert/strict');
const run=(cmd,args)=>require('child_process').execFileSync(cmd,['-v','error',...args]);
(async()=>{
 const b=await chromium.launch();
 try{
  const page=await b.newPage();
  page.setDefaultTimeout(12000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(!process.argv[2])await page.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)}));
  await page.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
  console.log(await page.evaluate(()=>appVersion.textContent));
  const fixture=run('ffmpeg',['-f','lavfi','-i','color=blue:s=640x360:r=30:d=2','-f','lavfi','-i','sine=frequency=400:duration=2','-c:v','libvpx','-c:a','libopus','-f','webm','pipe:1']);
  await page.evaluate(data=>{
   const blob=new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],{type:'video/webm'});
   loadMatch({name:'Test.webm',id:'demo'},blob,{notes:[[.5,'Watch the center']],drawings:[[.5,[{color:'#ff0000',points:[{x:.1,y:.5},{x:.9,y:.5}]}]]]});
  },fixture.toString('base64'));
  await page.waitForFunction(()=>video.readyState>=2);

  await page.setViewportSize({width:1770,height:950});
  await page.click('#liveScoreButton');
  await page.waitForSelector('#scoreGoals');
  await page.getByLabel('Add one red halves in Left Toggle',{exact:true}).click();
  assert.equal(await page.innerText('#redScore'),'5');
  await page.evaluate(()=>window.RoboCoachLiveScore.apply([[1,{yellow:2,blue:1}]]));
  await page.locator('.score-area').nth(1).getByRole('button',{name:'Blue',exact:true}).click();
  assert.equal(await page.innerText('#blueScore'),'25');
  await page.selectOption('#scorePhase','autonomous');
  assert(!await page.isVisible('#scoreAutonChoices'));
  await page.selectOption('#scorePhase','match');
  await page.selectOption('#scoreMode','skills');
  assert(await page.isVisible('#skillsTotal'));
  assert(!await page.isVisible('#scoreTotal'));
  for(const width of [1770,1280,1050,390,320]){
    await page.setViewportSize({width,height:820});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && scorePanel.scrollWidth<=scorePanel.clientWidth+1),'overflow '+width);
    if(width===390&&process.env.RC_PREVIEW)await page.locator('#scorePanel').screenshot({path:'../../.logs/skills-mobile.png'});
  }
  await page.selectOption('#scoreMode','match');
  await page.setViewportSize({width:1440,height:900});
  if(process.env.RC_PREVIEW)await page.screenshot({path:'../../.logs/review-wide.png'});
  await page.click('#liveScoreButton');
  assert(!await page.isVisible('#scorePanel'));
  await page.click('#fullscreenReview');
  await page.click('#liveScoreButton');
  await page.waitForSelector('#scorePanel');
  assert(await page.evaluate(()=>scorePanel.scrollWidth<=scorePanel.clientWidth+1));
  await page.click('.fullscreen-tools-toggle');
  assert(await page.isVisible('#pen'));
  assert.deepEqual(errors,[]);
  console.log('Manual and model counts, match, autonomous, skills, narrow layout and fullscreen passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
