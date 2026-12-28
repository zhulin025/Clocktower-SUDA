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
export const GUNS=[
 {id:'ar',name:'突击步枪',title:'临风 L4',mag:30,stock:150,delay:.102,damage:27,spread:.005,range:180,time:1.8,zoom:1.6,kick:.014},
 {id:'smg',name:'冲锋枪',title:'沧浪 C9',mag:36,stock:180,delay:.073,damage:20,spread:.010,range:90,time:1.4,zoom:1.45,kick:.009},
 {id:'sr',name:'狙击步枪',title:'远岚 Y7',mag:6,stock:42,delay:1.05,damage:87,spread:.001,range:420,time:2.45,zoom:5,kick:.067},
 {id:'sg',name:'霰弹枪',title:'松陵 S8',mag:8,stock:40,delay:.65,damage:17,spread:.073,range:48,time:2.2,zoom:1.3,kick:.055,pellets:9},
 {id:'burst',name:'三连发步枪',title:'星枢 T3',mag:27,stock:135,delay:.068,burst:3,recover:.292,damage:31,spread:.0037,range:205,time:1.98,zoom:1.88,kick:.011},
 {id:'pistol',name:'手枪',title:'明石 P12',mag:12,stock:60,delay:.205,damage:23,spread:.008,range:72,time:1.1,zoom:1.4,kick:.019}
];
export const LABELS={med:'急救包',ammo:'弹药箱',armor:'防弹衣',smoke:'烟雾弹',flash:'闪光弹'};
export const DROPS=[
 {name:'钟楼草坪',x:5,z:-18},{name:'精正楼',x:-34,z:-2},{name:'老校门',x:-11,z:-122},
 {name:'红楼',x:1,z:-193},{name:'图书馆',x:-39,z:-275},{name:'存菊堂',x:20,z:-376},
 {name:'方塔',x:-86,z:-556},{name:'莘园食堂',x:-26,z:-610},{name:'理工楼',x:-70,z:-780},
 {name:'王健法学院',x:7,z:77},{name:'西区球场',x:-227,z:-225},{name:'本部宿舍',x:-337,z:-383}
];
export const inputBase=()=>({x:0,z:0,yaw:0,pitch:0,fire:false,ads:false,crouch:false,run:false,interact:false,dive:false});
export const flight=t=>({x:-76+83*t,z:-884+1010*t,y:148,yaw:Math.atan2(83,-1010)});
export const FLIGHT_TIME=21;
export const MODES={control:'双楼攻防',survival:'空降生存',explore:'自由探索'};
export const configs={control:{size:16,seconds:300,limit:180},survival:{size:24,seconds:330},explore:{size:8,seconds:0}};
