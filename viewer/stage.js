import * as T from 'three'
import {cast,clamp} from '../src/data.js'
import {studio,makePartner} from '../src/partner.js'
import {SoftwareRenderer} from '../src/software.js'

// A small turntable with the same mounting point as the rifle.
function turntable(rig){
  const paint = color => new T.MeshStandardMaterial({color,roughness:.43})
  const ink=paint(0x212237), accent=paint(0xff6427), white=paint(0xfff9f0), trim=paint(0x414459)
  function layer(top,bottom,y,h,material){
    const mesh=new T.Mesh(new T.CylinderGeometry(top,bottom,h,72),material)
    mesh.position.y=y
    rig.add(mesh)
  }
  layer(.29,.38,-.421,.56,trim)
  layer(.31,.31,-.27,.063,accent)
  layer(.52,.61,-.663,.1,ink)
  layer(1.20,1.31,-.755,.09,white)
  layer(1.31,1.32,-.812,.025,ink)
  layer(1.32,1.32,-.90,.15,accent)
  layer(1.32,1.27,-1.02,.09,ink)
  for(const x of [-1,0,1]){
    const tab=new T.Mesh(new T.BoxGeometry(.061,.098,.02),white)
    tab.position.set(.13*x,-.9,1.32-.006*x*x)
    tab.rotation.set(0,.1*x,-.33)
    rig.add(tab)
  }
  return id=>accent.color.set(cast[id].tone)
}

export function makeStage(stage,canvas,portraits,cue){
  const params={alpha:true,antialias:true}
  const context=canvas.getContext('webgl2',params)
  const renderer=context?new T.WebGLRenderer({canvas,context,...params}):new SoftwareRenderer(canvas)
  renderer.autoClear=false
  const scene=studio(), rig=new T.Group(), tint=turntable(rig)
  const camera=new T.PerspectiveCamera(30,1,.05,60)
  scene.add(rig)
  const photo=studio(), portraitCam=new T.OrthographicCamera(-1.11,1.11,1.20,-1.02,.1,10)
  portraitCam.position.z=5
  const queue=[],cache=[]
  let actor=null,width,height,serial=0
  function resize(){
    width=Math.max(1,stage.clientWidth)
    height=Math.max(1,stage.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
    renderer.setSize(width,height,false)
    camera.aspect=width/height
    camera.updateProjectionMatrix()
  }
  resize()
  new ResizeObserver(resize).observe(stage)

  // Reuse the active renderer. Save each head to its card once, then return
  // it to the neck before rendering the main view in the same frame.
  function portrait({id,head,neck,face},t){
    const card=portraits[id],size=Math.min(196,width,height)
    portraitCam.zoom=id===5?.87:1
    portraitCam.updateProjectionMatrix()
    photo.add(head)
    head.rotation.set(-.03,id%2?.13:-.11,.03*(id-2))
    face.update(t,.03,{happy:[.15,.04,.68,.28,.21,.23][id]??.22,anger:0,sad:0,surprise:0,blush:.23,closed:0,talk:0,gazeX:0,gazeY:0})
    renderer.setViewport(0,0,size,size)
    renderer.clear()
    renderer.render(photo,portraitCam)
    const s=Math.round(size*renderer.getPixelRatio())
    card.getContext('2d').drawImage(canvas,0,canvas.height-s,s,s,0,0,card.width,card.height)
    head.rotation.set(0,0,0)
    neck.add(head)
  }
  function load(id){
    return cache[id]??=makePartner(id).then(p=>{
      queue.push(p)
      return p
    }).catch(error=>{
      cache[id]=null
      throw error
    })
  }
  async function select(id){
    const request=++serial
    const next=await load(id)
    if(request!==serial)return false
    if(actor)rig.remove(actor.group)
    actor=next
    rig.add(actor.group)
    tint(id)
    // The chosen character gets priority over the remaining cards.
    cast.forEach((_,i)=>{if(i!==id)load(i).catch(console.warn)})
    return true
  }

  let yaw,pitch,zoom,spin
  const spinButton=document.querySelector('#spin')
  function auto(on){
    spin=on
    spinButton.setAttribute('aria-pressed',on)
  }
  function turn(x,y){
    yaw=(yaw+x)%(2*Math.PI)
    pitch=clamp(pitch+y,-.49,1.07)
    stage.dataset.yaw=yaw.toFixed(5)
  }
  function magnify(factor){
    zoom=clamp(zoom*factor,.74,1.86)
  }
  function home(){
    auto(false)
    yaw=-.43
    pitch=.105
    zoom=1
    turn(0,0)
  }
  home()
  spinButton.onclick=()=>auto(!spin)
  document.querySelector('#reset').onclick=home
  document.querySelector('#plus').onclick=()=>magnify(1.14)
  document.querySelector('#minus').onclick=()=>magnify(1/1.14)
  const pointers=new Map()
  function distance(){
    const [a,b]=pointers.values()
    return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))
  }
  stage.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.target.closest('#loader'))return
    stage.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,e)
    stage.classList.add('moving')
    auto(false)
  })
  stage.addEventListener('pointermove',e=>{
    const old=pointers.get(e.pointerId)
    if(!old)return
    const pinch=pointers.size===2?distance():0
    pointers.set(e.pointerId,e)
    if(pinch)magnify(distance()/pinch)
    else if(pointers.size===1)turn((e.clientX-old.clientX)*5/width,(e.clientY-old.clientY)*2.8/height)
  })
  stage.addEventListener('lostpointercapture',e=>{
    pointers.delete(e.pointerId)
    if(!pointers.size)stage.classList.remove('moving')
  })
  stage.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey)return
    e.preventDefault()
    magnify(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-180,180)*.00145))
  },{passive:false})
  stage.addEventListener('dblclick',home)
  stage.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.target!==stage)return
    const keys={
      ArrowLeft:()=>turn(-.16,0),ArrowRight:()=>turn(.16,0),
      ArrowUp:()=>turn(0,.095),ArrowDown:()=>turn(0,-.095),
      '+':()=>magnify(1.14),'=':()=>magnify(1.14),'-':()=>magnify(1/1.14),Home:home,
      ' ':()=>document.querySelector('#replay').click()
    }
    if(Object.hasOwn(keys,e.key)){
      e.preventDefault()
      if(e.key.startsWith('Arrow'))auto(false)
      keys[e.key]()
    }
  })

  function draw(t,dt){
    if(queue.length)portrait(queue.shift(),t)
    if(spin)turn(dt*.72,0)
    rig.rotation.y=yaw
    if(actor)actor.update(t,dt,{menu:true,cue})
    // Leave room for Momo's ears and keep the near edge of the base
    // inside the frame as the camera tilts below the platform.
    const lift=1.30+Math.max(0,zoom-1)*.66
    const radius=(10.92+.84*Math.max(0,-pitch))/Math.min(1,camera.aspect*1.25)/zoom
    camera.position.set(0,lift+radius*Math.sin(pitch),radius*Math.cos(pitch))
    camera.lookAt(0,lift,0)
    renderer.setViewport(0,0,width,height)
    renderer.clear()
    if(actor)renderer.render(scene,camera)
  }
  return {select,draw,react:key=>actor?.react(key)}
}
