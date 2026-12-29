// A gameplay interior within the supplied Wenxing Pavilion shell. All lengths
// are local metres. The original pagoda, stone base and roof stay in place.
export const TOWER={
  base:.06,step:4.62,floors:5,inner:3.58,edge:5.01,
  halfRun:1.8,landing:2.67,centre:-.46,width:1.54,treads:12,
  front:2.48,back:-2.78
};
export const towerTop=TOWER.base+(TOWER.floors-1)*TOWER.step;
export const towerFloor=y=>Math.max(0,Math.min(TOWER.floors-1,Math.round((y-TOWER.base)/TOWER.step)));

// Cut the two long walls bounding the courtyard. Their roof tiles still
// bridge the gaps. This same operation is used for the mesh and the solids.
export function courtSpans(b,x,z,length,a){
  if(!b||Math.abs(length-23.6)>.03||Math.hypot(x-b.x,z-b.z)>18||Math.abs(a-b.ang)>.04)return null;
  const at=(b.x-x)*Math.cos(a)+(b.z-z)*Math.sin(a);
  return [[-length/2,at-2],[at+2,length/2]].map(([l,r])=>{
    const m=(l+r)*.5;
    return [x+Math.cos(a)*m,z+Math.sin(a)*m,r-l];
  });
}

export function planTower(b,box){
  const {base,step,floors,inner:L,edge,halfRun:R,centre:C,width:W,treads:N}=TOWER;
  const top=base+step*floors,back=C-W,front=C+W;
  Object.assign(b,{style:'tower',base,step,floors,top,w:L*2,d:L*2,exits:[edge,edge],backU:0,
    ramp:{start:-R,end:R,back,front,run:R*2,width:W*2,sz:C},
    entrances:[-1,1].map(sign=>({u:0,v:edge*sign,sign,side:false})),
    arch:{...b.arch,rooms:[[-edge,-edge,edge,edge]],outline:[[-edge,-edge,edge,-edge,edge,edge,-edge,edge]]},
    cuts:[[-L-.045,.02,-L-.045,L+.045,top-.025,L+.045]]
  });
  const wall=(side,sign,l,r,lo,hi,depth)=>{
    const mid=(l+r)/2,e=(depth+L)*sign/2,thick=depth-L;
    if(r-l<.001||hi-lo<.001)return;
    box('towerWall',side?e:mid,(lo+hi)/2,side?mid:e,side?thick:r-l,hi-lo,side?r-l:thick,0,side?'x':'z');
  };
  // Taper to the seven stacked sections of the supplied GLB. Window heads
  // and the low breast walls are genuine gaps and solids on both clients.
  const courses=[[1.18,edge],[2.14,4.78],[2.98,4.55],[8.48,4.3],[13.58,4.19],[18.58,4.075],[23.28,3.96]];
  for(const side of [false,true])for(const sign of [-1,1]){
    const holes=[];
    for(let f=0;f<floors;f++){
      if(!f&&side)continue;
      const door=!f,deck=f===floors-1,y=base+step*f;
      const opening=door?2.45:deck?4.76:1.42;
      const sill=door?-.11:deck?1.16:1.08,head=door?2.55:deck?3.39:2.83;
      const lo=y+sill,hi=y+head,half=opening/2;
      const reach=courses.find(([h])=>h*b.arch.scale[1]>=lo)?.[1]||3.96;
      const gap={i:f,side,sign,door,deck,opening,sill,head,reach,base:y,lo,hi,half};
      b.openings.push(gap);holes.push(gap);
      const a=sign>0?L-.12:-5.3,d=sign>0?5.3:-L+.12;
      b.cuts.push(side?[a,lo,-half,d,hi,half]:[-half,lo,a,half,hi,d]);
    }
    let low=0;
    for(const [height,reach]of courses){
      const high=height*b.arch.scale[1];
      let y=low;
      for(const {lo,hi,half}of holes){
        if(lo>=high||hi<=low)continue;
        const s=Math.max(low,lo),t=Math.min(high,hi);
        wall(side,sign,-reach,reach,y,s,reach);
        wall(side,sign,-reach,-half,s,t,reach);
        wall(side,sign,half,reach,s,t,reach);
        y=t;
      }
      wall(side,sign,-reach,reach,y,high,reach);low=high;
    }
  }
  const deck=(left,right,near,far,y,t='towerDeck')=>box(t,(left+right)/2,y-.09,(near+far)/2,right-left,.18,far-near);
  deck(-edge,edge,-edge,edge,base,'towerBase');
  for(let i=0;i<floors;i++){
    const y=base+i*step,last=i===floors-1;
    if(i){
      deck(-L,-R,-L,L,y);deck(R,L,-L,L,y);
      deck(-R,R,-L,back,y);deck(-R,R,last?C:front,L,y);
    }
    if(last){
      for(const v of [back,C])box('towerRail',0,y+.52,v,2*R,1.04,.105);
      box('towerRail',R,y+.52,C-W/2,.105,1.04,W);
      continue;
    }
    const mid=y+step/2;
    // Shorten the return flight where the underside of the next floor
    // crosses it. The player's full capsule must clear the slab descending.
    const turn=R-.48;
    deck(R,L,back,front,mid,'towerLanding');
    deck(turn,R,back,C,mid,'towerLanding');
    // Two equal flights per storey, joined at the far half-landing.
    for(const sign of [1,-1]){
      const start=sign>0?-R:turn,end=sign*R,sz=C+sign*W/2,h=sign>0?y:mid;
      b.stairs.push({start,end,sz,base:h,rise:step/2,n:N,width:W});
      for(let j=0;j<N;j++){
        const x=start+(end-start)*(j+.5)/N;
        box('step',x,h+(j+1)*step/(2*N)-.103,sz,Math.abs(end-start)/N+.002,.206,W,0,sign>0?'up':'return');
      }
    }
    // Timber screens separate the shaft from the surrounding gallery.
    for(const z of [back,C,front])box('towerScreen',0,y+step/2,z,R*2,step,.105);
    box('towerScreen',R,y+step/4,C,.1,step/2,W*2);
    for(const z of [back,front])box('towerRail',(L+R)/2,mid+.51,z,L-R,1.02,.115);
  }
  deck(-L,L,-L,L,top,'towerRoof');
  box('cap',0,top+.64,0,6.55,1.28,6.55);
}

