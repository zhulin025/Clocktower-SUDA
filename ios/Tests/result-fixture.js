import {HUD} from './hud.js';
const testResult=(hostRole,exitSelector)=>{
  me='myself';
  const people=Array.from({length:24},(_,i)=>({id:i===19?me:'p'+i,name:i===0?'白鹭':i===19?'本机玩家':'东吴旅人'+i,bot:i!==19}));
  room={setup:{mode:'survival'},roster:people,host:hostRole?me:'p1',code:'TEST'};
  const hud=Object.assign(Object.create(HUD.prototype),{room,me,mode:'survival'});
  const players=people.map((m,i)=>({...m,place:i+1,out:!!i,kills:i===0?6:0,deaths:+!!i,helps:0,score:i===0?360:0}));
  game={block(){},stop(){},ping(){},scoreboard:f=>hud.scoreboard(f)};
  ws.offline=false;
  result({done:{winner:'p0'},t:226,players,me:{damage:0}});
  setTimeout(()=>{
    const a=$('#panel'),b=$('.resultList'),e=$(exitSelector);
    const rect=a.getBoundingClientRect(),button=e.getBoundingClientRect();
    const visible=rect.left>=0&&rect.right<=innerWidth+.1&&rect.top>=0&&rect.bottom<=innerHeight+.1;
    b.scrollTop=b.scrollHeight;
    const touch=document.elementFromPoint(button.x+button.width/2,button.y+button.height/2)?.closest('button')===e;
    bridge.report('bounds',[hostRole?'host':'guest',visible,touch,b.scrollTop>0,button.height,Math.round(rect.width),Math.round(rect.height)].join(' / '));
    b.scrollTop=0;
  },600);
  setTimeout(()=>{
    $(exitSelector).click();
    bridge.report('exit',playState+' / '+(!$('#lobby').hidden&&$('#layer').hidden&&!room&&!token&&ws.offline));
  },3400);
};
setTimeout(()=>testResult(false,'#panelHead .exitResult'),100);
setTimeout(()=>testResult(true,'#panel>.panelActions [data-a=leave]'),3950);
