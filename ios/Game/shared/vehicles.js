import {clamp,BOUNDS,TEAM_BOUNDS,dist,wrap} from './rules.js';
import {overlaps} from './world.js';

export const MOTORS={
  car:{label:'澄湖 GT',radius:.965,extent:1.4,accel:8.8,cruise:17.5,max:24.5,turn:1.37},
  moto:{label:'白鹭 R2',radius:.422,extent:.76,accel:11,cruise:19.3,max:28.5,turn:1.91}
};
const sites=[
  // Nearest road, preferred coordinates and direction. Each bay is checked
  // against the native walls and trees, including room to pull away.
  [137,5,-29,1],[135,-34,-3,-1],[136,29,-48,-1],[135,-39,-67,1],
  [136,49,54,1],[135,-26,60,1],[141,-4,-159,-1],[141,-96,-141,1],
  [9,-26,-218,-1],[132,85,-205,-1],[9,-41,-289,1],[8,26,-378,1],
  [10,-158,-327,-1],[11,-283,-322,-1],[11,-303,-411,1],[75,-185,-432,1],
  [75,-196,-548,-1],[12,-154,-536,1],[6,-42,-495,1],[132,50,-446,1],
  [6,-54,-578,-1],[132,-8,-580,-1],[5,-39,-676,-1],[12,-172,-680,1],
  [5,-127,-741,1],[5,-215,-796,1],[5,-170,-848,1],[6,-83,-790,1],
  [132,-43,-806,-1],[132,-46,-723,1],[6,-32,-413,-1],[141,66,-177,-1],
  [8,-86,-359,-1],[81,-143,-231,-1],[10,-160,-392,-1],[11,150,132,1],
  [6,-64,-710,-1],[11,68,167,1],[12,-165,-610,-1],[9,-17,-186,1]
];
const cache=new WeakMap();
const two=n=>Math.round(n*100)/100;
const three=n=>Math.round(n*1000)/1000;
export function plate(id){
  const glyphs='FAGHJKTMSRUXYZCBWQNP';
  return '苏E·'+glyphs[(id*7)%glyphs.length]+String((id*1759+2376)%10000).padStart(4,'0');
}
function stageWorld(w){
  if(cache.has(w))return cache.get(w);
  const paths=[];
  for(const [id,[type,width,r]]of w.data.roads.entries()){
    if(type===16&&width<3.75)continue;
    for(let j=2;j<r.length;j+=2){
      const x=r[j-2],z=r[j-1],dx=r[j]-x,dz=r[j+1]-z,len=Math.hypot(dx,dz);
      if(len<2.4)continue;
      paths.push({id,x,z,width,len,dx:dx/len,dz:dz/len});
    }
  }
  const water=w.data.areas.filter(([k])=>k==='water').map(([,r])=>r);
  const wet=(x,z)=>{
    if(w.paved(x,z))return false;
    const r=w.data.creek;
    for(let i=2;i<r.length;i+=2){
      const a=r[i-2],b=r[i-1],dx=r[i]-a,dz=r[i+1]-b;
      const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);
      if((x-a-dx*t)**2+(z-b-dz*t)**2<17)return true;
    }
    for(const ring of water){
      let hit=false;
      for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
        const a=ring[i],b=ring[i+1],u=ring[j],v=ring[j+1];
        if((b>z)!==(v>z)&&x<(u-a)*(z-b)/(v-b)+a)hit=!hit;
      }
      if(hit)return true;
    }
    return false;
  };
  const state={paths,wet,templates:new Map};cache.set(w,state);return state;
}
export function driveClear(world,mode,v,x,z,yaw,others=[],players=[]){
  const bounds=mode==='control'?TEAM_BOUNDS:BOUNDS;
  const w=world.staticWorld||world,shape=MOTORS[v.type],r=shape.radius;
  const S=Math.sin(yaw),C=Math.cos(yaw);
  const {wet}=stageWorld(w);
  if(!w.onSite(x,z)||wet(x,z)||w.inside(x,z,.45))return false;
  for(const k of [-1,-.5,0,.5,1]){
    const a=x+k*S*shape.extent,b=z-k*C*shape.extent;
    if(a<bounds.l+r||a>bounds.r-r||b<bounds.t+r||b>bounds.b-r)return false;
    // Adjacent grid cells may hold a narrow post or an approaching wall.
    for(const tx of [-.51,.51])for(const tz of [-.51,.51]){
      for(const o of w.at(a+tx,b+tz))if(o.lo<1.59&&o.hi>.19&&overlaps(o,a,b,r))return false;
    }
    for(const q of others){
      if(q.id===v.id||Math.abs(q.x-a)>4||Math.abs(q.z-b)>4)continue;
      const spec=MOTORS[q.type],dx=a-q.x,dz=b-q.z,s=Math.sin(q.yaw),c=Math.cos(q.yaw);
      const u=clamp(dx*s-dz*c,-spec.extent,spec.extent);
      if((dx-u*s)**2+(dz+u*c)**2<(r+spec.radius)**2)return false;
    }
    for(const q of players){
      if(q.id===v.driver||q.vehicle||q.air||q.y>1.53||!q.alive)continue;
      if((q.x-a)**2+(q.z-b)**2<(r+.342)**2)return false;
    }
  }
  return true;
}
export function createFleet(world,mode){
  const w=world.staticWorld||world,{paths,templates}=stageWorld(w);
  const key=mode==='control'?'team':'open';
  if(templates.has(key))return templates.get(key).map(v=>({...v}));
  const cars=[];
  for(const [i,[id,x,z,sign]]of sites.entries()){
    if(mode==='control'&&i>=6)break;
    const type=i%2?'car':'moto',car=type==='car';
    const candidates=[];
    for(const a of paths){
      const t=clamp((x-a.x)*a.dx+(z-a.z)*a.dz,.12,a.len-.12);
      const u=a.x+a.dx*t,v=a.z+a.dz*t,d=Math.hypot(u-x,v-z);
      if(d>(a.id===id?45:26))continue;
      for(const step of [0,4,-4,8,-8,13,-13,20,-20]){
        if(t+step<0||t+step>a.len)continue;
        for(const shift of [1,-1,.5]){
          const lane=(a.width/2-(car?.86:.55))*sign*shift;
          const px=u+a.dx*step-a.dz*lane,pz=v+a.dz*step+a.dx*lane;
          candidates.push({id:i+1,type,x:two(px),z:two(pz),yaw:three(Math.atan2(sign*a.dx,-sign*a.dz)),
            fit:Math.hypot(px-x,pz-z)+(a.id!==id?5:0)+(shift===1?0:1.5)});
        }
      }
    }
    candidates.sort((a,b)=>a.fit-b.fit);
    for(const c of candidates){
      if(cars.some(o=>dist(o,c)<(mode==='control'?17:24)))continue;
      if(![0,1.5,3,4.5,6.5,-2].every(g=>driveClear(w,mode,c,c.x+Math.sin(c.yaw)*g,c.z-Math.cos(c.yaw)*g,c.yaw)))continue;
      delete c.fit;cars.push({...c,plate:plate(c.id),speed:0,steer:0,driver:'',brake:false,parking:false,moved:false});
      break;
    }
  }
  templates.set(key,cars);return cars.map(v=>({...v}));
}

