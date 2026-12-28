import * as T from 'three';
import {group,obj,box,tube,oval,link,bake,driver} from './models.js';
import {clamp,wrap,dist} from '../shared/rules.js';
import {MOTORS} from '../shared/vehicles.js';

// The vehicles are built here in metres. +Z is the tail. Chassis, steering
// rack, hubs, tyres and brake lamps have separate transform hierarchies.
const tar=0x11161b,tyre=0x17191b,steel=0x65727a,alloy=0xb0c1c4,iron=0x303941,black=0x080e10,gold=0xd99d41,leather=0x663924;
const liveries=[0x13695b,0xe7eeeb,0xbd4025,0x628694,0x47585f,0xb6b8aa,0x23456a,0xde8b28];
const trim=new T.MeshBasicMaterial({color:0xedffff,toneMapped:false});
const tail=new T.MeshBasicMaterial({color:0xf92b19,toneMapped:false});
const lit=new T.MeshBasicMaterial({color:0xff7354,toneMapped:false});
const amber=new T.MeshBasicMaterial({color:0xffb53e,toneMapped:false});
const cache=new Map,paints=new Map,plates=new Map;
let sky,glass,paint;
function env(){
  if(sky)return;
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const ctx=c.getContext('2d'),grad=ctx.createLinearGradient(0,0,0,256);
  for(const [t,col]of [[0,'#74addb'],[.35,'#adcfea'],[.46,'#fff9e9'],[.5,'#697668'],[.585,'#2e4234'],[.65,'#a6a292'],[1,'#363938']])grad.addColorStop(t,col);
  ctx.fillStyle=grad;ctx.fillRect(0,0,512,256);
  for(let j=0;j<47;j++){
    const d=3+Math.sin(j*5)**2*11;ctx.fillStyle=j%7?'#364240':'#705644';
    ctx.fillRect(j*11,129-d,10,d+5);
  }
  ctx.fillStyle='#ffffff';ctx.fillRect(37,78,121,7);ctx.fillRect(236,99,81,3);
  sky=new T.CanvasTexture(c);sky.colorSpace=T.SRGBColorSpace;sky.mapping=T.EquirectangularReflectionMapping;
  const finish=(color,met,rough)=>{const m=new T.MeshStandardMaterial({color,envMap:sky,metalness:met,roughness:rough,envMapIntensity:.89,side:T.DoubleSide});m.userData.finish=true;return m};
  paint=finish(0xc3c4c2,.42,.266);
  glass=finish(0x1b333c,.57,.128);glass.transparent=true;glass.opacity=.79;glass.depthWrite=false;
}
function tint(color){
  if(!paints.has(color)){const p=paint.clone();p.color.setHex(color);paints.set(color,p)}
  return paints.get(color);
}
function registration(code){
  if(plates.has(code))return plates.get(code);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;
  const c=canvas.getContext('2d');
  c.fillStyle='#0a3e9e';c.fillRect(0,0,512,160);
  c.strokeStyle='#eef6ff';c.lineWidth=6;c.strokeRect(6,6,500,148);
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff';
  c.font='900 100px "PingFang SC","Microsoft YaHei",sans-serif';
  c.fillText(code,256,86,452);
  for(const x of [23,489])for(const y of [24,136]){c.beginPath();c.arc(x,y,6,0,Math.PI*2);c.fill()}
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const mat=new T.MeshBasicMaterial({map});plates.set(code,mat);return mat;
}
const quadGeo=new T.PlaneGeometry(1,1);
function addPlate(g,code,w,y,z,front=false){
  const panel=new T.Mesh(quadGeo,registration(code));
  panel.scale.set(w,w*.314,1);panel.position.set(0,y,z);panel.rotation.y=front?Math.PI:0;g.add(panel);
}
function skin(g,material,positions,indices){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(positions.length/3*2),2));
  geo.setIndex(indices);geo.computeVertexNormals();return obj(g,geo,material,0,0,0);
}
function loft(g,material,sections,cap=true){
  const a=[],faces=[],n=sections[0].length;
  for(const r of sections)for(const p of r)a.push(...p);
  for(let k=1;k<sections.length;k++)for(let i=0;i<n;i++){
    const j=(i+1)%n,t=(k-1)*n;
    faces.push(t+i,t+j,t+n+i,t+n+i,t+j,t+n+j);
  }
  const last=(sections.length-1)*n;
  if(cap)for(let i=1;i<n-1;i++)faces.push(0,i+1,i,last,last+i,last+i+1);
  return skin(g,material,a,faces);
}
function panel(g,material,p){
  const a=[];for(let j=1;j<p.length-1;j++)a.push(0,j,j+1);
  return skin(g,material,p.flat(),a);
}
function rail(g,m,points,r){
  for(let j=1;j<points.length;j++)link(g,m,points[j-1],points[j],r);
}
function rounded(g,m,x,y,z,w,h,d,bevel=.02,rx=0,ry=0,rz=0){
  return box(g,m,x,y,z,w,h,d,rx,ry,rz,bevel);
}
function torus(g,m,x,y,z,R,r,n=36){
  const o=obj(g,new T.TorusGeometry(R,r,9,n),m,x,y,z,0,Math.PI/2);
  return o;
}
function rim(car){
  const g=group(),r=car?.351:.333,b=car?.118:.075;
  tube(g,tar,0,0,0,car?.34:.194,car?.18:.094,0,0,Math.PI/2,car?.34:.194,36);
  if(car){
    tube(g,tyre,0,0,0,r,b*1.47,0,0,Math.PI/2,r,40);
    for(const s of [-1,1])torus(g,tyre,b*.697*s,0,0,.304,.047);
    for(const h of [-.054,-.019,.019,.054])torus(g,black,h,0,0,r-.001,.004);
  }else{
    torus(g,tyre,0,0,0,.259,.074,42);
    torus(g,iron,0,0,0,.205,.022);
    for(let j=0;j<38;j++){
      const a=j/38*Math.PI*2;
      box(g,tar,0,.326*Math.cos(a),.326*Math.sin(a),.068,.008,.023,a,0,j%2?.17:-.17);
    }
  }
  for(const s of [-1,1]){
    const x=b*s;
    torus(g,car?alloy:gold,x*.97,0,0,car?.243:.208,car?.011:.007,36);
    torus(g,black,x*.91,0,0,car?.265:.218,.004);
    tube(g,0x727a79,x*.57,0,0,car?.172:.134,.022,0,0,Math.PI/2,car?.172:.134,28);
    tube(g,0x323737,x*.74,0,0,.085,.02,0,0,Math.PI/2);
    const count=car?10:7;
    for(let j=0;j<count;j++){
      const a=2*Math.PI*j/count;
      const from=[x,.042*Math.cos(a),.042*Math.sin(a)],to=[x*.94,(car?.24:.201)*Math.cos(a+.128),(car?.24:.201)*Math.sin(a+.128)];
      link(g,j%2&&car?steel:alloy,from,to,car?.018:.012,car?.009:.008);
      if(car)link(g,iron,[x*.97,.076*Math.cos(a),.076*Math.sin(a)],[x*.92,.238*Math.cos(a-.063),.238*Math.sin(a-.063)],.012,.022);
    }
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5;tube(g,alloy,x*1.11,Math.cos(a)*.037,Math.sin(a)*.037,.008,.017,0,0,Math.PI/2,.008,6);
    }
    tube(g,tar,x,0,0,.055,.021,0,0,Math.PI/2);
    tube(g,gold,x*1.13,0,0,.022,.011,0,0,Math.PI/2,.022,8);
  }
  return bake(g);
}

