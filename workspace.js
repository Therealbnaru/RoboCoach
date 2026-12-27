(()=>{
 const $=id=>document.getElementById(id);
 const scrimTabs=RCSections($('scrim'),'Scrim sections',[
  ['overview','Match setup'],['ratings','Team ratings'],['schedule','Match schedule']
 ]);
 scrimTabs.overview.append(document.querySelector('#scrim .setup-grid'));
 for(const [key,id,help] of [['ratings','ratingBlock','Load ratings in Match setup to edit team strengths.'],['schedule','scheduleBlock','Generate matches in Match setup to see the schedule.']]){
  const hint=document.createElement('p');hint.textContent=help;hint.className='hint';
  scrimTabs[key].append($(id),hint);
 }
 const ratingAction=document.createElement('button');
 ratingAction.textContent='Generate matches';ratingAction.type='button';
 ratingAction.onclick=()=>$('scrimForm').requestSubmit();
 $('ratingBlock').append(ratingAction);
 scrimTabs.deck.before($('scrimStatus'));
 const profileTabs=RCSections($('profileWorkspace'),'Profile sections',[['overview','Robot profile'],['routes','Field routes']]);
 profileTabs.overview.append($('profileForm'));
 const save=document.createElement('button');save.type='button';save.textContent='Save profile';
 save.onclick=()=>{profileTabs.select('overview');$('profileForm').requestSubmit()};
 profileTabs.routes.append(save);
 const form=$('scrimForm'),roster=form.elements.teams;
 function preview(){
  const teams=[...new Set(roster.value.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
  const games=form.elements.matches.valueAsNumber,valid=form.elements.matches.checkValidity();
  $('gameCount').textContent=valid?games:'—';
  $('rosterCount').textContent=teams.length+' / 80 teams';
  $('rosterTags').replaceChildren();
  for(const n of teams){
   const chip=document.createElement('button');
   chip.textContent=n+'  ×';chip.setAttribute('aria-label','Remove '+n);
   chip.onclick=()=>{
    roster.value=teams.filter(x=>x!==n).join(', ');
    roster.dispatchEvent(new Event('input',{bubbles:true}));roster.focus();
   };
   $('rosterTags').append(chip);
  }
  const count=teams.length;
  const avg=games*4/count;
  $('gameRange').textContent=!valid||count<4||count>80?'—':Number.isInteger(avg)?avg:Math.floor(avg)+'–'+Math.ceil(avg);
  $('rosterHint').textContent=count<4?'Add '+(4-count)+' more team'+(count===3?'':'s')+' to make two alliances.':count>80?'Use up to 80 teams.':games*4<count?'Increase the match count to give everyone a turn.':'Each match pairs two red teams against two blue teams.';
 }
 function tables(){
  $('ratingBlock').hidden=!$('scrimRatings').children.length;
  $('scheduleBlock').hidden=!$('scrimMatches').children.length;
 }
 const watch=new MutationObserver(changes=>{
  tables();preview();
  if(changes.some(c=>c.target===$('scrimMatches'))&&!$('scheduleBlock').hidden)scrimTabs.select('schedule');
  else if(changes.some(c=>c.target===$('scrimRatings'))&&!$('ratingBlock').hidden)scrimTabs.select('ratings');
 });
 $('useSaved').addEventListener('click',()=>scrimTabs.select('overview'));
 form.addEventListener('invalid',()=>scrimTabs.select('overview'),true);
 for(const id of ['scrimMatches','scrimRatings'])watch.observe($(id),{childList:true});
 form.addEventListener('input',preview);form.addEventListener('change',preview);
 $('scrimView').addEventListener('click',preview);
 preview();tables();
 const profile=$('profileForm');
 function identity(){
  const team=profile.elements.team.value.trim().toUpperCase(),name=profile.elements.teamName.value.trim();
  $('robotName').textContent=[team,name].filter(Boolean).join('  ·  ')||'Team details';
 }
 profile.addEventListener('input',identity);$('profileView').addEventListener('click',identity);identity();
 const feedback=document.createElement('span');
 feedback.id='scoutFeedback';feedback.setAttribute('role','status');
 $('saveScout').parentNode.append(feedback);
 new MutationObserver(()=>{feedback.textContent=$('scoutStatus').textContent}).observe($('scoutStatus'),{childList:true});
 const workspace=$('scoutWorkspace');
 function mode(name){
  workspace.dataset.mode=name;
  for(const b of $('scoutModes').children)b.setAttribute('aria-pressed',String(b.dataset.mode===name));
 }
 for(const b of $('scoutModes').children)b.onclick=()=>mode(b.dataset.mode);
 $('scoutRows').addEventListener('click',e=>{if(e.target.closest('button')?.textContent.trim()==='Edit entry')mode('entry')},true);
 $('scoutView').addEventListener('click',()=>mode('entry'));
 $('scoutPlanner').addEventListener('click',e=>{if(e.target.closest('#backEntry'))mode('entry')});
 const back=document.createElement('button');back.id='backEntry';back.textContent='Back to observation';$('scoutPlanner').append(back);
})();