import {get,put,BlobPreconditionFailedError} from '@vercel/blob'
import {setTimeout as delay} from 'node:timers/promises'

// The preview project uses a different prefix so test rounds can never rank.
const prefix=process.env.VERCEL_ENV==='production'?'live/v1/':'preview/v1/'
export const blobs={
 async read(key){
   const b=await get(prefix+key+'.json',{access:'private',useCache:false,abortSignal:AbortSignal.timeout(3800)})
   if(!b)return {value:null,etag:null}
   if(b.statusCode!==200||!b.blob.etag)throw Error('Storage unavailable')
   return {value:await new Response(b.stream).json(),etag:b.blob.etag}
 },
 async write(key,value,etag){
   try{
    await put(prefix+key+'.json',JSON.stringify(value),{
     access:'private',contentType:'application/json',addRandomSuffix:false,
     ...(etag?{ifMatch:etag}:{allowOverwrite:false}),abortSignal:AbortSignal.timeout(4000)
    })
    return true
   }catch(e){
    if(e instanceof BlobPreconditionFailedError||(!etag&&/already exists|overwrite/i.test(e.message)))return false
    throw e
   }
 }
}
const cmp=(a,b)=>b.score-a.score||b.acc-a.acc||b.combo-a.combo||a.time-b.time||a.id.localeCompare(b.id)
export function repository(store=blobs){
 const cache=new Map()
 async function view(key){
  const entry=cache.get(key)
  if(entry&&Date.now()-entry.at<2500)return entry.data
  const {value}=await store.read(key)
  cache.set(key,{data:value,at:Date.now()})
  return value
 }
 async function edit(key,apply,count=6){
  for(let n=0;n<count;n++){
   const {value,etag}=await store.read(key)
   const {data,result}=apply(value)
   if(!data)return result
   if(await store.write(key,data,etag)){
     cache.set(key,{data,at:Date.now()})
     return result
   }
   await delay(12+n*22+Math.random()*65)
  }
  throw Error('Concurrent updates')
 }
 async function board(mode){
  const [scores,seen]=await Promise.all([view('board-'+mode),view('active').catch(()=>undefined)])
  const rows=(scores?.rows||[]).map(({time,...row},i)=>({...row,rank:i+1}))
  const online=seen===undefined?null:Object.values(seen||{}).filter(x=>x[0]>Date.now()).length
  return {rows,online}
 }
 async function heartbeat(id,session,finished=false){
   // Deduplicate tabs on the same device. A dropped connection ages out.
   return edit('active',value=>{
    const now=Date.now(),data=Object.fromEntries(Object.entries(value||{}).filter(([,v])=>v[0]>now))
    if(finished){
      if(data[id]?.[1]!==session)return {}
      delete data[id]
    }else{
      if(data[id]?.[0]>now+11000)return {}
      data[id]=[now+17500,session]
    }
    return {data}
   },3)
 }
 async function post({mode,run,end},row){
  return edit('board-'+mode,old=>{
    const now=Date.now(),prior=old?.used?.[run]
    // Return the same receipt for a lost response. Never accept a second score.
    if(prior)return {result:prior.receipt===row.receipt?prior:null}
    const used=Object.fromEntries(Object.entries(old?.used||{}).filter(([,v])=>v.end>now))
    const rows=[...(old?.rows||[])]
    const previous=rows.findIndex(x=>x.id===row.id)
    const improved=previous===-1||cmp(row,rows[previous])<0
    if(improved){
      if(previous>=0)rows.splice(previous,1)
      rows.push(row)
    }else rows[previous]={...rows[previous],name:row.name}
    rows.sort(cmp)
    const rank=rows.findIndex(x=>x.id===row.id)+1
    const result={receipt:row.receipt,rank:rank<=100?rank:null,improved,end}
    used[run]=result
    return {result,data:{rows:rows.slice(0,100),used}}
  })
 }
 return {heartbeat,board,post}
}
