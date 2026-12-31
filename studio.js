(() => {
 const empty=document.getElementById('empty');
 const status=document.getElementById('status');
 const hint=status.textContent;
 new MutationObserver(()=>status.classList.toggle('source-message',status.textContent!==hint))
  .observe(status,{childList:true,subtree:true,characterData:true});
 function setup(){
  const open=empty.querySelector(':scope > #stageOpen');
  if(!open)return;
  const bot=(x,y,angle,color)=>`<g transform="translate(${x} ${y}) rotate(${angle})">
   <rect x="-18" y="-13" width="36" height="30" rx="4" fill="#101114"/>
   <rect x="-14" y="-15" width="28" height="27" rx="2" fill="#35383e" stroke="#999fa5"/>
   <path d="M-10 8v-19H9V8Z" fill="${color}"/>
   <path d="M-6 -6H5M-6 -2H5M-6 2H5" stroke="#16171a" stroke-width="2"/>
   <path d="M-13 -14v-6h26v6" stroke="#c1c5cc" stroke-width="3" fill="none"/>
  </g>`;
  empty.innerHTML=`<div class="drop-copy">
    <h1>Review a match</h1>
    <span role="status">Drop a video here to draw on plays and save notes.</span>
    <div><button type="button" data-source="openYouTube">Open YouTube</button></div>
    <button type="button" data-source="videosView">Browse match videos →</button>
   </div>
   <svg class="replay-sketch" viewBox="0 0 380 238" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <rect x="5" y="5" width="370" height="228" rx="12" fill="#101114" stroke="#515359"/>
    <rect x="13" y="13" width="354" height="165" rx="6" fill="#202328"/>
    <path d="M23 168 74 25H306L357 168Z" fill="#303338" stroke="#72767d" stroke-width="3"/>
    <path d="M68 168 105 25M127 168 145 25M190 168V25M253 168 235 25M312 168 275 25M66 48H314M57 73H323M47 101H333M36 133H344" stroke="#494c52"/>
    <path d="M25 165 66 50" stroke="#ff7979" stroke-width="4"/>
    <path d="M355 165 314 50" stroke="#73baff" stroke-width="4"/>
    <path d="M190 29v135" stroke="#afb1b6" stroke-dasharray="5 7"/>
    ${bot(116,56,68,'#e97676')}${bot(279,124,-58,'#68aaf2')}
    ${bot(251,61,-115,'#68aaf2')}${bot(102,127,45,'#fa7979')}
    <g stroke="#ffbe59" stroke-width="3">
     <ellipse cx="102" cy="126" rx="36" ry="28" transform="rotate(-15 102 126)"/>
     <path d="M134 109Q156 70 212 80" stroke-dasharray="6 6"/>
     <path d="m202 69 14 12-17 7"/>
    </g>
    <path d="M26 204v16l13-8Z" fill="#f3f3f4"/>
    <text x="49" y="216" fill="#e1e3e7" font-family="monospace" font-size="12">0:42</text>
    <path d="M95 212H349" stroke="#494c51" stroke-width="4"/>
    <path d="M95 212H184" stroke="#ffbb59" stroke-width="4"/>
    <path d="M184 193v28" stroke="#ffbb59" stroke-width="2"/>
    <path d="M178 189h12v6l-6 5-6-5Z" fill="#ffbb59"/>
    ${[122,237,312].map(x=>`<path transform="translate(${x} 199)" d="M-5-8H5V0L0-3-5 0Z" fill="#ffbd63"/>`).join('')}
   </svg>`;
  open.textContent='Open video';
  empty.querySelector('.drop-copy div').prepend(open);
  for(const button of empty.querySelectorAll('[data-source]')){
   button.onclick=()=>document.getElementById(button.dataset.source).click();
  }

 }
 setup();
 new MutationObserver(setup).observe(empty,{childList:true});
 empty.addEventListener('dragover',e=>{
  if(!e.dataTransfer.types.includes('Files'))return;
  e.preventDefault();empty.classList.add('drag-ready');
 });
 empty.addEventListener('dragleave',e=>{if(!empty.contains(e.relatedTarget))empty.classList.remove('drag-ready')});
 empty.addEventListener('drop',e=>{
  e.preventDefault();empty.classList.remove('drag-ready');
  const videos=Array.from(e.dataTransfer.files).filter(f=>f.type.startsWith('video/')||/\.(mp4|mov|m4v|webm)$/i.test(f.name));
  if(videos.length)importVideos(videos,'Unfiled');
  else if(empty.querySelector('span'))empty.querySelector('span').textContent='Choose a video file such as MP4 or WebM.';
 });
})();
