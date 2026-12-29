import {DROPS,TEAM_BOUNDS,BOUNDS,dist,clamp,flight} from '/shared/rules.js';
import {local} from '/shared/world.js';

const yellow='#ffc444',white='#f1f6eb',teal='#65e2d1';
const arc=(c,x,y,r)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2)};
function ring(c,x,y,r,col,line=1){c.strokeStyle=col;c.lineWidth=line;arc(c,x,y,r);c.stroke()}
function label(c,x,y,s,col=white,size=12){
  c.textAlign='center';c.textBaseline='middle';c.font='bold '+size+'px "PingFang SC",sans-serif';
  c.fillStyle=col;c.lineWidth=3;c.strokeStyle='#07191cdb';c.strokeText(s,x,y);c.fillText(s,x,y);
}
function dot(c,x,y,r,col){c.fillStyle=col;arc(c,x,y,r);c.fill()}
export class Radar {
  constructor(world){
    this.w=world;
    this.places=Object.values(world.byId);
    this.big=document.querySelector('#bigmap');this.mini=document.querySelector('#mini');
    this.base=document.createElement('canvas');
    this.base.width=1680;this.base.height=2530;
    const c=this.base.getContext('2d');
    c.scale(2,2);c.translate(513,988);c.fillStyle='#273e39';c.fillRect(-513,-988,840,1265);
    function path(r){c.beginPath();for(let i=0;i<r.length;i+=2)c.lineTo(r[i],r[i+1])}
    for(const [type,r] of world.data.areas){
      path(r);c.fillStyle={water:'#173445',hardcourt:'#6b5450',pitch:'#42604b',wood:'#20332e'}[type]||'#33483e';c.fill()
    }
    path(world.data.creek);c.strokeStyle='#153545';c.lineWidth=8;c.stroke();
    for(const [type,w,r]of world.data.roads){path(r);c.strokeStyle=type<=11?'#757975':'#5b675d';c.lineWidth=Math.max(1.4,w);c.stroke()}
    for(const {x,z}of world.trees)dot(c,x,z,2.43,'#153a2da8');
    c.beginPath();
    for(const s of world.border)c.lineTo(s.x,s.z);
    c.closePath();c.strokeStyle='#afbd92';c.lineWidth=1.35;c.stroke();
    c.beginPath();c.rect(-513,-988,840,1265);
    for(const s of world.border)c.lineTo(s.x,s.z);c.closePath();c.fillStyle='#0b18248c';c.fill('evenodd');
    for(const b of world.buildings){
      c.save();c.translate(b.x,b.z);c.rotate(b.ang);
      for(const r of b.arch.outline){
        c.save();c.translate(1.25,1.65);path(r);c.fillStyle='#101f22';c.fill();c.restore();
        path(r);c.closePath();c.fillStyle=b.hall?'#ae8859':'#90988e';c.fill();
        c.strokeStyle='#cdd2c3';c.lineWidth=.52;c.stroke();
      }
      c.fillStyle='#384841';
      for(const [l,t,r,s]of b.arch.rooms)c.fillRect(l+.8,t+.8,r-l-1.6,s-t-1.6);
      if(b.id==='mainlibrary'){
        const z=b.arch.core[1];
        c.fillStyle='#567257';c.fillRect(-11.74,-13.41-z,32.71,23.77);
        c.fillStyle='#777e74';c.fillRect(-11.64,-13.41-z,10.2,23.77);
        c.fillStyle='#c6e8c9';
        for(const a of b.openings)if(a.court)c.fillRect(a.x-a.opening/2,a.edge-1.38,a.opening,2.76);
      }
      c.fillStyle='#c6e8c9';
      for(const a of b.entrances)c.fillRect(a.u-1.44,a.v-1.32,2.88,2.64);
      c.fillStyle='#9b998b';
      for(const a of b.partitions)if(a.base===b.base){
        c.fillRect(a.x-.58,-b.d/2,1.16,b.d/2-1.6);c.fillRect(a.x-.58,1.6,1.16,b.d/2-1.6)
      }
      const s=b.ramp;
      if(b.floors>1)for(let i=0;i<7;i++)c.fillRect(s.start+i*s.run/7,s.back,.43,s.width);
      c.restore();
    }
  }
  menu(mode,onSelect){
    const input=document.getElementById('findPlace'),list=document.getElementById('destinations');
    input.value='';list.innerHTML='';
    if(mode==='control')return;
    const preferred=['fangta','clocktower','suntang','getang','weige','mainlibrary','science','gate','northgate','west_gate','xinyuan_dining','redbuilding','law','boyuan','yifu','cunju','museum','fangta_dining'];
    const sorted=[...this.places].sort((a,b)=>{
      const i=preferred.indexOf(a.id),j=preferred.indexOf(b.id);
      return (i<0?100:i)-(j<0?100:j)||a.name.localeCompare(b.name,'zh-Hans-CN');
    });
    const add=(p,title,tag)=>{
      const btn=document.createElement('button'),small=document.createElement('small');
      btn.append(document.createTextNode(title));small.textContent=tag;btn.append(small);
      btn.onclick=()=>onSelect(p);list.append(btn);
    };
    const refresh=()=>{
      list.replaceChildren();
      const q=input.value.trim();
      if(mode==='explore'){
        for(const kind of ['moto','car']){
          const title=kind==='moto'?'摩托车 · 白鹭 R2':'小汽车 · 澄湖 GT';
          const choices=(this.w.fleet||[]).filter(t=>!t.driver&&t.type===kind&&(!q||(title+' 载具 '+t.plate).includes(q)));
          if(!choices.length)continue;
          const at=this.player||this.w.byId.clocktower;
          choices.sort((a,b)=>dist(at,a)-dist(at,b));
          const v=choices[0];
          add({...v,id:'park:'+v.id},title,Math.round(dist(at,v))+'m');
        }
      }
      if(!q&&mode==='survival')for(const p of DROPS)add(p,p.name,p.name==='方塔'&&!this.w.classic?'登塔 · 8×':'落点');
      for(const b of sorted){
        const name=({clocktower:'钟楼 · 林堂',science:'计算机大楼 · 理工实验大楼',fangta:'方塔 · 文星阁',northgate:'苏州大学正大门 · 北门'})[b.id]||b.name;
        if(q&&!name.includes(q))continue;
        add(mode==='survival'&&b.id==='fangta'?DROPS.find(p=>p.name==='方塔'):b,name,b.id==='fangta'&&!this.w.classic?'5F · 8×':b.floors?b.floors+'F':'地标');
      }
      if(!list.children.length)list.textContent='没有匹配的楼宇';
    };
    input.oninput=refresh;input.onkeydown=e=>{
      if(e.code==='Enter'&&!e.isComposing)list.querySelector('button')?.click();
    };
    refresh();
  }
  locate(e){
    const r=this.big.getBoundingClientRect(),{cx,cz,scale}=this.last;
    return {x:cx+(e.clientX-r.left-r.width/2)/scale,z:cz+(e.clientY-r.top-r.height/2)/scale};
  }
  nearest(q){
    const car=(this.w.fleet||[]).find(v=>!v.driver&&dist(q,v)<8.5);
    if(car)return {...car,id:'park:'+car.id};
    return this.places.reduce((a,b)=>dist(q,b)<dist(q,a)?b:a);
  }
  draw(p,frame,room,me,full=false){
    this.player=p;
    const el=full?this.big:this.mini,c=el.getContext('2d'),team=room.setup.mode==='control',br=room.setup.mode==='survival';
    const bounds=team?TEAM_BOUNDS:BOUNDS;
    const w=el.clientWidth,h=el.clientHeight,ratio=Math.min(2,devicePixelRatio||1.5);
    if(!w||!h)return;
    if(el.width!==Math.round(w*ratio)||el.height!==Math.round(h*ratio)){el.width=Math.round(w*ratio);el.height=Math.round(h*ratio)}
    c.setTransform(ratio,0,0,ratio,0,0);
    let cx=p.x,cz=p.z,scale=w/(p.air?385:team?98:142);
    if(full){
      cx=(bounds.l+bounds.r)/2;cz=(bounds.t+bounds.b)/2;
      scale=Math.min((w-26)/(bounds.r-bounds.l),(h-24)/(bounds.b-bounds.t));
      this.last={cx,cz,scale};
    }
    const X=x=>(x-cx)*scale+w/2,Y=z=>(z-cz)*scale+h/2;
    c.fillStyle='#15282a';c.fillRect(0,0,w,h);
    c.drawImage(this.base,X(-513),Y(-988),840*scale,1265*scale);
    c.beginPath();const d=team?20:100;
    for(let x=-500;x<310;x+=d){c.moveTo(X(x),0);c.lineTo(X(x),h)}
    for(let z=-1000;z<=300;z+=d){c.moveTo(0,Y(z));c.lineTo(w,Y(z))}
    c.lineWidth=1;c.strokeStyle='#ffffff15';c.stroke();
    c.beginPath();c.rect(0,0,w,h);c.rect(X(bounds.l),Y(bounds.t),(bounds.r-bounds.l)*scale,(bounds.b-bounds.t)*scale);c.fillStyle='#03080d9d';c.fill('evenodd');
    c.strokeStyle='#dcb561aa';c.strokeRect(X(bounds.l),Y(bounds.t),(bounds.r-bounds.l)*scale,(bounds.b-bounds.t)*scale);
    if(frame.zone){
      const {x,z,r,next}=frame.zone;
      c.beginPath();c.rect(0,0,w,h);c.moveTo(X(x)+r*scale,Y(z));c.arc(X(x),Y(z),r*scale,0,Math.PI*2);
      c.fillStyle='#2374c576';c.fill('evenodd');ring(c,X(x),Y(z),r*scale,'#96dafa',2);
      if(next)ring(c,X(next.x),Y(next.z),next.r*scale,'#dcf4ebaa');
      if(p.air){
        const a=flight(0),b=flight(1);c.setLineDash([7,6]);c.beginPath();c.moveTo(X(a.x),Y(a.z));c.lineTo(X(b.x),Y(b.z));c.strokeStyle='#ffdd76cc';c.lineWidth=1.8;c.stroke();c.setLineDash([]);
      }
    }
    for(const v of this.w.fleet||[]){
      if(v.driver)continue;
      const u=X(v.x),z=Y(v.z);
      if(u<3||z<3||u>w-3||z>h-3)continue;
      const car=v.type==='car',tint=car?'#6eeaca':'#f8c85a';
      c.save();c.translate(u,z);
      if(full&&!team)c.scale(.78,.78);
      c.lineJoin='round';c.lineCap='round';c.strokeStyle=tint;c.lineWidth=1.4;
      dot(c,0,0,7.4,'#0c191bea');
      if(car){
        c.beginPath();c.moveTo(-4.6,1.8);c.lineTo(-4.6,-.25);c.lineTo(-3.7,-.69);c.lineTo(-2.8,-3.1);c.lineTo(2.8,-3.1);
        c.lineTo(3.7,-.69);c.lineTo(4.6,-.25);c.lineTo(4.6,1.8);c.closePath();c.stroke();
        for(const i of [-1,1])dot(c,3*i,2.45,1.27,tint);
      }else{
        for(const i of [-1,1])ring(c,i*3.27,1.17,1.7,tint,1.3);
        c.beginPath();c.moveTo(-3.3,1);c.lineTo(-.48,-1.7);c.lineTo(2,-1.55);c.lineTo(3.37,1.11);c.moveTo(2,-1.55);c.lineTo(1.39,-3.32);c.stroke();
      }
      c.restore();
    }
    if(!team){
      const tower=this.w.byId.fangta,x=X(tower.x),y=Y(tower.z);
      c.save();c.translate(x,y);c.rotate(tower.ang);
      const d=Math.max(3,scale*5);
      c.fillStyle='#b77b29';c.fillRect(-d,-d,d*2,d*2);
      c.strokeStyle=yellow;c.lineWidth=1.5;c.strokeRect(-d,-d,d*2,d*2);
      c.fillStyle='#fff4bb';c.fillRect(-d*.3,-d*1.14,.6*d,d*.45);c.fillRect(-d*.3,d*.69,d*.6,d*.45);
      c.restore();
    }
    if(full){
      const named=team?['clocktower','suntang','getang','weige','zishi','jingyun']:['clocktower','suntang','law','northgate','gate','redbuilding','science','mainlibrary','fangta','xinyuan_dining','cunju','yifu','boyuan','zhiyuan','boxue','dorm_1093511814','museum','fangta_dining','dorm_407521214','getang','weige'];
      if(!team)for(const d of DROPS)dot(c,X(d.x),Y(d.z),2.75,yellow);
      const occupied=[],size=team?13:Math.min(12,Math.max(10,Math.round(h/44)));
      c.font='bold '+size+'px "PingFang SC",sans-serif';
      const reserve=(x,y,rx,ry)=>occupied.push({x,y,rx,ry});
      reserve(X(p.x),Y(p.z),10,10);
      for(const a of frame.cargo||[])reserve(X(a.x),Y(a.z)-8,34,20);
      if(p.mark)reserve(X(p.mark.x),Y(p.mark.z)-8,20,17);
      if(team)for(const o of this.w.points)reserve(X(o.x),Y(o.z),14,14);
      for(const id of named){
        const b=this.w.byId[id];
        const name=id==='gate'?'老校门':id==='northgate'?'北门':id==='fangta'?'方塔':id==='science'?'计算机大楼':b.name;
        const rx=c.measureText(name).width/2+3,ry=size/2+2;
        const bx=X(b.x),by=Y(b.z);
        const opts=team?[[0,24],[0,-23],[0,0]]:[[0,-10],[0,10],[rx+4,0],[-rx-4,0]];
        for(const [ox,oy]of opts){
          const x=bx+ox,y=by+oy;
          if(x<rx||y<ry||x>w-rx||y>h-ry||occupied.some(r=>Math.abs(x-r.x)<rx+r.rx&&Math.abs(y-r.y)<ry+r.ry))continue;
          reserve(x,y,rx,ry);label(c,x,y,name,id==='fangta'?yellow:white,size);break;
        }
      }
    }
    if(team)frame.points.forEach((point,i)=>{
      const o=this.w.points[i],x=X(o.x),y=Y(o.z),color=point.owner===1?yellow:point.owner===2?teal:white;
      dot(c,x,y,full?12:8,'#0d2429');ring(c,x,y,full?12:8,color);
      label(c,x,y+1,o.id,color,full?14:10);
    });
    if(p.air&&p.mark){
      c.setLineDash([6,5]);c.strokeStyle=yellow;c.lineWidth=1.7;
      c.beginPath();c.moveTo(X(p.x),Y(p.z));c.lineTo(X(p.mark.x),Y(p.mark.z));c.stroke();c.setLineDash([]);
    }
    for(const a of frame.cargo||[]){
      const x=X(a.x),y=Y(a.z),remaining=Math.ceil(a.land-frame.t);
      c.save();c.translate(x,y);c.fillStyle='#ff9449';c.strokeStyle='#311d0d';c.lineWidth=1.6;
      c.beginPath();c.rect(-6,-5,12,10);c.fill();c.stroke();
      c.fillStyle='#fff2cc';c.fillRect(-1.2,-4,2.4,8);c.fillRect(-4,-1.2,8,2.4);
      if(full)label(c,0,-15,remaining>0?'空投 '+remaining+'s':'空投补给','#ffbd87',11);
      c.restore();
    }
    const mine=room.roster.find(q=>q.id===me);
    for(const a of frame.players){
      const q=room.roster.find(b=>b.id===a.id);
      if(!q||a.out||br&&a.id!==me||team&&q.team!==mine?.team)continue;
      if(a.mark){
        const x=X(a.mark.x),y=Y(a.mark.z);
        ring(c,x,y,6,yellow,1.6);dot(c,x,y,2,yellow);
        if(a.id===me&&full)label(c,x,y-14,Math.round(dist(p,a.mark))+' m',yellow);
      }
      if(a.id!==p.id)dot(c,X(a.x),Y(a.z),a.down?4:2.7,a.down?'#ff8463':teal);
    }
    c.save();c.translate(X(p.x),Y(p.z));c.rotate(p.yaw);
    c.beginPath();c.moveTo(0,0);c.arc(0,0,full?30:48,-2.28,-.85);c.fillStyle='#ffffff22';c.fill();
    c.beginPath();c.moveTo(0,-9);c.lineTo(6,6);c.lineTo(0,3);c.lineTo(-6,6);c.closePath();
    c.strokeStyle='#0d221e';c.lineWidth=2;c.stroke();c.fillStyle=yellow;c.fill();c.restore();
    label(c,w-13,14,'N',white,11);
  }
}
