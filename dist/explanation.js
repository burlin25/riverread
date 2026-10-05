import {evaluate,handCategory} from './engine.js';

const rankNames={2:'twos',3:'threes',4:'fours',5:'fives',6:'sixes',7:'sevens',8:'eights',9:'nines',10:'tens',11:'jacks',12:'queens',13:'kings',14:'aces'};
const rankSingular={2:'two',3:'three',4:'four',5:'five',6:'six',7:'seven',8:'eight',9:'nine',10:'ten',11:'jack',12:'queen',13:'king',14:'ace'};
const suitNames=['spades','hearts','diamonds','clubs'];
const rankOf=card=>card%13+2;
const suitOf=card=>Math.floor(card/13);
const categoryNumber=cards=>Math.floor(evaluate(cards)/15**5);

function list(items){
  if(items.length<2)return items[0]||'';
  if(items.length===2)return `${items[0]} and ${items[1]}`;
  return `${items.slice(0,-1).join(', ')}, and ${items.at(-1)}`;
}

function straightHigh(cards){
  const seen=new Set(cards.map(rankOf));
  if(seen.has(14))seen.add(1);
  for(let high=14;high>=5;high--)if([0,1,2,3,4].every(i=>seen.has(high-i)))return high;
  return 0;
}

export function describeMadeHand(hero,board){
  const cards=[...hero,...board],category=handCategory(cards),counts=new Map();
  cards.forEach(card=>counts.set(rankOf(card),(counts.get(rankOf(card))||0)+1));
  const groups=[...counts].sort((a,b)=>b[1]-a[1]||b[0]-a[0]);
  if(category==='Straight flush'){
    const suited=[0,1,2,3].map(s=>cards.filter(c=>suitOf(c)===s)).find(group=>group.length>=5);
    return `${rankSingular[straightHigh(suited)]}-high straight flush`;
  }
  if(category==='Four of a kind')return `four of a kind, ${rankNames[groups.find(([,n])=>n===4)[0]]}`;
  if(category==='Full house'){
    const trips=groups.find(([,n])=>n>=3),pair=groups.find(([r,n])=>r!==trips[0]&&n>=2);
    return `a full house, ${rankNames[trips[0]]} full of ${rankNames[pair[0]]}`;
  }
  if(category==='Flush'){
    const suit=[0,1,2,3].find(s=>cards.filter(c=>suitOf(c)===s).length>=5);
    const high=Math.max(...cards.filter(c=>suitOf(c)===suit).map(rankOf));
    return `a ${rankSingular[high]}-high flush in ${suitNames[suit]}`;
  }
  if(category==='Straight')return `a ${rankSingular[straightHigh(cards)]}-high straight`;
  if(category==='Three of a kind')return `three of a kind, ${rankNames[groups.find(([,n])=>n>=3)[0]]}`;
  if(category==='Two pair'){
    const pairs=groups.filter(([,n])=>n>=2).map(([r])=>rankNames[r]).slice(0,2);
    return `two pair, ${pairs[0]} and ${pairs[1]}`;
  }
  if(category==='One pair'){
    const pair=groups.find(([,n])=>n>=2)[0],heroRanks=hero.map(rankOf),boardRanks=board.map(rankOf);
    if(heroRanks[0]===heroRanks[1]&&heroRanks[0]===pair)return `a pocket pair of ${rankNames[pair]}`;
    if(heroRanks.includes(pair)&&boardRanks.includes(pair)){
      const distinct=[...new Set(boardRanks)].sort((a,b)=>b-a),position=pair===distinct[0]?'top':pair===distinct.at(-1)?'bottom':'middle';
      return `${position} pair, ${rankNames[pair]}`;
    }
    return `the pair of ${rankNames[pair]} on the board`;
  }
  const high=Math.max(...cards.map(rankOf));
  return `${rankSingular[high]}-high`;
}

function straightDraws(hero,board){
  if(categoryNumber([...hero,...board])>=4)return [];
  const ranks=new Set([...hero,...board].map(rankOf)),heroRanks=new Set(hero.map(rankOf));
  if(ranks.has(14))ranks.add(1);
  const missing=new Set();
  for(let high=5;high<=14;high++){
    const window=[high-4,high-3,high-2,high-1,high],present=window.filter(r=>ranks.has(r));
    if(present.length===4&&present.some(r=>heroRanks.has(r===1?14:r))){const absent=window.find(r=>!ranks.has(r));missing.add(absent===1?14:absent);}
  }
  return [...missing].sort((a,b)=>a-b);
}

