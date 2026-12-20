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
 for(let i=0;i<4;i++)await p.fill('#team'+i,(i+1)+'A');
 const popup=p.waitForEvent('popup');await click('#project');const w=await popup;
 await click('#go');await p.waitForTimeout(15500);assert.equal(await p.textContent('#phase'),'Scoring break');
 await click('#go');assert.equal(await p.innerText('#clock'),'1:45');
 await p.waitForTimeout(105500);assert.equal(await p.textContent('#phase'),'Complete');await click('#reset');await click('#replay');
 await p.fill('#score0','46');await click('#final');assert.match(await w.innerText('body'),/46/);
 await click('#next');await p.reload();await tab('Standings');assert.match(await p.innerText('#panel'),/1A/);
 await tab('Setup');const dl=p.waitForEvent('download');await click('#offline');const copy=require('path').join(require('os').tmpdir(),'rc-'+Date.now()+'.html');await (await dl).saveAs(copy);
 await p.unrouteAll();await p.context().setOffline(true);await p.goto(require('url').pathToFileURL(copy).href);
 await tab('Standings');assert.match(await p.innerText('#panel'),/1A/);
 await tab('Skills');await click('#go');await click('#stop');await click('#record');
 await tab('Playoffs');await p.selectOption('#size','2');await click('#yes');await click('#yes');await click('#draw');assert.match(await p.innerText('#panel'),/Final/);require("fs").unlinkSync(copy);console.log("passed")
 }finally{await b.close()}
})()