import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from '../Tools/node_modules/esbuild/lib/main.js';

const root=fileURLToPath(new URL('..',import.meta.url)),game=path.join(root,'Game'),src=path.join(game,'public'),web=path.join(root,'app','src','main','assets','game');
fs.mkdirSync(web,{recursive:true});
for(const entry of fs.readdirSync(src)){
  if(entry.endsWith('.js')||entry.startsWith('.')||entry.startsWith('_'))continue;
  fs.cpSync(path.join(src,entry),path.join(web,entry),{recursive:true,filter:p=>!p.endsWith('.DS_Store')});
}
const images={};
for(const dir of ['tex','trees','art']){
  for(const name of fs.readdirSync(path.join(src,dir))){
    if(!/\.(png|jpg)$/i.test(name)||name==='cover.jpg'||name==='airdrop.png')continue;
    const file=dir+'/'+name;
    images[file]='data:image/'+(name.endsWith('.png')?'png':'jpeg')+';base64,'+fs.readFileSync(path.join(src,file),'base64');
  }
}
const opts={platform:'browser',format:'iife',bundle:true,target:'chrome95',minify:true,legalComments:'eof',charset:'utf8',
  plugins:[{name:'local-game-root',setup(b){b.onResolve({filter:/^\/shared\//},a=>({path:path.join(game,a.path)}))}}]};
const worker=await build({...opts,entryPoints:[path.join(src,'offline-engine.js')],write:false});
const workerText=worker.outputFiles[0].text;
fs.writeFileSync(path.join(web,'offline-engine.js'),workerText);
await build({...opts,entryPoints:[path.join(src,'main.js')],outfile:path.join(web,'main.js'),
  define:{__CLOCK_WORKER__:JSON.stringify(workerText),__CLOCK_IMAGES__:JSON.stringify(images)}});
// Public builds never embed the builder's private network address.
const suggested=(process.env.SUDA_MAC||'').trim();
fs.writeFileSync(path.join(web,'default.json'),JSON.stringify({suggested}));
fs.copyFileSync(path.join(game,'node_modules/three/LICENSE'),path.join(web,'three-license.txt'));
const places=JSON.parse(fs.readFileSync(path.join(web,'campus.json'))).places;
for(const p of places)if(!fs.existsSync(path.join(web,'models',p.file)))throw Error('Missing '+p.file);
console.log('Bundled',places.length,'landmarks. LAN suggestion:',suggested||'manual');
