import {makePodium} from './podium.js'
import {packet,cleanName} from '../shared/protocol.js'

async function request(data,mode){
 const opts={cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(7200)}
 if(data)Object.assign(opts,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const res=await fetch('/api/range'+(data?'':'?mode='+mode),opts)
 if(!res.ok){
   const err=Error('Leaderboard request failed')
   err.status=res.status
   throw err
 }
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Local game')
 return res.json()
}
async function sendProof(ticket,proof,final){
 const {ms,score,events}=proof
 const bytes=new TextEncoder().encode(packet(ticket,ms,score,events))
 const hash=await crypto.subtle.digest('SHA-256',bytes)
 const checksum=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
 const body={action:final?'finish':'check',ticket,ms,score,events,checksum}
 let reply
 try{reply=await request(body)}
 catch(e){
  if(e.status&&e.status<500)throw e
  await new Promise(resolve=>setTimeout(resolve,300))
  reply=await request(body)
 }
 if(reply.checksum!==checksum||(!final&&!reply.ticket))throw Error('No matching confirmation')
 return reply
}
function nickname(){
 const words=['Mochi','Bento','Panda','Wasabi','Pixel','Ramen','Dango','Peach','Miso','Pocky','Sushi','Udon']
 return words[Math.floor(Math.random()*words.length)]+'-'+Math.floor(1000+Math.random()*9000)
}
export function leaderboard(settings,save,isMenu){
 let generation=0,active,playerId=null
 const boards=[]
 settings.name=cleanName(settings.name)||nickname()
 save()
 const podium=makePodium({
  initialName:settings.name,onRefresh:refresh,
  onSave(name){name=cleanName(name);if(!name)return false;settings.name=name;save();return true}
 })
 function show(mode,status){
  podium.render({mode,...boards[mode],name:settings.name,playerId,status})
 }
 async function refresh(){
  if(!isMenu()||document.hidden)return
  const mode=settings.mode,id=++generation
  show(mode,boards[mode]?'online':'loading')
  try{
   const result=await request(null,mode)
   if(result.mode!==mode||!Array.isArray(result.rows))throw Error('Bad standings')
   if(id!==generation||mode!==settings.mode)return
   playerId=result.playerId
   boards[mode]={rows:result.rows,online:result.online}
   show(mode,'online')
  }catch{if(generation===id)show(mode,'offline')}
 }
 window.addEventListener('online',refresh)
 document.addEventListener('visibilitychange',refresh)
 setInterval(refresh,12000)
 function start(){
  generation++
  const session=active={mode:settings.mode,seed:null,ticket:null,queue:Promise.resolve()}
  const {name,mode,id:partner}=settings
  request({action:'start',mode,partner,name}).then(({seed,ticket,playerId:id})=>{
    if(active!==session||!Number.isInteger(seed)||!ticket)return
    session.seed=seed;session.ticket=ticket;playerId=id
  }).catch(()=>{})
 }
 function checkpoint(proof){
  const s=active
  if(!s?.ticket)return
  s.queue=s.queue.then(async()=>{
   if(s.ticket)s.ticket=(await sendProof(s.ticket,proof,false)).ticket
  }).catch(()=>{s.ticket=null})
 }
 async function finish(proof,el){
  const s=active
  try{
   if(!s||!proof)throw Error('Practice only')
   await s.queue
   if(!s.ticket)throw Error('Missing checkpoint')
   const result=await sendProof(s.ticket,proof,true)
   if(!result.verified||!result.receipt||result.score!==proof.score)throw Error('No confirmation')
   boards[s.mode]=null
   if(isMenu())refresh()
   const rank=result.rank?' · Best #'+result.rank:''
   el.dataset.state='ok'
   el.querySelector('b').textContent='Verified'+rank
   el.querySelector('code').textContent=result.receipt
   el.title='Server verified all five checkpoints and the final score. Confirmation '+result.receipt
   return result
  }catch{
   el.dataset.state='local'
   el.querySelector('b').textContent='Practice only · Score unverified'
   el.querySelector('code').textContent=''
   return null
  }
 }
 return {start,refresh,checkpoint,finish,getSeed:()=>active?.seed??null}
}
