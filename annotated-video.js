// Encode a separate playback surface. Never seek the editor or alter its review.
(()=>{
 const dialog=byId('renderDialog'),message=byId('renderMessage'),start=byId('renderStart');
 const cancel=byId('renderCancel'),progress=byId('renderProgress');
 let job;
 const formats=['video/mp4;codecs=avc1.42E028,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm','video/mp4'];
 const mime=window.MediaRecorder&&formats.find(f=>MediaRecorder.isTypeSupported(f));
 byId('renderReview').onclick=()=>{
  const unsupported=!mime||!HTMLCanvasElement.prototype.captureStream||!window.AudioContext;
  const local=url&&video.src===url&&video.readyState>=2&&
   youtubeVideo.hidden&&!clipClock&&!liveTabVideo.srcObject&&frozenLiveFrame.hidden;
  const count=timestamps().length;
  start.hidden=!!(unsupported||!local||!count);
  message.textContent=unsupported?'Video export needs a browser with recording support. Try desktop Chrome or Edge.':
   !local?'Open an imported video file in Review. Embedded YouTube videos and live tabs cannot be exported.':
   !count?'Add a drawing or save a note before exporting.':
   'Downloads a video ('+(mime.includes('mp4')?'MP4':'WebM')+')'+' with audio and '+count+' marked frame'+(count===1?'':'s')+'. Each drawing pauses for 3 seconds. Notes get extra reading time. Keep this tab visible while the full video plays through locally.';
  if(local)video.pause();
  progress.hidden=true;cancel.textContent='Close';dialog.showModal();
 };
 cancel.onclick=()=>job?job.abort():dialog.close();
 dialog.oncancel=e=>{if(job){e.preventDefault();job.abort()}};
 dialog.onkeydown=e=>e.stopPropagation();

 function captions(ctx,text){
  const size=Math.max(12,Math.round(Math.min(ctx.canvas.width/33,ctx.canvas.height/18)));
  ctx.font='600 '+size+'px system-ui';
  const lines=[];
  for(const paragraph of text.split('\n')){
   let line='';
   for(const token of paragraph.split(/(\s+)/)){
    if(ctx.measureText(line+token).width>ctx.canvas.width*.89&&line){
     lines.push(line.trim());line='';
    }
    for(const char of token){
     if(ctx.measureText(line+char).width>ctx.canvas.width*.89){lines.push(line);line=''}
     line+=char;
    }
   }
   lines.push(line.trim());
  }
  return lines;
 }
 async function render(signal){
  const source=document.createElement('video'),canvas=document.createElement('canvas');
  const ratio=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight),1080/Math.min(video.videoWidth,video.videoHeight));
  canvas.width=2*Math.round(video.videoWidth*ratio/2);canvas.height=2*Math.round(video.videoHeight*ratio/2);
  const ctx=canvas.getContext('2d'),chunks=[];
  const marks=timestamps().map(t=>({t,strokes:structuredClone(drawings.get(t)||[]),lines:notes.get(t)?captions(ctx,notes.get(t)):[]}));
  const audio=new AudioContext();
  let stream,recorder,raf,timer,timeout,repeat;
  try{
   const destination=audio.createMediaStreamDestination();
   audio.createMediaElementSource(source).connect(destination);
   await audio.resume();
   stream=canvas.captureStream(30);
   stream.addTrack(destination.stream.getAudioTracks()[0]);
   recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000});
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   const hidden=()=>{if(document.hidden)job?.abort('hidden')};
   document.addEventListener('visibilitychange',hidden,{signal});
   await new Promise((resolve,reject)=>{
    let index=0,holding=false,last=0,lastProgress=performance.now();
    const fail=()=>reject(Error('Export failed. Try a shorter local file or another browser.'));
    const safe=fn=>()=>{try{fn()}catch(error){reject(error)}};
    signal.onabort=()=>reject(Error(signal.reason==='hidden'?'Export stopped because the tab was hidden. Keep it visible and try again.':'Export canceled.'));
    if(signal.aborted)return signal.onabort();
    recorder.onerror=source.onerror=fail;
    recorder.onstop=resolve;
    const draw=()=>ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const resume=()=>{
     holding=false;lastProgress=performance.now();
     if(!source.ended)source.play().catch(fail);
     raf=requestAnimationFrame(tick);
    };
    function hold(mark){
     source.pause();holding=true;
     const page=safe(()=>{
      const lines=mark.lines.splice(0,3);
      function paint(){
       draw();
       paintReviewStrokes(ctx,canvas,mark.strokes);
       if(lines.length){
        const h=Math.max(16,Math.round(Math.min(canvas.width/33,canvas.height/18)*1.45));
        const y=canvas.height-h*(lines.length+0.6);
        ctx.fillStyle='rgba(0,0,0,.82)';ctx.fillRect(0,y,canvas.width,canvas.height-y);
        ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle';
        lines.forEach((line,i)=>ctx.fillText(line,canvas.width/2,y+h*(i+.8)));
       }
      }
      paint();repeat=setInterval(safe(paint),100);
      timer=setTimeout(()=>{clearInterval(repeat);if(mark.lines.length)page();else resume()},Math.max(3000,lines.join(' ').length*58));
     });
     page();
    }
    const tick=safe(()=>{
     const t=source.currentTime;
     if(t!==last){last=t;lastProgress=performance.now()}
     if(Number.isFinite(source.duration))progress.value=t/source.duration;else progress.removeAttribute('value');
     message.textContent='Exporting '+format(t)+' / '+(Number.isFinite(source.duration)?format(source.duration):'end')+' · Keep this tab visible.';
     draw();
     if(index<marks.length&&(marks[index].t<=t||source.ended))return hold(marks[index++]);
     if(source.ended){recorder.stop();return}
     raf=requestAnimationFrame(tick);
    });
    timeout=setInterval(()=>{if(!holding&&performance.now()-lastProgress>20000)fail()},1000);
    source.onloadeddata=safe(()=>{
     source.onloadeddata=null;
     draw();recorder.start(1000);tick();
     if(!holding)source.play().catch(fail);
    });
    source.playsInline=true;source.preload='auto';source.src=url;
   });
   if(!chunks.length)throw Error('No video was recorded.');
   return new Blob(chunks,{type:recorder.mimeType});
  }finally{
   clearInterval(repeat);clearInterval(timeout);clearTimeout(timer);cancelAnimationFrame(raf);
   if(recorder?.state==='recording')recorder.stop();
   stream?.getTracks().forEach(t=>t.stop());
   source.pause();source.removeAttribute('src');source.load();audio.close();
  }
 }
 start.onclick=async()=>{
  job=new AbortController();
  start.hidden=true;cancel.textContent='Cancel export';progress.hidden=false;progress.value=0;
  message.textContent='Preparing video…';
  const name=window.RoboCoachArchive.safeName(currentMatch?.name||'Match').replace(/\.[a-z0-9]{2,5}$/i,'');
  try{
   const blob=await render(job.signal);
   const filename=name+'-annotated.'+(blob.type.includes('mp4')?'mp4':'webm');
   downloadMatchBlob(blob,filename);message.textContent='Download started for '+filename+'.';
  }catch(error){message.textContent=error.message;start.hidden=false}
  finally{job.abort();job=null;cancel.textContent='Close';progress.hidden=true}
 };
})();
