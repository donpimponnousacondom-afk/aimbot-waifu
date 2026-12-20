import {createHash,createHmac,timingSafeEqual,randomBytes} from 'node:crypto'
import {verifyRound} from '../shared/round.js'
import {packet,cleanName} from '../shared/protocol.js'
export class Rejected extends Error{
 constructor(code,status=400){super(code);this.status=status}
}
function check(ok,code='invalid',status){if(!ok)throw new Rejected(code,status)}
const sha=s=>createHash('sha256').update(s).digest('hex')
const prefix=events=>sha(JSON.stringify(events))
const same=(a,b)=>typeof b==='string'&&Buffer.byteLength(b)===Buffer.byteLength(a)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
const rand=n=>randomBytes(n).toString('hex')
const modeOK=m=>Number.isInteger(m)&&m>=0&&m<3
export function service({secret,repo,now=Date.now}){
 if(!secret||secret.length<32)throw Error('Missing scoring key')
 const mac=(type,text)=>createHmac('sha256',secret).update(type+'\n'+text).digest('base64url')
 const sign=data=>{
  const body=Buffer.from(JSON.stringify(data)).toString('base64url')
  return body+'.'+mac('round-v1',body)
 }
 function open(ticket){
  check(typeof ticket==='string'&&ticket.length<1600,'ticket')
  const [b,s,...extra]=ticket.split('.')
  check(!extra.length&&same(mac('round-v1',b),s),'ticket',403)
  const data=JSON.parse(Buffer.from(b,'base64url'))
  check(now()<data.end,'expired',409)
  return data
 }
 function player(cookie){
  if(typeof cookie!=='string'||cookie.length>90)return null
  const [id,s,...rest]=cookie.split('.');if(rest.length)return null
  return /^[a-f0-9]{24}$/.test(id)&&same(mac('player-v1',id),s)?id:null
 }
 async function list(mode,cookie){
  check(modeOK(mode))
  return {mode,playerId:player(cookie),...await repo.board(mode)}
 }
 function start(input,cookie){
  const {mode,partner}=input,name=cleanName(input.name)
  check(modeOK(mode)&&Number.isInteger(partner)&&partner>=0&&partner<5&&name,'profile')
  const id=player(cookie)||rand(12),began=now()
  const run=rand(16),seed=randomBytes(4).readUInt32BE()
  const ticket=sign({id,run,mode,partner,name,seed,began,end:began+600000,seq:0,count:0,mark:began,ms:0})
  return {cookie:id+'.'+mac('player-v1',id),data:{ticket,seed,playerId:id}}
 }
 async function submit(input,cookie){
  const {ticket,events,ms,score,checksum}=input,final=input.action==='finish'
  const t=open(ticket),time=now()
  check(player(cookie)===t.id,'profile',403)
  check(Array.isArray(events)&&events.length>0&&events.length<=1200&&Number.isInteger(ms)&&Number.isInteger(score),'shape')
  check(final?t.seq===5&&ms===30000:t.seq<5&&ms>=(t.seq+1)*5000&&ms<=(t.seq+1)*5000+1000,'sequence')
  check(time-t.began>=ms-900&&time-t.mark>=1600,'time')
  check(same(sha(packet(ticket,ms,score,events)),checksum),'checksum')
  if(t.count){
   check(events.length>=t.count&&prefix(events.slice(0,t.count))===t.history,'changed')
   if(events.length>t.count)check(events[t.count]?.[1]>=t.ms*1000-500,'backdated')
  }
  let stats
  try{stats=verifyRound({seed:t.seed,mode:t.mode,partner:t.partner,events,ms,final})}
  catch{throw new Rejected('replay')}
  check(stats.score===score,'score')
  check(time-t.began>=ms+Math.max(0,stats.slaps-1)*1350-900,'time')
  const pulse=()=>repo.heartbeat(t.id,t.run,final).catch(()=>console.warn('Presence temporarily unavailable'))
  if(!final){
    if(t.seq%2===0)await pulse()
    return {ticket:sign({...t,mark:time,ms,seq:t.seq+1,count:events.length,history:prefix(events),checksum}),checksum}
  }
  const receipt=mac('receipt-v1',checksum).slice(0,16)
  const row={id:t.id,name:t.name,partner:t.partner,score,acc:stats.acc,combo:stats.combo,receipt,time}
  const [saved]=await Promise.all([score>0?repo.post(t,row):{rank:null,improved:false},pulse()])
  check(saved,'consumed',409)
  return {verified:true,checksum,receipt,score,rank:saved.rank,improved:saved.improved}
 }
 return {list,start,submit}
}
