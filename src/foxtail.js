import * as T from 'three'
import {mix,smooth} from './data.js'

// All curvature is in the rig. The seed head itself is a static, tapered
// core with a halo of silky blades, built once in one vertex-coloured mesh.
function seedHead(){
 const xyz=[],colors=[],indices=[],normals=[]
 const base=new T.Color('#95b657'),mid=new T.Color('#d3eb86'),cream=new T.Color('#fffbe5')
 const normal=new T.Vector3(),shade=new T.Color()
 let seed=3491
 function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return seed/4294967296
 }
 function vertex(x,y,z,c,n){
  xyz.push(x,y,z);colors.push(c.r,c.g,c.b);normals.push(n.x,n.y,n.z)
 }
 const radius=t=>.149*Math.pow(Math.sin(Math.PI*t),.47)*(1.12-.25*t)
 for(let row=0;row<=16;row++){
  const t=row/16,r=radius(t)
  for(let col=0;col<24;col++){
   const a=col*Math.PI/12,x=Math.cos(a),z=Math.sin(a),j=row*24+col,k=row*24+(col+1)%24
   vertex(r*x,t*.94,r*z,shade.copy(base).lerp(mid,t),normal.set(x,1.3*(t-.5),z).normalize())
   if(row<16)indices.push(j,j+24,k,k,j+24,k+24)
  }
 }
 for(let i=0;i<1480;i++){
  const t=(i+random())/1480,a=i*2.39996,x=Math.cos(a),z=Math.sin(a)
  const r=radius(t)*.96,h=t*.94,spread=.044+random()*.065,w=.006+random()*.012
  const reach=.043+.093*random()+.055*t
  const end=r+spread*(1-.78*smooth((t-.72)/.28)),sway=(random()-.5)*.064
  const j=xyz.length/3
  normal.set(x,.96*(t-.5),z).normalize()
  shade.copy(base).lerp(mid,.22+t*.65).multiplyScalar(.7+random()*.34)
  vertex(x*r-z*w,h,z*r+x*w,shade,normal)
  vertex(x*r+z*w,h,z*r-x*w,shade,normal)
  shade.lerp(cream,.54+random()*.46)
  vertex(x*end-z*sway,h+reach,z*end+x*sway,shade,normal)
  indices.push(j,j+1,j+2,j+2,j+1,j)
 }
 const mesh=new T.BufferGeometry()
 for(const [key,data] of Object.entries({position:xyz,normal:normals,color:colors})){
  mesh.setAttribute(key,new T.Float32BufferAttribute(data,3))
 }
 mesh.setIndex(indices)
 return new T.Mesh(mesh,new T.MeshStandardMaterial({vertexColors:true,roughness:.93}))
}

export function makeFoxtail(hand){
 // In the glove's bind pose the fingers curl around X. The shaft exits on
 // the thumb side, so the palm stays closed around it through every flick.
 const root=new T.Group()
 root.name='Foxtail'
 root.position.set(0,-.202,.126)
 root.rotation.z=Math.PI/2
 root.visible=false
 hand.add(root)
 const gold=new T.MeshStandardMaterial({color:0xffbc41,metalness:.3})
 const blue=new T.MeshStandardMaterial({color:0x4357bf})
 const stem=new T.MeshStandardMaterial({color:0x85ab48})
 function tube(parent,y,h,top,bottom,mat){
  const piece=new T.Mesh(new T.CylinderGeometry(top,bottom,h,10),mat)
  piece.position.y=y
  parent.add(piece)
 }
 tube(root,0,.49,.043,.049,blue)
 tube(root,.233,.061,.041,.059,gold)
 tube(root,-.24,.037,.057,.046,gold)
 let parent=root
 const joints=[]
 for(let i=0;i<7;i++){
  const joint=new T.Group()
  joint.position.y=i===0?.254:.154
  parent.add(joint)
  tube(joint,.077,.162,.013,.017,stem)
  joints.push(joint)
  parent=joint
 }
 const tuft=seedHead()
 tuft.position.y=.126
 parent.add(tuft)
 // A delayed bend travels down the stem. No geometry uploads per frame,
 // and a replay at a different frame rate follows the same wrist path.
 return (t,size,reach)=>{
  root.visible=size>.001
  if(!root.visible)return
  root.scale.setScalar(size)
  for(let i=0;i<joints.length;i++){
   const lag=t-.023*i
   const flex=mix(.28*Math.sin(10.3*lag-.9),-.87*Math.cos((lag-1.94)*7.2),reach)
   joints[i].rotation.set((flex-.15)*(.043+.035*i),0,.017+.024*Math.sin(7*lag))
  }
  tuft.rotation.x=-.19+.23*Math.sin(10.3*t-2.28)-.73*reach*Math.cos((t-2.09)*7.2)
  tuft.rotation.z=.12-.12*Math.sin(7*t)
  tuft.scale.setScalar(1+reach*.68)
 }
}
