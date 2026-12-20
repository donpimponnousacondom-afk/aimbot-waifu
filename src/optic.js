import * as T from 'three'

// The rail is .355 below the line of sight. The aperture stays empty, so
// the target and the game's own reticle remain sharp on both renderers.
export function makeOptic(){
 const frame=new T.Group()
 frame.name='Reflex'
 const shell=new T.MeshStandardMaterial({color:0x202335,roughness:.43,metalness:.22})
 const inset=new T.MeshStandardMaterial({color:0x090d18,roughness:.64})
 const alloy=new T.MeshStandardMaterial({color:0x65768d,roughness:.32,metalness:.46})
 const pearl=new T.MeshStandardMaterial({color:0xeff4ff,roughness:.29,metalness:.09})
 const accent=new T.MeshStandardMaterial({color:0xff5a14,roughness:.31,metalness:.13})
 accent.name='Accent optic'
 const diode=new T.MeshBasicMaterial({color:0x79f6ff})
 // The window pivots forward onto the rail. The foot stays bolted to
 // the receiver, so changing aim direction never moves the sight zero.
 const hinge=new T.Group()
 hinge.position.set(0,-.224,0)
 frame.add(hinge)
 const windowParts=new Map(),fixedParts=new Map(),postParts=new Map(),shoeParts=new Map()
 let batches=windowParts
 function addGeometry(geo,mat){
  if(geo.index)geo=geo.toNonIndexed()
  if(!batches.has(mat))batches.set(mat,{position:[],normal:[]})
  const batch=batches.get(mat)
  for(const key of ['position','normal'])batch[key].push(...geo.attributes[key].array)
  geo.dispose()
 }
 // Profiles are specified from the player's viewpoint. Sweep along the
 // carbine's X axis, with the eyepiece toward positive X.
 const mirror=right=>[...right,...right.slice().reverse().map(([x,y])=>[-x,y])]
 const shape=points=>new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
 function part(mat,pts,front,back,bevel=.0002,hole=null){
  const s=shape(pts)
  if(hole)s.holes.push(shape(hole))
  const geo=new T.ExtrudeGeometry(s,{depth:back-front,steps:1,bevelEnabled:true,
   bevelSegments:1,bevelThickness:bevel,bevelSize:bevel})
  addGeometry(geo.rotateY(Math.PI/2).translate(front,0,0),mat)
 }
 const outer=mirror([[.228,-.283],[.281,-.243],[.334,.037],[.334,.164],[.25,.25],[.209,.262]])
 const aperture=mirror([[.191,-.222],[.227,-.196],[.282,.046],[.282,.147],[.213,.218],[.19,.225]])
 part(shell,outer,-.091,.074,.006,aperture)
 part(inset,mirror([[.203,-.243],[.245,-.212],[.301,.043],[.301,.155],[.223,.235],[.194,.244]]),
  .075,.081,.002,aperture)
 // Captive dovetail, two-step receiver and recessed power indicator.
 batches=fixedParts
 part(inset,mirror([[.189,-.351],[.21,-.327],[.21,-.313],[.17,-.295]]),-.268,.213,.004)
 part(shell,mirror([[.207,-.32],[.242,-.287],[.242,-.266],[.192,-.23]]),-.232,.226,.007)
 part(alloy,mirror([[.163,-.305],[.188,-.283],[.158,-.254]]),.224,.232,.003)
 part(inset,mirror([[.139,-.299],[.161,-.282],[.137,-.26]]),.232,.237)
 part(accent,mirror([[.024,-.298],[.09,-.266],[.047,-.266],[.018,-.281]]),.237,.239)
 for(const side of [-1,1]){
  batches=windowParts
  const panel=(m,p,a,b,r)=>part(m,p.map(([x,y])=>[x*side,y]),a,b,r)
  panel(pearl,[[.25,-.218],[.276,-.203],[.331,.059],[.331,.158],
   [.25,.24],[.222,.24],[.307,.147],[.307,.046]],-.066,.082,.003)
  panel(accent,[[.284,-.126],[.308,-.022],[.291,-.042],[.267,-.145]],.084,.087)
  panel(diode,[[.298,.066],[.318,.066],[.318,.081],[.298,.081]],.085,.087)
  batches=fixedParts
  panel(accent,[[.179,-.323],[.218,-.311],[.226,-.289],[.194,-.289]],-.203,.203,.002)
  for(const [x,r,mat] of [[.228,.025,inset],[.232,.017,alloy],[.235,.009,shell]]){
   const cap=new T.CylinderGeometry(r,r,.007,8).rotateZ(Math.PI/2)
   addGeometry(cap.translate(x,-.282,side*.206),mat)
  }
  // Visible axle and washer on each side of the folding window.
  for(const [z,r,mat] of [[.246,.048,shell],[.259,.034,alloy],[.265,.019,inset]]){
    addGeometry(new T.CylinderGeometry(r,r,.017,12).rotateX(Math.PI/2)
      .translate(0,-.224,side*z),mat)
  }
 }
 // A low front post marks the far end of the forearm. It folds down
 // as the reflex window rises, leaving the full aperture clear.
 const blade=new T.Group(),shoe=new T.Group()
 blade.position.set(-1.612,-.298,0)
 frame.add(shoe)
 shoe.add(blade)
 batches=shoeParts
 part(shell,mirror([[.125,-.36],[.125,-.316],[.092,-.286]]),-1.715,-1.512,.006)
 batches=postParts
 part(shell,mirror([[.101,-.313],[.101,-.246],[.058,-.197],[.043,-.043]]),-1.658,-1.575,.004)
 part(inset,mirror([[.084,-.293],[.084,-.25],[.032,-.191],[.028,-.057]]),-1.575,-1.568)
 part(accent,mirror([[.018,-.115],[.018,-.058]]),-1.567,-1.563)
 for(const [parent,parts] of [[frame,fixedParts],[hinge,windowParts],[shoe,shoeParts],[blade,postParts]])for(const [mat,batch] of parts){
  const geo=new T.BufferGeometry()
  for(const attr of ['position','normal'])geo.setAttribute(attr,new T.Float32BufferAttribute(batch[attr],3))
  geo.translate(-parent.position.x,-parent.position.y,0)
  parent.add(new T.Mesh(geo,mat))
 }
 frame.raise=amount=>{
  hinge.rotation.z=(1-amount)*Math.PI/2
  blade.rotation.z=-amount*Math.PI/2
  shoe.position.y=-.146*amount
 }
 return frame
}
