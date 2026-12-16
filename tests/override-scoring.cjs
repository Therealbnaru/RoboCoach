const fs=require('fs'),vm=require('vm'),assert=require('assert');const scope={};vm.createContext(scope);vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../override-scoring.js'),'utf8'),scope);
const calc=scope.OverrideScoring.calculate,aggregate=scope.RoboCoachVisionScoring.aggregate;
const areas=()=>Array.from({length:5},()=>({counts:[0,0,0,0,0],toggle:'',quadrant:''}));
let a=areas();a[0]={counts:[2,1,3],toggle:'red',quadrant:'red'};a[4]={counts:[1,2,4,1,0]};
let s=calc(a);assert.equal(s.red,93);assert.equal(s.blue,15);
s=calc(a,{auton:'tie'});assert.equal(s.red,99);assert.equal(s.blue,21);
s=calc(a,{phase:'autonomous',auton:'red'});assert.equal(s.red,45);assert.equal(s.blue,15);
s=calc(a,{mode:'skills',auton:'red'});assert.equal(s.skills,103);
a[0].toggle='blue';s=calc(a,{mode:'skills'});assert.equal(s.skills,73);
a[0].quadrant='';s=calc(a,{mode:'skills'});assert.equal(s.skills,63);
a[4].counts=[1,2,4,1,1];s=calc(a);assert.equal(s.red,23);assert.equal(s.blue,53);
a[4].counts=[0,0,1,2,0];s=calc(a,{mode:'skills'});assert.equal(s.skills,18);
a[4].counts=[0,0,1,0,2];s=calc(a,{mode:'skills'});assert.equal(s.skills,0);
const anchor={x:.3,y:.8,width:.08,area:0};
const group=(x,unknown=0)=>({goal:{x,y:.8},pins:[{}],counts:{red:2,blue:1,yellow:3,unknown}});
let r=aggregate({goals:[group(.3)]},[anchor]);assert.equal(r.areas.get(0).yellow,3);
r=aggregate({goals:[group(.3,1)]},[anchor]);assert.equal(r.areas.size,0);assert.equal(r.held.length,1);
r=aggregate({goals:[]},[anchor]);assert.equal(r.areas.size,0);
r=aggregate({goals:[group(.3)]},[anchor,{x:.5,y:.8,width:.08,area:0}]);assert.equal(r.areas.size,0);
r=aggregate({goals:[group(.3)]},[anchor,{x:.31,y:.8,width:.08,area:1}]);assert.equal(r.areas.size,0);
r=aggregate({goals:[group(.3),group(.305)]},[anchor]);assert.equal(r.areas.size,0);
r=aggregate({goals:[{...group(.3),pins:[]}]},[anchor]);assert.equal(r.areas.size,0);
console.log('PASS: match ownership, robot majority/ties, autonomous exclusions, bonus ties, Skills quadrant eligibility, neutral/unknown toggles, one robot limit; assigned aggregation, missing/unknown/empty/ambiguous/duplicate goal holds.');


const layoutToggles = [{x:.16,y:.50},{x:.84,y:.50},{x:.50,y:.18},{x:.50,y:.84}];
const layoutGoals = [[.25,.49],[.74,.48],[.51,.30],[.51,.70],[.50,.51],[.62,.63]]
  .map(([x,y]) => ({goal:{x,y,width:.04}}));
const assign = scope.RoboCoachVisionScoring.assignGoals;
assert.deepEqual(Array.from(assign(layoutGoals, layoutToggles).anchors, a => a.area), [0,1,2,3,4,3]);
assert.equal(assign(layoutGoals, layoutToggles.slice(1)), null);
const distractor = {x:.53,y:.54,width:.06,height:.02,angle:0,confidence:.45};
const walls = layoutToggles.map((t,i)=>({...t,width:.18,height:.02,angle:i<2?Math.PI/2:0,confidence:.9}));
assert.deepEqual(Array.from(assign(layoutGoals,[...walls,distractor]).sides), walls);

const locked = assign(layoutGoals,walls);
assert.deepEqual(Array.from(assign(layoutGoals,[],1,1,locked.sides).anchors,a=>a.area),
  Array.from(locked.anchors,a=>a.area));

const crowded = Array.from({length:12},(_,i)=>({goal:{x:.24+i*.025,y:.44+(i%3)*.065,width:.035}}));
const paired = assign(crowded,walls);
assert(paired.anchors.length<=9);
assert.equal(new Set(paired.anchors.map(anchor=>anchor.goal)).size,paired.anchors.length);
for (let area=0;area<4;area++) assert(paired.anchors.filter(anchor=>anchor.area===area).length<=2);
const saved = paired.anchors.map(({x,y,area})=>({x,y,area}));
const reordered = assign([...crowded].reverse(),[],1,1,paired.sides,saved);
for (const anchor of reordered.anchors) assert.equal(anchor.fixed?.area,anchor.area);

const stableA={x:.2,y:.3,area:0},stableB={x:.3,y:.3,area:0};
const observed=new Map();
const readable={goal:{x:.2,y:.3},pins:[{},{}],counts:{red:0,blue:3,yellow:2,unknown:0}};
const hidden={x:.3,y:.3,area:0,fixed:stableB,missing:true};
const liveAnchors=[{...stableA,goal:readable.goal,fixed:stableA},hidden];
assert.equal(aggregate({goals:[readable]},liveAnchors,observed).areas.get(0).blue,3);
const readableB={goal:{x:.3,y:.3},pins:[{}],counts:{red:0,blue:2,yellow:1,unknown:0}};
const missingA={...stableA,fixed:stableA,missing:true};
assert.equal(aggregate({goals:[readableB]},[missingA,{...stableB,goal:readableB.goal,fixed:stableB}],observed).areas.get(0).blue,5);

const falseGoal={goal:{x:.201,y:.303},pins:[{}],counts:{red:0,blue:30,yellow:0,unknown:0}};
assert.equal(aggregate({goals:[falseGoal,readable]},liveAnchors,observed).areas.get(0).blue,5);
