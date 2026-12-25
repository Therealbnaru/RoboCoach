const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch();
 try{
  const p=await browser.newPage();
  if(!process.argv[2])await p.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)}));
  await p.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
  console.log(await p.evaluate(()=>appVersion.textContent));
  for(const width of [1440,948,390]){
   await p.setViewportSize({width,height:840});
   for(const expanded of [false,true]){
    const [w,h,radius]=await p.evaluate(expanded=>{
     document.getElementById('videoReview').classList.toggle('review-expanded',expanded);
     document.getElementById('empty').hidden=true;const track=document.getElementById('timeline');
     const dot=document.createElement('button');dot.className='marker';dot.style.left='50%';track.replaceChildren(dot);
     return [dot.offsetWidth,dot.offsetHeight,getComputedStyle(dot).borderRadius];
    },expanded);
    console.log(width,expanded,w,h,radius);
    assert.equal(w,h);assert.equal(w,expanded?9:15);assert.equal(radius,'50%');
   }
  }
 }finally{await browser.close()}
})();
