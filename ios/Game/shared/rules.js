export const HZ=30, STEP=1/HZ;
export const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
export const mix=(a,b,t)=>a+(b-a)*t;
export const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export const dist3=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z,(p.y||0)-(q.y||0));
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const yawTo=(p,q)=>Math.atan2(q.x-p.x,p.z-q.z);
export const forward=(a,t=0)=>({x:Math.sin(a)*Math.cos(t),y:Math.sin(t),z:-Math.cos(a)*Math.cos(t)});
export function random(seed=1337) {
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
}
export const EYE=p=>p.down?.43:p.vehicle?(p.rider?1.53:1.217):p.crouch?1.08:1.61;
export const BOUNDS={l:-452,r:240,t:-907,b:209};
export const TEAM_BOUNDS={l:-94,r:88,t:-104,b:76};
// Damage is per round (per pellet for S8). The two linear segments join
// full damage to the mid-range value and then to the last reachable metre.
export const GUNS=[
 {id:'ar',name:'突击步枪',title:'临风 L4',mag:30,stock:150,delay:.12,damage:18,full:35,mid:100,midDamage:14,range:210,endDamage:8,spread:.005,time:1.8,zoom:1.6,kick:.014},
 {id:'smg',name:'冲锋枪',title:'沧浪 C9',mag:36,stock:180,delay:.078,damage:14,full:17,mid:42,midDamage:10,range:85,endDamage:5,spread:.010,time:1.4,zoom:1.45,kick:.009},
 {id:'sr',name:'狙击步枪',title:'远岚 Y7',mag:6,stock:42,delay:.92,damage:42,full:120,mid:280,midDamage:36,range:460,endDamage:28,spread:.0008,time:2.45,zoom:8,kick:.048},
 {id:'sg',name:'霰弹枪',title:'松陵 S8',mag:8,stock:40,delay:.51,damage:4.6,full:7,mid:15,midDamage:3,range:30,endDamage:1,spread:.056,time:2.2,zoom:1.3,kick:.055,pellets:9},
 {id:'burst',name:'三连发步枪',title:'星枢 T3',mag:27,stock:135,delay:.077,burst:3,recover:.36,damage:20,full:48,mid:125,midDamage:16,range:245,endDamage:10,spread:.0037,time:1.98,zoom:1.88,kick:.011},
 {id:'pistol',name:'手枪',title:'明石 P12',mag:12,stock:60,delay:.215,damage:16,full:12,mid:28,midDamage:11,range:55,endDamage:5,spread:.008,time:1.1,zoom:1.4,kick:.019}
];
export const MAX_RANGE=Math.max(...GUNS.map(g=>g.range));
export const VEST_REDUCTION=.30;
export const HEADSHOT_MULTIPLIER=1.85;
export function damageAt(g,d){
  if(!Number.isFinite(d)||d<0||d>g.range)return 0;
  if(d<=g.full)return g.damage;
  if(d<=g.mid)return mix(g.damage,g.midDamage,(d-g.full)/(g.mid-g.full));
  return mix(g.midDamage,g.endDamage,(d-g.mid)/(g.range-g.mid));
}
// Only the pellets whose first contact was the head earn the multiplier.
export function shotDamage(g,d,count=1,heads=0){
  return damageAt(g,d)*(count-heads+heads*HEADSHOT_MULTIPLIER);
}
// A vest covers only as much raw damage as it has durability left. Round
// once per victim and trigger pull, so pellets never gain rounding damage.
export function resolveHit(raw,armor=0,hp=100){
  const amount=Math.max(0,Math.round(raw)),wear=Math.min(amount,armor);
  const blocked=Math.round(wear*VEST_REDUCTION);
  return {loss:Math.min(hp,amount-blocked),wear,blocked};
}
export function hitEstimate(g,d,armor=0,pellets=g.pellets||1,heads=0){
  const raw=shotDamage(g,d,pellets,heads);
  const first=resolveHit(raw,armor);
  if(!first.loss)return {damage:0,hits:0};
  let hp=100,hits=0;
  while(hp>0){
    const {loss,wear}=resolveHit(raw,armor,hp);
    hp-=loss;armor-=wear;hits++;
  }
  return {damage:first.loss,hits};
}
export const scopePower=(gun,low)=>gun===2&&low?4:GUNS[gun].zoom;
// A magnification describes the size on screen, not the ratio of FOV angles.
export const sightFov=(degrees,power)=>Math.atan(Math.tan(degrees*Math.PI/360)/power)*360/Math.PI;
export const LABELS={supply:'空投补给',med:'急救包',ammo:'弹药箱',armor:'防弹衣',smoke:'烟雾弹',flash:'闪光弹'};
export const DROPS=[
 {name:'钟楼草坪',x:5,z:-18},{name:'精正楼',x:-34,z:-2},{name:'老校门',x:-11,z:-122},
 {name:'红楼',x:1,z:-193},{name:'图书馆',x:-39,z:-275},{name:'存菊堂',x:20,z:-376},
 {name:'方塔',x:-98.86,z:-562.51},{name:'莘园食堂',x:-26,z:-610},{name:'理工楼',x:-70,z:-780},
 {name:'王健法学院',x:7,z:77},{name:'西区球场',x:-227,z:-225},{name:'本部宿舍',x:-337,z:-383}
];
export const inputBase=()=>({x:0,z:0,yaw:0,pitch:0,fire:false,ads:false,crouch:false,run:false,interact:false,dive:false});
export const flight=t=>({x:-76+83*t,z:-884+1010*t,y:148,yaw:Math.atan2(83,-1010)});
export const FLIGHT_TIME=21;
export const MODES={control:'双楼攻防',survival:'空降生存',explore:'自由探索'};
export const configs={control:{size:16,seconds:300,limit:180},survival:{size:24,seconds:330},explore:{size:8,seconds:0}};
