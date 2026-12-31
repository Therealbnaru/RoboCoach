const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844}});
  p.setDefaultTimeout(6000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const sku='RE-V5RC-26-4961',id='gogNT8nHRmM',start='2026-11-07T16:00:00Z',end='2026-11-07T21:00:00Z';
  const b={id,start,end},match={division:1,red:['2862B'],blue:['1A'],round:2,actual:start};
  const data={
   'replay-index.js':{events:{[sku]:{broadcasts:[b,b,{...b,id:'dejfCm5zZVg'}]}}},
   'replay-timing.js':{2:{sku,hold:true}},
   'catalog.json':{events:{[sku]:{name:'Supernova',total:3,review:2}}},
   calendar:{meta:{last_page:1},data:[]},
   [sku+'.json']:{schema:1,sku,sources:{[id]:b},rows:{
    1:{...match,id:1,name:'Q1',confidence:'verified',clip:{id,at:10,end:140}},
    2:{...match,id:2,name:'Q120',confidence:'verified',clip:{id,at:180,end:310}},
    3:{...match,id:3,name:'Q121',confidence:'review',proposal:{id,at:340,end:470}}
   }}
  };
  let offline=false;
  let release;
  const gate=new Promise(resolve=>release=resolve);
  await p.route('**/*',async r=>{
   const u=new URL(r.request().url()),key=u.pathname.split('/').pop();
   if(u.host==='rc.test')return r.fulfill({path:key});
   if(process.argv[2]&&u.origin===new URL(process.argv[2]).origin)return r.continue();
   if(data[key])await gate;
   if(offline||!data[key])return r.abort();
   return r.fulfill({body:(key.endsWith('.js')?'window.data=':'')+JSON.stringify(data[key])});
  });
  await p.setViewportSize({width:1887,height:913});
  await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
  await p.click('#videosView');
  const loading=p.getByText(/Loading videos/);
  await loading.waitFor();
  const positions=()=>p.locator('#videos h1,#videos form').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().top));
  const before=await positions();
  assert(before.length>=2&&before[0]<160,JSON.stringify(before));
  release();
  await loading.waitFor({state:'hidden'});
  await p.waitForSelector('#videos article');
  assert.deepEqual(await positions(),before);
  console.log(await p.locator('#appVersion').innerText(),'Loading and loaded positions',before);
  if(process.argv[2])return;
  await p.setViewportSize({width:390,height:844});
  await p.goto('https://rc.test/index.html?view=videos&team=2862b%201a&join=All');
  const wait=s=>p.waitForFunction(s=>document.getElementById('videos').innerText.includes(s),s);
  await wait('1 recording · 1 match clip');
  assert.equal(await p.evaluate(()=>document.body.scrollWidth),390);
  await p.evaluate(()=>document.querySelector('#videos article button').click());
  assert.equal(await p.evaluate(()=>document.querySelectorAll('#videos iframe').length),1);
  await p.evaluate(()=>{localStorage.setItem('rc.clip.1',JSON.stringify({id:'gogNT8nHRmM',at:20,end:150}));teamsView.click()});
  await p.goBack();await wait('1 recording');
  for(let i=0;i<2;i++){await p.reload();await wait('1 recording')}
  await p.evaluate(()=>document.querySelector('#videos .vbuttons').lastChild.click());
  await wait('My saved clip');
  assert.equal(await p.evaluate(()=>document.querySelector('.video-results h3').textContent),'Verified clips');
  assert.equal(await p.evaluate(()=>document.querySelector('.video-search details').open),false);
  await p.evaluate(()=>[...document.querySelectorAll('#videos article summary')].find(e=>e.innerText.includes('need review')).click());
  await wait('Q121');await wait('Q120');
  await wait('Unverified previews (1)');
  const preview=p.getByRole('button',{name:/^Preview /});
  assert.equal(await preview.count(),1);
  await preview.click();
  assert.match(await p.locator('#videos iframe').getAttribute('src'),/start=340&end=470/);
  await p.evaluate(()=>{const t=[...document.querySelectorAll('#videos select')].find(s=>s.textContent.includes('Verified only'));t.value='Verified only';t.dispatchEvent(new Event('input',{bubbles:true}))});
  await p.waitForFunction(()=>!document.querySelector('#videos').innerText.includes('Unverified previews'));
  assert.equal(await preview.count(),0);
  await p.evaluate(()=>{const t=document.querySelectorAll('#videos input')[1];t.value='2862';t.dispatchEvent(new Event('input',{bubbles:true}))});
  await wait('No videos match');
  offline=true;await p.reload();await wait('unavailable');
  assert.deepEqual(errors,[]);console.log('Videos mobile, holds, filters, player, Back, saved corrections and offline checks passed');
 }finally{await browser.close()}
})();
