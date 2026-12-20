// Re-shoot the three reference frames with the real input, clock, HUD and WebGL rig.
// A fixed Easy target and time steps make the photographs repeatable.
const {chromium}=require('playwright')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
async function main(){
 const {createServer}=await import('vite')
 const server=await createServer({root,server:{host:'127.0.0.1',port:5348,hmr:false,watch:null},logLevel:'error'})
 await server.listen()
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
 try {
  const width=Number(process.env.WIDTH)||1440,height=Number(process.env.HEIGHT)||900
  const out=process.argv[2]||path.join(root,'reference')
  fs.mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  await page.addInitScript(()=>{Element.prototype.requestPointerLock=undefined})
  for(const name of ['main','world','play']){
    await page.route('**/src/'+name+'.js*',async r=>{
     const response=await r.fetch()
     let src=await response.text()
     if(name==='main')src=src.replaceAll('requestAnimationFrame(frame)','void 0')
      .replace('function frame(ms){','window.step=dt=>frame(now+dt*1000); function frame(ms){')
     if(name==='play')src=src.replace('base.set(tx,ty,-z)','base.set(-2.95,4.65,-13.3)')
     if(name==='world')src=src.replace('return [(1+at.x)',`
      const bore=new T.Vector3(0,flash.position.y,0).applyMatrix4(gunObj.matrixWorld).project(fps)
      const sight=gun.sight.getWorldPosition(new T.Vector3()).project(fps)
      const x=muzzle.x*w/2,y=muzzle.y*h/2,dx=bore.x*w/2-x,boreY=bore.y*h/2-y
      const head=hero.neck.getWorldPosition(new T.Vector3()).project(fps)
      const onGun=(a,b,c)=>new T.Vector3(a,b,c).applyMatrix4(gunObj.matrixWorld).project(fps)
      const wrist=onGun(-1.848,-1.237,.793),stock=onGun(2.1,-.28,0),rail=onGun(0,0,0)
      window.rigCheck={ads,hop,headX:(1+head.x)/2,headY:(1-head.y)/2,
       muzzleX:x/h,muzzleY:-y/h,railX:(1+rail.x)/2,railY:(1-rail.y)/2,
       stockCropped:Math.max(Math.abs(stock.x),Math.abs(stock.y))>1,
       gloved:gun.support.visible&&gun.support.parent===gunObj,wristX:wrist.x*w/(2*h),wristY:(1-wrist.y)/2,
       hinge:gun.sight.children[0].rotation.z,
       boreError:Math.abs(x*boreY-y*dx)/Math.hypot(dx,boreY),sightError:Math.hypot(sight.x*w/2,sight.y*h/2)}
      return [(1+at.x)`)
     await r.fulfill({response,body:src})
    })
  }
  if(fs.existsSync(path.join(root,'dist/models/weapon.glb')))
    await page.route('**/models/*.glb',r=>r.fulfill({path:path.join(root,'dist',new URL(r.request().url()).pathname),contentType:'model/gltf-binary'}))
  const step=(dt,n=1)=>page.evaluate(([dt,n])=>{for(let i=0;i<n;++i)window.step(dt);return window.rigCheck},[dt,n])
  const snap=name=>page.screenshot({path:path.join(out,name+'.png')})
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('body.ready')
  await page.evaluate(()=>document.fonts.ready)
  if(process.env.COACH){
    const id=Number(process.env.COACH)
    assert.ok(Number.isInteger(id)&&id>=0)
    const card=page.locator('[data-action=pick][data-val="'+id+'"]')
    if(await card.getAttribute('aria-pressed')!=='true')await card.click()
    await page.waitForSelector('[data-action=start]:enabled')
    assert.equal(await card.getAttribute('aria-pressed'),'true')
  }
  await page.locator('[data-action=diff]').first().click()
  await page.locator('[data-action=start]').click()
  await page.mouse.move(width/2,height/2)
  await step(.3,8)
  const hip=await step(.11,6)
  console.log('Hip fire',hip)
  // Measure offsets in screen heights so an ultrawide view doesn't
  // inadvertently move the muzzle away from the crosshair.
  const landscape=width/height>=1.33
  assert.ok(hip.headX>.58&&hip.headX<.79&&hip.headY>.39&&hip.headY<(landscape?.47:.79))
  assert.ok(hip.gloved&&hip.hinge>1.55)
  if(landscape){
    assert.ok(hip.stockCropped,'stock should end behind the frame')
    assert.ok(hip.muzzleX>.031&&hip.muzzleX<.082&&hip.muzzleY>.031&&hip.muzzleY<.065)
    assert.ok(hip.railX>.63&&hip.railX<.76&&hip.railY>.61&&hip.railY<.69)
    assert.ok(hip.wristX>-.24&&hip.wristX<.05&&hip.wristY>.68&&hip.wristY<.94)
  }
  assert.ok(hip.boreError<.05)
  await snap('hip-fire')
  await page.mouse.click(width/2,height/2)
  await step(.085,6)
  await snap('facepalm')
  await step(.12,6)
  const x=width/2-Math.round(Math.atan2(2.95,13.3)/.00216)
  const y=height/2-Math.round((Math.atan2(3,Math.hypot(2.95,13.3))-.108)/.00216)
  await page.mouse.move(x,y)
  await step(.09,2)
  await page.mouse.down({button:'right'})
  const hop=await step(.048,2)
  assert.ok(hop.hop>.96&&hop.boreError<.05)
  if(landscape)assert.ok(hop.headX>hip.headX+.035&&hop.headY<hip.headY,'jump up and to the right')
  if(process.env.MOTION)await snap('midair')
  const sight=await step(.064,4)
  console.log('Sights',sight)
  assert.ok(sight.ads===1&&sight.boreError<.05&&sight.sightError<.05)
  assert.ok(sight.hinge===0&&sight.gloved&&sight.headX>hip.headX)
  await snap('sights')
  await page.mouse.down()
  await page.mouse.up()
  assert.ok(+await page.locator('#score').textContent()>=150,'expected bullseye')
  await page.mouse.up({button:'right'})
  const reset=await step(.09,4)
  assert.ok(reset.ads===0&&reset.boreError<.05)
  assert.ok(reset.hinge===hip.hinge&&Math.abs(reset.railX-hip.railX)<.01)
  assert.deepEqual(errors,[])
  console.log('PASS')
 }finally{await browser.close();await server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
