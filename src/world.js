import * as T from 'three'
import {cameraRig as rig} from './framing.js'
import {SoftwareRenderer} from './software'
import {studio,makeGun,makePartner} from './partner.js'
import {clamp,smooth,mix} from './data.js'
import {createRange} from './range.js'
const {hip,sights}=rig
const V=(...a)=>new T.Vector3(...a), pi=Math.PI
const $=q=>document.querySelector(q)
function camera(fov=31){return new T.PerspectiveCamera(fov,1,.04,240)}
export function viewport(cue){
 const canvas=$('#screen')
 const opts={antialias:true,alpha:true,powerPreference:'high-performance'}
 const context=canvas.getContext('webgl2',opts)
 const renderer=context?new T.WebGLRenderer({canvas,context,...opts}):new SoftwareRenderer(canvas)
 renderer.autoClear=false
 const scene=studio(),platform=new T.Group(), actors=[],preview=camera(),fps=camera(rig.weaponFov),gameCam=camera(rig.rangeFov),thumbScene=studio()
 // The companion's saddle can unfold to the right of the receiver.
 const brace=new T.Group()
 const strut=new T.Mesh(new T.BoxGeometry(1,.071,.115),new T.MeshStandardMaterial({color:0x33394c}))
 strut.position.x=.5
 const inlay=new T.Mesh(new T.BoxGeometry(.8,.019,.119),new T.MeshStandardMaterial({color:0xe9f3ff}))
 inlay.position.x=.5
 brace.add(strut,inlay)
 // The riser stays with the receiver when the companion jumps away.
 const riser=new T.Group()
 const foot=new T.Mesh(new T.CylinderGeometry(.053,.068,.024,20),strut.material)
 const pin=new T.Mesh(new T.CylinderGeometry(.041,.045,.066,20),
   new T.MeshStandardMaterial({color:0x516078,metalness:.45,roughness:.36}))
 const collar=new T.Mesh(new T.CylinderGeometry(.05,.05,.008,20),inlay.material)
 foot.position.y=.008;pin.position.y=.049;collar.position.y=.028
 riser.add(foot,pin,collar)
 platform.add(brace,riser)
 brace.visible=false
 const thumbCam=new T.OrthographicCamera(-1.11,1.11,1.20,-1.02,.1,10)
 thumbCam.position.z=5
 scene.add(platform)
 preview.position.set(-6.57,3.8,9.6);preview.lookAt(-.70,.96,0)
 let w,h,stage,size,left,top,gun,hero,range,drag=0,spin=0,ptrX=0,ptrY=0,last=0,requested=0
 const toDraw=[]
 function sizeView(){
   w=innerWidth;h=innerHeight
   renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.8,1920/Math.max(w,h)))
   renderer.setSize(w,h,false)
   fps.aspect=gameCam.aspect=w/h
   fps.updateProjectionMatrix();gameCam.updateProjectionMatrix()
   if(!$('#menu').hidden){
    stage=$('#showcase').getBoundingClientRect()
    size=stage.width
    left=stage.left;top=stage.top-size*.041
   }
 }
 sizeView();window.addEventListener('resize',sizeView)
 const guns=makeGun().then(g=>{gun=g;platform.add(gun.group)})
 const jobs=[]
 function get(i){
   return jobs[i]??=makePartner(i).then(p=>{actors[i]=p;toDraw.push(p);return p}).catch(e=>{jobs[i]=null;throw e})
 }
 async function select(i){
   requested=i;let [p]=await Promise.all([get(i),guns])
   if(i!==requested)return false
   if(hero)platform.remove(hero.group)
   hero=p;platform.add(hero.group);gun.tint(i);spin=0;drag=0;last=performance.now()/1000
   return true
 }
 function thumbnail(p,t){
    const c=document.querySelectorAll('.card canvas')[p.id]
    let head=p.head,neck=p.neck
    thumbCam.zoom=p.id===5?.87:1
    thumbCam.updateProjectionMatrix()
    thumbScene.add(head);head.rotation.set(-.03,p.id%2?.13:-.11,.03*(p.id-2))
    p.face.update(t,.03,{happy:[.15,.04,.68,.28,.21,.23][p.id]??.22,anger:0,sad:0,surprise:0,blush:.23,closed:0,talk:0,gazeX:0,gazeY:0})
    renderer.setViewport(0,0,168,168);renderer.clear();renderer.render(thumbScene,thumbCam)
    let s=Math.round(168*renderer.getPixelRatio())
    c.getContext('2d').drawImage(renderer.domElement,0,renderer.domElement.height-s,s,s,0,0,c.width,c.height)
    head.rotation.set(0,0,0);neck.add(head)
 }
 function menu(t,dt){
   brace.visible=riser.visible=false
   if(gun)gun.support.visible=false
   if(toDraw.length)thumbnail(toDraw.shift(),t)
   renderer.clear();if(!hero)return
   if(!stage)sizeView()
   gun.sight.raise(1)
   let passed=performance.now()/1000-last
   let m=1-smooth(passed/.36)
   spin=mix(spin,drag,1-Math.exp(-13*dt))
   platform.rotation.set(.018*Math.sin(t*.92)+ptrY*.021,spin+Math.sin(t*.82)*.055+ptrX*.07+m*.43,.065+.019*Math.sin(.94*t))
   platform.position.set(0,.064*Math.sin(t*1.6)+.1*m,0)
   platform.scale.setScalar(.886*(1-.09*m))
   gun.group.rotation.set(0,0,0);gun.group.position.set(0,0,0);gun.group.scale.setScalar(1)
   hero.group.position.set(.23,.015,0);hero.group.rotation.set(0,-1.03,0);hero.group.scale.setScalar(1.05)
   hero.update(t,dt,{menu:true,lookX:ptrX,lookY:ptrY,cue})
   renderer.setViewport(left,h-top-size,size,size)
   renderer.render(scene,preview)
 }
 function warm(){
   if(!range)range=createRange(!!renderer.cpu)
   return range
 }
 const flash=new T.Group()
 for(let n=0;n<7;n++){
   const mesh=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:n%2?0xff9a22:0xfff9bf}))
   mesh.position.set(-.15,n?.185*Math.sin(n*pi/3):0,n?.185*Math.cos(n*pi/3):0)
   mesh.rotation.x=n*pi/3;mesh.rotation.z=n?-.6:.05
   mesh.scale.set(n?.38:.62,n?.06:.17,n?.08:.17);flash.add(mesh)
 }
 flash.position.set(-4.15,-.418,0)
 const point=V(),muzzle=V(),aim=V(),perch=V(),inverse=new T.Quaternion()
 function render(t,dt,{aimX,aimY,kick,slap,mouseX=0,mouseY=0,dodge=0,hitSide=0,sway=0,flashOn=false,ads=0,hop=0}){
   const aspect=w/h
   renderer.setViewport(0,0,w,h);renderer.clear()
   range.update(t,dt);renderer.render(range.scene,gameCam);renderer.clearDepth()
   const narrow=1-smooth((aspect-.5)/.83)
   const base=1-.39*narrow
   const dy=Math.sin(t*2.35)*.005
   // At full aim the optic center sits on the camera ray, and the bore
   // converges with it at the selected sight distance.
   const depth=3+(mix(hip.convergence,sights.convergence,ads)-3)*base,halfHeight=depth*Math.tan(fps.fov*pi/360)
   const scale=mix(hip.rifle,sights.rifle,ads),size=scale*base
   const eye=sights.eyeDistance-.048*kick,mount=gun.sight.position
   const angle=Math.asin((mount.y-flash.position.y)*size/(depth-eye))
   const centerY=-size*(mount.y*Math.cos(angle)-mount.x*Math.sin(angle))
   const centerZ=-eye-size*(mount.x*Math.cos(angle)+mount.y*Math.sin(angle))
   // Free cursor and taps traverse the whole screen. Move the shoulder
   // with the pointer so the stock cannot swing back across the camera.
   // In mouse look, the aim point stays centered and these offsets are zero.
   const pan=mouseX*aspect,reach=smooth((pan-.25)/1.1)
   const hipX=Math.min(hip.x,.365*aspect)+.016*sway+hitSide*.102*base
              +clamp(pan*.31,-.23,.31)*base
   const hipY=hip.y-.31*narrow+dy+.016*kick
              +(clamp(mouseY*.553,-.57,.045)-.22*reach)*base
   platform.position.set(mix(hipX,0,ads),mix(hipY,centerY,ads),mix(hip.z-.29*reach+.046*kick,centerZ,ads))
   platform.rotation.set(.006*Math.cos(t*2)*(1-ads),0,(-sway*.018-.022*kick)*(1-ads))
   platform.scale.setScalar(base)
   const gunObj=gun.group
   gun.support.visible=true
   gun.sight.raise(smooth(ads/.73))
   // The viewmodel has its own FOV. Back-project the reticle into that
   // camera, then express the aim point in the moving saddle's local space.
   aim.set(mouseX*halfHeight*fps.aspect,mouseY*halfHeight,-depth)
      .sub(platform.position).applyQuaternion(inverse.copy(platform.quaternion).invert()).divideScalar(base)
   const yaw=Math.atan2(aim.z,-aim.x)
   // The bore runs along -X below the saddle. Compensate for that offset
   // so the muzzle and the reticle are on the same line, even during sway.
   const pitch=Math.atan2(aim.y,Math.hypot(aim.x,aim.z))+Math.asin(-flash.position.y*scale/aim.length())
   gunObj.rotation.set(0,yaw,-pitch,'YXZ')
   gunObj.scale.setScalar(scale);gunObj.position.set(0,0,0)
   if(!flash.parent)gunObj.add(flash)
   flash.visible=flashOn
   if(flashOn)flash.rotation.x=t*100
   // The actor moves independently. Never shove the barrel aside to dodge a target.
   const rider=mix(hip.rider,sights.rider,ads)
   const side=Math.min(sights.seatX,.575*aspect/base)
   const scoot=dodge*(1-ads)*(1-narrow)
   const seatX=mix(hip.seatX,side,ads)+scoot*Math.min(.31,.14*aspect)
   const seatY=mix(hip.seatY,(sights.seatY-centerY)/base,ads)
   brace.visible=seatX>.08
   riser.visible=true
   riser.position.set(seatX,seatY-hip.seatY,.035)
   brace.position.set(.03,riser.position.y-.024,.025)
   brace.scale.x=seatX-.03
   // Keep the seat on its mount when the rider lunges, even if the player
   // was halfway through raising the sight when the reaction started.
   perch.set(seatX+(.09-.055*narrow)*hop,seatY+(.362-.155*narrow)*hop,.035)
   hero.group.position.copy(perch)
   hero.group.position.x-=slap*Math.min(.57,hipX*.81/base)
   hero.group.position.y+=slap*mix(-.186,.2,narrow)
   hero.group.position.z+=slap*.18
   hero.group.rotation.set(0,mix(hip.turn,sights.turn,ads)+.18*slap,.114*hop-.11*scoot)
   hero.group.scale.setScalar(rider+slap*.102)
   hero.update(t,dt,{menu:false,lookX:aimX,lookY:aimY,recoil:kick,lean:sway,slapReach:slap,perch,rider,ads,hop})
   renderer.render(scene,fps)
   muzzle.set(0,0,0).applyMatrix4(flash.matrixWorld).project(fps)
   const at=point.set(0,3.38,0).applyMatrix4(hero.group.matrixWorld).project(fps)
   return [(1+at.x)*w*.5,(1-at.y)*h*.5,(1+muzzle.x)*w*.5,(1-muzzle.y)*h*.5]
 }
 // Capture a fresh close-up in the same scene and restore the frozen range.
 function verdict(canvas,t){
   const cam=new T.OrthographicCamera(-1.32,1.32,1.36,-1.28,.01,20)
   cam.position.set(0,1.82,5)
   const g=hero.group
   g.rotation.set(0,-.27,0);g.position.set(0,0,0);g.scale.setScalar(1)
   thumbScene.add(g)
   for(let n=0;n<9;n++)hero.update(t+n*.05,.05,{menu:true})
   renderer.setViewport(0,0,172,172);renderer.clear();renderer.render(thumbScene,cam)
   const n=Math.round(172*renderer.getPixelRatio())
   canvas.getContext('2d').drawImage(renderer.domElement,0,renderer.domElement.height-n,n,n,0,0,172,172)
   platform.add(g);render(t,0,{aimX:0,aimY:0,kick:0,slap:0})
 }
 return {get,select,menu,render,verdict,resize:sizeView,warm,gameCam,renderer,
   react:(...a)=>hero?.react(...a),setMouse:(x,y)=>{ptrX=x;ptrY=y},turn:d=>drag+=d,release:()=>drag=0,
   portrait:i=>actors[i],reset:()=>{flash.visible=false}}
}
