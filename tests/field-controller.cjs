const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
 const p=await b.newPage({viewport:{width:1320,height:900},deviceScaleFactor:.55});
 p.on('pageerror',e=>console.log('error',e.message.slice(0,140)));

 p.setDefaultTimeout(6500);
 await p.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)}));
 await p.goto('https://rc.test/field.html');
 await p.evaluate(()=>{
 const originalDigest=crypto.subtle.digest.bind(crypto.subtle);
 crypto.subtle.digest=(algo,data)=>new TextDecoder().decode(data)==='VEX-Field-MOCK'
 ?Promise.resolve(Uint8Array.from('1749333f4367ff42c9f75442508c139536c7fcbb8529172f0eb301b9ee175a4c'.match(/../g),n=>parseInt(n,16)).buffer)
 :originalDigest(algo,data);
 });
 p.on('dialog',d=>{console.log(d.message());d.accept()});
 const click=s=>p.click(s),tab=s=>click('[data-page='+s+']');

 await p.evaluate(()=>{
 const device=new EventTarget();device.name='VEX-Field-MOCK';
 let flags=0;window.received=[];
 window.finishBoardPeriod=()=>{flags=0;window.boardMode=3};
 device.gatt={async connect(){this.connected=true;return this},disconnect(){this.connected=false},
 async getPrimaryService(uuid){if(uuid!==service)throw Error();return this},
 async getCharacteristic(uuid){
 if(uuid===statusUUID)return {async readValue(){return new DataView(Uint8Array.of(1,196+(flags>>1),window.boardMode??(flags&1),0,96,234,0,0,0,0,0,0,0,0,0,0).buffer)}};
 if(uuid.startsWith('ad3e0003'))return {async readValue(){return new TextEncoder().encode(JSON.stringify({device_name:device.name,firmware_version:window.version||'1.3.7',chip_model:'ESP32-S3'}))}};
 if(uuid.startsWith('ad3e0005'))return {async readValue(){return new TextEncoder().encode('{"battery_percent":72}')}};
 if(uuid.startsWith('ad3e0004'))return {properties:{write:true},async writeValueWithResponse(v){
 const cmd={'1,1,0,0':'AUTO','1,1,1,0':'DRIVER','1,1,2,0':'MATCH','1,1,3,0':'MATCH_DRIVER','1,2,0,0':'START','1,3,0,0':'STOP'}[v.join(',')];window.received.push(cmd);
 if(cmd==='MATCH_DRIVER')window.boardMode=3;
 if(cmd==='MATCH')window.boardMode=2;
 if(cmd==='AUTO')flags=0;if(cmd==='DRIVER')flags=1;if(cmd==='START')flags|=2;if(cmd==='STOP')flags&=1;
 }};
 throw Error()
 }};
 Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>device}})
 });

 const scoring=async i=>click('#scoreMode button:nth-child('+i+')');
 await click('[data-count="0"][data-step="1"]');
 await scoring(2);
 await p.fill('#skillTeam','3131V');await p.press('#skillTeam','Tab');
 await click('[data-count="9"][data-step="1"]');
 await click('[data-count="5"][data-step="1"]');
 await click('[data-set="0"][data-choice="Red"]');
 await click('[data-count="2"][data-step="1"]');
 assert.equal(await p.innerText('#skillPoints'),'23');
 await click('#undoScore');
 await p.selectOption('#skillType','Autonomous coding');
 assert.equal(await p.innerText('#skillPoints'),'0');
 await p.selectOption('#skillType','Driving');
 assert.equal(await p.innerText('#skillPoints'),'15');
 await p.setViewportSize({width:390,height:840});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.setViewportSize({width:1320,height:900});
 await click('#saveRun');
 assert.equal(await p.evaluate(()=>e.attempts[0].score),15);
 await scoring(1);
 assert.equal(await p.inputValue('#score0'),'5');
 await tab('Skills');
 assert.match(await p.innerText('#panel'),/3131V/);
 await click('[data-page="Field Control"]');
 await click('[data-format="Auto Skills"]');
 assert.equal(await p.locator('[data-port]:visible').count(),1);
 assert.equal(await p.innerText('#clock'),'1:00');
 await click('[data-format="Driver Skills"]');
 
 await click('#project');
 await click('#go');assert.equal(await p.innerText('#clock'),'3');
 assert.equal(await p.evaluate(()=>win.document.querySelector('strong').textContent),'3');
 await p.evaluate(()=>win.close());
 await p.keyboard.press('Escape');await click('#go');
 await p.waitForFunction(()=>phase==='Driver Skills'&&live());
 await click('#allOff');assert.equal(await p.evaluate(()=>live()),false);
 assert(await p.isDisabled('#go'));
 await click('[data-format="Match play"]');
 assert.equal(await p.locator('[data-port]:visible').count(),4);
 await click('#go');await p.waitForFunction(()=>live());
 const finish=()=>p.evaluate(()=>{deadline=performance.now()-1;tick()});
 await finish(); assert.equal(await p.evaluate(()=>phase),'Scoring break');
 assert.equal(await p.evaluate(()=>live()),false);
 await click('#go');await p.waitForFunction(()=>live()&&phase==='Driver control');
 assert.equal(await p.innerText('#clock'),'1:45');
 await finish();assert.equal(await p.evaluate(()=>phase),'Complete');
 await click('#reset');
 await p.setViewportSize({width:390,height:840});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.setViewportSize({width:1320,height:900});
 await click('#connectBLE');
 await p.waitForFunction(()=>remote.sample?.mode==='AUTO');
 await p.waitForFunction(()=>document.querySelector('#battery').textContent.includes('72%'));
 assert.equal(await p.isVisible('#timerKeys'),false);
 assert.deepEqual(await p.evaluate(()=>window.received),[]);
 const pick=k=>click('[data-format="'+k+'"]');
 await pick('Match play');
 assert.equal(await p.locator('[data-port]:visible').count(),4);
 assert.match(await p.innerText('#formatHelp'),/Prepare board match/);
 assert(await p.locator('#formatHelp').evaluate(el=>el.offsetHeight<130));
 await p.setViewportSize({width:390,height:840});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.setViewportSize({width:1320,height:900});
 assert.equal(await p.isVisible('#timerAccess'),false);
 await click('#useLaptop');
 assert.equal(await p.evaluate(()=>remote.active),false);
 assert.equal(await p.innerText('#clock'),'0:15');
 await click('#go');await p.waitForFunction(()=>live());
 await finish();assert.equal(await p.evaluate(()=>phase),'Scoring break');
 await click('#go');await p.waitForFunction(()=>live()&&phase==='Driver control');
 await finish();await click('#reset');
 assert.deepEqual(await p.evaluate(()=>window.received),[]);
 await click('#connectBLE');await p.waitForFunction(()=>remote.sample?.mode==='AUTO');
 await pick('Auto Skills');
 assert.deepEqual(await p.evaluate(()=>window.received),[]);
 await tab('Field');
 assert.equal(await p.isVisible('#timerAccess'),false);
 await click('[data-page="Field Control"]');
 await click('#timerAccessToggle');
 await click('[data-op=START]');await click('#allOff');
 assert(await p.isDisabled('[data-op=START]'));
 assert.deepEqual(await p.evaluate(()=>window.received),[]);
 await click('#allOff');
 for(const [cmd,mode,running] of [['DRIVER','DRIVER',false],['START','DRIVER',true],['STOP','DRIVER',false],['AUTO','AUTO',false]]){
 if(cmd==='AUTO'||cmd==='DRIVER')await pick(cmd==='AUTO'?'Auto Skills':'Driver Skills');
 else await click(cmd==='STOP'?'#allOff':'[data-op='+cmd+']');
 await p.waitForFunction(([m,r])=>remote.sample?.mode===m&&remote.sample.running===r,[mode,running]);
 if(cmd==='STOP'){
  assert(await p.isDisabled('[data-op=START]'));
  await click('#allOff');assert(await p.isEnabled('[data-op=START]'));
 }
 }
 assert.deepEqual(await p.evaluate(()=>window.received),['DRIVER','START','STOP','AUTO']);
 await click('#timerAccessToggle');
 await p.evaluate(()=>window.boardMode=1);
 await p.waitForFunction(()=>remote.sample.id===1);
 await pick('Match play');
 assert(await p.isVisible('#driverTest'));
 assert(!await p.isVisible('#timerAccessToggle'));
 await click('#driverTest');
 assert.match(await p.innerText('#boardNote'),/Brain enabled with the timer stopped/);
 assert.equal(await p.innerText('[data-op=START]'),'Request Driver · 60 s');
 assert.equal(await p.innerText('[data-op=STOP]'),'Request Stop');
 assert.equal(await p.locator('[data-port]:visible').count(),0);
 assert.equal(await p.evaluate(()=>remote.session.preview),null);
 await click('[data-op=START]');await p.keyboard.press('Escape');
 assert.deepEqual(await p.evaluate(()=>window.received),['DRIVER','START','STOP','AUTO']);
 assert.equal(await p.isVisible('[data-op=AUTO]'),false);
 await click('[data-op=START]');
 await p.waitForFunction(()=>remote.sample.running);
 await tab('Field');
 assert.equal(await p.isVisible('[data-op=START]'),false);
 assert(await p.isVisible('[data-op=STOP]'));
 await click('[data-op=STOP]');
 await p.waitForFunction(()=>!remote.sample.running&&!remote.session.request);
 await click('[data-page="Field Control"]');
 assert.match(await p.innerText('#commandStatus'),/Check the Brain for disable/);
 await click('[data-op=START]');
 await p.evaluate(()=>window.boardMode=2);
 await p.waitForFunction(()=>remote.sample.id===2&&!countIn&&!remote.session.armed);
 assert.equal(await p.isVisible('#timerAccess'),false);
 assert.match(await p.innerText('#boardNote'),/Driver/);
 await p.evaluate(()=>window.boardMode=3);
 await p.waitForFunction(()=>remote.sample.id===3);
 assert.match(await p.innerText('#sequence'),/Match Driver/);
 assert.deepEqual(await p.evaluate(()=>window.received.slice(4)),['START','STOP']);
 await click('#armMatch');
 const modal=p.getByRole('dialog',{name:'Prepare a bench match?'});
 for(const [width,height] of [[1320,900],[360,740],[320,568]]){
  await p.setViewportSize({width,height});
  assert(await modal.evaluate(d=>d.scrollWidth<=d.clientWidth && d.scrollHeight<=d.clientHeight &&
   parseFloat(getComputedStyle(d.querySelector('h2')).fontSize)<=24 && d.getBoundingClientRect().bottom<=innerHeight));
 }
 await p.setViewportSize({width:1320,height:900});
 await click('#confirmMatch');
 await p.waitForFunction(()=>remote.session.matchTest==='auto'&&!remote.session.request);
 assert.equal(await p.innerText('#clock'),'0:15');
 assert.equal(await p.innerText('[data-op=START]'),'Start Auto · 0:15');
 assert.match(await p.innerText('[data-op=STOP]'),/All ports/);
 await click('[data-op=START]');await p.keyboard.press('Escape');
 assert.deepEqual(await p.evaluate(()=>window.received.slice(6)),['MATCH']);
 await click('[data-op=START]');
 await p.waitForFunction(()=>remote.sample.running);
 await p.evaluate(()=>window.finishBoardPeriod());
 await p.waitForFunction(()=>remote.session.matchTest==='hold');
 assert.equal(await p.innerText('#clock'),'1:45');
 await tab('Field');await click('[data-page="Field Control"]');
 assert.deepEqual(await p.evaluate(()=>window.received.slice(6)),['MATCH','START']);
 await click('[data-op=START]');await p.waitForFunction(()=>remote.sample.running);
 await click('[data-op=STOP]');await p.waitForFunction(()=>remote.session.matchTest==='end');
 assert.deepEqual(await p.evaluate(()=>window.received.slice(6)),['MATCH','START','START','STOP']);
 await click('#armMatch');await click('#confirmMatch');
 await p.waitForFunction(()=>remote.session.matchTest==='auto'&&!remote.session.request);
 for(const stage of ['hold','end']){
  await click('[data-op=START]');await p.waitForFunction(()=>remote.sample.running);
  await p.evaluate(()=>window.finishBoardPeriod());
  await p.waitForFunction(expected=>remote.session.matchTest===expected,stage);
 }
 assert.deepEqual(await p.evaluate(()=>window.received.slice(10)),['MATCH','START','START']);
 await click('#timerAccessToggle');
 await p.evaluate(()=>window.boardMode=2);
 await p.waitForFunction(()=>remote.sample.id===2);
 await click('#armDriver');await click('#confirmMatch');
 await p.waitForFunction(()=>remote.session.matchTest==='driverReady'&&!remote.session.request);
 assert.equal(await p.innerText('[data-op=START]'),'Start Driver · 1:45');
 assert.deepEqual(await p.evaluate(()=>window.received.slice(13)),['MATCH_DRIVER']);
 await click('[data-op=START]');await p.waitForFunction(()=>remote.sample.running);
 await click('[data-op=STOP]');await p.waitForFunction(()=>remote.session.matchTest==='end');
 await click('#timerAccessToggle');
 await p.evaluate(()=>delete window.boardMode);
 await click('#connectBLE');assert.equal(await p.isVisible('#timerAccess'),false);
 await click('#connectBLE');
 await p.waitForFunction(()=>remote.sample?.mode==='AUTO');
 assert.equal(await p.isVisible('#timerKeys'),false);
 await click('#connectBLE');
 await p.evaluate(()=>window.version='1.3.8');
 await click('#connectBLE');await p.waitForFunction(()=>remote.sample?.mode==='AUTO');
 assert.equal(await p.isVisible('#timerAccess'),false);
 await pick('Match play');assert.equal(await p.isVisible('#armMatch'),false);
 console.log('Verified timer mock, default read-only and version guard passed')
 }finally{await b.close()}
})()
