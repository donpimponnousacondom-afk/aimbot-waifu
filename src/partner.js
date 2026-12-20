import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {makeFace} from './face.js'
import {makeOptic} from './optic.js'
import {makeFoxtail} from './foxtail.js'
import {cast,clamp,smooth,mix} from './data.js'
const V=(...a)=>new T.Vector3(...a), pi=Math.PI,sin=Math.sin
const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const load=async file=>(await gl.loadAsync('/models/'+file+'.glb')).scene
const smoothTo=(v,tar,s,dt)=>v.lerp(tar,1-Math.exp(-s*dt))
export function studio(){
 const scene=new T.Scene()
 const light=(color,p,x,y,z)=>{let l=new T.DirectionalLight(color,p);l.position.set(x,y,z);scene.add(l)}
 scene.add(new T.HemisphereLight(0xfffaff,0xffded8,1.66))
 light(0xfff2d8,1.85,-5,7,5);light(0xe4f6ff,.7,4,2,3);light(0xffedcc,2.1,1,3,-4)
 return scene
}
export async function makeGun(){
 const [group,support]=await Promise.all([load('weapon'),load('support')])
 support.visible=false
 const sight=makeOptic()
 sight.position.set(-1.34,.337,0)
 group.add(sight,support)
 const accents=new Set()
 group.traverse(o=>{if(o.isMesh){let m=o.material;if(m.name.startsWith('Accent'))accents.add(m)}})
 return {group,support,sight,tint(i){for(let m of accents)m.color.set(cast[i].tone)}}
}
const joint=(o,n)=>o.getObjectByName(n)
// A small swivelling perch follows the rail, with a transverse grip fixed to
// the seat. The rider can lean, wave and let go independently of the mount.
function makePerch(id){
 const mount=new T.Group()
 const rubber=new T.MeshStandardMaterial({color:0x202136,roughness:.65})
 const metal=new T.MeshStandardMaterial({color:0x536179,metalness:.36,roughness:.38})
 const stripe=new T.MeshStandardMaterial({color:cast[id].tone,roughness:.38})
 const porcelain=new T.MeshStandardMaterial({color:0xf9f8ff})
 function tube(a,b,r,mat,n=12){
  const dir=b.clone().sub(a)
  let m=new T.Mesh(new T.CylinderGeometry(r,r,dir.length(),n),mat)
  m.position.lerpVectors(a,b,.5)
  m.quaternion.setFromUnitVectors(down,dir.normalize())
  mount.add(m)
 }
 tube(V(0,-.17,0),V(0,-.035,0),.39,metal,24)
 tube(V(0,-.064,0),V(0,.022,0),.466,rubber,24)
 tube(V(0,-.031,0),V(0,-.006,0),.47,stripe,24)
 tube(V(0,-.065,.19),V(0,.172,.603),.074,metal)
 const bar=(x,y,r,m)=>tube(V(x,.18,.603),V(y,.18,.603),r,m)
 bar(-.54,.54,.055,rubber)
 bar(-.117,.117,.081,stripe)
 bar(-.039,.039,.083,porcelain)
 for(let side of [-1,1]){
  for(const x of [.143,.193])bar(side*x,side*(x+.021),.06,metal)
  bar(side*.534,side*.579,.069,stripe)
  bar(side*.579,side*.6,.056,rubber)
 }
 return mount
}
const blendPose=(list,t)=>{
 let i=1
 while(i<list.length-1 && t>list[i][0])i++
 let a=list[i-1],b=list[i],f=smooth((t-a[0])/(b[0]-a[0]))
 return a.slice(1).map((v,j)=>mix(v,b[j+1],f))
}
const down=V(0,-1,0),P=V(),B=V(),L=V(),Q=new T.Quaternion(),W=new T.Quaternion(),E=new T.Euler()
// Keep the sleeve stretch local even when a mesh is compressed under a
// separate decode node. The socket cancels it before the next joint rotates.
function stretchSocket(segment,next){
 const socket=new T.Group()
 segment.add(socket)
 socket.add(next)
 return length=>{
   const ratio=length/.52
   segment.scale.y=ratio
   socket.scale.y=1/ratio
   next.position.y=-length
 }
}
function makeArm(body,head,s,side){
 const up=joint(body,'Upper'+s),lo=joint(body,'Lower'+s),hand=joint(body,'Hand'+s)
 const shapes=[]
 hand.traverse(mesh=>{
   if(mesh.morphTargetDictionary?.Grip!==undefined)shapes.push(mesh)
 })
 return {side,up,lo,hand,shapes,raise:0,hairLift:0,
   upperLength:stretchSocket(up,lo),lowerLength:stretchSocket(lo,hand),
   wrist:V(.45*side,.5,.68),orient:new T.Quaternion(),leg:joint(body,'Leg'+s),
   ear:joint(head,'Ear'+s),tail:joint(head,'Tail'+s)}
}
// Flat is the unweighted Blender basis. Keep all other shape weights on
// one simplex so a curled finger can never add its bend twice.
function fingers(arm,dt,flex,point,grip){
 const free=(1-point)*(1-grip),curl=clamp((flex-.38)/.58)
 const pose={Grip:grip,Point:point*(1-grip),Fist:free*curl,
    Spread:free*clamp(1-flex/.38),Relax:free*(1-curl)*clamp(flex/.38)}
 const t=1-Math.exp(-dt*29)
 for(const mesh of arm.shapes){
   const weights=mesh.morphTargetInfluences
   for(const name in pose){
     const key=mesh.morphTargetDictionary[name],target=pose[name]*(1-arm.raise)
     weights[key]=Math.abs(target-weights[key])<.0002?target:mix(weights[key],target,t)
   }
 }
}
const fore=V(.77,.61,.215).normalize()
const across=V(0,-.42,1)
across.addScaledVector(fore,-across.dot(fore)).normalize()
// In the hand frame -Y runs to the fingertips, +Z is the palm normal.
// Roll the little-finger edge down and tuck the thumb against the index.
const salutePlane=new T.Quaternion().setFromRotationMatrix(
 new T.Matrix4().makeBasis(across,fore.clone().negate(),across.clone().cross(fore).negate()))
