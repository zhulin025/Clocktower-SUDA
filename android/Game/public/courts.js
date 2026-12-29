import * as T from 'three';

// Turn the surveyed paint (including 9 cm wide lines) into a filtered layer.
// A distant line then contributes partial coverage instead of blinking on/off.
const green=new Set([0x426d5b,0x507865]);
const paint=new Set([0xb18a76,0xe1d3bd,0xbca482,0xb77962,0xe0d8bc,0x535956]);
const upper=block=>block[2]+block[5]*.5;
const flat=b=>!b[8]&&upper(b)<=.316&&b[5]<.25;
const key=n=>Math.round(n*100)/100;

export function courtPlan(blocks,areas){
  const used=new Set(),courts=[];
  for(const block of blocks){
    const [color,x,,z,l,,d,a]=block;
    if(!green.has(color)||!flat(block))continue;
    const c=Math.cos(a),s=Math.sin(a),marks=[];
    for(const b of blocks){
      if(!paint.has(b[0])||!flat(b)||used.has(b)||upper(b)<=upper(block))continue;
      const [rgb,X,,Z,w,,h,yaw]=b;
      const u=c*(X-x)+s*(Z-z),v=c*(Z-z)-s*(X-x);
      if(Math.abs(u)>l/2||Math.abs(v)>d/2)continue;
      marks.push([rgb,key(u),key(v),w,h,yaw-a,upper(b)]);
      used.add(b);
    }
    marks.sort((a,b)=>a[6]-b[6]);
    courts.push({x,z,l,d,a,color,marks});
    used.add(block);
  }
  for(const [kind,r]of areas){
    if(kind!=='hardcourt')continue;
    const l=Math.hypot(r[0]-r[2],r[1]-r[3]),d=Math.hypot(r[2]-r[4],r[3]-r[5]);
    const x=(r[0]+r[4])/2,z=(r[1]+r[5])/2,a=Math.atan2(r[3]-r[1],r[2]-r[0]);
    const c=Math.cos(a),s=Math.sin(a);
    // Some map polygons cover a whole group of individually marked courts.
    if(courts.some(q=>Math.abs((q.x-x)*c+(q.z-z)*s)<l/2&&Math.abs((q.z-z)*c-(q.x-x)*s)<d/2))continue;
    const marks=[[0x47827c,0,0,l*.89,d*.84,0]];
    for(const side of [-1,0,1]){
      marks.push([0xf6e9d1,side*l*.41,0,.104,d*.767,0]);
      if(side)marks.push([0xf6e9d1,0,side*d*.38,l*.82,.099,0]);
    }
    courts.push({x,z,l,d,a,color:0xb55541,marks});
  }
  return {courts,used};
}

const css=c=>'#'+c.toString(16).padStart(6,'0');
function ink({l,d,color,marks}){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=css(color);ctx.fillRect(0,0,512,256);
  ctx.translate(256,128);ctx.scale(512/l,256/d);
  for(const [rgb,x,z,w,h,yaw]of marks){
    ctx.save();ctx.translate(x,z);ctx.rotate(yaw);ctx.fillStyle=css(rgb);
    ctx.fillRect(-w/2,-h/2,w,h);ctx.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  map.minFilter=T.LinearMipmapLinearFilter;
  return new T.MeshLambertMaterial({map,depthTest:false,depthWrite:false});
}

export function paintCourts(scene,blocks,areas){
  const {courts,used}=courtPlan(blocks,areas);
  const materials=new Map(),plane=new T.PlaneGeometry(1,1);
  for(const q of courts){
    const {x,z,l,d,a,color,marks}=q;
    const shape=JSON.stringify([color,marks.map(([rgb,u,v,w,h,r])=>[rgb,key(u/l),key(v/d),key(w/l),key(h/d),key(Math.sin(r)),key(Math.cos(r))])]);
    if(!materials.has(shape))materials.set(shape,ink(q));
    const court=new T.Mesh(plane,materials.get(shape));
    court.scale.set(l,d,1);court.position.set(x,.026,z);
    court.rotation.set(-Math.PI/2,-a,0,'YXZ');
    court.name='Painted court';court.renderOrder=-944;court.receiveShadow=true;
    scene.add(court);
  }
  return used;
}
