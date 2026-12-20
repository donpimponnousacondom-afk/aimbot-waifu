// Render the actual game sound engine, once per clip. No realtime playback.
const {chromium}=require('playwright')
const fs=require('node:fs/promises')
const path=require('node:path')
const rate=48000
async function render(){
  const [input,output]=process.argv.slice(2)
  if(!input||!output)throw Error('Usage: node art/render-audio.cjs input.json output.wav')
  const {duration,events,coach=0}=JSON.parse(await fs.readFile(input,'utf8'))
  if(!Number.isFinite(duration)||duration<=0||!Array.isArray(events))throw Error('Expected positive duration and events array')
  const frames=Math.round(duration*rate)
  const source=await fs.readFile(path.join(__dirname,'../src/sound.js'),'utf8')
  for(const entry of events){
    if(!Array.isArray(entry)||!Number.isFinite(entry[0])||entry[0]<0||typeof entry[1]!=='string'||(entry[2]!=null&&!Number.isFinite(entry[2])))throw Error('Invalid event: '+JSON.stringify(entry))
    if(entry[0]>=duration)console.warn('Outside clip:',entry)
    if(!source.includes("'"+entry[1]+"'")&&!source.includes(entry[1]+':[['))console.warn('Unknown clip sound:',entry)
  }
  events.sort((a,b)=>a[0]-b[0])
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-webgl']})
  try{
    const page=await browser.newPage()
    const info=await page.evaluate(async({source,frames,rate,events,coach})=>{
      const moduleUrl=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
      const {makeSound}=await import(moduleUrl)
      URL.revokeObjectURL(moduleUrl)
      let seed=2984173
      Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
      const offline=new OfflineAudioContext(2,frames,rate)
      let now=0
      // Only scheduling reads the simulated clock. Web Audio renders all nodes
      // with the original envelopes, panning, pitch changes and cooldowns.
      const adapter=new Proxy(offline,{get(target,key){
        if(key==='currentTime')return now
        if(key==='state')return 'running'
        const value=Reflect.get(target,key,target)
        return typeof value==='function'?value.bind(target):value
      }})
      window.AudioContext=class {constructor(){return adapter}}
      const synth=makeSound()
      synth.unlock()
      for(const [t,name,arg] of events){
        now=t
        synth.play(name,coach,arg??0)
      }
      const audio=await offline.startRendering()
      const left=audio.getChannelData(0),right=audio.getChannelData(1)
      let peak=0,power=0
      for(let f=0;f<frames;f++){
        peak=Math.max(peak,Math.abs(left[f]),Math.abs(right[f]))
        power+=left[f]**2+right[f]**2
      }
      if(!Number.isFinite(peak))throw Error('Invalid render')
      const gain=Math.min(1,.985/peak)
      const buf=new ArrayBuffer(frames*4),view=new DataView(buf)
      for(let f=0;f<frames;f++){
        view.setInt16(4*f,Math.round(left[f]*32767*gain),true)
        view.setInt16(4*f+2,Math.round(right[f]*32767*gain),true)
      }
      window.pcm=new Uint8Array(buf)
      return {duration:frames/rate,rate,peak,gain,rms:Math.sqrt(power/(2*frames)),events:events.length}
    },{source,rate,events,frames})
    const length=frames*4
    const wav=Buffer.alloc(44+length)
    wav.write('RIFF',0)
    wav.writeUInt32LE(36+length,4)
    wav.write('WAVEfmt ',8)
    wav.writeUInt32LE(16,16)
    wav.writeUInt16LE(1,20)
    wav.writeUInt16LE(2,22)
    wav.writeUInt32LE(rate,24)
    wav.writeUInt32LE(rate*4,28)
    wav.writeUInt16LE(4,32)
    wav.writeUInt16LE(16,34)
    wav.write('data',36)
    wav.writeUInt32LE(length,40)
    const chunk=1024*1024
    for(let offset=0;offset<length;offset+=chunk){
      const encoded=await page.evaluate(({offset,chunk})=>{
        const data=window.pcm.subarray(offset,offset+chunk)
        let s=''
        for(let i=0;i<data.length;i+=16384)s+=String.fromCharCode(...data.subarray(i,i+16384))
        return btoa(s)
      },{offset,chunk})
      Buffer.from(encoded,'base64').copy(wav,44+offset)
    }
    await fs.writeFile(output,wav)
    console.log(JSON.stringify({output,...info}))
  }finally{await browser.close()}
}
render().catch(e=>{console.error(e);process.exitCode=1})
