// Run from the project root after npm ci and installing Playwright with Chromium.
// All photo-mode changes are restricted to this temporary browser tab.
const {chromium}=require('playwright')
const sharp=require('sharp')
const {resolve}=require('node:path')

const output=process.argv[2]||'public/aimpop-yuzu-v1.jpg'
const scale=Number(process.env.DPR)||2

async function main(){
 const {createServer}=await import('vite')
 const server=await createServer({server:{host:'127.0.0.1',port:5347,hmr:false},logLevel:'error'})
 await server.listen()
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:scale})
  page.on('pageerror',console.error)
  await page.route('**/src/main.js*',r=>r.fulfill({contentType:'application/javascript',body:`
   import '/src/style.css'
   import {viewport} from '/src/world.js'
   import {targetKit} from '/src/play.js'
   let world=viewport()
   await world.select(0)
   // Render the target on its own plane so depth of field only affects the skyline.
   let kit=targetKit(world.warm().scene)
   Object.assign(window,{world,kit})
  `}))
  for(let [name,needle,change] of [['world','return {get,select,menu,render','return {fps,get,select,menu,render'],['play','function targetKit(scene)','export function targetKit(scene)']]){
   await page.route('**/src/'+name+'.js*',async r=>{
    const response=await r.fetch(),src=await response.text()
    if(!src.includes(needle))throw Error('Missing photo-mode hook in '+name)
    await r.fulfill({response,body:src.replace(needle,change)})
   })
  }
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(()=>window.world && window.kit,null,{timeout:15000})
  await page.evaluate(async scale=>{
   const $=s=>document.querySelector(s)
   const word=$('h1')
   document.body.append(word)
   $('#menu').hidden=true
   const style=document.createElement('style')
   style.textContent=`
    h1{position:absolute;z-index:5;left:76px;top:160px;width:568px;transform:rotate(-7deg);margin:0;filter:drop-shadow(0 8px 0 #16193335)}
    .word>path{stroke-width:7;filter:drop-shadow(1px 3px 0 white)}
    #backdrop{position:fixed;inset:-1.6%;width:103.2%;height:103.2%;filter:blur(3px) saturate(.94);z-index:1}
    #manga{position:fixed;inset:0;z-index:4}
    body::after{z-index:1;background:radial-gradient(circle,#fff8 2.5px,transparent 2.9px) 0 0/12px 12px;mask-image:radial-gradient(ellipse 42% 65% at 0% 6%,black,transparent 83%),radial-gradient(ellipse 28% 62% at 110% 100%,black,transparent 90%)}
   `
   document.head.append(style)
   document.body.insertAdjacentHTML('beforeend',`
    <canvas id="backdrop"></canvas>
    <svg id="manga" viewBox="0 0 1200 630" fill="none" stroke-linejoin="round" stroke-linecap="round">
     <defs>
      <path id="steam" d="M-39-5 Q-16-5 -14-30 M5-31 Q4-10 34-13 M35 5 Q10 1 11 31 M-8 32 Q-4 9-35 12"/>
      <path id="ping" d="M255 368L277 335 M281 389L319 374 M290 417L309 419"/>
     </defs>
     <g transform="translate(978 255) rotate(19) scale(1.01)">
       <use href="#steam" stroke="#532739" stroke-width="19" y="4"/>
       <use href="#steam" stroke="#fff9ef" stroke-width="19"/>
       <use href="#steam" stroke="#fa2443" stroke-width="10"/>
     </g>
     <use href="#ping" stroke="#252437" stroke-width="16"/>
     <use href="#ping" stroke="#ffdb3b" stroke-width="8"/>
    </svg>
   `)
   await document.fonts.ready
   const {world:w,kit}=window, cam=w.gameCam
   w.renderer.setPixelRatio(scale)
   cam.position.set(0,1.65,0);cam.rotation.set(.33,-.123,-.048,'YXZ')
   cam.updateMatrixWorld(true)
   const target=kit.target
   const bg=$('#backdrop'),r=w.renderer
   bg.width=1200*scale;bg.height=630*scale
   const range=w.warm()
   range.update(3.4,.01)
   r.clear();r.render(range.scene,cam)
   bg.getContext('2d').drawImage(r.domElement,0,0)
   for(const node of range.scene.children) node.visible=node===target
   range.scene.background=null;r.setClearColor(0,0)
   target.visible=true
   target.position.set(-7.52,-2.59,-10).applyQuaternion(cam.quaternion).add(cam.position)
   target.quaternion.copy(cam.quaternion);target.scale.setScalar(1.12);kit.update(0,.15)
   // Tight foreground framing. The separate rooftop camera keeps the skyline.
   const zoom=1.92
   w.fps.setViewOffset(1200*zoom,630*zoom,873*zoom-961,452*zoom-398,1200,630)
   w.react('palm')
   const hero=w.portrait(0)
   for(let i=0;i<24;i++)hero.update(3+i/60,1/60,{menu:false,lookX:-.3,lookY:.24})
   w.render(3.4,.32,{aimX:-.3,aimY:.24,kick:0,slap:0,sway:0,mouseX:-.285,mouseY:-.53})
  },scale)
  const pixels=await page.screenshot({type:'png'})
  const result=await sharp(pixels).resize(1200,630).jpeg({quality:94,mozjpeg:true,chromaSubsampling:'4:4:4'}).toFile(resolve(output))
  console.log(output,result.width,result.height,result.size)
 }finally{
  await browser.close()
  await server.close()
 }
}
main().catch(e=>{console.error(e);process.exit(1)})
