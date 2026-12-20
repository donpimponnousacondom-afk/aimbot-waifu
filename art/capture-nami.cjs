// Capture the packed character viewer on a deterministic clock. Keep its
// backdrop, logo and speech bubble, and crop away the controls for sharing.
const {chromium}=require('playwright')
const {preview}=require('vite')
const fs=require('node:fs/promises')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const out=path.join(root,'capture-work','nami')
const fps=30,frames=276

async function main(){
  await fs.mkdir(out,{recursive:true})
  const server=await preview({root,preview:{host:'127.0.0.1',port:5378},logLevel:'error'})
  let browser
  try{
    browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,
      args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
    const page=await browser.newPage({viewport:{width:900,height:900},reducedMotion:'reduce'})
    page.on('pageerror',console.error)
    await page.addInitScript(()=>{
      let tasks=[]
      window.requestAnimationFrame=cb=>tasks.push(cb)
      window.advance=t=>{
        const pending=tasks
        tasks=[]
        for(const cb of pending)cb(t)
      }
    })
    await page.goto(server.resolvedUrls.local[0]+'viewer/?id=1&pose=wave')
    await page.waitForSelector('#stage[data-ready=true]',{state:'attached'})
    await page.addStyleTag({content:`
      body{overflow:hidden}
      header,main,.panel,.display,.identity{display:contents}
      nav,.section-title,.slash,.view-tools,.panel>:not(.identity),#poses,#roster,#trait{display:none}
      #stage{position:fixed;inset:0}
      .art{width:93%}
      .brand,#name{position:fixed;bottom:40px;z-index:5}
      .brand{width:176px;left:34px}
      #name{right:36px;font-size:53px;color:var(--tone)}
      #quote{font-size:26px;left:4%;top:6%;max-width:31%;border-width:3px}
    `})
    await page.evaluate(async()=>{
      await document.fonts.ready
      for(let n=0;n<12;n++)advance(20000+50*n)
    })
    const shots=[[0,'fluff'],[132,'brag'],[210,'salute']]
    for(let n=0;n<frames;n++){
      const pose=shots.find(([f])=>n===f)?.[1]
      await page.evaluate(({t,pose})=>{
        if(pose)document.querySelector('[data-pose='+pose+']').click()
        advance(t)
      },{pose,t:20550+(n+1)*1000/fps})
      await page.screenshot({path:path.join(out,String(n).padStart(3,'0')+'.jpg'),quality:96})
      if(n%30===0)console.log(n+'/'+frames)
    }
    const events=shots.map(([frame,key])=>[frame/fps,key])
    events.push([1.94,'swish',1],[2.38,'swish',-1],[2.81,'swish',1],[5.63,'taDa'])
    await fs.writeFile(path.join(out,'audio.json'),JSON.stringify({coach:1,duration:frames/fps,events}))
  }finally{
    await browser?.close()
    await server.close()
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
