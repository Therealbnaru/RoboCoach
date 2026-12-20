const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
 const p=await b.newPage({viewport:{width:1320,height:900},deviceScaleFactor:.55});
 p.on('pageerror',e=>console.log('error',e.message.slice(0,140)));

 p.setDefaultTimeout(2400);
 await p.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)}));
 await p.goto('https://rc.test/field.html');
 p.on('dialog',d=>{console.log(d.message());d.accept()});
 const click=s=>p.click(s),tab=s=>click('[data-page='+s+']');

 await click('#demo');
 for(const mode of ['driver','auto','match']){
  await click('[data-mode='+mode+']');
  assert.equal(await p.textContent('#clock'),mode==='match'?'0:15':'1:00');
  await click('#go');
  assert.equal(await p.isDisabled('#connectBLE'),true);
  assert.equal(await p.isDisabled('[data-mode=driver]'),true);
  assert.match(await p.textContent('#phase'),mode==='driver'?/Driver control/:/Autonomous/);
  await p.evaluate(()=>{deadline=performance.now()-1;tick()});
  assert.match(await p.textContent('#phase'),mode==='match'?/Scoring break/:/Complete/);
 }
 await click('#go');assert.equal(await p.textContent('#clock'),'1:45');
 await p.keyboard.press('Escape');assert.match(await p.textContent('#phase'),/stopped/);
 await click('#demo');assert.equal(await p.textContent('#clock'),'0:15');
 assert.equal(await p.isDisabled('#connectBLE'),false);
 console.log('Simulation passed')
 }finally{await b.close()}
})()