// Higher scores win. Base-15 digits preserve category and kicker ordering.
export function evaluate(cards) {
  const counts=new Uint8Array(15), suits=[[],[],[],[]];
  let mask=0;
  for(const c of cards){const r=c%13+2;counts[r]++;suits[Math.floor(c/13)].push(r);mask|=1<<r;}
  const straight=m=>{if(m&(1<<14))m|=2;for(let h=14;h>=5;h--)if((m&(31<<(h-4)))===(31<<(h-4)))return h;return 0;};
  const encode=(cat,values)=>{let n=cat;for(let i=0;i<5;i++)n=n*15+(values[i]||0);return n;};
  const ordered=[];for(let r=14;r>=2;r--)if(counts[r])ordered.push(r);
  const flush=suits.find(s=>s.length>=5);
  if(flush){let m=0;for(const r of flush)m|=1<<r;const sf=straight(m);if(sf)return encode(8,[sf]);}
  const four=ordered.find(r=>counts[r]===4);if(four)return encode(7,[four,...ordered.filter(r=>r!==four).slice(0,1)]);
  const trips=ordered.filter(r=>counts[r]>=3), pairs=ordered.filter(r=>counts[r]>=2);
  if(trips.length&&pairs.some(r=>r!==trips[0]))return encode(6,[trips[0],pairs.find(r=>r!==trips[0])]);
  if(flush)return encode(5,flush.sort((a,b)=>b-a).slice(0,5));
  const st=straight(mask);if(st)return encode(4,[st]);
  if(trips.length)return encode(3,[trips[0],...ordered.filter(r=>r!==trips[0]).slice(0,2)]);
  if(pairs.length>=2)return encode(2,[...pairs.slice(0,2),ordered.find(r=>r!==pairs[0]&&r!==pairs[1])]);
  if(pairs.length)return encode(1,[pairs[0],...ordered.filter(r=>r!==pairs[0]).slice(0,3)]);
  return encode(0,ordered.slice(0,5));
}
export const categories=['High card','One pair','Two pair','Three of a kind','Straight','Flush','Full house','Four of a kind','Straight flush'];
export function handCategory(cards){return categories[Math.floor(evaluate(cards)/15**5)];}
export function simulate(hero,board,opponents,iterations=20000,random=Math.random){
  if(hero.length!==2||board.length<3||board.length>5||!Number.isInteger(opponents)||opponents<1||opponents>5||!Number.isInteger(iterations)||iterations<1)throw new Error('Invalid simulation settings');
  const known=[...hero,...board];
  if(new Set(known).size!==known.length||known.some(c=>!Number.isInteger(c)||c<0||c>51))throw new Error('Invalid cards');
  const deck=Array.from({length:52},(_,i)=>i).filter(c=>!known.includes(c));
  let wins=0,ties=0,equity=0;
  const needed=5-board.length+opponents*2;
  for(let t=0;t<iterations;t++){
    for(let i=0;i<needed;i++){const j=i+Math.floor(random()*(deck.length-i));[deck[i],deck[j]]=[deck[j],deck[i]];}
    const complete=[...board,...deck.slice(0,5-board.length)];
    const own=evaluate([...hero,...complete]);let shared=1,lost=false;
    for(let p=0;p<opponents;p++){const offset=5-board.length+p*2;const other=evaluate([deck[offset],deck[offset+1],...complete]);if(other>own){lost=true;break}if(other===own)shared++;}
    if(!lost){equity+=1/shared;if(shared===1)wins++;else ties++;}
  }
  return {equity:equity/iterations*100,win:wins/iterations*100,tie:ties/iterations*100,loss:(iterations-wins-ties)/iterations*100,iterations};
}
