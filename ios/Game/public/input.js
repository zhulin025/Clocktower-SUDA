import {clamp,inputBase,scopePower,wrap} from '/shared/rules.js';
import {icon} from './icons.js';
const $=s=>document.getElementById(s);
export class Controller{
  constructor(game){
    this.game=game;this.v=inputBase();this.keys=new Set();this.touch=new Map;this.blocked=true;
    this.look=$('look');this.seq=0;this.opened=false;this.active=false;
    // Keep touch controls even when a mouse is connected.
    this.mobile=true;
    const m=$('mobile');
    m.innerHTML='<div id="stick"><i></i></div>'+[
      ['shoot',icon('target',35)],['ads','瞄准'],['zoom','4×'],['jump','跳跃'],['use','互动'],['med','急救'],['reload','换弹'],['switch','切枪'],['crouch','蹲'],['smoke','烟'],['flash','闪'],['map','地图']
    ].map(([k,s])=>'<button class="touchBtn" data-touch="'+k+'">'+s+'</button>').join('');
    m.querySelector('[data-touch=shoot]').setAttribute('aria-label','射击');
    $('stick').setAttribute('aria-label','移动摇杆');
    m.querySelector('[data-touch=zoom]').hidden=true;
    document.body.classList.toggle('touch',this.mobile);
    m.addEventListener('pointerdown',e=>this.mobileDown(e));
    m.addEventListener('pointermove',e=>this.mobileMove(e));
    // Release even when a button is hidden (death, vehicle, parachute transition).
    for(const event of ['pointerup','pointercancel','lostpointercapture']){
      window.addEventListener(event,e=>{this.mobileUp(e);this.up(e)});
    }
    this.look.addEventListener('pointerdown',e=>this.down(e));
    this.look.addEventListener('pointermove',e=>this.drag(e));
    window.addEventListener('mousemove',e=>{
      if(this.enabled()&&(this.locked()||this.freeAim&&e.target===this.look&&!this.mobile))this.rotate(e.movementX,e.movementY);
    });
    document.addEventListener('pointerlockchange',()=>{
      if(!this.active)return;
      if(this.locked())this.everLocked=true;
      else if(!this.blocked&&!this.opened&&!this.chatting&&this.everLocked){
        this.clear();this.game.pause();
      }
      this.tip();
    });
    this.look.addEventListener('wheel',e=>{
      if(!this.enabled()||!e.deltaY)return;
      if(this.v.ads&&this.game.self?.gun===2){this.lowZoom=e.deltaY>0;return}
      if(performance.now()-(this.lastWheel??-1e3)<210)return;
      this.lastWheel=performance.now();this.game.act('slot',this.game.f?.me.slot===0?1:0);
    },{passive:true});
    document.addEventListener('contextmenu',e=>{if(this.active)e.preventDefault()});
    window.addEventListener('keydown',e=>this.key(e,true));
    window.addEventListener('keyup',e=>this.key(e,false));
    window.addEventListener('blur',()=>this.clear());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.clear()});
    $('minimap').addEventListener('click',()=>this.toggleMap());
    $('match').addEventListener('click',()=>{
      if(this.mobile&&this.enabled()&&this.game.mode!=='explore')$('scores').hidden=!$('scores').hidden;
    });
    $('scores').addEventListener('click',()=>{$('scores').hidden=true});
    $('bigmap').addEventListener('pointerdown',e=>{
      if(!this.opened)return;
      const radar=game.hud.radar;
      if(!radar.last)return;
      const p=radar.locate(e);
      this.choose(game.room.setup.mode==='explore'?radar.nearest(p):p);
    });
    $('tactical').addEventListener('click',e=>{if(e.target===$('tactical'))this.toggleMap()});
  }
  locked(){return document.pointerLockElement===this.look}
  enabled(){return this.active&&!this.game.contextLost&&!this.blocked&&!this.opened&&!this.chatting}
  rotate(dx,dy,touch=false){
    const power=this.v.ads&&this.game.self?scopePower(this.game.self.gun,this.lowZoom):1;
    const k=this.game.opts.sensitivity*(touch?.0043:.0021)/power;
    if(this.game.self?.vehicle){
      if(dx||dy){
        this.game.orbit=wrap(this.game.orbit+clamp(dx,-200,200)*k);
        this.game.tilt=clamp(this.game.tilt-clamp(dy,-200,200)*k,-.85,.028);
        this.game.looked=performance.now();
      }
      return;
    }
    this.v.yaw=wrap(this.v.yaw+clamp(dx,-195,195)*k);
    this.v.pitch=clamp(this.v.pitch-clamp(dy,-195,195)*k,-1.457,1.437);
  }
  tip(){$('resumeTip').hidden=!this.enabled()||this.mobile||this.locked()||!!this.game.self?.out||this.freeAim}
  lock(){
    if(this.mobile||!this.enabled()||this.locked())return;
    const fallback=()=>{this.freeAim=true;this.tip();this.game.hud.note('移动鼠标或方向键转向 · 左键射击',2150)};
    if(!this.look.requestPointerLock){fallback();return}
    try{this.look.requestPointerLock()?.catch(fallback)}catch{fallback()}
  }
  unlock(){if(this.locked())document.exitPointerLock()}
  hideMap(){$('findPlace').blur();this.opened=false;$('tactical').hidden=true}
  choose(p){
    if(!this.opened)return;
    const game=this.game;
    if(game.room.setup.mode==='explore')game.act('warp',p.id);
    else {
      game.act('ping',{x:p.x,z:p.z});
      if(p.name)game.hud.note('已标记 · '+p.name);
    }
    $('findPlace').blur();this.toggleMap();
  }
  toggleMap(){
    if(!this.active||this.blocked||this.chatting)return;
    if(this.opened){
      this.hideMap();this.lock();this.tip();
    }else{
      this.opened=true;$('tactical').hidden=false;
      this.game.hud.radar.menu(this.game.room.setup.mode,p=>this.choose(p));this.clear();this.unlock();this.tip();
      if(this.game.self&&this.game.f)this.game.hud.radar.draw(this.game.self,this.game.f,this.game.room,this.game.me,true);
    }
  }
  clear(){
    this.keys.clear();this.touch.clear();this.joy=null;this.pointer=null;this.dragging=null;this.tab=false;
    Object.assign(this.v,{x:0,z:0,brake:false,fire:false,ads:false,run:false,dive:false,jump:false,crouch:false,interact:false,tap:false});
    $('scores').hidden=true;$('stick').firstElementChild.style.transform='';$('mobile').querySelectorAll('.held').forEach(b=>b.classList.remove('held'));
    if(this.active)this.game.send({type:'in',...this.v,seq:++this.seq});
  }
  start(){this.clear();this.lowZoom=false;this.active=true;this.hideMap();this.everLocked=false;this.freeAim=false;this.blocked=true;this.seq=0}
  stop(){this.blocked=true;this.active=false;this.clear();this.hideMap();this.unlock();this.endChat(false);this.tip()}
  block(v){this.blocked=v;if(v){this.hideMap();this.endChat(false);this.clear();this.unlock()}this.tip()}
  resume(lock){this.blocked=false;if(lock)this.lock();this.tip()}
  down(e){
    if(!this.enabled())return;
    this.game.audio.wake();
    if(e.pointerType==='touch'||this.mobile){
      if(this.pointer)return;
      this.pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
      if(this.look.hasPointerCapture(e.pointerId)===false)this.look.setPointerCapture(e.pointerId);
      return;
    }
    if(!this.locked()&&!this.freeAim){this.lock();return}
    
    if(e.button===0){
      if(this.game.self?.out){this.game.watchNext();return}
      this.fire();
    }else if(e.button===2)this.v.ads=true;
  }
  drag(e){
    const p=this.pointer||this.dragging;
    if(!this.enabled()||!p||p.id!==e.pointerId)return;
    this.rotate(e.clientX-p.x,e.clientY-p.y,e.pointerType==='touch');p.x=e.clientX;p.y=e.clientY;
  }
  up(e){
    if(this.pointer?.id===e.pointerId)this.pointer=null;
    if(this.dragging?.id===e.pointerId)this.dragging=null;
    if(e.pointerType!=='touch'){if(!e.button)this.v.fire=false;if(e.button===2)this.v.ads=false}
  }
  axes(){
    const k=code=>+this.keys.has(code),v=this.v;
    v.x=clamp((this.joy?.x||0)+k('KeyD')-k('KeyA'),-1,1);
    v.z=clamp((this.joy?.z||0)+k('KeyW')-k('KeyS'),-1,1);
    v.run=this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||Math.hypot(v.x,v.z)>.92&&!!this.joy;v.dive=v.run;
  }
  lookKeys(dt){
    if(!this.enabled())return;
    const k=code=>+this.keys.has('Arrow'+code),speed=this.v.ads?255:740;
    this.rotate((k('Right')-k('Left'))*dt*speed,(k('Down')-k('Up'))*dt*speed);
  }
  fire(){if(this.game.self?.vehicle)return;this.v.fire=true;this.v.tap=true;this.game.submit()}
  jump(){if(this.game.self?.vehicle){this.v.brake=true;this.game.submit();return}if(this.game.self?.air)this.game.act('jump');else{this.v.jump=true;this.game.submit()}}
  use(){this.v.interact=true;this.game.submit();this.game.act('use')}
  endChat(lock){
    const input=$('say');if(input)input.remove();
    if(this.chatting){this.chatting=false;if(lock)this.lock();this.tip()}
  }
  chat(){
    this.chatting=true;this.clear();this.unlock();
    const input=document.createElement('input');input.id='say';input.type='text';input.enterKeyHint='send';input.placeholder='房间消息 · 回车发送';input.maxLength=48;
    $('stage').append(input);input.focus();
    input.onkeydown=e=>{
      e.stopPropagation();if(e.isComposing)return;
      if(e.code==='Enter'||e.key==='Enter'){if(input.value.trim())this.game.send({type:'say',text:input.value});this.endChat(true)}
      else if(e.code==='Escape')this.endChat(true);
    };
    input.onblur=()=>this.endChat(false);
  }
  key(e,on){
    if(!this.active||this.blocked||this.chatting||e.metaKey||e.altKey||e.isComposing)return;
    if(e.code==='Escape'){
      if(on&&!e.repeat){if(this.opened)this.toggleMap();else this.game.pause()}
      return;
    }
    if(e.target===$('findPlace'))return;
    if(e.code==='KeyM'){if(on&&!e.repeat)this.toggleMap();return}
    if(this.opened)return;
    if(e.code==='Tab'){
      e.preventDefault();if(this.game.self?.out){if(on&&!e.repeat)this.game.watchNext()}else $('scores').hidden=!on;
      return;
    }
    if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();
    if(!on){
      this.keys.delete(e.code);this.axes();
      if(e.code==='KeyE')this.v.interact=false;
      if(e.code==='Space')this.v.brake=false;
      if(e.code==='ControlLeft')this.v.crouch=false;
      return;
    }
    if(e.repeat)return;
    this.keys.add(e.code);this.axes();
    switch(e.code){
      case 'KeyV':if(this.game.self?.gun===2&&this.v.ads)this.lowZoom=!this.lowZoom;break;
      case 'KeyC':this.v.crouch=!this.v.crouch;break;
      case 'ControlLeft':this.v.crouch=true;break;
      case 'KeyE':this.use();break;
      case 'Space':this.jump();break;
      case 'KeyR':this.game.act('reload');break;
      case 'KeyQ':this.game.act('heal');break;
      case 'KeyG':this.game.act('smoke');break;
      case 'KeyF':this.game.act('flash');break;
      case 'Digit1':this.game.act('slot',0);break;
      case 'Digit2':this.game.act('slot',1);break;
      case 'KeyT':e.preventDefault();this.chat();break;
    }
  }
  mobileDown(e){
    if(!this.enabled())return;
    const button=e.target.closest('[data-touch],#stick');
    if(!button)return;
    e.preventDefault();
    const key=button.dataset.touch||'stick';
    for(const active of this.touch.values())if(active.key===key)return;
    button.setPointerCapture(e.pointerId);this.game.audio.wake();
    this.touch.set(e.pointerId,{key,button,x:e.clientX,y:e.clientY});
    switch(key){
      case 'stick':this.mobileMove(e);break;
      case 'shoot':if(this.game.self?.out)this.game.watchNext();else this.fire();break;
      case 'zoom':this.lowZoom=!this.lowZoom;break;
      case 'ads':this.v.ads=!this.v.ads;button.classList.toggle('held',this.v.ads);break;
      case 'jump':this.jump();break;
      case 'use':this.use();break;
      case 'med':this.game.act('heal');break;
      case 'map':this.toggleMap();break;
      case 'switch':if(this.game.self?.out)this.game.watchNext();else this.game.act('slot',this.game.f?.me.slot?0:1);break;
      case 'crouch':this.v.crouch=!this.v.crouch;button.classList.toggle('held',this.v.crouch);break;
      default:this.game.act(key);
    }
  }
  mobileMove(e){
    const touch=this.touch.get(e.pointerId);if(!touch)return;
    const {button,key}=touch;
    if(key==='stick'){
      const r=button.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
      const distance=Math.hypot(x,y),dead=r.width*.065;
      const scale=distance<=dead?0:Math.min(1,(distance-dead)/(r.width*.28))/distance;
      this.joy={x:x*scale,z:-y*scale};this.axes();
      const travel=r.width*.275;
      button.firstElementChild.style.transform='translate('+this.joy.x*travel+'px,'+-this.joy.z*travel+'px)';
    }
    if(key==='shoot'){this.rotate(e.clientX-touch.x,e.clientY-touch.y,true);touch.x=e.clientX;touch.y=e.clientY}
  }
  mobileUp(e){
    const touch=this.touch.get(e.pointerId);if(!touch)return;
    this.touch.delete(e.pointerId);
    if(touch.key==='stick'){this.joy=null;this.axes();touch.button.firstElementChild.style.transform=''}
    if(touch.key==='shoot')this.v.fire=false;
    if(touch.key==='use')this.v.interact=false;
    if(touch.key==='jump')this.v.brake=false;
  }
}
