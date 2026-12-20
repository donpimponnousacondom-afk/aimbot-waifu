import {repository} from '../server/storage.js'
import {service,Rejected} from '../server/service.js'
import {createHash} from 'node:crypto'
const repo=repository()
const limits=new Map()
function limited(req){
 const ip=req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown'
 const key=createHash('sha256').update(ip).digest('hex').slice(0,16),now=Date.now()
 if(limits.size>5000)limits.clear()
 let entry=limits.get(key)
 if(!entry||entry.until<now)limits.set(key,entry={until:now+60000,total:0})
 return ++entry.total>180
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cross-Origin-Resource-Policy','same-origin')
 const respond=(code,body)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(body))}
 try{
  if(limited(req))throw new Rejected('slow_down',429)
  const {list,start,submit}=service({repo,secret:process.env.AIMPOP_SCORE_KEY})
  const cookie=req.headers.cookie?.match(/(?:^|;\s*)__Host-aimpop=([^;]+)/)?.[1]
  if(req.method==='GET'){
   const mode=Number(new URL(req.url,'http://local').searchParams.get('mode')??1)
   return respond(200,await list(mode,cookie))
  }
  if(req.method!=='POST')throw new Rejected('method',405)
  if(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host))throw new Rejected('origin',403)
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new Rejected('type',415)
  if(Number(req.headers['content-length'])>160000)throw new Rejected('size',413)
  let input=req.body
  if(typeof input==='string')input=JSON.parse(input)
  if(!input||typeof input!=='object')throw new Rejected('format')
  if(input.action==='start'){
    const session=start(input,cookie)
    res.setHeader('Set-Cookie','__Host-aimpop='+session.cookie+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000')
    return respond(200,session.data)
  }
  if(!['check','finish'].includes(input.action))throw new Rejected('action')
  return respond(200,await submit(input,cookie))
 }catch(e){
  if(e instanceof Rejected)return respond(e.status,{error:e.message})
  if(e instanceof SyntaxError||e instanceof RangeError)return respond(400,{error:'format'})
  console.error('Leaderboard unavailable',e?.name)
  return respond(503,{error:'unavailable'})
 }
}
