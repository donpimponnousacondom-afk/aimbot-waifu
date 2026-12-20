import './viewer.css'
import {cast} from '../src/data.js'
import {durations,timingsFor} from '../src/partner.js'
import {linesForPose} from '../src/reactions.js'
import {icon,fillIcons} from '../src/icons.js'
import {makeSound} from '../src/sound.js'
import {glyph} from './glyphs.js'
import {makeStage} from './stage.js'

const $=selector=>document.querySelector(selector)
const pressed=(button,on)=>button.setAttribute('aria-pressed',String(on))
const poses={
  mask:'Fox mask',lucky:'Lucky paw',
  fluff:'Foxtail',brag:'Ta-da!',
  wave:'Wave',shy:'Blush',laugh:'Laugh',
  palm:'Facepalm',angry:'Angry',slap:'Slap',
  think:'Think',panic:'Panic',inspect:'Inspect',
  pout:'Pout',smug:'Smug',proud:'Proud',
  cheer:'Cheer',rally:'Rally',salute:'Salute',
  wince:'Wince',hit:'Hit',miss:'Miss',
  rage:'Rage',win:'Win',lose:'Lose'
}
let keys,timings
const fallback={
  shy:'You saw that?',laugh:'Pffft!',palm:'I can’t look.',angry:'Hey!',slap:'Think fast!',
  think:'Hmm…',panic:'Wait, WAIT!',inspect:'Let’s see…',pout:'No fair!',smug:'Called it.',
  proud:'That’s my rookie!',cheer:'You got this!',rally:'One more!',salute:'Ready!',
  wince:'Ouch!',rage:'AAARGH!',win:'We did it!',lose:'Best of three?'
}

fillIcons()
const line=d=>'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>'
$('#spin').innerHTML=line('M9 10 5 6l4-4M5 6h7c6 0 10 3 10 6s-4 6-10 6S2 15 2 12m13 2 4 4-4 4')
$('#plus').innerHTML=line('M5 12h14M12 5v14')
$('#minus').innerHTML=line('M5 12h14')
$('#reset').innerHTML=icon('retry')
$('.hint').insertAdjacentHTML('afterbegin',line('M1 12h22m-4-4 4 4-4 4M5 8l-4 4 4 4M12 3v18m-3-15 3-3 3 3m-6 12 3 3 3-3'))
$('#loop').insertAdjacentHTML('afterbegin',line('M3 11V9a3 3 0 0 1 3-3h14m-3-3 3 3-3 3m4 4v2a3 3 0 0 1-3 3H4m3 3-3-3 3-3'))
$('#random').insertAdjacentHTML('afterbegin',line('M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1 4-3m5-6c1-2 2-3 4-3h3m-3-3 3 3-3 3'))
$('#link').insertAdjacentHTML('afterbegin',line('m10 13 4-4m-3-2 3-3a4.25 4.25 0 0 1 6 6l-3 3m-4 4-3 3a4.25 4.25 0 1 1-6-6l3-3'))
$('#sound').innerHTML=icon('mute')

const cards=cast.map(({name,paper},i)=>{
  const button=document.createElement('button')
  button.className='portrait'
  button.dataset.coach=i
  button.style.setProperty('--color',paper)
  button.innerHTML='<canvas aria-hidden="true" width="218" height="218"></canvas><span>'+name+'</span>'+icon('check')
  button.onclick=()=>choose(i)
  $('#roster').append(button)
  return button
})
const buttons=Object.keys(poses).map(key=>{
  const button=document.createElement('button')
  button.dataset.pose=key
  button.classList.toggle('signature',!Object.hasOwn(durations,key))
  button.innerHTML=glyph(key)+poses[key]
  button.onclick=()=>play(key)
  return button
})

const stage=$('#stage'),loader=$('#loader'),quote=$('#quote'),audio=makeSound()
const view=makeStage(stage,$('#model'),cards.map(b=>b.querySelector('canvas')),
  (key,pan)=>{if(sound)audio.play(key,id,pan)})
