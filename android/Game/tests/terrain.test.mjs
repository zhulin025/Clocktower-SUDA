import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {turfMaterial,atlasShader} from '../public/turf.js';
import {courtPlan} from '../public/courts.js';
const shader=()=>({vertexShader:'#include <uv_vertex>',fragmentShader:'#include <map_fragment>'});
test('grass uses a separate repeating filtered texture with continuous UVs',()=>{
  const mat=turfMaterial(), program=shader(), map=mat.map;
  mat.onBeforeCompile(program);
  assert.equal(map.image.data.length,256*256*4);
  assert.equal(map.wrapS,T.RepeatWrapping);
  assert.equal(map.wrapT,T.RepeatWrapping);
  assert.equal(map.minFilter,T.LinearMipmapLinearFilter);
  assert.ok(map.generateMipmaps&&map.anisotropy>=4);
  assert.equal(mat.depthWrite,false);
  assert.match(program.vertexShader,/position\.xz/);
  assert.match(program.fragmentShader,/smoothstep/);
  assert.match(program.fragmentShader,/dFdx\(vMapUv\)/);
  assert.doesNotMatch(program.fragmentShader,/vAtlasCell|vTile\b/);
  map.dispose();mat.dispose();
});
test('atlas indices stay in the right row near a floating point boundary',()=>{
  const program=shader();atlasShader(program);
  assert.match(program.vertexShader,/flat out highp vec2 vAtlasCell/);
  assert.match(program.vertexShader,/floor\(tileID\+\.5\)/);
  assert.match(program.fragmentShader,/flat in highp vec2 vAtlasCell/);
  for(const slot of [4,8,12]){
    const bits=new Float32Array([slot]);new Uint32Array(bits.buffer)[0]--;
    assert.notEqual(Math.floor(bits[0]/4),slot/4);
    assert.equal(Math.floor(bits[0]+.5),slot);
  }
});
test('court paint is batched once, keeping both courts near Cunju Hall',()=>{
  const read=name=>JSON.parse(readFileSync(new URL('../public/'+name+'.json',import.meta.url)));
  const {blocks}=read('grounds'),{areas}=read('campus');
  const {courts,used}=courtPlan(blocks,areas);
  assert.equal(courts.length,15);
  assert.equal(used.size,248);
  assert.equal(courts.filter(q=>q.marks.length===6).length,6);
  for(const x of [-73.3,-54.6])assert.equal(courts.find(q=>q.x===x).marks.length,31);
  for(const b of used)assert.ok(!b[8]&&b[5]<.25);
});
