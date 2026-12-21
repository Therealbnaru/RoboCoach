// Match IDs link every participant to the same replay. Only the active player loads YouTube.
window.RCReplays = (() => {
 const el=(parent,tag,label,cls)=>{
  const x=document.createElement(tag);
  if(label!=null)x.textContent=label;
  if(cls)x.className=cls;
  if(tag==='button')x.type='button';
  parent.append(x);return x;
 };
 const link=(p,text,url)=>{
  const a=el(p,'a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
 };
 const videoId=url=>{
  try{
   const u=new URL(url),host=u.hostname.replace(/^(www|m|music)\./,'');
   const id=host==='youtu.be'?u.pathname.slice(1):host==='youtube.com'?
    (u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]+)/)?.[1]):'';
   return /^[\w-]{11}$/.test(id||'')?id:null;
  }catch{return null}
 };
 const stamp=t=>[Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(v=>String(v).padStart(2,'0')).join(':');
 const seconds=s=>{
  if(!/^(?:\d{1,2}:)?\d{1,3}:[0-5]\d$/.test(s))return NaN;
  const parts=s.split(':').map(Number);
  if(parts.length===3&&parts[1]>59)return NaN;
  return parts.reduce((a,b)=>60*a+b,0)
 };
 const key=g=>'rc.video.1.'+g.code+'.'+g.time.slice(0,10)+'.'+g.division;
 function source(g){
  const db=window.RCReplayIndex||{},event=db.events?.[g.code]||{};
  let clip=db.matches?.[g.id],custom;
  try{custom=JSON.parse(localStorage.getItem('rc.clip.'+g.id));
   const sync=JSON.parse(localStorage.getItem(key(g)));
   if(custom)clip=custom;
   if(clip?.id&&/^[\w-]{11}$/.test(clip.id))return {...clip,kind:custom?'Saved clip':'Match video'};
   if(sync&&/^[\w-]{11}$/.test(sync.id)&&g.actual){
    const at=sync.at+Math.round((Date.parse(g.actual)-sync.time)/1000);
    if(at>=0&&Number.isFinite(at))return {id:sync.id,at,kind:sync.match===g.id?'Synced':'Estimated'};
   }
  }catch{}
  if(clip?.id&&/^[\w-]{11}$/.test(clip.id))return {...clip,kind:'Match video'};
  const ms=Date.parse(g.actual);
  const runs=event.broadcasts?.filter(x=>ms>=Date.parse(x.start)&&ms<Date.parse(x.end));
  const run=runs?.length===1?runs[0]:null;
  if(run)return {id:run.id,kind:'Estimated',at:Math.round((ms-Date.parse(run.start))/1000)};
  if(event.id&&(!event.date||event.date===g.time.slice(0,10)))return {id:event.id,kind:'Full stream'};
  return {channel:event.channel,kind:event.channel?'Channel':'Find video'};
 }
 function play(g,v,refresh){
  const d=el(document.body,'dialog',null,'rc-watch');
  const head=el(d,'div',null,'replay-head');el(head,'b',g.name+' · '+v.kind);
  const close=el(head,'button','Close ×');close.onclick=()=>d.close();
  d.onclose=()=>d.remove();d.onclick=e=>{if(e.target===d)d.close()};
  el(d,'p',g.event);const frame=el(d,'iframe');frame.title=g.name+' match replay';
  frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
  let player;
  const sync=el(d,'button','Sync this match to current playback time');
  sync.hidden=!g.actual||!g.code||v.kind==='Match video'||v.kind==='Saved clip';
  sync.disabled=true;
  const note=el(d,'small');
  if(!sync.hidden)note.textContent='Pause at the start of '+g.name+' to estimate the rest of this session.';
  const origin='https://www.youtube-nocookie.com';
  if(!sync.hidden&&!window.YT&&!document.getElementById('rc-yt-api')){
   const script=el(document.head,'script');script.id='rc-yt-api';script.src='https://www.youtube.com/iframe_api';
  }
  let check;
  function attach(){
   if(sync.hidden)return;
   clearInterval(check);let tries=0;
   check=setInterval(()=>{
    if(!d.open||++tries>80){clearInterval(check);return}
    if(window.YT?.Player){
     clearInterval(check);
     player=new YT.Player(frame,{events:{onReady:()=>{sync.disabled=false}}});
    }
   },150)
  }
  d.onclose=()=>{clearInterval(check);player?.destroy();d.remove()};
  sync.onclick=()=>{
   const position=Math.floor(player?.getCurrentTime());
   if(!Number.isFinite(position))return;
   if(position==null||!confirm('Use '+stamp(position)+' for '+g.name+' and estimate other matches in this division on '+g.time.slice(0,10)+'?'))return;
   try{
    localStorage.setItem(key(g),JSON.stringify({id:v.id,at:position,time:Date.parse(g.actual),match:g.id}));
    refresh();note.textContent='Synced at '+stamp(position)+' on this device.';
   }catch{note.textContent='Could not save. Check browser storage.'}
  };
  frame.referrerPolicy='strict-origin-when-cross-origin';
  let at=v.at;const foot=el(d,'div',null,'replay-head');
  const draw=()=>{
   const start=at==null?0:Math.max(0,at-5);
   sync.disabled=true;
   if(player&&player.loadVideoById)player.loadVideoById({videoId:v.id,startSeconds:start,endSeconds:at+135});
   else frame.src=origin+'/embed/'+v.id+'?autoplay=1&playsinline=1&enablejsapi=1&origin='+encodeURIComponent(location.origin)+(at==null?'':'&start='+start+'&end='+(at+135));
   if(!player)attach();else sync.disabled=false;
   foot.replaceChildren();
   if(at!=null){
    el(foot,'button','−10s').onclick=()=>{at=Math.max(0,at-10);draw()};
    el(foot,'b',stamp(at));
    el(foot,'button','+10s').onclick=()=>{at+=10;draw()};
   }
   link(foot,'Open on YouTube ↗','https://www.youtube.com/watch?v='+v.id+'&t='+start+'s');
  };
  draw();d.showModal();
 }
 function mount(parent,n,rows){
  const box=el(parent,'section',null,'rc-replays');
  const top=el(box,'div',null,'replay-head');el(top,'h3','Match videos');
  const select=el(top,'select');select.setAttribute('aria-label','Replay competition for '+n);
  const games=rows.slice().reverse(),events=new Map();
  for(const g of games)events.set(g.code||g.event,g.event);
  el(select,'option','All events').value='';
  events.forEach((title,id)=>el(select,'option',title).value=id);
  const info=el(box,'div',null,'hint'),list=el(box,'div',null,'replay-list');
  const editor=el(box,'details');el(editor,'summary','Link a match or sync a stream');
  const form=el(editor,'form');const pick=el(form,'select');pick.setAttribute('aria-label','Match to link');
  const url=el(form,'input');url.type='url';url.placeholder='YouTube video or livestream URL';url.required=true;url.setAttribute('aria-label',url.placeholder);
  const at=el(form,'input');at.placeholder='Start time · 1:23:45 or 06:20';at.setAttribute('aria-label',at.placeholder);
  const label=el(form,'label'),sync=el(label,'input');sync.type='checkbox';
  label.append(' Estimate other matches in this division on the same day');
  const msg=el(form,'small');msg.role='status';
  const buttons=el(form,'div',null,'replay-head');
  el(buttons,'button','Save link').type='submit';
  const remove=el(buttons,'button','Remove saved link');
  const target=()=>games.find(g=>String(g.id)===pick.value);
  function load(){
   const g=target(),v=source(g);sync.checked=false;sync.disabled=!g.actual||!g.code;
   url.value=v.id?'https://www.youtube.com/watch?v='+v.id:'';
   at.value=v.at==null?'':stamp(v.at);
   msg.textContent='Use the time shown in YouTube when the match starts. Saved on this device.';
   remove.hidden=true;
   try{
    const direct=localStorage.getItem('rc.clip.'+g.id);
    remove.hidden=!direct&&!localStorage.getItem(key(g));
    remove.textContent=direct?'Remove saved link':'Remove day sync';
   }catch{}
  }
  function render(reset){
   const visible=games.filter(g=>!select.value||(g.code||g.event)===select.value);
   if(reset){pick.replaceChildren();for(const g of visible)el(pick,'option',g.name+' · '+g.event).value=g.id}
   const items=visible.map(g=>({g,v:source(g)}));
   const ready=items.filter(x=>x.v.id&&x.v.kind!=='Full stream');
   info.textContent=ready.length+' linked or estimated · '+visible.length+' matches · Scores shown for '+n+' first';
   list.replaceChildren();
   let limit=4;
   function show(){
    list.replaceChildren();
    const sorted=[...ready,...items.filter(x=>x.v.kind==='Full stream'),...items.filter(x=>!x.v.id)];
    if(reset&&limit===4)pick.value=sorted[0].g.id;
    for(const {g,v} of sorted.slice(0,limit)){
     const row=el(list,'div',null,'replay-row'),meta=el(row,'div');
     el(meta,'b',g.name+'  ·  '+g.outcome+'  '+g.own+'–'+g.opp);
     el(meta,'small',g.event);
     el(meta,'small',g.red.join(' + ')+'  vs  '+g.blue.join(' + '));
     const actions=el(row,'div',null,'replay-actions');
     if(v.id)el(actions,'button','▶ '+v.kind,'watch-btn').onclick=()=>play(g,v,()=>render(false));
     else link(actions,v.channel?'Channel ↗':'Find video ↗',v.channel?'https://www.youtube.com/'+v.channel:'https://www.youtube.com/results?search_query='+encodeURIComponent(g.event+' '+n+' '+g.name+' VEX Override'));
     const edit=el(actions,'button','Link');edit.setAttribute('aria-label','Link video for '+g.name);
     edit.onclick=()=>{pick.value=g.id;editor.open=true;load();url.focus()};
    }
    if(limit<sorted.length)el(list,'button','Show more ('+(sorted.length-limit)+')').onclick=()=>{limit+=12;show()};
   }
   show();load()
  }
  form.onsubmit=e=>{
   e.preventDefault();const g=target(),id=videoId(url.value.trim()),t=at.value.trim()?seconds(at.value.trim()):null;
   if(!id||Number.isNaN(t)||(sync.checked&&(t==null||!Number.isFinite(Date.parse(g.actual))))){
    msg.textContent='Check the YouTube URL and enter the match start as mm:ss or h:mm:ss for sync.';return
   }
   try{
    if(sync.checked){
     localStorage.setItem(key(g),JSON.stringify({id,at:t,time:Date.parse(g.actual),match:g.id}));
     localStorage.removeItem('rc.clip.'+g.id);
    }else localStorage.setItem('rc.clip.'+g.id,JSON.stringify({id,at:t}));
    render(false);msg.textContent='Saved on this device. Check estimated times for stream breaks.';
   }catch{msg.textContent='Could not save. Check browser storage.'}
  };
  remove.onclick=()=>{const g=target(),direct='rc.clip.'+g.id;
   if(localStorage.getItem(direct))localStorage.removeItem(direct);
   else if(confirm('Remove the stream sync for this division and day?'))localStorage.removeItem(key(g));
   render(false)
  };
  pick.onchange=load;select.onchange=()=>render(true);render(true)
 }
 return {mount};
})();