function hitChance(outs,unseen,cardsToCome){
  if(!outs||!cardsToCome)return 0;
  let miss=1;
  for(let i=0;i<cardsToCome;i++)miss*=(unseen-outs-i)/(unseen-i);
  return (1-miss)*100;
}

export function analyzeDraw(hero,board){
  const known=[...hero,...board],cardsToCome=5-board.length,unseen=52-known.length;
  if(!cardsToCome)return {name:'No cards to come',rating:'Final board',outs:0,chance:0,chanceLabel:'The board is complete',detail:'There is no remaining draw. Your equity now depends only on the hidden opponent cards.'};
  const suitCounts=[0,0,0,0],rankCounts=new Map();
  known.forEach(card=>{suitCounts[suitOf(card)]++;rankCounts.set(rankOf(card),(rankCounts.get(rankOf(card))||0)+1);});
  const flushSuit=[0,1,2,3].find(suit=>suitCounts[suit]===4&&hero.some(card=>suitOf(card)===suit));
  const missingStraight=straightDraws(hero,board);
  const straightOuts=missingStraight.reduce((sum,rank)=>sum+4-(rankCounts.get(rank)||0),0);
  let name='',rating='',outs=0,detail='';
  if(flushSuit!==undefined){
    const flushOuts=13-suitCounts[flushSuit];
    const boardRanks=new Set(board.filter(card=>suitOf(card)===flushSuit).map(rankOf));
    let highestAvailable=14;while(boardRanks.has(highestAvailable))highestAvailable--;
    const nut=hero.some(card=>suitOf(card)===flushSuit&&rankOf(card)===highestAvailable);
    if(straightOuts){
      name=`${nut?'Nut ':''}flush + straight draw`;rating='Premium';
      const straightCards=new Set(missingStraight.flatMap(rank=>[0,1,2,3].map(suit=>suit*13+(rank-2))));
      const flushCards=new Set([0,1,2,3,4,5,6,7,8,9,10,11,12].map(offset=>flushSuit*13+offset));
      outs=[...new Set([...straightCards,...flushCards])].filter(card=>!known.includes(card)).length;
      detail=`You can improve with a ${suitNames[flushSuit]} flush or a straight, giving you two strong ways to develop.`;
    }else{
      name=nut?'Nut flush draw':'Flush draw';rating=nut?'Very strong':'Strong';outs=flushOuts;
      detail=nut?`Any ${suitNames[flushSuit]} completes the highest possible flush for this board.`:`Any ${suitNames[flushSuit]} completes a flush, though a higher flush can sometimes exist.`;
    }
  }else if(straightOuts){
    name=straightOuts>=8?'Open-ended straight draw':'Gutshot straight draw';rating=straightOuts>=8?'Strong':'Limited';outs=straightOuts;
    detail=straightOuts>=8?'Two different ranks can complete your straight.':'One rank can complete your straight, so the path is narrower.';
  }else{
    return {name:'No direct draw',rating:'Made-hand dependent',outs:0,chance:0,chanceLabel:'No immediate flush or straight draw',detail:'Improvement depends mainly on pairing a hole card or the board changing the best five-card hand.'};
  }
  const chance=hitChance(outs,unseen,cardsToCome);
  const street=cardsToCome===2?'by the river':'on the river';
  return {name,rating,outs,chance,chanceLabel:`${chance.toFixed(1)}% to complete ${street}`,detail:`${detail} These outs improve the draw, but they do not guarantee the pot.`};
}

