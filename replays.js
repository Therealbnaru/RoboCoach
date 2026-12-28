// Match IDs link every participant to the same replay. Only the active player loads YouTube.
window.RCReplays = (() => {
 const el=(parent,tag,label,cls)=>{
  const x=document.createElement(tag);
  if(label!=null)x.textContent=label;
  if(cls)x.className=cls;
  if(tag==='button')x.type='button';
  parent.append(x);return x;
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
// Public records contain team numbers, match timing and reviewed video IDs only.
const dailyRoot='https://raw.githubusercontent.com/Therealbnaru/RoboCoach-Videos/replay-data/';
let indexRequest;
function loadVideoIndex(){
 if(!indexRequest){
  indexRequest=Promise.all(['replay-index','replay-timing'].map(async name=>{
   const response=await fetch('https://raw.githubusercontent.com/Therealbnaru/RoboCoach-Videos/main/'+name+'.js',{signal:AbortSignal.timeout(8000),credentials:'omit'});
   if(!response.ok)throw Error('Video index unavailable');
   const source=await response.text();
   return JSON.parse(source.slice(source.indexOf('=')+1).trim().replace(/;$/,''));
  })).then(([index,timing])=>{
   window.RCReplayIndex=index;
   window.RCReplayTiming=timing;
   return true;
  }).catch(()=>{indexRequest=null;return false});
 }
 return indexRequest;
}
const dailyRequests=new Map(),dailyEvents=new Map();
function dailyGet(name,revision=""){
 const request=name+":"+revision;
 if(!dailyRequests.has(request)){
  const pending=fetch(dailyRoot+name+'.json'+(revision?'?rev='+encodeURIComponent(revision):''),{signal:AbortSignal.timeout(6500),credentials:'omit'})
    .then(r=>{if(!r.ok)throw Error('Daily replay data unavailable');return r.json()})
    .catch(()=>{dailyRequests.delete(request);return null});
  dailyRequests.set(request,pending);
 }
 return dailyRequests.get(request);
}
let pointsRequest;
function applyPoints(event,rows,points){
 for(const [mid,r] of Object.entries(rows)){
  const a=points?.[mid];
  if(!Array.isArray(a)||r.confidence!=='review'||r.reason!=='Needs source and timing confirmation'||r.previous||r.hold||r.clip||r.conflict)continue;
  const [sku,id,at,proposal,actual,name,red,blue]=a,b=event.sources?.[id];
  if(sku!==event.sku||!b||b.id!==id||!Number.isSafeInteger(at)||at<0||Math.abs(at-proposal)>300||
    r.proposal?.id!==id||r.proposal.at!==proposal||r.actual!==actual||r.name!==name||
    r.candidates?.join()!==id||r.discovered?.some(x=>x!==id)||window.RCReplayTiming?.[mid]||window.RCReplayIndex?.matches?.[mid]||
    JSON.stringify([red,blue])!==JSON.stringify([r.red,r.blue]))continue;
  const duration=Math.floor((Date.parse(b.end)-Date.parse(b.start))/1000);
  if(!(at<duration))continue;
  rows[mid]={...r,confidence:'located',clip:{id,at,end:Math.min(duration,at+140),duration},reason:'Qualification number matched. Playback may start mid-match.'};
 }
}
async function loadDaily(games){
 pointsRequest??=fetch('https://raw.githubusercontent.com/Therealbnaru/RoboCoach-Videos/main/replay-daily/match-points.json',{signal:AbortSignal.timeout(4500),credentials:'omit'}).then(r=>r.ok?r.json():{}).catch(()=>({}));
 const catalog=await dailyGet('catalog');
 if(!catalog?.events)return false;
 await Promise.all([...new Set(games.map(g=>g.code))].filter(sku=>/^(RE-V5RC|VE-V5)-26-\d{4,6}$/.test(sku)&&catalog.events[sku]?.total).map(async sku=>{
  const event=await dailyGet(sku,catalog.events[sku].config+"-"+catalog.events[sku].checked+'-c'+(catalog.events[sku].calibrated||0));
  if(event?.schema===1&&event.sku===sku&&event.rows){
   const rows={...event.rows};
   for(const [id,c] of Object.entries(event.calibrations||{})){
    const r=rows[id],b=event.sources?.[c?.id];
    if(!r||r.confidence!=='review'||r.previous||r.clip||r.hold||!b||r.proposal?.id!==c.id||
       !Array.isArray(c.anchors)||c.anchors.length!==2||!Number.isInteger(c.correction)||
       Math.abs(c.correction)>10||c.at!==r.proposal.at+c.correction||c.end!==c.at+140||
       !(c.end<=(Date.parse(b.end)-Date.parse(b.start))/1000))continue;
    const [left,right]=c.anchors.map(k=>event.rows[k]);
    if(![left,right].every(a=>a?.confidence==='verified'&&a.clip?.id===c.id&&a.division===r.division)||
       !(left.clip.at<c.at&&c.at<right.clip.at))continue;
    rows[id]={...r,confidence:'calibrated',clip:{id:c.id,at:c.at,end:c.end},reason:c.reason,anchors:c.anchors};
   }
   applyPoints(event,rows,await pointsRequest);
   dailyEvents.set(sku,{...event,rows});
  }
 }));
 return true;
}
// Set to false to withdraw previews without changing the replay database.
const showPreviews=true;
function previews(g){
 const d=dailyEvents.get(g.code),r=d?.rows?.[g.id];
 if(!showPreviews||!r||r.confidence!=='review'||g.conflict||g.hold||r.clip||
    /manual hold|correction|conflict|changed saved/i.test(r.reason||'')||
    r.id!==Number(g.id)||Date.parse(r.actual)!==Date.parse(g.actual)||r.division!==Number(g.division))return [];
 for(const side of ['red','blue']){
  if(!r[side]?.length||!Array.isArray(g[side])||[...g[side]].sort().join('|')!==[...r[side]].sort().join('|'))return [];
 }
 const p=r.proposal,result=[];
 const ids=new Set([p?.id,...(r.candidates||[]),...(r.discovered||[])]);
 for(const id of ids){
  if(!/^[\w-]{11}$/.test(id||'')||id==='dejfCm5zZVg')continue;
  const b=d.sources?.[id],duration=(Date.parse(b?.end)-Date.parse(b?.start))/1000;
  const timed=p?.id===id&&Number.isSafeInteger(p.at)&&p.at>=0&&Number.isSafeInteger(p.end)&&p.end>p.at&&p.end<=duration;
  if(timed)result.push({id,at:p.at,end:p.end,kind:'Unverified preview'});
  else if(b||d.suggestions?.some(s=>s.id===id))result.push({id,at:null,kind:'Unverified stream'});
 }
 return result;
}
function dailyClip(g){
 const r=dailyEvents.get(g.code)?.rows[g.id];
 if(!r)return null;
 const hold={kind:'Check timing'};
 if(r.id!==Number(g.id)||!g.actual||Date.parse(r.actual)!==Date.parse(g.actual)||Number(g.division)!==r.division)return hold;
 for(const color of ['red','blue']){
  if(!Array.isArray(g[color])||!Array.isArray(r[color])||[...g[color]].sort().join('|')!==r[color].join('|'))return hold;
 }
 const c=r.clip;
 if(!c||!['verified','estimated','calibrated','located'].includes(r.confidence)||!/^[-\w]{11}$/.test(c.id)||!Number.isSafeInteger(c.at)||!Number.isSafeInteger(c.end)||c.at<0||c.end<=c.at)return hold;
 if(r.confidence==='located')return window.RCReplayTiming?.[r.id]||window.RCReplayIndex?.matches?.[r.id]?hold:{...c,kind:'Match found'};
 if(r.confidence==='calibrated'){
  if([r.id,...r.anchors].some(id=>window.RCReplayTiming?.[id]||window.RCReplayIndex?.matches?.[id]))return hold;
  return {...c,kind:'Calibrated replay'};
 }
 if(r.confidence==='verified')return {...c,kind:'Verified replay'};
 const b=dailyEvents.get(g.code).sources?.[c.id];
 if(!b?.approved)return hold;
 const at=Math.round((Date.parse(g.actual)-Date.parse(b.start))/1000)+b.offset;
 const duration=Math.floor((Date.parse(b.end)-Date.parse(b.start))/1000);
 if(!Number.isInteger(at)||!Number.isFinite(duration)||at<0||Math.max(0,at-5)!==c.at||at+135!==c.end||c.end>duration)return hold;
 return {id:c.id,at,duration,kind:'Estimated'};
}
 const sunshineEvent='RE-V5RC-26-4952',sunshineVideo='o2bHFNjSfkM';
 let sunshinePoints={},sunshinePending,sunshineChecked=0;
 function refreshSunshine(){
  if(sunshinePending)return sunshinePending;
  if(Date.now()-sunshineChecked<20000)return Promise.resolve();
  sunshineChecked=Date.now();
  const url='https://raw.githubusercontent.com/Therealbnaru/RoboCoach-Videos/main/replay-daily/sunshine-2026.json?rev='+Math.floor(Date.now()/30000);
  sunshinePending=fetch(url,{cache:'no-store',signal:AbortSignal.timeout(9000)})
   .then(r=>r.ok?r.json():null).then(feed=>{
    if(feed?.event===sunshineEvent&&feed.video===sunshineVideo&&feed.matches)sunshinePoints=feed.matches;
   }).catch(()=>{}).finally(()=>{sunshinePending=null});
  return sunshinePending;
 }
 // Day 2 schedule, keyed by qualifier. Only display captured matches.
 const sunshineSchedule={"1":[159158617,"09:15:00","10T,2145V,471A,70649V"],
 "2":[159158618,"09:18:30","3150D,34840Z,84260V,97777R"],
 "3":[159158619,"09:22:00","13722A,3150A,39R,89250X"],
 "4":[159158620,"09:25:30","13722Z,3131V,4154S,6104G"],
 "5":[159158621,"09:29:00","13691A,1647P,8275K,9364A"],
 "6":[159158622,"09:32:30","1698Z,227R,2490W,99040K"],
 "7":[159158623,"09:36:00","11227S,11342N,3468D,84260K"],
 "8":[159158624,"09:39:30","10102Z,2115P,727D,88170A"],
 "9":[159158625,"09:43:00","11101B,3588Y,5956X,6210M"],
 "10":[159158626,"09:46:30","1698V,2577X,40909A,6104M"],
 "11":[159158627,"09:50:00","13722X,16334B,2578U,2646A"],
 "12":[159158628,"09:53:30","2290Z,95071V,99040B,99040D"],
 "13":[159158629,"09:57:00","13722V,471B,98040C,99040Z"],
 "14":[159158630,"10:00:30","10702X,14141X,1698A,3150V"],
 "15":[159158631,"10:04:00","1412J,2490X,5956W,727R"],
 "16":[159158632,"10:07:30","10102A,11342A,4154R,89250Z"],
 "17":[159158633,"10:11:00","5956Z,9364C,9364E,991P"],
 "18":[159158634,"10:14:30","32792S,5956A,6104A,64411B"],
 "19":[159158635,"10:18:00","33111C,76289X,89250K,99040M"],
 "20":[159158636,"10:21:30","11342N,21898A,34840Z,77678A"],
 "21":[159158637,"10:25:00","2290Z,3131V,6104M,99040K"],
 "22":[159158638,"10:28:30","13722A,13722X,6104G,727D"],
 "23":[159158639,"10:32:00","1698A,39R,471B,99040B"],
 "24":[159158640,"10:35:30","1698Z,2145V,3588Y,727R"],
 "25":[159158641,"10:39:00","1412J,2578U,70649V,89250Z"],
 "26":[159158642,"10:42:30","10102A,3150D,5956W,98040C"],
 "27":[159158643,"10:46:00","16334B,2115P,84260K,991P"],
 "28":[159158644,"10:49:30","10T,2577X,5956A,76289X"],
 "29":[159158645,"10:53:00","21898A,2490X,8275K,99040D"],
 "30":[159158646,"10:56:30","10702X,13722V,4154S,5956X"],
 "31":[159158647,"11:00:00","11342A,1698V,5956Z,84260V"],
 "32":[159158648,"11:03:30","11101B,471A,6104A,9364E"],
 "33":[159158649,"11:07:00","33111C,4154R,95071V,99040Z"],
 "34":[159158650,"11:10:30","10102Z,11227S,13722Z,3150A"],
 "35":[159158651,"11:14:00","14141X,88170A,9364A,9364C"],
 "36":[159158652,"11:17:30","227R,40909A,64411B,77678A"],
 "37":[159158653,"11:21:00","32792S,3468D,97777R,99040M"],
 "38":[159158654,"11:24:30","1647P,2646A,6210M,89250K"],
 "39":[159158655,"11:28:00","13691A,2490W,3150V,89250X"],
 "40":[159158656,"11:31:30","2578U,727R,98040C,991P"],
 "41":[159158657,"11:35:00","10702X,2490X,3131V,89250Z"],
 "42":[159158658,"11:38:30","3588Y,6104G,76289X,8275K"],
 "43":[159158659,"11:42:00","10102Z,11342N,13722X,2577X"],
 "44":[159158660,"11:45:30","1698Z,5956A,70649V,9364A"],
 "45":[159158661,"11:49:00","11101B,13722V,227R,3150A"],
 "46":[159158662,"11:52:30","13722Z,16334B,84260V,88170A"],
 "47":[159158663,"11:56:00","1412J,1698A,3468D,89250K"],
 "48":[159158664,"11:59:30","13691A,4154R,5956Z,77678A"],
 "49":[159158665,"12:03:00","10T,11342A,5956X,727D"],
 "50":[159158666,"12:06:30","14141X,21898A,2490W,39R"],
 "51":[159158667,"12:10:00","10102A,2646A,6104A,84260K"],
 "52":[159158668,"12:13:30","32792S,34840Z,6104M,99040B"],
 "53":[159158669,"13:30:00","13722A,95071V,97777R,99040K"],
 "54":[159158670,"13:33:30","1698V,3150D,471B,9364E"],
 "55":[159158671,"13:37:00","11227S,40909A,471A,6210M"],
 "56":[159158672,"13:40:30","2290Z,33111C,4154S,5956W"],
 "57":[159158673,"13:44:00","1647P,3150V,64411B,9364C"],
 "58":[159158674,"13:47:30","2115P,2145V,99040M,99040Z"],
 "59":[159158675,"13:51:00","11101B,77678A,89250X,99040D"],
 "60":[159158676,"13:54:30","10102Z,2578U,3131V,9364A"],
 "61":[159158677,"13:58:00","5956X,727R,76289X,89250Z"],
 "62":[159158678,"14:01:30","727D,84260V,98040C,99040K"],
 "63":[159158679,"14:05:00","13722V,2490X,4154R,991P"],
 "64":[159158680,"14:08:30","10T,227R,5956Z,6104M"],
 "65":[159158681,"14:12:00","10702X,3588Y,84260K,99040B"],
 "66":[159158682,"14:15:30","1647P,21898A,3150D,32792S"],
 "67":[159158683,"14:19:00","13722Z,33111C,40909A,8275K"],
 "68":[159158684,"14:22:30","14141X,4154S,471B,89250K"],
 "69":[159158685,"14:26:00","11227S,1698A,2290Z,9364E"],
 "70":[159158686,"14:29:30","10102A,2145V,88170A,99040D"],
 "71":[159158687,"14:33:00","11342N,2115P,5956A,95071V"],
 "72":[159158688,"14:36:30","13722X,1412J,3150V,6210M"],
 "73":[159158689,"14:40:00","13691A,13722A,1698Z,9364C"],
 "74":[159158690,"14:43:30","11342A,3468D,39R,70649V"],
 "75":[159158691,"14:47:00","2490W,2646A,3150A,6104G"],
 "76":[159158692,"14:50:30","2577X,34840Z,6104A,99040Z"],
 "77":[159158693,"14:54:00","16334B,471A,89250X,97777R"],
 "78":[159158694,"14:57:30","1698V,5956W,64411B,99040M"],
 "79":[159158695,"15:01:00","10102A,227R,3588Y,9364E"],
 "80":[159158696,"15:04:30","11227S,13722V,77678A,95071V"],
 "81":[159158697,"15:08:00","11342N,3131V,3150D,89250K"],
 "82":[159158698,"15:11:30","14141X,2115P,2578U,5956X"],
 "83":[159158699,"15:15:00","10102Z,13722A,3468D,6104M"],
 "84":[159158700,"15:18:30","13722Z,1698Z,2646A,39R"],
 "85":[159158701,"15:22:00","1412J,2290Z,40909A,727D"],
 "86":[159158702,"15:25:30","10702X,13691A,2145V,99040K"],
 "87":[159158703,"15:29:00","4154S,5956A,9364C,99040Z"],
 "88":[159158704,"15:45:00","1698V,76289X,99040B,991P"],
 "89":[159158705,"15:48:30","11101B,4154R,8275K,98040C"],
 "90":[159158706,"15:52:00","13722X,471A,727R,99040M"],
 "91":[159158707,"15:55:30","2490W,2577X,84260K,84260V"],
 "92":[159158708,"15:59:00","10T,1698A,32792S,89250X"],
 "93":[159158709,"16:02:30","2490X,64411B,9364A,97777R"],
 "94":[159158710,"16:06:00","34840Z,471B,5956W,70649V"],
 "95":[159158711,"16:09:30","11342A,21898A,3150A,33111C"],
 "96":[159158712,"16:13:00","1647P,5956Z,88170A,89250Z"],
 "97":[159158713,"16:16:30","16334B,6104A,6210M,99040D"],
 "98":[159158714,"16:20:00","1698Z,3150V,6104G,98040C"],
 "99":[159158715,"16:23:30","13722A,227R,4154S,727R"],
 "100":[159158716,"16:27:00","13691A,14141X,3150D,84260K"],
 "101":[159158717,"16:30:30","10T,11227S,2578U,99040M"],
 "102":[159158718,"16:34:00","13722X,89250X,9364E,99040B"],
 "103":[159158719,"16:37:30","11101B,1698A,5956W,76289X"],
 "104":[159158720,"16:41:00","10102A,10102Z,10702X,1698V"],
 "105":[159158721,"16:44:30","33111C,3588Y,77678A,88170A"],
 "106":[159158722,"16:48:00","16334B,8275K,99040K,99040Z"],
 "107":[159158723,"16:51:30","11342N,39R,5956Z,6210M"],
 "108":[159158724,"16:55:00","2290Z,2490W,5956X,991P"],
 "109":[159158725,"16:58:30","11342A,32792S,89250K,95071V"],
 "110":[159158726,"17:02:00","2145V,3150A,471B,64411B"],
 "111":[159158727,"17:05:30","13722Z,3468D,34840Z,9364A"],
 "112":[159158728,"17:09:00","1412J,471A,5956A,84260V"],
 "113":[159158729,"17:12:30","2490X,2646A,727D,9364C"],
 "114":[159158730,"17:16:00","1647P,3131V,6104A,97777R"],
 "115":[159158731,"17:19:30","2115P,2577X,3150V,89250Z"],
 "116":[159158732,"17:23:00","13722V,21898A,6104M,70649V"],
 "117":[159158733,"17:26:30","40909A,4154R,6104G,99040D"],
 "118":[159158734,"17:30:00","32792S,39R,9364E,98040C"],
 "119":[159158735,"17:33:30","13691A,16334B,5956W,5956X"],
 "120":[159158736,"17:37:00","11227S,727R,9364A,99040Z"],
 "121":[159158737,"17:40:30","5956Z,76289X,84260K,99040K"],
 "122":[159158738,"17:44:00","2578U,3588Y,727D,95071V"],
 "123":[159158739,"17:47:30","10702X,471B,77678A,97777R"],
 "124":[159158740,"17:51:00","1698A,2490X,6104A,84260V"],
 "125":[159158741,"17:54:30","3150V,471A,6104M,991P"],
 "126":[159158742,"17:58:00","10102Z,1412J,1647P,6104G"],
 "127":[159158743,"18:01:30","13722V,13722Z,99040D,99040M"],
 "128":[159158744,"18:05:00","1698V,227R,5956A,89250X"],
 "129":[159158745,"18:08:30","11101B,2145V,21898A,9364C"],
 "130":[159158746,"18:12:00","2490W,3468D,6210M,99040B"],
 "131":[159158747,"18:15:30","11342A,1698Z,3150D,8275K"],
 "132":[159158748,"18:19:00","13722A,14141X,2290Z,2577X"],
 "133":[159158749,"18:22:30","13722X,34840Z,40909A,88170A"],
 "134":[159158750,"18:26:00","2646A,3131V,33111C,64411B"],
 "135":[159158751,"18:29:30","10102A,11342N,4154S,70649V"],
 "136":[159158752,"18:33:00","10T,2115P,3150A,4154R"]};
 function missingSunshine(team,rows){
  const extra=[];
  for(const [q,p] of Object.entries(sunshinePoints)){
   const slot=sunshineSchedule[q];
   if(!slot||!Array.isArray(p?.red)||!Array.isArray(p.blue))continue;
   const [id,time,roster]=slot,name='Qualifier #'+q;
   const teams=[...p.red,...p.blue];
   if(!teams.includes(team)||teams.sort().join(',')!==roster)continue;
   if(rows.some(g=>Number(g.id)===id||(g.code===sunshineEvent&&g.name===name)))continue;
   const g={id,name,code:sunshineEvent,event:'Sunshine Showdown VEX V5 Robotics Competition™ Signature Event: High School',
    time:'2026-12-28T'+time+'-05:00',division:1,red:p.red,blue:p.blue,liveOnly:true};
   if(sunshineClip(g))extra.push(g);
  }
  return extra;
 }
 // Q26 and Q34 put stream zero at 08:31:46 and 08:31:52 Eastern.
 // Use their midpoint only for actual Day 2 starts with a matching roster.
 function sunshineEstimate(g,q){
  const slot=sunshineSchedule[q],start=Date.parse(g.actual);
  if(!slot||Number(g.division)!==1||!Number.isFinite(start)||start>Date.now()||
     start<Date.parse('2026-12-28T09:00:00-05:00')||
     start>=Date.parse('2026-12-28T21:00:00-05:00'))return;
  if(!Array.isArray(g.red)||!Array.isArray(g.blue)||g.red.length!==2||g.blue.length!==2||
     [...g.red,...g.blue].sort().join(',')!==slot[2])return;
  const at=Math.round((start-Date.parse('2026-12-28T08:31:49-05:00'))/1000);
  return {id:sunshineVideo,at,kind:'Estimated'};
 }
 function sunshineClip(g){
  if(g.code!==sunshineEvent||window.RCReplayTiming?.[g.id])return;
  const n=/^Qualifier #(\d+)$/.exec(g.name)?.[1],p=sunshinePoints[n];
  if(n&&!p)return sunshineEstimate(g,n);
  if(!n||!Number.isSafeInteger(p?.at)||p.at<0||p.at>86400)return;
  for(const side of ['red','blue']){
   if(!Array.isArray(g[side])||!Array.isArray(p[side])||p[side].length!==2||
      [...g[side]].sort().join('|')!==[...p[side]].sort().join('|'))return;
  }
  return {id:sunshineVideo,at:p.at,kind:'Match found · '+stamp(p.at)};
 }
 function source(g){
  const db=window.RCReplayIndex||{},event=db.events?.[g.code]||{};
  let clip=db.matches?.[g.id],custom;
  try{custom=JSON.parse(localStorage.getItem('rc.clip.'+g.id));
   if(custom)clip=custom;
   if(clip?.id&&/^[\w-]{11}$/.test(clip.id))return {...clip,kind:custom?'Saved clip':'Match video'};
   const sync=JSON.parse(localStorage.getItem(key(g)));
   if(sync&&/^[\w-]{11}$/.test(sync.id)&&g.actual){
    const at=sync.at+Math.round((Date.parse(g.actual)-sync.time)/1000);
    if(at>=0&&Number.isFinite(at))return {id:sync.id,at,kind:sync.match===g.id?'Synced':'Estimated'};
   }
  }catch{}
  if(clip?.id&&/^[\w-]{11}$/.test(clip.id))return {...clip,kind:'Match video'};
  const daily=dailyClip(g);
  if(daily)return daily;
  const ms=Date.parse(g.actual);
  const timing=window.RCReplayTiming?.[g.id];
  const same=timing?.sku===g.code&&Date.parse(timing?.actual)===ms;
  if(same&&timing.hold)return {kind:'Check timing'};
  const runs=event.broadcasts?.filter(x=>ms>=Date.parse(x.start)&&ms<Date.parse(x.end));
  if(runs?.length>1)return {kind:'Check timing'};
  const run=runs?.length===1?runs[0]:null;
  if(run){
   const at=Math.round((ms-Date.parse(run.start))/1000);
   const duration=Math.floor((Date.parse(run.end)-Date.parse(run.start))/1000);
   const start=Math.max(0,at-5),end=Math.min(duration,at+135);
   if(end-start<135)return {kind:'Check timing'};
   const verified=same&&timing.id===run.id&&timing.at===start&&timing.end===end;
   return {id:run.id,at,duration,kind:verified?'Verified replay':'Estimated'};
  }
  return sunshineClip(g)||{kind:'Unavailable'};
 }
 let active;
 document.addEventListener('keydown',e=>{if(e.key==='Escape')active?.close()});
 document.addEventListener('click',e=>{if(active&&!active.panel.getClientRects().length)active.close()});
 function grab(g,v){
  active?.close();
  window.openMatchReplay(v.id,g.id,g.name+' · '+g.event,v.at==null?0:Math.max(0,v.at-(v.end?0:5)),v.at==null?null:(v.end||Math.min(v.duration??Infinity,v.at+135)));
 }
 function play(g,v,refresh,box){
  active?.close();
  const d=el(box,'section',null,'rc-watch');
  box.querySelector('.replay-list').before(d);
  const head=el(d,'div',null,'replay-head');el(head,'b',g.name+' · '+v.kind);
  const close=el(head,'button','Close ×');
  active={panel:d,close(){clearInterval(check);player?.destroy();d.remove();active=null}};
  close.onclick=active.close;
  el(d,'p',g.event);const frame=el(d,'iframe');frame.title=g.name+' match replay';
  frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
  let player;
  const sync=el(d,'button','Sync this match to current playback time');
  sync.hidden=!g.actual||!g.code||v.kind==='Match video'||v.kind==='Saved clip'||v.kind==='Verified replay';
  sync.disabled=true;
  const note=el(d,'small');
  if(!sync.hidden)note.textContent=(v.kind==='Estimated'?'Estimated from broadcast timing. ':'')+'Pause at the start of '+g.name+' to estimate the rest of this session.';
  if(v.kind.startsWith('Match found')){sync.hidden=true;note.textContent='Playback may start mid-match. Use −10s or +10s to adjust.'}
  const origin='https://www.youtube-nocookie.com';
  if(!window.YT&&!document.getElementById('rc-yt-api')){
   const script=el(document.head,'script');script.id='rc-yt-api';script.src='https://www.youtube.com/iframe_api';
  }
  let check;
  function attach(){
   const fallback=()=>{note.textContent="Playback unavailable here. ";const link=el(note,"a","Open on YouTube");link.href="https://www.youtube.com/watch?v="+v.id+"&t="+Math.max(0,at||0);link.target="_blank";link.rel="noopener"};
   clearInterval(check);let tries=0;
   check=setInterval(()=>{
    if(!d.isConnected||++tries>80){clearInterval(check);if(d.isConnected)fallback();return}
    if(window.YT?.Player){
     clearInterval(check);
     player=new YT.Player(frame,{events:{onReady:()=>{sync.disabled=false},onError:fallback}});
    }
   },150)
  }
  sync.onclick=()=>{
   const position=Math.floor(player?.getCurrentTime());
   if(!Number.isFinite(position))return;
   if(position==null||!confirm('Use '+stamp(position)+' for '+g.name+' and estimate other matches in this division on '+g.time.slice(0,10)+'?'))return;
   try{
    localStorage.setItem(key(g),JSON.stringify({id:v.id,at:position,time:Date.parse(g.actual),match:g.id}));
    at=position;refresh();note.textContent='Synced at '+stamp(position)+' on this device.';
   }catch{note.textContent='Could not save. Check browser storage.'}
  };
  frame.referrerPolicy='strict-origin-when-cross-origin';
  let at=v.at;const foot=el(d,'div',null,'replay-head');
  const draw=()=>{
   const start=at==null?0:Math.max(0,at-(v.end?0:5));
   const end=v.end?at+(v.end-v.at):Math.min(v.duration??Infinity,at+135);
   sync.disabled=true;
   if(player&&player.loadVideoById)player.loadVideoById({videoId:v.id,startSeconds:start,endSeconds:end});
   else frame.src=origin+'/embed/'+v.id+'?autoplay=1&playsinline=1&enablejsapi=1&origin='+encodeURIComponent(location.origin)+(at==null?'':'&start='+start+'&end='+end);
   if(!player)attach();else sync.disabled=false;
   foot.replaceChildren();
   if(g.id)el(foot,'button','Review match').onclick=()=>grab(g,{...v,at,end:v.end?end:null});
   if(at!=null){
    el(foot,'button','−10s').onclick=()=>{at=Math.max(0,at-10);draw()};
    el(foot,'b',stamp(at));
    el(foot,'button','+10s').onclick=()=>{at=Math.min(at+10,(v.duration??Infinity)-1);draw()};
   }
  };
  draw();d.scrollIntoView({block:'nearest'});
 }
 const dayFormat=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
 function matchDate(g){
  // Keep the calendar date in the event's original time zone.
  const day=(g.actual||g.time||'').slice(0,10);
  return Number.isFinite(Date.parse(day))?dayFormat.format(new Date(day)):'Date unavailable';
 }
 function matchOrder(a,b,oldest=false){
  const x=Date.parse(a.actual||a.time),y=Date.parse(b.actual||b.time);
  if(isNaN(x)!==isNaN(y))return isNaN(x)?1:-1;
  return (oldest?1:-1)*((x-y)||(a.id-b.id));
 }
 function mount(parent,n,rows){
  const box=el(parent,'section',null,'rc-replays');
  const top=el(box,'div',null,'replay-head');el(top,'h3','Match videos');
  const select=el(top,'select');select.setAttribute('aria-label','Replay competition for '+n);
  const order=el(top,'select');order.setAttribute('aria-label','Sort match videos for '+n);
  for(const label of ['Verified first','Newest first','Oldest first'])el(order,'option',label);
  const games=rows.slice().sort(matchOrder),events=new Map();
  for(const g of games)events.set(g.code||g.event,g.event);
  el(select,'option','All events').value='';
  events.forEach((title,id)=>el(select,'option',title).value=id);
  const info=el(box,'div',null,'hint'),list=el(box,'div',null,'replay-list');
  const editor=el(box,'details');el(editor,'summary','Adjust replay links and timing');
  const form=el(editor,'form');const pick=el(form,'select');pick.setAttribute('aria-label','Match to link');
  const url=el(form,'input');url.type='url';url.placeholder='YouTube video or livestream URL';url.required=true;url.setAttribute('aria-label',url.placeholder);
  const at=el(form,'input');at.placeholder='Start time · 1:23:45 or 06:20';at.setAttribute('aria-label',at.placeholder);
  const until=el(form,'input');until.placeholder='End time · optional, e.g. 1:25:55';until.setAttribute('aria-label',until.placeholder);
  const label=el(form,'label'),sync=el(label,'input');sync.type='checkbox';
  label.append(' Estimate other matches in this division on the same day');
  sync.onchange=()=>{until.disabled=sync.checked};
  const msg=el(form,'small');msg.role='status';
  const buttons=el(form,'div',null,'replay-head');
  el(buttons,'button','Save link').type='submit';
  const remove=el(buttons,'button','Remove saved link');
  const target=()=>games.find(g=>String(g.id)===pick.value);
  function load(){
   const g=target(),v=source(g);sync.checked=false;sync.disabled=!g.actual||!g.code;
   url.value=v.id?'https://www.youtube.com/watch?v='+v.id:'';
   at.value=v.at==null?'':stamp(v.at);
   until.value=v.end?stamp(v.end):'';until.disabled=false;
   msg.textContent='Enter stream times for an exact clip. Changing the start opens a separate review. Sync uses the start only. Saved on this device.';
   remove.hidden=true;
   try{
    const direct=localStorage.getItem('rc.clip.'+g.id);
    remove.hidden=!direct&&!localStorage.getItem(key(g));
    remove.textContent=direct?'Remove saved link':'Remove day sync';
   }catch{}
  }
  function render(reset){
   const visible=games.filter(g=>!select.value||(g.code||g.event)===select.value);
   const sorted=visible.map(g=>{
    const v=source(g),candidates=v.id?[]:previews(g);
    const priority=['Verified replay','Match video'].includes(v.kind)?3:v.id?2:candidates.length?1:0;
    return {g,v,candidates,priority,available:priority>0};
   }).sort((a,b)=>(order.selectedIndex===0&&b.priority-a.priority)||
     matchOrder(a.g,b.g,order.selectedIndex===2));
   if(reset){
    pick.replaceChildren();
    for(const {g} of sorted)el(pick,'option',matchDate(g)+' · '+g.name+' · '+g.event).value=g.id;
   }
   const available=sorted.filter(x=>x.available).length;
   const unverified=sorted.filter(x=>x.candidates.length).length;
   info.textContent=available+' of '+visible.length+' matches with video'+(unverified?' · '+unverified+' unverified':'')+' · Scores shown for '+n+' first';
   list.replaceChildren();
   let limit=4;
   function show(){
    list.replaceChildren();
    for(const {g,v,candidates} of sorted.slice(0,limit)){
     const row=el(list,'div',null,'replay-row'),meta=el(row,'div');
     el(meta,'b',g.liveOnly?g.name+' · Score pending':g.name+'  ·  '+g.outcome+'  '+g.own+'–'+g.opp);
     el(meta,'small',matchDate(g)+' · '+g.event);
     el(meta,'small',g.red.join(' + ')+'  vs  '+g.blue.join(' + '));
     const actions=el(row,'div',null,'replay-actions');
     if(v.id)el(actions,'button','▶ '+(v.kind==='Estimated'?'Estimated replay':v.kind),'watch-btn').onclick=()=>play(g,v,()=>render(false),box);
     else {
      for(const candidate of candidates)el(actions,'button',candidate.kind,'watch-btn').onclick=()=>play(g,candidate,()=>render(false),box);
      el(actions,'small',candidates.length||v.kind==='Check timing'?'Timing needs review':'Replay unavailable');
      el(actions,'button','Link replay').onclick=()=>{pick.value=g.id;editor.open=true;load();url.focus()};
     }
     if(v.id){
      el(actions,'button','Review match').onclick=()=>grab(g,v);
      el(actions,'button','Trim').onclick=()=>{pick.value=g.id;editor.open=true;load();at.focus()};
     }
    }
    if(limit<sorted.length)el(list,'button','Show more ('+(sorted.length-limit)+')').onclick=()=>{limit+=12;show()};
   }
   show();load()
  }
  form.onsubmit=e=>{
   e.preventDefault();const g=target(),id=videoId(url.value.trim()),t=at.value.trim()?seconds(at.value.trim()):null;
   const end=until.value.trim()&&!sync.checked?seconds(until.value.trim()):null;
   if(end!=null&&(t==null||!Number.isFinite(end)||end<=t)){msg.textContent='Enter a start and a later end time in mm:ss or h:mm:ss.';return}
   if(!id||Number.isNaN(t)||(sync.checked&&(t==null||!Number.isFinite(Date.parse(g.actual))))){
    msg.textContent='Check the YouTube URL and enter the match start as mm:ss or h:mm:ss for sync.';return
   }
   try{
    if(sync.checked){
     localStorage.setItem(key(g),JSON.stringify({id,at:t,time:Date.parse(g.actual),match:g.id}));
     localStorage.removeItem('rc.clip.'+g.id);
    }else localStorage.setItem('rc.clip.'+g.id,JSON.stringify({id,at:t,end}));
    render(false);msg.textContent='Saved on this device. Check estimated times for stream breaks.';
   }catch{msg.textContent='Could not save. Check browser storage.'}
  };
  remove.onclick=()=>{const g=target(),direct='rc.clip.'+g.id;
   if(localStorage.getItem(direct))localStorage.removeItem(direct);
   else if(confirm('Remove the stream sync for this division and day?'))localStorage.removeItem(key(g));
   render(false)
  };
  if(typeof fetch==='function'&&typeof AbortSignal!=='undefined'){
   if(games.some(g=>g.code===sunshineEvent)||Object.values(sunshineSchedule).some(slot=>slot[2].split(',').includes(n))){
    let shown='';
    const update=async()=>{
     await refreshSunshine();
     if(!box.isConnected||editor.open||box.querySelector('.rc-watch'))return;
     const extra=missingSunshine(n,rows);
     const next=JSON.stringify([extra,rows.filter(g=>g.code===sunshineEvent).map(g=>sunshineClip(g))]);
     if(next!==shown){
      games.splice(0,games.length,...rows,...extra);
      if(extra.length&&!events.has(sunshineEvent)){
       events.set(sunshineEvent,extra[0].event);
       el(select,'option',extra[0].event).value=sunshineEvent;
      }
     }
     if(next!==shown){shown=next;render(true)}
    };
    update();
    if(Date.now()<Date.parse('2026-12-29T02:00:00Z')){
     const poll=setInterval(()=>{
      if(!box.isConnected||Date.now()>=Date.parse('2026-12-29T02:00:00Z'))clearInterval(poll);
      else if(!document.hidden)update();
     },30000);
    }
   }
   Promise.all([loadDaily(games),loadVideoIndex()]).then(([ok,loaded])=>{
    if(!box.isConnected||editor.open||box.querySelector('.rc-watch'))return;
    render(true);
    if(!ok||!loaded)info.textContent+=' · Some replay data is unavailable.';
   }).catch(()=>{});
  }
  pick.onchange=load;order.onchange=select.onchange=()=>{box.querySelector('.rc-watch button')?.click();render(true)};render(true)
 }
 return {mount,matchDate,matchOrder,previews,loadVideoIndex,dailyGet,loadDaily,dailyClip,play,grab,stamp,detail:sku=>dailyEvents.get(sku),close:()=>active?.close()};
})();
