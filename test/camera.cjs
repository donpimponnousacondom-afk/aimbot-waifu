// From project root, run node test/camera.cjs [deny native missing retry legacy ads].
// CHROMIUM overrides the Playwright browser path. GPU=1 exercises WebGL.
// Only this test page receives the clock and read-only camera hooks.
const assert = require("node:assert/strict")
const path = require('node:path')
const { chromium } = require('playwright')
const { createServer } = require('vite')
const w = 1152, h = 720
async function test(browser,url,kind){
 const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:Number(process.env.DPR)||.5})
 page.setDefaultTimeout(30000)
 const errs=[]
 page.on('pageerror',err=>{errs.push(err.message);console.error(err)})
 await page.addInitScript(kind=>{
   if(kind==='deny'||kind==='legacy'||kind==='ads') Element.prototype.requestPointerLock=function(){
     setTimeout(()=>document.dispatchEvent(new Event('pointerlockerror')),0)
     return Promise.reject(new DOMException('Denied in test','NotAllowedError'))
   }
   if(kind==='retry'){
     const request=Element.prototype.requestPointerLock
     Element.prototype.requestPointerLock=function(){
       Element.prototype.requestPointerLock=request
       return Promise.reject(new DOMException('Denied once in test','NotAllowedError'))
     }
   }
   if(kind==='missing')Element.prototype.requestPointerLock=undefined
   if(kind==='legacy')localStorage.setItem('aimpop.v1',JSON.stringify({input:'cursor'}))
 },kind)
 await page.route('**/src/main.js*',async r=>{
  const res=await r.fetch()
  let src=(await res.text()).replaceAll('requestAnimationFrame(frame)','void 0')
  src=src.replace('function frame(ms){','window.advance=(dt)=>frame(now+dt*1000); function frame(ms){')
  await r.fulfill({response:res,body:src})
 })
 await page.route('**/src/play.js*',async r=>{
  const res=await r.fetch()
  const src=(await res.text()).replace('function refresh(){',`window.qaCamera=()=>{
    const rect=document.querySelector('#cross').getBoundingClientRect()
    const cam=world.gameCam
    const err=kit?.target?.position?.clone().sub(cam.position)
    const ndc=kit?.target?.position?.clone().project(cam)
    const tx=err?Math.atan2(-err.x,-err.z):0
    const ty=err?Math.atan2(err.y,Math.hypot(err.x,err.z)):0
    return {
     state:document.body.dataset.screen, locked:!!document.pointerLockElement,
     x:rect.x+rect.width/2,y:rect.y+rect.height/2, yaw:cam.rotation.y,pitch:cam.rotation.x,zoom:cam.zoom,
     ex:tx-cam.rotation.y,ey:ty-cam.rotation.x, score:stats?.score, hits:stats?.hits, hint:document.querySelector('#controls').textContent,
     active:kit?.target.visible, left, tx:(1+ndc?.x)*innerWidth/2,ty:(1-ndc?.y)*innerHeight/2,
    }
   };function refresh(){`)
  await r.fulfill({response:res,body:src})
 })
 const tick=(n=1,dt=.045)=>page.evaluate(([n,dt])=>{for(let i=0;i<n;++i)window.advance(dt);return window.qaCamera()},[n,dt])
 const click=key=>page.locator('button[data-action='+key+']').click()
 const center=st=>Math.abs(st.x-w/2)<.51&&Math.abs(st.y-h/2)<.51
 let mx=w/2,my=h/2
 const move=async (dx,dy)=>{
  const nextX=Math.round(Math.max(5,Math.min(w-5,mx+dx)))
  const nextY=Math.round(Math.max(5,Math.min(h-5,my+dy)))
  // Headless Chromium synthesizes an opposite warp event after each CDP
  // mouse.move under pointer lock. Use the actual native lock and native
  // clicks, but feed look deltas directly for this path.
  if((kind==='native'||kind==='retry')&&await page.evaluate(()=>!!document.pointerLockElement)){
    await page.evaluate(([dx,dy])=>document.querySelector('#screen').dispatchEvent(new MouseEvent('mousemove',{bubbles:true,movementX:dx,movementY:dy,clientX:0,clientY:0})),[nextX-mx,nextY-my])
  }else await page.mouse.move(nextX,nextY)
  mx=nextX;my=nextY
  return tick(2)
 }
 try{
  await page.goto(url)
  await page.waitForSelector('body.ready')
  await page.locator('button[data-action=diff]').first().click()
  await click('start')
  if(kind!=='native')await page.mouse.move(mx,my)
  await tick(8,.3)
  await page.waitForTimeout(140)
  if(kind==='ads'){
   await page.mouse.down({button:'right'})
   const scoped=await tick(3,.09)
   assert.ok(scoped.zoom>1.3 && center(scoped))
   console.log(kind,'zoom',scoped.zoom)
  }
  const a=await move(0,0),b=await move(47,0),c=await move(0,-29)
  console.log(kind,"controls",c.hint,"locked",c.locked,"cross",c.x,c.y,"yaw",a.yaw,b.yaw,"pitch",b.pitch,c.pitch)
  assert.ok(c.active && c.state==='running')
  if(kind==='native')assert.equal(c.locked,true,'native lock')
  if(kind!=='native')assert.equal(c.locked,false,'unexpected capture before first shot')
  if(kind==='legacy'){
    assert.equal(a.yaw,b.yaw);assert.equal(b.pitch,c.pitch)
    assert.ok(!center(c))
    await page.mouse.click(c.tx,c.ty)
    assert.equal((await tick()).hits,1,'explicit cursor click failed')
    assert.deepEqual(errs,[])
    return console.log(kind,'PASS explicit cursor')
  }
  const sx=(b.yaw-a.yaw)/47,sy=(c.pitch-b.pitch)/-29
  assert.ok(sx<-.00001,'camera yaw did not turn right')
  assert.ok(sy<-.00001,'camera pitch did not turn up')
  assert.ok(center(a)&&center(b)&&center(c),'crosshair moved off center')
  // Measure angular gain with real movement, then aim at the current Easy target.
  let state=c
  for(let tries=0; tries<5&&Math.hypot(state.ex,state.ey)>.006; ++tries){
    state=await move(state.ex/sx,state.ey/sy)
  }
  if(kind==='native')await page.mouse.move(0,0)
  await page.mouse.down()
  await page.mouse.up()
  const hit=await tick(1,.03)
  console.log(kind,'aim err',state.ex,state.ey,'hits',hit.hits,'score',hit.score)
  assert.equal(hit.hits,1,'failed to hit an Easy target')
  assert.ok(Math.hypot(hit.yaw-state.yaw,hit.pitch-state.pitch)<.002,'camera jumped on click')
  if(kind==='ads'){
   assert.ok(hit.zoom>1.3)
   await page.mouse.up({button:'right'})
   const lowered=await tick(3,.08)
   assert.equal(lowered.zoom,1)
  }
  if(kind==='retry'){
    await page.waitForFunction(()=>!!document.pointerLockElement)
    const captured=await tick()
    assert.ok(Math.hypot(captured.yaw-state.yaw,captured.pitch-state.pitch)<.002,'camera jumped on capture')
  }
  await tick(3)
  const atPause=await move(0,0)
  await page.keyboard.press('p')
  const paused=await tick()
  assert.equal(paused.state,'paused')
  await page.waitForTimeout(120)
  await click('resume')
  await page.waitForTimeout(140)
  const resumed=await tick(4,.25)
  assert.equal(resumed.state,'running')
  assert.ok(center(resumed))
  assert.ok(atPause.left-resumed.left<=.3)
  assert.equal(resumed.hits,1)
  console.log(kind,'resume angles',atPause.yaw,atPause.pitch,'=>',resumed.yaw,resumed.pitch)
  assert.ok(Math.hypot(atPause.yaw-resumed.yaw,atPause.pitch-resumed.pitch)<.005,'orientation changed on resume')
  const after=await move(25,12)
  const after2=await move(22,-12)
  assert.ok(Math.abs(after.yaw-after2.yaw)>.001 && Math.abs(after.pitch-after2.pitch)>.001,'camera stuck after resume')
  assert.ok(center(after2))
  assert.deepEqual(errs,[])
  console.log(kind,'PASS')
 }finally{await page.close()}
}

async function main(){
 const all=['deny','native','missing','retry','legacy','ads']
 const kinds=process.argv.length>2 ? process.argv.slice(2) : all
 for(const kind of kinds)assert.ok(all.includes(kind),'Unknown scenario '+kind)
 const root=path.resolve(__dirname,'..')
 const server=await createServer({root,server:{host:'127.0.0.1',port:5374,hmr:false,watch:null},logLevel:'error'})
 let browser
 try{
  await server.listen()
  const args=process.env.GPU==='1' ? ['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'] : ['--disable-webgl']
  browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args})
  for(const kind of kinds){
   try{await test(browser,server.resolvedUrls.local[0],kind)}
   catch(error){console.error(kind,error);process.exitCode=1}
  }
 }finally{
  await browser?.close()
  await server.close()
 }
}
main().catch(error=>{console.error(error);process.exitCode=1})