// Chenghu fastback. The rocker follows the wheel arches instead of drawing
// tyres onto a solid rectangular block. All body seams share the belt line.
function fastback(){
  const g=group(),chassis=group(g);
  const stations=[[-2.28,.718,.59],[-2.222,.842,.68],[-2.04,.919,.743],[-1.78,.951,.806],[-1.5,.967,.832],[-1.18,.962,.857],[-.8,.954,.881],[-.22,.955,.911],[.72,.957,.935],[1.09,.971,.956],[1.49,.981,.961],[1.87,.964,.953],[2.115,.898,.925],[2.244,.805,.864],[2.268,.725,.789]];
  const level=z=>{
    const j=Math.max(1,stations.findIndex(k=>k[0]>=z));
    const a=stations[j-1],b=stations[j];
    const t=clamp((z-a[0])/(b[0]-a[0]),0,1);return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  };
  const wheelbase=[-1.452,1.431];
  const slices=stations.map(t=>t[0]);
  for(const centre of wheelbase)for(let j=-11;j<=11;j++)slices.push(centre+.389*Math.sin(Math.PI*j/22));
  slices.sort((a,b)=>a-b);
  loft(chassis,paint,slices.map(z=>{
    const [w,y]=level(z);
    const dz=Math.min(...wheelbase.map(a=>Math.abs(z-a)));
    const low=dz<.389?.357+Math.sqrt(.389**2-dz*dz):.217+.04*Math.max(0,Math.abs(z)-1.6);
    const rim=Math.min(low+.061,y-.07);
    const section=[[0,low],[w*.89,low],[w-.026,rim],[w,y-.063],[w-.059,y-.005],[.77*w,y+.012],[.48*w,y+.025],[0,y+.036]];
    return [...section,...section.slice(1,-1).reverse().map(([x,h])=>[-x,h])].map(([x,h])=>[x,h,z]);
  }));
  rounded(chassis,tar,0,.233,0,1.657,.165,4.46,.084);
  // Glasshouse and floating, two-tone roof with a curved hatch.
  const profiles=[[-1.11,.866,.896,.84],[-.76,.855,1.122,.784],[-.194,.857,1.452,.722],[.058,.86,1.495,.706],[.757,.856,1.492,.697],[1.01,.864,1.453,.698],[1.39,.871,1.282,.735],[1.874,.868,.972,.819]];
  loft(chassis,glass,profiles.map(([z,w,y,u])=>{
    const base=.881+(z+1.1)*.024;
    return [[-w,base,z],[w,base,z],[u+.024,y-.035,z],[u-.048,y,z],[0,y+.044,z],[-u+.048,y,z],[-u-.024,y-.035,z]];
  }));
  loft(chassis,tar,[[-.23,.73,1.461],[.037,.72,1.508],[.801,.712,1.504],[1.04,.711,1.462]].map(([z,w,y])=>[[-w,y-.033,z],[w,y-.033,z],[w,y+.008,z],[.46,y+.032,z],[0,y+.041,z],[-.46,y+.032,z],[-w,y+.008,z]]));
  rounded(chassis,0x21292a,0,1.472,.476,1.22,.021,1.03,.01);
  for(const s of [-1,1]){
    const edge=(m,pts,r)=>rail(chassis,m,pts.map(([x,y,z])=>[x*s,y,z]),r);
    for(const center of wheelbase){
      const arc=[];
      for(let i=0;i<=22;i++){
        const a=Math.PI*i/22;arc.push([.956,.351+Math.sin(a)*.396,center+Math.cos(a)*.396]);
      }
      edge(tar,arc,.023);
      box(chassis,0xbd3725,s*.929,.36,center+.136,.036,.151,.064,0,0,0,.013);
    }
    rounded(chassis,tar,.932*s,.21,-.01,.096,.13,2.13,.039);
    rounded(chassis,steel,.977*s,.222,-.03,.017,.026,1.962,.008);
    edge(paint,[[.884,.872,-1.14],[.821,1.111,-.774],[.744,1.459,-.216],[.719,1.493,.065],[.718,1.493,.81],[.73,1.461,1.023],[.893,.951,1.812]],.036);
    edge(tar,[[.859,.888,-1.037],[.867,.927,.364],[.873,.952,1.624]],.029);
    edge(alloy,[[.89,.874,-.998],[.895,.93,.35],[.913,.953,1.608]],.009);
    panel(chassis,tar,[[.879*s,.921,.191],[.724*s,1.49,.259],[.724*s,1.49,.349],[.881*s,.923,.313]]);
    panel(chassis,paint,[[.866*s,.964,1.123],[.723*s,1.459,.948],[.75*s,1.397,1.177],[.925*s,.954,1.845]]);
    for(const z of [-.95,.238,1.034]){
      edge(0x273338,[[.954,.295,z+.065],[.963,.665,z],[.945,.844,z-.031]],.006);
    }
    for(const z of [-.014,.877]){
      rounded(chassis,tar,.964*s,.757,z,.022,.041,.199,.011);
      box(chassis,steel,.979*s,.766,z,.012,.013,.157);
    }
    // Mirror stalk, painted cap and inset reflective surface.
    link(chassis,tar,[.85*s,.927,-.638],[1.028*s,1.019,-.694],.024,.039);
    oval(chassis,paint,1.055*s,1.032,-.715,.122,.063,.102);
    oval(chassis,steel,1.055*s,1.037,-.657,.103,.044,.057);
    box(chassis,trim,1.109*s,1.024,-.791,.107,.008,.018,0,-s*.21);
    // Front daylight signature and recessed intake.
    rounded(chassis,tar,.612*s,.59,-2.245,.526,.136,.085,.03,.05,-s*.224);
    for(let j=0;j<3;j++)box(chassis,trim,(.479+j*.118)*s,.598,-2.319+j*.026,.095,.034,.029,.036,-s*.22,-.023*s);
    edge(trim,[[.368,.651,-2.327],[.774,.667,-2.232],[.884,.697,-2.063]],.012);
    rounded(chassis,black,.704*s,.366,-2.234,.23,.18,.107,.026,0,-s*.2);
    for(let j=0;j<3;j++)box(chassis,iron,.696*s,.317+j*.048,-2.291,.168,.012,.021,0,-s*.23);
    // Rear light blade and twin exhausts.
    rounded(chassis,tar,.602*s,.751,2.247,.494,.168,.076,.032,.025,s*.25);
    for(let k=0;k<3;k++)box(chassis,tail,(.49+.105*k)*s,.759,2.329-.023*k,.073,.084,.017,0,s*.212,-.26*s);
    edge(tail,[[.245,.807,2.297],[.706,.807,2.262],[.887,.818,2.126]],.014);
    tube(chassis,alloy,s*.68,.218,2.198,.071,.181);
    tube(chassis,black,s*.68,.218,2.291,.058,.017);
    box(chassis,0xa1221b,s*.709,.333,2.247,.214,.028,.05,0,.19*s);
    // Seats, headrests and shoulder belts.
    for(const z of [.217,1.064]){
      rounded(chassis,leather,.373*s,.961,z,.517,.407,.151,.055,-.19);
      rounded(chassis,0x3e302b,.373*s,1.227,z+.034,.328,.171,.139,.055);
    }
  }
  rounded(chassis,iron,0,.98,-.653,1.656,.135,.452,.055,.053);
  obj(chassis,new T.TorusGeometry(.161,.018,8,29),tar,-.38,1.042,-.417,-.4);
  rounded(chassis,black,0,.422,-2.274,1.129,.286,.081,.035);
  for(let j=0;j<15;j++)box(chassis,iron,(j-7)*.071,.415,-2.321,.014,.24,.021,.06);
  rounded(chassis,tar,0,.212,-2.236,1.763,.068,.218,.032);
  box(chassis,tar,0,.559,2.275,.552,.183,.032);
  rounded(chassis,iron,0,.786,2.278,1.54,.092,.047,.024);
  box(chassis,tail,0,.806,2.308,.876,.019,.021);
  for(const z of [-2.341,2.327]){
    const s=Math.sign(z);
    for(const k of [-1,1])box(chassis,alloy,.036*k,z<0?.629:.773,z,.102,.019,.012,0,0,k*.4);
  }
  rounded(chassis,tar,0,.945,2.009,1.724,.04,.138,.013);
  rounded(chassis,black,0,.236,2.177,1.248,.125,.193,.03);
  for(let k=-3;k<=3;k++)box(chassis,iron,k*.124,.202,2.221,.02,.142,.142,.1);
  bake(chassis);
  chassis.name='coachwork';
  const hubs=rim(true);
  for(const s of [-1,1])for(const z of wheelbase){
    const steer=group(g,.855*s,.351,z);steer.name=z<0?'fork':'axle';
    const spin=hubs.clone();spin.name='rubber';steer.add(spin);
  }
  const brake=group(g);brake.name='brake';
  for(const s of [-1,1])box(brake,lit,s*.612,.71,2.317,.291,.026,.013,0,s*.213);
  box(brake,lit,0,1.409,1.183,.548,.026,.024,-.41);
  return g;
}


