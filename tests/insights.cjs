const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('assert/strict');
const w=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://therealbnaru.github.io/RoboCoach/',runScripts:'outside-only'}).window;
const $=id=>w.document.getElementById(id), nums=['1A','2B','3C','4D'];
const games=[120,90,0].map((score,i)=>({id:i,name:'Q'+i,matchnum:i,round:2,event:{name:'Test'},alliances:['red','blue'].map((color,j)=>({color,score:j&&score?100:score,teams:nums.slice(j*2,j*2+2).map(name=>({team:{name}}))}))}));
w.fetch=async url=>Response.json(url.includes('calendar?')?{meta:{last_page:1},data:[{name:'St Andrews',sku:'RE-V5RC-26-4498',city:'Bangkok'}]}:url.includes('skills?')?nums.map((team,i)=>({team:{team,teamName:'Team '+team},rank:i+1,scores:{score:130-i,driver:100,programming:30-i}})):{data:url.includes('matches')?games:url.includes('events?')?[{id:1,sku:'RE-V5RC-26-4498',divisions:[{id:1,name:'Test'}]}]:nums.map((number,id)=>({number,id}))});
w.eval(fs.readFileSync('insights.js','utf8')+'\nwindow.stats=RCStats');
w.RCStats=w.stats;
w.eval(fs.readFileSync('scrim.js','utf8'));
(async()=>{
 const p=await w.stats.profile('1A');assert.equal(p.record,'1–1–0');assert.equal(p.margin,5);
 const submit=async id=>$(id).onsubmit({preventDefault(){}});
 $('profileSearch').elements.number.value='1A,2B';await submit('profileSearch');
 assert.equal(w.document.querySelectorAll('.rc-chart').length,2);
 assert.equal($('insights-ratings').hidden,false);
 $('insights-history-tab').click();
 assert.equal($('insights-ratings').hidden,true);
 assert.equal($('insights-history').hidden,false);
 $('insights-overview-tab').click();
 $('eventSearch').elements.event.value='RE-V5RC-26-4498';await submit('eventSearch');assert.match($('compBoard').textContent,/CCWM/);
 const f=$('scrimForm');f.elements.teams.value=nums.join(',');f.elements.matches.value=3;
 for(const metric of ['skills','margin','avg','win']){
 f.elements.metric.value=metric;await submit('scrimForm');assert.equal($('scrimMatches').rows.length,3,$('scrimStatus').textContent);assert.equal(+$('scrimRatings').querySelector('input').value,({skills:130,margin:5,avg:105,win:50})[metric]);}
 $('scoutForm').elements.team.value='1A';$('scoutForm').elements.team.dispatchEvent(new w.Event('input'));await new Promise(r=>setTimeout(r,650));assert.match($('scoutStats').textContent,/130/);
 assert.equal($('compBoard-overview').hidden,false);
 $('compBoard-teams-tab').click();
 const board=$('compBoard');assert.equal(board.querySelectorAll('.event-roster .rc-link').length,4);
 await new Promise(resolve=>setTimeout(resolve,20));
 const roster=board.querySelector('.event-roster'),sortTeams=roster.querySelector('select');
 const scores=()=>Array.from(roster.querySelectorAll('.rank-score b'),b=>Number(b.textContent));
 assert.ok(scores().every(v=>v>0&&v<=100));
 assert.deepEqual(scores(),scores().sort((a,b)=>b-a));
 roster.querySelector('.rank-tools button').click();
 assert.deepEqual(scores(),scores().sort((a,b)=>a-b));
 sortTeams.value='number';sortTeams.onchange();
 assert.deepEqual(Array.from(roster.querySelectorAll('.rc-link'),b=>b.textContent),nums);
 $('compBoard-schedule-tab').click();
 const filter=board.querySelector('[aria-label="Match status"]');filter.selectedIndex=2;filter.dispatchEvent(new w.Event('change'));assert.equal(filter.closest('section').querySelectorAll('tbody tr').length,1);
 const schedule=filter.closest('section'),teams=schedule.querySelector('input'),mode=schedule.querySelector('[aria-label="Team matching"]');
 const clearTeams=schedule.querySelector('.schedule-filter > button');
 teams.value='1a, 3';teams.dispatchEvent(new w.Event('input'));
 assert.equal($('rc-options').querySelector('strong').textContent,'3C');
 teams.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter'}));
 assert.equal(teams.value,'');assert.equal(schedule.querySelectorAll('mark').length,2);
 $('compBoard-ratings-tab').click();assert.equal($('compBoard-schedule').hidden,true);
 $('compBoard-schedule-tab').click();assert.equal(schedule.querySelectorAll('mark').length,2);
 schedule.querySelector('[aria-label="Remove 1A"]').click();
 assert.equal(schedule.querySelectorAll('mark').length,1);
 teams.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Backspace'}));
 assert.equal(schedule.querySelectorAll('.schedule-chip').length,0);
 teams.value='1a;3C 1A';teams.dispatchEvent(new w.Event('input'));
 assert.equal(schedule.querySelectorAll('.schedule-chip').length,2);
 mode.value='all';mode.onchange();assert.equal(schedule.querySelectorAll('tbody tr').length,1);
 clearTeams.click();assert.equal(teams.value,'');assert.equal(filter.selectedIndex,2);
 board.querySelector('.rc-star').click();assert.match(w.localStorage.getItem('rc.events'),/4498/);
 const sort=board.querySelector('[aria-label="Sort division standings"]');sort.value='OPR';sort.dispatchEvent(new w.Event('change'));assert.equal(board.querySelectorAll('details .rc-link').length,4);
 board.querySelector('details>button').click();await new Promise(r=>setTimeout(r,5));assert.match($('scrimRatings').textContent,/Division OPR/);
 const tick=()=>new Promise(resolve=>setTimeout(resolve,20));
 const search=async(input,value)=>{input.value=value;input.dispatchEvent(new w.Event('input'));await tick();assert.ok($('rc-options').children.length);for(const key of ['ArrowDown','Enter'])input.dispatchEvent(new w.KeyboardEvent('keydown',{key}));await tick()};
 for(const el of [$('eventSearch').elements.event,$('newScoutEvent')]){await search(el,'bangkok');assert.equal(el.value,'RE-V5RC-26-4498')}
 const q=$('profileSearch').elements.number;await search(q,'1A, Team 2B');assert.equal(q.value,'1A, 2B');
 w.document.querySelector('[data-fav]').click();assert.match($('shortlist').textContent,/1A/);
 $('profileSearch').reset();await tick();const buttons=w.document.querySelectorAll('[data-compare]');buttons[0].click();buttons[1].click();assert.equal(q.value,'1A, 2B');$('compareNow').click();await tick();assert.equal(w.document.querySelectorAll('.rc-chart').length,2);
 $('allEvents').click();await tick();assert.equal(w.document.querySelectorAll('.rc-event').length,1);
 $('eventModes').children[2].click();await tick();assert.match($('eventList').textContent,/Bangkok/);
 $('eventList').querySelector('.rc-open').click();await tick();assert.match($('compBoard').textContent,/High score/);
 console.log('Events directory, favorites, rankings and schedule filters passed');
 console.log('Autocomplete, saved teams and comparison selection passed');
 console.log('Profiles, schedule, qualification ratings, four scrim metrics passed')
})()