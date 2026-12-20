// Run npm run build, then node test/viewer.cjs with Playwright and Chromium.
// Exercise the deployed entry point, its shared chunks and the compressed GLBs.
const assert = require('node:assert/strict')
const path = require('node:path')
const {chromium} = require('playwright')
const {preview} = require('vite')
const root = path.resolve(__dirname, '..')

async function main(){
  const {durations,timingsFor} = await import('../src/partner.js')
  const poses = Object.keys(durations).sort()
  assert.ok(poses.length>=21)
  const server = await preview({root,preview:{host:'127.0.0.1',port:5374},logLevel:'error'})
  let browser
  try{
    browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined,
      args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
    const url = server.resolvedUrls.local[0]+'viewer/'
    const errors = [], models = new Set()
    async function open(mobile=false){
      const page = await browser.newPage({isMobile:mobile,hasTouch:mobile,deviceScaleFactor:.65,
        permissions:['clipboard-read','clipboard-write'],
        viewport:mobile?{width:390,height:844}:{width:1280,height:800}})
      page.on('pageerror',err=>errors.push(err.message))
      page.on('response',res=>{
        const file = new URL(res.url()).pathname
        if(!res.ok() && res.status()>=400)errors.push(file+' '+res.status())
        if(file.endsWith('.glb'))models.add(file)
      })
      await page.goto(url+(mobile?'?id=3&pose=inspect':''))
      await page.waitForSelector('#stage[data-ready="true"] canvas#model')
      return page
    }

    const page = await open()
    assert.equal(await page.locator('button[data-coach]').count(),6)
    for(let i=0;i<6;i++){
      const coach = 'button[data-coach="'+i+'"]'
      await page.click(coach)
      await page.waitForSelector(coach+'[aria-pressed=true]')
      await page.waitForSelector('#stage[data-ready="true"]')
      for(const part of ['head','body'])assert.ok(models.has('/models/'+part+i+'.glb'),part+i)
      // One real animation frame per reaction, without waiting for the entire pose.
      const played = await page.evaluate(async ()=>{
        const keys = []
        for(const button of document.querySelectorAll('button[data-pose]')){
          button.click()
          await new Promise(requestAnimationFrame)
          if(button.matches('[aria-pressed=true]'))keys.push(button.dataset.pose)
        }
        return keys.sort()
      })
      const expected=[...poses,...({1:['fluff','brag'],5:['mask','lucky']}[i]||[])].sort()
      assert.deepEqual(played,expected,'reactions for coach '+i)
      assert.deepEqual(Object.keys(timingsFor(i)).sort(),expected)
    }
    await page.click('button[data-pose="palm"]')
    await page.click('#replay')
    await page.click('#link')
    const shared = new URL(await page.evaluate(()=>navigator.clipboard.readText()))
    assert.equal(shared.pathname,'/viewer/')
    assert.equal(shared.searchParams.get('id'),'5')
    assert.equal(shared.searchParams.get('pose'),'palm')
    for(const action of ['#spin','#loop','#sound']){
      const before = await page.getAttribute(action,'aria-pressed')
      await page.click(action)
      await page.waitForSelector(action+'[aria-pressed="'+(before!=='true')+'"]')
      await page.click(action)
    }
    await page.click('#reset')
    const yaw = ()=>page.getAttribute('#stage','data-yaw')
    const turned = last=>page.waitForFunction(prev=>{
      const current = document.querySelector('#stage').dataset.yaw
      return Number.isFinite(Number(current)) && Math.abs(+current - +prev)>.001
    },last)
    const start = await yaw()
    const box = await page.locator('#model').boundingBox()
    const x = box.x+box.width/2, y = box.y+box.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+100,y,{steps:4})
    await page.mouse.up()
    await turned(start)
    await page.focus('#stage[tabindex], #stage [tabindex="0"]')
    const drag = await yaw()
    await page.keyboard.press('ArrowLeft')
    await turned(drag)
    await page.keyboard.press('Home')
    await page.waitForFunction(initial=>Math.abs(+document.querySelector('#stage').dataset.yaw-initial)<.01,+start)
    await page.close()

    const phone = await open(true)
    await phone.waitForSelector('button[data-coach="3"][aria-pressed=true]')
    await phone.waitForSelector('button[data-pose="inspect"][aria-pressed=true]')
    assert.ok(await phone.evaluate(()=>{
      const r = document.querySelector('#model').getBoundingClientRect()
      return document.documentElement.scrollWidth<=innerWidth+1 && r.width>=200 && r.height>=160 &&
        r.left>=-1 && r.right<=innerWidth+1 && r.top<innerHeight
    }),'model fits a narrow viewport')
    await phone.tap('#model')
    await phone.tap('button[data-pose="wave"]')
    await phone.waitForSelector('button[data-pose="wave"][aria-pressed=true]')
    await phone.tap('button[data-pose="lose"]')
    await phone.waitForSelector('button[data-pose="lose"][aria-pressed=true]')
    assert.ok(await phone.evaluate(()=>{
      const model=document.querySelector('#model').getBoundingClientRect()
      const button=document.querySelector('[data-pose="lose"]').getBoundingClientRect()
      return model.top>=-1 && model.bottom<button.top && button.bottom<=innerHeight+1
    }),'last pose remains tappable with model in view')
    assert.ok(await phone.isVisible('#link'))
    assert.deepEqual(errors,[])
    await phone.goto(url+'?id=1&pose=fluff')
    await phone.waitForSelector('#stage[data-ready=true]')
    await phone.waitForSelector('button[data-pose=fluff][aria-pressed=true]')
    await phone.tap('button[data-pose=brag]')
    assert.equal(new URL(phone.url()).searchParams.get('pose'),'brag')
    await phone.tap('button[data-coach="2"]')
    await phone.waitForSelector('#stage[data-ready=true]')
    assert.equal(await phone.locator('[data-pose=fluff],[data-pose=brag]').count(),0)
    assert.equal(new URL(phone.url()).searchParams.get('pose'),'wave')
    assert.deepEqual(errors,[])
    await phone.goto(url+'?id=5&pose=mask')
    await phone.waitForSelector('#stage[data-ready=true]')
    await phone.waitForSelector('button[data-pose=mask][aria-pressed=true]')
    assert.equal(await phone.textContent('#name'),'Mika')
    await phone.tap('button[data-pose=lucky]')
    assert.equal(new URL(phone.url()).searchParams.get('pose'),'lucky')
    await phone.tap('button[data-coach="0"]')
    await phone.waitForSelector('#stage[data-ready=true]')
    assert.equal(await phone.locator('[data-pose=mask],[data-pose=lucky]').count(),0)
    assert.equal(new URL(phone.url()).searchParams.get('pose'),'wave')
    assert.deepEqual(errors,[])
    console.log('PASS viewer, 6 coaches × 21 reactions plus four extras, playback, rotation, touch and deep links')
  }finally{
    await browser?.close()
    await server.close()
  }
}
main().catch(err=>{console.error(err);process.exitCode=1})
