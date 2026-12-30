const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch();
 try{
  const p=await b.newPage();
  p.setDefaultTimeout(7500);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  if(!process.argv[2])await p.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)}));
  await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
  console.log(await p.evaluate(()=>appVersion.textContent));
  await p.click('[data-source=openYouTube]');await p.click('#cancelYouTube');
  await p.click('[data-source=videosView]');await p.waitForSelector('#videos');
  await p.click('#rulesView');
  await p.fill('#ruleQuery','<sc8>');
  assert.equal(await p.locator('#ruleList details[open]').count(),1);
  assert.match(await p.locator('#ruleList').innerText(),/Autonomous win point/);
  await p.fill('#ruleQuery','');
  await p.click('#reviewView');
  await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=640;c.height=360;
   navigator.mediaDevices.getDisplayMedia=async()=>{const stream=c.captureStream(10);setTimeout(()=>c.getContext('2d').fillRect(0,0,200,200),150);return stream};
  });
  await p.click('#shareLiveTab');await p.waitForSelector('#liveTabVideo');
  assert(!await p.isVisible('#stageOpen'));
  await p.click('#shareLiveTab');await p.waitForSelector('#stageOpen');
  for(const width of [1920,1440,1280,1024,960,768,390,320]){
   await p.setViewportSize({width,height:850});
   for(const v of ['review','rules','teams','comp','videos','profile','scout','scrim']){
    await p.click('#'+v+'View');
    const w=await p.evaluate(()=>document.documentElement.scrollWidth);
    if(width>=1280){
     const layout=await p.evaluate(()=>({header:document.querySelector('main header').offsetHeight,workspace:document.querySelector('main .review:not([hidden])').offsetWidth}));
     assert(layout.header<=60,JSON.stringify(layout));
     if(['teams','comp','profile','scout','scrim','videos'].includes(v))assert(layout.workspace>=Math.min(width-50,1700),v+' '+JSON.stringify(layout));
    }
    assert(w<=width+1,v+' '+width+' overflow '+w);
   }
   console.log(width,'all eight views fit');
  }
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
})();
