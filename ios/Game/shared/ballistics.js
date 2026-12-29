import {targetHit} from './drills.js';
import {EYE, clamp, forward} from './rules.js';

function sphere(dir,x,y,z,r){
  const t=x*dir.x+y*dir.y+z*dir.z;
  if(t<=0)return Infinity;
  const h=r*r-(x*x+y*y+z*z-t*t);
  return h<0?Infinity:Math.max(.001,t-Math.sqrt(h));
}

// The four existing hit spheres follow the silhouette in public/models.js.
// Compare entry distances, not hit height: a shoulder can hide a head.
// Range and falloff still use distance to the target's eye in 3D.
export function trace(world,origin,dir,limit,targets=[],plates=[]){
  let len=world.ray(origin.x,origin.y,origin.z,dir.x,dir.y,dir.z,limit);
  if(dir.y<0)len=Math.min(len,-origin.y/dir.y);
  let victim=null,distance=len,head=false;
  for(const p of targets){
    let x=p.x-origin.x,z=p.z-origin.z;
    // Horizontal cross product is a lower bound on the perpendicular miss.
    // Even the most forward-leaning upright pose fits inside this margin.
    if(!p.down&&Math.abs(x*dir.z-z*dir.x)>.75)continue;
    const y=p.y-origin.y;
    const eye=EYE(p),d=Math.hypot(x,z,y+eye);
    if(d>limit||d>len+2)continue;
    // The helmet sits a little higher than the first-person camera,
    // particularly when the crouch animation scales the figure to 74%.
    let h=p.crouch?1.21:1.64,r=p.crouch?.18:.205,dx=0,dz=0;
    const leaning=p.down||p.run&&p.moving;
    if(p.vehicle){
      h=eye;
      if(!p.rider){ // Driver seat, left of the car centre.
        const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
        x-=.368*c+.09*s;z+=.09*c-.368*s;
      }
    }else if(leaning){
      // Downed players lean almost horizontally. Sprinters lean 0.154 rad.
      const reach=p.down?1.20:h*.153;
      dx=reach*Math.sin(p.yaw);dz=-reach*Math.cos(p.yaw);
      if(p.down){h=.31;r=.18}
    }
    const helmet=sphere(dir,x+dx,y+h,z+dz,r);
    const body=Math.min(sphere(dir,x+dx*.70,y+eye*.70,z+dz*.70,.336),
      sphere(dir,x+dx*.48,y+eye*.48,z+dz*.48,.32),sphere(dir,x+dx*.22,y+eye*.22,z+dz*.22,.245));
    const t=Math.min(helmet,body);
    if(t>=len)continue;
    // A pose extending past the movement capsule must not expose a head
    // on the wrong side of a thin wall. Only check actual leaning hits.
    if(leaning){
      const ax=t*dir.x-x,ay=t*dir.y-y-eye,az=t*dir.z-z;
      const span=Math.hypot(ax,ay,az);
      if(span>.315&&world.ray(p.x,p.y+eye,p.z,ax/span,ay/span,az/span,span)<span)continue;
    }
    victim=p;len=t;distance=d;head=helmet<body;
  }
  for(const plate of plates){
    const t=targetHit(origin,dir,plate);
    if(t<len){victim=plate;len=t;distance=t;head=false}
  }
  return {victim,len,distance,head};
}

// S8 distributes pellets in sectors around a central pellet instead of
// allowing all nine to randomly clump or miss a centred close-range shot.
export function shotDirection(p,g,j,rand){
  if(g.pellets){
    if(!j)return forward(p.yaw,p.pitch);
    const theta=(j-1+rand()*.64)*Math.PI*2/(g.pellets-1);
    const radius=g.spread*(.57+rand()*.43)*(p.ads?.85:1)*(p.moving?1.12:1);
    return forward(p.yaw+radius*Math.cos(theta),p.pitch+radius*Math.sin(theta));
  }
  const sniper=g.id==='sr';
  const stride=p.moving?(p.run?2.15:sniper?3.25:.82):0;
  const settle=p.ads?(p.crouch?.21:.36):1;
  const spread=g.spread*(stride+settle)+(sniper&&!p.ads?.045:0)+(!p.ground?.026:0);
  return forward(p.yaw+(rand()-.5)*spread*2,clamp(p.pitch+(rand()-.5)*spread*2,-1.56,1.56));
}