function improvementText(hero,board){
  const remaining=5-board.length;
  if(!remaining)return 'The board is complete, so your hand can no longer improve. All remaining uncertainty comes from the hidden opponent cards.';
  const cards=[...hero,...board],rankCounts=new Map(),suitCounts=[0,0,0,0];
  cards.forEach(card=>{rankCounts.set(rankOf(card),(rankCounts.get(rankOf(card))||0)+1);suitCounts[suitOf(card)]++;});
  const paths=[];
  for(let suit=0;suit<4;suit++)if(suitCounts[suit]===4&&hero.some(c=>suitOf(c)===suit))paths.push(`${13-suitCounts[suit]} unseen ${suitNames[suit]} can complete your flush`);
  const missingStraight=straightDraws(hero,board);
  if(missingStraight.length){
    const outs=missingStraight.reduce((sum,r)=>sum+4-(rankCounts.get(r)||0),0);
    paths.push(`${outs} cards—${list(missingStraight.map(r=>rankNames[r]))}—can complete a straight`);
  }
  if(categoryNumber(cards)<4){
    const uniqueHero=[...new Set(hero.map(rankOf))],pairParts=[];
    for(const rank of uniqueHero){const seen=rankCounts.get(rank)||0,unseen=4-seen;if(!unseen)continue;if(seen===1)pairParts.push(`${unseen} ${rankNames[rank]} can pair a hole card`);else if(seen===2)pairParts.push(`${unseen} ${rankNames[rank]} can make three of a kind`);else if(seen===3)pairParts.push(`the last ${rankSingular[rank]} can make four of a kind`);}
    if(pairParts.length)paths.push(list(pairParts));
  }
  const prefix=remaining===2?'Two community cards are still to come.':'One community card is still to come.';
  return paths.length?`${prefix} ${list(paths)}. Some of those cards overlap, and an opponent can improve on the same card.`:`${prefix} You have no immediate flush or straight completion; improvement depends mainly on the board pairing or changing the best five-card combination.`;
}

function threatText(hero,board){
  const threats=[],boardRanks=board.map(rankOf),boardSuits=[0,0,0,0];
  board.forEach(c=>boardSuits[suitOf(c)]++);
  const paired=[...new Set(boardRanks.filter((r,i)=>boardRanks.indexOf(r)!==i))];
  if(paired.length)threats.push(`the paired board lets opponents make trips or full houses`);
  const heavySuit=boardSuits.findIndex(n=>n>=3);
  if(heavySuit>=0){
    const count=boardSuits[heavySuit];
    threats.push(count>=4?`${count} ${suitNames[heavySuit]} on the board make flushes a major threat`:`three ${suitNames[heavySuit]} on the board create live flush possibilities`);
  }
  const ranks=new Set(boardRanks);if(ranks.has(14))ranks.add(1);
  let connected=false;for(let high=5;high<=14;high++)if([high-4,high-3,high-2,high-1,high].filter(r=>ranks.has(r)).length>=3)connected=true;
  if(connected)threats.push('the connected ranks support straight possibilities');
  const category=handCategory([...hero,...board]);
  if(!threats.length)threats.push('the board is fairly dry, so fewer drawing hands connect strongly');
  if(category==='High card')threats.push('any opponent who makes a pair or better moves ahead of high card');
  else if(category==='One pair')threats.push('two pair or better—and sometimes the same pair with a stronger kicker—can win');
  else if(category==='Two pair')threats.push('higher two pair, trips, straights, flushes, and full houses can win');
  else if(category==='Three of a kind')threats.push('straights, flushes, full houses, and higher trips can win');
  return `${list(threats)}.`.replace(/^./,c=>c.toUpperCase());
}

export function explainEquity(hero,board,opponents,result){
  const made=describeMadeHand(hero,board),remaining=5-board.length,draw=analyzeDraw(hero,board);
  const lead=`Right now your best five-card hand is ${made}. ${remaining===2?'The turn and river can still change the lead.':remaining===1?'The river can still change the lead.':'The final board is set.'}`;
  const field=opponents===1?'This is heads-up: your hand only needs to beat one random two-card holding.':`You must beat all ${opponents} random hands at the same time. Even if you are favored against one player, every extra opponent adds another way for someone to connect with the board.`;
  const splitPoints=Math.max(0,result.equity-result.win);
  const simulation=`Across ${result.iterations.toLocaleString()} random deals, you won outright ${result.win.toFixed(1)}%, tied for the best hand ${result.tie.toFixed(1)}%, and lost ${result.loss.toFixed(1)}%. Full wins contributed ${result.win.toFixed(1)} equity points${splitPoints>=0.05?`, while your share of tied pots added ${splitPoints.toFixed(1)} more`:''}. That produces ${result.equity.toFixed(1)}% equity.`;
  return {made,draw,lead,improve:improvementText(hero,board),threat:threatText(hero,board),field,simulation};
}
