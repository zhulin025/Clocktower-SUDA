import {global,local} from './shared/world.js';
import {towerRoute} from './shared/tower.js';
import {dist,dist3,BOUNDS,clamp} from './shared/rules.js';

class Heap {
  list=[];
  put(index,score){
    let i=this.list.length;
    while(i>0){
      const up=(i-1)>>1;
      if(this.list[up].score<=score)break;
      this.list[i]=this.list[up];i=up;
    }
    this.list[i]={index,score};
  }
  pop(){
    const first=this.list[0],last=this.list.pop();
    if(this.list.length){
      let i=0;
      while(2*i+1<this.list.length){
        let k=2*i+1;if(this.list[k+1]?.score<this.list[k].score)k++;
        if(last.score<=this.list[k].score)break;
        this.list[i]=this.list[k];i=k;
      }
      this.list[i]=last;
    }
    return first.index;
  }
}
const size=1.55,cols=Math.ceil((BOUNDS.r-BOUNDS.l)/size)+1,rows=Math.ceil((BOUNDS.b-BOUNDS.t)/size)+1;
const coord=i=>({x:(i%cols)*size+BOUNDS.l,z:Math.floor(i/cols)*size+BOUNDS.t,y:0});
export class Navigation{
  constructor(world){
    this.w=world;this.mask=new Int8Array(cols*rows);this.cache=new Map();
    this.cost=new Float32Array(cols*rows);this.by=new Int32Array(cols*rows);this.closed=new Int32Array(cols*rows);this.visit=new Int32Array(cols*rows);this.seq=0;
  }
  open(i){
    if(i<0||i>=cols*rows)return false;
    if(!this.mask[i]){
      const p=coord(i);
      this.mask[i]=!this.w.onSite(p.x,p.z)||this.w.inside(p.x,p.z,.62)||!this.w.free(p.x,0,p.z,.62)?-1:1;
    }
    return this.mask[i]>0;
  }
  node(p){
    const mid=Math.round((p.x-BOUNDS.l)/size)+cols*Math.round((p.z-BOUNDS.t)/size);
    if(this.open(mid))return mid;
    let best=Infinity,index=-1;
    for(let j=-5;j<=5;j++)for(let i=-5;i<=5;i++){
      const k=mid+i+cols*j;
      if(this.open(k)){
        const d=dist(p,coord(k));if(d<best){best=d;index=k}
      }
    }
    return index;
  }
  clear(a,b){
    const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
    if(!d)return true;
    for(const r of [-.42,0,.42]){
      if(this.w.ray(a.x+dz/d*r,.56,a.z-dx/d*r,dx/d,0,dz/d,d)<d-.01)return false;
    }
    return true;
  }
  outdoor(from,to){
    if(this.clear(from,to))return [to];
    const start=this.node(from),end=this.node(to);
    if(start<0||end<0)return [to];
    const k=start+end*1e6;
    if(this.cache.has(k))return [...this.cache.get(k),to];
    const heap=new Heap(),{visit,cost,closed,by}=this,stamp=++this.seq;heap.put(start,0);
    visit[start]=stamp;cost[start]=0;by[start]=-1;
    const x=end%cols,z=Math.floor(end/cols),heuristic=i=>Math.hypot(i%cols-x,Math.floor(i/cols)-z);
    let best=start,n=0;
    while(heap.list.length&&++n<14000){
      const i=heap.pop();
      if(closed[i]===stamp)continue;closed[i]=stamp;
      if(heuristic(i)<heuristic(best))best=i;
      if(i===end)break;
      for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
        if(!u&&!v||i%cols+u<0||i%cols+u>=cols)continue;
        const j=i+u+v*cols;
        if(closed[j]===stamp||!this.open(j))continue;
        if(u&&v&&(!this.open(i+u)||!this.open(i+v*cols)))continue;
        const c=cost[i]+(u&&v?1.414:1);
        if(visit[j]===stamp&&cost[j]<=c)continue;
        visit[j]=stamp;cost[j]=c;by[j]=i;heap.put(j,c+heuristic(j)*1.22);
      }
    }
    const path=[];
    for(let v=best;v>=0;v=by[v])path.push(coord(v));
    path.reverse();
    const smooth=[];
    let p=from;
    for(let j=0;j<path.length;){
      let i=Math.min(j+20,path.length-1);
      while(i>j&&!this.clear(p,path[i]))i--;
      smooth.push(p=path[i]);j=i+1;
    }
    if(this.cache.size>2048)this.cache.clear();
    if(best===end)this.cache.set(k,smooth);
    return [...smooth,to];
  }
  // Inside, the route follows the open cross corridors and actual stair treads.
  interior(b,from,to){
    const path=[],r=b.ramp,at=local(b,from.x,from.z),end=local(b,to.x,to.z);
    if(b.style==='tower')return towerRoute(at,end,from.y,to.y??0,(u,v,y)=>global(b,u,v,y));
    let f=clamp(Math.round((from.y-b.base)/b.step),0,b.floors-1);
    const goal=clamp(Math.round(((to.y||0)-b.base)/b.step),0,b.floors-1);
    const node=(u,v)=>path.push(global(b,u,v,b.base+f*b.step));
    const low=r.start-1.16,high=r.end+.92;
    if(Math.abs(at.z-r.sz)<r.width*.51&&at.x>r.start-.36&&at.x<r.end+.15){
      f=clamp(goal>(from.y-b.base)/b.step?Math.ceil((from.y-b.base)/b.step):Math.floor((from.y-b.base)/b.step),0,b.floors-1);
      const x=goal>(from.y-b.base)/b.step?high:low;node(x,r.sz);node(x,0);
    }else if(Math.abs(at.z)>.42)node(at.x,0);
    while(f!==goal){
      const up=goal>f,a=up?low:high,z=up?high:low;
      node(a,0);node(a,r.sz);f+=up?1:-1;node(z,r.sz);node(z,0);
    }
    if(Math.abs(end.z)>.4)node(end.x,0);path.push(to);
    return path;
  }
  route(from,target){
    const a=this.w.inside(from.x,from.z),b=this.w.inside(target.x,target.z);
    const path=[];
    if(a&&b===a)return this.interior(a,from,target);
    const door=(b,q,inside)=>{
      const front=local(b,q.x,q.z).z>=0;
      return global(b,front?0:b.backU,(front?1:-1)*(inside?b.d/2-1:b.exits[+front]+1.56),inside?b.base:0);
    };
    let start=from,end=target;
    if(a){
      start=door(a,target,false);
      path.push(...this.interior(a,from,door(a,target,true)),start);
    }
    if(b)end=door(b,from,false);
    path.push(...this.outdoor(start,end));
    if(b){
      const p=door(b,from,true);
      path.push(p,...this.interior(b,p,target));
    }
    return path;
  }
}
