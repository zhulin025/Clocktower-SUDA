import * as T from 'three';

// Subtract world-planned, axis-aligned voids in stair-hall coordinates.
// Split only triangles crossed by a portal. Unaffected triangles retain their
// original positions, normals and UVs. Shadows follow exactly the same holes.
function subtract(poly,vol,out,recovered){
  for(let j=0;j<6;j++){
    const dir=j<3?1:-1,axis=j%3,v=vol[j];
    let mask=0;
    for(const a of poly)mask|=(a[axis]-v)*dir<=0?1:2;
    if(mask===1){out.push(poly);return}
    if(mask===2)continue;
    const keep=[],next=[];
    let last=poly[poly.length-1],d=(last[axis]-v)*dir;
    for(const pt of poly){
      const h=(pt[axis]-v)*dir;
      if(d*h<0){
        const t=d/(d-h);
        const intersection=last.map((s,i)=>s+(pt[i]-s)*t);
        intersection[axis]=v;
        keep.push(intersection);next.push(intersection);
      }
      if(h<=0)keep.push(pt);
      if(h>=0)next.push(pt);
      d=h;last=pt;
    }
    if(keep.length>=3)out.push(keep);
    if(next.length<3)return;
    poly=next;
  }
  // Only outward-facing fragments of a real window may contribute to
  // reflection. Never bring back the removed back wall or floor edges.
  if(recovered&&vol.glazing&&poly[0][Math.abs(vol.glazing)===2?3:5]*Math.sign(vol.glazing)>.58){
    for(let i=1;i<poly.length-1;i++)recovered.push(poly[0],poly[i],poly[i+1]);
  }
}

export function glassGeometry(vertices){
  const g=new T.BufferGeometry();
  for(const [name,start,size] of [['position',0,3],['normal',3,3],['uv',6,2],['color',8,3]]){
    const data=new Float32Array(vertices.length*size);
    for(let j=0;j<vertices.length;j++)for(let k=0;k<size;k++)data[j*size+k]=vertices[j][start+k];
    g.setAttribute(name,new T.BufferAttribute(data,size));
  }
  return g;
}

export function carve(geo,cuts,recovered=null){
  if(!cuts?.length)return geo;
  const {position,normal,uv,color}=geo.attributes,P=position.array;
  const points=[],normals=[],tex=[],colors=[];
  function at(i){
    const j=i*3;return [P[j],P[j+1],P[j+2],normal.getX(i),normal.getY(i),normal.getZ(i),
      uv.getX(i),uv.getY(i),color.getX(i),color.getY(i),color.getZ(i)];
  }
  function vertex(a){
    points.push(a[0],a[1],a[2]);normals.push(a[3],a[4],a[5]);
    tex.push(a[6],a[7]);colors.push(a[8],a[9],a[10]);
  }
  triangles:for(let i=0;i<position.count;i+=3){
    const j=i*3;
    const l=Math.min(P[j],P[j+3],P[j+6]),r=Math.max(P[j],P[j+3],P[j+6]);
    const b=Math.min(P[j+1],P[j+4],P[j+7]),t=Math.max(P[j+1],P[j+4],P[j+7]);
    const n=Math.min(P[j+2],P[j+5],P[j+8]),s=Math.max(P[j+2],P[j+5],P[j+8]);
    let pieces=null;
    for(const q of cuts){
      if(q[0]>=r||q[3]<=l||q[1]>=t||q[4]<=b||q[2]>=s||q[5]<=n)continue;
      if(!(recovered&&q.glazing)&&q[0]<l&&q[3]>r&&q[1]<b&&q[4]>t&&q[2]<n&&q[5]>s)continue triangles;
      const next=[];
      if(!pieces)subtract([at(i),at(i+1),at(i+2)],q,next,recovered);
      else for(const poly of pieces)subtract(poly,q,next,recovered);
      if(!next.length)continue triangles;
      pieces=next;
    }
    if(!pieces){
      for(let k=i;k<i+3;k++){
        const a=3*k;
        points.push(P[a],P[a+1],P[a+2]);normals.push(normal.getX(k),normal.getY(k),normal.getZ(k));
        tex.push(uv.getX(k),uv.getY(k));colors.push(color.getX(k),color.getY(k),color.getZ(k));
      }
    }else for(const poly of pieces)for(let k=1;k<poly.length-1;k++){
      vertex(poly[0]);vertex(poly[k]);vertex(poly[k+1]);
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.boundingSphere=null;geo.boundingBox=null;
  return geo;
}

export function placeGeometry(geo,b){
  const {scale,origin,swap,core}=b.arch;
  geo.translate(-origin[0],-origin[1],-origin[2]);geo.scale(...scale);
  if(swap)geo.rotateY(Math.PI/2);
  // Local origins for irregular buildings sit in the main wing. Reversing
  // this translation at draw time restores the native GTA map anchor.
  if(core)geo.translate(-core[0],0,-core[1]);
  return geo;
}