// Egret R2 roadster. A rotating headstock steers the whole front assembly.
function roadster(){
  const g=group(),frame=group(g);frame.name='coachwork';
  const fork=group(g,0,.333,-.744);fork.name='fork';
  const head=group(fork,0,-.333,.744);
  const hubs=rim(false);
  const rear=group(g,0,.333,.735);
  for(const root of [rear,fork]){const spin=hubs.clone();spin.name='rubber';root.add(spin)}
  for(const s of [-1,1]){
    const tubePath=(m,pts,r)=>rail(frame,m,pts.map(([x,y,z])=>[x*s,y,z]),r);
    tubePath(paint,[[.076,1.051,-.506],[.161,.439,-.256],[.17,.31,.217],[.149,.741,.343],[.077,1.031,-.484]],.029);
    tubePath(tar,[[.098,.442,.148],[.135,.901,.609],[.108,.962,.942]],.023);
    tubePath(iron,[[.163,.422,.089],[.123,.351,.749],[.122,.486,.48],[.158,.487,.103]],.036);
    tubePath(alloy,[[.124,.63,-.288],[.15,.527,-.368],[.152,.243,-.168],[.14,.197,.225],[.211,.33,.495]],.027);
    link(frame,gold,[.081*s,.809,.349],[.127*s,.396,.553],.034);
    for(let k=0;k<7;k++)link(frame,0xcc5e2d,[.091*s,.686-.032*k,.402+.016*k],[.116*s,.671-.032*k,.413+.016*k],.051);
    // Pegs, rearset, chain and guard.
    link(frame,steel,[.105*s,.436,.229],[.242*s,.386,.168],.024);
    tube(frame,tar,.24*s,.393,.157,.022,.101,0,0,Math.PI/2);
    tube(frame,iron,.167*s,.518,-.015,.137,.063,0,0,Math.PI/2);
    tube(frame,steel,.209*s,.518,-.014,.112,.021,0,0,Math.PI/2);
    tube(frame,tar,.223*s,.518,-.016,.067,.015,0,0,Math.PI/2);
    for(let j=0;j<4;j++)box(frame,steel,s*.231,.483+j*.022,-.018,.01,.008,.08);
    // Fork stanchion and front brake.
    link(head,steel,[s*.097,.337,-.748],[s*.104,.863,-.578],.036);
    link(head,gold,[s*.106,.578,-.662],[s*.099,1.099,-.497],.042);
    link(head,iron,[s*.108,.327,-.751],[s*.102,.666,-.627],.045);
    box(head,0xc73321,s*.094,.417,-.62,.041,.116,.059,-.38);
    link(head,steel,[0,1.047,-.504],[s*.324,1.131,-.441],.018);
    link(head,tar,[.264*s,1.136,-.454],[.409*s,1.126,-.377],.026);
    link(head,alloy,[.271*s,1.144,-.454],[.405*s,1.128,-.458],.008);
    link(head,iron,[.24*s,1.128,-.458],[.321*s,1.328,-.533],.011);
    oval(head,tar,s*.335,1.332,-.543,.081,.046,.033,-.09,s*.18);
    oval(head,alloy,s*.339,1.332,-.533,.077,.042,.026,-.09,s*.18);
    box(head,amber,s*.151,.925,-.717,.07,.031,.058);
    box(frame,amber,s*.148,.9,.899,.071,.034,.068);
  }
  // Four-cylinder engine with fins, intake and a tapered side exhaust.
  rounded(frame,tar,0,.549,-.096,.334,.43,.421,.067,-.128);
  for(let j=0;j<8;j++)rounded(frame,j%2?iron:steel,0,.549+j*.031,-.131-.008*j,.368,.016,.232,.008,-.15);
  rounded(frame,black,0,.571,-.309,.294,.285,.046,.009,-.28);
  for(let j=-5;j<=5;j++)box(frame,steel,j*.022,.571,-.338,.006,.244,.014,-.28);
  link(frame,steel,[.227,.321,.337],[.233,.538,.91],.055,.084);
  link(frame,iron,[.231,.331,.428],[.235,.522,.849],.078,.091);
  link(frame,black,[.232,.539,.903],[.233,.549,.926],.062);
  rail(frame,black,[[-.16,.383,.251],[-.147,.443,.776],[-.148,.293,.797],[-.168,.349,.236]],.012);
  // Sculpted tank, recessed knee panels, saddle, tapered tail fairing.
  loft(frame,paint,[[-.505,.078,.82,.999],[-.396,.192,.739,1.066],[-.219,.221,.734,1.083],[-.034,.181,.759,1.039],[.126,.125,.801,.917]].map(([z,w,y,h])=>
    [[-w*.58,y,z],[w*.58,y,z],[w,.907,z],[w*.89,h-.047,z],[w*.56,h,z],[0,h+.016,z],[-w*.56,h,z],[-w*.89,h-.047,z],[-w,.907,z]]));
  tube(frame,alloy,0,1.103,-.209,.058,.011,0);
  tube(frame,tar,0,1.109,-.209,.043,.012,0);
  for(const s of [-1,1]){
    oval(frame,tar,.188*s,.867,-.106,.034,.074,.137,.12,-s*.37);
    box(frame,alloy,.223*s,.94,-.247,.011,.04,.084,-.46);
    box(frame,gold,.226*s,.959,-.256,.012,.012,.054,-.46);
  }
  rounded(frame,tar,0,.828,.248,.331,.121,.427,.049,-.103);
  rounded(frame,0x403c35,0,.915,.594,.294,.11,.367,.046,-.115);
  for(let j=0;j<7;j++)box(frame,iron,0,.895+j*.004,.201+j*.032,.26,.007,.008);
  rounded(frame,paint,0,.835,.751,.321,.132,.445,.045,-.166);
  rounded(frame,tail,0,.914,.975,.254,.058,.055,.022,-.106);
  link(frame,black,[0,.902,.871],[0,.707,1.09],.03);
  box(frame,tar,0,.712,1.088,.368,.155,.048,-.045);
  for(const sign of [-1,1]){
    const host=sign<0?head:frame;
    const z=sign<0?-.744:.735;
    const sections=[];
    for(let i=0;i<=12;i++){
      const a=-.83+i*1.81/12;
      const y=.333+.394*Math.cos(a),u=z+.394*Math.sin(a);
      sections.push([[-.098,y-.047,u],[.098,y-.047,u],[.091,y-.018,u],[.05,y,u],[-.05,y,u],[-.091,y-.018,u]]);
    }
    loft(host,sign<0?paint:tar,sections);
  }
  // Split LED headlight, luminous ring, flyscreen and dash.
  tube(head,iron,0,.993,-.679,.144,.196,.13+Math.PI/2);
  tube(head,alloy,0,.987,-.784,.135,.045,.13+Math.PI/2);
  tube(head,0x294451,0,.995,-.818,.122,.034,.13+Math.PI/2);
  obj(head,new T.TorusGeometry(.106,.011,8,32),trim,0,1,-.843,.13);
  box(head,trim,0,1,-.85,.167,.017,.019);
  panel(head,glass,[[-.13,1.09,-.774],[.13,1.09,-.774],[.108,1.316,-.631],[-.108,1.316,-.631]]);
  rounded(head,iron,0,1.15,-.574,.206,.119,.069,.014,-.54);
  box(head,trim,0,1.174,-.54,.143,.055,.016,-.54);
  bake(frame);bake(head);
  const brake=box(g,lit,0,.918,1.005,.203,.032,.009);brake.name='brake';
  return g;
}


