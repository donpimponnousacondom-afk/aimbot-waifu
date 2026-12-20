import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {dedup,weld,meshopt,prune} from '@gltf-transform/functions'
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer'
import {readdir} from 'node:fs/promises'
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder})
for(let f of (await readdir('public/models')).filter(f=>f.endsWith('.glb'))){
 const doc=await io.read('public/models/'+f)
 // Meshopt bakes the decode scale and offset into leaf transforms. Keep those
 // separate from the Blender pivots that the animation code rotates and scales.
 const pivots=new Map()
 for(const joint of doc.getRoot().listNodes()){
  if(!/^(?:Upper|Lower|Hand|Leg|Ear|Tail|Sprout|FoxMask|FoxBell)[LR]?$/.test(joint.getName()))continue
  pivots.set(joint, joint.getMatrix().slice())
  if(joint.getMesh()){
   joint.addChild(doc.createNode(joint.getName()+'Shape').setMesh(joint.getMesh()))
   joint.setMesh(null)
  }
 }
 await doc.transform(dedup(),weld(),prune({keepLeaves:true}),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:15,quantizeNormal:10}))
 for(const [joint,original] of pivots){
  if(joint.isDisposed() || joint.getMatrix().some((x,i)=>Math.abs(x-original[i])>1e-6))
   throw Error('Packing changed an animation pivot in '+f+' / '+joint.getName())
 }
 if(/^body\d+\.glb$/.test(f)){
  for(const palm of ['PalmL','PalmR']){
   const mesh=doc.getRoot().listMeshes().find(m=>m.getName()===palm)
   const keys=mesh?.getExtras().targetNames
   if(!keys || !['Spread','Relax','Grip','Fist','Point'].every(k=>keys.includes(k)) ||
      mesh.listPrimitives().some(p=>p.listTargets().length!==keys.length))
    throw Error('Missing hand shape keys in '+f+' / '+palm)
  }
 }
 await io.write('dist/models/'+f,doc)
 console.log(f)
}
