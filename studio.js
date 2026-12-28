(() => {
 const empty=document.getElementById('empty');
 const status=document.getElementById('status');
 const hint=status.textContent;
 new MutationObserver(()=>status.classList.toggle('source-message',status.textContent!==hint))
  .observe(status,{childList:true,subtree:true,characterData:true});
 function setup(){
  const open=empty.querySelector(':scope > #stageOpen');
  if(!open)return;
  // Side elevation of a six-wheel drive, drawn with reusable hub and rail details.
  const wheel=x=>`<g transform="translate(${x} 156)">
    <circle r="37" fill="#131416" stroke="#73767a" stroke-width="5" stroke-dasharray="5 3"/>
    <circle r="31" fill="#292b2f"/><circle r="24" stroke="#aa8550" fill="#17181a"/>
    ${Array.from({length:8},(_,i)=>`<path transform="rotate(${45*i})" d="M-3 -20 L3 -20 L1 -10 H-1Z" fill="#b78b4c" stroke="none"/>`).join('')}
    <circle r="8" fill="#ffbd62"/><path d="M-3 -3h6v6h-6Z" fill="#151619" stroke="none"/>
   </g>`;
  const rail=(x,y,a,w)=>`<g transform="translate(${x} ${y}) rotate(${a})">
    <rect x="-6" y="-6" width="${w+12}" height="12" rx="2" fill="#292a2c"/>
    <path d="M0 0H${w}" stroke-dasharray="4 6" stroke-width="4" stroke="#999b9f"/>
   </g>`;
  empty.innerHTML=`<div class="drop-copy">
    <h1>Review a match</h1>
    <span role="status">Drop a video here to draw on plays and save notes.</span>
    <div><button type="button" data-source="openYouTube">Open YouTube</button></div>
    <button type="button" data-source="videosView">Browse match videos →</button>
   </div>
   <svg class="drive-sketch" viewBox="0 0 380 235" fill="none" stroke="#a6a7aa" stroke-width="1.6" aria-hidden="true">
    <path d="M14 196H367M46 209H300" stroke="#44474a"/>
    <path d="M74 38V185M19 64H302M318 56V185" stroke="#56585b" stroke-dasharray="3 6"/>
    <path d="M34 173Q34 48 169 30L150 23M169 30L155 44" stroke="#ffbb59" stroke-width="2" stroke-linecap="round"/>
    ${rail(109,142,0,176)}${rail(117,135,-58,105)}${rail(174,47,42,133)}${rail(262,131,-88,78)}
    <g stroke="#ffbc61" stroke-width="2.5">
     <path d="M178 83L71 171a14 14 0 0 1-18-22l107-88a14 14 0 0 1 18 22Z" fill="#302920"/>
     <circle cx="62" cy="160" r="10"/><circle cx="169" cy="72" r="10"/>
     <path d="M203 68H246V99H203Z" fill="#191a1d"/><path d="M211 77H238M211 83H224"/>
    </g>
    ${wheel(114)}${wheel(201)}${wheel(288)}
    ${rail(86,131,0,228)}
    <path d="M284 82h19v35h-19z" fill="#ffbb59" stroke="none"/>
    <path d="M293 90v19" stroke="#1c1d20" stroke-width="4"/>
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
