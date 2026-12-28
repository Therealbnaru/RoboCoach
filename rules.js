// Original quick references to V5RC Override v2.2. Each entry opens its official chapter.
(()=>{
 const topics=[
  ['Scoring','game',[
   ['SC1','When points count','Referees assess the final field after the match. Wait for scoring before retrieving your robot.'],
   ['SC2','Placement in a goal','Check the placement criteria before counting visible pin halves. An object near a goal does not automatically qualify.'],
   ['SC3','Pins and cups','Count each visible half of a placed pin separately. Nesting inside a goal or the opaque part of a cup can hide a half.'],
   ['SC4','Toggle control','A toggle must rest fully against its mounts with no robot touching it. An unset toggle is neutral.'],
   ['SC5','Yellow pin ownership','For a quadrant goal, check the toggle. For the midfield goal, compare how many robots each alliance has in midfield at the finish. A tie leaves those yellow halves unowned.'],
   ['SC6','Ending in midfield','Check whether any part of the robot extends into the defined midfield volume at the end.'],
   ['SC7','Autonomous bonus','The bonus is 12 points for a win or 6 each for a tie. A violation gives the bonus to the other alliance. If both violate, neither gets it.'],
   ['SC8','Autonomous win point (AWP)','Standard events require 6 scored halves and at least 2 goals with 2 or more each. Direct Worlds qualifiers, including Signature Events, require 7 halves and 3 such goals. Exclude opposing-side quadrants. Both robots must finish auto clear of the perimeter, with no alliance violations. Check for Worlds updates.']
  ]],
  ['Match play','game',[
   ['SG1','Starting position','Check the starting setup before the referee signals ready, including robot placement and preload.'],
   ['SG2','Horizontal expansion','Keep the robot inside a 24 × 24 inch horizontal footprint throughout the match, including while mechanisms swing outward.'],
   ['SG3','Height limit','Vertical expansion after the start is limited to 50 inches.'],
   ['SG4','Objects leaving the field','Keep pins and cups on the field. Check the rule for how referees handle removals.'],
   ['SG5','Preload','Each robot gets one pin as a preload. Check color and placement before starting.'],
   ['SG8','Autonomous line and midfield','Interactions near the line during auto carry special risks. Check the contact examples before planning a contested route.'],
   ['SG9','Protected alliance goals','Check the goal protections before attempting to remove objects or defend near an opposing goal.'],
   ['SG12','Endgame','Some restrictions change in the final part of a match. Check the endgame exceptions before planning defense.'],
   ['SG13','Load zones','Driver control includes protections for load zones. Review the boundaries before approaching an opponent’s loading area.'],
   ['GG4','Reaching onto the field','Keep hands outside the field unless a specific rule permits an interaction.'],
   ['S5','Safety glasses','Check eye protection requirements for everyone at the field.']
  ]],
  ['Robot Skills','skills',[
   ['RSC1','Which rules apply','Start with the standard rules, then apply the Skills exceptions.'],
   ['RSC2','Driving and autonomous runs','Check Skills-specific match procedures before starting a driving or autonomous coding attempt.'],
   ['RSC3','Skills scoring','Red and blue halves score in matching quadrants or midfield. Yellow halves need a matching quadrant toggle or, for the midfield goal, a robot finishing in midfield.'],
   ['RSC4','Skills field reset','Use the Skills setup diagram to check object locations before each run.'],
   ['RSC5','Stop time','An early finish can count toward a tiebreaker. Agree on the stop signal with the referee before starting.']
  ]],
  ['Robot & inspection','robot',[
   ['R1','One robot per team','Check subsystem definitions before swapping assemblies between configurations.'],
   ['R2','Inspection','Pass inspection before competing. Check whether later modifications require reinspection.'],
   ['R3','Starting size','The robot must fit inside an 18 × 18 × 18 inch volume at the start.'],
   ['R4','License plates','Display the registered team number and check the alliance color before each match.'],
   ['R7','Power access','Keep the power button or battery connection accessible.'],
   ['R8','Firmware','Check the required VEXos version before inspection.'],
   ['R9','Competition template','Use competition control in your program. Test autonomous, driver control and disable transitions.'],
   ['R10','Motor power budget','Count all installed motors toward the 88 W total, including unplugged motors.'],
   ['R11','Drivetrain power','Subsystem 2 has a separate 55 W limit. Check R1 to identify which motors count.'],
   ['R14','Radio mounting','Keep metal clear of the V5 radio symbol for a better connection.'],
   ['R15','Controllers','Use at most two controllers per robot.'],
   ['R20','Custom smart cables','Check the cable construction requirements before making your own V5 cables.'],
   ['R24','Custom plastic','Check permitted material and quantity before cutting plastic parts.'],
   ['R25','Pneumatics','Check the air system limits and permitted components before inspection.']
  ]],
  ['Tournament','event',[
   ['T3','Appealing a call','Drive team members should raise a question with the Head Referee immediately. Check the appeal procedure before leaving the field.'],
   ['T12','Qualification rankings','Use the qualification ranking criteria to compare teams before alliance selection.'],
   ['T13','Qualification tiebreakers','Check the official order of tiebreakers when teams have equal ranking points.'],
   ['T15','Alliance selection','Send a student representative to alliance selection.'],
   ['T18','Elimination format','Check which bracket rounds use a single match and which use a series.'],
   ['T19','Elimination ties','Check the tie procedure before assuming the next match will be a replay.'],
   ['T20','Skills attempts','Teams get three driving and three autonomous coding attempts. Check the queue and closing time early.'],
   ['T22','Event Skills ranking','Combine the best driving and autonomous coding scores. Use the event tiebreakers for equal totals.'],
   ['T23','World Skills ranking','Check the season ranking criteria separately from event standings.']
  ]]
 ];
 const query=document.getElementById('ruleQuery'),list=document.getElementById('ruleList');
 const groups=document.getElementById('ruleGroups'),count=document.getElementById('ruleCount');
 let selected='All rules';
 const normalize=s=>s.toLowerCase().replace(/[<>]/g,'').trim();
 function draw(){
  const words=normalize(query.value).split(/\s+/);
  for(const button of groups.children)button.setAttribute('aria-pressed',String(button.textContent===selected));
  list.replaceChildren();
  for(const [group,path,entries] of topics){
   if(selected!=='All rules'&&selected!==group)continue;
   for(const [code,title,body] of entries){
    const text=normalize([group,code,title,body].join(' '));
    if(!words.every(w=>/^[a-z]+\d+$/.test(w)?code.toLowerCase()===w:text.includes(w)))continue;
    const d=document.createElement('details');
    d.innerHTML='<summary><b></b><span></span></summary><p></p><a target="_blank" rel="noopener">Official chapter ↗</a>';
    d.querySelector('b').textContent=code;
    d.querySelector('span').textContent=title;
    d.querySelector('p').textContent=body;
    d.querySelector('a').href='https://manuals.vex.com/v5/override/v2.2/'+path+'/#:~:text='+encodeURIComponent('<'+code+'>');
    list.append(d);
   }
  }
  const n=list.childElementCount;
  count.textContent=n?n+' '+(n===1?'rule':'rules')+' · '+selected:'No matching summaries. Try another term or check the game manual.';
  if(n===1)list.firstChild.open=true;
 }
 for(const label of [selected,...topics.map(t=>t[0])]){
  const button=document.createElement('button');button.type='button';button.textContent=label;
  button.onclick=()=>{selected=label;draw()};
  groups.append(button);
 }
 query.oninput=draw;draw();
})();
