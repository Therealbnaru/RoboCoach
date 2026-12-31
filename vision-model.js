// Conservative, frame-local hypotheses. Geometry does not prove scoring eligibility.
(() => {
  function extent(box, width, height) {
    const c=Math.abs(Math.cos(box.angle)),s=Math.abs(Math.sin(box.angle));
    return {x:box.x*width,y:box.y*height,w:c*box.width*width+s*box.height*height,
      h:s*box.width*width+c*box.height*height};
  }
  function match(boxes,width,height) {
    const goals=boxes.filter(b=>b.classId===1).sort((a,b)=>a.x-b.x || a.y-b.y)
      .map((goal,i)=>({id:'G'+(i+1),goal,pins:[],counts:{red:0,blue:0,yellow:0,unknown:0}}));
    const pending=new Set(boxes.filter(b=>b.classId===0));
    const ambiguous=new Set();
    const extents=new Map(boxes.map(box=>[box,extent(box,width,height)]));
    for(let round=0;round<boxes.length;round++) {
      const edges=[];
      ambiguous.clear();
      for(const pin of pending) {
        const p=extents.get(pin),options=[];
        for(const group of goals) {
          const base=extents.get(group.goal),last=group.pins.at(-1),anchor=last?extents.get(last):base;
          // Build upwards from a base, not by accepting every box in a tall rectangle.
          const rise=anchor.y-p.y;
          if(p.y>=base.y || rise<Math.max(2,p.h*.35)) continue;
          const gap=rise-(anchor.h+p.h)/2;
          if(gap>Math.max(p.h,anchor.h)*1.8 || gap < -Math.min(p.h,anchor.h)*.55) continue;
          if(last && (p.h/anchor.h<.45 || p.h/anchor.h>2.2)) continue;
          let slope=0;
          if (last) {
            const a=extents.get(group.pins.at(-2)) ?? base;
            const weight=group.pins.length>=2?1:.55;
            slope=Math.max(-.55,Math.min(.55,(anchor.x-a.x)/Math.max(1,a.y-anchor.y)))*weight;
          }
          const drift=Math.abs(p.x-(anchor.x+slope*rise));
          const allowance=Math.max(p.w,anchor.w)*.48+rise*.22;
          if(drift>allowance) continue;
          options.push({group,pin,rise,cost:drift/allowance+Math.abs(gap)/Math.max(p.h,anchor.h)*.5});
        }
        options.sort((a,b)=>a.cost-b.cost);
        if(options.length>1 && options[1].cost-options[0].cost<.25) {ambiguous.add(pin);continue;}
        if(options.length) edges.push(options[0]);
      }
      if(!edges.length) break;
      // Recompute after each attachment so one chain cannot jump over a nearer half.
      const nearest=new Map();
      for (const edge of edges) {
        const previous=nearest.get(edge.group);
        if (!previous || edge.rise < previous.rise) nearest.set(edge.group,edge);
      }
      const chosen=[...nearest.values()].sort((a,b)=>a.cost-b.cost)[0];
      chosen.group.pins.push(chosen.pin);
      pending.delete(chosen.pin);
    }
    for(const group of goals) for(const pin of group.pins) group.counts[pin.color || 'unknown']++;
    return {goals,unmatched:[...pending],ambiguous:[...ambiguous]};
  }
  function color(box,rgba,size,geometry) {
    const votes={red:0,blue:0,yellow:0};let total=0;
    const c=Math.cos(box.angle),s=Math.sin(box.angle);
    for(let row=0;row<9;row++) for(let col=0;col<9;col++) {
      const dx=(col/8-.5)*box.width*geometry.width*.7;
      const dy=(row/8-.5)*box.height*geometry.height*.7;
      const x=Math.round((box.x*geometry.width+c*dx-s*dy)*geometry.scale+geometry.dx);
      const y=Math.round((box.y*geometry.height+s*dx+c*dy)*geometry.scale+geometry.dy);
      if(x<0||y<0||x>=size||y>=size)continue;
      const i=(y*size+x)*4,r=rgba[i]/255,g=rgba[i+1]/255,b=rgba[i+2]/255;
      const hi=Math.max(r,g,b),lo=Math.min(r,g,b),delta=hi-lo;total++;
      if(hi<.18 || !delta || delta/hi<.22)continue;
      let hue=hi===r?60*((g-b)/delta%6):hi===g?60*((b-r)/delta+2):60*((r-g)/delta+4);
      if(hue<0)hue+=360;
      if(hue<=24||hue>=340)votes.red++;
      else if(hue>=36&&hue<=80)votes.yellow++;
      else if(hue>=165&&hue<=270)votes.blue++;
    }
    const ranked=Object.entries(votes).sort((a,b)=>b[1]-a[1]),colored=Object.values(votes).reduce((a,b)=>a+b,0);
    return total>=20 && colored/total>=.18 && ranked[0][1]/Math.max(1,colored)>=.65 ? ranked[0][0] : 'unknown';
  }
  globalThis.RoboCoachStacks={match,color};
})();


