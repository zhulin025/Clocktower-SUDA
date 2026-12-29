// Short synthesized non-musical effects. No audio track or samples are needed.
let ctx,out,noise,volume=0,wind,windGain;
function wake(){
  if(!volume)return;
  if(!ctx){
    try{
      ctx=new AudioContext();out=ctx.createGain();out.gain.value=volume;
      const limit=ctx.createDynamicsCompressor();limit.threshold.value=-9;out.connect(limit).connect(ctx.destination);
      noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      wind=ctx.createBufferSource();wind.buffer=noise;wind.loop=true;
      const l=ctx.createBiquadFilter();l.frequency.value=430;
      windGain=ctx.createGain();windGain.gain.value=0;wind.connect(l).connect(windGain).connect(out);wind.start();
    }catch{ctx=null;return}
  }
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
}
function pulse(hz,to,len,gain,kind='sine',delay=0,pan=0){
  if(!ctx||!volume||gain<.001)return;
  const t=ctx.currentTime+delay,g=ctx.createGain(),p=ctx.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,pan));g.connect(p).connect(out);
  let osc;
  if(kind==='noise'){
    osc=ctx.createBufferSource();osc.buffer=noise;
    const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.setValueAtTime(hz,t);filter.frequency.exponentialRampToValueAtTime(to,t+len);osc.connect(filter).connect(g);
  }else{
    osc=ctx.createOscillator();osc.type=kind;osc.frequency.setValueAtTime(hz,t);osc.frequency.exponentialRampToValueAtTime(to,t+len);osc.connect(g);
  }
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+.003);g.gain.exponentialRampToValueAtTime(.0001,t+len);
  osc.start(t);osc.stop(t+len+.01);
}
let motor;
export const audio={
  engine(v){
    if(!ctx||!out)return;
    if(!v){
      if(motor&&motor.on){motor.volume.gain.setTargetAtTime(0,ctx.currentTime,.073);motor.on=false}
      return;
    }
    if(!motor){
      const low=ctx.createBiquadFilter(),volume=ctx.createGain();
      low.type='lowpass';low.frequency.value=220;low.Q.value=.65;
      low.connect(volume).connect(out);volume.gain.value=0;
      const sources=['sawtooth','triangle','triangle'].map(type=>{
        const o=ctx.createOscillator();o.type=type;o.connect(low);o.start();return o;
      });
      motor={low,volume,sources};
    }
    motor.on=true;
    const n=ctx.currentTime,s=Math.abs(v.speed),bike=v.type==='moto';
    const f=(bike?53:35)+s*(bike?5.2:3.5)+.75*Math.sin(n*21)-Math.floor(s/9)*9;
    motor.sources.forEach((o,i)=>o.frequency.setTargetAtTime(f*[1,2.007,.502][i],n,.071));
    motor.low.frequency.setTargetAtTime(112+f*1.68,n,.053);
    motor.volume.gain.setTargetAtTime(.038+Math.min(1,s/16)*.047,n,.067);
  },
  wake,set(v){volume=v;if(out)out.gain.value=v},
  wind(v){if(windGain)windGain.gain.setTargetAtTime(v,ctx.currentTime,.13)},
  ui(big){pulse(big?190:640,70,big?.22:.076,.24,'triangle');pulse(3300,250,.09,.11,'noise')},
  gun(id,d=0,p=0){
    const g=1/(1+d*.084),len=id===2?.9:id===3?.65:.31;
    pulse(135,36,len,.7*g,'sine',0,p);pulse(9400/(1+d*.023),240,len,.97*g,'noise',0,p);
    pulse(2600,95,len*1.65,.23*g,'noise',.068,p);
    if(!d)pulse(5300,2000,.1,.23,'noise',.079);
  },
  step(inside,level=1,pan=0){
    pulse(inside?890:2400,140,.17,.28*level,'noise',0,pan);
    pulse(110,48,.135,.15*level,'sine',0,pan);
  },
  click(){pulse(4400,1200,.23,.36,'noise');pulse(1300,310,.23,.26,'noise',.18)},
  hit(){pulse(1370,430,.098,.33,'triangle')},
  impact(){pulse(235,45,.36,.32,'sine');pulse(750,100,.32,.46,'noise')},
  burst(g){pulse(3000,90,1.15,.93*g,'noise');pulse(130,34,.95,.78*g)},
  flash(){pulse(2900,2470,1.75,.14)}
};
