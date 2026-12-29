import {STEP,GUNS,shotDamage,resolveHit,DROPS,BOUNDS,EYE,dist,dist3,yawTo,inputBase,forward,clamp,mix,flight,FLIGHT_TIME,configs,random,wrap} from './shared/rules.js';
import {advanceSupplies} from './shared/supplies.js';
import {targetsFor,firingLine} from './shared/drills.js';
import {trace,shotDirection} from './shared/ballistics.js';
import {TOWER,towerAction,towerTop} from './shared/tower.js';
import {move,global,local,nearestLoot,visibleBetween} from './shared/world.js';
import {createFleet,nearestVehicle,drive,dismountPoint,stateOf} from './shared/vehicles.js';
import {Navigation} from './navigation.mjs';

const callsigns=['白鹭','凌风','夜舟','长空','银杏','远山','风铃','黑豹','白露','雾松','石榴','山雀','沙丘','猎隼','飞鱼','红杉','阿满','寒星','沧浪','白鹭洲','青石','河豚','海潮','林深','锋芒','枫桥','东篱','飞熊','寒山','汀兰','青苔','初雪'];
const end=(p,y=0)=>({x:p.x,y:p.y+y,z:p.z});
const decimal=x=>Math.round(x*100)/100;
const finite=x=>Number.isFinite(x)?x:0;
const angled=v=>Math.round(v*1000)/1000;
const spawns=[[-23,18],[-31,24],[-14,24],[-35,11],[-9,13],[-35,1],[-15,17],[-27,8], [18,-73],[2,-79],[-19,-74],[31,-60],[23,-55],[29,-34],[8,-72],[-21,-78]];
const validGuns=(mode,gun)=>mode==='survival'?5:clamp(Math.floor(finite(gun)),0,4);
const equipment=(gun)=>({gun,mag:GUNS[gun].mag,reserve:GUNS[gun].stock});
export class Round{
  constructor(world,setup={},members=[],seed=Date.now()){

    this.mode=Object.hasOwn(configs,setup.mode)?setup.mode:'control';this.team=this.mode==='control';this.br=this.mode==='survival';
    this.practice=this.mode==='explore'&&setup.practice===true;
    this.plates=this.practice?targetsFor(world.byId.fangta):[];
    this.fleet=createFleet(world,this.mode);this.world=world.withFleet(this.fleet);this.nav=new Navigation(this.world);
    const spec=configs[this.mode];this.size=this.team&&+setup.size===8?8:spec.size;this.seconds=spec.seconds;this.limit=spec.limit;
    this.fill=setup.fill!==false&&this.mode!=='explore';this.difficulty=['easy','normal','hard'].includes(setup.difficulty)?setup.difficulty:'normal';
    this.rand=random(seed);this.time=0;this.tick=0;this.done=null;this.players=[];this.grenades=[];this.smokes=[];this.loot=[];this.events=[];this.scores=[0,0];this.items=0;
    this.points=this.team?world.points.map(x=>({...x,owner:0,level:0,contest:false} )):[];
    this.initial={x:-92,z:-348,r:697};
    const finish=this.world.safe(...this.pick([[-16,-22],[-26,-56],[-32,-166],[-58,-277],[-99,-378],[62,-105],[-64,-563],[-10,-12]]));
    this.final={x:finish.x,z:finish.z,r:3};
    this.zone=this.br?{...this.initial}:null;
    this.cargo=[];this.released=[];
    this.distribute();
    for(const member of members)this.add(member);
    this.botNo=0;this.dropOffset=Math.floor(this.rand()*DROPS.length);
    if(this.fill)while(this.players.length<this.size)this.bot();
  }
  pick(list){return list[Math.floor(this.rand()*list.length)]}
  event(type,fields){this.events.push({type,...fields})}
  bot(){
    const n=this.botNo++;
    return this.add({id:'b'+n,name:callsigns[n%callsigns.length],bot:true,gun:this.pick([0,0,1,2,3,4])});
  }
  add(member){
    let i=this.players.findIndex(p=>p.bot&&!member.bot&&(!this.br||p.alive));
    if(i<0&&this.players.length>=this.size)return null;
    const old=this.players[i],team=this.team?(old?.team||([1,2].sort((a,b)=>this.players.filter(p=>p.team===a).length-this.players.filter(p=>p.team===b).length)[0])):0;
    const p={id:member.id,name:member.name,bot:!!member.bot,loadout:member.gun,team,kills:0,deaths:0,helps:0,score:0,damage:0,longest:0,place:0,lastHit:-20,seq:0,ping:0,ai:{path:[],target:null,next:0,scan:0,block:0,changed:0,throw:8+this.rand()*10}};
    if(i>=0)this.players.splice(i,1,p);else this.players.push(p);
    this.spawn(p);
    if(this.br&&this.time>0){
      if(old&&old.alive){
        for(const k of ['x','y','z','air','vy','yaw','ground','gun','mag','reserve','items','armor','smoke','flash','med','slot'])p[k]=old[k];
      }else if(this.time>=FLIGHT_TIME){Object.assign(p,this.world.safe(this.zone.x+12,this.zone.z-20),{y:90,air:'dive',vy:-8})}
    }
    return p;
  }
  leave(id){
    const i=this.players.findIndex(p=>p.id===id);if(i<0)return;
    const p=this.players[i];
    if(p.vehicle)this.exit(p,true);
    // Keep the completed scoreboard intact if someone returns to the lobby.
    if(this.done){p.disconnected=true;return}
    for(const other of this.players){
      if(other.reviver===id)other.reviver='';
      if(other.buddy===id&&other.action==='revive')other.action=null;
      if(other.ai.target===p)other.ai.target=null;
    }
    if(this.fill){
      p.bot=true;p.guide=null;
      if(p.air){p.drop=this.pick(DROPS);p.exit=this.time+.85}
      p.id='b'+this.botNo++;p.name=callsigns[this.botNo%callsigns.length];p.disconnected=false;
      p.input=inputBase();p.ai.next=0;
    }else{
      this.players.splice(i,1);
      // Explicit leave or expiry of the reconnect window. A temporary disconnect
      // keeps the slot and must not cause a walkover.
      if(this.team&&this.players.length&&this.players.every(v=>v.team===this.players[0].team)){
        this.finish(this.players[0].team,'walkover');
      }
      if(this.br){
        const alive=this.players.filter(v=>v.alive);
        if(alive.length<=1){if(alive.length)alive[0].place=1;this.finish(alive[0]?.id||null,'walkover')}
      }
    }
  }
  spawn(p) {
    const {team}=p;
    let pos={x:1,z:-17,y:0},yaw=0;
    if(this.team){
      const index=this.players.filter(v=>v.team===team).indexOf(p);
      const [x,z]=spawns[(team-1)*8+(index+p.deaths*3)%8];
      pos=this.world.safe(x,z,.79);
      yaw=yawTo(pos,this.points[team===1?0:1]);
    }else if(this.br){pos=flight(this.time/FLIGHT_TIME);yaw=pos.yaw}
    else pos=this.world.safe(1+this.players.length*1.8,-19);
    if(this.practice){
      pos=firingLine(this.world.byId.fangta);
      yaw=yawTo(pos,this.plates[0]);
    }
    const gun=this.practice?2:validGuns(this.mode,p.loadout);
    Object.assign(p,pos,{hp:100,armor:this.br?0:35,alive:true,ground:!this.br,vy:0,yaw,pitch:0,crouch:false,moving:false,ads:false,run:false,
      air:this.br?'plane':'',vehicle:0,rider:false,down:0,med:this.br?1:2,smoke:1,flash:1,
      items:[equipment(gun),equipment(5)],slot:gun===5?1:0,...equipment(gun),
      input:{...inputBase(),yaw,pitch:0},shield:this.time+3.2,guide:null,stairGoal:0,recap:null,fireAt:0,volley:0,action:null,actionEnd:0,blinded:0,respawn:0,killer:'',reviver:'',trigger:false,jump:false,drop:null});
    Object.assign(p.ai,{path:[],next:0,scan:0,target:null,block:0,changed:0,goal:null});
    if(this.practice){
      p.shield=0;
      p.input.pitch=p.pitch=Math.atan2(this.plates[0].y-p.y-EYE(p),dist(p,this.plates[0]));
    }
    if(p.bot&&this.br){
      const id=(this.botNo-1+this.dropOffset)%DROPS.length;
      const d=DROPS[id];
      p.drop=this.world.safe(d.x+this.rand()*116-58,d.z+this.rand()*112-56);
      if(d.name==='方塔'&&this.botNo<=DROPS.length){
        // A forced early climb let the same bot take the rifle before
        // a normal glide could reach it in every match. Vary the approach.
        const plan=this.rand();
        const rush=this.difficulty==='easy'?0:this.difficulty==='hard'?.29:.12;
        if(plan<rush){
          p.ai.tower=true;
          const approach=global(this.world.byId.fangta,0,-22-this.rand()*16);
          p.drop=this.world.safe(approach.x,approach.z);
        }else if(plan<.79){
          p.ai.towerAt=37+this.rand()*24;
        }
      }
      p.exit=clamp((p.drop.z+884)/1010*FLIGHT_TIME-1.2+this.rand()*2,.2,20.92);
    }
  }
  item(t,pos) {
    const l={id:++this.items,t,x:decimal(pos.x),y:decimal(pos.y||0),z:decimal(pos.z)};
    this.loot.push(l);return l;
  }
  distribute(){
    if(this.practice)return;
    if(this.team){
      for(const [x,z] of [[-30,-24],[0,-36],[23,-6],[-64,14],[-22,-60],[32,-56],[-11,7]])this.item('med',this.world.safe(x,z));
      return;
    }
    for(const b of this.world.buildings){
      if(b.style==='tower'){
        // One contested rifle per round. Nothing floats in the stair shaft.
        this.item(2,global(b,0,TOWER.front,towerTop));
        this.item('ammo',global(b,2.62,1.56,towerTop));
        for(const [f,t]of [[1,'armor'],[2,'med'],[3,'smoke']])this.item(t,global(b,-2.64,2.32,b.base+b.step*f));
        continue;
      }
      for(let f=0;f<b.floors;f++){
        const n=f===0?3:1;
        for(let k=0;k<n;k++) {
          const pos=global(b,(k===0?-1:1)*(k===2?1.5:b.w*.245),k===2?1.1:0,b.base+b.step*f);
          this.item(!f&&!k?this.pick([0,1,2,3,4]):this.pick(['ammo','armor','med','flash','smoke',0,1,2]),pos);
        }
      }
    }
    for(const drop of DROPS)for(let k=0;k<7;k++)this.item(this.pick([0,0,1,2,3,4,'ammo','armor','med']),this.world.safe(drop.x+this.rand()*37-18,drop.z+this.rand()*38-19));
  }
  setInput(p,v) {
    if(!p?.alive||this.done||!v)return;
    p.seq=finite(v.seq);
    p.input={x:clamp(finite(v.x),-1,1),z:clamp(finite(v.z),-1,1),yaw:wrap(finite(v.yaw)),pitch:clamp(finite(v.pitch),-1.5,1.48),run:!!v.run,crouch:!!v.crouch,ads:!!v.ads,fire:!!v.fire,brake:!!v.brake,interact:!!v.interact,dive:!!v.dive};
    if(p.guide&&(p.input.x||p.input.z||v.jump||v.tap||v.fire||v.ads))p.guide=null;
    if(v.jump)p.jump=true;
    if(v.tap)p.trigger=true;
    p.lastPacket=this.time;
  }
  select(p,slot) {
    if(!p.items[slot]||slot===p.slot||p.action==='revive')return;
    if(!slot&&p.items[0].gun===5)return;
    p.items[p.slot]={gun:p.gun,mag:p.mag,reserve:p.reserve};
    Object.assign(p,p.items[slot],{slot,action:null,volley:0,fireAt:Math.max(this.time+.23,p.fireAt)});
  }
  begin(p,action,duration){
    p.volley=0;p.action=action;p.actionStart=this.time;p.actionEnd=this.time+duration;
  }
  canRevive(p,q){
    return this.team&&p!==q&&q.team===p.team&&q.alive&&q.down&&dist3(p,q)<2.6&&this.visible(p,q,false);
  }
  nearLoot(p){return nearestLoot(this.world,p,this.loot)}
  pickup(p,l){
    if(!l)return;
    const t=l.t;let extra=null;
    if(typeof t==='number'){
      if(p.slot===0&&p.gun===t)p.reserve+=GUNS[t].mag*2;
      else {
        if(p.slot!==0)p.items[p.slot]={gun:p.gun,mag:p.mag,reserve:p.reserve};
        const old=p.items[0].gun;
        if(old!==5&&old!==t){
          // Leave the exchanged primary at the adjacent rack, away from the
          // stair prompt and the ammunition rack on the opposite side.
          const tower=this.world.byId.fangta,nest=global(tower,0,TOWER.front,towerTop);
          extra=this.item(old,dist3(l,nest)<.22?global(tower,-2.72,1.98,towerTop):end(l));
        }
        p.items[0]=equipment(t);Object.assign(p,p.items[0],{slot:0,action:null,volley:0});
      }
    }else if(t==='supply'){
      p.armor=100;p.med++;p.smoke++;p.reserve+=GUNS[p.gun].mag*3;
      const crate=this.cargo.find(c=>c.id===l.id);
      if(crate){
        this.cargo.splice(this.cargo.indexOf(crate),1);
        for(const a of this.players)if(a.ai.supply===crate){
          a.ai.supply=null;a.ai.next=0;a.ai.path=[];
        }
      }
    }else if(t==='armor')p.armor=100;
    else if(t==='ammo')p.reserve+=GUNS[p.gun].mag*3;
    else p[t]++;
    this.loot.splice(this.loot.indexOf(l),1);
    this.event('loot',{id:p.id,remove:l.id,t,extra});
  }
  board(p,v){
    if(!v||v.driver||p.vehicle||p.bot||!p.alive||p.action||p.air||p.down)return false;
    v.driver=p.id;v.moved=true;v.parking=false;v.brake=false;
    Object.assign(p,{vehicle:v.id,rider:v.type==='moto',x:v.x,y:0,z:v.z,yaw:v.yaw,vy:0,pitch:0,crouch:false,
      shield:0,volley:0,fireAt:this.time+.36,trigger:false,jump:false,run:false,ads:false,ground:true});
    this.world.install(this.fleet);this.event('enter',{id:p.id,v:v.id,yaw:v.yaw});
    return true;
  }
  exit(p,force=false){
    const v=this.fleet.find(v=>v.id===p.vehicle&&v.driver===p.id);
    if(!v)return false;
    if(!force&&Math.abs(v.speed)>2.5){v.parking=!v.parking;return false}
    let pt=dismountPoint(this.world,this.mode,v,this.players);
    if(!pt&&!force){
      v.parking=false;this.event('blocked',{id:p.id});return false;
    }
    if(!pt)pt=this.world.safe(v.x,v.z,.86);
    Object.assign(v,{driver:'',speed:0,steer:0,moved:true,parking:false,brake:false});
    Object.assign(p,pt,{vy:0,ground:true,vehicle:0,rider:false,trigger:false,jump:false,
      yaw:v.yaw,pitch:0,fireAt:this.time+.27});
    p.input={...inputBase(),yaw:p.yaw,pitch:0};
    this.world.install(this.fleet);
    this.nav.mask.fill(0);this.nav.cache.clear();
    this.event('exit',{id:p.id,v:v.id,yaw:v.yaw});
    return true;
  }
  driving(p,i){
    const v=this.fleet.find(v=>v.id===p.vehicle&&v.driver===p.id);
    if(!v){p.vehicle=0;p.rider=false;return}
    if(p.disconnected){this.exit(p,true);return}
    const impact=drive(this.world,this.mode,v,i,this.players,STEP);
    Object.assign(p,{x:v.x,z:v.z,y:0,yaw:v.yaw,pitch:0,ads:false,trigger:false,jump:false,run:false,moving:false});
    this.trafficChanged=true;
    if(impact>5.4)this.event('impact',{id:p.id,v:v.id,speed:decimal(impact)});
    if(v.parking&&Math.abs(v.speed)<2)this.exit(p);
  }
  warp(p,pos,b){
    Object.assign(p,pos,{vy:0,ground:true,stairGoal:0,yaw:yawTo(pos,b),pitch:0,action:null});
    p.pitch=b.id==='fangta'?.18:b.id==='gate'?.255:b.floors?.115:.061;
    p.input.yaw=p.yaw;p.input.pitch=p.pitch;this.event('warp',{id:p.id,yaw:p.yaw,pitch:p.pitch});
  }
  command(p,cmd,v){
    if(!p?.alive||this.done||p.down)return;
    if(p.guide&&cmd!=='ping'){
      p.guide=null;
      if(cmd==='use')return;
    }
    if(cmd==='ping'&&this.time-(p.lastPing??-9)>.65){
      let x=clamp(finite(v?.x),BOUNDS.l,BOUNDS.r),z=clamp(finite(v?.z),BOUNDS.t,BOUNDS.b);
      if(!this.world.onSite(x,z))({x,z}=this.world.safe(x,z));
      p.lastPing=this.time;p.mark={x,z,until:this.time+(p.air?55:24)};return;
    }
    if(cmd==='warp'&&this.mode==='explore'&&typeof v==='string'&&v.startsWith('park:')){
      const car=this.fleet.find(q=>q.id===Number(v.slice(5))&&!q.driver);
      if(!car)return;
      const pos=dismountPoint(this.world,this.mode,car,this.players);
      if(!pos)return;
      if(p.vehicle)this.exit(p,true);
      this.warp(p,pos,car);return;
    }
    if(cmd==='warp'&&this.mode==='explore'&&typeof v==='string'&&Object.hasOwn(this.world.byId,v)){
      const b=this.world.byId[v];
      if(p.vehicle)this.exit(p,true);
      if(!b.floors){
        const look={gate:[1,-15],northgate:[0,22],west_gate:[-2,11],dongwubridge:[-74,18]}[v]||[0,10];
        const spot=global(b,...look),pos=this.world.safe(spot.x,spot.z);
        this.warp(p,pos,b);return;
      }
      // Face the actual open doorway. Some long halls back onto a wall or another building.
      let pos;
      for(let d=b.exits[1]+7.5;d>=b.exits[1]+.5;d-=.5){
        const a=global(b,0,d);
        if(!this.world.onSite(a.x,a.z)||this.world.inside(a.x,a.z,.88)||!this.world.free(a.x,0,a.z,.55))continue;
        let clear=true;
        for(let l=.26;l<d-b.exits[1];l+=.26){
          const x=a.x+b.s*l,z=a.z-b.c*l;
          if(!this.world.onSite(x,z)||!this.world.free(x,b.style==='tower'?b.base:0,z,.38)){clear=false;break}
        }
        if(clear){pos=a;break}
      }
      if(!pos){const a=global(b,0,b.exits[1]+2);pos=this.world.safe(a.x,a.z)}
      this.warp(p,pos,b);return;
    }
    if(p.vehicle){
      if(cmd==='use')this.exit(p);
      return;
    }
    if(p.air){
      if(cmd==='jump'||cmd==='use'){
        if(p.air==='plane'){p.air='dive';p.vy=-3;p.pitch=-.78;p.input.pitch=p.pitch}
        else if(p.air==='dive'){p.air='chute';p.vy=-7}
      }
      return;
    }
    if(cmd==='slot'){this.select(p,v===1?1:0);return}
    if(cmd==='loadout'&&Number.isInteger(v)&&v>=0&&v<=4&&!this.br){
      p.loadout=v;
      if(!this.team){p.items[0]=equipment(v);Object.assign(p,p.items[0],{slot:0,action:null,volley:0})}
      return;
    }
    if(cmd==='use'){
      const buddy=this.players.find(q=>this.canRevive(p,q));
      if(buddy){
        if(!buddy.reviver||buddy.reviver===p.id){
          p.buddy=buddy.id;buddy.reviver=p.id;this.begin(p,'revive',2.65);
        }
        return;
      }
      if(!p.action&&this.board(p,nearestVehicle(this.world,p)))return;
      const l=this.nearLoot(p),tower=this.world.byId.fangta,way=towerAction(tower,p);
      if(way&&!l){this.stairAssist(p,tower,way);return}
      this.pickup(p,l);return;
    }
    if(p.action)return;
    const g=GUNS[p.gun];
    if(cmd==='reload'&&p.mag<g.mag&&p.reserve>0)this.begin(p,'reload',g.time);
    if(cmd==='heal'&&p.med>0&&p.hp<100)this.begin(p,'heal',2.35);
    if((cmd==='smoke'||cmd==='flash')&&p[cmd]&&p.fireAt<=this.time){
      if(this.mode!=='explore')p[cmd]--;
      p.fireAt=this.time+.59;
      const a=forward(p.yaw,p.pitch);
      this.grenades.push({t:cmd,...end(p,EYE(p)-.12),vx:a.x*16,vy:a.y*16+4,vz:a.z*16,owner:p.id,at:this.time+1.35});
      this.event('throw',{id:p.id,t:cmd});
    }
  }
  stairAssist(p,b,way){
    const sign=local(b,p.x,p.z).z>0?1:-1;
    const entry=global(b,0,sign*2.68,b.base),top=global(b,0,TOWER.front,towerTop);
    const atDoor=way>0&&p.y<.15;
    const route=this.nav.interior(b,atDoor?entry:p,way>0?top:entry);
    if(atDoor){
      route.unshift(entry);
      if(Math.abs(local(b,p.x,p.z).z)>5.45)route.unshift(global(b,0,sign*5.46));
    }else if(way<0)route.push(global(b,0,sign*6.12));
    p.stairGoal=way;
    p.guide={way,route,until:this.time+24,yaw:p.yaw,pitch:p.pitch};
    p.volley=0;
  }
  guidedInput(p){
    const a=p.guide;
    // Follow physical treads at walking speed. The player stays vulnerable.
    while(a.route.length&&dist(a.route[0],p)<.18&&Math.abs(p.y-a.route[0].y)<.45)a.route.shift();
    if(!a.route.length||this.time>a.until||p.disconnected||p.down){
      p.guide=null;
      if(!a.route.length){
        p.stairGoal=0;
        a.yaw=yawTo(this.world.byId.fangta,p);a.pitch=a.way>0?-.12:0;
        this.event('arrival',{id:p.id,yaw:a.yaw,pitch:a.pitch,way:a.way});
      }
      p.input={...inputBase(),yaw:a.yaw,pitch:a.pitch};
      return p.input;
    }
    const next=a.route[0],dir=yawTo(p,next);
    a.yaw=wrap(a.yaw+clamp(wrap(dir-a.yaw),-.154,.154));
    a.pitch=mix(a.pitch,clamp((next.y-p.y)/Math.max(1,dist(p,next))*.48-.09,-.32,.18),.18);
    return {...inputBase(),yaw:a.yaw,pitch:a.pitch,x:Math.sin(dir-a.yaw),z:Math.cos(dir-a.yaw)};
  }
  updateAction(p){
    if(!p.action)return;
    const q=p.action==='revive'&&this.players.find(t=>t.id===p.buddy);
    if(p.action==='revive'&&(!q||!p.input.interact||!this.canRevive(p,q))){
      if(q)q.reviver='';p.action=null;return;
    }
    if(this.time<p.actionEnd)return;
    if(p.action==='heal'){p.hp=Math.min(100,p.hp+72);p.med--}
    if(p.action==='reload'){
      const n=Math.min(GUNS[p.gun].mag-p.mag,p.reserve);
      p.mag+=n;if(this.mode!=='explore')p.reserve-=n;
    }
    if(q){q.down=0;q.hp=68;q.reviver='';q.shield=this.time+1.25;p.helps++;p.score+=40;this.event('rescue',{id:p.id,who:q.id})}
    p.action=null;
  }
  airborne(p){
    const input=p.input;
    if(p.air==='plane'){
      const f=flight(this.time/FLIGHT_TIME);Object.assign(p,{x:f.x,z:f.z,y:f.y});
      if(this.time>=FLIGHT_TIME||p.bot&&this.time>=p.exit)this.command(p,'jump');
      return;
    }
    if(p.slide){
      const d=dist(p,p.slide),k=Math.min(1,26*STEP/(d||.01));
      p.x=mix(p.x,p.slide.x,k);p.z=mix(p.z,p.slide.z,k);
      if(k===1)p.slide=null;
      return;
    }
    if(p.air==='dive'&&(p.y<52||!p.bot&&p.mark&&dist(p,p.mark)>p.y*1.67&&p.y<139)){p.air='chute';p.vy=-7}
    const open=p.air==='chute',a=input.yaw,c=Math.cos(a),s=Math.sin(a);
    const speed=open?18.6:27,scale=speed/Math.max(1,Math.hypot(input.x,input.z));
    let vx=(input.x*c+input.z*s)*scale,vz=(input.x*s-input.z*c)*scale;
    if(!p.bot&&p.mark&&!input.x&&!input.z){
      const d=dist(p,p.mark),s=clamp(d*.148,0,1)*speed/(d||1);
      vx=(p.mark.x-p.x)*s;vz=(p.mark.z-p.z)*s;
    }
    p.vy=open?(input.dive?-11:-5.65):Math.max(input.dive?-50:-32,p.vy-21*STEP);
    const prevX=p.x,prevZ=p.z;
    p.x=clamp(p.x+vx*STEP,BOUNDS.l,BOUNDS.r);p.z=clamp(p.z+vz*STEP,BOUNDS.t,BOUNDS.b);
    p.y+=p.vy*STEP;
    // Slide out beyond eaves. A player cannot become stranded inside a sealed roof.
    const b=this.world.inside(p.x,p.z,1.05);
    if(b&&p.y<=b.h+4){
      if(this.world.inside(prevX,prevZ,1.05)){
        const u=(p.x-b.x)*b.c+(p.z-b.z)*b.s,v=(p.z-b.z)*b.c-(p.x-b.x)*b.s;
        const dx=b.w/2+2.15-Math.abs(u),dz=b.d/2+2.15-Math.abs(v);
        const exit=dx<dz?global(b,Math.sign(u||1)*(b.w/2+2.15),v):global(b,u,Math.sign(v||1)*(b.d/2+2.15));
        p.slide=this.world.safe(exit.x,exit.z);
        if(p.mark&&this.world.inside(p.mark.x,p.mark.z,1.1)===b)Object.assign(p.mark,p.slide);
        return;
      }
      // Once below an eave, steering into it must never reset the descent.
      p.x=prevX;p.z=prevZ;
    }
    if(p.y<29&&!this.world.onSite(p.x,p.z)){
      if(!this.world.onSite(prevX,prevZ)){p.slide=this.world.safe(p.x,p.z);return}
      p.x=prevX;p.z=prevZ;
    }
    if(p.y<=.01){
      const dest=this.world.safe(p.x,p.z);
      Object.assign(p,dest,{air:'',ground:true,vy:0,shield:this.time+2.3,pitch:0});
      this.event('land',{id:p.id});
    }
  }
  visible(p,q,smoke=true){return visibleBetween(this.world,p,q,smoke&&this.smokes)}
  enemy(a,b){return a!==b&&b.alive&&(!this.team||a.team!==b.team)&&!b.air}
  shoot(p){
    if(p.down||p.air||p.vehicle||p.fireAt>this.time||p.action||!p.mag)return;
    const gun=GUNS[p.gun],bits=gun.pellets||1;
    if(gun.burst&&!p.volley)p.volley=Math.min(p.mag,gun.burst);
    p.mag--;
    if(p.volley)p.volley--;
    p.fireAt=Math.max(this.time-STEP*.8,p.fireAt)+(gun.burst&&!p.volley?gun.recover:gun.delay);
    p.shield=0;p.lastShot=this.time;
    const origin=end(p,EYE(p)),e={id:p.id,g:p.gun,x:decimal(origin.x),y:decimal(origin.y),z:decimal(origin.z)};
    const hits=new Map(),targets=this.mode==='explore'?[]:this.players.filter(q=>this.enemy(p,q));
    for(let i=0;i<bits;i++){
      const dir=shotDirection(p,gun,i,this.rand);
      const {victim,len,distance,head}=trace(this.world,origin,dir,gun.range,targets,this.plates);
      if(!i||victim)Object.assign(e,{miss:!victim&&len>=gun.range,tx:decimal(origin.x+dir.x*len),ty:decimal(origin.y+dir.y*len),tz:decimal(origin.z+dir.z*len)});
      if(victim&&(!victim.shield||victim.shield<=this.time)){
        const hit=hits.get(victim)||{distance,count:0,heads:0};
        hit.count++;if(head)hit.heads++;
        hits.set(victim,hit);
      }
    }
    e.hit=hits.size>0;this.event('shot',e);
    for(const [q,hit]of hits){
      const amount=shotDamage(gun,hit.distance,hit.count,hit.heads);
      if(this.practice){
        const {loss,wear,blocked}=resolveHit(amount,q.armor,q.hp);
        q.hp-=loss;q.armor-=wear;
        if(!q.hp){q.reset=this.time+4;p.score++}
        this.event('hit',{id:p.id,who:q.id,g:p.gun,n:loss,d:Math.round(hit.distance),plate:true,
          blocked,broken:wear>0&&!q.armor,left:q.hp});
      }else this.hurt(q,amount,p,hit.distance,hit.heads>0);
    }
  }
  hurt(p,n,by=null,distance=0,head=false) {
    if(!p.alive||this.mode==='explore'||p.air)return;
    const {loss,wear,blocked}=resolveHit(n,by?p.armor:0,p.hp);
    if(!loss)return;
    p.armor-=wear;
    p.hp-=loss;p.lastHit=this.time;
    if(by)p.guide=null;
    if(p.action==='heal')p.action=null;
    if(by){
      by.damage+=loss;
      const d=Math.round(distance),g=by.gun;
      by.longest=Math.max(by.longest,d);
      const last=p.recap;
      const same=last&&last.id===by.id&&this.time-last.at<=5;
      p.recap={id:by.id,g,d,head,at:this.time,hits:same?last.hits+1:1,loss:loss+(same?last.loss:0),blocked:blocked+(same?last.blocked:0)};
      this.event('hit',{who:p.id,id:by.id,n:loss,d,g,head,blocked,broken:wear>0&&p.armor===0,yaw:yawTo(p,by)});
    }else p.recap=null;
    if(p.hp>0)return;
    p.volley=0;
    if(p.vehicle)this.exit(p,true);
    if(this.team&&!p.down&&by&&this.players.some(a=>a!==p&&a.team===p.team&&a.alive&&!a.down)){
      if(p.action==='revive'){
        const buddy=this.players.find(t=>t.id===p.buddy);if(buddy)buddy.reviver='';
      }
      p.down=this.time+9;p.armor=0;p.hp=50;p.killer=by.id;p.action=null;p.ads=false;p.shield=this.time+1.3;
      this.event('down',{id:by.id,who:p.id,d:p.recap.d,head});by.score+=20;
    }else this.kill(p,by);
  }
  kill(p,by) {
    if(!p.alive)return;
    if(p.vehicle)this.exit(p,true);
    p.alive=false;p.hp=0;p.action=null;p.down=0;p.reviver='';
    p.deaths++;p.killer=by?.id||'';if(by){by.kills++;by.score+=60}
    if(this.team){p.respawn=this.time+4.5;if(by)this.scores[by.team-1]+=1}
    else if(this.br) {
      p.place=this.players.filter(a=>a.alive).length+1;
      const l=this.item(p.items[0].gun===5?'armor':p.items[0].gun,end(p));this.event('drop',{l});
    }
    this.event('kill',{id:by?.id,who:p.id,g:by?(p.recap?.g??by.gun):undefined,d:by?p.recap?.d:undefined,head:!!(by&&p.recap?.head)});
  }
  projectiles(){
    this.smokes=this.smokes.filter(s=>s.until>this.time);
    for(const g of this.grenades) {
      g.vy-=16*STEP;
      const speed=Math.hypot(g.vx,g.vy,g.vz)||1;
      const d=this.world.ray(g.x,g.y,g.z,g.vx/speed,g.vy/speed,g.vz/speed,speed*STEP+.04);
      if(d<speed*STEP+.04){
        if(Math.abs(g.vy)>Math.hypot(g.vx,g.vz)*.54){g.vy*=-.36;g.vx*=.56;g.vz*=.56}
        else {g.vx*=-.42;g.vz*=-.42;g.vy*=.67}
      }else{g.x+=g.vx*STEP;g.y+=g.vy*STEP;g.z+=g.vz*STEP}
      if(g.y<.14){g.y=.14;g.vy=Math.abs(g.vy)*.31;g.vx*=.63;g.vz*=.63}
      if(g.at>this.time)continue;
      if(g.t==='smoke')this.smokes.push({...end(g,.92),until:this.time+10});
      else for(const p of this.players){
        if(!p.alive||p.air||dist3(p,g)>17)continue;
        const d=dist3(end(p,EYE(p)),g);
        if(this.world.ray(p.x,p.y+EYE(p),p.z,(g.x-p.x)/d,(g.y-p.y-EYE(p))/d,(g.z-p.z)/d,d)<d-.16)continue;
        const factor=Math.cos(yawTo(p,g)-p.yaw)>.17?1:.35;
        p.blinded=this.time+clamp(3.6-d*.16,.4,3)*factor;
      }
      this.event('burst',{...end(g),t:g.t});
    }
    this.grenades=this.grenades.filter(g=>g.at>this.time);
  }
  botThink(p) {
    const a=p.ai,i=p.input,r=this.rand,t=this.time;
    if(p.air){
      const d=dist(p,p.drop);
      i.yaw=yawTo(p,p.drop);i.pitch=-.46;i.z=d<.6?0:1;i.x=0;i.dive=d<16;
      if(p.air==='dive'&&d>120)this.command(p,'jump');return;
    }
    if(p.down){i.x=i.z=0;i.fire=false;return}
    if(p.action==='revive'){i.interact=true;i.fire=false;i.x=i.z=0;return}
    i.interact=false;i.fire=false;i.crouch=false;i.ads=false;
    if(p.blinded>t){i.x=.72;i.z=-.2;return}
    if(t>a.scan){
      a.scan=t+.17+r()*.18;
      let best=1e7,enemy=null,buddy=null;
      for(const q of this.players){
        if(!q.alive||q.air||q===p)continue;
        const d=dist3(p,q);
        if(!this.enemy(p,q)){
          if(q.down&&!q.reviver&&d<13&&this.visible(p,q,false))buddy=q;
          continue;
        }
        const reacting=t-p.lastHit<3||t-(q.lastShot??-20)<1.45;
        const sight=this.team?67:p.gun===2&&p.y>10?170:reacting?105:t<70?38:t<145?53:86;
        if(d>Math.min(sight,GUNS[p.gun].range)||q.shield>t||d>best)continue;
        if(d>20&&t-q.lastHit>2&&Math.abs(wrap(yawTo(p,q)-p.yaw))>1.93&&t-p.lastHit>3)continue;
        const cost=d+(q.down?27:0)+(!q.bot?4:0);
        if(cost<best&&this.visible(p,q)){best=cost;enemy=q}
      }
      if(buddy&&(!enemy||best>17)){
        if(this.canRevive(p,buddy)){this.command(p,'use');i.interact=true;i.x=i.z=0;return}
        a.path=[end(buddy)];a.next=t+.5;
      }
      if(a.target!==enemy){a.target=enemy;a.changed=t+(this.difficulty==='hard'?.18:this.difficulty==='easy'?.68:.36)+r()*.32}
      if(this.br){
        const l=this.nearLoot(p);
        if(l&&(typeof l.t!=='number'||p.gun===5||a.tower&&l.t===2))this.pickup(p,l);
      }
    }
    let target=a.target;
    if(target&&!this.enemy(p,target))target=a.target=null;
    if(p.mag===0&&!p.action){
      if(!p.reserve)this.select(p,1);
      if(!p.reserve&&p.slot===1)p.reserve=24;
      this.command(p,'reload');
    }
    if(!target&&p.hp<49&&p.med&&this.time-p.lastHit>1.65)this.command(p,'heal');
    if(!target&&p.mag<GUNS[p.gun].mag*.32&&p.reserve)this.command(p,'reload');
    if(a.towerAt&&t>=a.towerAt&&!a.supply){
      a.towerAt=0;
      if(t<98&&dist(p,this.world.byId.fangta)<155){a.tower=true;a.next=0;a.path=[]}
    }
    if(t>=a.next||!a.path.length&&t>a.lastRoute+.65){
      a.next=t+4.8+r()*3.5;a.lastRoute=t;
      let goal;
      if(this.team){
        const n=this.players.filter(x=>x.team===p.team).indexOf(p);
        const primary=(n%2)^(p.team-1),spot=this.points[primary];
        let point=spot;
        if(spot.owner===p.team&&!spot.contest&&n%4>=2)point=this.points[1-primary];
        goal={x:point.x+r()*3-1.5,y:point.y,z:point.z+r()*2-1};
        if(a.path.length&&dist3(a.goal||goal,goal)<5&&a.block<.8)goal=null;
      }else {
        const inZone=dist(p,this.zone)<this.zone.r*.81;
        const tower=this.world.byId.fangta;
        if(a.tower&&inZone&&t<124&&dist(tower,this.zone)<this.zone.r-12){
          const nest=global(tower,0,TOWER.front,towerTop);
          if(p.y>=towerTop-.12&&dist(p,nest)<.74){
            a.holdUntil??=t+17;
            a.next=t+1;
            if(!target&&t<a.holdUntil)i.yaw=yawTo(tower,nest);
          }else if(!a.path.length||a.block>.6)goal=nest;
        }else a.tower=false;
        if(a.supply){
          if(!inZone||t>a.supply.land+24||dist(a.supply,this.zone)>this.zone.r-8)a.supply=null;
          else goal=a.supply;
        }
        if(!goal&&!a.tower&&inZone&&p.gun===5){
          let best=160;
          for(const l of this.loot)if(typeof l.t==='number'&&l.y<.2&&dist(p,l)<best){best=dist(p,l);goal=l}
        }
        if(!a.tower&&!goal&&inZone&&t<158){
          if(a.path.length&&a.block<.62&&dist(a.goal||p,this.zone)<this.zone.r*.9)return;
          const sector=this.world.buildings.filter(b=>dist(p,b)<105&&dist(b,this.zone)<this.zone.r*.92);
          if(sector.length){
            const b=this.pick(sector),f=r()<.27&&b.floors>1?1:0;
            goal=global(b,(r()-.5)*b.w*.6,0,b.base+b.step*f);
          }
        }
        if(!a.tower&&!goal&&inZone){
          let best=1e4;
          for(const q of this.players)if(this.enemy(p,q)&&dist3(p,q)<best){
            best=dist3(p,q);goal=end(q);
          }
          if(goal&&best>42&&this.zone.r>180){
            goal=this.world.safe(mix(goal.x,this.zone.x,.35),mix(goal.z,this.zone.z,.35));
          }
        }
        if(!a.tower&&(!goal||!inZone)){
          const offset=Math.min(this.zone.r*.26,45);
          goal=this.world.safe(this.zone.x+(r()-.5)*offset,this.zone.z+(r()-.5)*offset);
        }
      }
      if(a.tower&&a.holdUntil&&t>=a.holdUntil){a.tower=false;a.next=0}
      if(goal){
        a.goal=goal;a.path=this.nav.route(p,goal);
      }
    }
    while(a.path.length&&dist(a.path[0],p)<.27&&Math.abs(p.y-a.path[0].y)<.84)a.path.shift();
    const to=a.path[0],dir=to?yawTo(p,to):i.yaw;
    if(target){
      const d=dist(p,target),aim=yawTo(p,target),s=this.difficulty==='easy'?1.7:this.difficulty==='hard'?.57:1;
      const error=(.01+.40/(d+5))*s;
      i.yaw+=clamp(wrap(aim-i.yaw),-.27,.27);
      i.yaw=wrap(i.yaw+error*(r()-.5)*2);
      i.pitch=Math.atan2(target.y+EYE(target)*.74-p.y-EYE(p),d)+(r()-.5)*error*2;
      i.ads=d>17||p.gun===2;i.fire=dist3(p,target)<=GUNS[p.gun].range&&t>=a.changed&&Math.abs(wrap(i.yaw-aim))<.14&&r()<(this.difficulty==='easy'?.17:.43);
      if(t>a.throw&&d>9&&d<27&&this.team){
        a.throw=t+35;
        if(p.hp<45)this.command(p,'smoke');
        else if(r()<.18)this.command(p,'flash');
      }
    }else{
      i.yaw=wrap(i.yaw+clamp(wrap(dir-i.yaw),-.19,.19));i.pitch=0;
    }
    const speed=target&&dist(p,target)<17&&!target.down?.28:1;
    i.run=!target&&(this.team||t>145||dist(p,this.zone)>this.zone.r*.8);i.x=to?Math.sin(dir-i.yaw)*speed:0;i.z=to?Math.cos(dir-i.yaw)*speed:0;
    if(to&&a.prev&&dist(a.prev,p)<.011)a.block+=STEP;else a.block=0;
    a.prev=end(p);
    if(a.block>.45){i.x=(Math.floor(t)%2?1:-1)*.85;p.jump=true}
    if(a.block>1.1){a.block=0;a.next=0;a.path=[]}
  }
  objectives(){
    for(const point of this.points){
      const count=[0,0];
      for(const p of this.players)if(p.alive&&!p.down&&Math.abs(p.y-point.y)<1.02&&dist(p,point)<point.r)count[p.team-1]++;
      point.contest=!!(count[0]&&count[1]);point.count=count;
      if(!point.contest&&(count[0]||count[1])){
        const s=count[0]?1:-1;
        point.level=clamp(point.level+s*STEP*(.17+.054*Math.min(3,count[0]+count[1])),-1,1);
        const before=point.owner;
        if(point.level===1)point.owner=1;
        else if(point.level===-1)point.owner=2;
        else if(point.owner===1&&point.level<=0||point.owner===2&&point.level>=0)point.owner=0;
        if(before!==point.owner){
          this.event('point',{id:point.id,team:point.owner});
          if(point.owner)for(const p of this.players)if(p.alive&&p.team===point.owner&&dist3(p,point)<point.r)p.score+=100;
        }
      }
      if(point.owner&&!point.contest)this.scores[point.owner-1]+=STEP;
    }
    if(this.time>=this.seconds||Math.max(...this.scores)>=this.limit){
      const [a,b]=this.scores.map(Math.floor);
      this.finish(a===b?0:a>b?1:2);
    }
  }
  shrink(){
    const stages=[[0,0,697],[51,0,697],[100,.52,369],[123,.52,369],[180,.82,182],[193,.82,182],[240,.96,83],[251,.96,83],[295,1,28],[317,1,3]];
    let i=1;while(i<stages.length-1&&this.time>stages[i][0])i++;
    const [a,u,r]=stages[i-1],[b,v,s]=stages[i],k=clamp((this.time-a)/(b-a),0,1),t=mix(u,v,k);
    // During the hold, reveal the actual next circle so there is time to move.
    const [,nextU,nextR]=stages[r===s?Math.min(i+1,stages.length-1):i];
    this.zone={x:mix(this.initial.x,this.final.x,t),z:mix(this.initial.z,this.final.z,t),r:mix(r,s,k),closing:r!==s&&this.time<b,until:this.time>=b?this.seconds:b,next:{x:mix(this.initial.x,this.final.x,nextU),z:mix(this.initial.z,this.final.z,nextU),r:nextR}};
    if(this.tick%30===0)for(const p of this.players)if(p.alive&&!p.air&&dist(this.zone,p)>this.zone.r)this.hurt(p,this.time>=309?28:this.time>=235?12:this.time>=152?6:3);
    const remaining=this.players.filter(p=>p.alive);
    if(this.players.length>1&&remaining.length<=1||this.time>this.seconds){
      remaining.sort((p,q)=>(q.hp-p.hp)||(q.kills-p.kills)||dist(p,this.zone)-dist(q,this.zone));
      remaining.forEach((p,i)=>p.place=i+1);
      this.finish(remaining[0]?.id||null);
    }
  }
  finish(winner,reason=''){
    this.done={winner,at:this.time,scores:this.scores.map(Math.floor),reason};
  }
  step(){
    if(this.done)return;
    this.tick++;this.time=this.tick*STEP;
    if(this.br)advanceSupplies(this);
    for(const plate of this.plates)if(!plate.hp&&this.time>=plate.reset){plate.hp=100;plate.armor=plate.maxArmor}
    for(const p of this.players){
      if(!p.alive){
        if(this.team&&this.time>=p.respawn)this.spawn(p);else continue;
      }
      if(p.down&&this.time>p.down){this.kill(p,this.players.find(x=>x.id===p.killer));continue}
      if(p.bot)this.botThink(p);
      else if(this.time-p.lastPacket>.48||p.disconnected)p.input={...inputBase(),yaw:p.yaw,pitch:p.pitch};
      const i=p.guide?this.guidedInput(p):p.input;
      if(p.mark&&p.mark.until<this.time)p.mark=null;
      if(p.vehicle){this.driving(p,i);continue}
      p.yaw=i.yaw;p.pitch=i.pitch;p.ads=i.ads&&!p.down&&!p.action;p.run=i.run&&!p.ads;p.moving=Math.hypot(i.x,i.z)>.12;
      if(p.air){this.airborne(p);p.trigger=false;p.jump=false;continue}
      this.updateAction(p);
      move(this.world,p,{...i,jump:p.jump},STEP,this.mode);p.jump=false;
      if(i.fire||p.trigger||p.volley)this.shoot(p);p.trigger=false;
      if(!p.mag&&p.reserve&&!p.action)this.command(p,'reload');
    }
    if(this.trafficChanged){this.world.install(this.fleet);this.trafficChanged=false}
    this.projectiles();
    if(this.team)this.objectives();if(this.br)this.shrink();
    if(this.events.length>600)this.events.splice(0,this.events.length-400);
  }
  roster(){return this.players.map(p=>({id:p.id,name:p.name,bot:p.bot,team:p.team,off:!!p.disconnected}))}
  snapshot(){
    return {type:'frame',...(this.cargo.length&&{cargo:this.cargo.map(({x,z,start,land,id,wave})=>({x,z,start,land,id,wave}))}),...(this.practice&&{plates:this.plates.map(t=>({...t}))}),rides:stateOf(this.fleet),t:decimal(this.time),scores:this.scores.map(Math.floor),points:this.points.map(p=>({owner:p.owner,level:decimal(p.level),contest:p.contest})),zone:this.zone,done:this.done,
      players:this.players.map(p=>({id:p.id,x:decimal(p.x),y:decimal(p.y),z:decimal(p.z),yaw:angled(p.yaw),pitch:angled(p.pitch),vy:decimal(p.vy),hp:Math.ceil(p.hp),armor:Math.ceil(p.armor),gun:p.gun,kills:p.kills,deaths:p.deaths,score:p.score,helps:p.helps,
      ...(p.guide&&{guide:p.guide.way}),...(p.stairGoal&&{stairGoal:p.stairGoal}),...(p.vehicle&&{vehicle:p.vehicle,rider:p.rider}),...(p.ads&&{ads:true}),...(p.run&&{run:true}),...(p.crouch&&{crouch:true}),...(p.moving&&{moving:true}),...(p.down&&{down:decimal(p.down)}),...(p.mark&&{mark:p.mark}),...(p.air&&{air:p.air}),
      ...(p.shield>this.time&&{shield:true}),...(p.action&&{action:p.action,until:decimal(p.actionEnd),start:decimal(p.actionStart)}),...(p.place&&{place:p.place}),...(!p.alive&&{out:true,killer:p.killer,respawn:decimal(p.respawn)})})),
      smokes:this.smokes,grenades:this.grenades.map(g=>({...end(g),t:g.t})),events:this.events.splice(0)};
  }
  personal(p){
    return {seq:p.seq,mag:p.mag,reserve:p.reserve,slot:p.slot,main:p.items[0].gun,med:p.med,smoke:p.smoke,flash:p.flash,ground:p.ground,blind:decimal(p.blinded),reviver:p.reviver,damage:p.damage,longest:p.longest,...(!p.alive&&p.recap&&{recap:p.recap})};
  }
}
