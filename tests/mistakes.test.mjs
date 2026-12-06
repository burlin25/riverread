import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMistakes,addMistake,compareAttempt} from '../dist/mistakes.mjs';
const hand=()=>({hero:[12,11],board:[10,5,26],opponents:1,guess:10,result:{equity:65,win:60,tie:10,loss:30,iterations:20000}});
test('persists exact cards, opponent count and result through JSON',()=>{
 const h=hand();const saved=addMistake([],h);h.hero[0]=1;
 assert.equal(saved[0].hero[0],12);
 assert.deepEqual(parseMistakes(JSON.stringify({version:1,hands:saved})),[hand()]);
});
test('keeps newest 20 misses, excluding errors of five or less',()=>{
 let hands=[];for(let i=0;i<25;i++)hands=addMistake(hands,{...hand(),guess:i});
 assert.equal(hands.length,20);assert.equal(hands[0].guess,5);
 assert.equal(addMistake(hands,{...hand(),guess:60}),hands);
});
test('older, malformed and unsafe saved data is ignored',()=>{
 for(const raw of [null,'broken','{}','{"version":1,"hands":[null,{},3]}','{"history":[{"guess":10,"equity":65}]}'])assert.deepEqual(parseMistakes(raw),[]);
 const invalid=[{...hand(),hero:[12,12]},{...hand(),board:[12,5,26]},{...hand(),opponents:0},{...hand(),guess:Infinity},{...hand(),result:{...hand().result,loss:99}}];
 assert.deepEqual(parseMistakes(JSON.stringify({version:1,hands:[...invalid,hand()]})),[hand()]);
});
test('comparison always uses original result and does not mutate it',()=>{
 const h=hand();const before=JSON.stringify(h);
 assert.deepEqual(compareAttempt(h,60),{originalError:55,newError:5});
 assert.equal(JSON.stringify(h),before);
});
