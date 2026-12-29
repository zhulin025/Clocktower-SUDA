import {clamp,dist} from './rules.js';

// These open courtyards and paths share an unobstructed line to a lookout
// window. Keep the flight vertical over a clear landing pad.
export const LOOKOUT_DROPS=[
  [-178,-556],[-242,-540],[-211,-480],[-237,-574],
  [-238,-477],[18,-561],[-13,-519],[-14,-639]
];
export const WAVES=[{start:35,land:52},{start:122,land:138}];

export function openPad(w,x,z){
  if(!w.onSite(x,z)||w.inside(x,z,3.4)||!w.free(x,0,z,1.4,70)||!w.foliageClear(x,z))return false;
  for(let i=0;i<10;i++){
    const a=i*.2*Math.PI,u=x+3.6*Math.sin(a),v=z+3.6*Math.cos(a);
    if(!w.onSite(u,v)||!w.free(u,0,v,1.2,70))return false;
  }
  return true;
}
export function supplySite(w,wave,rand,zone){
  if(!wave){
    const first=Math.floor(rand()*LOOKOUT_DROPS.length);
    for(let j=0;j<LOOKOUT_DROPS.length;j++){
      const [x,z]=LOOKOUT_DROPS[(j+first)%LOOKOUT_DROPS.length];
      if(openPad(w,x,z))return {x,z};
    }
  }
  // A golden-angle spiral covers the inner next ring, even on a map edge.
  const initial=rand()*2*Math.PI;
  for(let j=0;j<120;j++){
    const a=initial+j*2.3999632,r=zone.r*(.14+.64*Math.sqrt(j/120));
    const x=Math.round(zone.x+Math.sin(a)*r),z=Math.round(zone.z+Math.cos(a)*r);
    if(openPad(w,x,z))return {x,z};
  }
  return null;
}
export function supplyHeight(a,t){
  const f=clamp((t-a.start)/(a.land-a.start),0,1);
  // A short initial fall blends into steady canopy descent.
  return 66*(1-f)*(1-.12*f);
}

// One pack is collected by one player. Bots close enough to contest a
// landing still use the normal navigation, vision and pickup rules.
export function advanceSupplies(r){
  for(const [wave,timing] of WAVES.entries()){
    if(r.time<timing.start||r.released[wave])continue;
    r.released[wave]=true;
    const site=supplySite(r.world,wave,r.rand,r.zone.next);
    if(!site)continue;
    const a={...site,...timing,wave,y:0};
    r.cargo.push(a);
    r.event('inbound',{...a});
  }
  for(const a of r.cargo){
    if(!a.contest&&r.time>=a.land-5){
      a.contest=true;
      const nearby=r.players.filter(p=>p.bot&&p.alive&&!p.air&&!p.vehicle&&!p.ai.tower&&
        dist(p,a)<178&&dist(r.zone,p)<r.zone.r-8);
      nearby.sort((p,q)=>dist(p,a)-dist(q,a));
      for(const p of nearby.slice(0,3)){
        p.ai.supply=a;p.ai.path=[];p.ai.next=0;
      }
    }
    if(!a.id&&r.time>=a.land){
      const l=r.item('supply',a);
      a.id=l.id;
      r.event('drop',{l});
    }
  }
}
