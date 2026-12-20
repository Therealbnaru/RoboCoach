const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('assert/strict');
const w=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://therealbnaru.github.io/RoboCoach/',runScripts:'outside-only'}).window;
const $=id=>w.document.getElementById(id), nums=['1A','2B','3C','4D'];
const games=[120,90,0].map((score,i)=>({id:i,name:'Q'+i,matchnum:i,round:2,event:{name:'Test'},alliances:['red','blue'].map((color,j)=>({color,score:j&&score?100:score,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
w.fetch=async url=>Response.json(url.includes('skills?')?nums.map((team,i)=>({team:{team,teamName:'Team '+team},rank:i+1,scores:{score:130-i,driver:100,programming:30-i}})):{data:url.includes('matches')?games:url.includes('events?')?[{id:1,sku:'RE-V5RC-26-4498',divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))});
w.eval(fs.readFileSync('insights.js','utf8')+'\nwindow.stats=RCStats');
w.RCStats=w.stats;
w.eval(fs.readFileSync('scrim.js','utf8'));
(async()=>{
 const p=await w.stats.profile('1A');assert.equal(p.record,'1–1–0');assert.equal(p.margin,5);
 const submit=async id=>$(id).onsubmit({preventDefault(){}});
 $('profileSearch').elements.number.value='1A,2B';await submit('profileSearch');
 assert.equal(w.document.querySelectorAll('.rc-chart').length,2);
 $('eventSearch').elements.event.value='RE-V5RC-26-4498';await submit('eventSearch');assert.match($('compBoard').textContent,/CCWM/);
 const f=$('scrimForm');f.elements.teams.value=nums.join(',');f.elements.matches.value=3;
 for(const metric of ['skills','margin','avg','win']){
 f.elements.metric.value=metric;await submit('scrimForm');assert.equal($('scrimMatches').rows.length,3,$('scrimStatus').textContent);assert.equal(+$('scrimRatings').querySelector('input').value,({skills:130,margin:5,avg:105,win:50})[metric]);}
 $('scoutForm').elements.team.value='1A';$('scoutForm').elements.team.dispatchEvent(new w.Event('input'));await new Promise(r=>setTimeout(r,650));assert.match($('scoutStats').textContent,/130/);
 $('compBoard').querySelector('button').click();await new Promise(r=>setTimeout(r,5));assert.match($('scrimRatings').textContent,/Division OPR/);
 console.log('Profiles, schedule, qualification ratings, four scrim metrics passed')
})()