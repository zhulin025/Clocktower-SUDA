// Standalone verification of the new result view. Never patches the app's sources.
import {build} from '../Tools/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
import path from 'node:path';
const sim=process.argv[2];
if(!sim?.endsWith('Debug-iphonesimulator/Clocktower.app'))throw Error('Specify a simulator .app');
const dir=fs.mkdtempSync('/tmp/clock-result-');
const target=path.join(dir,'Clocktower.app');
fs.cpSync(sim,target,{recursive:true});

const src=path.resolve('Game/public');
const test=fs.readFileSync(path.resolve('Tests/result-fixture.js'),'utf8');
await build({stdin:{contents:fs.readFileSync(path.join(src,'main.js'),'utf8')+'\n'+test,resolveDir:src,sourcefile:'main-fixture.js'},
 platform:'browser',format:'iife',bundle:true,target:'safari16',minify:true,charset:'utf8',
 outfile:path.join(target,'Web/main.js'),
 plugins:[{name:'root',setup(b){b.onResolve({filter:/^\/shared\//},a=>({path:path.resolve('Game',a.path.slice(1))}))}}]});
console.log(target);
