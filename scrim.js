(() => {
  function parseTeams(text) {
    const teams = [...new Set(text.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
    if (teams.length < 4 || teams.length > 80 || teams.some(t=>!/^\d{1,8}[A-Z0-9]{0,8}$/.test(t)))
      throw new Error('Enter 4–80 valid, distinct team numbers.');
    return teams;
  }

  function generate(teams, matchCount, ratings, random=Math.random) {
    if (!Number.isInteger(matchCount)||matchCount<1||matchCount>200) throw new Error('Enter 1–200 matches.');
    const n=teams.length;
    if(n<4||new Set(teams).size!==n) throw new Error('At least four distinct teams are required.');
    const played=Array(n).fill(0), red=Array(n).fill(0), blue=Array(n).fill(0);
    const partners=new Map(), opponents=new Map(), repeats=new Map(), last=Array(n).fill(-10);
    const known=teams.map(t=>ratings.get(t)).filter(v=>Number.isFinite(v)).sort((a,b)=>a-b);
    const median=known.length?(known[Math.floor((known.length-1)/2)]+known[Math.ceil((known.length-1)/2)])/2:0;
    const strength=teams.map(t=>Number.isFinite(ratings.get(t))?ratings.get(t):median);
    const spread=Math.max(1,known.at(-1)-known[0]||1);
    const pair=(a,b)=>[a,b].sort((x,y)=>x-y).join(':');
    const get=(map,k)=>map.get(k)||0;
    const increment=(map,k)=>map.set(k,get(map,k)+1);
    const matches=[];
    for(let round=0;round<matchCount;round++){
      const min=Math.min(...played);
      const least=played.map((v,i)=>v===min?i:-1).filter(i=>i>=0);
      const shuffle=items=>items.map(v=>({v,r:random()})).sort((a,b)=>a.r-b.r).map(o=>o.v);
      let best;
      for(let attempt=0;attempt<Math.min(180,Math.max(40,n*8));attempt++){
        const four=least.length>=4?shuffle(least).slice(0,4):
          [...least,...shuffle(played.map((v,i)=>v===min+1?i:-1).filter(i=>i>=0)).slice(0,4-least.length)];
        for(let k=1;k<4;k++){
          const x=[four[0],four[k]], y=four.filter((_,i)=>i!==0&&i!==k);
          for(const [r,b] of [[x,y],[y,x]]){
            const rp=pair(...r),bp=pair(...b),key=[rp,bp].sort().join('|');
            const gap=Math.abs(strength[r[0]]+strength[r[1]]-strength[b[0]]-strength[b[1]]);
            let cost=80*get(repeats,key)+10*(get(partners,rp)+get(partners,bp))+16*gap/spread;
            for(const i of r)for(const j of b)cost+=2*get(opponents,pair(i,j));
            for(const i of r)cost+=2*Math.abs(red[i]+1-blue[i])+Math.max(0,2-(round-last[i]));
            for(const i of b)cost+=2*Math.abs(red[i]-blue[i]-1)+Math.max(0,2-(round-last[i]));
            cost+=random()*.1;
            if(!best||cost<best.cost)best={r,b,key,rp,bp,gap,cost};
          }
        }
      }
      const {r,b,key,rp,bp,gap}=best;
      for(const i of r){played[i]++;red[i]++;last[i]=round;}
      for(const i of b){played[i]++;blue[i]++;last[i]=round;}
      increment(partners,rp);increment(partners,bp);increment(repeats,key);
      for(const i of r)for(const j of b)increment(opponents,pair(i,j));
      matches.push({number:round+1,red:r.map(i=>teams[i]),blue:b.map(i=>teams[i]),
        redStrength:r.reduce((s,i)=>s+strength[i],0),blueStrength:b.reduce((s,i)=>s+strength[i],0),gap});
    }
    return {matches,played,red,blue,unique:repeats.size,known:known.length};
  }

  function savedRatings(mode, skills, scout) {
    const map=new Map();
    if(mode==='skills'){
      for(const [number,row] of skills){
        if(row && Number.isFinite(row.score)) map.set(number.toUpperCase(),row.score);
      }
    } else if(mode==='opr'){
      for(const team of scout){
        const match=String(team.stats??'').match(/\b(?:OPR|Offensive Power Rating)\b\s*[:=]?\s*(-?\d+(?:\.\d+)?)/i);
        if(match&&team.number) map.set(team.number.toUpperCase(),Number(match[1]));
      }
    }
    return map;
  }

  function parsePublicSkills(data) {
    const rows=Array.isArray(data)?data:Array.isArray(data?.data)?data.data:null;
    if(!rows)throw new Error('Unexpected Skills response.');
    const map=new Map();
    for(const row of rows){
      const team=row.team;
      const number=team?.team??team?.number??team?.teamNumber??team?.team_number??team?.code??row.teamNumber??row.team_number;
      const score=row.scores?.score??row.score??row.totalScore??row.total_score??row.total;
      if((typeof number==='string'||typeof number==='number')&&score!==null&&score!==''&&Number.isFinite(Number(score))){
        const key=String(number).toUpperCase();map.set(key,Math.max(map.get(key)??-Infinity,Number(score)));
      }
    }
    if(rows.length&&!map.size)throw new Error('Skills response has an unsupported format.');
    return map;
  }
  globalThis.RoboCoachScrim={parseTeams,generate,savedRatings,parsePublicSkills};
})();
(() => {
  const form=document.getElementById('scrimForm');
  if(!form) return;
  const {parseTeams,generate,savedRatings,parsePublicSkills}=RoboCoachScrim;
  const status=document.getElementById('scrimStatus');
  const ratingBody=document.getElementById('scrimRatings');
  const matchBody=document.getElementById('scrimMatches');
  const summary=document.getElementById('scrimSummary');
  const copy=document.getElementById('scrimCopy');
  let roster=[], mode='', values=new Map(), manual=new Map(), result;
  let publicSkills, fetched=false, profiles=new Map(), loadedAt=0;
  const readStorage=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback;}catch{return fallback;}};
  const cell=(row,value,cls)=>{const td=document.createElement('td');td.textContent=value;if(cls)td.className=cls;row.append(td);return td;};
  function clearSchedule(){result=undefined;matchBody.replaceChildren();summary.textContent='';copy.disabled=true;}
  function renderRatings(teams, metric) {
    const saved=['skills','opr'].includes(metric)?savedRatings(metric,readStorage('robocoach.worldSkills',[]),readStorage('robocoach.openscoutTeams',[])):new Map();
    const current=new Map();
    for(const team of teams){
      if(manual.has(team))current.set(team,{value:manual.get(team),source:'Manual'});
      else if(metric==='skills'&&publicSkills?.has(team))current.set(team,{value:publicSkills.get(team),source:'VEX World Skills'});
      else if(metric==='eventOpr'&&RCStats.eventRatings?.has(team))current.set(team,{value:+RCStats.eventRatings.get(team).toFixed(2),source:'Division OPR'});
      else if(profiles.get(team)?.[metric]!=null&&['win','margin','avg'].includes(metric))current.set(team,{value:+profiles.get(team)[metric].toFixed(2),source:'VEX · '+profiles.get(team).record+' W–L–T'});
      else if(saved.has(team))current.set(team,{value:saved.get(team),source:metric==='skills'?'Saved World Skills CSV':'Saved OpenScout OPR'});
    }
    values=current;
    ratingBody.replaceChildren();
    for(const team of teams){
      const row=document.createElement('tr');cell(row,team);
      const td=cell(row,'');const input=document.createElement('input');
      input.type='number';input.step='any';input.placeholder='Unknown';
      input.setAttribute('aria-label',team+' '+form.elements.metric.selectedOptions[0].textContent);
      if(metric==='skills')input.min='0';
      input.value=values.get(team)?.value??'';
      td.append(input);
      const source=cell(row,values.get(team)?.source??'Missing');
      input.onchange=()=>{
        clearSchedule();
        if(input.value!==''&&input.validity.valid&&Number.isFinite(Number(input.value))){
          const value=Number(input.value);manual.set(team,value);values.set(team,{value,source:'Manual'});source.textContent='Manual';
        }else{
          manual.delete(team);values.delete(team);source.textContent='Missing';
        }
      };
      ratingBody.append(row);
    }
  }
  async function fetchSkills(){
    const rows=await RCStats.skills().catch(()=>new Map());
    publicSkills=new Map([...rows].map(([n,t])=>[n,t.score]));
    fetched=publicSkills.size>0;loadedAt=Date.now();
  }
  async function prepare(force=false){
    clearSchedule();
    const teams=parseTeams(form.elements.teams.value);
    const metric=form.elements.metric.value;
    if(metric!==mode){manual=new Map();mode=metric;}
    roster=teams;
    if(metric==='eventOpr'&&!RCStats.eventRatings)throw Error('Open an event in Comp View and choose Build scrims with these OPRs.');
    if(metric==='skills'&&(!fetched||force||Date.now()-loadedAt>60000)){
      status.textContent='Looking up official World Skills scores…';
      await fetchSkills();
    }
    if(['win','margin','avg'].includes(metric)){
      status.textContent='Loading match records…';
      profiles=await RCStats.batch(teams);
    }
    if(metric!==form.elements.metric.value||teams.join()!==parseTeams(form.elements.teams.value).join())throw Error('Roster changed. Reload ratings.');
    renderRatings(roster,mode);
    const found=values.size;
    status.textContent=found+' of '+roster.length+' team ratings available.'
      +(found<roster.length?' Enter missing values, or generate using the median of known ratings.':'')
      +(metric==='skills'&&!publicSkills?.size?' Live Skills lookup was unavailable; saved or manual scores are used.':'');
  }
  async function run(action){
    for(const button of form.querySelectorAll('button'))button.disabled=true;
    try{await action();}catch(error){status.textContent=error.message;}
    finally{for(const button of form.querySelectorAll('button'))button.disabled=false;}
  }
  document.getElementById('scrimLoad').onclick=()=>run(()=>prepare(true));
  form.elements.metric.onchange=()=>{manual=new Map();mode='';clearSchedule();ratingBody.replaceChildren();};
  form.elements.teams.oninput=()=>{clearSchedule();ratingBody.replaceChildren();};
  form.elements.matches.oninput=clearSchedule;
  form.onsubmit=event=>{
    event.preventDefault();
    return run(async()=>{
      await prepare();
      const numeric=new Map([...values].map(([team,entry])=>[team,entry.value]));
      result=generate(roster,Number(form.elements.matches.value),numeric);
      matchBody.replaceChildren();
      const fmt=n=>Number(n.toFixed(1)).toString();
      for(const match of result.matches){
        const row=document.createElement('tr');
        cell(row,match.number);cell(row,match.red[0],'scrim-red');cell(row,match.red[1],'scrim-red');
        cell(row,match.blue[0],'scrim-blue');cell(row,match.blue[1],'scrim-blue');
        cell(row,result.known?fmt(match.redStrength)+' / '+fmt(match.blueStrength):'—');
        cell(row,result.known?fmt(match.gap):'—');
        matchBody.append(row);
      }
      summary.textContent=result.matches.length+' matches · '+result.unique+' unique pairings · '
        +Math.min(...result.played)+'–'+Math.max(...result.played)+' appearances per team';
      copy.disabled=false;
    });
  };
  copy.onclick=async()=>{
    if(!result)return;
    const lines=['Match,Red 1,Red 2,Blue 1,Blue 2',...result.matches.map(m=>[m.number,...m.red,...m.blue].join(','))];
    try{await navigator.clipboard.writeText(lines.join('\n'));status.textContent='Schedule copied.';}
    catch{status.textContent='Clipboard unavailable. Select and copy the schedule table.';}
  };
})();
