// V5RC Override v2.2: SC3-SC7 and RSC3. Counts must be verified visible, placed halves.
(() => {
  function calculate(areas, {mode='match',phase='match',auton=''}={}) {
    const score={red:0,blue:0,skills:0};
    const count=n=>Number.isFinite(Number(n))?Math.max(0,Math.floor(Number(n))):0;
    areas.forEach((area,i)=>{
      const [red,blue,yellow,rr,br]=area.counts.map(count);
      const r=rr||0,b=br||0,midfield=i===4 || area.midfield===true;
      if(mode==='skills') {
        score.skills+=5*((midfield || area.quadrant==='red'?red:0)+(midfield || area.quadrant==='blue'?blue:0));
        const robot=midfield && r>0;
        const owned=midfield?robot:!!area.quadrant && area.toggle===area.quadrant;
        if(owned)score.skills+=10*yellow;
        if(robot)score.skills+=8;
      } else {
        score.red+=5*red;score.blue+=5*blue;
        if(phase!=='autonomous' && midfield){score.red+=8*Math.min(2,r);score.blue+=8*Math.min(2,b);}
        const owner=midfield?(phase==='autonomous'||r===b?'':r>b?'red':'blue'):area.toggle;
        if(owner==='red'||owner==='blue')score[owner]+=10*yellow;
      }
    });
    if(mode==='match'&&phase!=='autonomous') {
      if(auton==='tie'){score.red+=6;score.blue+=6;}
      else if(auton==='red'||auton==='blue')score[auton]+=12;
    }
    return score;
  }
  globalThis.OverrideScoring={calculate};
  function aggregate(stacks,anchors,observed) {
    const matched=new Map(),blocked=new Set();
    for(const group of stacks.goals) {
      const exact = anchors.find(anchor=>anchor.goal===group.goal);
      if (exact) { matched.set(exact,group); continue; }
      if (observed && anchors.some(anchor=>anchor.fixed || anchor.goal)) continue;
      const options=anchors.filter(a=>!a.missing).map(a=>({anchor:a,distance:Math.hypot(a.x-group.goal.x,a.y-group.goal.y)}))
        .filter(o=>o.distance<Math.max(.035,o.anchor.width*.7)).sort((a,b)=>a.distance-b.distance);
      if(!options.length)continue;
      if(options[1]&&options[1].distance-options[0].distance<.015){options.forEach(o=>blocked.add(o.anchor.area));continue;}
      const anchor=options[0].anchor;
      if(matched.has(anchor))blocked.add(anchor.area);
      else matched.set(anchor,group);
    }
    const areas=new Map(),held=[];
    for(const index of new Set(anchors.map(a=>a.area))) {
      const selected=anchors.filter(a=>a.area===index),groups=selected.map(a=>matched.get(a));
      if (blocked.has(index)) {held.push(index);continue;}
      const totals={red:0,blue:0,yellow:0};
      const colors=Object.keys(totals);
      if (!observed) {
        if (groups.some(g=>!g||!g.pins.length||g.counts.unknown>0)) {held.push(index);continue;}
        for (const g of groups) for (const color of colors) totals[color]+=g.counts[color];
      } else {
        let available=0;
        selected.forEach((anchor,offset)=>{
          const group=groups[offset], key=anchor.fixed;
          const previous=key && observed.get(key);
          const known=group && colors.some(color=>group.counts[color]>0);
          const readable=known && (!group.counts.unknown || !previous);
          const counts=readable ? group.counts : previous;
          if (!counts) return;
          if (readable && key && !group.counts.unknown) observed.set(key,counts);
          for (const color of colors) totals[color]+=counts[color];
          available++;
        });
        if (!available) {held.push(index);continue;}
      }
      areas.set(index,totals);
    }
    return {areas,held};
  }
  function selectFieldToggles(goals, toggles, width, height) {
    if (goals.length < 2 || toggles.length < 4) return null;
    const centroid = goals.reduce((sum,{goal}) => ({
      x:sum.x+goal.x/goals.length,y:sum.y+goal.y/goals.length
    }),{x:0,y:0});
    const candidates = toggles.map(toggle => {
      const dx=(toggle.x-centroid.x)*width, dy=(toggle.y-centroid.y)*height;
      const distance=Math.hypot(dx,dy);
      const angle=toggle.angle || 0;
      const longAxis=toggle.width*width>=toggle.height*height ? angle : angle+Math.PI/2;
      const outside=goals.filter(({goal}) => {
        const x=(goal.x-toggle.x)*width,y=(goal.y-toggle.y)*height;
        return (x*dx+y*dy)/Math.max(distance,1)>Math.min(width,height)*.08;
      }).length;
      const tilt=Math.abs((Math.cos(longAxis)*dx+Math.sin(longAxis)*dy)/Math.max(distance,1));
      const length=Math.max(toggle.width*width,toggle.height*height)||0;
      return {toggle,longAxis,length,heading:Math.atan2(dy,dx),
        weight:(toggle.confidence??1)-.35*tilt-.7*outside/goals.length+Math.min(.3,length/width*2.5)};
    }).filter(item=>item.weight>.1).sort((a,b)=>b.weight-a.weight).slice(0,10);
    const crossed = new Set();
    for (const a of candidates) {
      for (const b of candidates) {
        const gap = Math.hypot((a.toggle.x-b.toggle.x)*width,(a.toggle.y-b.toggle.y)*height);
        if (a!==b && gap < (a.length+b.length)*.55 && Math.abs(Math.sin(a.longAxis-b.longAxis))>.9) {
          crossed.add(a);
          crossed.add(b);
        }
      }
    }
    const headings=[Math.PI,0,-Math.PI/2,Math.PI/2];
    let best=null, bestScore=-Infinity;
    function assign(index, used, score) {
      if(index===headings.length) {
        const selected=used.map(item=>item.toggle);
        const nearest=Math.min(...selected.flatMap((a,i)=>selected.slice(i+1)
          .map(b=>Math.hypot(a.x-b.x,a.y-b.y))));
        const total=score+4*nearest;
        if(total>bestScore){bestScore=total;best=selected;}
        return;
      }
      for(const item of candidates) {
        if(used.includes(item)||crossed.has(item))continue;
        const alignment=Math.cos(item.heading-headings[index]);
        if(alignment<-.45)continue;
        assign(index+1,[...used,item],score+item.weight+alignment*.45);
      }
    }
    assign(0,[],0);
    return best;
  }
  function assignGoals(goals, toggles, width=1, height=1, fixedSides, fixedGoals=[]) {
    const sides=fixedSides ?? selectFieldToggles(goals,toggles,width,height);
    if (!sides) return null;
    const [left,right,top,bottom] = sides;
    const center = {x:(left.x+right.x+top.x+bottom.x)/4, y:(left.y+right.y+top.y+bottom.y)/4};
    const ax=(right.x-left.x)/2, ay=(right.y-left.y)/2;
    const bx=(bottom.x-top.x)/2, by=(bottom.y-top.y)/2;
    const det=ax*by-ay*bx;
    if (Math.abs(det) < .006) return null;
    const positions = goals.map(({goal}) => {
      const x=goal.x-center.x, y=goal.y-center.y;
      const u=(x*by-y*bx)/det, v=(ax*y-ay*x)/det;
      return {goal,u,v,distance:Math.abs(u)+Math.abs(v)};
    });
    const midfield = positions.reduce((closest, position) =>
      position.distance < (closest?.distance ?? .35) ? position : closest, null);
    const assigned = new Map();
    const tracked = new Map();
    const counts = [0,0,0,0,0];
    for (const fixed of fixedGoals) counts[fixed.area]++;
    const existingPairs = goals.flatMap(({goal}) => fixedGoals.map(fixed =>
      ({goal,fixed,distance:Math.hypot(goal.x-fixed.x,goal.y-fixed.y)})))
      .filter(({goal,distance})=>distance<Math.max(.055,goal.width*.85))
      .sort((a,b)=>a.distance-b.distance);
    const claimed = new Set();
    for (const {goal,fixed} of existingPairs) {
      if (assigned.has(goal)||claimed.has(fixed)) continue;
      assigned.set(goal,fixed.area);
      tracked.set(goal,fixed);
      claimed.add(fixed);
    }
    if (midfield && !assigned.has(midfield.goal) && !counts[4]) assigned.set(midfield.goal,4);
    const slots = [0,1,2,3].flatMap(area=>Array(Math.max(0,2-counts[area])).fill(area));
    let plans = new Map([[0,{cost:0,pairs:[]}]]);
    for (const {goal} of goals) {
      if (assigned.has(goal)) continue;
      const next = new Map(plans);
      for (const [mask,plan] of plans) {
        slots.forEach((area,slot)=>{
          const bit=1<<slot;
          if (mask&bit) return;
          const toggle=sides[area];
          const cost=plan.cost+Math.hypot((goal.x-toggle.x)*width,(goal.y-toggle.y)*height);
          const used=mask|bit;
          if (cost<(next.get(used)?.cost??Infinity)) {
            next.set(used,{cost,pairs:[...plan.pairs,[goal,area]]});
          }
        });
      }
      plans=next;
    }
    const best=[...plans.values()].reduce((a,b)=>
      b.pairs.length>a.pairs.length || (b.pairs.length===a.pairs.length && b.cost<a.cost)?b:a);
    for (const [goal,area] of best.pairs) assigned.set(goal,area);
    const anchors = goals.filter(({goal})=>assigned.has(goal)).map(({goal}) =>
      ({x:goal.x,y:goal.y,width:goal.width,area:assigned.get(goal),goal,fixed:tracked.get(goal)}));
    return {anchors,sides,center};
  }
  globalThis.RoboCoachVisionScoring={aggregate,assignGoals};
})();
