// This file is a separate classic Worker entry point in the Android bundle.
import {loadOfflineCampus,localMatch} from './offline-core.js';

loadOfflineCampus().then(world=>{
  const game=localMatch(world,text=>self.postMessage(text));
  self.onmessage=e=>game.handle(e.data);
  self.postMessage({ready:true});
}).catch(()=>self.postMessage({ready:false}));
