import {dist3,yawTo,wrap} from './rules.js';

// Only the loudest nearby footfall is reported. No enemy position, name or
// count is placed on the minimap. Crouch-walking is deliberately quiet.
export function audibleStep(world,listener,players,ally=()=>false){
  if(listener.out||listener.air||listener.vehicle)return null;
  let best=null;
  for(const q of players){
    if(q.id===listener.id||q.out||q.air||q.down||q.vehicle||!q.moving||q.crouch||ally(q))continue;
    const range=q.run?21:12,dy=q.y-listener.y,d=dist3(listener,q);
    if(Math.abs(dy)>5.7||d>=range)continue;
    const here=world.inside(listener.x,listener.z),there=world.inside(q.x,q.z);
    const same=here===there;
    const reach=range*(same?1:.54);
    if(d>=reach)continue;
    const gain=(q.run?1:.75)*(1-d/reach)*(!same?.58:Math.abs(dy)>2?.8:1);
    if(gain<.09||best&&best.gain>=gain)continue;
    const angle=wrap(yawTo(listener,q)-listener.yaw);
    const direction=['前方','右侧','后方','左侧'][(Math.round(angle*2/Math.PI)+4)%4];
    const label=dy>2.2?'楼上':dy< -2.2?'楼下':direction;
    best={gain,pan:Math.sin(angle),inside:!!there,label,delay:q.run?266:423};
  }
  return best;
}
