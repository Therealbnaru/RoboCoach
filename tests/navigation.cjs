const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({headless:true});
 try{const p=await b.newPage();
 p.setDefaultTimeout(6500);
 await p.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)}));

 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto('https://rc.test/index.html');await p.setViewportSize({width:390,height:844});
 await Promise.all([p.waitForEvent('filechooser'),p.click('#stageOpen')]);
 for(const name of ['profile','scout']){
 await p.click('#'+name+'View');await p.evaluate(n=>{const form=document.getElementById(n+'Form');form.elements.team.value='3131V';form.requestSubmit()},name);
 }
 await p.reload();await p.click('#profileView');assert.equal(await p.evaluate(()=>profileForm.elements.team.value),'3131V');
 await p.click('#scrimView');
 await p.fill('textarea[name=teams]','1A,2B,3C,4D,5E,6F');
 await p.evaluate(()=>scrimForm.requestSubmit());await p.waitForFunction(()=>scrimMatches.rows.length===12);
 await p.click('#fieldRun');await p.click('[data-page="Schedule"]');await p.waitForSelector('.openMatch');
 assert.equal(await p.locator('.openMatch').count(),12);await p.click('.openMatch');
 assert(await p.inputValue('#team0'));assert.deepEqual(errors,[]);console.log('Video chooser, profile, scouting, 12-match schedule transfer passed')
 }finally{await b.close()}})()