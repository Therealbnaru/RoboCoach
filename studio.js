(() => {
 const empty=document.getElementById('empty');
 function setup(){
  const open=empty.querySelector(':scope > #stageOpen');
  if(!open)return;
  empty.innerHTML=`<svg class="field-lines" aria-hidden="true" viewBox="0 0 1000 460" preserveAspectRatio="xMidYMid slice" fill="none" stroke="#506d86" stroke-width="2">
    <path d="M-60 110L260 430 580 110 M420 350L740 30 1060 350 M-60 350L260 30 440 210 M560 250L740 430 1060 110" opacity=".42"/>
    <path stroke="#fa6678" stroke-width="4" d="M42 104V42H104M42 356V418H104"/>
    <path stroke="#55adff" stroke-width="4" d="M958 104V42H896M958 356V418H896"/>
    <path d="M42 230H158M842 230H958M500 30V80M500 380V430" stroke-dasharray="4 8"/>
    <g fill="#0f1821"><circle cx="60" cy="230" r="12"/><circle cx="940" cy="230" r="12"/><circle cx="260" cy="30" r="12"/><circle cx="740" cy="430" r="12"/></g>
   </svg><div class="drop-copy"><strong>Review a match</strong><span role="status">Drop videos here or choose a source.</span><div><button type="button">Open YouTube</button></div></div>`;
  open.textContent='Open video';
  const actions=empty.querySelector('.drop-copy div');
  actions.firstChild.onclick=()=>document.getElementById('openYouTube').click();
  actions.prepend(open);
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
