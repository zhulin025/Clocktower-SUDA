import {forward,yawTo} from './rules.js';
import {towerTop} from './tower.js';

export function firingLine(b){
  return {x:b.x-b.s*3.2,y:towerTop,z:b.z+b.c*3.2};
}

// Optional practice targets belong only to a private exploration round.
// Neither the equipment nor the firing position is available in survival.
export function targetsFor(b){
  const p=firingLine(b),az=yawTo(b,p);
  return [[38.3,5,0],[145,-26.35,100],[300.6,-30,0]].map(([d,a,armor],i)=>{
    const dir=forward(az+a*Math.PI/180);
    return {id:'t'+i,x:p.x+dir.x*d,y:[3.05,2.05,4.1][i],z:p.z+dir.z*d,nx:-dir.x,nz:-dir.z,
      r:[.69,.93,1.25][i],hp:100,armor,maxArmor:armor};
  });
}

export function targetHit(origin,dir,target){
  if(target.hp<=0)return Infinity;
  const {x,y,z,nx,nz,r}=target;
  const dot=dir.x*nx+dir.z*nz;
  if(Math.abs(dot)<1e-7)return Infinity;
  const len=((x-origin.x)*nx+(z-origin.z)*nz)/dot;
  if(len<=0)return Infinity;
  const miss=Math.hypot(origin.x+len*dir.x-x,origin.y+len*dir.y-y,origin.z+len*dir.z-z);
  return miss<=r?len:Infinity;
}