function distant(car){
  const g=group();
  if(car){
    loft(g,paint,[[-2.26,.79,.61],[-1.86,.948,.77],[-.6,.958,.881],[1.74,.948,.975],[2.25,.86,.795]].map(([z,w,h])=>[[-w,.21,z],[w,.21,z],[w,h,z],[-w,h,z]]));
    loft(g,tar,[[-1,.849,.924],[-.17,.723,1.49],[.9,.733,1.51],[1.81,.879,.972]].map(([z,w,h])=>[[-.855,.846,z],[.855,.846,z],[w,h,z],[-w,h,z]]));
    for(const s of [-1,1]){
      for(const z of [-1.44,1.436])tube(g,black,.891*s,.35,z,.359,.19,0,0,Math.PI/2,.359,12);
      box(g,trim,s*.558,.589,-2.269,.436,.069,.054);box(g,tail,s*.572,.74,2.259,.527,.089,.05);
    }
  }else{
    for(const z of [-.74,.74])tube(g,tyre,0,.335,z,.336,.138,0,0,Math.PI/2,.336,12);
    link(g,iron,[0,.334,-.74],[0,1.1,-.45],.065);
    link(g,tar,[0,.365,.73],[0,.567,-.177],.124);
    box(g,paint,0,.837,-.167,.412,.317,.594);
    box(g,tar,0,.826,.515,.313,.155,.73,-.12);
    tube(g,trim,0,1,-.73,.112,.088);box(g,tail,0,.89,.925,.232,.049,.027);
    box(g,iron,0,1.113,-.462,.773,.063,.038);
  }
  return bake(g);
}
let blob;
function shade(car){
  if(!blob){
    const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');
    const grad=ctx.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'#070806b4');grad.addColorStop(.58,'#11160d76');grad.addColorStop(1,'#161b1000');
    ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
    blob=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  }
  const shadow=new T.Mesh(quadGeo,blob);shadow.position.y=.042;shadow.rotation.x=-Math.PI/2;shadow.scale.set(car?3.25:1.53,car?6.4:3.54,1);
  return shadow;
}
function template(car,detail){
  const key=car+'-'+detail;
  if(!cache.has(key))cache.set(key,detail?(car?fastback():roadster()):distant(car));
  return cache.get(key).clone();
}
export function vehicleModel(v,detail=true){
  env();
  const car=v.type==='car';
  const root=group(),chassis=template(car,detail),forks=[],wheels=[];
  const color=tint(liveries[(Math.floor((v.id-1)/2)+(car?0:2))%liveries.length]);
  root.add(chassis,shade(car));
  let brake=null,passenger=null,uniform=0,angle=0;
  chassis.traverse(m=>{
    if(m.isMesh&&m.material===paint)m.material=color;
    if(m.name==='fork')forks.push(m);
    if(m.name==='rubber')wheels.push(m);
    if(m.name==='brake')brake=m;
  });
  if(detail){
    for(const z of car?[-1.452,1.431]:[-.744,.735])for(const x of car?[-.856,.856]:[0]){
      const contact=shade(false);contact.scale.set(car?.62:.36,.79,1);contact.position.set(x,.033,z);root.add(contact);
    }
    if(car){addPlate(chassis,v.plate,.503,.56,2.296);addPlate(chassis,v.plate,.503,.414,-2.337,true)}
    else addPlate(chassis,v.plate,.356,.711,1.115);
  }
  const set=(q,dt,team)=>{
    const turn=q.steer||0,speed=q.speed||0;
    root.position.set(q.x,.016,q.z);root.rotation.y=-q.yaw;
    if(brake)brake.visible=!!q.brake;
    const lean=turn*clamp(Math.abs(speed)/14,0,1);
    chassis.rotation.z=car?.019*lean:-.326*lean;
    chassis.rotation.x=car&&q.brake&&speed>2?-.017:0;
    angle=(angle-speed*dt/(car?.351:.333))%(Math.PI*2);
    for(const spin of wheels)spin.rotation.x=angle;
    for(const fork of forks)fork.rotation.y=-turn*(car?.48:.39);
    if(passenger)passenger.visible=!!q.driver;
    if(q.driver&&(!car||detail)&&(!passenger||uniform!==team)){
      if(passenger)chassis.remove(passenger);
      uniform=team;passenger=driver(team||2,car);chassis.add(passenger);
    }
  };
  set(v,0,2);return {root,set,forks,wheels};
}

