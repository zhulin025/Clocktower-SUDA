import {imageURL,model} from './bundled.js';
import streets from './streets.json' with {type:'json'};
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Batch,tiles as tx,glowTexture} from './surface.js';
import {dist,random} from '/shared/rules.js';

export function district(scene,mat){
  const tiles=[];
  Promise.resolve(streets).then(({survey,scenery})=>{
    const rng=random(54),chunks=new Map();
    for(const [x,z,w,d,h,a] of survey.concat(scenery)){
      const k=Math.floor(x/135)+Math.floor(z/135)*64;
      if(!chunks.has(k))chunks.set(k,new Batch());
      const q=chunks.get(k),c=Math.cos(a),s=Math.sin(a),color=[0xe5e1d7,0xdbcdbb,0xedebe1,0xeee5d1,0xe9ebe5][Math.floor(rng()*5)];
      const block=(u,y,v,l,j,t,col,tile=0)=>q.block(x+u*c-v*s,y,z+u*s+v*c,l,j,t,col,tile,a,true,false);
      block(0,h/2,0,w,h,d,color,tx.plaster);
      if(h<11&&w<50&&d<24){
        const rise=Math.min(2.04,d*.24);
        const e=d/2+.45;
        for(const side of [-1,1]){
          const v=side*e/2;
          q.quad(x-s*v,h+rise/2,z+c*v,(w/2+.42)*c,0,(w/2+.42)*s,-s*e/2,-side*rise/2,c*e/2,0x928b83,tx.rooftile);
          q.quad(x-s*v,h+rise/2,z+c*v,-(w/2+.42)*c,0,-(w/2+.42)*s,-s*e/2,-side*rise/2,c*e/2,0x9ba2a0,tx.rooftile);
        }
        block(0,h+rise+.1,0,w+1,.29,.52,0x56585a);
        block(0,h-.01,0,w+.84,.23,d+1.2,0x514e49);
      }else block(0,h+.12,0,w+.45,.24,d+.6,0x888b89,tx.rooftile);
      const n=Math.min(Math.floor(h/3),6);
      for(const side of [-1,1])for(let i=0;i<n;i++){
        const j=h-(i+.6)*3.1;
        q.quad(x-s*side*(d/2+.018),j,z+c*side*(d/2+.018),side*c*w*.413,0,side*s*w*.413,0,.628,0,0x565a59);
        for(let k=1;k<Math.min(9,w/3);k++){
          const u=-w/2+k*3;
          q.quad(x+c*u-s*side*(d/2+.047),j,z+s*u+c*side*(d/2+.047),side*c*.515,0,side*s*.515,0,.643,0,color);
        }
      }
    }
    for(const q of chunks.values()){
      const mesh=q.mesh(mat);mesh.castShadow=false;scene.add(mesh);tiles.push(mesh);
    }
  }).catch(err=>console.warn('未能载入远景街区',err.message));
  return tiles;
}

