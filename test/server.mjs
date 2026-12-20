// node --test test/server.mjs. No credentials, real storage, or network required.
import test from 'node:test'
import assert from 'node:assert/strict'
import {webcrypto, randomBytes} from 'node:crypto'
import {PerspectiveCamera, Vector3} from 'three'
import {service, Rejected} from '../server/service.js'
import {repository} from '../server/storage.js'
import {packet} from '../shared/protocol.js'
import {SPAWN,SHOT,EXPIRE,viewEvent,cameraView,targetSequence,difficulties} from '../shared/round.js'

function memory(){
  // Reads return independent snapshots, just like separate server instances.
  const entries=new Map()
  return {
    conflicts:0,
    async read(key){
      return structuredClone(entries.get(key)??{etag:null,value:null})
    },
    async write(key,value,etag){
      const actual=entries.get(key)?.etag??null
      if(actual!==etag){this.conflicts++;return false}
      entries.set(key,{etag:String(Number(actual)+1),value:structuredClone(value)})
      return true
    }
  }
}

function sandbox(t){
  let now=Date.UTC(2026,0,1)
  t.mock.method(Date,'now',()=>now)
  const store=memory(),repo=repository(store)
  const api=service({repo,secret:randomBytes(32).toString('hex'),now:()=>now})
  return {api,repo,store,advance:ms=>{now+=ms}}
}

const user={name:'  Jo  Jo  ',mode:0,partner:1}
const view=(type,ms,x,y)=>viewEvent(type,ms*1000,1,1120,700,0,.108,1,x,y)
function history(seed){
  // Project one stationary Easy target with Three.js, score one bullseye
  // at 500 ms, then let all remaining targets expire naturally.
  const first=view(SPAWN,0)
  const target=targetSequence(seed,difficulties[0])(cameraView(first))
  const cam=new PerspectiveCamera(60,1120/700,.04,240)
  cam.rotation.set(.108,0,0,'YXZ')
  cam.position.set(0,1.65,0)
  cam.updateMatrixWorld()
  const p=new Vector3(target.x,target.y,target.z).project(cam)
  const events=[first,view(SHOT,500,p.x,p.y)]
  for(let ms=600;ms<30000;ms+=3400){
    events.push(view(SPAWN,ms))
    if(ms+3300<30000)events.push([EXPIRE,(ms+3300)*1000])
  }
  return events
}

async function request(ticket,ms,history,score=192){
  const events=history.filter(e=>e[1]<=ms*1000)
  const bytes=new TextEncoder().encode(packet(ticket,ms,score,events))
  const checksum=Buffer.from(await webcrypto.subtle.digest('SHA-256',bytes)).toString('hex')
  return {action:ms===30000?'finish':'check',ticket,events,ms,score,checksum}
}
const rejected=(pending,message,status=400)=>assert.rejects(pending,
  e=>e instanceof Rejected&&e.message===message&&e.status===status)

test('five checkpoints, one verified score, idempotent retry and single-use finish',async t=>{
  const {api,advance}=sandbox(t)
  const {data,cookie}=api.start(user)
  const events=history(data.seed)
  let ticket=data.ticket
  for(let ms=5000;ms<30000;ms+=5000){
    advance(5000)
    const req=await request(ticket,ms,events)
    const ack=await api.submit(req,cookie)
    assert.equal(ack.checksum,req.checksum)
    assert.notEqual(ack.ticket,ticket)
    ticket=ack.ticket
    const board=await api.list(0,cookie)
    assert.equal(board.online,1)
    assert.deepEqual(board.rows,[])
  }
  advance(5000)
  const req=await request(ticket,30000,events)
  const result=await api.submit(req,cookie)
  assert.equal(result.verified,true)
  assert.ok(result.receipt)
  assert.equal(result.rank,1)
  assert.equal(result.score,192)
  assert.equal(result.checksum,req.checksum)
  assert.deepEqual(await api.submit(req,cookie),result)
  await rejected(api.submit(await request(ticket,30000,[...events,view(SHOT,29500,-1,1)]),cookie),'consumed',409)
  const board=await api.list(0,cookie)
  assert.equal(board.online,0)
  assert.equal(board.rows.length,1)
  assert.equal(board.rows[0].name,'Jo Jo')
  assert.equal(board.rows[0].id,data.playerId)
  assert.equal(board.rows[0].acc,100)
  assert.equal(board.rows[0].combo,1)
  assert.equal(board.rows[0].score,192)
  assert.deepEqual((await api.list(1,cookie)).rows,[])
})

