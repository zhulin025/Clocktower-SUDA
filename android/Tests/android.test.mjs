import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
import {setImmediate as flush} from 'node:timers/promises';
import {build} from '../Tools/node_modules/esbuild/lib/main.js';

// Exercise the shipped event handlers and Android bridge, without WebGL or a device.
const path=relative=>fileURLToPath(new URL(relative,import.meta.url));
const bundle=await build({
  entryPoints:[path('../Game/public/main.js')],bundle:true,write:false,format:'iife',
  plugins:[{name:'test-renderer',setup(b){
    b.onResolve({filter:/^\/shared\//},args=>({path:path('../Game'+args.path)}));
    b.onLoad({filter:/\/game\.js$/},()=>({contents:'export const createGame=()=>window.renderer'}));
    b.onLoad({filter:/\/models\.js$/},()=>({contents:'export function preview(){}'}));
  }}],
});
const entry=new Script(bundle.outputFiles[0].text,{filename:'android-client.js'});

function client(){
  const nodes=new Map(),messages=[],calls=[];
  const noop=()=>{};
  const element=()=>({
    dataset:{},classList:{toggle:noop,add:noop,remove:noop},style:{setProperty:noop},
    hidden:false,innerHTML:'',append:noop,remove:noop,addEventListener:noop,
    removeAttribute(key){if(key==='data-mode')delete this.dataset.mode},
    insertAdjacentHTML(_,html){this.innerHTML+=html},
  });
  const $=selector=>{
    if(!nodes.has(selector))nodes.set(selector,element());
    return nodes.get(selector);
  };
  $('#scores').hidden=$('#layer').hidden=$('#stage').hidden=$('#loader').hidden=true;
  const document={
    body:element(),querySelector:$,querySelectorAll:()=>[],createElement:element,
    addEventListener(name,listener){this[name]=listener},removeEventListener:noop,
  };
  const controls={
    endChat(lock){calls.push(['endChat',lock]);this.chatting=false},
    hideMap(){calls.push(['hideMap']);this.opened=false},
  };
  const renderer={controls,start:noop,frame:noop,scoreboard:()=>'<table></table>',
    stop:()=>calls.push(['stop']),resume:()=>calls.push(['resume']),block:v=>calls.push(['block',v])};
  const window={renderer,addEventListener:noop,
    Clocktower:{seed:()=>'{}',postMessage:text=>messages.push(JSON.parse(text))}};
  entry.runInNewContext({window,document,performance,queueMicrotask,innerHeight:390,
    setInterval:noop,setTimeout:noop,clearTimeout:noop});
  const click=a=>document.click({target:{closest:s=>s==='button[data-a]'?{dataset:{a}}:null}});
  const dialog=()=>$('#panel').dataset.mode;
  return {$,click,dialog,controls,renderer,messages,calls,back:window.clockBack,
    begin(host=false){
      click('public');
      $('#code').value='ABC123';
      click('join');
      const {id}=messages.find(m=>m.op==='connectPublic');
      const receive=m=>window.clockReceive({op:'message',id,text:JSON.stringify(m)});
      receive({type:'hello'});
      receive({type:'identity',id:'me',token:'test-token'});
      receive({type:'room',code:'ABC123',started:true,host:host?'me':'other',
        setup:{mode:'survival'},roster:[{id:'me'},{id:'other'}]});
      receive({type:'play'});
      return receive;
    },
    assertLeft(){
      assert.equal($('#lobby').hidden,false);
      for(const id of ['#layer','#stage','#loader'])assert.equal($(id).hidden,true,id);
      assert.equal(window.clockBack(),false);
      assert.equal(messages.filter(m=>m.op==='send'&&JSON.parse(m.text).type==='leave').length,1);
      assert.equal(messages.filter(m=>m.op==='disconnect'&&m.leaving).length,1);
    }
  };
}

test('only the unobstructed Android lobby delegates Back to the OS',()=>{
  const c=client();
  assert.equal(c.back(),false);
  c.click('public');
  assert.equal(c.dialog(),'rooms');
  assert.equal(c.back(),true);
  assert.equal(c.$('#layer').hidden,true);
  assert.equal(c.back(),false);
});

test('Back cancels pending entry even if the renderer resolves later',async()=>{
  const c=client();
  c.begin();
  assert.equal(c.$('#loader').hidden,false);
  assert.equal(c.back(),true);
  await flush();
  assert.deepEqual(c.calls,[]);
  c.assertLeft();
});

test('Back on load failure exits the room instead of trapping the retry dialog',async()=>{
  const c=client();
  c.renderer.start=()=>{throw Error('simulated WebGL error')};
  c.begin();
  await flush();
  assert.equal(c.dialog(),'loaderror');
  assert.equal(c.back(),true);
  c.assertLeft();
});

test('Back dismisses chat, map and scores before pausing; Back again resumes play',async()=>{
  const c=client();
  c.begin();
  await flush();
  assert.equal(c.$('#stage').hidden,false);
  c.controls.chatting=c.controls.opened=true;
  c.$('#scores').hidden=false;
  assert.equal(c.back(),true);
  assert.deepEqual(c.calls.at(-1),['endChat',false]);
  assert.equal(c.controls.opened,true);
  assert.equal(c.back(),true);
  assert.deepEqual(c.calls.at(-1),['hideMap']);
  assert.equal(c.$('#scores').hidden,false);
  assert.equal(c.back(),true);
  assert.equal(c.$('#scores').hidden,true);
  assert.equal(c.$('#layer').hidden,true);
  assert.equal(c.back(),true);
  assert.equal(c.dialog(),'pause');
  assert.deepEqual(c.calls.at(-1),['block',true]);
  c.click('guide');
  assert.equal(c.back(),true);
  assert.equal(c.dialog(),'pause');
  assert.equal(c.back(),true);
  assert.equal(c.$('#layer').hidden,true);
  assert.deepEqual(c.calls.at(-1),['resume']);
  assert.ok(!c.messages.some(m=>m.op==='disconnect'));
});

for(const host of [false,true])for(const exit of ['Back','header','footer']){
  test(`after spectating, ${host?'host':'guest'} can leave via ${exit}`,async()=>{
    const c=client();
    const receive=c.begin(host);
    await flush();
    const players=[{id:'me',out:true,place:2},{id:'other',place:1}];
    receive({type:'frame',players,t:65,done:{winner:'other'}});
    assert.equal(c.dialog(),'result');
    if(exit==='Back')assert.equal(c.back(),true);
    else {
      const html=exit==='header'?c.$('#panelHead').innerHTML:
        c.$('#content').innerHTML.split('<div class="panelActions">').at(1);
      const button=html?.match(/<button\b[^>]*data-a="([^"]+)"[^>]*>(?:(?!<\/button>)[\s\S])*?返回大厅<\/button>/);
      assert.ok(button,`missing ${exit} lobby action`);
      c.click(button[1]);
    }
    assert.deepEqual(c.calls.at(-1),['stop']);
    c.assertLeft();
  });
}