export function nearestVehicle(w,p){
  if(p.y>.6||p.air||p.down||p.out||p.vehicle)return null;
  let best=Infinity,found;
  for(const v of w.fleet||[]){
    if(v.driver)continue;
    const d=dist(p,v);
    if(d>=best||d>(v.type==='car'?3.92:2.88))continue;
    const base=w.staticWorld||w;
    if(base.ray(p.x,1.13,p.z,(v.x-p.x)/d,0,(v.z-p.z)/d,d)<d-.13)continue;
    best=d;found=v;
  }
  return found;
}

export function dismountPoint(w,mode,v,players){
  const a=v.type==='car'?1.62:1.02,l=v.type==='car'?2.96:1.81;
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw),limits=mode==='control'?TEAM_BOUNDS:BOUNDS;
  for(const [u,t]of [[-a,0],[a,0],[-a,-1],[a,1],[0,l],[0,-l],[-a,l],[a,l],[-a,-l],[a,-l]]){
    const x=v.x+c*u-s*t,z=v.z+s*u+c*t;
    if(x<limits.l+.4||x>limits.r-.4||z<limits.t+.4||z>limits.b-.4||!w.onSite(x,z)||!w.free(x,0,z,.45)||w.inside(x,z,.3))continue;
    if(stageWorld(w.staticWorld||w).wet(x,z))continue;
    if(players.some(p=>p.alive&&p.id!==v.driver&&!p.air&&p.y<1.7&&dist(p,{x,z})<.72))continue;
    const b=w.staticWorld||w,d=Math.hypot(u,t);
    if(b.ray(v.x,.86,v.z,(x-v.x)/d,0,(z-v.z)/d,d)<d-.08)continue;
    return {x,y:0,z};
  }
}
const approach=(a,b,amount)=>a+clamp(b-a,-amount,amount);
export function drive(w,mode,v,input,players,dt){
  const spec=MOTORS[v.type];
  const accelerate=v.parking?0:clamp(input.z||0,-1,1);
  const brake=v.parking||input.brake;
  const before=v.speed,old=Math.abs(before);
  const target=accelerate<0?accelerate*7.3:accelerate*(input.run?spec.max:spec.cruise);
  v.brake=!!(brake||before>1&&accelerate<-.1);
  const k=brake?21:accelerate*before<0?15:Math.abs(accelerate)<.05?4.2:spec.accel;
  v.speed=approach(before,brake?0:target,dt*k);
  if(!w.paved(v.x,v.z,1.14)&&Math.abs(v.speed)>12)v.speed=approach(v.speed,12,dt*16);
  v.steer=approach(v.steer,input.x||0,dt*(input.x?4.9:6.5));
  const rate=spec.turn*(1-.36*clamp(old/spec.max,0,1));
  const yaw=wrap(v.yaw+v.steer*rate*dt*clamp(v.speed/3.7,-1,1));
  const n=Math.max(1,Math.ceil(Math.abs(v.speed*dt)/.285));
  for(let j=0;j<n;j++){
    const a=wrap(v.yaw+wrap(yaw-v.yaw)/(n-j));
    const x=v.x+Math.sin(a)*v.speed*dt/n,z=v.z-Math.cos(a)*v.speed*dt/n;
    if(!driveClear(w,mode,v,x,z,a,w.fleet,players)){
      v.speed=0;v.brake=true;return old;
    }
    v.x=x;v.z=z;v.yaw=a;
  }
  return 0;
}
// The parked bay plan is common to all clients. Publish any changed bay,
// including vacated vehicles, so joining or reconnecting never resets a car.
export function stateOf(fleet){
  return fleet.filter(v=>v.moved).map(v=>[v.id,two(v.x),two(v.z),three(v.yaw),two(v.speed),two(v.steer),v.driver,+v.brake,+v.parking]);
}
export function syncFleet(fleet,changes){
  for(const [id,x,z,yaw,speed,steer,driver,brake,parking]of changes||[]){
    const v=fleet.find(q=>q.id===id);
    if(v)Object.assign(v,{x,z,yaw,speed,steer,driver,brake:!!brake,parking:!!parking,moved:true});
  }
}

