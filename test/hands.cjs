// Sample actual GLB joints at 60 Hz. No GPU or animation clock is needed.
const {chromium}=require('playwright')
const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'..')

async function main(){
 const {createServer}=await import('vite')
 const server=await createServer({root,server:{host:'127.0.0.1',port:5351,hmr:false,watch:null},logLevel:'error'})
 let browser
 try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
  const page=await browser.newPage()
  const url=server.resolvedUrls.local[0]
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
  if(!process.argv.includes('--source')&&fs.existsSync(path.join(root,'dist/models/body0.glb')))
   await page.route('**/models/*.glb',r=>r.fulfill({path:path.join(root,'dist',new URL(r.request().url()).pathname),contentType:'model/gltf-binary'}))
  await page.goto(url)
  const names=await page.evaluate(async()=>{
   const {makePartner}=await import('/src/partner.js')
   const {cast}=await import('/src/data.js')
   const {Vector3,Raycaster}=await import('/@id/three')
   const v=(...args)=>new Vector3(...args)
   for(const [id,{name}] of cast.entries()){
    const {group,body,neck,head,react,update}=await makePartner(id)
    const check=(ok,message)=>{if(!ok)throw Error(name+' / '+message)}
    let frame=0
    function advance(n,menu=true){
     for(let i=0;i<n;i++)update(++frame/60,1/60,{menu})
     group.updateMatrixWorld(true)
    }
    const hand=body.getObjectByName('HandL'),other=body.getObjectByName('HandR')
    const elbow=body.getObjectByName('LowerL')
    function palm(joint){
     let mesh
     joint.traverse(o=>{if(o.morphTargetDictionary?.Grip!==undefined)mesh=o})
     check(mesh,'missing hand morphs on '+joint.name)
     return mesh
    }
    const left=palm(hand),right=palm(other)
    const weight=(mesh,key)=>mesh.morphTargetInfluences[mesh.morphTargetDictionary[key]]
    function checkGrip(){
     for(const [joint,mesh,x] of [[hand,left,-.375],[other,right,.375]]){
      check(weight(mesh,'Grip')>.99,'loose grip on '+joint.name)
      const center=joint.localToWorld(v(0,-.202,.128))
      check(center.distanceTo(v(x,.18,.603))<.015,'missed the bar on '+joint.name)
     }
    }
    advance(30)
    checkGrip()
    react('salute')
    if(name==='Nami'){
     advance(16)
     check(neck.position.y<1.84 && hand.getWorldPosition(v()).y<1,'bow before salute')
     advance(44)
    }else advance(33)
    const wrist=hand.getWorldPosition(v())
    const arm=wrist.clone().sub(elbow.getWorldPosition(v())).normalize()
    check(arm.dot(v(0,-1,0).transformDirection(hand.matrixWorld))>.995,'bent wrist')
    check(v(0,0,1).transformDirection(hand.matrixWorld).y<-.5,'palm should face down')
    check(left.morphTargetInfluences.every(x=>x<.01),'fingers should be together and straight')
    // Measure the actual fingertip surface, including any meshopt decode transform.
    const temple=neck.localToWorld(v(-.575,.133,.90)),p=v()
    let gap=Infinity
    for(let i=0;i<left.geometry.attributes.position.count;i++){
     left.getVertexPosition(i,p).applyMatrix4(left.matrixWorld)
     gap=Math.min(gap,p.distanceTo(temple))
    }
    check(gap<.075,'no contact at temple, gap '+gap)
    advance(84)
    checkGrip()
    // Trace the default viewer's line of sight to the palm and forearm.
    group.rotation.y=-.43
    const eye=v(0,1.30+10.92*Math.sin(.105),10.92*Math.cos(.105))
    react('wave')
    advance(6)
    for(let waveFrame=12;waveFrame<=72;waveFrame+=6){
     advance(6)
     check(weight(left,'Spread')>.72,'closed wave')
     const center=hand.localToWorld(v(0,-.135,0))
     const sleeve=elbow.getWorldPosition(v()).lerp(hand.getWorldPosition(v()),.5)
     for(const point of [center,sleeve]){
      const ray=new Raycaster(eye,point.clone().sub(eye).normalize(),0,eye.distanceTo(point)-.07)
      check(!ray.intersectObject(head).length,'hair hiding wave at frame '+waveFrame)
     }
    }
    advance(38)
    group.rotation.y=0
    advance(30,false)
    check(weight(left,'Point')>.99 && weight(right,'Grip')>.99,'in-game pointing pose')
   }
   return cast.map(c=>c.name)
  })
  console.log('PASS grip, salute, wave and point for',names.join(', '))
 }finally{await browser?.close();await server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
