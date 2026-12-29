import {GUNS,forward,scopePower,EYE} from '/shared/rules.js';
import {throughSmoke} from '/shared/world.js';
import {trace} from '/shared/ballistics.js';
const $=id=>document.getElementById(id);

// Transparent optical overlay. All magnification is provided by the scene
// camera; the same world ray as the server supplies the range measurement.
export function createSight(){
  const strokes=[];
  for(let side=0;side<4;side++){
    const ticks=[];
    for(let i=1;i<=12;i++){
      const n=i%4===0?8:i%2===0?5:3;
      ticks.push('M'+(i*12)+' '+(-n)+'v'+(2*n));
    }
    strokes.push('<g transform="rotate('+side*90+')"><path d="M5 0H246 '+ticks.join(' ')+'"/><path stroke-width="5" d="M186 0H246"/></g>');
  }
  $('scope').innerHTML='<div class="lens"><svg viewBox="-250 -250 500 500" aria-hidden="true"><g stroke="#0e1717" stroke-width="1.15" fill="none">'+
    strokes.join('')+'</g><circle r="2.1" fill="#ff5331" stroke="#562619" stroke-width=".65"/></svg>'+
    '<div class="ranger"><b id="power"></b><strong id="reading"></strong><span id="band"></span></div></div>';
}
export function showSight(world,p,f,zoom,low,now,hud){
  const scope=zoom&&p.gun===2;
  $('scope').hidden=!scope;
  $('hud').classList.toggle('scoped',scope);
  const btn=document.querySelector('[data-touch=zoom]');
  btn.hidden=!scope;
  const power=scopePower(p.gun,low);
  if(scope){
    const indicator=power+'×';
    if($('power').textContent!==indicator){
      $('power').textContent=indicator;btn.textContent=low?'8×':'4×';
    }
  }
  if(world.classic||!zoom){
    $('sightInfo').hidden=true;
    if(scope){$('reading').textContent='';$('band').textContent='旧版房间';$('band').className=''}
    return;
  }
  if(now<hud.nextReading&&p.gun===hud.readGun)return;
  hud.nextReading=now+60;hud.readGun=p.gun;
  const g=GUNS[p.gun],start={x:p.x,y:p.y+EYE(p),z:p.z};
  const dir=forward(p.yaw,p.pitch),team=hud.mode==='control'&&hud.who(p.id)?.team;
  const targets=hud.mode==='explore'?[]:f.players.filter(q=>q.id!==p.id&&!q.out&&!q.air&&(!team||hud.who(q.id)?.team!==team));
  const ray=trace(world,start,dir,g.range+.01,targets,f.plates);
  const masked=throughSmoke(start,dir,ray.len,f.smokes);
  const far=ray.distance>g.range,weak=ray.distance>g.full;
  const value=masked?'—':(far?'>'+g.range:Math.round(ray.distance))+' m';
  if(scope){
    $('reading').textContent=value;
    $('band').textContent=masked?'烟雾遮挡':far?'超程':weak?'衰减':'满伤';
    $('band').className=masked?'':far?'exceeded':weak?'fading':'';
  }
  $('sightInfo').hidden=!!scope||!!p.guide;
  if(!scope){
    $('sightInfo').textContent=masked?'烟雾遮挡':value+'  ·  '+(far?'超出射程':weak?'伤害衰减':'满伤');
    $('sightInfo').className=masked?'':far?'exceeded':weak?'fading':'';
  }
}
