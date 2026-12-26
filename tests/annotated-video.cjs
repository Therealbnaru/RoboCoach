const {chromium}=require('playwright'),assert=require('node:assert/strict');
const run=(cmd,args)=>require('child_process').execFileSync(cmd,['-v','error',...args]);
(async()=>{
 const b=await chromium.launch();
 try{
  const page=await b.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>console.error(e.message));
  if(!process.argv[2])await page.route('https://rc.test/**',r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)}));
  await page.goto(process.argv[2]||'https://rc.test/index.html',{waitUntil:'domcontentloaded'});
  console.log(await page.evaluate(()=>appVersion.textContent));
  const fixture=run('ffmpeg',['-f','lavfi','-i','color=blue:s=640x360:r=30:d=2','-f','lavfi','-i','sine=frequency=400:duration=2','-c:v','libvpx','-c:a','libopus','-f','webm','pipe:1']);
  await page.evaluate(data=>{
   const blob=new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],{type:'video/webm'});
   loadMatch({name:'Test.webm',id:'demo'},blob,{notes:[[.5,'Watch the center']],drawings:[[.5,[{color:'#ff0000',points:[{x:.1,y:.5},{x:.9,y:.5}]}]]]});
  },fixture.toString('base64'));
  await page.waitForFunction(()=>video.readyState>=2);
  await page.click('#renderReview');console.log(await page.innerText('#renderMessage'));
  await page.click('#renderStart');await page.click('#renderCancel');
  await page.waitForSelector('#renderStart');
  const download=page.waitForEvent('download');
  await page.click('#renderStart');
  const file=await download,path=await file.path();console.log(file.suggestedFilename());
  const streams=JSON.parse(run('ffprobe',['-show_streams','-of','json',path])).streams;
  assert.ok(streams.some(s=>s.codec_type==='audio'));
  const audio=run('ffmpeg',['-i',path,'-vn','-ac','1','-ar','8000','-f','s16le','pipe:1']);
  assert.ok(new Int16Array(audio.buffer,audio.byteOffset,audio.length/2).some(v=>v>500),'audible source');
  const pixels=run('ffmpeg',['-i',path,'-ss','2','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
  const center=(180*640+320)*3;
  assert.ok(pixels[center]>140&&pixels[center]>pixels[center+2]+40,'red stroke');
  assert.ok(pixels.subarray(320*640*3).some((x,i)=>i%3===0&&x>170),'white caption');
  assert.ok(await page.evaluate(()=>notes.size===1&&drawings.size===1&&video.currentTime===0));
  console.log('Export, cancellation, audio track, stroke, note and intact editor passed');
 }finally{await b.close()}
})();
