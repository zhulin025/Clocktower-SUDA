import {imageURL} from './bundled.js';
import * as T from 'three';
import {random} from '/shared/rules.js';

// One stone, brick, wood and ground atlas for all static building batches.
export const tiles={white:0,brick:1,red:2,grey:3,stone:4,plaster:5,wood:6,deck:7,lawn:8,road:9,paver:10,concrete:11,wall:12,cloth:13,rooftile:14,masonry:15};
const patternScale=[1,3.6,3.6,3.3,3.5,2.4,1.2,3.2,6,6,4,4,3.5,1,3.5,4];
export const uvScale=patternScale.map(a=>1/a);
const rand=random(536);
export function canvas(w,h=w){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  return c.getContext('2d');
}
export const texFrom=c=>{const tex=new T.CanvasTexture(c.canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex};
function grain(c,n,col,amount=.25){
  for(let i=0;i<n;i++) {
    const x=rand()*512,y=rand()*512;
    c.fillStyle=rand()<.5?col:'#ffffff';c.globalAlpha=.03+rand()*amount;c.fillRect(x,y,1+rand()*1.3,1+rand()*1.4);
  }
  c.globalAlpha=1;
}
function pattern(index){
  const c=canvas(512);
  c.fillStyle=['#ffffff','#994735','#8d4237','#aaa7a1','#d5c4a9','#edeae1','#75523e','#9c7251','#80a659','#949695','#b4afa3','#aaa89e','#fff9ec','#898669','#536361','#cec1ab'][index];
  c.fillRect(0,0,512,512);
  if(index===6||index===7){
    for(let i=0;i<16;i++){
      c.fillStyle='rgba(45,20,12,'+rand()*.24+')';c.fillRect(0,32*i,512,32);
      for(let j=0;j<76;j++){
        c.fillStyle=rand()<.5?'#25170e21':'#d8c09521';c.fillRect(rand()*512,32*i+rand()*32,10+rand()*150,.8);
      }
      if(index===7){
        c.fillStyle='#452c1c91';c.fillRect(0,i*32,512,1.3);c.fillRect(i%3*85,i*32,1,32);c.fillRect(i%3*85+256,i*32,1,32);
        c.fillStyle='#dabc8745';c.fillRect(0,i*32+1,512,.9);
      }
    }
  }
  if(index===8){
    for(let i=0;i<67000;i++){
      c.strokeStyle=rand()<.55?'#35512466':'#ced38278';const x=rand()*512,y=rand()*512;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+(rand()-.5)*2.7,y+rand()*4);c.stroke();
    }
  }
  if(index===10){
    for(let j=0;j<12;j++)for(let i=-1;i<=6;i++){
      const x=(i+(j%2)/2)*512/6,y=j*512/12;
      c.fillStyle='rgba(240,240,230,'+rand()*.32+')';c.fillRect(x,y,85,42);
      c.strokeStyle='#645f5466';c.strokeRect(x,y,512/6,512/12);c.strokeStyle='#ffffff4a';c.strokeRect(x+1,y+1,83,41);
    }
  }
  if(index)grain(c,index===9?92000:18500,'#110b06',index===9?.34:.13);
  return c;
}
export async function atlas(){
  const total=canvas(2048),sources={1:'red_brick',2:'deep_red_brick',3:'grey_brick',4:'warm_stone',5:'white_wall',11:'boyuan_concrete',14:'slate_roof',15:'jingxian_stone'};
  await Promise.all(Array.from({length:16},async(_,i)=>{
    const x=i%4*512,y=(3-Math.floor(i/4))*512;
    let img;
    if(sources[i]){
      img=new Image();img.src=imageURL('tex/'+sources[i]+'.jpg');await img.decode().catch(()=>img=null);
    }
    const source=img||pattern(i).canvas;
    total.drawImage(source,x,y,512,512);
    if(!img)source.width=source.height=1;
  }));
  const tex=texFrom(total);
  const mat=new T.MeshLambertMaterial({map:tex,vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float tileID; varying float vTile;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n vTile = tileID;');
    shader.fragmentShader='varying float vTile;\n'+shader.fragmentShader.replace('#include <map_fragment>',[
      'vec2 cell=vec2(mod(vTile,4.),floor(vTile*.25));',
      'vec2 dx=dFdx(vMapUv), dy=dFdy(vMapUv);',
      'float footprint=max(length(dx),length(dy));',
      'float border=clamp(footprint*1.18,.005,.135);',
      'float grad=.25*min(1.,.096/max(.001,footprint));',
      'vec2 artUV=.25*(cell+clamp(fract(vMapUv),border,1.-border));',
      'diffuseColor*=textureGrad(map,artUV,grad*dx,grad*dy);'
    ].join('\n'));
  };
  return mat;
}
const palette=new Map();
function color(hex){
  if(!palette.has(hex))palette.set(hex,new T.Color(hex));return palette.get(hex);
}
// Keep positions and UVs at full precision. The same normalized attributes
// can be bound as floats in WebGL without allocating a conversion buffer.
export function packedNormals(values){
  const a=new Int8Array(values.length);
  for(let i=0;i<a.length;i++)a[i]=Math.round(Math.max(-1,Math.min(values[i],1))*127);
  return new T.BufferAttribute(a,3,true);
}
export function packedColors(values){
  const a=new Uint16Array(values.length);
  for(let i=0;i<a.length;i++)a[i]=Math.round(Math.max(0,Math.min(values[i],1))*65535);
  return new T.BufferAttribute(a,3,true);
}
export class Batch{
  constructor(){this.p=[];this.n=[];this.uv=[];this.colors=[];this.tile=[];this.idx=[]}
  // A quad described by a center and two perpendicular half-edge vectors.
  quad(x,y,z,ux,uy,uz,vx,vy,vz,col=0xffffff,tile=0,shade=1){
    const c=color(col),w=Math.hypot(ux,uy,uz),h=Math.hypot(vx,vy,vz),len=w*h;
    if(len<1e-7)return;
    const u=2*w*uvScale[tile],v=2*h*uvScale[tile],q=this.p.length/3;
    const nx=(uy*vz-uz*vy)/len,ny=(uz*vx-ux*vz)/len,nz=(ux*vy-uy*vx)/len;
    for(let j=0;j<4;j++){
      const a=j===0||j===3?-1:1,b=j>1?1:-1;
      this.p.push(x+ux*a+vx*b,y+uy*a+vy*b,z+uz*a+vz*b);
      this.n.push(nx,ny,nz);this.uv.push(a>0?u:0,b>0?v:0);this.tile.push(tile);
      const s=shade*(b<0&&vy>.35?.85:1);
      this.colors.push(c.r*s,c.g*s,c.b*s);
    }
    this.idx.push(q,q+1,q+2,q+2,q+3,q);
  }
  plane(x,y,z,w,d,col,tile=0,a=0){
    const c=Math.cos(a),s=Math.sin(a);
    this.quad(x,y,z,c*w/2,0,s*w/2,s*d/2,0,-c*d/2,col,tile);
  }
  block(x,y,z,w,h,d,col=0xffffff,tile=0,a=0,top=true,bottom=true){
    if(w<.001||d<.001||h<.001)return;
    const c=Math.cos(a),s=Math.sin(a),u=w/2,v=h/2,b=d/2;
    for(const k of [-1,1]){
      this.quad(x-k*b*s,y,z+k*b*c,k*u*c,0,k*u*s,0,v,0,col,tile,.99);
      this.quad(x+k*u*c,y,z+k*u*s,k*b*s,0,-k*b*c,0,v,0,col,tile,.965);
    }
    if(top)this.plane(x,y+v,z,w,d,col,tile,a);
    if(bottom)this.quad(x,y-v,z,u*c,0,u*s,-b*s,0,b*c,col,tile,.91);
  }
  // Rectangular beam following a line in the vertical plane at z.
  beam(x,y,X,Y,z,width,depth,col,tile=0){
    const u=(X-x)/2,v=(Y-y)/2,d=Math.hypot(u,v);
    if(d<1e-5)return;
    const h=width/2,q=depth/2,ax=-v*h/d,ay=u*h/d;
    x+=u;y+=v;
    for(const sign of [-1,1]){
      this.quad(x,y,z+q*sign,u*sign,v*sign,0,ax,ay,0,col,tile);
      this.quad(x+sign*ax,y+sign*ay,z,-sign*u,-sign*v,0,0,0,q,col,tile);
    }
  }
  mesh(mat){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    geo.setAttribute('normal',packedNormals(this.n));
    geo.setAttribute('color',packedColors(this.colors));
    geo.setAttribute('tileID',new T.Uint8BufferAttribute(this.tile,1));
    geo.setIndex(this.idx);geo.computeBoundingSphere();
    const mesh=new T.Mesh(geo,mat);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
  }
}
const signage=new Map();
export function sign(g,text,x,y,z,w,h,angle=0,bg='#1f473e',fg='#f5dca8',small=''){
  const k=[text,bg,fg,small].join('|');
  if(!signage.has(k)){
    const c=canvas(256,64);c.scale(.5,.5);
    c.fillStyle=bg;c.fillRect(0,0,512,128);
    c.strokeStyle=fg;c.lineWidth=2;c.strokeRect(7,7,498,114);
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=fg;
    c.font='bold '+(small?57:66)+'px "Songti SC",serif';c.fillText(text,256,small?49:65,462);
    if(small){c.font='bold 21px Arial,sans-serif';c.fillText(small,256,94,480)}
    const mat=new T.MeshBasicMaterial({map:texFrom(c),toneMapped:false});
    signage.set(k,{mat,refs:0});
  }
  const entry=signage.get(k),geometry=new T.PlaneGeometry(w,h);
  entry.refs++;
  function release(){
    geometry.removeEventListener('dispose',release);
    if(--entry.refs)return;
    const texture=entry.mat.map;
    entry.mat.dispose();texture.dispose();
    texture.image.width=texture.image.height=1;
    signage.delete(k);
  }
  geometry.addEventListener('dispose',release);
  const o=new T.Mesh(geometry,entry.mat);o.position.set(x,y,z);o.rotation.y=angle;g.add(o);return o;
}
export function glowTexture(){
  const c=canvas(128),rad=c.createRadialGradient(64,64,0,64,64,64);
  rad.addColorStop(0,'#fff');rad.addColorStop(.34,'#ffffffaa');rad.addColorStop(1,'#ffffff00');
  c.fillStyle=rad;c.fillRect(0,0,128,128);return texFrom(c);
}