test('anonymous identity is bound to the signed profile and round',async t=>{
  const {api,advance}=sandbox(t)
  for(const bad of [{mode:3},{partner:-1},{partner:6},{partner:5.5},{name:'<tag>'},{name:'  '},{name:'a'.repeat(17)}])
    assert.throws(()=>api.start({...user,...bad}),Rejected)
  const {data,cookie}=api.start(user)
  const second=api.start(user,cookie)
  assert.equal(second.data.playerId,data.playerId)
  assert.notEqual(second.data.ticket,data.ticket)
  assert.equal((await api.list(0,cookie)).playerId,data.playerId)
  assert.equal((await api.list(0,cookie.slice(0,-1))).playerId,null)
  assert.equal((await api.list(0,cookie+'.extra')).playerId,null)
  advance(5000)
  const req=await request(data.ticket,5000,history(data.seed))
  await rejected(api.submit(req,undefined),'profile',403)
  await rejected(api.submit(req,api.start(user).cookie),'profile',403)
  await rejected(api.submit({...req,ticket:req.ticket+'.other'},cookie),'ticket',403)
  await rejected(api.submit({...req,ticket:req.ticket.slice(1)},cookie),'ticket',403)
})

test('clock rejects premature, skipped, burst and expired submissions',async t=>{
  const {api,advance}=sandbox(t)
  const {data,cookie}=api.start(user)
  const events=history(data.seed)
  const first=await request(data.ticket,5000,events)
  await rejected(api.submit(first,cookie),'time')
  advance(30000)
  await rejected(api.submit(await request(data.ticket,30000,events),cookie),'sequence')
  await rejected(api.submit(await request(data.ticket,10000,events),cookie),'sequence')
  const ack=await api.submit(first,cookie)
  const next=await request(ack.ticket,10000,events)
  await rejected(api.submit(next,cookie),'time')
  advance(600000)
  await rejected(api.submit(next,cookie),'expired',409)
})

test('bad checksum, wrong score, impossible misses and rewritten history fail independently',async t=>{
  const {api,advance}=sandbox(t)
  const {data,cookie}=api.start(user)
  const events=history(data.seed)
  advance(5000)
  const first=await request(data.ticket,5000,events)
  await rejected(api.submit({...first,score:999},cookie),'checksum')
  await rejected(api.submit(await request(data.ticket,5000,events,999),cookie),'score')
  const tooQuick=[events[0],view(SHOT,100,-1,1),view(SHOT,101,-1,1)]
  await rejected(api.submit(await request(data.ticket,5000,tooQuick,0),cookie),'replay')
  const {ticket}=await api.submit(first,cookie)
  advance(5000)
  const changed=structuredClone(events)
  changed[0][3]++
  await rejected(api.submit(await request(ticket,10000,changed),cookie),'changed')
  const added=events.toSpliced(first.events.length,0,view(SHOT,4900,-1,1))
  await rejected(api.submit(await request(ticket,10000,added),cookie),'backdated')
  assert.ok((await api.submit(await request(ticket,10000,events),cookie)).ticket)
})

const entry=(id,score,acc=90,combo=4)=>({
  id,name:id,partner:0,score,acc,combo,time:Date.now(),receipt:'test-'+id+'-'+score
})
const run=(id,mode=1)=>({mode,run:id,end:Date.now()+600000})
test('concurrent writers preserve scores, tie breaks and one personal best per mode',async t=>{
  const {store,repo}=sandbox(t)
  const rows=[entry('A',100),entry('B',100,96),entry('C',100,96,7),entry('D',110)]
  await Promise.all(rows.map(row=>repository(store).post(run(row.id),row)))
  assert.ok(store.conflicts>0)
  const board=await repo.board(1)
  assert.deepEqual(board.rows.map(r=>[r.rank,r.id]),[[1,'D'],[2,'C'],[3,'B'],[4,'A']])
  assert.equal((await repo.post(run('lower'),entry('A',80))).improved,false)
  assert.equal((await repo.board(1)).rows[3].score,100)
  assert.equal((await repo.post(run('higher'),entry('A',120))).rank,1)
  assert.deepEqual((await repo.board(1)).rows.map(r=>r.id),['A','D','C','B'])
  await repo.post(run('easy',0),entry('B',50))
  assert.equal((await repo.board(0)).rows[0].score,50)
  assert.equal((await repo.board(1)).rows[3].score,100)
})

test('board retains just the top 100 and simultaneous retries share one result',async t=>{
  const {repo,store}=sandbox(t)
  for(let i=1;i<=100;i++)await repo.post(run('r'+i),entry('p'+i,i))
  const results=await Promise.all([repo,repository(store)].map(r=>r.post(run('winner'),entry('new',101))))
  assert.deepEqual(results[0],results[1])
  const low=await repo.post(run('new-low'),entry('slow',1))
  assert.equal(low.rank,null)
  const {rows}=await repo.board(1)
  assert.equal(rows.length,100)
  assert.equal(rows[0].score,101)
  assert.equal(rows.at(-1).score,2)
})

test('presence deduplicates tabs, ignores unrelated finishes and ages out stale clients',async t=>{
  const {repo,advance}=sandbox(t)
  await repo.heartbeat('A','s1')
  await repo.heartbeat('A','s2')
  await repo.heartbeat('B','s3')
  assert.equal((await repo.board(1)).online,2)
  await repo.heartbeat('B','other',true)
  assert.equal((await repo.board(1)).online,2)
  await repo.heartbeat('B','s3',true)
  assert.equal((await repo.board(1)).online,1)
  advance(20000)
  assert.equal((await repo.board(1)).online,0)
})