const types=['banyan','mango','araucaria'];
const heights=[10.8,10.4,13.2],ratios=[.97,.75,.445];
const loader=new GLTFLoader();
async function species(type){
  const src=(await model(loader,'trees/'+type+'-near.glb')).scene;src.updateMatrixWorld(true);
  let mesh;src.traverse(m=>{if(m.isMesh)mesh=m});
  const geo=mesh.geometry.clone();geo.applyMatrix4(mesh.matrixWorld);geo.computeBoundingBox();
  const c=geo.boundingBox.getCenter(new T.Vector3()),s=geo.boundingBox.getSize(new T.Vector3());
  geo.translate(-c.x,-geo.boundingBox.min.y,-c.z);geo.scale(1/s.y,1/s.y,1/s.y);
  const mat=new T.MeshLambertMaterial({map:mesh.material.map,color:0xffffff});
  return {geo,mat};
}
function inst(scene,geo,mat,size){
  const o=new T.InstancedMesh(geo,mat,size);
  o.instanceMatrix.setUsage(T.DynamicDrawUsage);
  o.count=0;o.frustumCulled=false;o.receiveShadow=true;
  scene.add(o);return o;
}
const vec=new T.Object3D();
function push(mesh,x,y,z,w,h,d,a=0,r=0,k=0,tint=null){
  vec.position.set(x,y,z);vec.scale.set(w,h,d);vec.rotation.set(r,a,k,'YXZ');vec.updateMatrix();
  mesh.setMatrixAt(mesh.count,vec.matrix);
  if(tint)mesh.setColorAt(mesh.count,tint);mesh.count++;
}
export class Trees{
  constructor(scene,world){
    const n=world.trees.length;
    this.world=world;this.scene=scene;
    const tex=new T.TextureLoader();
    const plane=new T.PlaneGeometry(1,1);
    const half=new T.MeshBasicMaterial({map:glowTexture(),color:0x161e17,transparent:true,opacity:.61,depthWrite:false});
    this.blobs=inst(scene,plane,half,n);
    this.draw=[this.blobs];
    this.groups=types.map((key,i)=>{
      const group={};
      for(const part of ['front','side','top']){
        const map=tex.load(imageURL('trees/'+key+'-'+part+'.png'));
        map.colorSpace=T.SRGBColorSpace;
        const mat=new T.MeshBasicMaterial({map,alphaTest:.41,side:T.DoubleSide});
        group[part]=inst(scene,plane,mat,n);
        this.draw.push(group[part]);
      }
      species(key).then(({geo,mat})=>{
        group.near=inst(scene,geo,mat,30);
        group.near.castShadow=true;this.draw.push(group.near);
      }).catch(e=>console.warn('近景树使用平面替代',e.message));
      return group;
    });
    const color=new T.Color();
    this.nodes=world.trees.map(t=>{
      const type=t.seed>.876?2:t.seed>.39?1:0;
      const h=t.s*heights[type]*(.95+t.seed*.18);
      const tint=color.set(t.seed>.814&&t.seed<.875?0xf8cf80:t.seed>.63?0xf7f3bd:0xf6fff0).clone().multiplyScalar(1.06);
      return {...t,h,w:h*ratios[type],type,tint,d:0};
    });
  }
  update(p,high){
    for(const o of this.draw)o.count=0;
    const air=p.y>32,far=air?730:high?326:234;
    const nearby=[];
    for(const tree of this.nodes){
      tree.d=dist(p,tree);if(tree.d<far)nearby.push(tree);
    }
    nearby.sort((a,b)=>a.d-b.d);
    let quota=air?0:high?19:6;
    for(const {x,z,h,w,seed,d,type,tint} of nearby){
      const g=this.groups[type],a=seed*27;
      if(quota>0&&d<(high?31:18)&&g.near){
        quota--;push(g.near,x,0,z,h,h,h,a,0,0,tint);
      }else{
        push(g.front,x,h*.483,z,w,h,1,a,0,0,tint);
        push(g.side,x,h*.485,z,w,h,1,a+Math.PI*.5,0,0,tint);
        if(p.y>4.2&&p.y>h*.65+d*.32)push(g.top,x,h*.65,z,w,w,1,a,-Math.PI/2,0,tint);
      }
      if(d<211)push(this.blobs,x+.64,.034,z+.4,w*1.39,w*1.12,1,a,-Math.PI/2);
    }
    for(const m of this.draw){
      m.visible=m.count>0;
      m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;
    }
  }
}

// A low-detail scenic horizon beyond the available city tiles. This layer never enters
// the playable campus, and shares no collision objects with the campus simulation.
export function skyline(scene,mat){
  const rng=random(217),distant=new T.Group();
  scene.add(distant);
  for(let i=-5;i<=4;i++)for(let j=-6;j<=4;j++){
    const cx=i*264+132,cz=j*264+132-270;
    const b=new Batch();
    for(let k=-3;k<=3;k++)for(let row=-3;row<=3;row++){
      const x=cx+k*34+rng()*12,z=cz+row*34+rng()*12;
      if((x>-660&&x<512&&z>-1140&&z<411)||rng()<.28)continue;
      const east=x>520&&x<998;
      const tower=east&&rng()<.162;
      const w=12+rng()*15,l=9+rng()*13,h=tower?38+rng()*76:5+rng()*10;
      const a=(x<0?-.147:.07)+Math.sin(z*.19)*.028;
      const color=tower?0x98a7a9:[0xd5cbbd,0xc7bcb0,0xe8e5dd,0xe2d6cb][Math.floor(rng()*4)];
      b.block(x,h/2,z,w,h,l,color,0,a,false,false);
      b.plane(x,h,z,w+.8,l+.8,tower?0x9caaa9:0x626762,tx.rooftile,a);
      if(tower)for(let u=5;u<h;u+=6)b.block(x,u,z,w+.2,1.65,l+.2,0x455d66,0,a,false,false);
      else if(k%2===1)b.block(x,h+.49,z,w*.92,.98,l*.52,0x73756c,0,a,true,false);
    }
    if(b.p.length){
      const mesh=b.mesh(mat);mesh.castShadow=false;mesh.receiveShadow=false;
      distant.add(mesh);
    }
  }
  return distant;
}
