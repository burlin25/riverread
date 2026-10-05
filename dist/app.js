import {simulate,handCategory} from './engine.js';
const $ = id => document.getElementById(id);
const suits = ['♠','♥','♦','♣'];
const ranks = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
function cardMarkup(id,index=0) {
  const rank=id%13+2, suit=Math.floor(id/13), symbol=suits[suit];
  const code=(rank===10?'0':ranks[rank-2])+['S','H','D','C'][suit];
  return `<div class="card dealing ${suit===1||suit===2?'red':''}" style="--delay:${index*70}ms" role="img" aria-label="${ranks[rank-2]} of ${['spades','hearts','diamonds','clubs'][suit]}"><div class="card-inner"><div class="card-front"><img class="card-art" src="cards/${code}.png" alt="" draggable="false" width="226" height="314"></div><div class="card-back"></div></div></div>`;
}
let hero=[12,11],board=[10,5,26],opponents=1,dealId=0,round=1,phase='guess',result=null,pending=null,worker=null;
let stats={count:0,totalError:0,streak:0,history:[]};
try{const saved=JSON.parse(localStorage.getItem('felt-practice-v1'));if(saved&&Number.isInteger(saved.count)&&saved.count>=0&&Number.isFinite(saved.totalError)&&saved.totalError>=0&&Number.isInteger(saved.streak)&&saved.streak>=0&&Array.isArray(saved.history)&&saved.history.every(x=>Number.isFinite(x.error)&&x.error>=0&&Number.isFinite(x.guess)&&Number.isFinite(x.equity)))stats=saved;}catch{}
const timers=[];
const later=(fn,ms)=>timers.push(setTimeout(fn,ms));
function setEstimate(value){const n=Math.min(100,Math.max(0,Math.round(Number(value)||0)));$('estimate-number').value=n;$('estimate-slider').value=n;$('estimate-slider').style.background=`linear-gradient(to right,var(--lime) ${n}%,#3b493c ${n}%)`;document.querySelectorAll('[data-estimate]').forEach(b=>b.classList.toggle('selected',Number(b.dataset.estimate)===n));return n;}
function renderStats(){
  $('hands-stat').textContent=stats.count;
  $('accuracy-stat').textContent=stats.count?`${(stats.totalError/stats.count).toFixed(1)} pp`:'—';
  $('streak-stat').textContent=stats.streak;
  $('history').innerHTML=stats.history.length?stats.history.slice(-8).map(h=>`<span class="history-item ${h.error>5?'miss':''}" title="Estimate ${h.guess}%; equity ${h.equity.toFixed(1)}%; error ${h.error.toFixed(1)} percentage points">${h.error<=5?'✓':Math.round(h.error)}</span>`).join(''):'<span class="history-empty">Your first read starts here.</span>';
}
function describe(){
  const category=handCategory([...hero,...board]);
  $('hand-description').textContent=category;
  if(phase==='guess')$('learning-copy').textContent='A strong starting hand is only part of the story. The board and number of opponents change your equity.';
  return category;
}
function renderDeal(){
  timers.forEach(clearTimeout);timers.length=0;
  $('hero-cards').innerHTML=hero.map((c,i)=>cardMarkup(c,i+board.length)).join('');
  $('board').innerHTML=board.map(cardMarkup).join('')+(board.length<4?'<div class="slot empty">TURN</div>':'')+(board.length<5?'<div class="slot empty">RIVER</div>':'');
  $('board-label').textContent=['','','','THE FLOP','THE TURN','THE RIVER'][board.length];
  $('hand-number').textContent=`HAND ${String(round).padStart(2,'0')}`;
  $('opponents').innerHTML=Array.from({length:opponents},(_,i)=>`<div class="opponent"><div class="mini-cards"><div class="mini-back"></div><div class="mini-back"></div></div><span>OPPONENT ${i+1}</span><small>Random hand</small></div>`).join('');
  $('opponent-copy').textContent=opponents===1?'one random hand':`${opponents} random hands`;
  $('guess-view').hidden=false;$('result-view').hidden=true;$('result-view').innerHTML='';
  $('table-note').textContent='What’s your share of the pot?';setEstimate(50);describe();
  document.querySelectorAll('.card').forEach((c,i)=>later(()=>c.classList.add('face-up'),180+i*90));
}
function compute(){
  worker?.terminate();worker=null;result=null;const id=dealId;
  pending=new Promise(resolve=>{
    const fallback=()=>later(()=>{if(id!==dealId)return;try{result=simulate(hero,board,opponents);resolve(result)}catch{resolve(null)}},30);
    try{worker=new Worker(new URL('./equity-worker.js',import.meta.url),{type:'module'});worker.onmessage=({data})=>{if(data.id!==dealId)return;if(data.error){fallback();return}result=data.result;resolve(result);worker?.terminate();worker=null;};worker.onerror=()=>{worker?.terminate();worker=null;fallback();};worker.postMessage({id,hero,board,opponents});}catch{fallback()}
  });
}
function newHand(){
  dealId++;round++;phase='guess';opponents=Number($('opponent-count').value);
  const deck=Array.from({length:52},(_,i)=>i);
  for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
  hero=deck.slice(0,2);board=deck.slice(2,2+Number($('street').value));
  renderDeal();compute();
  return readState();
}
async function reveal(estimate){
  if(phase!=='guess')throw new Error('This hand has already been submitted. Deal a new hand to try again.');
  if(!Number.isFinite(estimate)||estimate<0||estimate>100)throw new Error('Enter a percentage between 0 and 100.');
  const guess=setEstimate(estimate),id=dealId;phase='loading';
  $('guess-view').hidden=true;$('result-view').hidden=false;
  $('result-view').innerHTML='<div class="result-loading"><span class="spinner"></span>Reading every possibility…</div>';
  const r=result||await pending;if(id!==dealId)return {cancelled:true};
  if(!r){phase='guess';$('guess-view').hidden=false;$('result-view').innerHTML='<p>Couldn’t calculate this hand. Please try a new hand.</p>';return {error:'Calculation unavailable'};}
  phase='result';const error=Math.abs(guess-r.equity),onTarget=error<=5;
  stats.count++;stats.totalError+=error;stats.streak=onTarget?stats.streak+1:0;
  stats.history.push({guess,equity:r.equity,error});stats.history=stats.history.slice(-8);
  try{localStorage.setItem('felt-practice-v1',JSON.stringify(stats));}catch{}
  renderStats();
  const verdict=error<=2?'Beautiful read. Right on the money.':onTarget?'Nicely read. You’re on target.':error<=12?'Close. Keep tuning your intuition.':'A useful surprise. That’s how you learn.';
  $('result-view').innerHTML=`<div class="result-label">YOUR ESTIMATED EQUITY</div><div class="result-equity">${r.equity.toFixed(1)}<span>%</span></div><div class="result-verdict ${onTarget?'':'off'}">${verdict}</div><div class="result-comparison"><span>Your read <strong>${guess}%</strong></span><span>Off by <strong>${error.toFixed(1)} pp</strong></span></div><div class="result-bar" aria-hidden="true"><span style="width:${r.win}%"></span><span style="width:${r.tie}%"></span></div><div class="result-breakdown"><span><b>${r.win.toFixed(1)}%</b>Win outright</span><span><b>${r.tie.toFixed(1)}%</b>Tie for best</span><span><b>${r.loss.toFixed(1)}%</b>Lose</span></div><button class="primary-button" id="next-hand">Deal the next hand <span>↵</span></button><p class="simulation-note">20,000 simulated deals · Approximate equity</p>`;
  $('next-hand').addEventListener('click',newHand);$('next-hand').focus({preventScroll:true});
  $('table-note').textContent=onTarget?'Good read. Your intuition is getting sharper.':'A new perspective for your next hand.';
  const category=describe();const remaining=5-board.length;
  $('learning-copy').textContent=`You have ${category.toLowerCase()}. ${remaining?`${remaining===2?'Two cards are':'One card is'} still to come, so both your hand and your opponents’ hands can improve.`:'The board is complete; uncertainty comes only from the opponents’ hidden cards.'} Against ${opponents===1?'one random hand':`${opponents} random hands`}, your estimated share is ${r.equity.toFixed(1)}%. Split pots count proportionally.`;
  return {guess,error,...r};
}
function readState(){return {hero:hero.map(c=>ranks[c%13]+suits[Math.floor(c/13)]),board:board.map(c=>ranks[c%13]+suits[Math.floor(c/13)]),opponents,phase,estimate:Number($('estimate-number').value),...(phase==='result'?{result}:{}),handsPlayed:stats.count};}
$('estimate-slider').addEventListener('input',e=>setEstimate(e.target.value));
$('estimate-number').addEventListener('input',e=>{if(e.target.value!=='')setEstimate(e.target.value)});
$('estimate-number').addEventListener('blur',e=>setEstimate(e.target.value));
document.querySelectorAll('[data-estimate]').forEach(b=>b.addEventListener('click',()=>setEstimate(b.dataset.estimate)));
$('reveal').addEventListener('click',()=>reveal(Number($('estimate-number').value)));
$('shuffle').addEventListener('click',newHand);
$('street').addEventListener('change',newHand);$('opponent-count').addEventListener('change',newHand);
$('help-button').addEventListener('click',()=>$('help-dialog').showModal());
for(const id of ['close-help','start-practice'])$(id).addEventListener('click',()=>$('help-dialog').close());
$('help-dialog').addEventListener('click',e=>{if(e.target===$('help-dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&!$('help-dialog').open&&!['BUTTON','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();if(phase==='guess')reveal(Number($('estimate-number').value));else if(phase==='result')newHand();}});
renderStats();renderDeal();compute();
const context=document.modelContext;
if(context?.registerTool){const lifecycle=new AbortController();window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});for(const tool of [
  {name:'read_poker_practice',description:'Read the visible hand, board, opponent count and practice status. Equity is returned only after the user submits an estimate.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true},execute:()=>readState()},
  {name:'submit_equity_estimate',description:'Submit an equity estimate for the current hand, reveal calculated equity and update practice scoring.',inputSchema:{type:'object',properties:{percentage:{type:'number',minimum:0,maximum:100}},required:['percentage'],additionalProperties:false},annotations:{readOnlyHint:false},execute:input=>{if(!input||typeof input.percentage!=='number'||!Number.isFinite(input.percentage)||input.percentage<0||input.percentage>100)throw new Error('percentage must be between 0 and 100');return reveal(input.percentage)}},
  {name:'deal_practice_hand',description:'Deal a new practice hand using the current street and opponent settings.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:false},execute:()=>newHand()}
]){try{Promise.resolve(context.registerTool(tool,{signal:lifecycle.signal})).catch(()=>{});}catch{}}}