export class MotorPool{
  constructor(scene){this.scene=scene;this.entries=new Map}
  reset(fleet){
    for(const it of this.entries.values()){
      if(it.full)this.scene.remove(it.full.root);
      if(it.lod)this.scene.remove(it.lod.root);
    }
    this.entries.clear();
    for(const v of fleet)this.entries.set(v.id,{v,pos:{...v}});
  }
  update(focus,dt,teamOf,instant=false){
    for(const it of this.entries.values()){
      const {v,pos}=it;
      const d=dist(v,focus),target=d<52||focus.vehicle===v.id?'full':d<214?'lod':'';
      for(const key of ['full','lod'])if(it[key])it[key].root.visible=key===target;
      if(!target)continue;
      if(!it[target]){
        it[target]=vehicleModel(v,target==='full');this.scene.add(it[target].root);
      }
      const alpha=instant||dist(v,pos)>5.8||v.driver!==pos.driver?1:1-Math.exp(-dt*21);
      pos.x+=(v.x-pos.x)*alpha;pos.z+=(v.z-pos.z)*alpha;
      pos.yaw=wrap(pos.yaw+wrap(v.yaw-pos.yaw)*alpha);
      pos.steer+=(v.steer-pos.steer)*alpha;pos.speed=v.speed;pos.driver=v.driver;pos.brake=v.brake;
      it[target].set(pos,dt,teamOf(v.driver));
    }
  }
  at(id){return this.entries.get(id)?.pos}
}

