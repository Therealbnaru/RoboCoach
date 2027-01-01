const fs=require('fs'),vm=require('vm'),assert=require('assert');
const app=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8');
const nms=app.slice(app.indexOf('function suppressToggleDuplicates'),app.indexOf('let lastToggleScoreCheck'));
let modelURL;
const analyze={addEventListener(){}};
let controls,interval,runCount=0,published=[],kind,unloaded=false;
const context={setLineDash(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc(){},fill(){},fillText(){},clearRect(){},scale(){},save(){},restore(){},translate(){},rotate(){},strokeRect(){},fillRect(){},drawImage(){},getImageData(){return {data:new Uint8Array(960*960*4)}}};
function basic(){return {hidden:false,style:{},value:'0',checked:false,replaceChildren(){},append(){},addEventListener(){}}}
function element(type){const e={...basic(),getContext:()=>context,setAttribute(){},after(){},querySelectorAll(){return this.inputs},querySelector(q){return this.items[q]},set innerHTML(value){
 this.inputs=[{files:[],},{checked:true},{value:'.25'},{checked:true}];this.items={};
 for(const q of ['.stack-summary','button','[role="status"]','.vision-area','.vision-auto-assign','.vision-recalibrate','.vision-pick','.vision-auto','.vision-apply','.vision-undo','.vision-status','.vision-default','.vision-saved','.vision-clear'])this.items[q]=basic();
 controls=this;
 }};return e;}
const source={videoWidth:1920,videoHeight:1080,clientWidth:960,clientHeight:540,readyState:2,currentTime:1,paused:true,pause(){this.paused=true;},addEventListener(){},classList:{remove(){}}};
let dims=[1,8,3],values;
function output(channels){const a=new Float32Array(channels*3);for(let i=0;i<3;i++){a[i]=100+300*i;a[3+i]=450;a[6+i]=40;a[9+i]=40;a[(4+i)*3+i]=.9;}return a;}
values=output(8);
let expectedSize=960;
const session={inputNames:['images'],outputNames:['output'],run:async(feed)=>{runCount++;if(feed.images.dims[2]!==expectedSize)throw Error('Wrong input size');return {output:{dims,data:values,dispose(){}}}},release:async()=>{}};
const runtime={env:{wasm:{}},Tensor:class{constructor(type,data,dims){this.dims=dims}dispose(){}},InferenceSession:{create:async()=>session}};
const sandbox={console,URL,fetch:async url=>{modelURL=url.pathname;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)}},Float32Array,Uint8Array,Math,Number,Object,String,performance:{now:()=>10000},window:{devicePixelRatio:1,RoboCoachVision:{clear(){},loaded(v){kind=v},publish(v){published=v},unload(){unloaded=true}},RoboCoachLiveScore:{}},document:{baseURI:"https://rc.test/",hidden:false,createElement:element,addEventListener(){}},byId:id=>id==='analyzeVideo'?analyze:({parentElement:{append(){}},after(){},addEventListener(){}}),videoReview:{classList:{contains(){return false;}}},scorePanel:{hidden:false,addEventListener(){}},
 read:async()=>undefined,write:async()=>{},stopToggleTracking(){},trackedToggles:new Map(),scoringVideo:()=>source,frozenLiveFrame:{hidden:true},video:source,liveTabVideo:source,modelFrame:element('canvas'),setPen(){},toggleFaceOffset(){},
 loadToggleRuntime:async()=>runtime,runtimeBase:'test',ResizeObserver:class{observe(){}},MutationObserver:class{observe(){}},setInterval:f=>{interval=f},setTimeout};
vm.createContext(sandbox);vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../override-scoring.js'),'utf8'),sandbox);vm.runInContext(nms+fs.readFileSync(require('path').join(__dirname,'../vision-model.js'),'utf8'),sandbox);
async function load(){controls.inputs[0].files=[{name:'best.onnx',arrayBuffer:async()=>new ArrayBuffer(1)}];await controls.inputs[0].onchange();await new Promise(r=>setImmediate(r));}
(async()=>{
source.paused=false;await analyze.onclick();assert(source.paused);assert.equal(modelURL,'/models/robocoach-v3.onnx');await new Promise(r=>setImmediate(r));assert.equal(kind,'combined');assert.equal(published.length,1);assert.match(controls.items['[role="status"]'].textContent,/1 Toggles · 1 pin halves · 1 goals/);assert.equal(runCount,2);
analyze.onclick();await new Promise(r=>setImmediate(r));assert.equal(runCount,3);
controls.items.button.onclick();assert(unloaded);
dims=[1,9,4];
values=new Float32Array(36);
for(let i=0;i<4;i++){
 values[i]=120+220*i;values[4+i]=450;values[8+i]=40;values[12+i]=40;values[(4+i)*4+i]=.9;
}
await load();assert.equal(kind,'combined');assert.equal(published.length,1);
assert.match(controls.items['[role="status"]'].textContent,/1 Toggles .* 1 pin halves .* 1 goals .* 1 Matchloaders/);

expectedSize=640;dims=[1,6,1];values=new Float32Array([320,320,60,30,.9,0]);await load();assert.equal(kind,'toggle-only');assert.equal(published.length,1);assert.match(controls.items['[role="status"]'].textContent,/toggle-only/);
controls.items.button.onclick();expectedSize=960;dims=[1,7,1];values=new Float32Array([480,480,40,40,.9,.1,0]);await load();assert.equal(kind,'pins-goals');assert.equal(published.length,0);
console.log('PASS: one session and one inference per frame; combined three-class routing; 640 input fallback; legacy Toggle-only and pins/goals routing; shared unload.');
})().catch(e=>{console.error(e);process.exitCode=1});


const vision=fs.readFileSync(require('path').join(__dirname,'../vision-model.js'),'utf8');
vm.runInContext(vision.slice(vision.indexOf('  function visibleToggles'),vision.indexOf('  async function check()')),sandbox);
const wallPoints=[{x:.1,y:.5},{x:.9,y:.5},{x:.5,y:.15},{x:.5,y:.85}];
const real=wallPoints.map(p=>({...p,confidence:.8}));
const extra={x:.5,y:.5,confidence:.99};
assert.equal(sandbox.visibleToggles([...real,extra]).length,4);
assert.deepEqual(Array.from(sandbox.visibleToggles([...real,extra],wallPoints)),real);
assert.equal(sandbox.visibleToggles([...real.slice(1),extra],wallPoints).length,3);

const stack = (x,y,classId=0,color='blue')=>({x,y,width:.035,height:.05,angle:0,classId,color,confidence:.9});
const base={...stack(.45,.73,1),width:.075,height:.09};
const bottom=stack(.455,.66),middle=stack(.466,.595),top=stack(.477,.53);
const loose=stack(.444,.835);
const distant=stack(.45,.33);
const clustered=sandbox.RoboCoachStacks.match([distant,top,middle,base,loose,bottom],1000,700);
assert.deepEqual(Array.from(clustered.goals[0].pins),[bottom,middle,top]);
assert.equal(clustered.goals[0].counts.blue,3);
assert(clustered.unmatched.includes(loose));
assert(clustered.unmatched.includes(distant));