// One model, one frame inference; class detections feed tracking and optional scoring.
(() => {
  const controls = document.createElement('details');
  controls.className = 'toggle-model';
  controls.open = true;
  controls.innerHTML = `<summary>Vision model · RoboCoach V3</summary>
    <p class="hint">V3 loads automatically for analysis. Choose a different model below if needed. Combined model class order: 0 Toggle, 1 PIN, 2 Goals, 3 Matchloader (optional). Supports raw OBB exports at 640 or 960 with end2end=False and nms=False. Older Toggle-only or pins/goals models can be loaded individually.</p>
    <label>Optional custom ONNX model <input type="file" accept=".onnx"></label>
    <label class="toggle-dev"><input type="checkbox" checked> Show pin, goal, and matchloader boxes</label>
    <label>Confidence <input type="range" min="0.05" max="0.9" step="0.05" value="0.25"></label>
    <label class="toggle-dev"><input type="checkbox" checked> Show stack matching</label>
    <p class="hint">Stack links are estimates. Dashed pin boxes are unmatched; ? means unclear color. Goal IDs apply to the current frame.</p>
    <div class="stack-summary" aria-label="Estimated stacks"></div>
    <button type="button" disabled>Unload model</button>
    <button type="button" class="vision-default">Use RoboCoach V3</button>
    <button type="button" class="vision-saved" hidden>Use saved model</button>
    <p class="hint" role="status">V3 ready to load when you analyze a video.</p>
    <fieldset><legend>Use detections for scoring</legend>
    <label class="toggle-dev"><input type="checkbox" class="vision-auto-assign" checked> Auto-assign goals from field layout</label>
    <p class="hint">Assign each real goal base to a scoring area. Assign both goals in a quadrant. Reassign after camera movement. Only assigned stacks with known colors update counts; missing/empty detections keep previous counts.</p>
    <label>Scoring area <select class="vision-area"><option value="0">Left Toggle area</option><option value="1">Right Toggle area</option><option value="2">Top Toggle area</option><option value="3">Bottom Toggle area</option><option value="4">Midfield</option></select></label>
    <button type="button" class="vision-pick">Assign goal on video</button>
    <button type="button" class="vision-recalibrate">Recalibrate quadrants</button>
    <button type="button" class="vision-clear">Clear assignments</button>
    <label class="toggle-dev"><input type="checkbox" class="vision-auto"> Update scoring counts live</label>
    <button type="button" class="vision-apply">Apply counts once</button>
    <button type="button" class="vision-undo" disabled>Undo last count update</button>
    <p class="hint vision-status" role="status">No goals assigned. Counts remain manual.</p>
    </fieldset>`;
  byId('toggleModelControls').parentElement.append(controls);
  const [file, visible, threshold] = controls.querySelectorAll('input');
  const matching = controls.querySelectorAll('input')[3];
  const summary = controls.querySelector('.stack-summary');
  const stop = controls.querySelector('button');
  const status = controls.querySelector('[role="status"]');
  const areaSelect=controls.querySelector('.vision-area'), pick=controls.querySelector('.vision-pick');
  const autoAssign=controls.querySelector('.vision-auto-assign');
  const automatic=controls.querySelector('.vision-auto'), apply=controls.querySelector('.vision-apply');
  const undo=controls.querySelector('.vision-undo'), visionStatus=controls.querySelector('.vision-status');
  const areaNames=['Left','Right','Top','Bottom','Midfield'];
  let anchors=[],picking=false,pendingAreas=new Map(),undoCounts;
  const useDefault = controls.querySelector('.vision-default');
  const useSaved = controls.querySelector('.vision-saved');
  let autoLoad = true;
  const bundled = {
    name: 'RoboCoach V3',
    async arrayBuffer() {
      const response = await fetch(new URL('./models/robocoach-v3.onnx', document.baseURI));
      if (!response.ok) throw new Error('V3 download failed ('+response.status+'). Select Use RoboCoach V3 to retry.');
      return response.arrayBuffer();
    }
  };
  const modelKey = 'robocoach-vision-onnx';
  const badge = byId('videoScoreBadge');
  let automaticToggles = false;
  let lockedLayout, candidateLayout;
  let fixedGoals = [];
  let missingLayoutReads = 0;
  const observedGoals = new Map();
  const emptyGoals = new Map();
  let previousAutomaticAreas = new Set();
  function updateBadge() {
    badge.hidden = !scoringVideo() || !frozenLiveFrame.hidden;
  }
  function setAutomaticGoals(enabled) {
    autoAssign.checked = enabled;
    lockedLayout = candidateLayout = undefined;
    fixedGoals = [];
    missingLayoutReads = 0;
    observedGoals.clear();
    emptyGoals.clear();
    if (automaticToggles) stopToggleTracking();
    automaticToggles = false;
    pendingAreas.clear();
    previousAutomaticAreas.clear();
  }
  autoAssign.onchange = () => {
    setAutomaticGoals(autoAssign.checked);
    if (autoAssign.checked) {
      anchors = [];
      automatic.checked = true;
      lastRun = -Infinity;
      check();
    }
  };
  controls.querySelector('.vision-recalibrate').onclick = () => {
    anchors = [];
    setAutomaticGoals(true);
    automatic.checked = true;
    visionStatus.textContent = 'Finding stable Toggles and nearby goals.';
    lastRun = -Infinity;
    check();
  };
  function pauseAutomatic(message) {
    automatic.checked=false;pendingAreas.clear();if(message)visionStatus.textContent=message;
  }
  pick.onclick=()=>{
    const source=scoringVideo();
    if(!source||!stacks){visionStatus.textContent='Load the model and a video first.';return;}
    setAutomaticGoals(false);
    setPen(false);pickToggleIndex=undefined;source.classList.remove('pick-toggle');picking=!picking;
    pick.textContent=picking?'Cancel goal assignment':'Assign goal on video';
    visionStatus.textContent=picking?'Click a green goal-base box for '+areaNames[Number(areaSelect.value)]+'.':'Assignment cancelled.';
  };
  controls.querySelector('.vision-clear').onclick=()=>{
    anchors=[];setAutomaticGoals(false);pauseAutomatic('Assignments cleared. Counts kept for manual review.');describeStacks();
  };
  function confirmEmptyGoals() {
    const time = scoringVideo()?.currentTime;
    if (!Number.isFinite(time)) return;
    for (const anchor of anchors) {
      if (!anchor.fixed) continue;
      const group = stacks.goals.find(entry=>entry.goal===anchor.goal);
      const obscured = group && stacks.unmatched.some(pin =>
        Math.abs(pin.x-group.goal.x)<Math.max(.024,group.goal.width*.65) &&
        pin.y<=group.goal.y && group.goal.y-pin.y<.2);
      if (!group || group.pins.length || group.goal.confidence<.55 || obscured) {
        emptyGoals.delete(anchor.fixed);
        continue;
      }
      const last = emptyGoals.get(anchor.fixed);
      if (last?.time===time) continue;
      const readings = (last?.readings??0)+1;
      emptyGoals.set(anchor.fixed,{readings,time});
      if (readings>=3) observedGoals.set(anchor.fixed,{red:0,blue:0,yellow:0});
    }
  }
  function useCounts(live=false) {
    if(!stacks||!anchors.length){visionStatus.textContent='Assign goal bases first.';return;}
    if (autoAssign.checked) confirmEmptyGoals();
    const result=RoboCoachVisionScoring.aggregate(stacks,anchors,autoAssign.checked?observedGoals:undefined),accepted=new Map();
    if (autoAssign.checked) {
      const visibleAreas = new Set(anchors.map(anchor=>anchor.area));
      for (const area of previousAutomaticAreas) {
        if (!visibleAreas.has(area)) result.held.push(area);
      }
      for (const area of visibleAreas) previousAutomaticAreas.add(area);
    }
    for(const [area,counts] of result.areas) {
      const key=JSON.stringify(counts),previous=pendingAreas.get(area);
      const readings=previous?.key===key?previous.readings+1:1;
      pendingAreas.set(area,{key,readings});
      if(!live||readings>=2)accepted.set(area,counts);
    }
    for(const area of result.held)pendingAreas.delete(area);
    if(accepted.size){undoCounts=window.RoboCoachLiveScore.apply(accepted);undo.disabled=false;}
    const held = result.held.map(area=>areaNames[area]);
    const waiting = [...result.areas.keys()].filter(area=>!accepted.has(area)).map(area=>areaNames[area]);
    visionStatus.textContent = anchors.length+' goals assigned. '+accepted.size+' areas updated.'
      +(held.length?' Previous counts kept for '+held.join(', ')+' (missing, empty, ambiguous or unclear stacks).':'')
      +(waiting.length?' Waiting for a second matching reading in '+waiting.join(', ')+'.':'');
  }
  apply.onclick=()=>useCounts(false);
  automatic.onchange=()=>{pendingAreas.clear();visionStatus.textContent=automatic.checked?'Live count updates enabled; waiting for stable assigned stacks.':'Live updates paused. Counts can be edited manually.';};
  undo.onclick=()=>{pauseAutomatic();if(undoCounts)window.RoboCoachLiveScore.apply(undoCounts);undoCounts=undefined;undo.disabled=true;visionStatus.textContent='Last count update undone. Live updates paused.';};
  function manualEdit(event) {
    if(event.target.matches?.('input[type="number"]')||event.target.closest?.('.score-step'))
      pauseAutomatic('Manual correction: live updates paused so your edit is kept.');
  }
  scorePanel.addEventListener('input',manualEdit);
  scorePanel.addEventListener('click',manualEdit);
  document.addEventListener('robocoach-scoring-mode',()=>{pendingAreas.clear();});
  byId('resetScore').addEventListener('click',()=>pauseAutomatic('Live updates paused for score reset.'));
  for(const source of [video,liveTabVideo]) {
    source.addEventListener('loadedmetadata',()=>{
      updateBadge();
      anchors=[];undoCounts=undefined;undo.disabled=true;
      setAutomaticGoals(true);
      automatic.checked = !!model && !model.builtin;
      visionStatus.textContent = 'Finding field layout for estimated scoring.';
    });
    for (const event of ['loadeddata','emptied','error']) source.addEventListener(event,updateBadge);
    source.addEventListener('click',event=>{
      if(!picking||!stacks)return;
      event.preventDefault();event.stopImmediatePropagation();
      const bounds=source.getBoundingClientRect(),scale=Math.min(bounds.width/source.videoWidth,bounds.height/source.videoHeight);
      const w=source.videoWidth*scale,h=source.videoHeight*scale;
      const point={x:(event.clientX-bounds.left-(bounds.width-w)/2)/w,y:(event.clientY-bounds.top-(bounds.height-h)/2)/h};
      const choices=stacks.goals.filter(g=>{
        const local=toggleFaceOffset(g.goal,point,source.videoWidth,source.videoHeight);
        return Math.abs(local.u)<=.65&&Math.abs(local.v)<=.65;
      }).sort((a,b)=>Math.hypot(a.goal.x-point.x,a.goal.y-point.y)-Math.hypot(b.goal.x-point.x,b.goal.y-point.y));
      if(!choices.length){visionStatus.textContent='Click inside a green goal-base box.';return;}
      const goal=choices[0].goal,area=Number(areaSelect.value);
      anchors=anchors.filter(a=>Math.hypot(a.x-goal.x,a.y-goal.y)>.025);
      anchors.push({x:goal.x,y:goal.y,width:goal.width,area});
      picking=false;pick.textContent='Assign goal on video';pauseAutomatic(anchors.length+' goals assigned. Review their labels, then Apply counts once or enable live updates.');describeStacks();
    },true);
  }
  const overlay = document.createElement('canvas');
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, {position:'absolute', inset:'0', width:'100%', height:'100%', pointerEvents:'none', zIndex:'1'});
  byId('toggleDebugOverlay').after(overlay);
  const input = document.createElement('canvas');
  input.width = input.height = 960;
  const ctx = input.getContext('2d', {willReadFrequently:true});
  let model, busy = false, loading = false, generation = 0, boxes = [], stacks, lastRun = -Infinity;
  function clear() { window.RoboCoachVision.clear(); boxes = []; stacks = undefined; pendingAreas.clear(); summary.replaceChildren(); overlay.getContext('2d').clearRect(0,0,overlay.width,overlay.height); }
  function draw() {
    const source = scoringVideo();
    overlay.hidden = !visible.checked || scorePanel.hidden || !frozenLiveFrame.hidden;
    const w = source?.clientWidth, h = source?.clientHeight;
    if (overlay.hidden || !w || !h || !source.videoWidth) { overlay.getContext('2d').clearRect(0,0,overlay.width,overlay.height); return; }
    const ratio = window.devicePixelRatio || 1;
    overlay.width = Math.round(w*ratio); overlay.height = Math.round(h*ratio);
    const c = overlay.getContext('2d'); c.scale(ratio,ratio); c.lineWidth = 2;
    const scale = Math.min(w/source.videoWidth,h/source.videoHeight);
    const cw = source.videoWidth*scale, ch = source.videoHeight*scale;
    for (const b of boxes) {
      c.save(); c.translate((w-cw)/2+b.x*cw,(h-ch)/2+b.y*ch);
      if (matching.checked && b.classId === 0 && stacks?.unmatched.includes(b)) c.setLineDash([4,4]);
      c.rotate(b.angle); c.strokeStyle = ['#3388ff', '#38ef68', '#c592f5'][b.classId];
      c.strokeRect(-b.width*cw/2,-b.height*ch/2,b.width*cw,b.height*ch); c.restore();
    }
    if (matching.checked && stacks) {
      const px=b=>(w-cw)/2+b.x*cw, py=b=>(h-ch)/2+b.y*ch;
      c.font='12px system-ui';
      for (const group of stacks.goals) {
        c.strokeStyle='#b9f47e88'; c.lineWidth=1;
        let previous=group.goal;
        for (const pin of group.pins) {
          c.beginPath();c.moveTo(px(previous),py(previous));c.lineTo(px(pin),py(pin));c.stroke();previous=pin;
          c.beginPath();c.arc(px(pin),py(pin),3,0,Math.PI*2);
          c.fillStyle={red:'#ff707c',blue:'#6bc6ff',yellow:'#ffe263',unknown:'#aab3bf'}[pin.color];c.fill();
        }
        const x=Math.max(0,Math.min(w-35,px(group.goal))), y=Math.max(14,py(group.goal));
        c.fillStyle='#12171e';c.fillRect(x,y-14,30,17);c.fillStyle='#d7ffe4';c.fillText(group.id,x+3,y-1);
      }
    }
  }
  function describeStacks() {
    summary.replaceChildren();
    if (!stacks) return;
    for (const group of stacks.goals) {
      const row=document.createElement('p'), n=group.counts;
      row.className='hint';row.style.margin='5px 0';
      const assigned = autoAssign.checked
        ? anchors.find(anchor=>anchor.goal===group.goal)
        : anchors.filter(a=>Math.hypot(a.x-group.goal.x,a.y-group.goal.y)<Math.max(.035,a.width*.7))
          .sort((a,b)=>Math.hypot(a.x-group.goal.x,a.y-group.goal.y)-Math.hypot(b.x-group.goal.x,b.y-group.goal.y))[0];
      const previous = assigned?.fixed && observedGoals.get(assigned.fixed);
      const usingPrevious = previous && (!group.pins.length || n.unknown>0);
      row.textContent=group.id+(assigned?' → '+areaNames[assigned.area]:' (unassigned)')+': '+(group.pins.length
        ? n.yellow+' yellow · '+n.red+' red · '+n.blue+' blue · '+n.unknown+' unknown'
        : 'No matched halves (empty or missed/occluded)')
        +(usingPrevious?' · Score uses last confirmed counts':'');
      summary.append(row);
    }
    const row=document.createElement('p');row.className='hint';
    row.textContent=stacks.unmatched.length+' unmatched halves, including '+stacks.ambiguous.length+' ambiguous. Unknown and unmatched halves are excluded from count updates.';
    summary.append(row);
  }
  matching.onchange=()=>{draw();summary.hidden=!matching.checked;};
  async function infer(session, runtime, pixels, size) {
    const tensor = new runtime.Tensor('float32', pixels, [1,3,size,size]);
    let outputs;
    try {
      outputs = await session.run({[session.inputNames[0]]:tensor});
      const output = outputs[session.outputNames[0]];
      const dims = [...output.dims];
      if (dims.length !== 3 || dims[0] !== 1 || ![6,7,8,9].includes(dims[1]) || dims[2] < 1)
        throw new Error('Expected raw OBB [1,9,N] or [1,8,N] (combined), [1,7,N] (pins/goals), or [1,6,N] (Toggle), received ['+dims+']. Export with end2end=False and nms=False.');
      return {dims, data:Float32Array.from(output.data)};
    } finally {
      tensor.dispose();
      if (outputs) Object.values(outputs).forEach(t => t.dispose());
    }
  }
  async function loadVisionModel(selected, remember=false) {
    if (!selected || loading) return;
    autoLoad = false;
    loading = true; file.disabled = stop.disabled = useDefault.disabled = useSaved.disabled = true;
    status.textContent = 'Loading '+selected.name+'…';
    let session;
    try {
      const runtime = await loadToggleRuntime();
      runtime.env.wasm.wasmPaths = runtimeBase; runtime.env.wasm.numThreads = 1;
      session = await runtime.InferenceSession.create(await selected.arrayBuffer(), {executionProviders:['wasm']});
      let probe,size,lastError;
      for(const candidateSize of [960,640]) {
        try {probe=await infer(session,runtime,new Float32Array(3*candidateSize*candidateSize),candidateSize);size=candidateSize;break;}
        catch(error){lastError=error;}
      }
      if(!probe)throw lastError;
      const kind=probe.dims[1]>=8?'combined':probe.dims[1]===7?'pins-goals':'toggle-only';
      const old = model;
      model = {session,runtime,size,kind,builtin:selected===bundled}; session = undefined; generation++; clear(); lastRun=-Infinity;
      input.width=input.height=size;
      window.RoboCoachVision.loaded(kind);
      anchors=[];
      setAutomaticGoals(true);
      automatic.checked = !model.builtin;
      if (model.builtin) pauseAutomatic('V3 preview active. Enable live updates to change scoring counts.');
      if (remember) write([['videos',selected,modelKey]]).then(() => offerSaved(selected)).catch(console.warn);
      // An old inference may still be finishing. Dispose after it releases its lock.
      if (old) retire(old);
      status.textContent = selected.name+' loaded · '+kind+' · '+size+'×'+size+'. Open a video or share a tab to preview.';
    } catch (error) { status.textContent = 'Could not load: '+String(error.message).slice(0,250); }
    finally { if (session) await session.release(); loading = false; file.disabled = useDefault.disabled = useSaved.disabled = false; stop.disabled = !model; check(); }
  }
  file.onchange = () => {
    const selected = file.files[0];
    file.value = '';
    return loadVisionModel(selected, true);
  };
  useDefault.onclick = () => loadVisionModel(bundled);
  function offerSaved(saved) {
    useSaved.hidden = !saved;
    useSaved.onclick = () => loadVisionModel(saved);
  }
  read('videos','get',modelKey).then(offerSaved).catch(console.warn);
  function retire(old) {
    if (busy) { setTimeout(() => retire(old),100); return; }
    old.session.release().catch(console.error);
  }
  stop.onclick = () => {
    pauseAutomatic('Model unloaded; counts kept for manual review.');
    const old = model; model = undefined; generation++; clear(); stop.disabled = true;
    window.RoboCoachVision.unload();
    if (!old?.builtin) write([['videos',undefined,modelKey]]).then(() => offerSaved(null)).catch(console.warn);
    status.textContent = 'Vision model unloaded.'; if (old) retire(old);
  };
  visible.onchange = () => { generation++; clear(); draw(); check(); };
  threshold.oninput = () => { generation++; clear(); lastRun = -Infinity; check(); };
  function visibleToggles(detections, sides) {
    if (!sides) return [...detections].sort((a,b)=>b.confidence-a.confidence).slice(0,4);
    const pairs = sides.flatMap((side,index)=>detections.map(detection=>({
      index,detection,distance:Math.hypot(detection.x-side.x,detection.y-side.y)
    }))).filter(pair=>pair.distance<.07).sort((a,b)=>a.distance-b.distance);
    const matched = new Map(), used = new Set();
    for (const {index,detection} of pairs) {
      if (matched.has(index)||used.has(detection)) continue;
      matched.set(index,detection);
      used.add(detection);
    }
    return [...matched.values()];
  }
  async function check() {
    const source = scoringVideo();
    if (autoLoad && !model && !loading && !scorePanel.hidden && source?.readyState >= 2)
      return loadVisionModel(bundled);
    if (busy || loading || !model || (scorePanel.hidden && !automatic.checked) || document.hidden ||
        !frozenLiveFrame.hidden || !source || source.readyState < 2 || source.seeking || performance.now()-lastRun < 1000) return;
    busy = true; lastRun = performance.now();
    const active = model, token = generation, time = source.currentTime;
    try {
      const width = source.videoWidth, height = source.videoHeight, size=active.size;
      const scale = Math.min(size/width,size/height), dx = (size-width*scale)/2, dy = (size-height*scale)/2;
      modelFrame.width=width;modelFrame.height=height;modelFrame.getContext('2d').drawImage(source,0,0);
      ctx.fillStyle = '#727272'; ctx.fillRect(0,0,size,size); ctx.drawImage(source,dx,dy,width*scale,height*scale);
      const rgba = ctx.getImageData(0,0,size,size).data, plane = size*size, pixels = new Float32Array(plane*3);
      for (let i=0;i<plane;i++) for (let channel=0;channel<3;channel++) pixels[i+plane*channel] = rgba[4*i+channel]/255;
      const {data,dims} = await infer(active.session,active.runtime,pixels,size);
      if (token !== generation || model !== active || source !== scoringVideo() || (scorePanel.hidden && !automatic.checked) || source.seeking ||
          (source.paused && source.currentTime !== time)) return;
      const count=dims[2],classCount=dims[1]-5,candidates=[],toggles=[];
      for(let i=0;i<count;i++) {
        let sourceClass=0;
        for(let k=1;k<classCount;k++) if(data[(4+k)*count+i]>data[(4+sourceClass)*count+i])sourceClass=k;
        const confidence=data[(4+sourceClass)*count+i];
        const role=active.kind==='combined'?['toggle','pin','goal','matchloader'][sourceClass]
          :active.kind==='pins-goals'?['pin','goal'][sourceClass]:'toggle';
        const b={confidence,x:(data[i]-dx)/(width*scale),y:(data[count+i]-dy)/(height*scale),
          width:data[2*count+i]/(width*scale),height:data[3*count+i]/(height*scale),angle:data[(4+classCount)*count+i]};
        const cutoff=role==='toggle'?.25:Number(threshold.value);
        if(Object.values(b).every(Number.isFinite)&&confidence>=cutoff&&b.x>=0&&b.x<=1&&b.y>=0&&b.y<=1&&b.width>0&&b.height>0) {
          if(role==='toggle')toggles.push(b);
          else candidates.push({...b,classId:['pin','goal','matchloader'].indexOf(role)});
        }
      }
      boxes=[0,1,2].flatMap(id=>suppressToggleDuplicates(candidates.filter(b=>b.classId===id),width,height));
      const toggleBoxes=suppressToggleDuplicates(toggles,width,height);
      for (const b of boxes) if (b.classId===0)
        b.color=RoboCoachStacks.color(b,rgba,size,{width,height,scale,dx,dy});
      stacks=RoboCoachStacks.match(boxes.filter(b=>b.classId!==2),width,height);
      let layoutReady = true;
      if (autoAssign.checked && active.kind==='combined') {
        let layout = RoboCoachVisionScoring.assignGoals(stacks.goals,toggleBoxes,width,height,lockedLayout?.sides,fixedGoals);
        if (!lockedLayout) {
          const stable = layout && candidateLayout && layout.sides.every((side,index) =>
            Math.hypot(side.x-candidateLayout.sides[index].x,side.y-candidateLayout.sides[index].y)<.045);
          if (layout) candidateLayout = layout;
          if (stable) lockedLayout = layout;
        }
        if (lockedLayout && fixedGoals.length && stacks.goals.length >= 2 &&
            !layout?.anchors.some(anchor=>anchor.fixed)) {
          missingLayoutReads++;
          if (missingLayoutReads >= 2) {
            fixedGoals = [];
            observedGoals.clear();
            emptyGoals.clear();
            pendingAreas.clear();
            layout = RoboCoachVisionScoring.assignGoals(stacks.goals,toggleBoxes,width,height,lockedLayout.sides);
            missingLayoutReads = 0;
          }
        } else {
          missingLayoutReads = 0;
        }
        layoutReady = !!lockedLayout && !!layout && layout.anchors.length > 0;
        anchors = layout?.anchors ?? [];
        if (layoutReady) {
          const visible = new Set(anchors.map(anchor=>anchor.fixed));
          const missing = fixedGoals.filter(fixed=>!visible.has(fixed));
          for (const anchor of anchors) {
            if (anchor.fixed) {
              anchor.fixed.x = anchor.fixed.x*.65+anchor.x*.35;
              anchor.fixed.y = anchor.fixed.y*.65+anchor.y*.35;
            } else {
              anchor.fixed = {x:anchor.x,y:anchor.y,area:anchor.area};
              fixedGoals.push(anchor.fixed);
            }
          }
          anchors.push(...missing.map(fixed=>({...fixed,fixed,missing:true})));
        }
        if (layoutReady) {
          layout.sides.forEach((toggle,index) => {
            const previous = trackedToggles.get(index);
            if (previous && !previous.automatic) return;
            const sameToggle = previous && Math.hypot(previous.x-toggle.x,previous.y-toggle.y)<.055;
            const direction = toggleFaceOffset(toggle,layout.center,width,height);
            const face = toggle.width*width>=toggle.height*height
              ? {u:0,v:Math.sign(direction.v)*.22} : {u:Math.sign(direction.u)*.22,v:0};
            trackedToggles.set(index,{...toggle,face,automatic:true,
              pendingColor:sameToggle?previous.pendingColor:undefined,
              pendingCount:sameToggle?previous.pendingCount:0});
          });
          automaticToggles = true;
        }
        if (!layoutReady) {
          pendingAreas.clear();
          visionStatus.textContent = 'Previous counts kept. Hold a clear field view briefly to lock the quadrant layout.';
        }
      }
      const displayedToggles = visibleToggles(toggleBoxes,lockedLayout?.sides ?? candidateLayout?.sides);
      window.RoboCoachVision.publish(displayedToggles);
      describeStacks();
      if(automatic.checked && layoutReady)useCounts(true);
      draw();
      status.textContent = (active.builtin ? 'V3' : active.kind)+' · '+displayedToggles.length+' Toggles · '+boxes.filter(b=>b.classId===0).length+' pin halves · '+boxes.filter(b=>b.classId===1).length+
        ' goals'+(classCount===4?' · '+boxes.filter(b=>b.classId===2).length+' Matchloaders':'')+' · Confidence '+Number(threshold.value).toFixed(2)+'. Assigned stacks can update counts using the controls below.';
    } catch (error) {
      if (token === generation) { clear(); status.textContent = 'Preview failed: '+String(error.message).slice(0,200); }
    } finally { busy = false; }
  }
  const resize = new ResizeObserver(draw);
  for (const source of [video,liveTabVideo]) {
    resize.observe(source);
    for (const event of ['loadeddata','seeked','play','pause','emptied']) source.addEventListener(event,()=>{
      generation++; clear(); lastRun = -Infinity; check();
    });
    source.addEventListener('seeking',()=>{
      generation++;
      clear();
      observedGoals.clear();
      emptyGoals.clear();
      if (automatic.checked && autoAssign.checked && previousAutomaticAreas.size) {
        const zero={red:0,blue:0,yellow:0};
        window.RoboCoachLiveScore.apply(new Map([...previousAutomaticAreas].map(area=>[area,zero])));
        visionStatus.textContent = 'Rechecking stack counts at the new video position.';
      }
    });
  }
  new MutationObserver(()=>{generation++;clear();lastRun=-Infinity;check();}).observe(scorePanel,{attributes:true,attributeFilter:['hidden']});
  const analyze = byId('analyzeVideo');
  function updateAnalyzeAvailability() {
    analyze.disabled = video.readyState < 2 || video.seeking || !!video.error;
  }
  for (const event of ['loadstart', 'loadeddata', 'seeking', 'seeked', 'emptied', 'error']) {
    video.addEventListener(event, updateAnalyzeAvailability);
  }
  updateAnalyzeAvailability();
  analyze.onclick = () => {
    if (scoringVideo() !== video || video.seeking) return;
    video.pause();
    if (videoReview.classList.contains('review-expanded')) {
      if (!videoReview.classList.contains('fullscreen-score-open')) scoreButton.click();
    } else if (scorePanel.hidden) {
      showLiveScore(true);
    }
    visible.checked = true;
    controls.open = true;
    if (!model && !loading) {
      return loadVisionModel(bundled);
    }
    lastRun = -Infinity;
    check();
  };
  setInterval(check,1000);
})();
