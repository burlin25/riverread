import {simulate} from './engine.js';
self.onmessage=({data})=>{try{self.postMessage({id:data.id,result:simulate(data.hero,data.board,data.opponents)})}catch(error){self.postMessage({id:data.id,error:error.message})}};
