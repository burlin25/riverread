import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as mistakes from '../dist/mistakes.mjs';
const source=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
function boot(saved={},blocked=false){
 const elements=new Map();
 const element=id=>{
  if(!elements.has(id))elements.set(id,{value:({street:'3','opponent-count':'1','timer-select':'0','estimate-number':'50'})[id]||'',hidden:false,style:{},dataset:{},children:[],classList:{add(){},remove(){},toggle(){}},addEventListener(){},setAttribute(){},focus(){},scrollIntoView(){},replaceChildren(){this.children=[]},append(e){this.children.push(e)},prepend(e){this.children.unshift(e)},querySelector(){return element('simulation-note')},innerHTML:'',textContent:''});
  return elements.get(id);
 };
 const storage=new Map(Object.entries(saved));let simulations=0;
 const context=vm.createContext({...mistakes,structuredClone,URL,AbortController,console,setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){},
 localStorage:{getItem(k){if(blocked)throw Error('blocked');return storage.get(k)||null},setItem(k,v){if(blocked)throw Error('blocked');storage.set(k,v)}},
 document:{getElementById:element,querySelectorAll:()=>[],createElement:()=>({...element('prototype'),children:[]}),addEventListener(){},activeElement:{tagName:'INPUT'}},window:{addEventListener(){}},
 handCategory:()=> 'High card',explainEquity:()=>({draw:{rating:'Strong',name:'Draw',chanceLabel:'35%',detail:'',outs:9},made:'High card',lead:'',improve:'',threat:'',field:'',simulation:''}),
 Worker:class{terminate(){}postMessage({id}){simulations++;queueMicrotask(()=>this.onmessage({data:{id,result:{equity:65,win:60,tie:10,loss:30,iterations:20000}}}));}}
 });
 // import.meta belongs to the browser module; the worker stub needs only its path.
 vm.runInContext(source.replaceAll('import.meta.url',"'http://localhost/app.js'"),context);
 return {run:code=>vm.runInContext(code,context),element,storage,simulations:()=>simulations};
}
test('review survives reload, hides prior answer and preserves normal scores',async()=>{
 const app=boot();await app.run('reveal(0)');
 const scores=app.storage.get('felt-practice-v1');
 const restored=boot(Object.fromEntries(app.storage));await Promise.resolve();
 const before=restored.simulations();
 restored.element('street').value='5';restored.element('opponent-count').value='3';
 restored.run('startReview(mistakes[0])');
 assert.equal(restored.element('street').value,'3');assert.equal(restored.element('opponent-count').value,'1');
 assert.deepEqual(JSON.parse(restored.run('JSON.stringify({hero,board,opponents})')),{hero:[12,11],board:[10,5,26],opponents:1});
 assert.equal(restored.element('result-view').hidden,true);
 assert.equal(restored.element('result-view').innerHTML,'');
 assert.equal(restored.element('session-history').hidden,true);
 assert.equal(restored.run('JSON.stringify(readState())').includes('result'),false);
 const retry=await restored.run('reveal(60)');assert.equal(retry.equity,65);assert.equal(retry.error,5);
 assert.equal(restored.simulations(),before);assert.equal(restored.storage.get('felt-practice-v1'),scores);
 assert.equal(restored.run('mistakes.length'),1);
 restored.run('newHand()');assert.equal(restored.element('street').value,'5');assert.equal(restored.element('opponent-count').value,'3');await restored.run('reveal(65)');
 assert.equal(restored.run('stats.count'),2);assert.equal(restored.run('stats.streak'),1);
});
test('older practice totals remain intact and unavailable storage stays usable',async()=>{
 const old={count:8,totalError:30,streak:2,history:[{guess:50,equity:51,error:1}]};
 const app=boot({'felt-practice-v1':JSON.stringify(old)});
 assert.equal(app.run('stats.count'),8);assert.equal(app.run('mistakes.length'),0);
 const blocked=boot({},true);await blocked.run('reveal(0)');
 assert.equal(blocked.element('storage-warning').hidden,false);
 assert.equal(blocked.run('mistakes.length'),1);
 blocked.run('startReview(mistakes[0])');await blocked.run('reveal(65)');
 assert.equal(blocked.run('stats.count'),1);
});
