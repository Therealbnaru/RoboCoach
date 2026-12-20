const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
 const p=await b.newPage({viewport:{width:1366,height:768},deviceScaleFactor:.55});
 p.on('pageerror',e=>console.log('error',e.message.slice(0,140)));

 p.setDefaultTimeout(2400);
 await p.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)}));
 await p.goto('https://rc.test/field.html');
 p.on('dialog',d=>{console.log(d.message());d.accept()});
 const click=s=>p.click(s),tab=s=>click('[data-page='+s+']');

 if(process.argv[2]){
 const rows=require('fs').readFileSync(process.argv[2],'utf8').trim().split(/\r?\n/).slice(1);
 await p.evaluate(rows=>{
  for(const row of rows){
   const [,mode,run,ms,,,,hex]=row.split(',');
   const packet=decodeStatus(new DataView(Uint8Array.from(hex.match(/../g),v=>parseInt(v,16)).buffer));
   if(packet.mode!==mode||packet.running!==(run==='1')||packet.remainingMs!==+ms)throw Error('Replay mismatch');
  }
 },rows);
 console.log(rows.length,'packets replayed');
 }
 await p.evaluate(()=>{
  let concurrent=0;
  const device=new EventTarget();
  device.name='VEX-Field-TEST';
  device.gatt={
   async connect(){this.connected=true;return this},
   disconnect(){this.connected=false},
   async getPrimaryService(uuid){if(uuid==='battery_service')return {getCharacteristic:async()=>({readValue:async()=>new DataView(Uint8Array.of(53).buffer)})};if(uuid!==service)throw Error();return this},
   async getCharacteristic(uuid){if(uuid!==statusUUID)throw Error();return this},
   async readValue(){
    if(++concurrent>1)throw Error();
    await new Promise(r=>setTimeout(r,30));
    concurrent--;
    if(window.stall)return new Promise(()=>{});
    return new DataView(Uint8Array.from(window.packet.match(/../g),v=>parseInt(v,16)).buffer)
   }
  };
  window.controller=device;
  window.packet='01c50100a2e90000610600006cdc0300';
  Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async o=>{
   if(o.filters[0].namePrefix!=='VEX-Field-'||o.optionalServices[0]!==service)throw Error();
   return device
  }}})
 });
 const popup=p.waitForEvent('popup');await click('#project');const w=await popup;
 await click('#connectBLE');await p.waitForFunction(()=>remote.sample?.running);
 assert.equal(await p.textContent('#clock'),'1:00');
 assert.equal(await p.isVisible('#controls'),false);
 assert.match(await p.innerText('#battery'),/53%/);

 await p.keyboard.press('Space');assert.equal(await p.evaluate(()=>live()),false);
 await p.evaluate(()=>window.packet='01c5000010270000610600006cdc0300');
 await p.waitForFunction(()=>remote.sample?.mode==='AUTO');
 assert.match(await w.innerText('body'),/AUTO/);
 await p.waitForTimeout(320);assert.equal(await p.textContent('#clock'),'0:10');
 await p.evaluate(()=>controller.dispatchEvent(new Event('gattserverdisconnected')));
 assert.equal(await p.textContent('#clock'),'—:—');assert.match(await w.innerText('body'),/—:—/);
 await click('#connectBLE');await p.waitForFunction(()=>remote.sample?.running);
 await p.evaluate(()=>window.stall=true);
 await p.waitForTimeout(2700);assert.equal(await p.textContent('#clock'),'—:—');
 await click('#localClock');assert.equal(await p.isVisible('#controls'),true);
 await click('[data-count="5"][data-step="1"]');await click('[data-set="0"][data-choice="Red"]');await click('[data-count="10"][data-step="1"]');await click('[data-count="2"][data-step="1"]');await click('[data-count="4"][data-step="1"]');await click('[data-set="auto"][data-choice="Blue"]');
 assert.equal(await p.inputValue('#score0'),'28');assert.equal(await p.inputValue('#score1'),'17');
 await click('#rotateMap');assert.equal(await p.getAttribute('[data-zone="0"]','data-pos'),'1');
 await click('#focusScore');await click('[data-count="5"][data-step="1"]');assert.equal(await p.inputValue('#score0'),'38');
 await click('#undoScore');assert.equal(await p.inputValue('#score0'),'28');await click('#focusScore');await p.reload();console.log('Confirm bottom',await p.locator('#final').evaluate(el=>el.getBoundingClientRect().bottom));assert.equal(await p.inputValue('#score0'),'28');
 await p.setViewportSize({width:375,height:780});

 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('Bluetooth mock passed')
 }finally{await b.close()}
})()