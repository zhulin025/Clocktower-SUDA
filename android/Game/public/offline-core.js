// This is the single-player end of the existing room protocol. No WebSocket,
// matchmaking, or network clock is needed. Both execution paths share it.
import {Campus} from '../shared/world.js';
import campusData from './campus.json' with {type:'json'};
import {HZ,configs,clamp} from '../shared/rules.js';
import {Round} from '../round.mjs';

const step=1000/HZ;
const clock={
  now:()=>performance.now(),
  schedule:fn=>setInterval(fn,Math.round(step)),
  cancel:timer=>clearInterval(timer)
};

// Both the main bundle and the self-contained Worker include the map.
// Each match gets a fresh simulation, even after a long stay in the lobby.
export async function loadOfflineCampus(){
  return new Campus(campusData);
}

export function localMatch(world,send,timer=clock){
  const emit=message=>send(JSON.stringify(message));
  let member,setup,sim,player;
  let ready=false,paused=false,interval=null,last=0,carry=0;
  const code='单机';

  function room(){
    emit({type:'room',code,host:member.id,setup,started:!!sim,quick:true,
      roster:sim?sim.roster():[{id:member.id,name:member.name,gun:member.gun,off:false}]});
  }
  function stop(){
    if(interval!==null)timer.cancel(interval);
    interval=null;
    carry=0;
  }
  function start(){
    stop();
    ready=false;
    sim=new Round(world,setup,[member]);
    player=sim.players[0];
    room();
    emit({type:'play',loot:sim.loot,seconds:sim.seconds,limit:sim.limit});
  }
  function snapshot(){
    emit({...sim.snapshot(),me:sim.personal(player)});
  }
  function tick(){
    if(interval===null)return;
    const now=timer.now();
    // WKWebView suspends JS in the background. Never catch up minutes of
    // simulation after returning to the foreground or after a renderer stall.
    carry=Math.min(carry+Math.max(0,now-last),step*4);
    last=now;
    while(carry>=step){
      carry-=step;
      sim.step();
      if(sim.tick%2===0||sim.done)snapshot();
      if(sim.done){stop();break}
    }
  }
  function run(){
    if(!ready||paused||!sim||sim.done||interval!==null)return;
    last=timer.now();
    interval=timer.schedule(tick);
  }
  function setPaused(value){
    paused=!!value;
    if(!paused){run();return}
    stop();
    if(player){
      // Don't keep firing, steering or moving on an interrupted touch.
      sim.setInput(player,{seq:player.seq,yaw:player.yaw,pitch:player.pitch});
      player.jump=false;
      player.trigger=false;
    }
  }
  function dispose(){
    stop();
    ready=false;
    member=sim=player=setup=null;
  }
  function handle(m){
    if(m.type==='pause'){setPaused(m.value);return}
    if(m.type==='enter'){
      if(member)return;
      const mode=Object.hasOwn(configs,m.mode)?m.mode:'control';
      const difficulty=['easy','normal','hard'].includes(m.difficulty)?m.difficulty:'normal';
      const size=mode==='control'&&Number(m.size)===8?8:configs[mode].size;
      // An old multiplayer preference must not leave the player alone.
      setup={mode,size,fill:mode!=='explore',difficulty,rules:'1.2'};
      if(mode==='explore'&&m.practice===true)setup.practice=true;
      member={id:'local',name:String(m.name||'').replace(/[<>\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,14)||'东吴先锋',
        gun:clamp(Math.floor(Number(m.gun)||0),0,4)};
      emit({type:'identity',id:member.id,token:'',code});
      start();
      return;
    }
    if(!member)return;
    if(m.type==='leave'){dispose();emit({type:'left'});return}
    if(m.type==='regroup'&&sim?.done){
      sim=player=null;ready=false;room();return;
    }
    if(m.type==='start'||m.type==='again'){
      if(!sim||sim.done)start();
      return;
    }
    if(!sim||sim.done)return;
    if(m.type==='ready'&&!ready){
      ready=true;
      snapshot();
      run();
      return;
    }
    if(!ready)return;
    if(m.type==='in'&&!paused)sim.setInput(player,m);
    if(m.type==='do'&&(!paused||m.cmd==='loadout'||m.cmd==='slot'&&setup.mode==='explore')){
      if(m.cmd==='loadout'&&Number.isInteger(m.value))member.gun=clamp(m.value,0,4);
      sim.command(player,m.cmd,m.value);
    }
  }
  return {handle,dispose};
}
