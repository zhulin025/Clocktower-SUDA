import * as T from 'three';
import {clipCamera,cameraNear} from './camera.js';
import {audibleStep} from '/shared/footsteps.js';
import {Campus,move} from '/shared/world.js';
import {scopePower,sightFov,MAX_RANGE,clamp,mix,wrap,dist3,EYE,GUNS,STEP,flight,FLIGHT_TIME,forward} from '/shared/rules.js';
import {Environment} from './environment.js';
import {atlas} from './surface.js';
import {Hands,actor,fighter} from './models.js';
import {HUD} from './hud.js';
import {Controller} from './input.js';
import {createFleet,syncFleet} from '/shared/vehicles.js';
import {MotorPool} from './vehicles.js';
import {Effects} from './effects.js';

const $=id=>document.getElementById(id);
const teamOf=(room,id)=>room?.roster.find(q=>q.id===id)?.team||0;
const nextFrame=()=>new Promise(resolve=>{requestAnimationFrame(resolve);setTimeout(resolve,60)});
const fine=(a,b,k)=>a+(b-a)*k;
export async function createGame(props){
  const game=new Game(props);
  await game.initialise();
  return game;
}
class Game{
  constructor(props){
    Object.assign(this,props);
    this.running=false;this.rtt=0;this.raf=0;this.high=true;this.scale=1;
    this.loop=this.loop.bind(this);this.actors=new Map;this.owned=[];this.pool=new Map;
    this.camera=new T.PerspectiveCamera(this.opts.fov,1,.04,1800);this.camera.rotation.order='YXZ';
    this.scene=new T.Scene();
    this.renderer=new T.WebGLRenderer({canvas:$('gl'),antialias:false,alpha:false,powerPreference:'high-performance'});
    this.renderer.localClippingEnabled=true;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    this.renderer.autoClear=false;this.renderer.info.autoReset=false;
    this.renderer.shadowMap.autoUpdate=false;
    this.renderer.shadowMap.needsUpdate=true;
    this.base=new Campus(this.data);this.world=this.base.withFleet([]);this.motors=new MotorPool(this.scene);
    this.hud=new HUD(this.world);
    this.controls=new Controller(this);this.hud.touch=this.controls.mobile;
    this.hands=new Hands();this.fx=new Effects(this.scene,this.world);
    this.plane=fighter();this.scene.add(this.plane);
    this.plane.visible=false;
    const jet=new T.MeshBasicMaterial({color:0xdee5ed,transparent:true,opacity:.225,depthWrite:false});
    for(const x of [-5.6,5.6]){
      const trail=new T.Mesh(new T.CylinderGeometry(.031,.216,26,8),jet);
      trail.position.set(x,.03,16);trail.rotation.x=-Math.PI/2;this.plane.add(trail);
    }
    this.settings(this.opts);
    window.addEventListener('resize',()=>this.resize());
    $('gl').addEventListener('webglcontextlost',e=>{
      e.preventDefault();this.contextLost=true;this.controls.clear();
      this.notice('图形资源中断，正在重建场景',5000);
    });
    $('gl').addEventListener('webglcontextrestored',()=>{
      // Three rebuilds the GL state. Preserve any active menu or pause.
      this.contextLost=false;this.high=false;this.quality='auto';this.scale=.8;
      this.renderer.shadowMap.autoUpdate=false;this.renderer.shadowMap.needsUpdate=true;
      this.resize();this.notice('图形资源已恢复');
    });
    this.timer=setInterval(()=>{if(this.running&&this.controls.enabled())this.submit()},1000/30);
  }
  async initialise(){
    this.progress(.26,'创建建筑与楼层');await nextFrame();
    const mat=await atlas();
    this.progress(.41,'铺设道路与植被');await nextFrame();
    this.env=new Environment(this.scene,this.world,mat);
    await this.env.buildings.prime(this.progress);
    this.progress(.96,'准备就绪');await nextFrame();
  }
  settings(opts){
    this.opts=opts;
    if(this.quality===opts.quality&&this.quality)return;
    this.quality=opts.quality||'auto';this.high=this.quality==='high';
    this.scale=this.high?1.65:this.quality==='low'?.88:1.25;
    this.stable=0;this.resize();
  }
  resize(){
    const w=innerWidth,h=innerHeight;
    if(!w||!h||this.contextLost)return;
    const pixels=this.high?1650000:this.quality==='low'?700000:1100000;
    const pixel=Math.min(devicePixelRatio||1,this.scale,Math.sqrt(pixels/(w*h)));
    this.renderer.setDrawingBufferSize(w,h,pixel);
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
  }
  release(id){
    const a=this.actors.get(id);if(!a)return;
    this.scene.remove(a.body.root);
    if(!this.pool.has(a.team))this.pool.set(a.team,[]);
    this.pool.get(a.team).push(a.body);this.actors.delete(id);
  }
  async start(room,me,msg,progress){
    this.stop();
    this.room=room;this.me=me;this.seconds=msg.seconds;this.mode=room.setup.mode;
    this.optics=0;this.watch='';this.lastShot=0;this.kick=0;this.lastStep=0;this.nextFootfall=0;this.f=null;this.self=null;this.body=null;this.lastLand=0;this.prev=null;this.history=[];
    const classic=!room.offline&&room.setup.rules!=='1.2';
    if(classic!==this.base.classic){
      this.base=new Campus(this.data,classic);
      this.world=this.base.withFleet([]);
      this.fx.world=this.env.w=this.world;
      this.env.buildings.useCampus(this.world);
      this.env.surrounds.then(wall=>{if(wall)wall.visible=classic});
      this.hud.setCampus(this.world);
    }
    this.fleet=createFleet(this.base,this.mode);this.world.install(this.fleet);
    this.motors.reset(this.fleet);this.orbit=0;this.tilt=-.238;this.looked=0;
    this.loot=[...msg.loot];this.fx.reset(msg.loot);
    this.hud.reset(room,me,msg.seconds);this.controls.start();
    this.audio.wake();this.running=true;this.lastClock=performance.now();this.avg=0;this.cnt=0;this.perfTick=performance.now();this.lastShadow=0;
    this.firstDraw=true;this.lastFlight=null;this.stable=0;this.hands.reset();
    this.raf=requestAnimationFrame(this.loop);
    this.send({type:'ready'});
  }
  stop(){
    cancelAnimationFrame(this.raf);this.running=false;this.controls.stop();
    for(const id of [...this.actors.keys()])this.release(id);
    this.audio.wind(0);this.audio.engine(null);this.plane.visible=false;
  }
  resume(lock){this.controls.resume(lock)}
  block(v){this.controls.block(v)}
  updateRoom(r){
    this.room=r;this.hud.room=r;
    if(this.lastDone&&r.host===this.me)this.lastDone=null;
  }
  act(cmd,value){if(this.running&&!this.f?.done)this.send({type:'do',cmd,value})}
  chat(m){this.hud.chat(m)}
  toggleMap(){this.controls.toggleMap()}
  ping(t){this.rtt=t}
  scoreboard(f){return this.hud.scoreboard(f)}
  watchNext(){
    if(!this.self?.out)return;
    const list=this.f.players.filter(a=>!a.out&&(!this.self.team||teamOf(this.room,a.id)===this.self.team));
    this.watch=list[(list.findIndex(a=>a.id===this.watch)+1)%list.length]?.id||'';
  }
  submit(){
    if(!this.self||this.self.out||!this.controls.enabled()||!this.running||this.f.done)return;
    const v=this.controls.v,input={type:'in',...v,seq:++this.controls.seq};
    this.send(input);
    this.history.push({...input,ts:performance.now()});
    if(this.history.length>10)this.history.shift();
    v.tap=false;v.jump=false;
  }
  frame(f){
    if(!this.running)return;
    const p=f.players.find(x=>x.id===this.me);if(!p)return;
    const now=performance.now(),old=this.self;
    const respawn=!old||old.out&&!p.out||old.air&&!p.air;
    p.team=teamOf(this.room,this.me);
    this.received=now;
    this.f=f;this.self=p;
    if(f.rides?.length){syncFleet(this.fleet,f.rides);this.world.install(this.fleet)}
    if((old?.vehicle||0)!==(p.vehicle||0)){
      Object.assign(this.controls.v,{yaw:p.yaw,pitch:0,ads:false,crouch:false,brake:false,fire:false,jump:false,tap:false});
      this.history=[];this.local={...p};this.viewY=p.y+EYE(p);this.orbit=0;this.tilt=-.238;this.looked=0;
      this.hands.reset();this.audio.click();this.kick=0;
      if(p.vehicle)this.hud.note(this.controls.mobile?'摇杆驾驶 · 滑动环视 · 轻点下车':'W / S 前进倒车　A / D 转向　空格刹车　E 下车',3250);
    }
    if(respawn){
      this.kick=0;this.hands.reset();
      this.controls.v.yaw=p.yaw;this.controls.v.pitch=p.air==='plane'?-.34:p.pitch;
      this.history=[];this.local={...p};this.viewY=p.y+EYE(p);this.watch='';
      this.controls.tip();this.lastLand=now;
      if(!old){
        if(this.base.classic)this.hud.note('旧版房间 · 沿用原地图和伤害',3600);
        else if(this.mode==='control')this.hud.note('占领二层据点　A 钟楼 / B 精正楼',4500);
        else if(this.room.setup.practice)this.hud.note(this.controls.mobile?'轻点瞄准开镜 · 轻点倍率切换':'按住右键开镜 · V 切换 4× / 8×',3800);
        else if(this.mode==='explore')this.hud.note(this.controls.mobile?'轻点左上角地图选择建筑':'按 M 选择建筑传送',3800);
      }
    }
    if(p.guide&&!old?.guide){this.controls.v.crouch=false;this.controls.v.ads=false}
    if(old?.guide&&!p.guide&&!p.out){
      this.controls.v.yaw=p.yaw;this.controls.v.pitch=p.pitch;
    }
    if(old?.air==='plane'&&p.air!=='plane')this.controls.v.pitch=-.66;
    if(old&&(old.out!==p.out||!!old.down!==!!p.down)){
      this.controls.clear();this.controls.tip();
    }
    if(p.action==='reload'&&old?.action!=='reload')this.audio.click();
    if(p.out&&!this.watch)this.watchNext();
    if(this.mode!=='explore'&&now>=this.nextFootfall&&f.me.blind<=f.t){
      const cue=audibleStep(this.world,p,f.players,q=>this.mode==='control'&&p.team===teamOf(this.room,q.id));
      if(cue){
        this.audio.step(cue.inside,cue.gain,cue.pan);
        this.nextFootfall=now+cue.delay;
        this.hud.footfall(cue.label,now);
      }
    }
    if(p.out&&this.watch&&!f.players.some(q=>q.id===this.watch&&!q.out))this.watchNext();
    this.history=this.history.filter(a=>a.seq>f.me.seq&&now-a.ts<205);
    const predicted={...p,ground:f.me.ground};
    if(!p.air&&!p.out&&!p.down&&!p.vehicle&&!p.guide){
      for(const a of this.history)move(this.world,predicted,a,STEP,this.mode);
    }
    this.target=predicted;
    if(!this.local||respawn||dist3(this.local,predicted)>4){
      this.local={...predicted};this.viewY=predicted.y+EYE(predicted);this.env.last=-5;
    }
    for(const q of f.players){
      let a=this.actors.get(q.id),team=teamOf(this.room,q.id)||2;
      if(!a||a.team!==team){
        if(a)this.release(q.id);
        const body=this.pool.get(team)?.pop()||actor(team);
        a={team,body,pos:{...q}};this.scene.add(a.body.root);this.actors.set(q.id,a);
      }
    }
    for(const id of [...this.actors.keys()])if(!f.players.some(p=>p.id===id))this.release(id);
    for(const e of f.events){
      const mine=e.id===this.me;
      if(e.type==='impact'&&mine)this.audio.impact();
      if(e.type==='blocked'&&mine)this.hud.note('两侧空间不足，请移到开阔处下车');
      if(e.type==='throw'&&mine)this.hands.toss();
      if(e.type==='warp'&&mine){this.controls.v.yaw=e.yaw;this.controls.v.pitch=e.pitch??.07;this.local={...p};this.history=[]}
      if(e.type==='arrival'&&mine){
        this.controls.v.yaw=e.yaw;this.controls.v.pitch=e.pitch;
        this.hud.note(e.way>0?'方塔望台 · 靠窗观察，蹲下隐蔽':'已下塔',1800);
      }
      if(e.type==='shot'){
        const d=dist3(p,e);
        if(d<(e.g===2?MAX_RANGE:195)){
          this.audio.gun(e.g,mine?0:d,Math.sin(Math.atan2(e.x-p.x,p.z-e.z)-this.controls.v.yaw));
          this.fx.trace(e,p,mine);
        }
        if(mine){
          this.hands.shoot();this.kick+=GUNS[e.g].kick*(p.ads?.52:.93);
          this.lastShot=now;
        }
      }
      if(e.type==='burst'&&dist3(p,e)<65){
        this.audio.burst(1/(1+dist3(e,p)*.126));if(f.me.blind>f.t)this.audio.flash();
      }
      if(e.type==='loot'){this.loot=this.loot.filter(v=>v.id!==e.remove);this.fx.remove(e.remove)}
      if(e.type==='drop'||e.extra){
        const l=e.l||e.extra;if(l&&!this.fx.boxes.has(l.id)){this.loot.push(l);this.fx.add(l)}
      }
      this.hud.event(e,p,this.audio);
    }
    if(f.done){this.lastDone=f;cancelAnimationFrame(this.raf);this.audio.wind(0);this.audio.engine(null)}
  }
  // A short, bounded reconciliation window keeps the first-person camera responsive.
  interpolate(dt,now,t){
    const me=this.self,c=this.controls.v,f=this.f;
    const smoothing=1-Math.exp(-dt*22);
    const follow=me.out&&f.players.find(a=>a.id===this.watch&&!a.out);
    const focus=follow||me;
    const point=this.target,local=this.local;
    const ext=clamp((now-this.received)/1000,0,.094);
    const future={...point};
    if(me.guide){
      const k=1-Math.exp(-dt*13);
      c.yaw=wrap(c.yaw+wrap(me.yaw-c.yaw)*k);c.pitch=mix(c.pitch,me.pitch,k);
    }
    if(!f.waiting&&!me.guide&&!me.air&&!me.out&&!me.vehicle&&this.controls.enabled()&&!me.down&&ext>0){
      move(this.world,future,c,Math.min(STEP,ext),this.mode);
      if(ext>STEP)move(this.world,future,c,Math.min(STEP,ext-STEP),this.mode);
    }
    if(me.air==='plane')Object.assign(future,flight(t/FLIGHT_TIME));
    const factor=me.air==='plane'?1:smoothing;
    local.x=fine(local.x,future.x,factor);local.z=fine(local.z,future.z,factor);local.y=fine(local.y,future.y,factor);
    const a=this.actors.get(focus.id);
    for(const q of f.players){
      const item=this.actors.get(q.id),s=item.pos;
      const k=dist3(s,q)>5?1:1-Math.exp(-dt*17);
      s.x=fine(s.x,q.x,k);s.y=fine(s.y,q.y,k);s.z=fine(s.z,q.z,k);
      s.yaw=wrap(s.yaw+wrap(q.yaw-s.yaw)*k);s.pitch=fine(s.pitch,q.pitch,k);
      const show=!q.vehicle&&(q.id!==focus.id||!!q.air);
      if(!show||q.out||dist3(q,me.out?focus:local)>MAX_RANGE+15)item.body.root.visible=false;
      else item.body.update({...q,x:s.x,z:s.z,y:s.y,yaw:s.yaw,pitch:s.pitch},t);
    }
    this.viewAnchor=focus;
    const p={...focus,ground:f.me.ground};
    if(!follow)Object.assign(p,{x:local.x,y:local.y,z:local.z,yaw:c.yaw,pitch:c.pitch});
    else Object.assign(p,{x:a.pos.x,z:a.pos.z,y:a.pos.y,yaw:a.pos.yaw,pitch:a.pos.pitch});
    this.motors.update(p,dt,id=>teamOf(this.room,id)||2);
    if(p.vehicle){
      const v=this.motors.at(p.vehicle);
      if(v){Object.assign(p,{x:v.x,z:v.z,yaw:v.yaw,pitch:0});c.yaw=v.yaw}
    }
    return p;
  }
  view(p,t,dt,now){
    const cam=this.camera,c=this.controls.v;
    this.plane.visible=this.mode==='survival'&&t<FLIGHT_TIME+4;
    if(this.plane.visible){
      const pos=flight(t/FLIGHT_TIME);this.plane.position.copy(pos);this.plane.rotation.set(.035,-pos.yaw,Math.sin(t*.7)*.037,'YXZ');
    }
    const watch=!!this.self.out,ads=!!(watch?p.ads:c.ads)&&!p.action&&!p.air&&!p.down&&!p.vehicle;
    const power=ads?scopePower(p.gun,!watch&&this.controls.lowZoom):1;
    let fov=sightFov(this.opts.fov,power);
    this.optics=mix(this.optics,ads&&p.gun===2?1:0,1-Math.exp(-dt*14));
    let yaw=p.yaw,pitch=p.pitch+this.kick;
    const ride=p.vehicle&&this.motors.at(p.vehicle);
    this.audio.engine(ride);
    if(ride){
      const speed=Math.abs(ride.speed),car=ride.type==='car';
      if(now-this.looked>1180&&speed>1){
        this.orbit*=Math.exp(-dt*4.5);this.tilt=mix(this.tilt,-.222,1-Math.exp(-dt*5));
      }
      yaw=wrap(ride.yaw+this.orbit);pitch=this.tilt;
      const backward=forward(yaw,pitch),gap=(car?6.9:4.96)+speed*.041,height=car?1.34:1.48;
      const wall=this.base.ray(ride.x,height,ride.z,-backward.x,-backward.y,-backward.z,gap,null,.21);
      const distance=Math.min(wall,gap);
      const lift=(1-clamp(distance/(car?3.86:2.3),0,1))*.92;
      cam.position.set(ride.x-backward.x*distance,height-backward.y*distance+lift,ride.z-backward.z*distance);
      // A second sweep includes the upward lift, which can hit a lintel.
      clipCamera(this.base,ride.x,height,ride.z,cam.position,.21);
      fov=(car?63:66)+Math.min(12,speed*.48);
      this.audio.wind(speed/98);
    }else if(p.air){
      const jet=p.air==='plane',dir=forward(yaw);
      pitch=jet?clamp(pitch,-1.25,-.115):clamp(pitch,-1.25,-.22);
      const gap=jet?24:p.air==='chute'?9.65:8.35;
      const h=jet?3.2:1.85;
      cam.position.set(p.x-dir.x*gap*Math.cos(pitch),p.y+h-gap*Math.sin(pitch),p.z-dir.z*gap*Math.cos(pitch));
      if(!jet){
        clipCamera(this.world,p.x,p.y+h,p.z,cam.position,.25);
        const player=this.actors.get(p.id);
        if(player&&Math.hypot(cam.position.x-p.x,cam.position.y-p.y-h,cam.position.z-p.z)<1.3)player.body.root.visible=false;
      }
      fov=jet?68:79;
      this.audio.wind(jet?.72:p.air==='dive'?.95:.37);
    }else{
      this.audio.wind(0);
      const wanted=p.y+EYE(p);
      if(Math.abs(wanted-this.viewY)>1.16||watch)this.viewY=wanted;
      else this.viewY=mix(this.viewY,wanted,1-Math.exp(-dt*23));
      const move=p.moving&&p.ground!==false;
      const wave=move?Math.sin(now*(p.run?.018:.014))*(ads?.007:.022):0;
      if(move&&!p.down&&now-this.lastStep>(p.run?323:448)){
        this.audio.step(!!this.world.inside(p.x,p.z));this.lastStep=now;
      }
      cam.position.set(p.x,this.viewY+wave,p.z);
      const origin=this.viewAnchor;
      if(clipCamera(this.world,origin.x,origin.y+EYE(origin),origin.z,cam.position)){
        // Never blend through a jamb after a correction, vault or crouch.
        p.x=cam.position.x;p.z=cam.position.z;this.viewY=cam.position.y-wave;
        if(!watch){this.local.x=p.x;this.local.z=p.z}
      }
      if(!ads){
        const a=forward(yaw,pitch),limit=p.gun===5?.55:.87;
        const proximity=this.world.ray(p.x,cam.position.y,p.z,a.x,a.y,a.z,limit,null,.045);
        p.wall=clamp((limit-proximity)/(limit-.30),0,1);
      }
      if(p.run&&move&&!ads)fov+=3.8;
    }
    this.kick*=Math.exp(-dt*14);
    cam.rotation.set(pitch,-yaw,0,'YXZ');
    cam.fov=mix(cam.fov,fov,1-Math.exp(-dt*19));
    cam.near=p.air==='plane'?2.5:cameraNear(cam.fov,cam.aspect,ride?.21:p.air?.25:undefined);
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    return ads;
  }
  loop(now){
    if(!this.running)return;
    this.raf=requestAnimationFrame(this.loop);
    if(!this.f||document.hidden||this.contextLost||!this.self||now-this.lastClock<14)return;
    // Snapshot reception remains live in LAN rooms while the menu is open.
    if(this.controls.blocked&&(this.room.offline||this.room.code==='单机'||this.f.done))return;
    if(now-this.lastClock>500){this.cnt=0;this.perfTick=now;this.stable=0}
    const dt=clamp((now-this.lastClock)/1000,.001,.088);this.lastClock=now;
    const f=this.f,t=f.t+clamp((now-this.received)/1000,0,.14);
    this.controls.lookKeys(dt);
    const p=this.interpolate(dt,now,t);
    const ads=this.view(p,t,dt,now);
    this.env.update(p,f,this.mode,this.high,t,false,this.optics);
    this.fx.update(f,p,t,now);
    this.hud.update(p,f,this.camera,this.loot,t,this.self.out?{ads}:this.controls.v,now,this.rtt,!this.self.out&&this.controls.lowZoom);
    const action=p.vehicle?'driving':p.air;
    if(this.controls.mobile&&this.lastFlight!==action){
      this.lastFlight=action;document.querySelector('[data-touch=jump]').textContent=p.vehicle?'刹车':p.air==='plane'?'跳伞':p.air==='dive'?'开伞':p.air?'滑翔':'跳跃';
    }
    const r=this.renderer;
    if(now-this.lastShadow>106){r.shadowMap.needsUpdate=true;this.lastShadow=now}
    r.info.reset();r.clear();r.render(this.scene,this.camera);
    if(this.firstDraw&&r.info.render.calls>0){
      this.firstDraw=false;
      const models=this.env.buildings.entries.filter(entry=>entry.model).length;
      this.report?.('rendered',this.mode+' / '+models+' GLB / '+r.info.render.triangles+' triangles');
    }
    if(!p.vehicle&&(!this.self.out||this.watch))this.hands.draw(r,p,teamOf(this.room,p.id)||2,t,dt,ads,!!this.world.inside(p.x,p.z),this.camera.aspect);
    this.cnt++;
    if(now-this.perfTick>2200){
      this.avg=Math.round(this.cnt*1000/(now-this.perfTick));this.cnt=0;this.perfTick=now;
      if(this.quality==='auto'){
        // A stable 30 Hz (Low Power Mode) should not trigger downsampling.
        this.stable=this.avg>=46?this.stable+1:0;
        if(this.avg<26&&this.scale>.72){
          this.scale=Math.max(.72,this.scale-.14);this.resize();
        }else if(this.stable>=3&&this.scale<1.25){
          this.scale=Math.min(1.25,this.scale+.08);this.stable=0;this.resize();
        }
      }
    }
  }
}
