// The exterior layer is separate from the 79 surveyed landmark placements.
// Paint paths, tennis courts and lettering in layer order on the flat FPS
// walk surface. Real bulks (gate rooms, walls and rails) retain their depth.
import {model} from './bundled.js';
import works from './grounds.json' with {type:'json'};
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Batch,tiles as tx} from './surface.js';

export async function grounds(scene,mat){
  const annex=await model(new GLTFLoader(),'models/suda_gate_annex.glb');
  const {surface,blocks,orbs}=works,soil=new Batch(),solid=new Batch();
  const [x,z,ang]=works.annex;
  annex.scene.position.set(x,0,z);annex.scene.rotation.y=-ang;
  annex.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
  scene.add(annex.scene);
  const panels=surface.map(([rgb,y,ring])=>[y,()=>{
    const path=[];
    for(let j=0;j<ring.length;j+=2)path.push(new T.Vector2(ring[j],ring[j+1]));
    const shade=new T.Color(rgb).toArray(),base=soil.p.length/3;
    const faces=T.ShapeUtils.triangulateShape(path,[]);
    for(const v of path){
      soil.p.push(v.x,.025,v.y);soil.n.push(0,1,0);soil.colors.push(...shade);soil.tile.push(0);soil.uv.push(0,0);
    }
    for(const [i,j,k]of faces)soil.idx.push(base+i,base+k,base+j);
  }]);
  for(const [rgb,x,y,z,l,h,d,a,tilt]of blocks){
    if(tilt){
      const c=Math.cos(a),s=Math.sin(a),u=l/2,v=d/2*Math.cos(tilt);
      for(const side of [1,-1])solid.quad(x,y,z,c*u*side,0,s*u*side,s*v,Math.sin(tilt)*d/2,-c*v,rgb,tx.rooftile);
    }else if(y+h/2<=.316&&h<.25){
      panels.push([y+h/2,()=>soil.plane(x,.026,z,l,d,rgb,l>8&&d>5&&[0xb4aa98,0xb7ac95].includes(rgb)?tx.paver:0,a)]);
    }else{
      const planter=z< -858&&z> -882&&y<1;
      const post=y<.5&&y-h/2>.07;
      const offset=planter?.14:post&&d>.3?.06:0;
      solid.block(x,y-offset,z,l,h,d,rgb,h>1.2&&l>6?tx.plaster:0,a);
    }
  }
  for(const [,paint]of panels.sort((a,b)=>a[0]-b[0]))paint();
  const flat=mat.clone();flat.onBeforeCompile=mat.onBeforeCompile;
  flat.depthWrite=false;
  const ground=soil.mesh(flat);ground.renderOrder=-945;ground.castShadow=false;
  scene.add(ground,solid.mesh(mat));
  const obj=new T.Object3D();
  const parts=new T.InstancedMesh(new T.SphereGeometry(1,10,7),new T.MeshLambertMaterial(),orbs.length);
  for(const [i,[rgb,x,y,z,w,h,d,a]]of orbs.entries()){
    obj.position.set(x,y-(z< -858&&z> -882?.14:0),z);
    obj.scale.set(w,h,d);obj.rotation.y=-a;obj.updateMatrix();
    parts.setMatrixAt(i,obj.matrix);parts.setColorAt(i,new T.Color(rgb));
  }
  parts.castShadow=true;parts.receiveShadow=true;scene.add(parts);
}
