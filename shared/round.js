// The game and verifier use the same arena geometry, hit test and point rules.
// Each event is a flat integer tuple [kind, game time in microseconds, ...].
// A target's coordinates, the outcome of a shot and points never come from the client.
export const difficulties=[
  {r:.76,life:3.3,span:.78,speed:0,amp:0},
  {r:.56,life:2.1,span:.94,speed:1.75,amp:.52},
  {r:.42,life:1.45,span:1,speed:2.75,amp:1.10}
]
export const SPAWN=0, SHOT=1, EXPIRE=2, RESIZE=3
const UNIT=1e6
const check=ok=>{if(!ok)throw new Error('Invalid round history')}
const within=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max
// IDs are stable in signed sessions and saved leaderboard rows.
export const validPartner=id=>within(id,0,5)
const quantize=x=>Math.round(x*UNIT)

// Camera angles in radians. A stationary cursor/touch shot also records its
// normalized screen coordinates. No device ID or raw mouse track is needed.
export function viewEvent(kind,at,flags,width,height,yaw,pitch,zoom,u=0,v=0){
  const e=[kind,at,flags,width,height,quantize(yaw),quantize(pitch),quantize(zoom)]
  if(kind===SHOT)e.push(quantize(u),quantize(v))
  return e
}
export function cameraView(e){
  const [,,flags,w,h,yaw,pitch,zoom]=e
  const y=yaw/UNIT,p=pitch/UNIT
  return {aspect:w/h,short:h<480,mouse:(flags&3)===0,touch:(flags&3)===2,reduced:!!(flags&4),
    cy:Math.cos(y),sy:Math.sin(y),cp:Math.cos(p),sp:Math.sin(p),
    zoom:zoom/UNIT,focal:(zoom/UNIT)/Math.tan(Math.PI/6)}
}
// Inverse of the camera's YXZ rotation. Z is positive in front of the camera.
function project(x,y,z,c){
  const forward=-c.sy*x-c.cy*z
  return {x:c.cy*x-c.sy*z,y:c.cp*(y-1.65)-c.sp*forward,z:c.sp*(y-1.65)+c.cp*forward}
}
export function targetSequence(seed,d){
  // The random stream only advances for spawns, independently of frame rate,
  // sound effects, particles or idle animations.
  let previousX=0,previousY=0
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  return c=>{
    let x,y,z,ok=false
    for(let i=0;i<40;i++){
      z=10.1+6.2*random()
      const span=Math.min(.59*c.aspect*z*.74,6.1)*d.span
      x=(2*random()-1)*span
      y=1.25+5.27*random()
      const p=project(x,y,-z,c)
      if(p.z<=0)continue
      const nx=.5*(1+p.x*c.focal/p.z/c.aspect),ny=.5*(1-p.y*c.focal/p.z)
      const padY=d.r*c.zoom/z
      const padding=(d.r*(c.touch?1.19:1)+d.amp*Math.min(1,c.aspect/.92))*.91*c.zoom/z/c.aspect
      if(nx<.04+padding||nx>.96-padding||ny<.14+padY||ny>.85)continue
      if(Math.hypot(previousX-x,previousY-y)<2.06)continue
      if(nx>.47-padding&&ny>.48-padY)continue
      if(nx>.5+.092/c.aspect-padding&&nx<.5+.43/c.aspect+padding&&ny>(c.aspect<1?.53:.315)-padY)continue
      if(ny<.223&&c.short)continue
      ok=true;break
    }
    if(!ok&&!c.mouse){x=-Math.min(3.1,c.aspect*z*.22);y=4.4}
    previousX=x;previousY=y
    return {x,y,z:-z,theta:random()*Math.PI*2}
  }
}
export function sampleTarget(target,d,age,aspect,touch,reduced){
  const q=target.theta+age*d.speed
  const a=Math.min(1,age/.082)
  return {
    x:target.x+Math.cos(q)*d.amp*Math.min(1,aspect/.92),
    y:target.y+Math.sin(q*1.23)*.38*d.amp,z:target.z,
    radius:d.r*(touch?1.19:1)*(reduced?1:.8+.2*a*a*(3-2*a))
  }
}
export function shotDistance(target,d,age,event){
  const c=cameraView(event)
  const point=sampleTarget(target,d,age,c.aspect,c.touch,c.reduced)
  const p=project(point.x,point.y,point.z,c)
  if(p.z<=0)return Infinity
  // Intersect the aim ray with the billboard's plane.
  const scale=p.z/(UNIT*c.focal)
  return Math.hypot(event[8]*scale*c.aspect-p.x,event[9]*scale-p.y)/point.radius
}
export function pointsFor(age,life,bull,streak){
  return 100+Math.round(50*(1-age/life))+(bull?50:0)+Math.min(100,(streak-1)*5)
}
function validateView(e,flags){
  check(e[2]===flags&&[0,1,2,4,5,6].includes(flags))
  check(within(e[3],1,65536)&&within(e[4],1,65536))
  check(within(e[5],-930000,930000)&&within(e[6],-290000,700000)&&within(e[7],UNIT,1580000))
  const fixed=(flags&3)!==0
  if(fixed)check(e[5]===0&&e[6]===108000&&e[7]===UNIT)
  if(e[0]===SHOT){
    check(within(e[8],-UNIT,UNIT)&&within(e[9],-UNIT,UNIT))
    if(!fixed)check(e[8]===0&&e[9]===0)
  }
}
export function verifyRound({seed,mode,partner,events,ms,final}){
  check(within(seed,0,4294967295)&&within(mode,0,2)&&validPartner(partner))
  check(within(ms,0,30000)&&(!final||ms===30000))
  check(Array.isArray(events)&&events.length>0&&events.length<=1200)
  const d=difficulties[mode],life=Math.round(d.life*UNIT),next=targetSequence(seed,d)
  const stats={score:0,hits:0,misses:0,bulls:0,expired:0,combo:0,slaps:0,acc:0}
  let flags,active=null,born=0,ready=0,prev=0,shot=-84000,streak=0,failed=0
  function fail(at){
    streak=0;failed++
    if(partner===0&&failed===3){
      stats.slaps++;failed=0;active=null;ready=at+50000
    }
  }
  for(const e of events){
    check(Array.isArray(e)&&within(e[0],0,3)&&e.length===[8,10,2,2][e[0]])
    const [kind,at]=e
    check(within(at,prev,Math.min(30000000,ms*1000+500)))
    prev=at
    if(kind===SPAWN){
      check(!active&&at>=ready&&at<=ready+UNIT)
      if(flags===undefined){
        check(at===0&&e[5]===0&&e[6]===108000)
        flags=e[2]
      }
      validateView(e,flags)
      active=next(cameraView(e));born=at
      continue
    }
    check(active)
    const age=at-born
    if(kind===EXPIRE){
      check(age>=life&&age<=life+UNIT)
      stats.expired++;active=null;ready=at+100000;fail(at)
    }else if(kind===RESIZE){
      check((flags&3)!==0&&age<life)
      active=null;ready=at+80000
    }else{
      check(at-shot>=84000&&age<life)
      validateView(e,flags)
      shot=at
      const dist=shotDistance(active,d,age/UNIT,e)
      if(dist>1.015){stats.misses++;fail(at);continue}
      active=null;ready=at+86000;failed=0;streak++;stats.hits++
      const bull=dist<=.29
      if(bull)stats.bulls++
      stats.combo=Math.max(streak,stats.combo)
      stats.score+=pointsFor(age/UNIT,d.life,bull,streak)
    }
  }
  // The last tick can run past 30s. Expiration is processed on earlier ticks.
  if(active)check(ms*1000-born<=life+500+(final?UNIT:0))
  else check(ms*1000-ready<=UNIT+500)
  stats.acc=stats.hits?Math.round(stats.hits*100/(stats.hits+stats.misses)):0
  return stats
}
