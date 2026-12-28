import * as T from 'three';
import {Batch,sign,tiles} from './surface.js';

const lamps=new WeakMap();
export function galleryLights(b){
  if(!lamps.has(b)){
    const groups=[];
    for(const [i,[l,n,r,s]]of b.arch.rooms.entries()){
      if(i===0||i===3){
        for(const x of [-31,-24.5,-16,-8,0,8,16,24.5,31])groups.push([x,(n+s)/2]);
      }else{
        for(const z of [n+3.58,(n+s)/2,s-3.58]){
          groups.push([i===1?(l+r)/2:l+3.02,z]);
          if(i===1)groups.push([l+4.42,z],[r-4.42,z]);
        }
      }
    }
    lamps.set(b,groups);
  }
  return lamps.get(b);
}

// A continuous reading circuit. Keep furniture, trims and fixtures back from
// the native skin. All ceiling diffusers share one unlit draw call.
export function libraryDetail(b,q,g){
  const steel=0x26352e,oak=0x765737,brass=0xbb965f,lit=new Batch();
  const [front,west,east,back]=b.arch.rooms;
  const names=['借阅服务','综合阅览','人文社科','自然科学','文献研究'];
  for(let k=0;k<b.floors;k++){
    const level=b.step*k,ceil=level+b.step-.225;
    for(const [x,z]of galleryLights(b)){
      q.block(x,ceil-.06,z,1.33,.108,.42,steel);
      q.block(x,ceil-.115,z,1.26,.027,.36,brass);
      lit.block(x,ceil-.133,z,1.17,.043,.314,0xffeed2);
    }
    for(const [l,n,r,s]of [west,east,back]){
      // Wooden cap rails, brass insets and beams along the gallery.
      const deep=n!==back[1],v=(n+s)/2;
      for(const x of [l+.37,r-.37]){
        q.block(x,ceil-.092,v,.144,.176,s-n-.42,oak,tiles.wood);
        q.block(x,ceil-.188,v,.134,.023,s-n-.43,brass);
      }
      const count=deep?4:10;
      for(let j=0;j<count;j++){
        const t=(j+.5)/count;
        const x=deep?(l+r)/2:l+(r-l)*t,z=deep?n+(s-n)*t:v;
        q.block(x,ceil-.072,z,deep?r-l-.79:.16,.115,deep?.16:s-n-.68,oak,tiles.wood);
      }
    }
    // Overhead aisle markers point back toward the main hall and stairs.
    for(const x of [-24.55,24.57]){
      const z=(front[1]+back[3])/2;
      q.block(x,ceil-.33,z,2.48,.41,.082,steel);
      for(const s of [-1,1]){
        q.block(x+s*.91,ceil-.105,z,.021,.23,.021,brass);
        const label=s>0?(k+1)+'F    '+names[k]+'  ↑':'正厅    楼梯  ↑';
        sign(g,label,x,ceil-.329,z+s*.046,2.32,.37,s>0?0:Math.PI,'#203932','#ffe3ac');
      }
    }
    if(k>0){
      const y=level+1.71;
      const z=back[1]+.321;
      q.block(0,y,z,2.98,.65,.056,brass);
      sign(g,(k+1)+'F    '+names[k],0,y,z+.032,2.89,.575,0,'#273c39','#ffecba');
    }
  }
  const lamps=lit.mesh(new T.MeshBasicMaterial({vertexColors:true}));
  lamps.castShadow=lamps.receiveShadow=false;
  g.add(lamps);
}
