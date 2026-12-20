// Run from the project directory with node test/proof.cjs after installing Playwright.
// Exercise the real playfield and its DOM inputs, then verify every snapshot in Node.
// Only this browser tab substitutes the game clock and skips drawing 3D meshes.
const assert=require('node:assert/strict')
const path=require('node:path')
const {chromium}=require('playwright')
const root=path.resolve(__dirname,'..')

const harness=`
import '/src/style.css'
import {playfield} from '/src/play.js'
import {viewport} from '/src/world.js'
import {makeCoach} from '/src/reactions.js'

window.run=({seed,mode,partner,input})=>{
  document.querySelector('#menu').hidden=true
  document.querySelector('#hud').hidden=false
  const world=viewport()
  const cam=world.gameCam
  const objects=world.warm().scene.children
  const first=objects.length
  world.render=()=>[0,0,0,0]
  const snapshots=[]
  let running=true, elapsed=0, currentSeed=null, index=0, result
  const play=playfield({
    world,settings:{mode,id:partner,sens:1,input,reduce:mode===2},
    say:()=>{},respond:makeCoach(partner),
    isRunning:()=>running,
    pause:()=>{running=false;play.stop()},
    getSeed:()=>currentSeed,
    checkpoint:proof=>snapshots.push({proof,score:document.querySelector('#score').textContent}),
    finish:(stats,proof)=>{running=false;result={stats,proof,snapshots}}
  })
  const touch=input==='touch'
  const dt=[1/144,1/60,.084,1/24,.025,.048,.119,.022,1/90,.005]
  function advance(seconds){
    const until=elapsed+seconds
    while(running&&elapsed<until-1e-8){
      const step=Math.min(until-elapsed,dt[index++%dt.length])
      elapsed+=step
      play.update(elapsed,step)
    }
    const target=objects[first]
    const v=target.position.clone(),p=v.clone().project(cam)
    const rel=v.sub(cam.position)
    return {
      ready:running&&target.visible,done:!!result,
      x:(1+p.x)*innerWidth/2,y:(1-p.y)*innerHeight/2,
      dx:(cam.rotation.y-Math.atan2(-rel.x,-rel.z))*cam.zoom/.00216,
      dy:(cam.rotation.x-Math.atan2(rel.y,Math.hypot(rel.x,rel.z)))*cam.zoom/.00216
    }
  }
  play.begin(false,touch)
  advance(.8)
  currentSeed=seed // Simulate the session arriving during the countdown.
  window.advance=advance
  window.resumeRound=()=>{
    if(running) throw Error('Expected pause')
    running=true;play.begin(true,touch)
    advance(.82)
  }
  window.result=()=>result
}
`
async function scenario(browser,url,verifyRound,config){
 const {mode,partner,input}=config
 const touch=input==='touch',look=input==='auto'
 const width=touch?390:1152,height=touch?844:720
 const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 try{
  await page.addInitScript(()=>{Element.prototype.requestPointerLock=undefined})
  await page.route('**/src/main.js*',r=>r.fulfill({contentType:'application/javascript',body:harness}))
  await page.goto(url)
  await page.waitForFunction(()=>!!window.run)
  await page.evaluate(c=>window.run(c),config)
  const tick=s=>page.evaluate(seconds=>window.advance(seconds),s)
  const fire=async(x,y)=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y)
  let mx=width/2,my=height/2
  if(look)await page.mouse.move(mx,my)
  await tick(1.50)
  if(partner===0){
    for(let i=0;i<3;i++){await fire(15,100);await tick(.152)}
    await tick(1.55)
  }
  // Let one target expire, then exercise pause, direct shots and aimed shots.
  await tick(3.55)
  for(let n=0;n<66;n++){
    if(n===4){
      await page.evaluate(()=>{window.dispatchEvent(new Event('blur'));window.resumeRound()})
    }
    if(n===7&&!look){
      await tick(.26)
      await page.setViewportSize({width:width-4,height:height+1})
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())))
    }
    if(n===9&&look)await page.mouse.down({button:'right'})
    if(n===12&&look)await page.mouse.up({button:'right'})
    const target=await tick(n%3===0?.801:.583)
    if(target.done)break
    if(!target.ready)continue
    if(look){
      mx=Math.round(mx+target.dx);my=Math.round(my+target.dy)
      await page.mouse.move(mx,my)
      await page.mouse.down();await page.mouse.up()
    }else await fire(target.x,target.y)
  }
  const {stats,proof,snapshots}=await page.evaluate(()=>window.result())
  assert.deepEqual(errors,[])
  assert.equal(snapshots.length,5)
  assert.ok(stats.hits>=10&&stats.bulls>=5&&stats.expired>=1)
  if(!look)assert.ok(proof.events.some(e=>e[0]===3),'expected resize')
  if(look)assert.ok(proof.events.some(e=>e[0]===1&&e[7]===1580000),'expected sighted shot')
  if(partner===0)assert.equal(stats.slaps,1)
  for(const [i,snapshot] of snapshots.entries()){
    const {ms,events,score}=snapshot.proof
    assert.ok(ms>=5000*(i+1)&&ms<=5000*(i+1)+150)
    assert.deepEqual(events,proof.events.slice(0,events.length))
    assert.equal(score,Number(snapshot.score.replace(/[^0-9]/g,'')))
    assert.equal(verifyRound({...config,events,ms,final:false}).score,score)
  }
  assert.equal(proof.ms,30000)
  assert.equal(proof.score,stats.score)
  assert.deepEqual(verifyRound({...config,...proof,final:true}),stats)
  console.log(input,'mode',mode,'PASS',stats.score,'pts,',stats.hits,'hits,',stats.slaps,'slaps')
 }finally{await page.close()}
}
async function main(){
 const {createServer}=await import('vite')
 const {verifyRound}=await import('../shared/round.js')
 const server=await createServer({root,server:{host:'127.0.0.1',port:5367,hmr:false,watch:null},logLevel:'error'})
 let browser
 try{
   await server.listen()
   browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-webgl']})
   for(const [mode,input] of ['cursor','auto','touch'].entries()){
     await scenario(browser,server.resolvedUrls.local[0],verifyRound,{mode,partner:[0,1,3][mode],input,seed:12345})
   }
 }finally{await browser?.close();await server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
