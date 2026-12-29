import * as T from 'three';
import {Batch,tiles as tx,sign} from './surface.js';
import {TOWER} from '../shared/tower.js';

// Only the gameplay interior and the timber details are new. The curved
// roof, masonry, terraces and stone belt courses come from suda_fangta.glb.
export function towerDetail(b,mat){
  const group=new T.Group(),q=new Batch();
  group.name='文星阁 · 方塔';group.position.set(b.x,0,b.z);group.rotation.y=-b.ang;
  const ink=0x372921,red=0x913f2c,wood=0xc2a489,gold=0xe2b86d,stone=0xc4c0ab;
  const {centre:C,inner:L,halfRun:R,width:W,step,base}=TOWER;
  const face=(side,x,y,z,w,h,d,c,t=0,top=true,bottom=true)=>
    side?q.block(z,y,x,d,h,w,c,t,0,top,bottom):q.block(x,y,z,w,h,d,c,t,0,top,bottom);
  for(const o of b.boxes){
    const {u:x,y,v:z,w,h,d,lo,hi,t}=o;
    if(t==='towerWall'){
      const side=o.tag==='x',edge=side?x:z,s=Math.sign(edge);
      // A sill or lintel spans the entire opening. Omit the buried plaster
      // cap so only one surface occupies the height used for hit testing.
      const sill=b.openings.some(a=>a.side===side&&a.sign===s&&!a.door&&Math.abs(hi-a.lo)<1e-5);
      const lintel=b.openings.some(a=>a.side===side&&a.sign===s&&Math.abs(lo-a.hi)<1e-5);
      face(side,side?z:x,y,edge-s*.018,(side?d:w)-.01,h,(side?w:d)-.036,
        0xf3ead5,lo<2.9?tx.masonry:tx.plaster,!sill,!lintel);
    }else if(t==='step'){
      const dir=o.tag==='up'?1:-1;
      q.block(x,y,z,w,h,d,0xe7c197,tx.wood);
      q.block(x-dir*(w/2-.019),hi+.004,z,.042,.012,d-.02,gold);
    }else if(t==='towerScreen'){
      q.block(x,y,z,w,h,d,0xd7b997,tx.wood);
      if(w<1)continue;
      for(const s of [-1,1]){
        // Recessed screen panels and a continuous skirting line.
        const at=z+s*.063;
        for(let j=-3;j<=3;j++)q.block(j*.53,y,at,.042,h,.033,ink);
        for(const dy of [.095,.78,2.84,h-.1])q.block(x,lo+dy,at,w,.073,.076,ink);
        q.block(x,lo+.84,at,w,.02,.082,gold);
        for(const dir of [-1,1])q.block(dir*(R-.04),y,z,.11,h,.16,red);
      }
    }else if(t==='towerRail'){
      q.block(x,y,z,w,h,d,0xc7a586,tx.wood);
      q.block(x,hi-.035,z,w+.05,.08,d+.05,ink);
      for(const y of [hi-.13,lo+.08])q.block(x,y,z,w+.012,.028,d+.012,gold);
      const n=Math.ceil(Math.max(w,d)/.58);
      for(let i=0;i<=n;i++)q.block(x+(w>d?w*(i/n-.5):0),y,z+(d>w?d*(i/n-.5):0),.12,h+.08,.12,red);
    }else if(t.startsWith('tower')){
      const floor=t==='towerBase';
      q.block(x,y,z,w,h,d,0xffeed5,floor?tx.paver:tx.deck);
      if(!floor)q.quad(x,lo-.002,z,w/2,0,0,0,0,d/2,0xf0e1ca,tx.plaster);
    }
  }
  for(const {start,end,base,sz,width,rise}of b.stairs){
    for(const side of [-1,1]){
      const edge=sz+side*(width/2-.094);
      q.beam(start,base+.94,end,base+rise+.94,edge,.082,.084,gold);
      q.beam(start,base-.09,end,base+rise-.09,edge,.18,.09,ink);
      for(let j=0;j<=6;j++){
        const t=j/6;
        q.block(start+(end-start)*t,base+t*rise+.48,edge,.06,.94,.065,red);
      }
    }
  }
  for(const a of b.openings){
    const {side,sign:s,door,deck,half,lo,hi,reach}=a;
    const add=(x,y,z,w,h,d,c,t=0)=>face(side,x,y,s*z,w,h,d,c,t);
    const thick=reach-L,mid=L+thick/2;
    for(const dir of [-1,1]){
      add(dir*(half+.051),.5*(lo+hi),mid,.109,hi-lo+.14,thick+.115,red);
      add(dir*(half+.038),.5*(lo+hi),reach+.071,.035,hi-lo+.07,.045,gold);
      if(deck||door){
        add(dir*(half+.099),.5*(lo+hi),L-.085,.22,hi-lo+.07,.16,ink);
        add(dir*(half+.098),hi-.126,L-.083,.34,.115,.27,red);
      }
    }
    add(0,hi+.0775,mid,half*2+.46,.155,thick+.22,ink);
    add(0,hi+.045,mid,half*2+.25,.034,thick+.236,gold);
    if(!door){
      add(0,lo-.046,mid-.045,half*2+.31,.092,thick+.09,stone,tx.stone);
      add(0,lo-.134,L-.041,half*2+.41,.092,.15,ink);
    }else{
      add(0,2.99,4.69,2.26,.55,.84,ink);
      sign(group,'方 塔  ·  文 星 阁',0,2.985,s*5.118,2.16,.49,s>0?0:Math.PI,'#153630','#ffdf96');
      for(const dir of [-1,1]){
        add(dir*1.69,2.23,reach+.105,.23,.39,.17,0xf1ae51);
        for(const y of [2.01,2.45])add(dir*1.69,y,reach+.105,.31,.065,.22,ink);
      }
    }
  }
  for(let f=0;f<b.floors;f++){
    const y=base+step*f,last=f===b.floors-1;
    for(const side of [false,true])for(const dir of [-1,1]){
      const z=dir*(L-.052);
      for(const k of [-1,1])face(side,k*(L-.147),y+step/2,z,.236,step,.155,red);
      face(side,0,y+step-.365,z,2*L,.28,.201,ink);
      face(side,0,y+step-.508,z,2*L,.027,.215,gold);
      if(!f&&!side)continue;
      face(side,0,y+.36,z,2*L,.72,.114,0xceae8b,tx.wood);
      face(side,0,y+.765,z,2*L,.084,.158,ink);
      for(const k of [-1,1])face(side,k*2.9,y+1.74,z,.104,1.96,.14,red);
    }
    // Turn signs face an arriving player at each end of a stair flight.
    if(!last){
      for(const s of [-1,1]){
        const v=C+s*(W+.104);
        const arrow=s>0?'←':'→';
        q.block(0,y+1.75,v,2.76,.715,.095,ink);
        sign(group,arrow+'   登 塔    '+(f+1)+' F',0,y+1.75,v+s*.052,2.65,.619,s>0?0:Math.PI,'#193631','#ffdf9e','WENXING   /   '+(f+1)+'     —     05');
      }
      sign(group,'←   上楼',L-.015,y+step/2+1.57,C,.99,.347,-Math.PI/2,'#214138');
    }
    // Keep the sightline through the side window entirely open.
    const hSign=last?3.76:1.78,zSign=last?0:-1.63;
    q.block(-L+.04,y+hSign,zSign,.084,.495,1.69,ink);
    sign(group,last?'五层  ·  望台':f+1+' F   ↑',-L+.085,y+hSign,zSign,1.62,.429,Math.PI/2,'#183e37');
    for(const z of [2.23,-2.7]){
      const h=y+step-.36;
      q.block(0,h, z,.049,.53,.049,ink);
      q.block(0,h-.228,z,.45,.075,.45,ink);
      q.block(0,h-.413,z,.342,.322,.342,0xffdeb2);
      q.block(0,h-.578,z,.405,.062,.405,ink);
    }
  }
  group.add(q.mesh(mat));
  return group;
}
