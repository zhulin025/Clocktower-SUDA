import * as T from 'three';
import {Batch} from './surface.js';
import {clamp,dist} from '/shared/rules.js';
import {supplyHeight} from '/shared/supplies.js';

// A lightweight equipment bag, the same pickup class as loose map loot.
// The sewn canopy, seams and shroud lines share the same perimeter.
function equipmentBag(){
  const q=new Batch(),shell=0xe4862c,rim=0x213c40,webbing=0x23575a;
  q.block(0,.156,0,1.26,.27,.86,shell);
  q.block(0,.296,0,1.22,.084,.82,0xffad3b);
  q.block(0,.058,0,1.285,.066,.886,rim);
  for(const s of [-1,1]){
    q.block(.421*s,.194,0,.093,.366,.889,webbing);
    q.block(0,.21,.434*s,.34,.054,.035,rim);
    for(const side of [-1,1]){
      q.block(.422*s,.185,.454*side,.118,.088,.045,0xcac5a5);
      q.block(.61*s,.105,.415*side,.082,.136,.081,rim);
    }
  }
  q.block(0,.342,0,.54,.018,.49,0x1f6e6b);
  q.block(0,.355,0,.36,.012,.1,0xfffcdd);
  q.block(0,.355,0,.105,.012,.36,0xfffcdd);
  return q.mesh(new T.MeshLambertMaterial({vertexColors:true}));
}

function parachute(){
  const rig=new T.Group(),fabric=new T.BufferGeometry(),positions=[],colors=[],indices=[],cords=[];
  const panels=16,perPanel=6,segments=panels*perPanel,rows=12;
  for(let i=0;i<=rows;i++){
    const polar=.052+(Math.PI/2-.052)*i/rows;
    for(let j=0;j<=segments;j++){
      const angle=2*Math.PI*j/segments,lobe=Math.sin(j%perPanel*Math.PI/perPanel);
      const scale=1+.042*lobe,radius=Math.sin(polar)*4*scale;
      const x=radius*Math.cos(angle),z=radius*Math.sin(angle);
      const y=5.9+2.76*Math.cos(polar)*scale+.16*lobe;
      positions.push(x,y,z);
      const section=Math.floor(j/perPanel);
      const color=new T.Color(i===rows||i===0?0x1d5357:section%4<2?0xff742c:0xffedc5);
      color.multiplyScalar(j%perPanel===0?.70:1);colors.push(color.r,color.g,color.b);
      if(i===rows&&j%perPanel===0&&j<segments)cords.push(x,y,z,.43*Math.sign(x),.34,.36*Math.sign(z));
      if(i===rows||j===segments)continue;
      const a=i*(segments+1)+j,b=a+segments+1;
      indices.push(a,a+1,b,b,a+1,b+1);
    }
  }
  fabric.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  fabric.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  fabric.setIndex(indices);fabric.computeVertexNormals();
  rig.add(new T.Mesh(fabric,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,emissive:0x271910})));
  const wires=new T.BufferGeometry();
  wires.setAttribute('position',new T.Float32BufferAttribute(cords,3));
  rig.add(new T.LineSegments(wires,new T.LineBasicMaterial({color:0x273130})));
  return rig;
}

function create(scene,cloud,glow){
  const root=new T.Group(),bag=equipmentBag(),rig=parachute(),flare=new T.Group();
  const light=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff862a,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
  light.scale.setScalar(2.1);light.position.set(.48,.5,0);flare.add(light);
  const trail=[];
  for(let j=0;j<13;j++){
    const sprite=new T.Sprite(new T.SpriteMaterial({map:cloud,color:j%3===1?0xffb14b:0xf97426,transparent:true,depthWrite:false}));
    trail.push(sprite);flare.add(sprite);
  }
  root.add(bag,rig,flare);scene.add(root);
  return {root,bag,rig,flare,trail,light};
}

export function updateSupplies(fx,list=[],p,time){
  for(const o of fx.supplies)if(o)o.root.visible=false;
  for(const a of list){
    const d=dist(a,p);
    if(d>540)continue;
    const o=fx.supplies[a.wave]??=create(fx.scene,fx.cloud,fx.glow);
    const {root,rig,bag,flare,trail,light}=o;
    root.visible=true;
    const y=supplyHeight(a,time),age=time-a.land;
    root.position.set(a.x,y,a.z);
    const sway=Math.min(y/6,1);
    root.rotation.set(.033*Math.cos(time*1.4)*sway,.36+Math.sin(time*.64)*sway*.23,.065*Math.sin(time)*sway);
    bag.visible=d<360||y>0;
    rig.visible=age<1.3;
    if(rig.visible){
      const fold=clamp(age/1.3,0,1);
      rig.scale.set(1-fold*.79,Math.max(.006,1-fold*fold),1-fold*.9);
      rig.position.set(fold*2.98,0,-fold*.48);
    }
    flare.visible=age>=0&&age<36;
    if(!flare.visible)continue;
    light.material.opacity=.74+.21*Math.sin(time*6);
    for(const [i,s]of trail.entries()){
      const f=(time*.23+i/trail.length)%1;
      s.position.set(.48+.54*f*Math.sin(time+f*9)+f*f*2.5,.44+f*12,Math.cos(f*12-time*.83)*f);
      s.scale.setScalar(1.03+f*4.1);
      s.material.rotation=f*2+.5*i+.27*time;
      s.material.opacity=Math.max(0,1-f*f)*clamp((36-age)/3,0,1)*clamp((age-f*4)*3,0,1)*.88;
    }
  }
}
