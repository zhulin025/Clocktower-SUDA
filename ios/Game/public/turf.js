import * as T from 'three';
import {random} from '../shared/rules.js';

// A dedicated repeating texture, not a rectangle inside the building atlas.
// All four sides wrap. Each octave is periodic and has zero expected bias.
function field(size,period,rng){
  const knots=Float32Array.from({length:period*period},()=>rng()-.5);
  const values=new Float32Array(size*size);
  const smooth=k=>k*k*(3-2*k);
  for(let j=0;j<size;j++){
    const v=j*period/size,y=Math.floor(v),t=smooth(v-y);
    const a=y*period,b=(y+1)%period*period;
    for(let i=0;i<size;i++){
      const u=i*period/size,x=Math.floor(u),X=(x+1)%period,s=smooth(u-x);
      values[j*size+i]=(1-t)*(knots[a+x]*(1-s)+knots[a+X]*s)+t*(knots[b+x]*(1-s)+knots[b+X]*s);
    }
  }
  return values;
}

export function turfTexture(){
  const size=256,rng=random(7533),data=new Uint8Array(size*size*4);
  const broad=field(size,7,rng),patch=field(size,19,rng),clump=field(size,63,rng);
  for(let i=0;i<size*size;i++){
    data[4*i]=Math.round(255*(.5+.55*broad[i]+.3*patch[i]+.15*clump[i]));
    data[4*i+1]=Math.round(255*(.5+.33*patch[i]+.67*clump[i]));
    data[4*i+2]=Math.floor(256*rng());
    data[4*i+3]=255;
  }
  // Linear scalar data. The renderer computes the complete mip chain once.
  const map=new T.DataTexture(data,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
  return map;
}

export function turfMaterial(){
  const mat=new T.MeshLambertMaterial({map:turfTexture(),vertexColors:true,depthTest:false,depthWrite:false});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float tileID; flat out highp float vGrass;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vGrass=step(0.5,tileID);
      vMapUv=position.xz*.16;
    `);
    shader.fragmentShader='flat in highp float vGrass;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      // World-space UVs stay continuous across the entire lawn. Do not use
      // fract() or clamp the derivatives: these must grow towards the horizon.
      vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
      float width=max(length(dx),length(dy));
      float fine=1.-smoothstep(.0025,.022,width);
      vec3 blades=texture2D(map,vMapUv).rgb-.5;
      float soil=texture2D(map,mat2(.077,.049,-.049,.077)*vMapUv).r-.5;
      float shade=.43*soil+.20*blades.r+.15*blades.g+.29*blades.b*fine;
      vec3 green=vec3(.188,.366,.123)*(1.+shade)+soil*vec3(.049,.007,-.015);
      diffuseColor.rgb*=mix(vec3(1.),green,vGrass);
    `);
  };
  return mat;
}

// Atlas materials use a flat cell address computed at the vertex, once per
// face. A perspective interpolant infinitesimally below 4, 8 or 12 must never
// select the preceding row. In particular 7 is a brown timber deck.
export function atlasShader(shader){
  shader.vertexShader='attribute float tileID; flat out highp vec2 vAtlasCell;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    float slot=floor(tileID+.5);
    vAtlasCell=vec2(mod(slot,4.),floor(slot*.25));
  `);
  shader.fragmentShader='flat in highp vec2 vAtlasCell;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
    float footprint=max(length(dx),length(dy));
    float border=clamp(footprint*1.18,.005,.135);
    float grad=.25*min(1.,.096/max(.001,footprint));
    vec2 artUV=.25*(vAtlasCell+clamp(fract(vMapUv),border,1.-border));
    diffuseColor*=textureGrad(map,artUV,grad*dx,grad*dy);
  `);
}
