// End-to-end test. Two separate browser profiles, the production HTTP handler
// and real wall time. No production credentials or network storage are used.
const {chromium}=require('playwright')
const {randomBytes}=require('node:crypto')
const assert=require('node:assert/strict')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
async function main(){
 process.env.AIMPOP_SCORE_KEY=randomBytes(48).toString('hex')
 const {createServer}=await import('vite')
 const {blobs}=await import('../server/storage.js')
 const memory=new Map()
 blobs.read=async key=>structuredClone(memory.get(key)??{value:null,etag:null})
 blobs.write=async (key,value,etag)=>{
  if((memory.get(key)?.etag??null)!==etag)return false
  memory.set(key,{value:structuredClone(value),etag:String(Number(etag)+1)})
  return true
 }
 const {default:handler}=await import('../api/range.js')
 const api={name:'test-api',configureServer(s){
  s.middlewares.use(async(req,res,next)=>{
   if(!req.url.startsWith('/api/range'))return next()
   let data=''
   for await (const chunk of req)data+=chunk
   if(data)req.body=JSON.parse(data)
   await handler(req,res)
  })
 }}
 const server=await createServer({root,plugins:[api],server:{host:'127.0.0.1',port:5379,hmr:false,watch:null},logLevel:'error'})
 await server.listen()
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--disable-webgl']})
 try{
  const url=server.resolvedUrls.local[0],problems=[],events=[]
  const page=await browser.newPage({viewport:{width:1250,height:800}})
  const other=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const snap=async(p,id)=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'-'+id+'.png'})}
  for(const p of [page,other]){
   p.on('pageerror',err=>problems.push(err.message))
   p.on('response',async r=>{
     if(!r.url().includes('/api/range'))return
     const data=await r.json().catch(()=>({}))
     if(!r.ok())problems.push(data.error||r.status())
     if(r.request().method()==='POST')events.push(r.request().postDataJSON().action)
   })
   await p.addInitScript(()=>localStorage.setItem('aimpop.v1',JSON.stringify({input:'cursor',id:1,mode:0,muted:true})))
   // Skip expensive 3D drawing during the actual round; leave the clock,
   // camera math and input handlers intact. Menu and results render normally.
   await p.route('**/src/world.js*',async r=>{
    const f=await r.fetch()
    const src=(await f.text()).replace('const ratio=Math.min(1,(w/h)/1.08)',"if(document.body.dataset.screen==='running')return [0,0,0,0];const ratio=Math.min(1,(w/h)/1.08)")
    await r.fulfill({response:f,body:src})
   })
   await p.route('**/src/play.js*',async r=>{
    const f=await r.fetch()
    const src=(await f.text()).replace('function refresh(){','window.testTarget=()=>kit?.target.visible?[targetScreen.x,targetScreen.y]:null; function refresh(){')
    await r.fulfill({response:f,body:src})
   })
   await p.goto(url)
   await p.waitForSelector('body.ready')
   await p.waitForSelector('#rangeLive[data-status=online]',{state:'attached'})
  }
  await snap(page,'lobby')
  await page.click('[data-action=pick][data-val="5"]')
  await page.waitForSelector('[data-action=start]:enabled')
  assert.equal(await page.textContent('#partnerName'),'Mika')
  assert.match(await page.getAttribute('#openViewer','href'),/id=5&pose=mask/)
  await page.click('#rangeName')
  await page.fill('#rangeAlias','Test Pilot')
  await page.click('#leaderboard form button')
  await page.click('.lb-close')
  await page.click('[data-action=start]')
  await page.waitForFunction(()=>window.testTarget?.())
  for(let i=0;i<5;i++){
   await page.waitForTimeout(430)
   const pos=await page.evaluate(()=>window.testTarget())
   if(pos)await page.mouse.click(...pos)
  }
  await page.waitForTimeout(4400)
  await other.click('#podium')
  await other.waitForFunction(()=>document.querySelector('.lb-online span').textContent.startsWith('1 player'),null,{timeout:8500})
  console.log('Second profile saw 1 player + 42 bots')
  await other.click('.lb-close')
  await page.waitForSelector('#confirmation[data-state]',{timeout:48000})
  const confirmation=await page.locator('#confirmation').textContent()
  console.log('Receipt',confirmation,events,problems)
  await snap(page,'result')
  assert.match(confirmation,/Verified.*#1/)
  assert.deepEqual(events,['start','check','check','check','check','check','finish'])
  await page.click('[data-action=home]')
  for(const p of [page,other]){
    await p.click('#podium')
    await p.waitForFunction(()=>document.querySelector('.lb-medals').textContent.includes('Test Pilot'))
    assert.match(await p.locator('.lb-online span').textContent(),/^0 players/)
    assert.equal(await p.locator('#leaderboard tbody tr').count(),1)
    assert.equal(await p.locator('#leaderboard tbody .lb-coach').textContent(),'Mika')
    await snap(p,p===page?'board':'touch')
    await p.click('.lb-close')
  }
  await snap(page,'winner')
  await page.locator('[data-action=diff]').nth(2).click()
  await page.waitForFunction(()=>document.querySelector('.lb-medals').textContent.includes('Open spot'))
  assert.doesNotMatch(await page.locator('.lb-medals').textContent(),/Test Pilot/)
  assert.deepEqual(problems,[])
  console.log('PASS cross-browser podium, nickname, verified receipt and difficulty separation')
 }finally{await browser.close();await server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
