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
 async function results(page){
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.click('#scoutView');
  await page.click('#scoutModes [data-mode=results]');
 }
 await results(p);
 console.log(await p.locator('#appVersion').innerText());
 await p.evaluate(async()=>{
  const base={videoMoments:[{name:'Private',id:'one',t:0}],kind:'Match observation',team:'123A',scout:'Test',notes:'Keep left',event:'Test',autonRoutes:[{name:'Left',file:{name:'left.txt',data:'YQ=='}}]};
  await write([['scouting',{...base,id:'one'}],['scouting',{...base,id:'two',event:'Other'}]]);
  await refreshScouting();
 });
 await p.selectOption('#scoutEvent','Test');
 await p.click('#exportScout');
 const dlg=p.locator('.scout-exchange');
 assert.equal(await dlg.locator('select').inputValue()!=='all',true);
 const [download]=await Promise.all([p.waitForEvent('download'),dlg.getByText('Download JSON').click()]);
 const payload=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
 assert.equal(payload.entries.length,1);
 assert(!('videoMoments' in payload.entries[0]));
 assert.equal(payload.entries[0].autonRoutes[0].file,null);
 await p.evaluate(()=>{
  Object.defineProperty(navigator,'canShare',{value:()=>true});
  Object.defineProperty(navigator,'share',{value:async({files})=>{window.sharedReport=JSON.parse(await files[0].text())}});
 });
 await p.click('#exportScout');
 await dlg.locator('input[type=checkbox]').check();
 await dlg.getByText('Share file').click();
 await dlg.waitFor({state:'hidden'});
 assert.equal(await p.evaluate(()=>window.sharedReport.entries[0].autonRoutes[0].file.data),'YQ==');
 const other=await b.newContext({viewport:{width:375,height:810}});
 if(!process.argv[2])await other.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)||'index.html'}));
 const q=await other.newPage();q.setDefaultTimeout(7500);
 q.on('pageerror',e=>errors.push(e.message));
 await results(q);
 assert.ok(await q.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
 const entry=payload.entries[0];
 const file=(name,entries)=>({name:name+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:1,entries}))});
 const load=async files=>{
  const [picker]=await Promise.all([q.waitForEvent('filechooser'),q.click('#loadReports')]);
  await picker.setFiles(files);
 };
 const count=()=>q.evaluate(async()=> (await read('scouting','getAll')).length);
 await load([file('first',[entry]),file('second',[entry,{...entry,id:'new',team:'456B'}])]);
 const preview=q.locator('.scout-exchange');
 await preview.waitFor();
 assert.match(await preview.innerText(),/2 new .*1 duplicate/);
 assert.equal(await count(),0);
 await preview.getByText('Import new reports').click();
 await preview.waitFor({state:'hidden'});
 assert.equal(await count(),2);
 await load([file('repeat',[entry,{...entry,id:'new',team:'456B',notes:'changed'}])]);
 await preview.waitFor();
 assert.match(await preview.innerText(),/0 new .*1 duplicate .*1 conflicting/);
 assert.ok(await preview.getByText('Import new reports').isDisabled());
 assert.equal((await q.evaluate(()=>read('scouting','get','new'))).notes,'Keep left');
 await preview.getByText('Cancel').click();
 assert.deepEqual(errors,[]);
 console.log('Event scope, file privacy, mobile, multi-file preview, merge and conflict checks passed');
 }finally{await b.close()}
}
test();
