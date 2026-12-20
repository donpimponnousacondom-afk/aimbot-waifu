import './style.css'
import {leaderboard} from './online.js'
import {makeCoach} from './reactions.js'
import {timingsFor} from './partner.js'
import {cast,modes,clamp,smooth} from './data'
import {fillIcons,icon} from './icons'
import {viewport} from './world'
import {makeSound} from './sound'
import {playfield} from './play'
const $=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)],fmt=x=>x.toLocaleString('en-US')
const audio=makeSound(), panel=$('#panel'),dialog=$('#modal'), startBtn=$('[data-action=start]')
let settings={music:false,muted:false,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches,sens:1,input:'auto',mode:1,id:0,best:[null,null,null]}
try{Object.assign(settings,JSON.parse(localStorage.getItem('aimpop.v1')))}catch{}
const save=()=>{try{localStorage.setItem('aimpop.v1',JSON.stringify(settings))}catch{}}
let state='menu', modal='', world, play,ready=false, time=0,now=performance.now(),dragging=false,customQuip=0, toastTimer
const online=leaderboard(settings,save,()=>state==='menu')
function toast(msg){
 const el=$('#toast');el.textContent=msg;el.classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('on'),2600)
}
const coaches=cast.map((_,i)=>makeCoach(i))
const respond=event=>coaches[settings.id]({...event,mode:settings.mode})
const say=(n,v=0)=>audio.play(n,settings.id,v)
$('#partners').innerHTML=cast.map((c,i)=>`<button data-action="pick" data-val="${i}" aria-label="${c.name}, ${c.type}" class="card" style="--swatch:${c.paper}"><canvas width="218" height="218" aria-hidden="true"></canvas><i data-icon="check"></i><span class="caption">${c.name}</span></button>`).join('')
$('#difficulties').innerHTML=modes.map((m,i)=>`<button data-action="diff" data-val="${i}" title="${m.tip}" class="mode"><span class="pips" aria-hidden="true">${[0,1,2].map(n=>'<u class="'+(n>i?'empty':'')+'"></u>').join('')}</span>${m.name}</button>`).join('')
fillIcons()
function setSound(){
 audio.mute(settings.muted);audio.music(settings.music)
 let btn=$('[data-action=sound]');btn.innerHTML=icon(settings.muted?'mute':'vol');btn.title=settings.muted?'Turn sound on':'Mute sound';btn.setAttribute('aria-label',btn.title)
}
setSound()
function selectMode(i){
 settings.mode=i;save();online.refresh()
 $$('.mode').forEach((el,j)=>el.setAttribute('aria-pressed',j===i))
 $('#best').innerHTML='Personal best <b>'+(settings.best[i]?fmt(settings.best[i].score):'—')+'</b>'
}
function speech(text){
 $('#quip').textContent=text
 if(!settings.reduce)$('#quip').animate([{scale:'.84',opacity:0},{scale:'1.045'},{scale:'1',opacity:1}],{duration:270})
}
let requestNumber=0
async function select(i,first=false){
 let req=++requestNumber
 i=Number.isInteger(i)?((i%cast.length)+cast.length)%cast.length:0
 settings.id=i;save()
 const c=cast[i]
 const signature=c.intro==='fluff'||c.intro==='mask'
 $('#openViewer').href='/viewer/?id='+i+(signature?'&pose='+c.intro:'')
 $('#openViewer').setAttribute('aria-label','Open 3D Viewer with '+c.name)
 $$('.card').forEach((el,j)=>el.setAttribute('aria-pressed',j===i))
 document.body.style.setProperty('--tint',c.paper);document.body.style.setProperty('--accent',c.tone)
 $('#partnerName').textContent=c.name;$('#trait').textContent=c.type;$('#stage').title='Drag to turn • Click to interact'
 speech(c.quip);customQuip=0
 ready=false;startBtn.disabled=true
 try{
  if(!await world.select(i)||req!==requestNumber)return
  document.body.classList.add('ready')
  ready=true;startBtn.disabled=false
  if(!first)say(signature?c.intro:'wave')
  if(!first||signature)world.react(c.intro)
 }catch(err){console.error(err);toast('Couldn’t load '+c.name+'. Select her to retry.')}
}
function modalOpen(type,html,closable=true){
 modal=type;panel.innerHTML=(closable?'<button data-action="close" class="close" aria-label="Close">'+icon('close')+'</button>':'')+html
 if(!dialog.open)dialog.showModal()
}
function close(){
 if(modal==='pause'||modal==='results')return
 dialog.close();modal=''
}
function hideDialog(){dialog.close();modal=''}
function settingsModal(){
 modalOpen('settings',`<h2>Settings</h2>
  <label class="line">Aim mode<select id="aimstyle"><option value="auto">Auto</option><option value="cursor">Cursor / tap</option><option value="lock">Mouse look</option></select></label>
  <label class="line">Sensitivity<input id="sens" type="range" min="0.2" max="3" step=".05" value="${settings.sens}"><output id="sensLabel">${settings.sens.toFixed(2)}</output></label>
  ${[['music','Music','Original arcade loop'],['muted','Mute all','Sound effects and music'],['reduce','Reduced motion','Softens impacts and camera movement']].map(([key,l,d])=>`<label class="line"><span>${l}<small>${d}</small></span><input type="checkbox" data-setting="${key}" ${settings[key]?'checked':''}></label>`).join('')}
  <button class="bigbtn" data-action="close">Done</button>`)
 $('#aimstyle').value=settings.input
 panel.oninput=e=>{
  let el=e.target
  if(el.dataset.setting){settings[el.dataset.setting]=el.checked;setSound()}
  if(el.id==='sens'){settings.sens=+el.value;$('#sensLabel').textContent=settings.sens.toFixed(2)}
  if(el.id==='aimstyle')settings.input=el.value
  save()
 }
}
function how(){
 modalOpen('help',`<h2>How to play</h2><p>Hit as many targets as you can in <b>30 seconds</b>. Click to fire. On touchscreens, tap the targets directly.</p>
 <p>Move the mouse to look around. <b>Hold right-click</b> to aim down sights and left-click to fire. Press Esc or P to pause.</p>
 <p>For a fixed view with direct clicking, choose <b>Cursor / tap</b> in Settings.</p>
 <p>Get 100 points per hit, up to 50 for speed, 50 for a bullseye and up to 100 for a streak. A missed shot or an expired target breaks your streak.</p>
 <p>Pick a public name in <b>Top 3</b>. Online rounds use server checks to rank your best score for each difficulty. Offline rounds stay on this device.</p>
 <p><b>${cast[settings.id].name}</b> • ${cast[settings.id].gift}</p><button class="bigbtn" data-action="close">Got it</button>`)
}
function records(){
 modalOpen('records','<h2>Records</h2><p>Personal bests on this device</p>'+modes.map((d,i)=>{
 const b=settings.best[i];return `<div class="line"><span>${d.name}<small>${b?cast[b.id].name+' · '+b.acc+'% accuracy · '+b.combo+' streak':d.tip}</small></span><b>${b?fmt(b.score):'—'}</b></div>`
 }).join('')+'<button class="bigbtn" data-action="close">Done</button>')
}
function setState(s){
 state=s;document.body.dataset.screen=s;$('#hud').hidden=s==='menu';$('#menu').hidden=s!=='menu'
}
function start(resuming=false,touch){
 if(!ready)return
 hideDialog()
 setState('running')
 if(!resuming)online.start()
 world.resize();play.begin(resuming,touch)
}
function home(){
 hideDialog();setState('menu');play.stop();world.reset();world.resize();world.react(cast[settings.id].intro);selectMode(settings.mode)
}
function pause(){
 if(state!=='running')return
 setState('paused');play.stop()
 modalOpen('pause',`<h2>Paused</h2><p>${cast[settings.id].name} is waiting. ${modes[settings.mode].name} · ${play.remaining()}s left</p>
  <button data-action="resume" class="bigbtn">${icon('play')} Resume</button><div class="row"><button data-action="start" class="minor">Restart</button><button data-action="home" class="minor">Loadout</button></div>`,false)
}
let shareString=''
function finish(r,proof){
 setState('results');play.stop()
 const {id,mode}=settings,c=cast[id],b=settings.best[mode],record=r.score>0&&(!b||r.score>b.score)
 if(record){settings.best[mode]={...r,id};save()}
 say(record?'record':'end')
 const cue=respond({event:r.acc>=70&&r.hits>=6?'win':'lose',stats:r})
 const comment=cue.text
 const extra=id===0&&r.slaps?' · '+r.slaps+' slap'+(r.slaps>1?'s':''):''
 shareString=`AIMPOP! I scored ${fmt(r.score)} with ${c.name} on ${modes[mode].name}. ${r.acc}% accuracy · ${r.combo} streak${extra}. Beat that! ${location.origin}`
 modalOpen('results',`<h2>${record?'New record!':'Time’s up!'}</h2><div class="result">${fmt(r.score)} <small>PTS</small></div>
 <div class="metrics">${[[r.acc+'%','Accuracy'],[r.combo,'Best streak'],[r.hits,'Hits'],[r.bulls,'Bullseyes']].map(([n,label])=>`<div><b>${n}</b><small>${label}</small></div>`).join('')}</div>
 <div class="verdict"><canvas id="verdictFace" width="172" height="172" aria-hidden="true"></canvas><p><b>${c.name}</b> “${comment}”<small>${modes[mode].name} · ${r.misses} missed · ${r.expired} expired${extra}</small></p></div>
 <div id="confirmation" role="status"><b>Checking score…</b><code></code></div>
 <button data-action="start" class="bigbtn">${icon('retry')} Again</button><div class="row"><button data-action="home" class="minor">Loadout</button><button data-action="share" class="minor">${icon('share')} Copy score</button></div>`,false)
 const receipt=$('#confirmation')
 online.finish(proof,receipt).then(result=>{
   if(result&&receipt===$('#confirmation'))shareString+=' · Verified '+result.receipt
 })
 world.react(cue.pose,cue.intensity);world.verdict($('#verdictFace'),time)
}
async function share(el){
 try{await navigator.clipboard.writeText(shareString);el.textContent='Copied!'}catch{
  const area=document.createElement('textarea');area.value=shareString;area.readOnly=true;area.style.cssText='width:100%;height:72px;margin-top:12px';panel.append(area);area.select();el.textContent=document.execCommand('copy')?'Copied!':'Select score'
 }
}
const actions={
 pick:v=>v===settings.id&&ready?tease():select(v),diff:selectMode,prev:()=>select(settings.id-1),next:()=>select(settings.id+1),records,help:how,settings:settingsModal,
 sound:()=>{settings.muted=!settings.muted;save();setSound()},
 full:async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('Fullscreen is unavailable in this browser.')}},
 pause,close,home,start:(_,e)=>start(false,e.pointerType?e.pointerType==='touch':undefined),resume:(_,e)=>start(true,e.pointerType?e.pointerType==='touch':undefined),share:(_,e,btn)=>share(btn)
}
if(!document.fullscreenEnabled)$('[data-action=full]').hidden=true
document.addEventListener('pointerover',e=>{if(e.pointerType==='mouse'&&e.target.closest('button')&&state!=='running')say('hover')})
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-action]')
 if(!b||b.disabled)return
 audio.unlock();const key=b.dataset.action;if(!['start','resume','pause'].includes(key))say('select')
 actions[key]?.(Number(b.dataset.val),e,b)
})
dialog.addEventListener('cancel',e=>{e.preventDefault();close()})
dialog.addEventListener('click',e=>{if(e.target===dialog)close()})
document.addEventListener('keydown',e=>{
 if(e.repeat)return
 if(state==='running'&&['Escape','KeyP'].includes(e.code)){pause();return}
 if(state==='paused'&&e.code==='KeyP'){start(true);return}
 if(dialog.open||state!=='menu')return
 if(e.code==='ArrowLeft'||e.code==='ArrowRight')select(settings.id+(e.code==='ArrowLeft'?-1:1))
 if(e.code==='Enter'&&e.target===document.body){audio.unlock();start()}
})
const stage=$('#stage')
let dragX,delta
function tease(){
 if(!ready)return
 audio.unlock()
 const cue=respond({event:'tease'})
 world.react(cue.pose,cue.intensity);say(cue.sound)
 speech(cue.text);customQuip=time+Math.max(1.85,timingsFor(settings.id)[cue.pose])
}
stage.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tease()}}
stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);dragX=e.clientX;delta=0;dragging=true}
window.addEventListener('pointermove',e=>{
 if(state!=='menu')return
 world?.setMouse(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
 if(dragging){let dx=e.clientX-dragX;world?.turn(dx*.011);dragX=e.clientX;delta+=Math.abs(dx)}
})
stage.onlostpointercapture=()=>{dragging=false;world?.release()}
stage.onpointerup=()=>{if(dragging&&delta<6)tease();dragging=false;world?.release()}
function frame(ms){
 const dt=Math.max(0,(ms-now)/1000);now=ms;time+=Math.min(.08,dt)
 if(state==='menu'){
   if(customQuip&&time>customQuip){speech(cast[settings.id].quip);customQuip=0}
   world.menu(time,Math.min(dt,.1))
 }else if(state==='running')play.update(time,dt)
 requestAnimationFrame(frame)
}
async function init(){
 selectMode(settings.mode)
 try{
  world=viewport(say)
  play=playfield({world,settings,say,respond,pause,finish,getSeed:online.getSeed,checkpoint:online.checkpoint,isRunning:()=>state==='running'})
  requestAnimationFrame(frame)
  await select(settings.id,true)
  Promise.allSettled(cast.map((_,i)=>world.get(i))).then(()=>world.warm())
  await document.fonts.ready;world.resize()
 }catch(err){console.error(err);modalOpen('error','<h2>Unable to load the range</h2><p>Check your connection and reload the page to try again.</p>',false)}
}
init()
