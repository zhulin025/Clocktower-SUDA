import campusData from './campus.json' with {type:'json'};
import {openOffline} from './offline.js';
import {openLAN,openPublic,bridge,hostFrom,publicOrigin,publicCode} from './android.js';
import {rangePanel,bindRange} from './arsenal.js';
import {icons,icon} from './icons.js';
import {GUNS,MODES} from '/shared/rules.js';
import {audio} from './sound.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const get=(k,f)=>{try{return JSON.parse(bridge.seed[k]??'null')??f}catch{return f}};
const save=(k,v)=>bridge.save(k,v);
const opts={quality:'auto',sensitivity:1,fov:78,audio:true,level:.54,...get('settings',{})};
const prefs={name:'东吴先锋'+Math.floor(10+Math.random()*89),mode:'survival',size:16,difficulty:'normal',gun:0,...get('player',{})};
const cards={control:['clock','钟楼 · 精正楼','两队争夺钟楼与精正楼的二层据点。占领计分，倒地可救援。'],survival:['aerial','天赐庄全校区','抢占方塔五层，争夺八倍镜与空投补给，留在安全区直到最后。'],explore:['hall','天赐庄全校区','无时间限制，自由穿行校园。用地图传送到建筑，沿楼梯探索各层，或驾车穿行。']};
const setupLine=s=>s.mode==='control'?(s.size/2+'V'+s.size/2):s.mode==='survival'?'24 人':'漫游';
const persist=()=>save('player',prefs);
let publicLobby=false,lastPacket=0,dialog='',online=false,room=null,me=null,ws=null,game=null,loadPromise,loadId=0,entering=false;
let pendingFrame=null,retryPlay=null,token=null,currentPing=0,toastTimer,again=0,reconnectTimer,joinCode='';
let address=get('host',bridge.seed.suggested||''),intent=null,connecting,deadline=0;
let form={...prefs,fill:true},previewGun=0,stopPreview,playState='home';
const roster=id=>room?.roster.find(p=>p.id===id);
const host=()=>room?.host===me;
const send=d=>{if(ws?.readyState===1)ws.send(JSON.stringify(d))};
const notice=(s,ms=2400)=>{
  clearTimeout(toastTimer);$('#toast').textContent=s;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,ms);
};
function network(){
  $('#network').classList.toggle('on',online);
  $('#network span').textContent=ws?.offline?'本机就绪':online?(publicLobby?'公网已连接':'局域网已连接'):(publicLobby?'正在连接公网':'正在连接 Mac');
  $('#ping').textContent=ws?.offline?'无需联网':online?currentPing+' ms':'…';
}
function sound(){
  $('#volume').innerHTML=icon(opts.audio?'audio':'mute');save('settings',opts);
  audio.set(opts.audio?opts.level:0);game?.settings(opts);
}
function display(){
  $('#who').textContent=prefs.name;
  const m=prefs.mode;
  $('#modeArt').style.setProperty('--art','url("art/'+cards[m][0]+'.jpg")');
  $('#modeArt').innerHTML=icon(m,32);
  $('#modeName').textContent=MODES[m];$('#size').textContent=setupLine(prefs);
  $('#modeDetails').textContent=cards[m][1]+(m==='explore'?'  /  无战斗':'  /  机器人补位');
  $('#quick').innerHTML=(m==='explore'?'离线探索':'离线作战')+icon('play',22);
}
function resetDialog(){
  stopPreview?.();stopPreview=null;$('#panel > .panelActions')?.remove();
  dialog='';$('#layer').hidden=true;$('#panel').classList.remove('wide');
  $('#panel').removeAttribute('data-mode');$('#panelHead .exitResult')?.remove();
}
function modal(name,title,body,wide=false,force=false) {
  resetDialog();dialog=name;$('#panel').dataset.mode=name;$('#panelHead h2').textContent=title;$('#panel').classList.toggle('wide',wide);
  $('#panelHead button').hidden=force;$('#content').innerHTML=body;$('#layer').hidden=false;
  const footer=$('#content > .panelActions:last-child');
  if(footer)$('#panel').append(footer);
  $('#content').scrollTop=0;
  if(playState==='play'){game?.block(true);ws?.setPaused?.(true)}
}
function close(){
  if(dialog==='waiting'||dialog==='result'){leave();return}
  if(dialog==='connecting'){switchLocal();rooms();return}
  if(playState==='loading')return;
  if(['guide','settings','arsenal'].includes(dialog)&&playState==='play'){pause();return}
  resetDialog();if(playState==='play'){ws?.setPaused?.(false);game?.resume(false)}
}
const btn=(a,text,style='dark',extra='')=>'<button class="'+style+'" data-a="'+a+'" '+extra+'>'+text+'</button>';
const row=(s,b)=>'<div class="row"><span>'+s+'</span>'+b+'</div>';
const actions=(...a)=>'<div class="panelActions">'+a.join('')+'</div>';
function choices(key,values){
  return '<div class="options">'+values.map(([id,label])=>btn('choice',label,'choice '+(id===form[key]?'selected':''),'data-k="'+key+'" data-v="'+id+'"')).join('')+'</div>';
}
function modes(create=false){
  const entries=Object.keys(MODES).map(m=>'<button class="entry '+(form.mode===m?'selected':'')+'" data-a="choose" data-v="'+m+'"><div class="art" style="--art:url(art/'+cards[m][0]+'.jpg)">'+icon(m,36)+'</div><strong>'+MODES[m]+'</strong><small>'+cards[m][2]+'</small></button>').join('');
  modal(create?'create':'modes',create?(publicLobby?'创建公网房间':'创建局域网房间'):'选择作战模式','<div class="entries">'+entries+'</div>'+
    (form.mode==='control'?row('队伍规模',choices('size',[[8,'4 V 4'],[16,'8 V 8']])):'')+
    (form.mode!=='explore'&&create?row('机器人补位',choices('fill',[[true,'开启'],[false,'关闭']])):'')+
    (form.mode!=='explore'&&form.fill?row('机器人难度',choices('difficulty',[['easy','轻松'],['normal','标准'],['hard','困难']])):'')+
    actions(create?btn('backRooms','返回'):'',btn(create?'submitCreate':'applyMode',create?'创建房间':'确认选择','gold')),true);
}
function rooms(error=''){
  if(publicLobby){
    modal('rooms','公网联机',
      '<div class="lanPrompt"><div><b>跨网络组队</b><small>可使用蜂窝网络或 Wi-Fi，与网页版及其他手机联机。</small></div>'+btn('scan','扫码加入','dark')+'</div>'+
      '<div class="lanFields publicFields"><label>公网房间码或邀请链接<input aria-label="公网房间码或邀请链接" id="code" enterkeyhint="go" type="text" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="characters" maxlength="96" placeholder="6 位房间码或粘贴邀请链接" value="'+esc(joinCode)+'"></label></div>'+
      '<p id="lanError" role="status">'+esc(error||'与好友选择相同的联机方式。公网与局域网房间分开。')+'</p>'+
      actions(btn('create',icon('plus',16)+'创建房间'),btn('join','加入房间','gold')));
    const field=$('#code');
    field.oninput=()=>{
      joinCode=publicCode(field.value);
      if(joinCode)field.value=joinCode;
      $('#lanError').textContent='';
    };
    return;
  }
  modal('rooms','局域网联机',
    '<div class="lanPrompt"><div><b>与 Mac 连接同一 Wi-Fi</b><small>扫描网页房间的邀请二维码，或填写下方地址。</small></div>'+btn('scan','扫码加入','dark')+'</div>'+
    '<div class="lanFields"><label>Mac 局域网地址<input aria-label="Mac 局域网地址" id="mac" type="url" maxlength="90" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="192.168.x.x:8796" value="'+esc(address)+'"></label>'+
    '<label>房间码<input aria-label="房间码" id="code" type="text" autocapitalize="characters" autocorrect="off" autocomplete="off" maxlength="6" placeholder="6 位房间码" value="'+esc(joinCode)+'"></label></div>'+
    '<p id="lanError" role="status">'+esc(error||'在 Mac 打开「多人房间」创建房间，或从这里发起。')+'</p>'+
    actions(btn('create',icon('plus',16)+'创建房间'),btn('join','加入房间','gold')));
  $('#code').oninput=e=>{joinCode=e.target.value.toUpperCase().replace(/[^0-9A-Z]/g,'');e.target.value=joinCode};
  $('#mac').oninput=e=>{
    address=e.target.value;const q=hostFrom(address);
    if(q?.room){joinCode=q.room;$('#code').value=joinCode}
  };
}
function readAddress(){
  if(publicLobby){
    joinCode=publicCode($('#code').value);
    if(!joinCode)$('#lanError').textContent='请输入 6 位公网房间码，或粘贴 suda.halili.win/fps/ 的房间邀请。';
    return !!joinCode;
  }
  const parsed=hostFrom($('#mac').value);
  if(!parsed){$('#lanError').textContent='请输入 Mac 的局域网 IPv4 地址，例如 192.168.1.20:8796';return false}
  address=parsed.host;joinCode=($('#code').value||parsed.room).toUpperCase().trim();
  return true;
}
bridge.onScan=(value,error)=>{
  if(dialog!=='rooms')return;
  if(error){$('#lanError').textContent=error;return}
  if(!value)return;
  if(publicLobby){
    joinCode=publicCode(value);
    if(!joinCode){$('#lanError').textContent='请扫描公网房间的邀请二维码。';return}
    beginRoom('join');return;
  }
  const q=hostFrom(value);
  if(!q){$('#lanError').textContent='请扫描 Mac 版「钟楼行动」的房间邀请二维码。';return}
  address=q.host;joinCode=q.room;
  if(joinCode)beginRoom('join');else rooms();
};
function invitation(){
  return ws?.offline?'':'<p class="lanConnected">'+(publicLobby?'公网联机　suda.halili.win':'局域网联机　'+esc(address))+'</p>';
}
function waiting(){
  if(!room||room.started)return;
  const s=room.setup;
  modal('waiting','等待集结','<div class="row"><span>房间码</span><b class="roomCode">'+room.code+'</b>'+btn('copy',icon('copy',16)+'复制邀请')+'</div>'+
    row(MODES[s.mode]+'　'+setupLine(s),'<small>'+(s.fill?'机器人自动补位':'仅真人')+'　'+room.roster.length+'/'+s.size+'</small>')+
    invitation(innerHeight>590)+'<div class="roster">'+room.roster.map(p=>'<div class="member">'+icon('user',16)+esc(p.name)+'<small>'+(p.off?'离线':p.id===room.host?'房主':p.id===me?'我':'就绪')+'</small></div>').join('')+'</div>'+
    actions(btn('leave','退出房间'),host()?btn('start','开始对局','gold'):btn('none','等待房主开始','dark','disabled')));
}
function guide(){
  modal('guide','作战指南',
    '<h3>移动与射击</h3><p>左手推摇杆，推到底冲刺。右手拖动转向，按住射击键也能调整方向。点小地图查看校园，点比分查看战报。</p>'+
    '<h3>方塔 · 文星阁</h3><p>点小地图选方塔，降落后到院门轻点「登塔」。可自己走楼梯，推摇杆、开火、瞄准或中弹会中断自动登塔。到五层轻点「拾取」，装备远岚 Y7。轻点「瞄准」开镜，点倍率键切换 4× 和 8×。蹲下可躲在窗台后，注意小地图下的脚步提示。</p>'+
    '<h3>距离与护甲</h3><p>生命上限 100，爆头伤害为身体的 1.85 倍，霰弹枪每颗弹丸单独判定。超过满伤距离后逐步衰减，超程则无法命中。防弹衣按耐久减伤约 30%。可在武器库拖动滑杆比较六种枪械。</p>'+
    '<h3>双楼攻防</h3><p>沿楼梯进入钟楼或精正楼二层，站进光圈占领据点。先得 180 分获胜。靠近倒地队友，长按救援。</p>'+
    '<h3>空降生存</h3><p>轻点地图选择落点，靠近目标时跳伞。松开摇杆可辅助滑翔，低空会自动开伞。白圈预告下一安全区。首批补给从塔上可见，第二批靠近下一圈。橙烟处可领取防弹衣、急救包、烟雾弹和 3 匣备弹。</p>'+
    '<h3>自由探索</h3><p>点小地图可传送到 72 栋建筑或空闲车辆旁。靠近车辆点上车，左手驾驶、右手环视。</p>'+
    '<h3>公网联机</h3><p>联机以房间服务器的版本为准。连接旧版时保留原有地图和伤害规则。使用手机网络或任意 Wi-Fi，和朋友同时选择「公网联机」。创建房间后复制邀请，或输入对方发来的 6 位房间码。Mac 可在 suda.halili.win/fps/ 打开游戏。</p>'+
    '<h3>局域网</h3><p>Mac 启动「钟楼行动」并创建房间。两台设备使用同一 Wi-Fi，允许本地网络访问。可直接扫码、粘贴邀请链接，或输入地址和房间码。</p>'+
    actions(btn('close','知道了','gold')));
}
function settings(){
  const range=(key,min,max,step=1)=>'<div class="options"><input aria-label="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+opts[key]+'" data-option="'+key+'"><output style="width:46px;text-align:right">'+opts[key]+'</output></div>';
  modal('settings','游戏设置',row('画面质量','<select id="quality">'+[['auto','自适应'],['high','高画质'],['low','流畅']].map(([v,t])=>'<option value="'+v+'" '+(opts.quality===v?'selected':'')+'>'+t+'</option>').join('')+'</select>')+
    row('视野范围',range('fov',65,95))+row('视角灵敏度',range('sensitivity',.3,2.5,.05))+row('游戏音效','<input type="checkbox" id="audio" '+(opts.audio?'checked':'')+'>')+row('音量',range('level',0,1,.05))+actions(btn('close','完成','gold')));
  $$('[data-option]').forEach(e=>e.oninput=()=>{opts[e.dataset.option]=Number(e.value);e.nextElementSibling.textContent=e.value;sound()});
  $('#quality').onchange=e=>{opts.quality=e.target.value;sound()};
  $('#audio').onchange=e=>{opts.audio=e.target.checked;sound()};
}
function nickname(){
  modal('nickname','修改作战代号','<input id="newName" type="text" autocomplete="off" maxlength="14" value="'+esc(prefs.name)+'">'+actions(btn('saveName','保存','gold')));
  $('#newName').select();
}
let distanceTest=10;
async function arsenal(){
  const g=GUNS[previewGun],pistol=g.id==='pistol',playing=playState==='play';
  const equipped=playing&&room.setup.mode==='explore'?game?.f?.me.main:prefs.gun;
  const classic=playing&&!room.offline&&room.setup.rules!=='1.2';
  const action=pistol?(playing?btn('sidearm','切换至手枪','gold'):btn('close','固定副武器 · 返回','dark')):
    btn('equip',previewGun===equipped?'已装备':playing&&room.setup.mode==='control'?'下次复活装备':'装备武器','gold');
  modal('arsenal','武器库','<div class="gunNav">'+GUNS.map((a,i)=>btn('gun',a.name,'choice '+(i===previewGun?'selected':''),'data-v="'+i+'"')).join('')+'</div>'+
    '<div class="preview"><canvas id="gunPreview"></canvas><strong>'+g.title+'</strong><em>'+(g.id==='sr'?'4× / 8×':g.zoom+'×')+'</em><small>拖动旋转</small></div>'+
    (classic?'<p>旧版房间沿用原有伤害和射程，距离演算可在大厅查看。</p>':rangePanel(g))+actions(!playing&&g.id==='sr'?btn('practice','方塔试枪'):'',action),true);
  if(!classic)bindRange(g,distanceTest,v=>{distanceTest=v});
  const canvas=$('#gunPreview');
  try{const {preview}=await import('./models.js');if(canvas?.isConnected)stopPreview=preview(canvas,previewGun)}
  catch(err){console.error(err);notice('无法显示武器模型，请检查 WebGL')}
}
function pause(){
  if(playState!=='play'||!room)return;
  const s=room.setup;
  const offline=ws.offline;
  modal('pause',s.practice?'方塔试枪':MODES[s.mode]+'　'+setupLine(s),
    (s.practice?'<p>三个标靶，每个 100 生命。蓝靶有护甲，击落 4 秒后复位。可在武器库换枪。</p>':'')+
    (offline?'':row('房间码　<em>'+room.code+'</em>',btn('copy','复制邀请'))+invitation())+
    '<div class="panelActions">'+btn('settings','设置')+btn('guide','作战指南')+(offline?'':btn('chat','发消息'))+(s.mode!=='survival'?btn('arsenal','武器库'):'')+'</div>'+
    '<p style="margin-top:14px">'+(offline?'本机对局已暂停。':s.rules==='1.2'?'联机对局仍在进行。':'旧版房间沿用原有地图和伤害。联机对局仍在进行。')+'</p>'+
    actions(btn('leave','离开对局'),btn('close','继续作战','gold')));
}
function result(f){
  playState='done';game?.block(true);
  const team=room.setup.mode==='control',p=f.players.find(t=>t.id===me)||{},winner=f.done.winner;
  const won=team?winner===roster(me)?.team:winner===me;
  const title=team?(winner===0?'平局':won?'作战胜利':'作战失利'):won?'最后的幸存者':p.place?'本局排名  #'+p.place:'本局结束';
  const score=team?f.scores.join('  :  '):winner?esc(roster(winner)?.name||'玩家')+' 胜出':'本局结束';
  const stats=[['淘汰',p.kills??0],['伤害',f.me?.damage??0],team?['救援',p.helps??0]:['最远命中',(f.me?.longest||0)+' m'],['用时',Math.floor(f.t/60)+'分'+Math.floor(f.t%60)+'秒']];
  const summary='<div class="resultSummary"><strong>'+score+'</strong>'+stats.map(([key,value])=>'<div><small>'+key+'</small><b>'+value+'</b></div>').join('')+'</div>';
  const next=host()?(ws.offline?'':btn('regroup','重新集结'))+btn('start','再来一局','gold'):
    '<span class="resultHint">等待房主开始下一局</span>';
  const table='<div class="resultList" tabindex="0" aria-label="本局战绩">'+
    (f.done.reason==='walkover'?'<p>其他对手已离开，本局提前结束。</p>':'')+(f.me?.recap&&GUNS[f.me.recap.g]?'<p>最后交火　'+GUNS[f.me.recap.g].title+' · '+(+f.me.recap.d)+' m · 命中 '+(+f.me.recap.hits)+' 次 · 护甲抵消 '+(+f.me.recap.blocked)+(f.me.recap.head?' · 爆头':'')+'</p>':'')+game.scoreboard(f)+'</div>';
  modal('result',title,summary+table+actions(btn('leave','返回大厅',host()?'dark':'gold'),next),true,true);
  $('#panelHead').insertAdjacentHTML('beforeend','<button type="button" class="exitResult" data-a="leave">'+icon('exit',18)+'返回大厅</button>');
  bridge.report('result',room.setup.mode+' / '+f.players.length);
}
function showLobby(){
  game?.stop();resetDialog();$('#stage').hidden=true;$('#loader').hidden=true;$('#lobby').hidden=false;document.body.classList.remove('playing');
  playState='home';display();
}
function home(){
  ++loadId;entering=false;room=null;token=null;me=null;pendingFrame=null;retryPlay=null;
  showLobby();joinCode='';switchLocal();
}
function leave(){try{send({type:'leave'})}finally{home()}}
function copy(){
  if(ws.offline||!room)return;
  bridge.copy((publicLobby?publicOrigin:'http://'+address)+'/?room='+room.code);
  notice('邀请链接已复制　房间码 '+room.code);
}
function enter(kind,practice=false){
  if(kind==='quick'&&!ws?.offline)switchLocal();
  if(!online||ws.readyState!==1){notice('正在连接对局服务器，请稍后重试');return}
  if(entering)return;
  if(kind==='join'&&joinCode.trim().length!==6){notice('请输入 6 位房间码');return}
  const s=practice?{...prefs,mode:'explore',practice:true,gun:2,fill:false}:kind==='create'?form:{...prefs,fill:true};
  entering=true;send({type:'enter',kind,...s,code:joinCode});
  setTimeout(()=>entering=false,3500);
}
async function start(msg,retry=false){
  const id=++loadId;
  retryPlay=null;
  let phase='地图';
  ws.setPaused?.(false);
  bridge.report('loading',room.setup.mode);
  playState='loading';entering=false;if(!retry)pendingFrame=null;
  resetDialog();$('#loader').hidden=false;
  function progress(f,s){phase=s;$('#loader i').style.width=f*100+'%';$('#loadMsg').textContent=s}
  progress(.12,'读取校园地图');
  try{
    phase='初始化画面';
    if(!loadPromise)loadPromise=import('./game.js')
      .then(mod=>mod.createGame({data:campusData,opts,send,notice,progress,pause,leave,audio,report:bridge.report}))
      .catch(error=>{loadPromise=null;throw error});
    const loaded=await loadPromise;
    if(id!==loadId)return;
    game=loaded;phase='准备玩家';
    $('#stage').hidden=false;
    game.confirmedLive=false;
    await game.start(room,me,msg,progress);
    if(id!==loadId)return;
    $('#lobby').hidden=true;$('#loader').hidden=true;document.body.classList.add('playing');
    playState='play';game.resume(false);
    bridge.report('entered',room.setup.mode+' / '+(ws.backend||'lan'));
    if(pendingFrame){const first=pendingFrame;pendingFrame=null;frame(first)}
  }catch(err){
    if(id!==loadId||!room)return;
    bridge.report('loadFailed',[room.setup.mode,phase,err?.message||'错误'].join(' / '));
    console.error(err);
    game?.stop();ws.setPaused?.(true);
    playState='loading';retryPlay=msg;
    $('#loader').hidden=true;$('#stage').hidden=true;$('#lobby').hidden=false;
    modal('loaderror','校园加载中断','<p>'+esc(phase)+'时遇到问题。'+
      (ws.offline?'对局已暂停。':'已保留房间连接，联机对局会继续进行。')+'</p>'+
      actions(btn('leave','返回大厅'),btn('retryPlay','重新进入','gold')),false,true);
  }
}
function frame(f){
  if(playState==='loading'){
    if(retryPlay){pendingFrame=f;return}
    if(pendingFrame&&!pendingFrame.done)f.events=[...pendingFrame.events.filter(e=>e.type==='loot'||e.type==='drop'),...f.events];
    pendingFrame=f;return;
  }
  if(playState!=='play'||!room)return;
  game.frame(f);
  if(!game.confirmedLive&&f.t>=.5){
    game.confirmedLive=true;
    bridge.report('live',[room.setup.mode,ws.backend||'lan',f.players.length,f.t].join(' / '));
  }
  if(f.done)result(f);
}
function detach(leaving=true){
  clearTimeout(reconnectTimer);clearTimeout(connecting);
  const old=ws;ws=null;online=false;old?.close(leaving);
}
function switchLocal(){
  entering=false;detach();intent=null;token=null;again=0;deadline=0;
  attach(openOffline());
}
function beginRoom(kind){
  entering=false;
  if(kind==='join'&&!/^[A-F0-9]{6}$/.test(joinCode)){rooms('请填写 6 位房间码。');return}
  intent=kind;again=0;deadline=0;token=null;currentPing=0;
  if(kind==='create')joinCode='';
  if(publicLobby)modal('connecting','正在连接公网','<p>正在连接 suda.halili.win…</p>'+actions(btn('close','取消连接')));
  else modal('connecting','正在连接 Mac','<p>'+esc(address)+'</p><p>首次连接，请允许「本地网络」访问。</p>'+actions(btn('close','取消连接')));
  connect();
}
function connectionFailed(reason){
  // Only retry before the hello: no enter has been sent and there is no seat yet.
  if(publicLobby&&intent&&!token&&!room&&again===0&&dialog==='connecting'){
    again++;
    notice('正在重试公网连接…',1500);
    reconnectTimer=setTimeout(connect,650);return;
  }
  if(token&&room){
    if(!deadline)deadline=performance.now()+24000;
    if(performance.now()<deadline){
      game?.block(true);notice((publicLobby?'公网':'局域网')+'连接中断，正在重新连接…',2500);
      reconnectTimer=setTimeout(connect,Math.min(3000,500*++again));return;
    }
    home();notice('未能恢复房间，请重新加入。',3700);return;
  }
  switchLocal();rooms(reason||(publicLobby?'无法连接公网，请检查互联网连接。':'无法连接。请确认地址、同一 Wi-Fi 和本地网络权限。'));
}
function connect(){
  detach(false);
  const target=token?room.code:intent==='create'?'new':joinCode;
  const next=publicLobby?openPublic(target):openLAN(address);
  attach(next);
  connecting=setTimeout(()=>{
    if(ws!==next)return;
    next.close(false);online=false;connectionFailed(publicLobby?'公网连接超时，请稍后重试。':'等待超时，请确认 Mac 已启动局域网服务。');
  },token?4500:13000);
}
function attach(sock){
  ws=sock;network();
  sock.onmessage=event=>{
    if(sock!==ws)return;
    lastPacket=performance.now();
    const m=JSON.parse(event.data);
    switch(m.type){
      case 'address':break;
      case 'hello':{
        online=true;network();
        if(sock.offline)break;
        if(!publicLobby)save('host',address);
        if(token)send({type:'resume',token});
        else if(intent){const kind=intent;intent=null;enter(kind)}
        send({type:'ping',now:performance.now()});break;
      }
      case 'identity':me=m.id;token=m.token||null;entering=false;break;
      case 'expired':home();notice('上次对局已结束');break;
      case 'room':{
        if(!sock.offline&&!/^[0-9A-F]{6}$/.test(m.code)){home();notice('服务器返回的房间码无效。');return}
        clearTimeout(connecting);deadline=0;again=0;
        const changed=room?.host!==m.host;
        room=m;room.offline=!!ws.offline;if(!room.started){
          if(playState!=='home'){++loadId;pendingFrame=null;retryPlay=null;showLobby()}
          waiting();
        }else game?.updateRoom(room);
        if(changed&&playState==='done'&&game?.f?.done)result(game.f);break;
      }
      case 'play':start(m);break;
      case 'frame':frame(m);break;
      case 'pong':currentPing=Math.round(performance.now()-m.now);network();game?.ping(currentPing);break;
      case 'error':entering=false;if(!sock.offline&&!room){switchLocal();rooms(m.message)}else notice(m.message);break;
      case 'chat':game?.chat(m);break;
    }
  };
  sock.onclose=e=>{
    if(sock!==ws||sock.offline)return;
    clearTimeout(connecting);online=false;entering=false;network();
    if(e.code===4001){home();notice('已在其他设备恢复对局',4000);return}
    connectionFailed(e.reason);
  };
}
setInterval(()=>{
  if(!online||ws.offline)return;
  const now=performance.now();
  if(token&&room&&now-lastPacket>11500){
    ws.close(false);online=false;network();connectionFailed();return;
  }
  send({type:'ping',now});
},3000);
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-a]');if(!b||b.disabled)return;
  const a=b.dataset.a,v=b.dataset.v;
  if(a==='leave'){leave();return}
  audio.wake();audio.ui(a==='quick'||a==='start');
  switch(a){
    case 'sound':opts.audio=!opts.audio;sound();break;
    case 'settings':settings();break;
    case 'full':(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())?.catch(()=>notice('当前窗口不支持全屏'));break;
    case 'home':case 'close':close();break;
    case 'pause':pause();break;
    case 'chat':resetDialog();game.resume(false);game.controls.chat();break;
    case 'map':game?.toggleMap();break;
    case 'nickname':nickname();break;
    case 'saveName':{
      const n=$('#newName').value.trim().replace(/[<>]/g,'');
      if(!n){notice('请输入作战代号');break}
      prefs.name=n;persist();display();resetDialog();break;
    }
    case 'guide':guide();break;
    case 'arsenal':previewGun=room?.setup.practice?game.self.gun:prefs.gun;distanceTest=10;arsenal();break;
    case 'sidearm':if(playState==='play')game.act('slot',1);close();break;
    case 'gun':previewGun=+v;arsenal();break;
    case 'equip':
      if(previewGun===5)break;
      if(!room?.setup.practice){prefs.gun=previewGun;persist()}
      if(playState==='play')send({type:'do',cmd:'loadout',value:previewGun});
      close();break;
    case 'practice':resetDialog();bridge.vibrate();enter('quick',true);break;
    case 'rooms':case 'public':publicLobby=a==='public';joinCode='';rooms();break;
    case 'backRooms':rooms();break;
    case 'scan':bridge.scan();break;
    case 'create':if(!publicLobby&&!readAddress())break;form={...prefs,fill:true};modes(true);break;
    case 'modes':form={...prefs,fill:true};modes(a==='create');break;
    case 'choose':form.mode=v;modes(dialog==='create');break;
    case 'choice':form[b.dataset.k]=b.dataset.k==='size'?Number(v):b.dataset.k==='fill'?v==='true':v;modes(dialog==='create');break;
    case 'applyMode':Object.assign(prefs,{mode:form.mode,size:form.size,difficulty:form.difficulty});persist();display();resetDialog();break;
    case 'quick':bridge.vibrate();enter('quick');break;
    case 'submitCreate':beginRoom('create');break;
    case 'join':if(readAddress())beginRoom('join');break;
    case 'start':send({type:'start'});break;
    case 'regroup':send({type:'regroup'});break;
    case 'copy':copy();break;
    case 'retryPlay':if(retryPlay&&room)start(retryPlay,true);break;
  }
});
$('#layer').addEventListener('click',e=>{if(e.target===$('#layer')&&!['result','waiting'].includes(dialog))close()});
window.addEventListener('keydown',e=>{
  if(e.isComposing||e.repeat)return;
  if(e.code==='Escape'&&dialog){e.stopImmediatePropagation();close();return}
  if(e.code==='Enter'&&dialog==='nickname')$('[data-a="saveName"]').click();
  if(e.code==='Enter'&&dialog==='rooms')$('[data-a="join"]').click();
  if(e.code==='Enter'&&!dialog&&playState==='home'&&!e.target.closest('button'))$('#quick').click();
},true);
for(let i=0;i<25;i++){
  const p=document.createElement('i');p.style.cssText='left:'+Math.random()*90+'%;bottom:'+Math.random()*60+'%;animation-delay:-'+Math.random()*10+'s;animation-duration:'+(6+Math.random()*9)+'s';
  $('#embers').append(p);
}
icons();sound();display();persist();switchLocal();
bridge.report('lobby');
bridge.onInactive=()=>{
  if(ws?.offline&&playState==='play'&&!dialog)pause();
  else if(playState==='play')game?.block(true);
};
bridge.onActive=()=>{
  if(playState==='play'&&!dialog&&online)game?.resume(false);
  if(!online&&token&&room)connect();
};


// Return false only when Android should put the lobby in the background.
window.clockBack=()=>{
  if(playState==='done'||dialog==='loaderror'){leave();return true}
  if(dialog){close();return true}
  if(playState==='loading'){leave();return true}
  if(playState!=='play')return false;
  if(game?.controls.chatting)game.controls.endChat(false);
  else if(game?.controls.opened)game.controls.hideMap();
  else if(!$('#scores').hidden)$('#scores').hidden=true;
  else pause();
  return true;
};
