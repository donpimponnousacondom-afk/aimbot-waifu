import test from 'node:test'
import assert from 'node:assert/strict'
import {SPAWN,SHOT,EXPIRE,RESIZE,viewEvent,cameraView,targetSequence,sampleTarget,difficulties,verifyRound} from '../shared/round.js'

const angle=.108, seed=256, mode=1
const view=(kind,time,flags=0)=>viewEvent(kind,time,flags,1280,800,0,angle,1)
const spawn=view(SPAWN,0)
const verify=(events,ms=500,extra={})=>verifyRound({seed,mode,partner:0,ms,events,final:false,...extra})
const miss=at=>viewEvent(SHOT,at,0,1280,800,-.8,-.25,1)
const shot=(at,flags=0)=>{
  const d=difficulties[mode],c=cameraView(view(SPAWN,0,flags))
  const t=sampleTarget(targetSequence(seed,d)(c),d,at/1e6,c.aspect,c.touch,c.reduced)
  // Aim using the physical orientation of the target relative to the camera.
  const yaw=-Math.atan2(t.x,-t.z)
  const pitch=Math.atan2(t.y-1.65,Math.hypot(t.x,t.z))
  return viewEvent(SHOT,at,flags,1280,800,yaw,pitch,1)
}

test('replays multiple shots against one moving target and ignores a claimed score',()=>{
  const result=verify([spawn,miss(210000),shot(420000)],500,{score:100000})
  assert.deepEqual(result,{score:190,hits:1,bulls:1,combo:1,expired:0,acc:50,misses:1,slaps:0})
})
test('allows low FPS spawn delays, but checks trigger cooldowns and expiration',()=>{
  assert.equal(verify([spawn,miss(10000),shot(94000),view(SPAWN,240000)]).hits,1)
  for(const events of [
    [spawn,miss(10000),shot(93999)],
    [spawn,shot(100000),shot(300000)],
    [spawn,shot(100000),view(SPAWN,185999)],
    [spawn,[EXPIRE,150000]],
    [spawn,[EXPIRE,2100000],view(SPAWN,2199999)],
    [spawn,shot(2100000)],
    [spawn,[RESIZE,150000]],
    [spawn,shot(200000),view(SPAWN,1600000)]
  ])assert.throws(()=>verify(events,2300))
})
test('Yuzu pauses on her third mistake and then enforces the respawn delay',()=>{
  const events=[spawn,miss(100000),miss(200000),[EXPIRE,2100000]]
  assert.equal(verify(events,2100).slaps,1)
  assert.equal(verify(events,2100,{partner:3}).slaps,0)
  assert.throws(()=>verify([...events,view(SPAWN,2149999)],2200))
  assert.equal(verify([...events,view(SPAWN,2150000)],2200).expired,1)
})
test('rejects invalid views, timestamps and a single-frame submission',()=>{
  assert.throws(()=>verify([spawn],30000,{final:true}))
  assert.throws(()=>verify([spawn],500,{final:true}))
  assert.throws(()=>verify([spawn,shot(501000)]))
  assert.throws(()=>verify([spawn,view(SHOT,200000,2)]))
  assert.throws(()=>verify([spawn,miss(150000),miss(100000)]))
  for(const [idx,value] of [[2,8],[3,0],[4,Infinity],[5,-930001],[6,NaN],[7,1590000],[8,1],[9,null]]){
    const changed=shot(120000)
    changed[idx]=value
    assert.throws(()=>verify([spawn,changed]))
  }
})
test('replays a 30-second round including timeouts and a touch resize',()=>{
  const events=[view(SPAWN,0,2),[RESIZE,190000],view(SPAWN,270000,2)]
  for(let i=0;i<13;i++){
    events.push([EXPIRE,2370000+i*2200000],view(SPAWN,2470000+i*2200000,2))
  }
  assert.equal(verify(events,30000,{partner:2,final:true}).expired,13)
})
