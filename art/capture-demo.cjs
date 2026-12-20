// Record a reproducible round from the local game. The clock, targets and mouse overlay exist only in this tab.
const {chromium}=require('playwright')
const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const {createServer}=require('vite')
const W=1280,H=720,FPS=30
const out=path.resolve(root,'capture-work/demo')
fs.mkdirSync(out,{recursive:true})
const press=30, release=54, end=281
const fire=[67,102,132,162,241]
const points=[[0,0,0],[14,0,0],[27,-101,-50],[92,-101,-50],[100,-138,-16],[122,-138,-16],[131,-203,-15],[153,-203,-15],[161,-142,21],[211,-142,21],[227,17,-11],[250,17,-11],[281,17,-11]]
function motion(k){
 let i=1
 while(i<points.length-1&&points[i][0]<k)i++
 let a=points[i-1],b=points[i],p=Math.min(1,(k-a[0])/(b[0]-a[0]))
 let f=p*p*(3-2*p)
 return [Math.round(W/2+a[1]+(b[1]-a[1])*f),Math.round(H/2+a[2]+(b[2]-a[2])*f)]
}
async function main(){
 const server=await createServer({root,server:{host:'127.0.0.1',port:5349,hmr:false,watch:null},logLevel:'error'})
 await server.listen()
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-dev-shm-usage']})
 try {
  const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:1})
  // A capture always runs against a local, unranked session.
  await page.route('**/api/range*',route=>route.fulfill({status:503,body:''}))
  const client=await page.context().newCDPSession(page)
  page.on('pageerror',console.error)
  await page.addInitScript(()=>{Element.prototype.requestPointerLock=undefined;window.sfx=[];window.frameClock=0;window.positions=[[-2.95,4.65,-13.3],[-4.5,2.3,-11],[.50,3.45,-13.6],[-2.9,5.1,-13.2]]})
  for(const name of ['main','play']){
    await page.route('**/src/'+name+'.js*',async r=>{
     const response=await r.fetch()
     let src=await response.text()
     if(name==='main')src=src.replaceAll('requestAnimationFrame(frame)','void 0')
      .replace('function frame(ms){','window.step=dt=>frame(now+dt*1000); function frame(ms){')
      .replace('const say=(n,v=0)=>audio.play(n,settings.id,v)','const say=(n,v=0)=>{window.sfx.push([window.frameClock,n,v]);audio.play(n,settings.id,v)}')
     if(name==='play')src=src.replace('base.set(tx,ty,-z)','base.set(...(window.positions.shift()||[tx,ty,-z]))')
      .replace('setTimeout(()=>el.remove(),680)','el._birth=window.frameClock')
      .replace('return {begin,update,stop:unlock','window.check=()=>({ads,yaw,pitch,stats,age,slapAge,echo,active:kit?.target?.visible,x:targetScreen.x,y:targetScreen.y,bubble:bubble.textContent});return {begin,update,stop:unlock')
     await r.fulfill({response,body:src})
    })
  }
  await page.route('**/models/*.glb',r=>r.fulfill({path:path.join(root,'dist',new URL(r.request().url()).pathname),contentType:'model/gltf-binary'}))
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('body.ready')
  await page.evaluate(()=>document.fonts.ready)
  await page.locator('[data-action=diff]').first().click()
  await page.locator('[data-action=start]').click()
  await page.mouse.move(W/2,H/2)
  await page.evaluate(async ()=>{
    const c=document.querySelector('#controls')
    c.innerHTML='<div id="mousebtn"><svg viewBox="0 0 34 44" width="32" height="42" fill="#fff" stroke="var(--ink)" stroke-width="2.6"><rect x="2" y="2" width="30" height="40" rx="14"/><path id="leftPad" d="M17 2H16A14 14 0 002 16V19H17Z"/><path id="rightPad" d="M17 2H18A14 14 0 0132 16V19H17Z"/><rect x="14" y="9" width="6" height="12" rx="3"/></svg><b id="keyname">HIP FIRE</b></div>'
    const style=document.createElement('style')
    style.textContent='#mousebtn{height:56px;padding:0 16px 0 9px;border-radius:16px;border:2.5px solid var(--ink);box-shadow:0 4px var(--ink);background:#fffaf6;display:flex;align-items:center;gap:10px;color:var(--ink);text-shadow:none;font:900 19px var(--title);letter-spacing:-.7px}#keyname{transform:skewX(-7deg);font-weight:950}#mousebtn[data-hold="yes"]{background:#ffcb54}#mousebtn[data-hold="yes"] #rightPad,#mousebtn[data-fire="yes"] #leftPad{fill:#ff6027}#mousebtn[data-fire="yes"]{background:#ffdc91}'
    document.head.append(style)
    for(let i=0;i<8;i++)window.step(.3)
    for(let i=0;i<5;i++)window.step(.10)
    window.sfx.length=0
    await document.fonts.ready
    window.go=(dt,clock,right,shoot,rel)=>{
      window.frameClock=clock
      window.step(dt)
      const btn=document.querySelector('#mousebtn')
      btn.dataset.hold=right?'yes':'no'
      btn.dataset.fire=shoot?'yes':'no'
      document.querySelector('#keyname').textContent=shoot?'FIRE':right?'RIGHT HELD':rel?'RELEASE':'HIP FIRE'
      for(const el of document.querySelectorAll('.floater')){
        const ms=(clock-el._birth)*1000
        if(ms>=675){el.remove();continue}
        for(const a of el.getAnimations()){a.pause();a.currentTime=ms}
      }
      return window.check()
    }
  })
  let last=motion(0),start=Date.now(),total=0
  let log=[]
  for(let k=0;k<end;k++){
    const [x,y]=motion(k)
    if(x!==last[0]||y!==last[1]){await page.mouse.move(x,y);last=[x,y]}
    if([press,release,229,243,...fire].includes(k)){
      await page.evaluate(t=>window.frameClock=t,k/FPS)
      if(k===press||k===229)await page.mouse.down({button:'right'})
      if(k===release||k===243)await page.mouse.up({button:'right'})
      if(fire.includes(k)){await page.mouse.down();await page.mouse.up()}
    }
    const q=k/FPS
    const state=await page.evaluate(a=>window.go(...a),[1/FPS,q,(k>=press&&k<release)||(k>=229&&k<243),fire.some(b=>k>=b&&k<b+6),(k>=release&&k<release+12)||(k>=243&&k<258)])
    const name=String(k).padStart(3,'0')
    log.push({name,t:q,...state})
    const {data}=await client.send('Page.captureScreenshot',{format:'jpeg',quality:98,fromSurface:true,optimizeForSpeed:true})
    fs.writeFileSync(path.join(out,name+'.jpg'),Buffer.from(data,'base64'))
    total++
    if(k%30===0||fire.includes(k)||k===end-1){
      console.log(total,'of',end,((Date.now()-start)/1000).toFixed(2)+'s',state.bubble)
    }
  }
  fs.writeFileSync(path.join(out,'log.json'),JSON.stringify(log))
  const events=await page.evaluate(()=>window.sfx)
  fs.writeFileSync(path.join(out,'audio.json'),JSON.stringify({duration:end/FPS,events}))
  const result=log.at(-1).stats
  if(result.hits!==2||result.misses!==3||result.slaps!==1)throw Error('Check demo timings against the latest playfield')
 }finally{await browser.close();await server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