const url=new URL(location.href)
const requested=Number(url.searchParams.get('id'))
const requestedPose=url.searchParams.get('pose')
let pose=Object.hasOwn(poses,requestedPose)?requestedPose:'wave'
let id,version=0,ready=false,age=0,loop=false,sound=false
const visits=new Map()
function say(){
  const profile=cast[id]
  const choices=linesForPose(id,pose)
  if(pose==='wave')choices.unshift(profile.quip)
  if(!choices.length)choices.push(...(profile[pose]||[fallback[pose]]))
  const key=id+pose, index=visits.get(key)||0
  quote.textContent=choices[index%choices.length]
  visits.set(key,index+1)
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    quote.animate([{scale:'.84',opacity:.1},{scale:'1.06',offset:.65},{scale:'1',opacity:1}],{duration:187})
  }
}
function play(key){
  pose=key
  buttons.forEach(b=>pressed(b,b.dataset.pose===key))
  $('#replay').innerHTML=icon('retry')+'Replay '+poses[key]
  url.searchParams.set('id',id)
  url.searchParams.set('pose',key)
  if(location.href!==url.href)history.replaceState(null,'',url)
  if(!ready)return
  age=0
  view.react(key)
  say()
  if(sound)audio.play(({palm:'facepalm',slap:'angry'})[key]||key,id)
}
async function choose(i){
  const selection=++version
  ready=false
  stage.dataset.ready='false'
  id=i
  const p=cast[i]
  timings=timingsFor(id)
  keys=Object.keys(timings)
  if(!Object.hasOwn(timings,pose))pose='wave'
  $('#poses').replaceChildren(...buttons.filter(b=>Object.hasOwn(timings,b.dataset.pose)))
  cards.forEach((card,j)=>pressed(card,i===j))
  for(const [key,value] of Object.entries({tone:p.tone,tint:p.paper,shade:p.shade})){
    document.documentElement.style.setProperty('--'+key,value)
  }
  $('#name').textContent=p.name
  document.title=p.name+' · AIMPOP! Character Viewer'
  $('#trait').innerHTML=glyph(p.intro)+p.type
  quote.textContent=''
  loader.textContent='Loading '+p.name+'…'
  loader.hidden=false
  play(pose)
  try{
    if(!await view.select(i)||selection!==version)return
    ready=true
    stage.dataset.ready='true'
    loader.hidden=true
    play(pose)
  }catch(error){
    if(selection!==version)return
    console.error(error)
    loader.innerHTML='Couldn’t load '+p.name+'. <button>Retry</button>'
    loader.querySelector('button').onclick=()=>choose(i)
  }
}
$('#random').onclick=()=>play(keys[(keys.indexOf(pose)+1+Math.floor(Math.random()*(keys.length-1)))%keys.length])
$('#replay').onclick=()=>play(pose)
$('#loop').onclick=()=>{
  loop=!loop
  pressed($('#loop'),loop)
  if(loop&&age>=timings[pose])play(pose)
}
$('#sound').onclick=()=>{
  sound=!sound
  if(sound)audio.unlock()
  audio.mute(!sound)
  pressed($('#sound'),sound)
  $('#sound').innerHTML=icon(sound?'vol':'mute')
  $('#sound').title=sound?'Turn sound off':'Turn sound on'
  if(sound)play(pose)
}
let toastTimer
$('#link').onclick=async()=>{
  const toast=$('#toast')
  clearTimeout(toastTimer)
  let copied=false
  try{
    await navigator.clipboard.writeText(url.href)
    copied=true
  }catch{/* The browser may block clipboard access inside an iframe. */}
  toast.textContent=copied?'Link copied!':url.href
  toast.hidden=false
  toastTimer=setTimeout(()=>toast.hidden=true,copied?1800:8000)
}

let last=performance.now(),time=0
function frame(now){
  const dt=Math.max(0,Math.min(.06,(now-last)/1000))
  last=now
  time+=dt
  if(ready){
    if(sound&&pose==='slap'){
      if(age<.56&&age+dt>=.56)audio.play('slap',id)
      if(age<.99&&age+dt>=.99)audio.play('backhand',id)
    }
    age+=dt
    if(loop&&age>=timings[pose]+.45)play(pose)
  }
  view.draw(time,dt)
  requestAnimationFrame(frame)
}
choose(Number.isInteger(requested)&&cast[requested]?requested:0)
requestAnimationFrame(frame)
