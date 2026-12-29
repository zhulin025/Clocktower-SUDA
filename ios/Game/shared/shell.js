// Surveyed geometry is immutable. The same openings are used by locomotion,
// ray tests, stair connections and the triangle cutter on the client.
import {clamp} from './rules.js';
import {facades} from './facades.js';

export function shell(b,box){
  const {arch,w,d,top,base,floors,step}=b;
  const classic=b.id==='clocktower',sun=b.id==='suntang',open=b.id==='zunshi';
  const library=b.id==='mainlibrary',offsetZ=arch.core[1];
  b.cuts=[];b.entrances=[];b.panes=[];b.links=[];b.exits=[];
  const cut=(x,y,z,sx,sy,sz)=>b.cuts.push([x-sx/2,y-sy/2,z-sz/2,x+sx/2,y+sy/2,z+sz/2]);
  const solid=(side,t,x,y,z,w,h,d)=>side?box(t,z,y,x,d,h,w,0,'x'):box(t,x,y,z,w,h,d,0,'z');
  for(const [l,n,r,s]of arch.outer)box('shell',(l+r)/2,b.h*.45,(n+s)/2,r-l,b.h*.9,s-n);
  if(library){
    // Keep the native pavilion and court under open sky. Low paving can be
    // stepped onto, but the visible pavilion walls stop movement and shots.
    box('shell',-6.54,1.9,-1.52-offsetZ,10.19,3.8,23.73);
    box('plinth',4.6,.12,-1.52-offsetZ,32.69,.24,23.75);
  }
  for(const [i,[x1,z1,x2,z2]] of arch.rooms.entries()){
    const cx=(x1+x2)/2,cz=(z1+z2)/2,sx=x2-x1,sz=z2-z1;
    if(!open)cut(cx,(top+base)/2,cz,sx-.18,top-base-.16,sz-.18);
    if(i){
      for(let f=0;f<=floors;f++){
        const y=base+step*f;
        box(f===0?'base':f===floors?'roof':'slab',cx,y-.108,cz,sx,.216,sz);
        if(f===floors)break;
        // Wing aisles stay clear irrespective of which side the link opens on.
        if(library){
          // Reading tables and stacks leave clear north/south aisles on the
          // two sides, a clear west entry and a straight path across the yard.
          if(i===3){
            for(const z of [z1+1.82,z2-1.8])for(const x of [-32,-27,-20,-15,-9,-5,5,10,15,20,28,33]){
              box(z<cz?'shelf':'desk',x,y+(z<cz?.92:.425),z,2.33,z<cz?1.84:.85,.79);
            }
          }else for(const u of [i===2?x1+6.23:x1+2.16,x2-2.16])for(const v of [z1+4.6,z1+9.25,z2-5.35]){
            box('shelf',u,y+.92,v,2.24,1.84,.86);
          }
          continue;
        }
        const deep=sz>sx;
        if(Math.min(sx,sz)>6.5&&Math.max(sx,sz)>10.2)for(const sign of [-1,1]){
          const u=deep?cx+sign*(sx/2-1.4):cx,v=deep?cz:cz+sign*(sz/2-1.3);
          if(!deep)box(f%2?'desk':'sofa',u,y+.425,v,2.31,.85,.79);
        }
      }
    }
    for(const side of [false,true])for(const sign of [-1,1]){
      const lo=side?z1:x1,hi=side?z2:x2;
      const rim=side?(sign<0?x1:x2):(sign<0?z1:z2),edge=rim-sign*.14;
      const links=[];
      for(const [k,[a,n,c,s]]of arch.rooms.entries()){
        if(k===i||Math.abs(rim-(side?(sign<0?c:a):(sign<0?s:n)))>.003)continue;
        const left=Math.max(lo,side?n:a),right=Math.min(hi,side?s:c);
        if(right-left<1.58)continue;
        const byStair=library&&!side&&left>0;
        const x=byStair?24.57:(left+right)/2;
        const size=byStair?4.8:Math.min(right-left-.48,Math.max(2.08,(right-left)*.62),7.8);
        links.push({x,opening:size,link:true,range:[left,right]});
        if(k>i){
          if(side)cut(rim,(top+base)/2,x,.55,top-base-.28,size);
          else cut(x,(top+base)/2,rim,size,top-base-.28,.55);
          b.links.push({side,x,rim,size,i,k});
        }
      }
      for(let floor=0;floor<floors;floor++){
        const y=base+step*floor;
        const list=links.map(t=>({...t,head:Math.min(step-.24,2.92),sill:0}));
        const door=!floor&&(library?(side?i===1&&sign<0:i===0||i===3):!i&&!side);
        if(door){
          const court=library&&!side&&(i===0?sign<0:sign>0);
          const opening=court?2.47:clamp((hi-lo)*.13,2.21,classic?3.05:sun?2.8:3.38);
          const head=Math.min(step-.32,classic?3.33:2.82);
          const reach=side?38.45:arch.egress[sign>0?1:0];
          const x=side?-offsetZ:sign>0?0:b.backU;
          const face=court?(sign<0?9.8:-12.6)-offsetZ:sign*reach;
          list.push({door:true,court,x,opening,sill:0,head,reach,face});
          if(!court){
            b.entrances.push({side,sign,u:side?face:x,v:side?x:face});
            if(!side)b.exits[sign>0?1:0]=reach;
          }
        }
        // These are the actual bays between the court mullions. The original
        // glass follows a different vertical rhythm from the playable floors.
        // Where a floor meets a brick spandrel, leave the spandrel untouched.
        if(library&&((!side&&((i===0&&sign<0)||(i===3&&sign>0)))||(side&&i===2&&sign<0))){
          const row=[[1.29,2.67],[5.32,6.21],null,[10.76,11.27],[14.1,15.23]][floor];
          const face=side?20.8:(i===0?10.05:-13.15)-offsetZ;
          const bays=side?[-9.91,-5.25,-.59,4.07,8.72].map(z=>z-offsetZ)
            :i===0?[3.79,7.92,12.05,16.18,20.31]:[3.55,7.56,11.56,15.56,19.57];
          if(row)for(const x of bays){
            if(list.some(q=>Math.abs(q.x-x)<q.opening/2+.92))continue;
            list.push({x,opening:side?1.73:1.405,sill:row[0]-y,head:row[1]-y,face});
          }
        }
        if(!i&&!side&&!open&&(!library||sign>0)){
          // Leave the clock's large west tracery, the central arcade and the
          // projecting bay of Sun Hall intact. Only cut actual window panes.
          const windows=classic||sun?
            (classic?[-16.14,-13.08,-10,-6.88,6.88,10,13.08,16.14]:[-15.55,-12.08,-8.62,8.62,12.08,15.55])
             .filter(x=>!classic||sign<0||floor===0||x>-12)
             .map(x=>[x,classic?1.18:1.19,classic?.888:.795,classic?3.42:2.69,classic?9.36:9.86]):
            (arch.lights?.[floor*2+(sign>0?1:0)]||[]);
          for(const [x,opening,sill,hh,reach]of windows){
            if(x-opening/2<lo+.28||x+opening/2>hi-.28||list.some(q=>Math.abs(q.x-x)<(q.opening+opening)/2+.33||q.range&&x>q.range[0]-1&&x<q.range[1]+1))continue;
            list.push({x,opening,head:Math.min(hh,step-.28),sill,reach,bay:classic?3.08:3.47});
          }
        }
        const wall=(x,yy,width,height,t='wall')=>solid(side,t,x,yy,edge,width,height,.28);
        if(open){
          // The two short entrance cuts used to leave a locker across the passage.
          if(door&&sign>0)cut(0,1.324,0,2.43,2.69,sz+3.64);
          continue;
        }
        let start=lo;
        for(const op of list.sort((a,b)=>a.x-b.x)){
          const {x,opening,sill,head,link,door,reach}=op;
          const a=x-opening/2,e=x+opening/2;
          if(a>start+.001)wall((start+a)/2,y+step/2,a-start,step);
          if(sill)wall(x,y+sill/2,opening,sill,'sill');
          wall(x,y+(head+step)/2,opening,step-head);
          const actual={side,sign,x,edge,base:y,i:floor,...op};
          if(!link){
            b.openings.push(actual);
            const dz=Math.max(.3,((op.face??sign*reach)-rim)*sign);
            const centre=rim+sign*dz/2;
            const over=op.court?.34:door?(base?1.48:6.46):.285;
            if(side)cut(centre,y+(sill+head)/2,x,dz+over,head-sill+.018,opening+.012);
            else cut(x,y+(sill+head)/2,centre,opening+.012,head-sill+.018,dz+over);
            // The renderer uses the original clipped glass and window frames.
            // No glass is reinstated across a doorway or in collision geometry.
            if(!door)b.cuts.at(-1).glazing=side?2*sign:sign;
            // The sides of long, recessed vestibules block shots through the masonry.
            if(dz>.61)for(const a of [-1,1]){
              solid(side,'reveal',x+a*(opening/2+.088),y+(sill+head)/2,centre,.176,head-sill,dz);
            }
          }else b.panes.push(actual);
          start=e;
        }
        if(hi>start+.001)wall((start+hi)/2,y+step/2,hi-start,step);
      }
    }
  }
  // The playable rooms are inset from the original GLB. Use its baked
  // exterior skin for movement, camera sweeps and line of sight alike.
  for(const [u,v,w,d,top] of facades[b.id]||[]){
    box(top&&top>base?'sill':'shell',(u+w/2)/10,(top||base+2.6)/2,(v+d/2)/10,w/10,top||base+2.6,d/10,0,'facade');
  }
  if(base>0){
    // Native stone podiums and stairs. Invisible half-treads let a capsule
    // climb the original 30–35 cm stone risers without snagging.
    const half=classic?4.52:3.36;
    for(const sign of [-1,1]){
      const porch=classic?12.34:sign>0?(sun?12.74:13.33):d/2+.9;
      const end=classic?15.04:sign>0?(sun?14.78:15.48):porch+1.72*base;
      const n=Math.ceil(base/.166),pitch=(end-porch)/n;
      const span=porch-d/2;
      box('plinth',0,base/2,sign*(d/2+span/2),half*2,base,span);
      if(classic)box('plinth',0,base/2,sign*(d/2+1.49),19.94,base,2.98);
      if(sun)box('plinth',0,base/2,sign*(d/2+.329),w,base,.658);
      b.exits[sign>0?1:0]=end;
      for(let j=0;j<n;j++){
        const h=base*(1-j/n);
        box('approach',0,h/2,sign*(porch+(j+.5)*pitch),half*2,h,pitch+.002,0,sign<0&&!classic?'stone':'');
      }
    }
  }
}