// The navigation mesh follows the same landing centres as the physical
// stairs. This also handles a route being recalculated halfway up a flight.
export function towerRoute(at,end,y,goalY,point){
  const {base,step,landing:L,centre:C,width:W,halfRun:R,front,back}=TOWER;
  const path=[],goal=towerFloor(goalY),level=(y-base)/step;
  const add=(x,z,f)=>path.push(point(x,z,base+f*step));
  const up=C+W/2,down=C-W/2;
  let f=towerFloor(y);
  const climb=goal>level;
  const onLanding=at.x>R-.35&&Math.abs(at.z-C)<W+.1&&Math.abs(level-Math.floor(level)-.5)<.08;
  const onFlight=Math.abs(at.x)<R+.35&&Math.abs(at.z-C)<W&&!(f===4&&at.z>C&&level>=4-.01);
  if(onFlight||onLanding){
    // The upper tread is flush with the next floor. It still belongs
    // to the return flight below, including when resuming on that tread.
    const n=Math.min(TOWER.floors-2,Math.max(0,Math.floor(level+(at.z<C?-.001:.001))));
    if(onLanding||(at.z>C)===climb){
      if(!onLanding)add(L,climb?up:down,n+.5);
      add(L,climb?down:up,n+.5);
    }
    f=climb?n+1:n;
    add(-L,climb?down:up,f);
  }else if(at.x>-R-.34){
    const lane=at.z>=C?front:back;
    add(Math.min(L,at.x),lane,f);add(-L,lane,f);
  }
  while(f!==goal){
    const dir=goal>f?1:-1,first=dir>0?up:down,second=dir>0?down:up;
    add(-L,first,f);add(L,first,f+dir*.5);add(L,second,f+dir*.5);
    f+=dir;add(-L,second,f);
  }
  if(end.x>-R-.35){
    const lane=end.z>=C?front:back;
    add(-L,lane,f);add(Math.min(end.x,L),lane,f);
  }
  add(end.x,end.z,f);
  return path;
}

// Contextual stair assist. It supplies movement input only, with no change
// to altitude, speed, cover, inventory or damage protection.
export function towerAction(b,p){
  if(!b||b.style!=='tower'||p.air||p.down||p.vehicle||p.out||p.action||p.bot||!p.ground)return 0;
  const dx=p.x-b.x,dz=p.z-b.z,x=dx*b.c+dz*b.s,z=dz*b.c-dx*b.s;
  if(p.y<.15&&Math.abs(x)<1.85&&Math.abs(z)>2.17&&Math.abs(z)<13.8)return 1;
  // After taking cover or stopping for supplies, E can resume the same trip.
  if(p.y>.15&&p.y<towerTop-.08&&Math.abs(x)<3.5&&Math.abs(z)<3.5)return p.stairGoal||1;
  if(Math.abs(p.y-towerTop)<.08&&Math.abs(x)<3.55&&Math.abs(z)<3.55&&
    (x< -2.18||Math.abs(z-TOWER.centre)>TOWER.width+.26||z>.05))return -1;
  return 0;
}
