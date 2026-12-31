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
  await page.evaluate(async data=>{
   const blob=new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],{type:'video/webm'});
   await write([
     ['matches',{id:'one',name:'Qualifier 10',folder:'Unfiled'}],
     ['videos',blob,'one'],
     ['annotations',{notes:[[.5,'Watch the center']],drawings:[[0,[]],[.5,[]]]},'one'],
     ['matches',{id:'two',name:'Qualifier 2',folder:'Unfiled'}],
     ['videos',blob,'two'],
     ['annotations',{notes:[[1,'Defense']],drawings:[]},'two']
   ]);
   await refreshLibrary();
  },fixture.toString('base64'));
  await page.click('#openFilm');
  const rows=page.locator('#filmRows').getByRole('button');
  await rows.first().waitFor();
  assert.equal(await rows.count(),3);
  await page.fill('#filmSearch','CENTER 10');
  assert.equal(await rows.count(),1);
  await rows.first().click();
  await page.waitForFunction(()=>currentMatch?.id==='one' && Math.abs(video.currentTime-.5)<.03 && !noteDialog.hidden);
  assert.equal(await page.innerText('#noteReadout'),'Watch the center');
  await page.click('#openFilm');
  await page.fill('#filmSearch','');
  await page.selectOption('#filmKind',{label:'Drawings'});
  await rows.first().waitFor();
  assert.equal(await rows.count(),2);
  await rows.first().click();
  await page.waitForFunction(()=>video.readyState>=2 && video.currentTime===0 && noteDialog.hidden);
  await page.setViewportSize({width:360,height:740});
  await page.click('#openFilm');
  await page.selectOption('#filmKind',{label:'Notes'});
  await rows.first().waitFor();
  assert(await page.locator('#filmRoom').evaluate(d=>d.scrollWidth<=d.clientWidth));
  await rows.first().click();
  await page.waitForFunction(()=>currentMatch?.id==='two' && video.currentTime===1);
  await page.click('#openFilm');
  await page.selectOption('#filmKind',{label:'Notes'});
  const stars=page.locator('#filmRows').getByRole('checkbox');
  await stars.first().check();
  await stars.last().check();
  await page.fill('#filmSearch','Defense');
  assert.equal(await page.innerText('#reviewStars'),'Review highlights (1)');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>savedMatches.length===2);
  await page.click('#openFilm');
  await page.check('#filmStars');
  await rows.first().waitFor();
  assert.equal(await rows.count(),2);
  await page.click('#reviewStars');
  await page.waitForFunction(()=>currentMatch?.id==='two' && video.currentTime===1);
  assert(await page.isDisabled('#prevHighlight'));
  await page.click('#nextHighlight');
  await page.waitForFunction(()=>currentMatch?.id==='one' && video.currentTime===.5);
  assert(await page.isDisabled('#nextHighlight'));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.click('#prevHighlight');
  await page.waitForFunction(()=>currentMatch?.id==='two' && video.currentTime===1);
  await page.click('#endHighlights');
  await page.click('#openFilm');
  await stars.first().click();
  assert.equal(await rows.count(),1);
  assert.match(await rows.first().innerText(),/Watch the center/);
  await page.uncheck('#filmStars');
  assert.equal(await rows.count(),3);
  console.log('Highlight persistence, filtered review, previous, next and removal passed');
  await page.keyboard.press('Escape');
  await page.click('#scoutView');
  await page.fill('[name="team"]','123A');
  await page.fill('[name="notes"]','Great defense');
  await page.click('#linkMoment');
  assert(!await page.isVisible('#reviewStars'));
  await rows.first().click();
  await page.click('#linkMoment');
  await rows.first().waitFor();
  assert(await rows.first().isDisabled());
  await rows.last().click();
  await page.click('#saveScout');
  await page.waitForFunction(()=>scoutingEntries[0]?.videoMoments?.length===2);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.click('#scoutView');
  const results=()=>page.click('#scoutModes [data-mode=results]');
  await results();
  await page.locator('#scoutRows').locator('summary').first().click();
  await page.getByText('Edit entry',{exact:true}).first().click();
  await page.getByRole('button',{name:/Unlink Qualifier 2 /}).click();
  await page.click('#saveScout');
  await page.waitForFunction(()=>scoutingEntries[0]?.videoMoments?.length===1);
  assert.equal(await page.evaluate(()=>scoutingEntries[0].notes),'Great defense');
  await results();
  await page.locator('#scoutRows').locator('summary').first().click();
  await page.getByRole('button',{name:/Watch Qualifier 10/}).click();
  await page.waitForFunction(()=>currentMatch?.id==='one' && video.currentTime===.5 && !noteDialog.hidden);
  console.log('Scout links, duplicate guard, edit, reload and seek passed');
  assert.deepEqual(errors,[]);
  console.log('Search, filtering, merged moments, mobile and cross-match seeking passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
