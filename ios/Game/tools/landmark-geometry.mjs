import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {placeGeometry} from '../public/masonry.js';

// Avoid any canvas/image dependency while using the identical GLB vertex data.
export async function geometry(b){
  const bytes=readFileSync(new URL('../public/models/'+b.file,import.meta.url));
  const n=bytes.readUInt32LE(12),head=JSON.parse(bytes.subarray(20,20+n).toString());
  head.materials=head.materials.map(()=>({}));
  const json=JSON.stringify(head);
  const size=Math.ceil(Buffer.byteLength(json)/4)*4;
  const bin=Buffer.concat([bytes.subarray(0,20),Buffer.from(json),Buffer.alloc(size-Buffer.byteLength(json),32),bytes.subarray(n+20)]);
  bin.writeUInt32LE(bin.length,8);bin.writeUInt32LE(size,12);
  const model=await new GLTFLoader().parseAsync(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),'');
  model.scene.updateMatrixWorld(true);
  const pieces=[];
  model.scene.traverse(m=>{
    if(!m.isMesh||b.style==='tower'&&m.name.startsWith('Arched'))return;
    const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
    geo.applyMatrix4(m.matrixWorld);placeGeometry(geo,b);
    const count=geo.attributes.position.count;
    for(const key of Object.keys(geo.attributes))if(!['position','normal','uv'].includes(key))geo.deleteAttribute(key);
    if(!geo.attributes.normal)geo.computeVertexNormals();
    if(!geo.attributes.uv)geo.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(count*2),2));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(count*3),3));pieces.push(geo);
  });
  return mergeGeometries(pieces);
}
