import {damageAt,hitEstimate,VEST_REDUCTION,HEADSHOT_MULTIPLIER} from '../shared/rules.js';

const hints={
  ar:'适合中距离交火。连续开火后停一下，更容易重新瞄准。',
  smg:'近距离连射最快，离开近战范围后伤害下降较快。',
  sr:'轻点瞄准开镜，再轻点倍率键切换 4× 和 8×。',
  sg:'按 9 颗弹丸全中估算。距离越远，散落在靶外的弹丸越多。',
  burst:'轻点打出一组三连发。按住连续点射，组间有短暂停顿。',
  pistol:'固定副武器，空降时自带。轻点切枪即可使用。'
};

export function rangePanel(g){
  const max=Math.ceil(g.range*1.12/5)*5;
  const x=d=>d/max*400,y=d=>60-damageAt(g,d)/g.damage*52;
  const curve=[0,g.full,g.mid,g.range].map(d=>[x(d),y(d)].join(',')).join(' ');
  const stats=[['近距伤害',g.damage+(g.pellets?' × '+g.pellets:'')],['弹匣',g.mag+' 发'],['满伤距离',g.full+' m'],['射程上限',g.range+' m']];
  return '<div class="gunStats">'+stats.map(([a,b])=>'<div><small>'+a+'</small><b>'+b+'</b></div>').join('')+'</div>'+
    '<div class="lab">'+
     '<div class="chart">'+
       '<label for="gunDistance">测试距离 <output id="labMeters"></output><small id="labState"></small></label>'+
       '<svg viewBox="0 0 400 64" preserveAspectRatio="none" aria-hidden="true">'+
        '<path d="M0 8H400M0 34H400M0 60H400" stroke="#ffffff21" stroke-dasharray="3 4"/>'+
        '<path d="M0,60 L'+curve+' V60 Z" fill="#ffc3481c"/>'+
        '<polyline points="'+curve+'" fill="none" stroke="#ffc348" stroke-width="2.5"/>'+
        '<path d="M'+x(g.full)+' 8V60 M'+x(g.range)+' '+y(g.range)+'V60" stroke="#ffc348ad" stroke-dasharray="4 3"/>'+
        '<line id="labNeedle" y1="2" y2="62" stroke="#d4fdf6"/>'+
        '<circle id="labPoint" r="4" stroke="#122228" stroke-width="1.5" fill="#a3fff0"/></svg>'+
       '<input id="gunDistance" aria-label="测试距离（米）" type="range" min="0" max="'+max+'" step="1">'+
       '<div class="ticks"><span>0 m</span><span>'+max+' m</span></div>'+
     '</div>'+
     '<div class="estimates"><div class="hitZone" role="group" aria-label="命中部位"><button type="button" id="labBody" aria-pressed="true">身体</button><button type="button" id="labHead" aria-pressed="false">爆头 ×'+HEADSHOT_MULTIPLIER+'</button></div>'+
       '<div class="legend"><span>100 生命</span><span>首发扣血</span><span>所需命中</span></div>'+
       '<div><span>无甲</span><b id="openLoss"></b><strong id="openHits"></strong></div>'+
       '<div><span>满甲</span><b id="vestLoss"></b><strong id="vestHits"></strong></div></div>'+
    '</div><p class="gunHint">'+hints[g.id]+' 防弹衣在耐久内减伤 '+Math.round(VEST_REDUCTION*100)+'%。</p>';
}
export function bindRange(g,meters,change){
  const el=id=>document.getElementById(id),slider=el('gunDistance');
  let heads=false;
  const count=g.pellets||1;
  slider.value=Math.min(+slider.max,meters);
  function show(){
    const d=+slider.value,x=d/slider.max*400,valid=d<=g.range;
    el('labMeters').textContent=d+' m';
    el('labState').textContent=!valid?'超出射程':d<=g.full?'满伤':'伤害衰减';
    el('labState').style.color=!valid?'#ff967c':d<=g.full?'var(--teal)':'var(--gold)';
    for(const a of ['x1','x2'])el('labNeedle').setAttribute(a,x);
    el('labPoint').setAttribute('cx',x);el('labPoint').setAttribute('cy',60-damageAt(g,d)/g.damage*52);
    for(const [key,armor]of [['open',0],['vest',100]]){
      const result=hitEstimate(g,d,armor,count,heads?count:0);
      el(key+'Loss').textContent=result.damage;
      el(key+'Hits').textContent=result.hits?result.hits+' 发':'无法命中';
    }
  }
  for(const [id,selected]of [['labBody',false],['labHead',true]]){
    el(id).onclick=()=>{
      heads=selected;
      el('labHead').setAttribute('aria-pressed',String(heads));
      el('labBody').setAttribute('aria-pressed',String(!heads));
      show();
    };
  }
  slider.oninput=()=>{change(+slider.value);show()};
  show();
}
