import {clamp,dist,random,BOUNDS,TEAM_BOUNDS,EYE} from './rules.js';

export function local(b,x,z) {
  const u=x-b.x,v=z-b.z;
  return {x:u*b.c+v*b.s,z:-u*b.s+v*b.c};
}
export function global(b,u,v,y=0) {
  return {x:b.x+u*b.c-v*b.s,z:b.z+u*b.s+v*b.c,y};
}
export function place(b,u,v,y=0){return {...global(b,u,v,y),a:b.ang}}
export const nonBuildings=new Set(['gate','northgate','dongwubridge','west_gate','lawn_sculpture','taoran','yiqing','fangta']);
import {shell} from './shell.js';
const brick=new Set(['clocktower','suntang','getang','weige','redbuilding','zishi','wenxing_hall','stjohn','cunju','fengming','boxi','jingxian','yunxiu','lvbo','zunshi','boxi_clinic','chongyuan','mainlibrary','jingyun','xiarun','dongrui','qiuyun','chunhui','museum']);
const key=(x,z)=>x*2048+z;
const unit=5;
function bounds(o){
  const dx=Math.abs(o.c)*o.w/2+Math.abs(o.s)*o.d/2,dz=Math.abs(o.s)*o.w/2+Math.abs(o.c)*o.d/2;
  o.x0=o.x-dx;o.z0=o.z-dz;o.x1=o.x+dx;o.z1=o.z+dz;
}
function index(grid,obj,pad=0){
  for(let x=Math.floor((obj.x0-pad)/unit);x<=Math.floor((obj.x1+pad)/unit);x++)
    for(let z=Math.floor((obj.z0-pad)/unit);z<=Math.floor((obj.z1+pad)/unit);z++){
      const i=key(x,z);let list=grid.get(i);
      if(!list)grid.set(i,list=[]);list.push(obj);
    }
}
export function overlaps(o,x,z,r=.34) {
  const dx=x-o.x,dz=z-o.z,u=Math.abs(dx*o.c+dz*o.s)-o.w/2,v=Math.abs(dz*o.c-dx*o.s)-o.d/2;
  return u<r&&v<r&&(u<=0||v<=0||u*u+v*v<r*r);
}
const empty=[];
export class Campus {
  constructor(data){
    this.data=data;this.grid=new Map;this.lots=new Map;this.boxes=[];this.buildings=[];this.byId={};this.props=[];this.trees=[];this.query={id:0};
    for(const m of data.places) {
      const b={...m,c:Math.cos(m.ang),s:Math.sin(m.ang),boxes:[],openings:[],displays:[],stairs:[],details:[],partitions:[]};
      this.byId[b.id]=b;
      if(!nonBuildings.has(b.id))this.build(b);
    }
    const ring=data.walls.flat();
    this.border=[];
    for(let i=0;i<ring.length;i+=2){
      const x=ring[i],z=ring[i+1],dx=ring[(i+2)%ring.length]-x,dz=ring[(i+3)%ring.length]-z;
      if(Math.hypot(dx,dz)>.05)this.border.push({x,z,dx,dz,len:Math.hypot(dx,dz)});
    }
    this.exterior();
    this.points=['clocktower','suntang'].map((id,i)=>{
      const b=this.byId[id];return {...global(b,0,0,b.base+b.step),id:i?'B':'A',building:id,name:b.name+' 2F',r:3.52};
    });
  }
  onSite(x,z){
    let hit=false;
    for(const side of this.border)if((side.z>z)!==(side.z+side.dz>z)&&x<side.x+side.dx*(z-side.z)/side.dz)hit=!hit;
    return hit||!!this.inside(x,z,4.75);
  }
  project(x,z){
    if(this.onSite(x,z))return {x,z};
    let d=Infinity,r;
    for(const s of this.border){
      const t=clamp(((x-s.x)*s.dx+(z-s.z)*s.dz)/(s.len*s.len),0,1);
      const u=s.x+t*s.dx,v=s.z+t*s.dz,gap=(x-u)**2+(z-v)**2;
      if(gap<d){d=gap;r={x:u,z:v}}
    }
    return r;
  }
  cell(id){return this.traffic?.get(id)||this.grid.get(id)||empty}
  at(x,z){return this.cell(key(Math.floor(x/unit),Math.floor(z/unit)))}
  // Static obstacles are shared by rooms. Each match owns just the small
  // overlay containing its cars. No simulation can affect another lobby.
  withFleet(fleet){
    const w=Object.create(this);w.staticWorld=this.staticWorld||this;
    w.install(fleet);return w;
  }
  install(fleet){
    const traffic=new Map;
    this.fleet=fleet;
    for(const v of fleet){
      const car=v.type==='car';
      const o={t:'vehicle',id:v.id,x:v.x,z:v.z,w:car?1.94:.64,d:car?4.47:2.26,c:Math.cos(v.yaw),s:Math.sin(v.yaw),lo:.04,hi:car?.93:.77,mark:0};
      bounds(o);index(traffic,o,.75);
      const top={...o,w:car?1.61:.47,d:car?2.54:.98,lo:o.hi,hi:car?1.454:1.071};
      top.x-=o.s*.14;top.z+=o.c*.14;
      if(!v.driver){bounds(top);index(traffic,top,.75);}
    }
    for(const [i,rows] of traffic)traffic.set(i,rows.concat(this.grid.get(i)||empty));
    this.traffic=traffic;
  }
  inside(x,z,margin=0){
    for(const b of this.lots.get(key(Math.floor(x/unit),Math.floor(z/unit)))||empty){
      const room=b.building,p=local(room,x,z);
      for(const r of room.arch.rooms)if(p.x>r[0]-margin&&p.x<r[2]+margin&&p.z>r[1]-margin&&p.z<r[3]+margin)return room;
    }
  }
  box(b,t,u,y,v,w,h,d,rot=0,tag=''){
    if(w<.001||h<.001||d<.001)return;
    const a=(b?.ang||0)+rot,p=b?global(b,u,v,y):{x:u,z:v,y};
    const o={...p,u,v,w,h,d,a,c:Math.cos(a),s:Math.sin(a),lo:y-h/2,hi:y+h/2,t,tag,mark:0};
    bounds(o);index(this.grid,o,.55);this.boxes.push(o);
    if(b)b.boxes.push(o);else this.props.push(o);
    return o;
  }
  build(b) {
    const classic=b.id==='clocktower',red=b.id==='suntang',isHall=classic||red||b.id==='getang'||b.id==='weige';
    const {floors,top,base:baseY,core}=b.arch;
    const [shiftX,shiftZ,w,d]=core;
    const step=(top-baseY)/floors;
    const centre=global(b,shiftX,shiftZ);
    b.anchor={x:b.x,z:b.z};b.x=centre.x;b.z=centre.z;
    b.base=baseY;
    const l=w/2,r=d/2;
    Object.assign(b,{w,d,floors,step,top,brick:brick.has(b.id),hall:isHall,
      style:b.id.includes('dining')?'dining':b.id.startsWith('dorm')?'dorm':b.id==='mainlibrary'?'library':classic?'clock':red?'math':'class'});
    bounds(b);this.buildings.push(b);
    // Keep the original transform accessible at all times. An annex may be
    // much longer than the stair hall, so index the entire surveyed parcel.
    const lot={...b,...b.anchor,w:b.L+3,d:b.W+3,building:b};bounds(lot);
    index(this.lots,lot,6);
    const box=(...a)=>this.box(b,...a);
    const run=Math.min(l*2-4.93,Math.max(step*1.12,Math.min(l-2.98,Math.max(5.3,step*1.58)))),end=l-1.91,start=end-run;
    const width=clamp(d*.26,1.82,2.7),sz=-r+width/2+.82,front=sz+width/2,back=sz-width/2;
    b.ramp={start,end,sz,run,width,front,back};
    // Rixin's old-gate annex sits opposite the centre bay. Use the west bay.
    b.backU=b.id==='rixin'?-6.83:floors>1?Math.min(0,start-1.49):0;
    shell(b,box);
    for(let i=0;i<floors;i++){
      const base=baseY+i*step;
      if(i===0)box('base',0,(base-.21)*.5,0,w,.21+base,d);
      else {
        const slab=(a,b,c,e)=>box('slab',(a+b)/2,base-.108,(c+e)/2,b-a,.216,e-c);
        slab(-l,start,-r,r);slab(end,l,-r,r);slab(start,end,-r,back);slab(start,end,front,r);
        if(i===floors-1)box('rail',start,base+.46,sz,.11,.92,width);
      }
      if(i<floors-1){
        const n=Math.ceil(step/.195),t=run/n;
        for(let j=0;j<n;j++)box('step',start+(j+.5)*t,base+(j+1)*step/n-.115,sz,t+.003,.23,width);
        b.stairs.push({...b.ramp,base,n});
        for(const edge of [front,back]){
          for(let j=0;j<n;j+=2){
            const span=Math.min(2,n-j);
            box('banister',start+(j+span/2)*t,base+(j+span)*step/n+.335,edge,t*span,.82,.095);
          }
        }
      }
      // Separate the two wings while leaving a central route to both landings.
      const parts=[];
      if(w>=22&&d>9)parts.push(-l*.48);
      if(start>5.25&&d>9)parts.push(start-2.08);
      if(w>60)parts.push(9);
      for(const x of parts){
        const gap=1.62;
        for(const s of [-1,1])box('partition',x,base+step/2,s*(r+gap)/2,.22,step,r-gap);
        box('partition',x,base+(step+2.62)/2,0,.22,step-2.62,gap*2);
        b.partitions.push({x,base,gap});
      }
      const furniture=(kind,u,v,W,H,D,turn=0)=>{
        if(!i&&v<0&&Math.abs(u-b.backU)<W/2+1.18)return;
        if(b.links.some(t=>t.side?Math.abs(t.rim-u)<W/2+2&&Math.abs(t.x-v)<t.size/2+D/2+.7:Math.abs(t.rim-v)<D/2+2&&Math.abs(t.x-u)<t.size/2+W/2+.7))return;
        if(u-W/2< -l+.46||u+W/2>l-.46||Math.abs(v)+D/2>r-.48)return;
        if(u+W/2>start-1.65&&v-D/2<.65&&floors>1)return;
        if(Math.abs(u)<2.6+W/2||parts.some(x=>Math.abs(u-x)<W/2+.36))return;
        box(kind,u,base+H/2,v,W,H,D,turn);
      };
      if(d>=9.1){
        const count=Math.max(1,Math.floor((l-2.2)/4.1)),spacing=(l-2.55)/count;
        for(let j=0;j<count;j++)for(const sign of [-1,1]){
          const x=sign*(3.15+(j+.39)*spacing);
          for(let k of [-1,1]){
            const v=k*(r-1.67);
            const kind=b.style==='dining'&&k<0&&j%2?'counter':b.style==='dining'?'table':b.style==='dorm'?'bed':b.style==='library'||(k<0&&j%2===0)?'shelf':b.style==='clock'?'sofa':'desk';
            furniture(kind,x,v,2.16,kind==='shelf'?1.84:kind==='counter'?1.1:kind==='bed'?.55:.94,kind==='table'?1.35:.88);
            for(let a=r-5;a>2.7;a-=3.5)furniture(b.style==='library'?'shelf':'table',x,k*a,2.05,b.style==='library'?1.8:.87,1.08);
          }
        }
      }
      if(w>18&&d>9){
        for(const dir of [-1,1]){
          furniture('pillar',dir*Math.min(l*.63,5.55),r*.48,.57,step,.57);
          furniture('pillar',dir*Math.min(l*.63,5.55),-r*.48,.57,step,.57);
        }
      }
    }
    if(b.id!=='zunshi')box('roof',0,b.top-.12,0,w,.24,d);
    // A solid crown stops long range shots over a pitched roof.
    if(b.h>b.top+.2){
      const ph=classic?5.6:b.h-b.top;
      box('cap',0,b.top+ph*.26,0,w*.86,ph*.52,d*.64);
      if(classic)box('cap',0,20,.85,8.65,9.9,6.8);
    }
  }
  exterior(){
    const prop=(t,x,z,w,h,d,a=0,tag='')=>this.box(null,t,x,h/2,z,w,h,d,a,tag);
    const add=(b,t,x,z,w,h,d)=>prop(t,global(b,x,z).x,global(b,x,z).z,w,h,d,b.ang);
    const {clocktower:lin,suntang:jing,gate,northgate,fangta,lawn_sculpture:statue}=this.byId;
    for(const b of [gate,northgate])for(const s of [-1,1])add(b,'invisible',s*b.L*.39,0,b.L*.2,b.h*.62,b.W*.56);
    add(fangta,'invisible',0,0,6,23,6);add(statue,'invisible',0,0,5,4,3);
    // Temporary exercise cover on and around the two main approaches.
    const cover=[
      [-15,-32,3.2,1.18,1.25], [12,-31,3.4,1.3,1.25],[-29,-45,1.95,2.1,1.8],
      [28,-48,2.1,2,2.1],[-32,-18,1.65,1.3,3],[-30,6,2,1.45,3.25],
      [-12,-8,2.8,1.2,1.28],[14,3,3.1,1.3,1.24],[-3,17,3.4,1.1,1.34],
      [24,-15,1.6,2.1,2.7],[-25,-64,2.4,1.27,1.3],[18,-70,2.7,1.4,1.3],
      [-44,-31,3.3,1.2,1.3],[-62,20,1.5,1.45,3],[-72,-8,1.4,1.8,3]
    ];
    for(const [i,[x,z,w,h,d]] of cover.entries())if(!this.inside(x,z,1))prop(i%3===0?'bags':'crate',x,z,w,h,d,-.1413);
    for(const wall of this.data.walls)for(let i=2;i<wall.length;i+=2){
      const x=wall[i-2],z=wall[i-1],dx=wall[i]-x,dz=wall[i+1]-z;
      const l=Math.hypot(dx,dz),n=Math.ceil(l/4.25);
      for(let j=0;j<n;j++){
        const u=x+dx*(j+.5)/n,v=z+dz*(j+.5)/n;
        if(this.inside(u,v,5.45)||dist({x:u,z:v},northgate)<23||dist({x:u,z:v},this.byId.west_gate)<9)continue;
        prop('perimeter',u,v,l/n+.022,1.87,.28,Math.atan2(dz,dx));
      }
    }
    const rand=random(72);
    for(const b of this.buildings){
      for(const k of [-1,1]) {
        const p=global(b,-b.w*.32,k*(b.d/2+4.3));
        if(!this.inside(p.x,p.z,3)&&this.free(p.x,0,p.z,1.2))
          prop(rand()>.55?'bench':'crate',p.x,p.z,2.1,.88,.86,b.ang);
      }
    }
    const noCanopy=this.data.areas.filter(([kind])=>['water','hardcourt','pitch'].includes(kind)).map(([,poly])=>poly);
    this.foliageClear=(x,z)=>{
      for(const ring of noCanopy){
        let hit=false;
        for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
          const a=ring[i],b=ring[i+1],u=ring[j],v=ring[j+1];
          if((b>z)!==(v>z)&&x<(u-a)*(z-b)/(v-b)+a)hit=!hit;
        }
        if(hit)return false;
      }
      const bank=this.data.creek;
      for(let i=2;i<bank.length;i+=2){
        const u=bank[i-2],v=bank[i-1],dx=bank[i]-u,dz=bank[i+1]-v;
        const t=clamp(((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1),0,1);
        if((x-u-t*dx)**2+(z-v-t*dz)**2<26)return false;
      }
      return true;
    };
    const lanes=[];
    for(const [type,w,r]of this.data.roads)for(let j=2;j<r.length;j+=2){
      const x=r[j-2],z=r[j-1],dx=r[j]-x,dz=r[j+1]-z;
      if(dx*dx+dz*dz>.1)lanes.push({x,z,dx,dz,inv:1/(dx*dx+dz*dz),radius:w/2+.12});
    }
    this.paved=(x,z,extra=0)=>{
      for(const a of lanes){
        const t=clamp(((x-a.x)*a.dx+(z-a.z)*a.dz)*a.inv,0,1);
        if((x-a.x-a.dx*t)**2+(z-a.z-a.dz*t)**2<(a.radius+extra)**2)return true;
      }
      return false;
    };
    const tree=(x,z,s)=>{
      if(this.paved(x,z,.06))return;
      const axis=local(lin,x,z),entry=local(jing,x,z);
      if(Math.abs(axis.x)<14.5&&axis.z>4&&axis.z<94 || Math.abs(entry.x)<8.7 &&entry.z>3&&entry.z<39)return;
      if(this.inside(x,z,3)||!this.free(x,0,z,.85)||this.trees.some(p=>(x-p.x)**2+(z-p.z)**2<10))return;
      if(this.data.places.some(p=>nonBuildings.has(p.id)&&Math.hypot(x-p.x,z-p.z)<p.L*.54))return;
      const seed=rand();if(!this.foliageClear(x,z))return;
      this.trees.push({x,z,s,seed});prop('trunk',x,z,s*.53,s*4.8,s*.53);
    };
    for(const [x,z,s] of this.data.trees)tree(x,z,s);
    for(let i=0;i<14;i++)for(const dir of [-1,1]){
      const p=global(lin,dir*(26+rand()*3),22+i*8);tree(p.x,p.z,1.14+rand()*.4);
    }
    // Decorative roadside canopies outside the developed lots.
    for(let i=0;i<530;i++){
      const x=rand()*790-485,z=rand()*1200-938;
      if(x<-110||z<-195||x>110||z>105)tree(x,z,.71+rand()*.55);
    }
    // Surveyed courtyard wings, gate returns, railing and planters are
    // independent from the landmark GLBs. They also block vehicles and fire.
    for(const [x,z,w,d,a,lo,hi]of this.data.grounds?.walls||[]){
      this.box(null,'invisible',x,(lo+hi)/2,z,w,hi-lo,d,a,'courtyard');
    }
    for(const [x,z,s]of this.data.grounds?.trees||[])tree(x,z,s);
  }
  free(x,y,z,r=.345,h=1.77){
    for(const o of this.at(x,z))if(o.hi>y+.03&&o.lo<y+h&&overlaps(o,x,z,r))return false;
    return true;
  }
  // Exact ray vs oriented slabs. Grid traversal visits a large building only once per primitive.
  ray(x,y,z,dx,dy,dz,limit,record=null) {
    let X=Math.floor(x/unit),Z=Math.floor(z/unit);
    const sx=dx>0?1:-1,sz=dz>0?1:-1;
    const tx=dx?unit/Math.abs(dx):Infinity,tz=dz?unit/Math.abs(dz):Infinity;
    let a=dx?((X+(dx>0?1:0))*unit-x)/dx:Infinity,b=dz?((Z+(dz>0?1:0))*unit-z)/dz:Infinity;
    const id=++this.query.id;
    for(let i=0;i<500;i++) {
      const rows=this.cell(key(X,Z));
      if(rows)for(const o of rows) {
        if(o.mark===id)continue;o.mark=id;
        let t0=.00001,t1=limit;
        if(Math.abs(dy)<1e-8){if(y<o.lo||y>o.hi)continue}
        else {
          const v=(o.lo-y)/dy,w=(o.hi-y)/dy;
          t0=Math.max(t0,Math.min(v,w));t1=Math.min(t1,Math.max(v,w));if(t0>t1)continue;
        }
        const u=x-o.x,v=z-o.z;
        const rx=u*o.c+v*o.s,rz=v*o.c-u*o.s,vx=dx*o.c+dz*o.s,vz=dz*o.c-dx*o.s;
        if(Math.abs(vx)<1e-8){if(Math.abs(rx)>o.w/2)continue}
        else {
          const a=(-o.w/2-rx)/vx,b=(o.w/2-rx)/vx;
          t0=Math.max(t0,Math.min(a,b));t1=Math.min(t1,Math.max(a,b));if(t0>t1)continue;
        }
        if(Math.abs(vz)<1e-8){if(Math.abs(rz)>o.d/2)continue}
        else {
          const a=(-o.d/2-rz)/vz,b=(o.d/2-rz)/vz;
          t0=Math.max(t0,Math.min(a,b));t1=Math.min(t1,Math.max(a,b));if(t0>t1)continue;
        }
        if(t0<=limit){limit=t0;if(record)record.hit=o}
      }
      if(Math.min(a,b)>limit)break;
      if(a<b){a+=tx;X+=sx}else{b+=tz;Z+=sz}
    }
    return limit;
  }
  safe(x,z,r=0.55){
    if(!this.onSite(x,z))({x,z}=this.project(x,z));
    for(let k=0;k<800;k++){
      const a=k*2.39996,s=Math.sqrt(k)*1.75;
      const p={x:clamp(x+Math.cos(a)*s,BOUNDS.l+1,BOUNDS.r-1),z:clamp(z+Math.sin(a)*s,BOUNDS.t+1,BOUNDS.b-1),y:0};
      if(this.onSite(p.x,p.z)&&!this.inside(p.x,p.z,1.1)&&this.free(p.x,0,p.z,r))return p;
    }
    return {x:0,z:0,y:0};
  }
}
export function move(world,p,input,dt,mode) {
  const bounds=mode==='control'?TEAM_BOUNDS:BOUNDS;
  const radius=.315;
  if(p.air)return;
  p.crouch=!!input.crouch||!!p.down||!!p.crouch&&!world.free(p.x,p.y,p.z,radius,1.78);
  const height=p.down?.66:p.crouch?1.25:1.78;
  const speed=p.down?.93:p.crouch?2.56:input.ads?3.04:input.run?7.65:5.15;
  const m=Math.max(1,Math.hypot(input.x,input.z)),c=Math.cos(input.yaw),s=Math.sin(input.yaw);
  const dx=dt*speed*(c*input.x+s*input.z)/m,dz=dt*speed*(s*input.x-c*input.z)/m;
  if(input.jump&&p.ground&&!p.crouch){p.vy=6.35;p.ground=false}
  let x=clamp(p.x+dx,bounds.l,bounds.r),z=clamp(p.z+dz,bounds.t,bounds.b),y=p.y;
  for(let i=0;i<3;i++){
    let pushed=false;
    for(const o of world.at(x,z)){
      if(o.hi<=y+.001||o.lo>=y+height-.001||!overlaps(o,x,z,radius))continue;
      // Vaulting folds the legs, but still requires a full-height landing at
      // the sill. A player cannot climb an intact wall or a closed window.
      if(o.t==='sill'&&p.vy>0&&o.hi>y&&o.hi-y<.9&&world.free(x,o.hi,z,radius-.02,height-.007)){
        y=o.hi;p.vy=0;p.ground=true;continue;
      }
      if(o.hi<=y+.268&&p.vy<=0&&world.free(x,o.hi,z,radius-.02,height-.02)){
        y=o.hi;p.ground=true;continue;
      }
      // Multiple treads may overlap a capsule. Ascend in order of their top surfaces.
      if((o.t==='step'||o.t==='approach')&&o.hi<=y+.268&&p.vy<=0){y=o.hi;p.ground=true;continue}
      const u=(x-o.x)*o.c+(z-o.z)*o.s,v=(z-o.z)*o.c-(x-o.x)*o.s;
      let rx=u-clamp(u,-o.w/2,o.w/2),rz=v-clamp(v,-o.d/2,o.d/2);
      const len=Math.hypot(rx,rz);
      if(len>.000001){const delta=(radius+.0001)/len-1;rx*=delta;rz*=delta}
      else if(o.w/2-Math.abs(u)<o.d/2-Math.abs(v))rx=(u<0?-1:1)*(o.w/2+radius+.0001)-u;
      else rz=(v<0?-1:1)*(o.d/2+radius+.0001)-v;
      x+=rx*o.c-rz*o.s;z+=rx*o.s+rz*o.c;pushed=true;
    }
    if(!pushed)break;
  }
  if(mode!=='control'&&!world.onSite(x,z)&&world.onSite(p.x,p.z)){x=p.x;z=p.z}
  let floor=0,ceiling=1e4;
  for(const o of world.at(x,z)){
    if(!overlaps(o,x,z,radius-.0001))continue;
    if(o.hi<=y+.002)floor=Math.max(floor,o.hi);
    if(o.lo>=y+height-.002)ceiling=Math.min(ceiling,o.lo);
  }
  p.vy=Math.max(-23,(p.vy||0)-17*dt);
  const next=y+p.vy*dt;
  if(next<=floor+.001||(p.ground&&p.vy<=0&&y-floor<=.255)){
    y=floor;p.vy=0;p.ground=true;
  }else if(next+height>=ceiling){
    y=ceiling-height;p.vy=Math.min(0,p.vy);p.ground=false;
  }else{y=next;p.ground=false}
  Object.assign(p,{x,y,z});
}
export function lookRay(world,p,dir,len){
  return world.ray(p.x,p.y+EYE(p),p.z,dir.x,dir.y,dir.z,len);
}


// Shared reach checks keep prompts consistent with server decisions.
export function visibleBetween(world,p,q,smoke) {
    const y=p.y+EYE(p),h=q.y+EYE(q)-.13-y,dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,h,dz);
    if(smoke)for(const s of smoke) {
      const t=clamp(((s.x-p.x)*dx+(s.y-y)*h+(s.z-p.z)*dz)/(d*d),0,1);
      if(d>3&&Math.hypot(p.x+dx*t-s.x,y+h*t-s.y,p.z+dz*t-s.z)<4.6)return false;
    }
    return d<.2||world.ray(p.x,y,p.z,dx/d,h/d,dz/d,d)>=d-.12;
  }

export function nearestLoot(world,p,loot) {
    let best=null,d=2.35;
    for(const l of loot){
      if(Math.abs(l.y-p.y)>.95||Math.abs(l.x-p.x)>d||Math.abs(l.z-p.z)>d)continue;
      const v=dist(p,l);
      if(v<d&&(v<.2||world.ray(p.x,p.y+.48,p.z,(l.x-p.x)/v,0,(l.z-p.z)/v,v)>=v-.1)){best=l;d=v}
    }
    return best;
  }
