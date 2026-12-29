import * as T from 'three';
import {EYE,GUNS,DROPS,dist,dist3,yawTo,wrap,clamp,LABELS,FLIGHT_TIME} from '/shared/rules.js';
import {nearestLoot,visibleBetween} from '/shared/world.js';
import {nearestVehicle,MOTORS} from '/shared/vehicles.js';
import {icon} from './icons.js';
import {supplyHeight} from '/shared/supplies.js';
import {towerAction,towerFloor} from '/shared/tower.js';
import {createSight,showSight} from './optics.js';
import {Radar} from './map.js';

const $=s=>document.getElementById(s),html=(el,s)=>{const d=$(el);if(d.dataset.last!==s){d.dataset.last=s;d.innerHTML=s}};
const esc=s=>String(s||'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const fmt=s=>Math.floor(Math.max(0,s)/60).toString().padStart(2,'0')+':'+Math.floor(Math.max(0,s)%60).toString().padStart(2,'0');
const itemName=t=>typeof t==='number'?GUNS[t].name:LABELS[t];
const color=t=>t===1?'#ffc455':t===2?'#66e0d0':'#fff8df';
const act={heal:'使用急救包',reload:'换弹',revive:'救援队友'};
const bill=(key,s)=>'<kbd>'+key+'</kbd> '+s;
const pad=n=>String(n).padStart(2,'0');
export class HUD{
  constructor(world){
    this.world=world;createSight();this.radar=new Radar(world);
    this.lines=[];this.stats=[];this.marks=new Map;this.vector=new T.Vector3();
  }
  setCampus(world){
    this.world=world;this.radar=new Radar(world);
  }
  reset(room,me,seconds) {
    this.room=room;this.me=me;this.seconds=seconds;this.mode=room.setup.mode;
    this.lines=[];this.marks.clear();$('markers').replaceChildren();$('notification').textContent='';
    this.hitUntil=this.hitAt=this.noteUntil=this.dirTime=0;this.closest=null;this.prompt='';
    this.lastMap=-1;this.lastHUD=-1;this.heardUntil=0;$('soundCue').hidden=true;this.impact=null;this.nextReading=0;this.readGun=-1;
    $('impactInfo').hidden=true;$('sightInfo').hidden=true;$('scope').hidden=true;
    $('damageDir').style.opacity=0;$('flash').style.opacity=0;$('hit').hidden=true;
    $('mapHelp').textContent=this.mode==='explore'?'点建筑传送':'点击地图标记位置';
    $('mapShell').classList.toggle('campus',this.mode!=='control');
    $('gameMenu').hidden=false;
  }
  who(id){return this.room.roster.find(p=>p.id===id)}
  name(id){return esc(this.who(id)?.name||'安全区')}
  feed(s){this.lines.unshift({s,until:performance.now()+4480});this.lines.length=Math.min(5,this.lines.length)}
  chat(m){this.feed('<b>'+esc(m.name)+'</b>　'+esc(m.text))}
  note(s,ms=1800){
    this.noteUntil=performance.now()+ms;$('notification').textContent=s;
  }
  footfall(label,now){
    this.heardUntil=now+620;
    $('soundCue').textContent=label+' · 脚步';
    $('soundCue').hidden=false;
  }
  event(e,p,audio){
    const mine=e.id===this.me;
    if(e.type==='hit'){
      if(mine){
        const now=performance.now(),old=this.impact;
        const head=!!e.head,chain=!e.plate&&old?.who===e.who&&old.head===head&&now-old.at<620;
        this.impact={who:e.who,head,at:now,n:e.n+(chain?old.n:0),blocked:(e.blocked||0)+(chain?old.blocked:0),broken:e.broken||chain&&old.broken};
        const armor=this.impact.broken?'破甲':this.impact.blocked?'护甲抵消 '+this.impact.blocked:'';
        const outcome=e.plate?(e.left?'靶剩 '+e.left:'靶已击落'):'';
        const tint=head?'#ff9866':this.impact.broken?'#ffc447':this.impact.blocked?'#90e6ff':'#fff';
        $('hit').hidden=false;$('hit').style.color=tint;this.hitUntil=now+142;
        $('impactInfo').hidden=false;$('impactInfo').style.color=tint;
        $('impactInfo').textContent=[head?'爆头':'','−'+this.impact.n,Number.isFinite(e.d)?e.d+' m':'',armor,outcome].filter(Boolean).join('  ·  ');
        audio.hit();
      }
      if(e.who===this.me){
        this.dirTime=performance.now()+1100;this.dirAngle=e.yaw;audio.impact();
        if(e.broken)this.note('防弹衣已损坏',1250);
      }
    }
    if(e.type==='kill'||e.type==='down'){
      if(mine)this.note((e.head?'爆头':'')+(e.type==='down'?'击倒  ':'淘汰  ')+this.who(e.who)?.name+(e.d?'  ·  '+e.d+' m':''),1950);
      if(e.type==='kill')this.feed('<b style="color:'+color(this.who(e.id)?.team)+'">'+this.name(e.id)+'</b> '+(e.g==null?'◌':icon('gun',22))+' '+this.name(e.who));
    }
    if(e.type==='point')this.note(e.team?(this.who(this.me)?.team===e.team?'我方占领 ':'对方占领 ')+e.id+' 点':e.id+' 点已失去控制');
    if(e.type==='inbound'){
      const bearing=Math.round((yawTo(p,e)*180/Math.PI+360)%360);
      this.note('补给空投 · '+bearing+'° · '+Math.round(dist(e,p))+' m · '+(e.land-e.start)+' 秒落地',3100);
    }
    if(e.type==='drop'&&e.l.t==='supply')this.note('空投落地 · 橙色烟柱标记补给',2200);
    if(e.type==='loot'&&mine)this.note(e.t==='supply'?'满甲 · 急救 +1 · 烟雾 +1 · 备弹 +3 匣':e.t===2&&!this.world.classic?(this.touch?'远岚 Y7 · 轻点瞄准开镜':'远岚 Y7 · 右键开镜，V 切倍率'):'获得 '+itemName(e.t),1600);
    if(e.type==='land'&&mine)this.note(this.touch?'已落地 · 靠近物资轻点「拾取」':'已落地 · 靠近物资按 E 拾取');
    if(e.type==='rescue'&&(mine||e.who===this.me))this.note(mine?'救援成功':'已被队友救起');
    if(e.type==='throw'&&mine)audio.click();
  }
  scoreboard(f){
    if(!f)return '';
    const sorted=[...f.players].sort((p,q)=>this.mode==='survival'?Number(!!p.out)-Number(!!q.out)||q.kills-p.kills:(this.who(p.id)?.team||0)-(this.who(q.id)?.team||0)||q.score-p.score||q.kills-p.kills);
    return '<table><thead><tr><th>作战代号</th><th>淘汰</th><th>阵亡</th><th>救援</th><th>积分</th></tr></thead><tbody>'+sorted.map(p=>{
      const m=this.who(p.id);
      return '<tr class="'+(p.id===this.me?'mine':'')+'"><td style="color:'+color(m?.team)+'">'+(m?.bot?'<small>AI</small> ':'')+this.name(p.id)+(m?.off?' · 离线':p.id===this.me?' · 我':'')+'</td><td>'+p.kills+'</td><td>'+p.deaths+'</td><td>'+p.helps+'</td><td>'+p.score+'</td></tr>';
    }).join('')+'</tbody></table>';
  }
  nearest(p,f,loot){
    if(p.vehicle)return {key:'E',s:'下车'};
    if(p.guide)return {key:'E',s:'停止'+(p.guide>0?'登塔':'下楼')};
    if(p.air||p.down||p.out||p.action)return null;
    const team=this.who(p.id)?.team;
    const buddy=team&&f.players.find(q=>q.id!==p.id&&q.down&&this.who(q.id)?.team===team&&dist3(p,q)<2.6&&visibleBetween(this.world,p,q));
    if(buddy)return {key:'按住 E',s:'救援 '+this.name(buddy.id)};
    const v=nearestVehicle(this.world,p);
    if(v)return {key:'E',s:'上车 · '+MOTORS[v.type].label+'　'+v.plate};
    const nearest=nearestLoot(this.world,p,loot);
    const way=towerAction(this.world.byId.fangta,p);
    if(way&&!nearest)return {key:'E',s:way>0?(p.y>.25?'登塔 · 继续上楼':'登塔 · 沿楼梯前往望台'):'下楼 · 回到塔门'};
    if(nearest?.t==='supply')return {key:'E',s:'拾取空投 · 护甲与补给'};
    if(nearest)return {key:'E',s:'拾取 '+(nearest.t===2&&!this.world.classic?'远岚 Y7 · 8×':itemName(nearest.t))};
  }
  update(p,f,cam,loot,t,localInput,now,ping,lowZoom=false){
    const me=f.players.find(v=>v.id===this.me),mode=this.mode,who=this.who(this.me),team=mode==='control',br=mode==='survival',stats=f.me;
    $('hud').classList.toggle('airborne',!!p.air);$('hud').classList.toggle('driving',!!p.vehicle);
    const zoom=localInput.ads&&!p.action&&!p.air&&!p.down&&!p.vehicle;
    showSight(this.world,p,f,zoom,lowZoom,now,this);
    if(this.impact&&now-this.impact.at>920)$('impactInfo').hidden=true;
    $('reticle').hidden=p.air||p.vehicle||me.out||p.down||zoom&&p.gun!==5;
    $('reticle').classList.toggle('wide',p.run&&p.moving||p.gun===3);
    if(now>this.heardUntil||me.out)$('soundCue').hidden=true;
    if(now>this.hitUntil)$('hit').hidden=true;
    if(now>this.noteUntil)$('notification').textContent='';
    const flash=clamp((stats.blind-t)*1.27,0,1);
    $('flash').style.opacity=flash;
    const pain=clamp((this.dirTime-now)/1050,0,1);
    $('damageDir').style.opacity=pain;
    if(pain)$('damageDir').style.transform='rotate('+(this.dirAngle-p.yaw)+'rad)';
    const outside=f.zone&&!p.air&&dist(p,f.zone)>f.zone.r;
    $('vignette').style.opacity=Math.max(pain,p.hp<32?.52:.075,outside?.7:0);
    $('vignette').classList.toggle('blue',!!outside);
    const keep=new Set,sites=[];
    const marker=(key,pos,yOffset,style,text,force=false)=>{
      const v=this.vector.set(pos.x,(pos.y||0)+yOffset,pos.z).project(cam);
      if(!force&&(Math.abs(v.x)>1.02||Math.abs(v.y)>1||v.z>1))return;
      const off=v.z>1||Math.abs(v.x)>.94;
      let x=clamp(v.x,-.94,.94),y=clamp(v.y,-.68,.61);
      if(v.z>1){x=wrap(yawTo(p,pos)-p.yaw)<0?-.94:.94;y=-.09}
      if(style==='poi'&&(Math.abs(x)<.29&&y<-.345||Math.abs(x)<.27&&y>.18||p.air==='plane'&&Math.abs(x)<.207&&y<.095))return;
      if(style==='site'||force&&style==='goal'){
        const ww=100/innerWidth,hh=106/innerHeight;
        for(const other of sites)if(Math.abs(x-other.x)<ww&&Math.abs(y-other.y)<hh)y=other.y>0?other.y-hh:other.y+hh;
        const margin=(this.touch?180:74)/innerWidth;
        x=clamp(x,-1+margin,1-margin);
        sites.push({x,y});
      }
      keep.add(key);
      let el=this.marks.get(key);
      if(!el){el=document.createElement('div');$('markers').append(el);this.marks.set(key,el)}
      el.className='mark '+style+(off?' off':'');el.style.transform='translate('+((x+1)*innerWidth/2).toFixed(1)+'px,'+((1-y)*innerHeight/2).toFixed(1)+'px) translate(-50%,-50%)';
      if(el.dataset.value!==text){el.innerHTML=text;el.dataset.value=text}
    };
    if(team)for(const [i,o]of this.world.points.entries()){
      const state=f.points[i];if(!state)continue;
      if(dist3(p,o)<4&&Math.abs(p.y-o.y)<1.6)continue;
      const dy=o.y-p.y;
      marker(o.id,o,1.73,'site','<b style="--tone:'+color(state.owner)+'">'+o.id+'</b><span>'+Math.round(dist3(p,o))+'m '+(dy>2?'↑':dy< -2?'↓':'')+'</span>',true);
    }
    for(const a of f.players){
      if(a.out||a.id!==this.me&&(br||this.who(a.id)?.team!==who?.team))continue;
      const d=dist3(a,p);
      if(a.id!==p.id&&d<84&&!p.air)marker(a.id,a,a.down?.8:a.crouch?1.72:2.14,'ally'+(a.down?' help':''),a.down?'✚ '+Math.round(d)+'m':(d<25?'<small>'+this.name(a.id)+'</small>':'')+'<i></i>');
      if(a.mark&&(p.air||dist(p,a.mark)>2))marker('m'+a.id,a.mark,1.22,'goal','◆ '+Math.round(dist(p,a.mark))+'m',a.id===this.me);
    }
    if(f.cargo&&!zoom)for(const a of f.cargo){
      const d=dist(p,a),seconds=Math.ceil(a.land-t);
      if(d>6&&d<350&&t<a.land+36){
        const h=supplyHeight(a,t);
        marker('supply'+a.wave,a,h+Math.max(3.2,d*.043)+(seconds>0?7.8:0),'supply',
          '空投 '+Math.round(d)+' m'+(seconds>0?' · '+seconds+'s':''));
      }
    }
    if(f.plates&&!zoom)for(const a of f.plates){
      const d=dist3(p,a);
      if(d<480&&d>1)marker(a.id,a,Math.max(2.6,d*(a.id==='t2'?.115:.055)),'plate',
        Math.round(dist3({...p,y:p.y+EYE(p)},a))+' m'+(!a.hp?' · 复位中':a.hp<100?' · '+a.hp:a.armor?' · 有甲':''));
    }
    if(p.air)for(const [i,d]of DROPS.entries())if(dist(p,d)<320&&(!p.mark||dist(d,p.mark)>19))marker('poi'+i,d,13,'poi',d.name);
    for(const [k,v]of this.marks)if(!keep.has(k)){v.remove();this.marks.delete(k)}
    if(now-this.lastMap>100){
      this.radar.draw(p,f,this.room,this.me,!$('tactical').hidden);
      this.lastMap=now;
    }
    if(now-this.lastHUD<48)return;this.lastHUD=now;
    const b=this.world.inside(p.x,p.z);
    const name=p.air?'天赐庄上空':b?.style==='tower'?(p.y>=b.top-b.step-.09?'方塔 · 五层望台':'方塔  /  '+(towerFloor(p.y)+1)+'F'):b?b.name+'  /  '+clamp(Math.floor((p.y-b.base+.12)/b.step)+1,1,b.floors)+'F':DROPS.reduce((a,d)=>dist(d,p)<dist(a,p)?d:a).name+'附近';
    html('position',name);
    const heading=(p.yaw*180/Math.PI+360)%360;
    let compass='';
    for(let i=-6;i<=6;i++){
      const n=Math.round(heading/15)*15+i*15,d=(n+360)%360;
      const dir=['北','东北','东','东南','南','西南','西','西北'][d/45];
      compass+='<span style="left:'+(50+(n-heading)*.54)+'%">'+(dir||d)+'</span>';
    }
    html('compass',compass+'<b>'+Math.round(heading%360)+'°</b>');
    let top='';
    if(team){
      top='<div class="teamScore"><strong>'+f.scores[0]+'</strong><b>'+fmt(this.seconds-t)+'</b><strong>'+f.scores[1]+'</strong></div><div class="points">'+f.points.map((o,i)=>'<span style="--tone:'+color(o.owner)+';--ratio:'+Math.abs(o.level)*100+'%;--active:'+color(o.level>0?1:2)+'">'+(i?'B　精正楼':'A　钟楼')+(o.contest?' · 争夺':'')+'</span>').join('')+'</div>';
    }else if(br){
      top='<div class="survive"><b>存活 '+f.players.filter(a=>!a.out).length+'</b><b>淘汰 '+me.kills+'</b><span>'+(f.zone.closing?'缩圈中':'安全区')+' '+fmt(f.zone.until-t)+'</span></div>';
    }else if(f.plates)top='<div class="survive"><b>方塔试枪</b><span>击落 '+me.score+' 靶</span></div>';
    else top='<div class="survive"><b>自由探索</b><span>'+(this.touch?'轻点地图传送':'M 地图传送')+'</span></div>';
    html('match',top);
    const offline=this.room.offline===true||this.room.code==='单机';
    html('status',offline?'<span>离线</span>':'<span>'+icon('ping',12)+ping+' ms</span><span>房间 '+esc(this.room.code)+'</span>');
    this.lines=this.lines.filter(v=>v.until>now);html('kills',this.lines.map(v=>'<div>'+v.s+'</div>').join(''));
    const whoName=who?.name||'';
    html('health','<div class="myName"><i style="background:'+color(who?.team)+'"></i>'+esc(me.out?this.who(p.id)?.name:whoName)+(team?'<small>'+ (this.who(p.id)?.team===1?'琥珀队':'青锋队')+'</small>':'')+'</div><div class="hp"><b>+</b> '+Math.max(0,p.hp)+' <small>'+icon('shield',13)+' '+p.armor+'</small></div><div class="bar"><i style="width:'+p.hp+'%;background:'+(p.hp>30?'#fbfaf0':'#ff7155')+'"></i></div><div class="bar shield"><i style="width:'+p.armor+'%"></i></div>');
    const gun=GUNS[p.gun];
    const ride=p.vehicle&&this.world.fleet.find(v=>v.id===p.vehicle);
    const dash=ride?'<span>'+MOTORS[ride.type].label+'　<em>'+ride.plate+'</em></span><div><i>'+(ride.parking?'P':ride.speed<-.1?'R':ride.brake?'P':'D')+'</i> <b>'+Math.round(Math.abs(ride.speed)*3.6)+'</b><small> km/h</small></div><div class="bar"><i style="width:'+Math.min(100,Math.abs(ride.speed)/MOTORS[ride.type].max*100)+'%"></i></div>':'';
    $('weapon').classList.toggle('dashboard',!!ride);
    html('weapon',ride?dash:p.air||me.out?'':'<span>'+icon('gun',24)+gun.name+'　'+gun.title+'</span><em class="reach">'+(this.world.classic?'旧版联机规则':'满伤 '+gun.full+' m　最远 '+gun.range+' m')+'</em><div><b style="color:'+(stats.mag<gun.mag*.26?'#ffbe43':'#fff')+'">'+pad(stats.mag)+'</b><small> / '+stats.reserve+'</small></div><div class="bar"><i style="width:'+stats.mag/gun.mag*100+'%"></i></div>');
    let s='';
    this.closest=this.nearest(p,f,loot);
    if(f.waiting)s='等待 '+f.waiting+' 名玩家加载场景…';
    else if(me.out&&br&&stats.recap&&t-stats.recap.at<6){
      const a=stats.recap;
      s='<b>第 '+me.place+' 名</b>　'+GUNS[a.g].title+' · '+a.d+' m · 命中 '+a.hits+' 次'+(a.blocked?' · 护甲抵消 '+a.blocked:'');
    }
    else if(me.out)s='<b>观战 · '+this.name(p.id)+'</b>　'+(team?Math.max(0,Math.ceil(me.respawn-t))+' 秒后复活':this.touch?'轻点「切换」观战':bill('Tab','切换视角')+'　'+bill('Esc','退出'));
    else if(p.air)s='<b>'+Math.round(p.y)+' m</b>　'+(p.air==='plane'?bill(this.touch?'轻点':'空格','跳伞')+'　'+fmt(FLIGHT_TIME-t):p.air==='dive'?bill(this.touch?'轻点':'空格','开伞'):'已开伞')+'　'+(this.touch?'点小地图选点':bill('M','选点'))+(p.mark&&p.air!=='plane'&&!localInput.x&&!localInput.z?'　辅助滑翔':'');
    else if(ride)s=ride.parking?'正在停车 · 再按一次取消':outside?'位于安全区外　离边界 '+Math.ceil(dist(p,f.zone)-f.zone.r)+' m':'';
    else if(p.down)s='等待队友救援　'+Math.ceil(p.down-t)+' 秒　'+(stats.reviver?'救援中':'可缓慢爬行');
    else if(p.action)s=act[p.action]+'<div class="bar"><i style="width:'+clamp((t-p.start)/(p.until-p.start)*100,0,100)+'%"></i></div>';
    else if(p.guide)s=(p.guide>0?'登塔中':'下楼中')+'　'+(this.touch?'推摇杆接管':bill('E','停止'));
    else if(zoom)s=outside?'安全区外 · '+Math.ceil(dist(p,f.zone)-f.zone.r)+' m':'';
    else if(this.closest)s=bill(this.touch?(this.closest.key==='按住 E'?'按住':'轻点'):this.closest.key,this.closest.s);
    else if(outside)s='位于安全区外　离边界 '+Math.ceil(dist(p,f.zone)-f.zone.r)+' m';
    else if(team){
      const i=this.world.points.findIndex(o=>dist3(p,o)<o.r&&Math.abs(p.y-o.y)<1.12);
      if(i>=0){const o=f.points[i];s=(o.contest?'双方争夺':o.owner===who?.team?'已控制':'占领中')+'　'+this.world.points[i].id+' 点'}
    }
    if(!s&&p.shield&&!f.plates&&!zoom)s='出生保护';
    if(this.touch){
      const mobile=$('mobile'),k=this.closest;
      const state=me.out?'observe':p.vehicle?'drive':p.air?'flight':p.down?'limited':'ground';
      if(mobile.dataset.state!==state){
        mobile.dataset.state=state;
        mobile.querySelectorAll('.held').forEach(button=>button.classList.remove('held'));
      }
      const text=(key,v)=>{const el=mobile.querySelector('[data-touch="'+key+'"]');if(el.textContent!==v)el.textContent=v};
      text('switch',me.out?'切换':'切枪');
      text('use',k?k.key==='按住 E'?'救援':k.s.slice(0,2):'互动');
      const use=mobile.querySelector('[data-touch=use]');
      use.classList.toggle('available',!!k);
      for(const key of ['med','smoke','flash']){
        const el=mobile.querySelector('[data-touch='+key+']');
        if(el.dataset.count!==String(stats[key]))el.dataset.count=stats[key];
      }
    }
    html('prompt',s);
    if(!this.touch)html('shortcuts',zoom&&p.gun===2?bill('V','切换倍率')+'　'+bill('滚轮','调整倍率')+'　'+bill('C','蹲姿稳定'):ride?bill('Shift','加速')+'　'+bill('空格','刹车')+'　'+bill('E','下车')+'　'+bill('M','地图'):p.air?bill('WASD','调整方向')+'　'+bill('Shift','加速下降'):bill('Q','急救 '+stats.med)+'　'+bill('G','烟雾 '+stats.smoke)+'　'+bill('F','闪光 '+stats.flash)+'　'+bill('M','地图'));
    if(!$('scores').hidden)html('scores','<div class="boardTop">对局战报　<small>'+this.room.code+'</small></div>'+this.scoreboard(f));
  }
}
