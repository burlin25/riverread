import { MISTAKES_KEY, parseMistakes, addMistake, compareAttempt } from './mistakes.mjs';
import {simulate,handCategory} from './engine.js';
import {explainEquity} from './explanation.js';
const $ = id => document.getElementById(id);
const suits = ['♠','♥','♦','♣'];
const ranks = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
function cardMarkup(id,index=0) {
  const rank=id%13+2, suit=Math.floor(id/13), symbol=suits[suit];
  const code=(rank===10?'0':ranks[rank-2])+['S','H','D','C'][suit];
  return `<div class="card dealing ${suit===1||suit===2?'red':''}" style="--delay:${index*70}ms" role="img" aria-label="${ranks[rank-2]} of ${['spades','hearts','diamonds','clubs'][suit]}"><div class="card-inner"><div class="card-front"><img class="card-art" src="cards/${code}.png" alt="" draggable="false" width="226" height="314"></div><div class="card-back"></div></div></div>`;
}
let hero=[12,11],board=[10,5,26],opponents=1,dealId=0,round=1,phase='guess',result=null,pending=null,worker=null;
let timerSetting=0,timerInterval=null,timerDeadline=0,timerRemaining=0;
let reviewSettings=null;
let activeReview=null,mistakes=[],storageUnavailable=false;
try { mistakes=parseMistakes(localStorage.getItem(MISTAKES_KEY)); localStorage.setItem(MISTAKES_KEY,JSON.stringify({version:1,hands:mistakes})); } catch { storageUnavailable=true; }
let stats={count:0,totalError:0,streak:0,history:[]};
try{const saved=JSON.parse(localStorage.getItem('felt-practice-v1'));if(saved&&Number.isInteger(saved.count)&&saved.count>=0&&Number.isFinite(saved.totalError)&&saved.totalError>=0&&Number.isInteger(saved.streak)&&saved.streak>=0&&Array.isArray(saved.history)&&saved.history.every(x=>x&&Number.isFinite(x.error)&&x.error>=0&&Number.isFinite(x.guess)&&Number.isFinite(x.equity)))stats=saved;}catch{}
try{const saved=Number(localStorage.getItem('riverread-timer'));if([0,5,10,30].includes(saved))timerSetting=saved;}catch{}
const timers=[];
const later=(fn,ms)=>timers.push(setTimeout(fn,ms));
function stopTimer(hide=true){if(timerInterval)clearInterval(timerInterval);timerInterval=null;timerDeadline=0;timerRemaining=0;if(hide)$('timer-pill').hidden=true;$('timer-pill').classList.remove('urgent');}
function updateTimer(){
  if(!timerDeadline||phase!=='guess')return;
  const seconds=Math.max(0,Math.ceil((timerDeadline-Date.now())/1000));
  $('timer-display').textContent=seconds;$('timer-pill').classList.toggle('urgent',seconds<=5);
  if(seconds===0){stopTimer(false);$('timer-pill').classList.add('urgent');reveal(Number($('estimate-number').value),{timedOut:true});}
}
function startTimer(duration=timerSetting){
  stopTimer();if(activeReview||!duration||phase!=='guess')return;
  $('timer-pill').hidden=false;timerDeadline=Date.now()+duration*1000;updateTimer();timerInterval=setInterval(updateTimer,200);
}
function pauseTimer(){if(!timerDeadline)return;timerRemaining=Math.max(0,timerDeadline-Date.now());if(timerInterval)clearInterval(timerInterval);timerInterval=null;timerDeadline=0;}
function resumeTimer(){if(!timerRemaining||phase!=='guess')return;const remaining=timerRemaining;timerRemaining=0;timerDeadline=Date.now()+remaining;updateTimer();timerInterval=setInterval(updateTimer,200);}
function setEstimate(value){const n=Math.min(100,Math.max(0,Math.round(Number(value)||0)));$('estimate-number').value=n;$('estimate-slider').value=n;$('estimate-slider').style.background=`linear-gradient(to right,var(--lime) ${n}%,#3b493c ${n}%)`;document.querySelectorAll('[data-estimate]').forEach(b=>b.classList.toggle('selected',Number(b.dataset.estimate)===n));return n;}
function renderStats(){
  $('hands-stat').textContent=stats.count;
  $('accuracy-stat').textContent=stats.count?`${(stats.totalError/stats.count).toFixed(1)} pp`:'—';
  $('streak-stat').textContent=stats.streak;
  $('history').innerHTML=stats.history.length?stats.history.slice(-8).map(h=>`<span class="history-item ${h.error>5?'miss':''}" title="Estimate ${h.guess}%; equity ${h.equity.toFixed(1)}%; error ${h.error.toFixed(1)} percentage points">${h.error<=5?'✓':Math.round(h.error)}</span>`).join(''):'<span class="history-empty">Your first read starts here.</span>';
}
function renderMistakes(){
  $('storage-warning').hidden=!storageUnavailable;
  $('review-count').textContent=mistakes.length;
  $('mistake-list').replaceChildren();
  $('review-empty').hidden=mistakes.length>0;
  mistakes.slice().reverse().forEach((hand,index)=>{
    const button=document.createElement('button');
    button.className='mistake-choice';
    const cards=hand.hero.map(c=>ranks[c%13]+suits[Math.floor(c/13)]).join(' ');
    button.textContent=`${cards} · ${['','','','Flop','Turn','River'][hand.board.length]} · ${hand.opponents} opponent${hand.opponents===1?'':'s'}`;
    button.setAttribute('aria-label',`Review missed hand ${index+1}: ${button.textContent}`);
    button.addEventListener('click',()=>startReview(hand));
    $('mistake-list').append(button);
  });
}
function startReview(hand){
  if(!activeReview)reviewSettings={street:$('street').value,opponents:$('opponent-count').value};
  $('street').value=String(hand.board.length);$('opponent-count').value=String(hand.opponents);
  dealId++;worker?.terminate();worker=null;activeReview=hand;phase='guess';
  hero=[...hand.hero];board=[...hand.board];opponents=hand.opponents;
  result=structuredClone(hand.result);pending=Promise.resolve(result);
  renderDeal();$('estimate-number').focus({preventScroll:true});
  $('table-panel').scrollIntoView({behavior:'smooth',block:'start'});
}
function renderMode(){
  const reviewing=!!activeReview;
  $('mode-label').textContent=reviewing?'Mistake review':'Practice mode';
  $('review-banner').hidden=!reviewing;
  $('review-library').hidden=reviewing;
  $('session-history').hidden=reviewing;
  for(const id of ['street','opponent-count','timer-select'])$(id).disabled=reviewing;
  $('shuffle').textContent=reviewing?'Return to practice':'New hand';
  $('reveal').textContent=reviewing?'Check my retry':'Reveal my equity';
}
function describe(){
  const category=handCategory([...hero,...board]);
  $('hand-description').textContent=category;
  if(phase==='guess')$('learning-copy').textContent='A strong starting hand is only part of the story. The board and number of opponents change your equity.';
  return category;
}
function renderDeal(){
  renderMode();
  timers.forEach(clearTimeout);timers.length=0;
  $('learning-note').classList.remove('revealed');
  $('hero-cards').innerHTML=hero.map((c,i)=>cardMarkup(c,i+board.length)).join('');
  $('board').innerHTML=board.map(cardMarkup).join('')+(board.length<4?'<div class="slot empty">TURN</div>':'')+(board.length<5?'<div class="slot empty">RIVER</div>':'');
  $('board-label').textContent=['','','','THE FLOP','THE TURN','THE RIVER'][board.length];
  $('hand-number').textContent=activeReview?'RETRY':`HAND ${String(round).padStart(2,'0')}`;
  $('opponents').innerHTML=Array.from({length:opponents},(_,i)=>`<div class="opponent"><div class="mini-cards"><div class="mini-back"></div><div class="mini-back"></div></div><span>OPPONENT ${i+1}</span><small>Random hand</small></div>`).join('');
  $('opponent-copy').textContent=opponents===1?'one random hand':`${opponents} random hands`;
  $('guess-view').hidden=false;$('result-view').hidden=true;$('result-view').innerHTML='';
  $('table-note').textContent='What’s your share of the pot?';setEstimate(50);describe();
  document.querySelectorAll('.card').forEach((c,i)=>later(()=>c.classList.add('face-up'),180+i*90));
  startTimer();
}
function compute(){
  worker?.terminate();worker=null;result=null;const id=dealId;
  pending=new Promise(resolve=>{
    const fallback=()=>later(()=>{if(id!==dealId)return;try{result=simulate(hero,board,opponents);resolve(result)}catch{resolve(null)}},30);
    try{worker=new Worker(new URL('./equity-worker.js',import.meta.url),{type:'module'});worker.onmessage=({data})=>{if(data.id!==dealId)return;if(data.error){fallback();return}result=data.result;resolve(result);worker?.terminate();worker=null;};worker.onerror=()=>{worker?.terminate();worker=null;fallback();};worker.postMessage({id,hero,board,opponents});}catch{fallback()}
  });
}
function newHand(){
  if(reviewSettings){$('street').value=reviewSettings.street;$('opponent-count').value=reviewSettings.opponents;reviewSettings=null;}
  activeReview=null;
  dealId++;round++;phase='guess';opponents=Number($('opponent-count').value);
  const deck=Array.from({length:52},(_,i)=>i);
  for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
  hero=deck.slice(0,2);board=deck.slice(2,2+Number($('street').value));
  renderDeal();compute();
  return readState();
}
async function reveal(estimate,{timedOut=false}={}){
  if(phase!=='guess')throw new Error('This hand has already been submitted. Deal a new hand to try again.');
  if(!Number.isFinite(estimate)||estimate<0||estimate>100)throw new Error('Enter a percentage between 0 and 100.');
  const guess=setEstimate(estimate),id=dealId;phase='loading';stopTimer();
  $('guess-view').hidden=true;$('result-view').hidden=false;
  $('result-view').innerHTML='<div class="result-loading"><span class="spinner"></span>Reading every possibility…</div>';
  const r=result||await pending;if(id!==dealId)return {cancelled:true};
  if(!r){phase='guess';$('guess-view').hidden=false;$('result-view').innerHTML='<p>Couldn’t calculate this hand. Please try a new hand.</p>';startTimer();return {error:'Calculation unavailable'};}
  phase='result';const error=Math.abs(guess-r.equity),onTarget=error<=5;
  if(!activeReview){
    stats.count++;stats.totalError+=error;stats.streak=onTarget?stats.streak+1:0;
    stats.history.push({guess,equity:r.equity,error});stats.history=stats.history.slice(-8);
    mistakes=addMistake(mistakes,{hero,board,opponents,guess,result:r});
    try{
      localStorage.setItem('felt-practice-v1',JSON.stringify(stats));
      localStorage.setItem(MISTAKES_KEY,JSON.stringify({version:1,hands:mistakes}));
    }catch{storageUnavailable=true;}
    renderStats();renderMistakes();
  }
  const verdict=error<=2?'Beautiful read. Right on the money.':onTarget?'Nicely read. You’re on target.':error<=12?'Close. Keep tuning your intuition.':'A useful surprise. That’s how you learn.';
  const why=explainEquity(hero,board,opponents,r);
  $('result-view').innerHTML=`${timedOut?`<div class="timeout-note"><span>TIME</span>Your ${guess}% read was submitted.</div>`:''}<div class="result-label">YOUR EQUITY</div><div class="result-equity">${r.equity.toFixed(1)}<span>%</span></div><div class="result-verdict ${onTarget?'':'off'}">${verdict}</div><div class="result-comparison"><span>Your read <strong>${guess}%</strong></span><span>Off by <strong>${error.toFixed(1)} pp</strong></span></div><div class="result-bar" aria-hidden="true"><span style="width:${r.win}%"></span><span style="width:${r.tie}%"></span></div><div class="result-breakdown"><span><b>${r.win.toFixed(1)}%</b>Win outright</span><span><b>${r.tie.toFixed(1)}%</b>Tie for best</span><span><b>${r.loss.toFixed(1)}%</b>Lose</span></div><section class="draw-snapshot"><div class="draw-heading"><span>DRAW STRENGTH</span><b>${why.draw.rating}</b></div><strong>${why.draw.name}</strong><p>${why.draw.outs?`${why.draw.outs} outs · ${why.draw.chanceLabel}`:why.draw.chanceLabel}</p><small>Outs improve your hand; they do not guarantee a win.</small></section><button class="primary-button" id="next-hand">Deal the next hand <span>↵</span></button><p class="simulation-note">20,000 simulated deals · Approximate equity</p>`;
  if(activeReview){
    const {originalError,newError}=compareAttempt(activeReview,guess);
    const comparison=document.createElement('section');comparison.className='review-comparison';
    comparison.innerHTML=`<h3>Your second read</h3><p>Original: <strong>${activeReview.guess}%</strong> · ${originalError.toFixed(1)} pp off</p><p>Retry: <strong>${guess}%</strong> · ${newError.toFixed(1)} pp off</p><p>${Math.abs(originalError-newError)<0.05?'Same accuracy this time.':newError<originalError?`${(originalError-newError).toFixed(1)} pp closer this time.`:`${(newError-originalError).toFixed(1)} pp farther away this time.`}</p><small>Compared with the same saved simulation. Practice totals and streak are unchanged.</small>`;
    $('result-view').prepend(comparison);
    $('next-hand').textContent='Return to practice';
    $('result-view').querySelector('.simulation-note').textContent=`Saved result · ${r.iterations.toLocaleString()} simulated deals · Approximate equity`;
  }
  $('next-hand').addEventListener('click',newHand);$('next-hand').focus({preventScroll:true});
  $('table-note').textContent=onTarget?'Good read. Your intuition is getting sharper.':'A new perspective for your next hand.';
  describe();
  $('learning-note').classList.add('revealed');
  $('learning-copy').innerHTML=`<div class="breakdown-wide"><div class="breakdown-header"><span>WHY ${r.equity.toFixed(1)}%?</span><strong>${why.made}</strong><p>${why.lead}</p></div><div class="breakdown-grid"><article class="breakdown-card draw-card"><span class="reason-icon">↗</span><div><small>DRAW STRENGTH · ${why.draw.rating.toUpperCase()}</small><strong>${why.draw.name}</strong><p>${why.draw.outs?`${why.draw.outs} outs give you a ${why.draw.chanceLabel.toLowerCase()}. `:''}${why.draw.detail}</p></div></article><article class="breakdown-card"><span class="reason-icon">＋</span><div><strong>Ways to improve</strong><p>${why.improve}</p></div></article><article class="breakdown-card"><span class="reason-icon">◇</span><div><strong>What can beat you</strong><p>${why.threat}</p></div></article><article class="breakdown-card"><span class="reason-icon">◎</span><div><strong>Opponent pressure</strong><p>${why.field}</p></div></article><article class="breakdown-card breakdown-math"><span class="reason-icon">∑</span><div><strong>How the math landed here</strong><p>${why.simulation}</p></div></article></div></div>`;
  return {guess,error,...r};
}
function readState(){return {hero:hero.map(c=>ranks[c%13]+suits[Math.floor(c/13)]),board:board.map(c=>ranks[c%13]+suits[Math.floor(c/13)]),opponents,phase,mode:activeReview?'review':'practice',estimate:Number($('estimate-number').value),...(phase==='result'?{result}:{}),handsPlayed:stats.count};}
$('estimate-slider').addEventListener('input',e=>setEstimate(e.target.value));
$('estimate-number').addEventListener('input',e=>{if(e.target.value!=='')setEstimate(e.target.value)});
$('estimate-number').addEventListener('blur',e=>setEstimate(e.target.value));
document.querySelectorAll('[data-estimate]').forEach(b=>b.addEventListener('click',()=>setEstimate(b.dataset.estimate)));
$('reveal').addEventListener('click',()=>reveal(Number($('estimate-number').value)));
$('shuffle').addEventListener('click',newHand);
$('street').addEventListener('change',newHand);$('opponent-count').addEventListener('change',newHand);
$('timer-select').value=String(timerSetting);
$('timer-select').addEventListener('change',e=>{timerSetting=Number(e.target.value);try{localStorage.setItem('riverread-timer',String(timerSetting));}catch{}startTimer();});
$('help-button').addEventListener('click',()=>{pauseTimer();$('help-dialog').showModal();});
for(const id of ['close-help','start-practice'])$(id).addEventListener('click',()=>$('help-dialog').close());
$('help-dialog').addEventListener('close',resumeTimer);
$('help-dialog').addEventListener('click',e=>{if(e.target===$('help-dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&!$('help-dialog').open&&!['BUTTON','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();if(phase==='guess')reveal(Number($('estimate-number').value));else if(phase==='result')newHand();}});
renderStats();renderMistakes();renderDeal();compute();
const context=document.modelContext;
if(context?.registerTool){const lifecycle=new AbortController();window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});for(const tool of [
  {name:'read_poker_practice',description:'Read the visible hand, board, opponent count and practice status. Equity is returned only after the user submits an estimate.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true},execute:()=>readState()},
  {name:'submit_equity_estimate',description:'Submit an equity estimate for the current hand, reveal calculated equity and update practice scoring.',inputSchema:{type:'object',properties:{percentage:{type:'number',minimum:0,maximum:100}},required:['percentage'],additionalProperties:false},annotations:{readOnlyHint:false},execute:input=>{if(!input||typeof input.percentage!=='number'||!Number.isFinite(input.percentage)||input.percentage<0||input.percentage>100)throw new Error('percentage must be between 0 and 100');return reveal(input.percentage)}},
  {name:'deal_practice_hand',description:'Deal a new practice hand using the current street and opponent settings.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:false},execute:()=>newHand()}
]){try{Promise.resolve(context.registerTool(tool,{signal:lifecycle.signal})).catch(()=>{});}catch{}}}
