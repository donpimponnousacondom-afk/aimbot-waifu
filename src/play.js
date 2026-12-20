import * as T from 'three'
import {cameraRig as rig} from './framing.js'
import {clamp,smooth,mix} from './data'
import {SPAWN,SHOT,EXPIRE,RESIZE,difficulties,viewEvent,cameraView,targetSequence,sampleTarget,shotDistance,pointsFor} from '../shared/round.js'
const $=q=>document.querySelector(q),PI=Math.PI,V=(...a)=>new T.Vector3(...a)
const sp=(el,x,y)=>{el.style.left=x+'px';el.style.top=y+'px'}
const format=n=>n.toLocaleString('en-US')
function targetKit(scene) {
 const target=new T.Group(),pieces=[],burst=new T.Group()
 scene.add(target,burst)
 const unlit=color=>new T.MeshBasicMaterial({color})
 function add(parent,geo,color,z){
   const obj=new T.Mesh(geo,unlit(color))
   obj.position.z=z
   parent.add(obj)
   return obj
 }
 const ring=(r,R,c,z)=>add(target,new T.RingGeometry(r,R,64),c,z)
 const ink=0x291e3f,red=0xff174b
 ring(0,1.02,ink,-.02);ring(.02,.94,0x990c41,0);ring(.02,.89,red,.02)
 ring(.53,.69,0xfffcf6,.028);ring(0,.29,0xfff9ee,.032);ring(0,.176,red,.035)
 const arc=add(target,new T.RingGeometry(1.075,1.155,80,1,PI/2),0xfff9d5,0)
 const box=new T.BoxGeometry(.13,.25,.10)
 for(let i=0;i<18;i++){
  const shard=add(burst,box,[0xffb21c,0xffffff,red,0x2b2541][i%4],0)
  pieces.push(shard)
 }
 const ripple=add(burst,new T.RingGeometry(.942,1,44),0xffef99,0)
 let age=2
 target.visible=burst.visible=false
 return {target,breakApart(r){
  age=0;target.visible=false
  burst.position.copy(target.position);burst.rotation.copy(target.rotation);burst.scale.setScalar(r);burst.visible=true
 },update(dt,fraction){
   arc.geometry.setDrawRange(0,Math.ceil(80*clamp(1-fraction))*6)
   arc.material.color.set(fraction>.76?0xffcc00:0xffffff)
   age+=dt
   if(age>.39){burst.visible=false;return}
   const n=age/.39
   ripple.scale.setScalar(1+2*n);ripple.visible=n<.49
   pieces.forEach((s,i)=>{
     let a=i*2.4,d=(.5+n*(2+i%4))
     s.position.set(Math.cos(a)*d,Math.sin(a)*d-n*n*1.35,.15+i%3*n)
     s.rotation.set(a,n*9,a+n*11);s.scale.setScalar((1-n)*1.6)
   })
 }}
}
export function playfield({world,settings,say,respond,pause,finish,isRunning,getSeed,checkpoint}){
 const cam=world.gameCam, screen=$('#screen'),cross=$('#cross'),count=$('#count'),arrow=$('#tracker'),bubble=$('#dialogue'),hud=$('#hud')
 let kit,d,stats,left=30,delay=0,streak=0,failed=0,shotTime=-9,slapAge=3,age=0,wait=0,elapsed=0,shotFlash=false,kick=0,lean=0,lastSay=0,lastPoseTime=-1
 let dodge=0,yaw=0,pitch=rig.pitch,locked=false,touch=false,x=0,y=0
 let mouseLook=false,lockId=0,retry=false,pendingUntil=0,warpUntil=0,lastX=null,lastY=null
 let sightHeld=false,zoom=0,ads=0
 let base=V(),pt=V(),ndc=V(),screenRadius=0,echo=0,targetScreen=V(),windup=false
 const tracer=$("#tracer")
 let streakX,streakY,traceLife=0
 let nextTarget,events,born=0,nextCheck=5,flags=0
 const clock=()=>Math.round(elapsed*1e6)
 // Only append to the timeline. Checkpoints own an immutable prefix even if
 // a round is restarted before its acknowledgement arrives.
 const proof=ms=>events?{ms,score:stats.score,events:events.slice()}:null
 const view=(kind,u,v)=>viewEvent(kind,clock(),flags,innerWidth,innerHeight,yaw,pitch,cam.zoom,u,v)
 const accuracy=()=>stats.hits+stats.misses?Math.round(stats.hits*100/(stats.hits+stats.misses)):0
 function refresh(){
   $('#score').textContent=format(stats.score);$('#accuracy').textContent=stats.hits+stats.misses?accuracy()+'%':'—'
   $('#combo').textContent=streak
 }
 function pointer(){sp(cross,mouseLook?innerWidth/2:x,mouseLook?innerHeight/2:y)}
 function hint(){
   $('#controls').innerHTML=touch?'Tap targets to fire':mouseLook?'<kbd>LMB</kbd> Fire <kbd>RMB</kbd> Aim <kbd>ESC</kbd> Pause':'Click targets to fire <kbd>P</kbd> Pause'
   document.body.style.cursor=touch?'':'none'
 }
 function setAngles(off=0,roll=0){
  cam.position.set(0,rig.eyeHeight,0);cam.rotation.set(pitch,yaw+off,roll,'YXZ');cam.updateMatrixWorld(true)
 }
 function resetView(){yaw=0;pitch=rig.pitch;setAngles()}
 function focus(dt){
   const next=clamp(zoom+(sightHeld&&!windup?dt/rig.raiseSeconds:-dt/rig.releaseSeconds))
   if(next===zoom)return
   zoom=next
   ads=smooth(zoom)
   cam.zoom=mix(1,rig.zoom,ads)
   cam.updateProjectionMatrix()
   cross.classList.toggle('sighted',ads>.72)
 }
 function unlock(){
   lockId++
   pendingUntil=warpUntil=0;retry=false;sightHeld=false
   locked=false
   if(document.pointerLockElement===screen)document.exitPointerLock()
   document.body.style.cursor=''
 }
 function acquire(){
  if(!mouseLook||!screen.requestPointerLock||locked)return
  const req=++lockId
  captureX=lastX;captureY=lastY
  pendingUntil=performance.now()+900
  warpUntil=performance.now()+120
  const failed=()=>{if(req===lockId)pendingUntil=0}
  try{screen.requestPointerLock()?.catch(failed)}catch{failed()}
 }
 let captureX=null,captureY=null
 // Capture provides unlimited mouse travel. It never selects the aiming mode.
 function syncLock(){
   if(document.pointerLockElement===screen){
    if(!isRunning()||!mouseLook){unlock();return}
    locked=true;pendingUntil=0;retry=false;warpUntil=performance.now()+65
   }else if(locked){locked=false;if(isRunning())pause()}
 }
 document.addEventListener('pointerlockchange',syncLock)
 document.addEventListener('pointerlockerror',()=>{pendingUntil=0})
 window.addEventListener('blur',()=>{if(isRunning())pause()})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&isRunning())pause()})
 document.addEventListener('contextmenu',e=>{if(isRunning())e.preventDefault()})
 // In a window without capture, reserve enough angular travel to reach the
 // range boundaries. Keep normal mouse sensitivity across the central area.
 function turn(value,delta,px,size,min,max){
   if(!delta)return value
   let gain=.00216*settings.sens/cam.zoom
   if(!locked){
     const room=delta>0?size-1-px:px
     const needed=delta>0?value-min:max-value
     if(room<size*.18)gain=Math.max(gain,needed/Math.max(1,room+Math.abs(delta)))
   }
   return clamp(value-delta*gain,min,max)
 }
 document.addEventListener('mousemove',e=>{
   // Chromium may replay the warp to the origin on mouseup, even after
   // pointerlockchange. Ignore its exact delta without moving the baseline.
   if(captureX!==null&&(locked||document.pointerLockElement===screen||performance.now()<pendingUntil)){
     if(e.movementX===-captureX&&e.movementY===-captureY)return
     if(e.movementX||e.movementY)captureX=null
   }
   const dx=locked||lastX===null?e.movementX:e.clientX-lastX
   const dy=locked||lastY===null?e.movementY:e.clientY-lastY
   lastX=e.clientX;lastY=e.clientY
   if(!isRunning()||touch)return
   if(!mouseLook){x=lastX;y=lastY;pointer();return}
   if(slapAge<1.38||delay>0)return
   // Chromium can send a synthetic warp to (0,0) or the viewport center
   // just before pointerlockchange, particularly after Escape and Resume.
   if(performance.now()<Math.max(pendingUntil,warpUntil)){
     const warped=(!lastX&&!lastY)||Math.hypot(lastX-innerWidth*.5,lastY-innerHeight*.5)<2
     if(warped&&(!locked||Math.hypot(dx,dy)>innerHeight*.22))return
   }
   yaw=turn(yaw,dx,lastX,innerWidth,-.93,.93)
   pitch=turn(pitch,dy,lastY,innerHeight,-.29,.70)
   lean=clamp(lean+dx*.003,-1,1)
   setAngles()
 })
 document.addEventListener('mouseenter',e=>{lastX=e.clientX;lastY=e.clientY})
 window.addEventListener('resize',()=>{
   if(!isRunning())return
   pointer()
   if(!mouseLook&&delay<=0&&kit.target.visible){
     events?.push([RESIZE,clock()])
     wait=.08;kit.target.visible=false
   }
 })
 function begin(resume,isTouch){
   if(!resume){
    touch=isTouch??(matchMedia('(pointer:coarse)').matches&&settings.input==='auto')
    mouseLook=!touch&&settings.input!=='cursor'
    flags=(touch?2:mouseLook?0:1)+(settings.reduce?4:0)
    events=nextTarget=null;nextCheck=5
   }
   retry=mouseLook;sightHeld=false;focus(1)
   x=innerWidth*.5;y=innerHeight*.5
   if(!resume){
    left=30;dodge=0;elapsed=streak=failed=kick=lean=age=wait=echo=0;shotTime=lastSay=-9;slapAge=3;windup=false;shotFlash=false
    stats={score:0,hits:0,combo:0,misses:0,expired:0,bulls:0,slaps:0}
    d=difficulties[settings.mode]
    resetView()
    const hello=respond({event:'start'})
    lastPoseTime=-1;world.react(hello.pose,hello.intensity)
    bubble.textContent=hello.text;echo=1.28
    traceLife=0;tracer.hidden=true;$('#fx').replaceChildren();bubble.style.display='none'
    say('start')
   }
   if(!kit)kit=targetKit(world.warm().scene)
   if(!resume){kit.target.visible=false;kit.update(1,0)}
   if(resume){echo=0;if(!mouseLook)resetView()}
   acquire();hint()
   delay=resume?.77:2.1
   arrow.style.display='none';count.textContent=resume?'Ready?':'3';cross.hidden=true
   pointer();refresh()
 }
 function spawn(){
   // A session can arrive during the countdown. Once the first target is
   // generated we never switch a local run into a ranked one.
   if(!nextTarget){
     const seed=getSeed?.()
     const ranked=Number.isInteger(seed)&&seed>=0&&seed<=4294967295
     nextTarget=targetSequence(ranked?seed:(Math.random()*4294967296)>>>0,d)
     if(ranked)events=[]
   }
   const e=view(SPAWN)
   events?.push(e)
   born=e[1]
   const {x:tx,y:ty,z:depth,theta}=nextTarget(cameraView(e))
   const z=-depth
   base.set(tx,ty,-z);base.theta=theta
   kit.target.visible=true;age=wait=0
   place()
 }
 function place(){
  const target=kit.target
  const p=sampleTarget(base,d,age,cam.aspect,touch,settings.reduce)
  target.position.set(p.x,p.y,p.z)
  target.quaternion.copy(cam.quaternion)
  target.scale.setScalar(p.radius)
 }
 function project(){
  const pos=kit.target.position
  ndc.copy(pos).project(cam)
  targetScreen.set((ndc.x+1)*innerWidth/2,(1-ndc.y)*innerHeight/2,0)
  screenRadius=kit.target.scale.x*innerHeight*.5*cam.projectionMatrix.elements[5]/Math.max(.15,-pt.copy(pos).applyMatrix4(cam.matrixWorldInverse).z)
  let outside=ndc.z>1||Math.abs(ndc.x)>.95||Math.abs(ndc.y)>.87
  arrow.style.display=outside&&mouseLook&&kit.target.visible&&delay<=0?'block':'none'
  if(outside){
   const a=Math.atan2(-ndc.y*innerHeight,ndc.x*innerWidth)+(ndc.z>1?PI:0)
   sp(arrow,innerWidth/2+Math.cos(a)*innerWidth*.345,innerHeight/2+Math.sin(a)*innerHeight*.23)
   arrow.style.transform='translate(-50%,-50%) rotate('+a+'rad)'
  }
 }
 function floating(text,px,py,color){
  let el=document.createElement('span');el.className='floater';el.textContent=text;el.style.color=color
  sp(el,clamp(px,48,innerWidth-48),clamp(py,90,innerHeight-65));$('#fx').append(el)
  setTimeout(()=>el.remove(),680)
 }
 function react(event,bull=false,previousMisses=failed){
  const cue=respond({event,bull,comeback:event==='hit'&&previousMisses>0,failed:previousMisses,age,stats,streak})
  // Count every shot but let the gestures finish when shots come in bursts.
  const impact=event==='slap'||(event!=='hit'&&settings.id===0)
  const highlight=impact||bull||previousMisses===1||streak>0&&streak%5===0
  if(!impact&&elapsed-lastPoseTime<(highlight?.21:.35))return
  lastPoseTime=elapsed
  world.react(cue.pose,cue.intensity)
  if(!impact&&elapsed-lastSay<(highlight?.64:1.04))return
  lastSay=elapsed
  bubble.textContent=cue.text
  echo=clamp(.65+.027*cue.text.length,.94,1.36)
  say(cue.sound)
 }
 function reactMiss(expired){
  failed++;streak=0
  if(expired){stats.expired++;say('timeout')}else{stats.misses++;say('miss')}
  if(settings.id===0&&failed>=3){
    slapAge=0;stats.slaps++;windup=true;kit.target.visible=false
    react('slap');failed=0;wait=.05
  }else react(expired?'timeout':'miss')
  refresh()
 }
 function shot(){
   if(delay>0||slapAge<1.38||!kit.target.visible||elapsed-shotTime<.084)return
   shotTime=elapsed;kick=1;shotFlash=true;say('fire')
   const target=kit.target
   let px=mouseLook?innerWidth/2:x, py=mouseLook?innerHeight/2:y
   streakX=px;streakY=py
   const event=view(SHOT,px/innerWidth*2-1,1-py/innerHeight*2)
   events?.push(event)
   const radius=target.scale.x
   const dist=shotDistance(base,d,age,event)
   if(dist>1.015){
     floating(settings.id===3?'F · MISS':'MISS',px,py-29,'#ffb1b8')
     reactMiss(false);return
   }
   const bull=dist<=.29,prior=failed
   failed=0;streak++;stats.hits++;if(bull)stats.bulls++
   stats.combo=Math.max(streak,stats.combo)
   const points=pointsFor(age,d.life,bull,streak)
   stats.score+=points
   say('hit',streak)
   kit.breakApart(radius);wait=.086
   const grade=settings.id===3?(bull?'A+ ':dist<.55?'A ':dist<.82?'B ':'C '):bull?'★ ':''
   floating(grade+'+'+points,px,py-33,bull?'#ffe046':'#ffffff')
   if(streak%5===0){say('streak');floating(streak+'× STREAK',innerWidth/2,innerHeight*.235,'#ffda4b')}
   react('hit',bull,prior)
   refresh()
 }
 function press(e){
   if(!isRunning()||e.target.closest('button,dialog')||(e.button!==0&&e.button!==2))return
   e.preventDefault()
   if(mouseLook&&retry&&!locked&&performance.now()>=pendingUntil){
     retry=false;acquire()
   }
   if(e.button===2){
     if(mouseLook&&!sightHeld){sightHeld=true;say('focusIn')}
     return
   }
   if(!mouseLook){x=e.clientX;y=e.clientY;pointer()}
   shot()
 }
 // Mouse button chords only emit pointerdown for the first button. Use
 // mousedown for mice so a left shot still fires with the right button held.
 document.addEventListener('mousedown',e=>{if(!touch)press(e)})
 document.addEventListener('pointerdown',e=>{
   if(touch&&e.isPrimary&&e.pointerType!=='mouse')press(e)
 })
 window.addEventListener('mouseup',e=>{
   if(e.button===2&&sightHeld){sightHeld=false;say('focusOut')}
 })
 window.addEventListener('pointercancel',()=>{sightHeld=false})
 function update(t,delta){
   if(locked!==(document.pointerLockElement===screen)){syncLock();if(!isRunning())return}
   const dt=Math.min(.13,delta)
   focus(dt)
   let slip=0,swat=0
   if(delay>0){
    delay-=Math.min(delta,.32)
    let msg=delay>0?String(Math.ceil(delay/.7)):'GO!'
    if(msg!==count.textContent){count.textContent=msg;say(delay>0?'tick':'go')}
    if(delay<=0)count.textContent=''
    if(delay<=0&&!kit.target.visible&&slapAge>=1.38&&wait<=0)spawn()
   }else if(slapAge<1.38){
    const was=slapAge;slapAge+=dt
    if(was<.565&&slapAge>=.565){say('slap');floating('POW!',innerWidth*.34,innerHeight*.36,'#ff9b55')}
    if(was<1&&slapAge>=1){say('backhand');floating('WHAP!',innerWidth*.68,innerHeight*.4,'#ffda5c')}
    slip=smooth(slapAge/.34)*smooth((1.38-slapAge)/.27)
    swat=smooth((slapAge-.54)/.115)-1.21*smooth((slapAge-.977)/.118)+.21*smooth((slapAge-1.09)/.26)
    if(slapAge>=1.38){windup=false;swat=0;echo=0;kick=0}
    setAngles(-swat*(settings.reduce?.026:.78),swat*(settings.reduce?0:.115))
   }else{
    // A throttled tab cannot skip a ranked checkpoint or advance a whole
    // round on a single late frame. Normal play always uses real elapsed time.
    if(events)delta=Math.min(1,delta)
    left=Math.max(0,left-delta);elapsed+=delta
    if(!left){$('#time').textContent='0.0';$('.meter div').style.transform='scaleX(0)';finish({...stats,acc:accuracy()},proof(30000));return}
    if(elapsed>.28)count.textContent=''
    if(!kit.target.visible){
     wait-=delta
     if(wait<=0)spawn()
    }else{
     age=(clock()-born)/1e6;place()
     if(age>=d.life){
      events?.push([EXPIRE,clock()])
      kit.target.visible=false;wait=.1;reactMiss(true)
     }
    }
    if(events&&elapsed>=nextCheck&&nextCheck<30){
     nextCheck+=5
     checkpoint?.(proof(Math.round(elapsed*1000)))
    }
   }
   cross.hidden=delay>0||windup||touch
   kit.update(dt,age/d.life)
   project()
   $('#time').textContent=left.toFixed(1)
   $('.meter div').style.transform='scaleX('+left/30+')'
   $('.timer').style.background=left<5?'#db1740':''
   const ux=clamp(ndc.x,-1,1),uy=clamp(ndc.y,-1,1)
   // Duck out of a target's way if the camera turns after spawn.
   const overlapX=(ndc.x*innerWidth/innerHeight)
   const riderX=Math.min(.96,.49*innerWidth/innerHeight)
   const dodgeGoal=mouseLook&&!windup&&kit.target.visible?smooth((overlapX-riderX+.54)/.18)*smooth((riderX+.43-overlapX)/.18)*smooth((.59-ndc.y)/.15):0
   dodge=mix(dodge,dodgeGoal,1-Math.exp(-dt*10))
   const follow=mouseLook||delay>0||windup?0:touch?1-smooth((elapsed-shotTime-.12)/.28):1
   const hop=settings.reduce?0:4*ads*(1-ads)
   const [ax,ay,mx,my]=world.render(t,dt,{aimX:ux,aimY:uy,ads,hop,dodge,mouseX:follow*(x/innerWidth*2-1),mouseY:follow*(1-y/innerHeight*2),kick:settings.reduce?kick*.26:kick,slap:slip*(settings.reduce?.62:1),hitSide:swat,sway:lean,flashOn:shotFlash})
   if(shotFlash&&!settings.reduce){
    let dx=streakX-mx,dy=streakY-my
    sp(tracer,mx,my)
    tracer.style.width=Math.hypot(dx,dy)+'px';tracer.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';traceLife=.072
   }
   tracer.hidden=traceLife<=0
   if(traceLife>0){tracer.style.opacity=traceLife/.072;traceLife-=dt}
   shotFlash=false;kick*=Math.exp(-dt*21);lean*=Math.exp(-dt*14)
   echo-=dt
   const half=Math.min(innerWidth*.32,(bubble.textContent.length*.255+1.4)*clamp(innerHeight*.021,15,22)+12)
   const bx=clamp(ax+Math.min(innerHeight*.07,52),half+6,innerWidth-half-6),by=Math.max(87,ay-58)
   const near=kit.target.visible&&Math.abs(targetScreen.x-bx)<half+screenRadius&&Math.abs(targetScreen.y-by-16)<48+screenRadius
   if(echo>0&&!near){sp(bubble,bx,by);bubble.style.display='block'}
   else bubble.style.display='none'
 }
 return {begin,update,stop:unlock,remaining:()=>Math.ceil(left)}
}