const fingertip=V(-.107,-.386,.006)
const saluteRot=new T.Quaternion(),toward=V(),edge=V(),lifted=V()
const saluteDepth=[.87,.93,.91,.94,.88,.86]
export const durations={
 slap:1.39,cheer:1.1,palm:1.07,hit:.72,wave:1.48,shy:1.2,laugh:1.05,miss:.74,angry:.98,win:2.7,lose:2.6,
 think:1.24,panic:1.02,rally:1.06,wince:.96,inspect:1.07,salute:1.09,smug:1.16,pout:1.21,rage:1.08,proud:1.31
}
const namiDurations={...durations,fluff:4.08,brag:2.36,salute:1.88}
const mikaDurations={...durations,mask:3.26,lucky:2.14}
export const timingsFor=id=>id===1?namiDurations:id===5?mikaDurations:durations

// Keep the mask in head space, even when the viewer turns the doll mid-gesture.
// Animate one object from the hairpin to the bridge of the nose. A new
// reaction can interrupt the trick at any point, including on the way back.
function makeFoxMask(head){
 const mask=joint(head,'FoxMask'),bell=joint(head,'FoxBell')
 if(!mask)return
 const pin=mask.position.clone(),tilt=mask.quaternion.clone(),size=mask.scale.clone()
 const worn=V(0,-.12,1.15),straight=new T.Quaternion()
 let slide=0,swing=0,speed=0
 return (dt,target,twist,nod)=>{
   const before=slide
   slide=mix(slide,target,1-Math.exp(-dt*27))
   if(Math.abs(slide-target)<.0001)slide=target
   const arc=4*slide*(1-slide)
   mask.position.lerpVectors(pin,worn,slide)
   mask.position.z+=.39*arc
   mask.position.y+=.063*arc
   mask.quaternion.copy(tilt).slerp(straight,slide)
   mask.rotateZ(-.22*arc)
   mask.scale.copy(size).multiplyScalar(1+.86*slide)
   if(bell){
     // The bell trails the slide, then rocks through its rest angle.
     speed+=(slide-before)*7.6
     for(let remaining=Math.min(dt,.1);remaining>0;remaining-=1/120){
       const h=Math.min(remaining,1/120)
       speed-=h*(165*(swing-twist)+9*speed)
       swing=clamp(swing+h*speed,-.68,.68)
     }
     bell.rotation.z=swing-.23*(1-slide)
     bell.rotation.x=-.13+.12*nod-.17*arc
   }
 }
}
// Wrist goals in character-space. Elbow plane bends away from the jacket.
function solve(arm, dt, pos, rotation, flex, point, fast, grip, salute, neck, id){
 const {up,lo,hand,wrist,side}=arm
 if(!up || !lo || !hand)return
 smoothTo(wrist,pos,fast?85:22,dt)
 P.copy(wrist).sub(up.position)
 let distance=clamp(P.length(),.04,1.0395)
 P.normalize()
 B.set(side*.92,-.9,-.35);B.addScaledVector(P,-P.dot(B)).normalize()
 L.copy(P).multiplyScalar(distance*.5).addScaledVector(B,Math.sqrt(.52*.52-distance*distance*.25))
 P.multiplyScalar(distance).sub(L)
 arm.orient.slerp(rotation,1-Math.exp(-(fast?68:25)*dt))
 W.copy(arm.orient)
 arm.raise=mix(arm.raise,salute,1-Math.exp(-dt*42))
 if(arm.raise<.0002)arm.raise=0
 if(arm.raise>.9998)arm.raise=1
 if(arm.raise){
   // Anchor the index to the moving temple. Solve backwards from that
   // contact so the wrist and forearm stay on the same line at attention.
   const w=arm.raise,arc=4*w*(1-w)
   saluteRot.copy(neck.quaternion).multiply(salutePlane)
   edge.set(-.575,.133,saluteDepth[id]).applyQuaternion(neck.quaternion).add(neck.position)
   toward.copy(fore).applyQuaternion(neck.quaternion)
   lifted.copy(fingertip).multiplyScalar(hand.scale.x).applyQuaternion(saluteRot)
   edge.sub(lifted).addScaledVector(toward,-.685).sub(up.position)
   L.lerp(edge,w)
   L.x-=arc*.235
   L.z+=arc*.073
   P.lerp(toward.multiplyScalar(.685),w)
   P.y+=arc*.09
   P.z+=arc*.14
   W.slerp(saluteRot,w)
 }
 arm.upperLength(L.length())
 arm.lowerLength(P.length())
 up.quaternion.setFromUnitVectors(down,L.normalize())
 Q.setFromUnitVectors(down,P.normalize())
 lo.quaternion.copy(up.quaternion).invert().multiply(Q)
 hand.quaternion.copy(Q.invert()).multiply(W)
 fingers(arm,dt,flex,point,grip)
}
export async function makePartner(id) {
 const [head,body]=await Promise.all([load('head'+id),load('body'+id)])
 const group=new T.Group(), doll=new T.Group(), neck=new T.Group(),perch=makePerch(id)
 group.add(doll,perch);doll.add(body,neck);neck.add(head)
 const face=makeFace(id);head.add(face.group)
 const arms=[makeArm(body,head,'L',-1),makeArm(body,head,'R',1)]
 const sprout=joint(head,'Sprout')
 const timings=timingsFor(id)
 const fluke=id===1&&joint(body,'TailR')
 const foxtail=id===1&&makeFoxtail(arms[1].hand)
 const foxMask=id===5&&makeFoxMask(head)
 const rotation=new T.Quaternion(),inverseDoll=new T.Quaternion()
 const em={happy:0,anger:0,sad:0,surprise:0,blush:0,closed:0,talk:0,gazeX:0,gazeY:0,
   think:0,panic:0,rally:0,wince:0,inspect:0,salute:0,smug:0,pout:0,rage:0,proud:0,fluff:0,brag:0,wink:0}
 let reaction='',age=9, dur=0, amplitude=0, anim=0, bubbleTime=0, hopLag=0
 function react(key,intensity=1){reaction=key;age=0;dur=timings[key]||1;amplitude=intensity;bubbleTime=dur*.54}
 function update(t,dt,opt={}){
  const {menu=false,lookX=0,lookY=0,recoil=0,still=false,slapReach=0,ads=0,hop=0}=opt
  // Keep the longer viewer routine out of the sight line of a live round.
  const last=age,k=reaction
  age+=dt*(menu?1:k==='fluff'?2.78:k==='brag'?1.83:k==='mask'?2.48:k==='lucky'?1.58:1)
  anim+=dt; const a=age,e=smooth(a/.105)*smooth((dur-a)/.23)
  // The perch travels with the gun. Let the ears follow the hop a beat
  // later and the rider compress on landing, including on a quick release.
  hopLag=menu||still?0:mix(hopLag,hop,1-Math.exp(-dt*17))
  const land=Math.max(0,hopLag-hop), focus=ads*(1-e), lean=(opt.lean||0)*(1-.73*ads)
  const is=key=>k===key?e:0, happy=is('hit')+is('win')+is('cheer')+is('laugh')+is('shy'),palm=is('palm')+is('lose'),slap=is('slap'),wave=is('wave'),laugh=is('laugh'),angry=is('angry')+slap
  const soft=is('miss'), blush=happy*(id===1?1:.8),ashamed=is('shy')
  const think=is('think'),panic=is('panic'),rally=is('rally'),wince=is('wince'),inspect=is('inspect')
  const smug=is('smug'),pout=is('pout'),rage=is('rage'),proud=is('proud')
  const bow=id===1?is('salute')*(1-smooth((a-.34)/.28)):0
  const salute=(is('salute')-bow)*smooth(a/.245)
  const fluff=id===1?is('fluff'):0,brag=id===1?is('brag'):0
  const peer=fluff*(1-smooth((a-1.11)/.49)),giggle=fluff*smooth((a-3.13)/.24)
  const sweep=fluff*smooth((a-1.33)/.45)*smooth((3.30-a)/.39)
  const flick=sweep*Math.sin((a-1.94)*7.2)
  const wiggle=fluff*sin(10.3*a),wag=brag*sin(11*a)
  const follow=sweep*sin((a-2.056)*7.2)
  const taDa=brag*smooth((a-1.19)/.14)*smooth((2.09-a)/.19)
  const mask=id===5?is('mask'):0,lucky=id===5?is('lucky'):0
  const cover=mask*smooth((a-.42)/.43)*smooth((2.08-a)/.35)
  const peek=mask*smooth((a-1.88)/.26),tilt=cover*sin((a-.98)*5.5)
  const paw=lucky*(Math.exp(-((a-.37)**2)/.012)+Math.exp(-((a-.81)**2)/.014))
  const wish=lucky*smooth((a-1.04)/.28)
  if(menu&&opt.cue){
    if(sweep)for(const beat of [1.94,2.38,2.81])if(last<beat&&a>=beat)opt.cue('swish',beat===2.38?-1:1)
    if(brag&&last<1.23&&a>=1.23)opt.cue('taDa')
    if(mask&&last<1.95&&a>=1.95)opt.cue('peek')
  }
  // Tie the arms, head, and hair to the same beats, with a delayed follow-through.
  const flutter=sin(a*23),pump=sin(a*15-1),tremble=sin(a*32),huff=Math.max(0,sin(a*14-.9))
  const push=smooth((a-.13)/.16)*(1-smooth((a-.49)/.29)),flinch=wince*(1-smooth((a-.29)/.42))
  const emphasis=panic*Math.abs(flutter)+rally*(.65+.35*pump)+rage*Math.abs(tremble)*.54
  const contact=think+wince+inspect+salute+smug
  const idle=still?0:(1-e)*(1-ads)*Math.pow(Math.max(0,sin(anim*1.67+id)),8)
  let u=t*(1+id*.044)+id, nod=sin(u*2.39), bounce=Math.max(0,sin(Math.min(a,.36)*pi/.36))*happy, hype=is('cheer')||is('win')
  const facing=menu?1:clamp(e*(k==='hit'?.75:1)+.04),swing=k==='slap'?Math.max(0,smooth((a-.34)/.17)-smooth((a-1)/.26)):0
  const lift=still?0:.025*nod-.17*palm+.097*bounce+.065*hype*Math.abs(sin(a*9))-.025*recoil+.082*wave-.048*focus-.135*land
    +.119*emphasis+.085*proud+.045*salute-.081*think-.145*wince+.062*inspect*push-.072*pout*huff+.026*smug*flutter
    -.13*bow+.088*brag+.03*wag+.101*taDa+.05*peer+.08*giggle*Math.abs(sin(14*a))
    -.105*cover+.136*peek*smooth((2.53-a)/.42)+.085*paw-.075*wish
  doll.position.y=lift*.43
  doll.rotation.x=.052*focus+.069*hop+.09*land-.066*proud+.045*think+.058*rage-.054*flinch
    +.08*bow-.065*brag+.062*sweep
  doll.rotation.z=(menu?-.04:0)+.025*sin(u*1.7)+lean*.23+.082*hype*sin(a*12)+.13*swing
    +.075*panic*flutter+.064*rally*pump-.053*pout+.043*smug+.035*wag-.044*flick-.04*peer
    -.078*tilt+.049*paw+.072*peek
  inverseDoll.copy(doll.quaternion).invert()
  // During the lunge the rider leaves her seat. Keep its mount on the rifle.
  if(slapReach&&opt.perch){
    perch.position.subVectors(opt.perch,group.position)
      .applyQuaternion(W.copy(group.quaternion).invert()).divideScalar(group.scale.x)
  }else perch.position.set(0,0,0)
  perch.rotation.y=-.18*slapReach
  perch.scale.setScalar(slapReach&&opt.rider?opt.rider/group.scale.x:1)
  const headY=1.88+lift*.58
  const both=hype+panic+rally
  neck.position.set(.18*wave,headY,.005-.075*both+.11*palm+.14*slap)
  neck.rotation.order='YXZ'
  neck.rotation.y=(menu?.50:.045)+.058*sin(u*1.25)+.12*lookX+(menu?0:.38*facing)-palm*.21-.22*swing-.115*focus
  neck.rotation.x=(menu?-.13:-.04)+.036*nod+.047*recoil+.31*palm-.14*bounce-.08*lookY-.18*laugh+.11*angry
  neck.rotation.z=(menu?.065:0)+.056*sin(u*1.73)-.14*soft-.15*wave+.19*ashamed-.18*slap+.12*laugh*sin(a*21)+lean*.38
  neck.rotation.y=mix(neck.rotation.y,.12,.8*contact)-.21*both+.105*panic*flutter+.23*pout-.065*rage*tremble
  neck.rotation.x+=.12*think-.15*panic+.17*flinch+.13*inspect*(1-push)+.085*salute*push-.17*proud-.095*pout+.12*rage
  neck.rotation.z+=.208*think-.18*smug+.1*rally*pump-.125*pout+.057*rage*tremble
  if(id===1){
   neck.rotation.y+=.36*peer+.094*follow+.036*wag
   neck.rotation.x+=.12*bow-.095*peer-.19*brag+.056*taDa+.089*sweep-.09*giggle
   neck.rotation.z+=.117*idle-.14*peer+.03*wiggle+.042*wag+.144*giggle+.05*salute
  }
  if(salute){
    neck.rotation.y=mix(neck.rotation.y,menu?.42:.43,salute)
    neck.rotation.x=mix(neck.rotation.x,-.032+.025*push,salute)
    neck.rotation.z*=1-.96*salute
  }
  if(id===3)neck.rotation.x+=.067*idle
  if(id===4)neck.rotation.y+=.13*idle
  if(id===5){
    neck.rotation.y+=.135*tilt-.085*lucky+.08*peek
    neck.rotation.x+=.094*cover-.066*peek+.052*paw+.12*wish
    neck.rotation.z+=.095*idle-.14*tilt+.093*peek-.13*lucky+.082*paw
    foxMask?.(dt,cover,-.05*nod+.31*tilt-.24*paw+.17*recoil,nod)
  }
  const tar={wink:0,happy:clamp(happy+.58*wave+(menu?.18:0)),anger:clamp(angry+.43*palm*(id===0||id===3)),sad:clamp(soft+.7*palm*(id!==0)+.24*ashamed),surprise:clamp(soft*.4+wave*.15),blush:clamp(blush+.3*wave),closed:clamp(palm+ashamed*.42+laugh+hype*.88+happy*(amplitude>.7?.82:.05)*smooth((.4-a)/.14)),talk:(k==='slap'?.68:.39)*e*clamp((bubbleTime-a)*12)*(.62+.38*sin(31*a)),gazeX:menu?lookX*.55:(-.61+lookX*.61)*(1-facing),gazeY:menu?lookY*.55:(.33+lookY*.3)*(1-facing)}
  tar.anger+=.18*focus
  tar.surprise+=.38*hop*(1-e)
  tar.gazeX=mix(tar.gazeX,-.84+.28*lookX,focus)
  Object.assign(tar,{think,panic,rally,wince,inspect,salute,smug,pout,rage,proud})
  Object.assign(tar,{brag,fluff})
  tar.happy=clamp(tar.happy+.94*rally+.48*salute+.73*smug+.92*proud)
  tar.anger=clamp(tar.anger+.21*inspect+.42*pout+rage)
  tar.sad=clamp(tar.sad+.36*think+.37*panic+.63*wince+.42*pout)
  tar.surprise=clamp(tar.surprise+panic+.15*think+.21*rally)
  tar.blush=clamp(tar.blush+.42*panic+.58*rally+.63*smug+.66*pout+.51*rage+.78*proud)
  tar.closed=clamp(tar.closed+flinch+.78*rally*smooth((pump-.13)/.76)+.5*proud*push+.21*inspect)
  tar.talk=clamp(tar.talk+.4*panic+.36*rage+.28*rally)
  tar.gazeX=clamp(tar.gazeX-.71*think+.42*panic*flutter-.84*pout+.26*smug,-1,1)
  tar.gazeY=clamp(tar.gazeY+.73*think+.32*pout-.23*inspect,-1,1)
  if(id===1){
   tar.happy=clamp(tar.happy+.71*bow+.94*giggle+.34*brag+.25*salute)
   tar.closed=clamp(tar.closed+bow+giggle)
   tar.blush=clamp(tar.blush+.52*is('salute')+.42*fluff+.36*giggle+.66*brag)
   tar.gazeX=mix(tar.gazeX,.86*peer+.84*follow+.13*wiggle,fluff)
   tar.gazeY=mix(tar.gazeY,.68*peer-.38*sweep-.48*brag,fluff+brag)
   tar.talk=mix(tar.talk,taDa*(.87+.13*sin(21*a))+.56*giggle,brag+fluff+is('salute'))
   if(fluke){
    fluke.rotation.z=.09*sin(u*2.7)+.09*(happy+fluff)+.14*brag+.32*wag+.16*salute+.1*wiggle+.17*happy*sin(a*16)
    fluke.rotation.y=.076*sin(u*2.7-.64)+.083*brag*sin(a*11-.8)
   }
  }
  if(id===5){
   tar.wink=peek*smooth((2.73-a)/.17)+lucky*smooth((a-.62)/.12)*smooth((1.12-a)/.17)
   tar.happy=clamp(tar.happy+.66*peek+.42*lucky)
   tar.blush=clamp(tar.blush+.45*mask+.42*peek+.64*lucky)
   tar.gazeX=mix(tar.gazeX,.74,mask*smooth((.8-a)/.38))
   tar.gazeY=mix(tar.gazeY,.86,mask*smooth((.71-a)/.21))
   tar.closed=clamp(tar.closed+cover+wish*smooth((1.77-a)/.25))
   tar.talk=mix(tar.talk,.15*paw,lucky+mask)
  }
  for(const key in em)em[key]=mix(em[key],tar[key],1-Math.exp(-dt*26))
  face.update(t,dt,em)
  if(sprout)sprout.rotation.z=.13*sin(u*3.1)+.24*recoil+.36*hopLag-.19*hop+.24*think+.32*panic*sin(a*23-1)-.2*pout+.16*rage*sin(a*32-.8)
  if(sprout&&id===1)sprout.rotation.z+=.16*fluff*sin(10.3*a-.73)+.16*brag*sin(11*a-.7)-.16*salute
  const pointWeight=menu?0:1-smooth(ads*1.55)
  for(const arm of arms){
   const {side:s,leg,ear,tail}=arm
   // Advance the shoulder so a raised forearm passes in front of the hair.
   const raised=both+(s<0?wave:0)
   if(arm.up){
    arm.up.position.x=s*(.45+.128*raised+(s<0?.092*salute+.04*(1-e)*pointWeight:0))
    arm.up.position.y=.8+(s<0?.172*salute:0)
    arm.up.position.z=.02+.206*raised+(s<0?.316*salute+.09*inspect:0)
   }
   if(leg){
    leg.rotation.x=-.14+s*.17*sin(3.2*u)*(1-.7*ads)+.23*hype*sin(a*13)-(.51+.2*s)*hop+.32*land
      +s*(.47*panic*flutter+.44*rally*pump+.18*rage*tremble+.12*smug)-.35*wince-.2*proud
      -(s===1?.71*pout*huff:.25*think)-.28*(id===2?idle:0)*s*sin(u*11)
      +s*(.17*wag+.2*fluff*sin(6.7*a))-.23*brag-.23*giggle
    leg.rotation.z=s*(.147*hop+.13*panic+.08*rage+.065*proud)
   }
   if(ear)ear.rotation.z=s*(.038*sin(u*3+s)-.17*happy+.39*palm+.13*soft+.06*recoil+.133*wave*sin(16*a)+.3*hopLag-.18*hop
     +.42*wince+.16*rally*sin(a*15-2)+.32*rage+.19*panic*sin(a*23-.8)-.115*proud+.1*think+(id===0&&s===1?.15*idle*sin(14*u):0))
   // The locks swing back from their ties and settle behind the wrist.
   if(tail){
    arm.hairLift=Math.max(raised,arm.hairLift*Math.exp(-dt*3))
    const offset=id===4?.18:0
    tail.rotation.x=offset+arm.hairLift*((id===3?.49:id===4?.72:id===5?.21:.16)-offset)
   }
   if(tail)tail.rotation.z=s*(.068*sin(u*2.8+s)+.14*bounce+.1*recoil+.21*hopLag-.27*hop+.12*inspect*push+.21*pout*huff+.15*smug*sin(9*a))
   if(id===1){
    if(ear)ear.rotation.z+=s*(.17*bow-.13*salute+.122*wiggle+.164*wag-.13*giggle)
    if(tail)tail.rotation.z+=s*(.035*sin(u*2+s)+.065*brag*sin(a*11-1)+.05*fluff*sin(a*7.2-1))
   }
   if(id===5){
    if(tail){
     tail.rotation.z+=s*(.08*peek+.115*paw)+.082*mask*sin((a-.14)*5.5)-.056*idle
     tail.rotation.x+=.025+.034*sin(2.8*u-.58)+.115*hopLag-.048*cover
    }
    if(leg)leg.rotation.x+=s*.14*lucky*sin(14*a)-.21*peek
   }
   let pos=V(s*.375,.419,.611).sub(doll.position).applyQuaternion(inverseDoll),flex=.88,point=0,grip=1
   rotation.setFromEuler(E.set(.53,-s*3.13,0,'YXZ')).premultiply(inverseDoll)
   if(s<0&&pointWeight>0){
    let reach=clamp(.19+.75*lookY+.23*lookX,-.12,.8)
    const clearance=id===3?.87:id===1?.79:.65
    pos.lerp(P.set(-1.47+.06*lookX,.962+reach*.70+.027*nod,clearance+.09*lookX),pointWeight)
    rotation.slerp(W.setFromEuler(E.set(-.19,.43,-1.83-reach*.96,'YXZ')),pointWeight)
    flex=mix(flex,1,pointWeight);point=pointWeight;grip=1-pointWeight
   }
   if(e>.001){
    let target,rot,fold=.18,extend=0
    if(s<0&&slap){
      const [x,y,z,rz,ry]=blendPose([[0,-.8,.62,.47,-1.3,0],[.28,-1.22,1.29,.21,-2.36,.3],[.43,-1.35,1.18,.06,-1.9,.55],[.55,-.58,1.14,1.01,-2.18,1.32],[.68,.39,1.06,.53,1.77,1.58],[.87,.36,1.08,.61,1.87,1.54],[.99,-.48,1.06,1.04,-1.96,1.24],[1.13,-1.39,1.03,.22,-1.5,.4],[1.39,-1.24,.94,.33,-1.62,0]],a)
      target=V(x,y,z);rot=[0,ry,rz];fold=0
      arm.hand?.scale.setScalar(1+1.63*(Math.exp(-((a-.56)**2)/.005)+Math.exp(-((a-.992)**2)/.005)))
   }else if(slap){target=V(.77,.44,.49);rot=[-.43,-2.71,.32];fold=.97}
    else if(mask){
      // A tiny shrug while concealed, then both paws pop up on the reveal.
      const reach=s===1?mask*smooth((1.10-a)/.28):0
      target=V(s*(.75+.32*peek+.1*reach),.69+.38*cover+.45*peek+.51*reach+s*.095*tilt,.72+.18*peek+.14*reach)
      rot=[-.31,-s*(2.45-.95*peek),s*(2.35+.48*reach-.27*peek)]
      fold=.87-.68*peek-.44*reach
    }
    else if(lucky){
      const beckon=s<0?1-wish:0
      target=V(s*(.46+.42*beckon-.32*wish),.76+beckon*(.55-.18*paw)+.16*wish,.79+.15*beckon)
      rot=[-.22-.9*paw*beckon,-s*(2.56-.18*beckon),s*(2.5+.47*beckon-.35*wish)]
      fold=.88-.35*beckon+.3*paw*beckon-.73*wish
    }
    else if(palm&&s<0){
      target=id===3?V(-.27,1.11,1.29):V(-.055,1.232,1.069)
      rot=id===3?[-.35,3.08,2.70]:[-.17,3.01,2.71];fold=.08
    }
    else if(wave&&s<0){target=V(-1.5+.45*ads,1.22,.99);rot=[-.16,.48,-2.51+.31*sin(16*a)];fold=.05+.035*sin(16*a)}
    else if(think&&s<0){target=V(.07,.914+.039*sin(a*9),.79);rot=[-.35,2.83,2.88];fold=.91;extend=.48}
    else if(panic){
      target=V(s*(1.28-.29*ads),.94+s*.39*flutter,1.04)
      rot=[-.19,.34,s*(2.27+.54*s*sin(a*23-.45))];fold=.05
    }
    else if(rally){
      target=V(s*(.99-.14*ads),1.04+s*.35*pump,1.03)
      rot=[-.23,-s*.86,s*(2.77+s*.19*pump)];fold=1
    }
    else if(wince){
      target=V(s*(.34+.084*(1-flinch)),1.28-.18*(1-flinch),1.14)
      rot=[-.22,-s*3.08,s*3.05];fold=.025
    }
    else if(inspect&&s<0){
      target=V(.116,1.12+.26*push,1.13)
      rot=[-.36,2.91,-2.56];fold=.81;extend=1
    }
    else if(fluff&&s>0){
      // Raise, study, then brush across the lens. During play keep the
      // wrist by her shoulder and only swish on the outside of the rifle.
      target=V(1.25-(menu?.49:.12)*sweep+.15*flick,.967+.067*wiggle+.084*sweep,.54+(menu?.38:.12)*sweep)
      rot=[.34+.215*wiggle-.29*sweep,2.03+(menu?.56:.18)*flick-.115*sweep,-1.49+(menu?1.03:.49)*sweep]
      fold=.96
    }
    else if(brag||(id===1&&is('salute'))){
      target=V(s*.624,.583+.047*taDa,.163);rot=[.23,-s*2.23,s*.83];fold=.92
    }
    else if(smug&&s<0){
      target=V(.079,.976+.04*flutter,.953)
      rot=[-.1,2.77,3.04];fold=.99;extend=1
    }
    else if(pout){target=V(-s*.23,.656+s*.108,.526+s*.085);rot=[.02,-s*2.91,s*1.46];fold=.82}
    else if(rage){target=V(s*.73,.922+.111*tremble,.81);rot=[-.29,-s*.47,s*2.99];fold=1}
    else if(proud){target=V(s*.49,.444,.36);rot=[.28,-s*2.19,s*.67];fold=.88}
    else if(ashamed||laugh){target=V(s*(laugh?.22:.28),1.275,.93);rot=[-.24,-s*2.7,s*2.95];fold=ashamed?.62:.35}
    else if(hype){target=V(s*(1.23-.23*ads),1.14+.19*sin(14*a),1.03);rot=[-.45,-s*.4,s*2.47];fold=.9}
    else if((happy||soft||angry)&&s<0){target=V(-.74,.94+.15*bounce,.82);rot=[-.74,1.8,-2.92];fold=1}
    if(target){
      grip=mix(grip,fluff&&s>0?1:0,e)
      pos.lerp(target,e)
      // Bring the glove around Rei's low sidelocks on the way off and back to the rail.
      if(id===4)pos.z+=.94*raised*(1-raised)
      rotation.slerp(W.setFromEuler(E.set(...rot,'YXZ')),e)
      flex=mix(flex,fold,e)
      point=mix(point,extend,e)
    }
   }
   if(arm.hand&&(!slap||s>0))arm.hand.scale.setScalar(1+.47*wince+.23*panic+.19*rally+.27*rage+(s<0?.61*palm+.42*point+.39*wave+.29*salute:0))
   solve(arm,dt,pos,rotation,flex,point,slap||focus>.55,grip,s<0?salute:0,neck,id)
  }
  if(foxtail)foxtail(a,fluff*smooth((a-.07)/.24)*(menu?1:.72-.17*ads),menu?sweep:0)
 }
 return {id,group,head,body,neck,update,react,face}
}
