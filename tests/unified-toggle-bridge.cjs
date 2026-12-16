const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8');
const part=src.slice(src.indexOf('const modelFrame = document.createElement'),src.indexOf('// Rotated polygon overlap'));
const anchor={x:.5,y:.5,pendingColor:'red',pendingCount:1};let checks=0,last;
const scope={document:{createElement(){return {}}},window:{},trackedToggles:new Map([[0,anchor]]),
stopToggleTracking(){scope.trackedToggles.clear()},toggleModel:undefined,unifiedTogglePoints:undefined,trackingGeneration:0,
debugOverlay:{hidden:true},toggleDevMode:{checked:true},byId(){return {}},modelStatus:{},debugDetections:[],drawToggleDebug(){},checkToggleFrame(fresh){checks++;last=fresh}};
vm.createContext(scope);vm.runInContext(part,scope);
scope.window.RoboCoachVision.loaded('combined');scope.trackedToggles.set(0,anchor);
scope.window.RoboCoachVision.publish([{x:.51,y:.5,confidence:.9,width:.2,height:.04,angle:0}]);assert.equal(checks,1);assert.equal(last,true);
scope.window.RoboCoachVision.clear();assert.equal(anchor.pendingCount,0);assert.equal(scope.debugDetections.length,0);
scope.window.RoboCoachVision.loaded('pins-goals');scope.window.RoboCoachVision.publish([]);assert.equal(checks,1);
scope.window.RoboCoachVision.unload();assert.equal(scope.toggleModel,undefined);
assert(!src.includes('detectTogglePoints('));assert(!src.includes('InferenceSession.create'));
console.log('PASS: combined Toggle bridge, assignment routing, stale reading reset, legacy pins-only isolation, shared unload, no second model session in app.');


let regionX, regionY;
const colors = {inner:[82,233,255],outer:[225,221,150]};
scope.sampleContext = {
  drawImage(_source,x,y){regionX=x+1.5;regionY=y+1.5;},
  getImageData(){
    const rgb=regionY>250 && regionY<262 ? colors.inner : colors.outer;
    return {data:Array.from({length:81},()=>[...rgb,255]).flat()};
  }
};
vm.runInContext(src.slice(src.indexOf('function toggleFacePoint'),src.indexOf('let toggleModel;')),scope);
const source={videoWidth:1000,videoHeight:500};
const box={x:.5,y:.5,width:.16,height:.08,angle:0};
assert.equal(scope.sampleAutomaticToggle(box,{u:0,v:.22},source,source),'blue');
assert(regionY>250 && regionX>400);
