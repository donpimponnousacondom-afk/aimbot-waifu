import * as THREE from 'three'

// Dimensions match the face shell in art/heads.py. Drawing in the frontal
// projection keeps the spacing of the eyes stable across expressions. The
// geometry itself wraps the cheekbones, so a turn of the head foreshortens it.
const W = 864, H = 512, RES = 500, CY = 150
const profiles = [
  // lash, brow, iris shadow, midtone, jewel, glow, lid lift, brow slope
  ['#321929','#99392b','#4a1228','#ae2824','#ff811f','#ffec70', 2, -.09],
  ['#241f49','#474c97','#131648','#2e42a0','#428efa','#8ef8ff', -16, .08],
  ['#441b39','#a23f68','#54133a','#c22567','#ff70a0','#ffdda4', 9, .03],
  ['#251c41','#236566','#241045','#7530a9','#bd62fb','#f8bdff', 5, -.01],
  ['#210f25','#43203c','#340c30','#971134','#fa374c','#ffa970', -13, -.15],
  ['#321421','#4c1b33','#8f0d3d','#cb1046','#fa395e','#ff8c91', 0, -.13]
]
const mix = (a,b,f) => a+(b-a)*f
const sat = a => Math.max(0, Math.min(1, a))
const smooth = a => (a=sat(a), a*a*(3-2*a))
const channels=['think','panic','rally','wince','inspect','salute','smug','pout','rage','proud']
const namiChannels=[...channels,'fluff','brag']
const mikaChannels=[...channels,'wink']

function shell() {
  const geo = new THREE.PlaneGeometry(W/RES,H/RES,64,40)
  const p = geo.attributes.position
  for(let i=0; i<p.count; i++){
    const x = p.getX(i), y = p.getY(i)+(CY-H/2)/RES
    p.setXYZ(i,x,y,.87*Math.sqrt(Math.max(.001,1-x*x-(y/.93)**2))+.006)
  }
  return geo
}
function ellipse(c,x,y,rx,ry,col,angle=0) {
  c.beginPath()
  c.ellipse(x,y,rx,ry,angle,0,Math.PI*2)
  c.fillStyle=col
  c.fill()
}
function stops(g, colors) {
  for(let i=0;i<colors.length;i+=2) g.addColorStop(colors[i],colors[i+1])
  return g
}
function gleam(c,x,y,w,h,col) {
  c.save()
  c.translate(x,y)
  c.scale(w,h)
  c.beginPath()
  c.moveTo(0,-1)
  c.quadraticCurveTo(.12,-.12,1,0)
  c.quadraticCurveTo(.12,.12,0,1)
  c.quadraticCurveTo(-.12,.12,-1,0)
  c.quadraticCurveTo(-.12,-.12,0,-1)
  c.fillStyle=col
  c.fill()
  c.restore()
}
function glow(c,x,y,rx,ry,bright,faint) {
  c.save()
  c.translate(x,y)
  c.scale(rx,ry)
  ellipse(c,0,0,1,1,stops(c.createRadialGradient(0,0,.03,0,0,1),[0,bright,.5,faint,1,'rgba(255,130,130,0)']))
  c.restore()
}

// A satin-stitched iris for Mika. The darker welt and four pale petals
// hold up when the tiny loops of thread disappear at gameplay scale.
function embroideredIris(c) {
  const [ink,,dark,mid,bright,light]=profiles[5]
  ellipse(c,0,0,89,101,ink)
  ellipse(c,0,0,84,96,stops(c.createLinearGradient(0,-79,0,95),[
    0,dark,.31,mid,.71,bright,1,light
  ]))
  c.lineCap='round'
  for(let j=0;j<52;j++){
    const theta=j*Math.PI/26, x=Math.cos(theta),y=Math.sin(theta)
    c.beginPath()
    c.moveTo(69*x-4*y,80*y+4*x)
    c.lineTo(81*x,93*y)
    c.strokeStyle=j%2?'#ff92abbd':'#f96680b0'
    c.lineWidth=5;c.stroke()
  }
  ellipse(c,0,0,69,80,stops(c.createLinearGradient(0,-69,0,80),[
    0,'#7c103e',.43,'#c81753',.88,'#ff4979',1,'#ff91a0'
  ]))
  c.save()
  c.translate(0,8); c.scale(.92,.92)
  for(const s of [-1,1]){
    ellipse(c,s*22,-9,21,39,'#9b154c94',s*.81)
    ellipse(c,s*19,31,16,30,'#9b154c94',-s*.76)
    ellipse(c,s*22,-12,21,39,'#ffb9df',s*.81)
    ellipse(c,s*19,28,16,30,'#ffe0ec',-s*.76)
    ellipse(c,s*26,-19,8,22,'#fff0f8a8',s*.81)
  }
  ellipse(c,0,9,10,12,'#fff4d9')
  c.restore()
  gleam(c,-48,-39,13,16,'#fff5ed')
  ellipse(c,49,46,5,4,'#ffe5f3')
}

// Cache the jewel, pupil, facet ring and glints together. Only the lids,
// cheeks and mouth need paths on each expression change.
function makeIris(index) {
  const [ink,,dark,mid,bright,light] = profiles[index]
  const iris=document.createElement('canvas')
  iris.width=216; iris.height=264
  const c=iris.getContext('2d')
  c.translate(108,132)
  if(index===5){embroideredIris(c);return iris}
  ellipse(c,0,0,89,116,ink)
  ellipse(c,0,2,83,110,stops(c.createLinearGradient(0,-110,0,112),[
    0,ink,.25,dark,.55,mid,.77,bright,1,light
  ]))
  c.save()
  c.beginPath(); c.ellipse(0,2,82,110,0,0,Math.PI*2); c.clip()
  for(let j=0;j<20;j++){
    const theta=.19+j*.146
    c.fillStyle=j%3===0?light+'6d':j%3===1?mid+'5c':light+'30'
    c.beginPath()
    c.moveTo(48*Math.cos(theta),54*Math.sin(theta))
    c.lineTo(91*Math.cos(theta-.05),121*Math.sin(theta-.05))
    c.lineTo(92*Math.cos(theta+.08),118*Math.sin(theta+.08))
    c.fill()
  }
  c.fillStyle=light+'85'
  c.beginPath(); c.moveTo(-78,30)
  c.bezierCurveTo(-44,83,36,82,75,29)
  c.bezierCurveTo(53,116,-55,114,-78,30)
  c.fill()
  ellipse(c,0,-15,47,75,mid+'a8')
  ellipse(c,0,-18,42,71,stops(c.createLinearGradient(0,-70,0,55),[
    0,ink,.67,dark,1,mid
  ]))
  ellipse(c,0,-23,34,59,ink)
  ellipse(c,8,36,20,7,bright+'6c',-.22)
  ellipse(c,20,-68,88,43,'#a4baff27',-.07)
  ellipse(c,60,-38,15,8,light+'95',.42)
  glow(c,-44,-48,42,43,'#ffffffcd','#fff7fa53')
  ellipse(c,-43,-46,19,23,'#fff',.59)
  ellipse(c,-17,-66,6,6,'#fffef7')
  ellipse(c,-65,-19,5,5,'#fffef7')
  ellipse(c,-35,81,18,8,'#ffffe4af',.42)
  ellipse(c,-57,62,6,4,'#ffffe1',.65)
  if(index===1){
    // A little cluster of air bubbles in the blue of Nami's irises.
    ellipse(c,-43,-46,23,26,'#fff',.59)
    ellipse(c,-11,-64,8,8,'#f3fcff')
    ellipse(c,44,41,20,20,'#b2ffffa9')
    ellipse(c,44,41,15,15,'#588ae5')
    gleam(c,41,38,19,21,'#fff')
    ellipse(c,60,12,6,6,'#e1ffff')
    ellipse(c,22,63,5,5,'#fff')
  } else if (index===2) {
    c.fillStyle='#fff7e6'
    c.beginPath(); c.moveTo(44,55)
    c.bezierCurveTo(7,38,27,17,40,31)
    c.bezierCurveTo(49,12,76,27,44,55)
    c.fill()
  } else {
    gleam(c,46,42,14,index===3?24:17,'white')
    ellipse(c,62,22,4,4,'#fff')
  }
  c.restore()
  return iris
}
function paintEye(c,iris,side,i,m,blink,t) {
  const [ink,brow,,,,,lift,slope]=profiles[i]
  const {happy:h,anger:a,sad:s,surprise:q,blush:b,gazeX,gazeY}=m
  const {think,panic,rally,wince,inspect,salute,smug,pout,rage,proud}=m
  const {fluff=0,brag=0,wink=0}=m
  const plush=i===5
  // Keep the open eye expressive during a wink and animate the two brows
  // independently. Nami starts her salute with both eyes squeezed shut.
  blink*=1-Math.max(rally,panic,rage,smug,i===1?0:salute,inspect,wink)
  blink=Math.max(blink,side<0?Math.max(smug,wink):0,proud,wince)
  const open=1-blink
  c.save()
  c.translate(W/2+side*190,CY+90)
  c.scale(side,1)
  c.rotate(slope*.87-.19*a+.24*s-.04*h-.12*salute-.14*rage+.13*pout+.17*brag)
  if(i===1)c.scale(1.035,1.035)
  // Eye opening. Both eyelids interpolate to the same arc for a clean blink.
  const closed=mix(25-97*h-26*a+7*s,-97,Math.max(smug,proud,wink))
  const narrow=(side<0?74:55)*inspect+40*pout+26*smug+15*salute
  const top=mix(closed,mix(-132-lift+38*a+26*s-20*q+6*h+narrow-18*panic-14*rally-18*fluff,-18,brag),open)
  const base=mix(closed,mix(118+lift*.45-42*h-20*a+15*q-.62*narrow+42*rally+10*fluff,110,brag),open)
  // The plush lid has a low, nearly straight edge and a single tuft.
  const edge=-41+22*a+16*s-31*q+.59*narrow-16*panic-12*rally
  const inner=mix(14,plush?edge:11+14*s-15*a,open)
  const outer=mix(8,plush?edge-5:-18+15*s-13*a,open)
  const firstX=-88+open*([8,-10,-8,-2,32,28][i]+58*a-8*s)
  const firstY=plush?mix(closed,edge-32+27*a,open):top+open*([6,-3,-5,-5,18][i]+60*a-15*s)
  const lastY=plush?mix(closed,edge-26+15*s,open):top-5-open*([0,-4,0,4,12][i]+12*a-29*s)
  const L=-108, R=105
  const topPath=()=>{
    c.moveTo(L,inner)
    c.bezierCurveTo(firstX,firstY,68,lastY,R,outer)
  }
  if(open>.07) {
    c.save()
    c.beginPath(); topPath()
    const round=plush?open*(43+33*h+8*inspect+20*pout):0
    c.bezierCurveTo(68+round,base-5+round,-88-round,base+round,L,inner)
    c.clip()
    c.fillStyle=stops(c.createLinearGradient(0,-102,0,55),[
      0,'#c7b2c7',.32,'#f1e4ee',.55,'#fff9f9',1,'#fffefc'
    ])
    if(plush)c.globalAlpha=sat(panic+.8*smooth((q-.4)/.6)+.68*rage)
    c.fillRect(-120,-160,240,300)
    c.globalAlpha=1
    const ix=plush?side*mix(gazeX*20,24,think):-4+side*mix(gazeX*(26+10*fluff),39,think)-side*27*pout
    const iy=plush?-gazeY*20-10*think+6*s+9*inspect:-10+mix(-gazeY*(28+7*fluff)+6*s,-58,think)+18*pout+10*inspect+37*brag
    c.save()
    c.translate(ix,iy)
    const size=1-.18*q-.08*a+.03*h-.19*rage+.045*fluff+.06*brag
    c.scale(side*size,size*(plush?1-.1*h-.22*inspect-.11*pout:1))
    c.globalAlpha=1-panic
    c.drawImage(iris,-108,-132)
    c.restore()
    if(panic>.01){
      c.save()
      c.globalAlpha=panic
      c.translate(0,-6)
      c.rotate(t*6)
      c.lineCap='round'
      c.beginPath()
      for(let j=0;j<=96;j++){
        const r=3+j*.75, angle=j*.144
        c.lineTo(r*Math.cos(angle),r*Math.sin(angle))
      }
      c.strokeStyle=ink;c.lineWidth=15;c.stroke()
      c.restore()
    }
    // Soft shadow cast on the cornea by the upper lashes.
    c.beginPath(); topPath()
    c.lineWidth=44
    c.strokeStyle='#30144027'
    c.stroke()
    if(brag>.01){
      c.save()
      c.globalAlpha=brag
      ellipse(c,ix-side*27,iy+2,29,17,'#e1f9ff',-.35*side)
      ellipse(c,ix+side*13,iy+12,8,7,'#fff')
      c.restore()
    }
    if(rally>.01){
      c.save()
      c.globalAlpha=rally
      const pulse=1+.088*Math.sin(16*t)
      gleam(c,ix,iy+1,70*pulse,86*pulse,'#ffb629')
      gleam(c,ix,iy+1,49*pulse,64*pulse,'#fff6b0')
      ellipse(c,ix,iy,12,16,'white')
      gleam(c,ix+42,iy-42,14,19,'white')
      c.restore()
    }
    if(inspect>.01){
      c.save()
      c.globalAlpha=inspect
      gleam(c,ix-8*side,iy-3,32,49,'#fffde4')
      c.restore()
    }
    if(s>.18) {
      c.globalAlpha=smooth((s-.18)/.82)
      ellipse(c,26,88,96,23,'#cbf3ffb0')
      ellipse(c,50,68,17,5,'#fff',-.21)
      ellipse(c,22,72,5,3,'#fff')
    }
    c.restore()
    c.globalAlpha=plush?0:open
    // The thin lower lash follows the outside quarter of the lid.
    const lashU=.27
    const x1=mix(R,68,lashU), y1=mix(outer,base-5,lashU)
    const x2=mix(x1,mix(68,-88,lashU),lashU)
    const y2=mix(y1,mix(base-5,base,lashU),lashU)
    const x3=mix(x2,mix(mix(68,-88,lashU),mix(-88,L,lashU),lashU),lashU)
    const y3=mix(y2,mix(mix(base-5,base,lashU),mix(base,inner,lashU),lashU),lashU)
    c.beginPath(); c.moveTo(R,outer)
    c.bezierCurveTo(x1,y1,x2,y2,x3,y3)
    c.bezierCurveTo(x2+4,y2+3,x1+9,y1+4,R+5,outer-4)
    c.fillStyle=ink
    c.fill()
    c.beginPath(); c.moveTo(-82,firstY*.6-21)
    c.quadraticCurveTo(-52,firstY*.89-25,9,top*.79-25)
    c.quadraticCurveTo(-48,firstY*.92-30,-82,firstY*.6-21)
    c.fillStyle=brow+'70'
    c.fill()
    c.globalAlpha=1
  }
  const thick=25+7*a+3*h+(i===4?4:0)
  c.globalAlpha=1-wince
  c.fillStyle=ink
  c.beginPath(); topPath()
  if(plush){
    c.lineCap='round'; c.strokeStyle=ink
    c.lineWidth=31+4*a-7*blink; c.stroke()
    // Sample the cubic at t=.8 so the tuft stays on the lid through a wink.
    const tx=.008*L+.096*firstX+.384*68+.512*R
    const ty=.008*inner+.096*firstY+.384*lastY+.512*outer
    c.globalAlpha*=open
    c.lineWidth=15
    c.beginPath();c.moveTo(tx,ty)
    c.quadraticCurveTo(tx+7,ty-7*open,tx+10,ty-28*open);c.stroke()
  } else {
    c.quadraticCurveTo(121,outer+6,137,outer-30)
    c.quadraticCurveTo(113,outer-18,101,outer-38)
    c.quadraticCurveTo(115,outer-42,117,outer-63)
    c.quadraticCurveTo(103,outer-47,84,outer-58)
    c.bezierCurveTo(53,lastY-thick-10,firstX-5,firstY-thick,L,inner)
    c.fill()
  }
  if(blink>.5) {
    // Smooth the silhouette when a smile pinches the eyes shut.
    c.globalAlpha=smooth((blink-.5)*2)*(1-wince)
    c.lineCap='round'
    c.beginPath(); topPath()
    c.lineWidth=12
    c.strokeStyle=ink; c.stroke()
    c.globalAlpha=1
  }
  if(wince>.01){
    c.globalAlpha=wince;c.strokeStyle=ink;c.lineWidth=26
    c.lineJoin='round';c.lineCap='round'
    c.beginPath();c.moveTo(70,-68);c.lineTo(-69,0);c.lineTo(72,46);c.stroke()
    c.lineWidth=13
    c.beginPath();c.moveTo(-2,-30);c.lineTo(22,-74);c.stroke()
  }
  c.globalAlpha=1
  if(s>.28) {
    c.globalAlpha=smooth((s-.28)/.72)
    ellipse(c,81,51,17,12,'#94cada')
    ellipse(c,80,48,16,10,'#d7f5ff')
    ellipse(c,76,46,8,5,'#fff')
    c.globalAlpha=1
  }
  c.restore()
  // Brows can tilt independently of the lid.
  c.save()
  c.translate(W/2+side*181,CY-66+9*a+8*s+8*b-19*q-9*h+side*22*think-19*panic+32*inspect-12*smug)
  c.scale(side,1)
  c.rotate(slope+.36*s-.46*a+.07*h-.24*inspect-.18*salute+.25*smug*side-.12*rage+.24*wince+.24*brag)
  c.beginPath()
  c.moveTo(-81,5)
  c.bezierCurveTo(-70,-12,28,-34,86,-1)
  c.bezierCurveTo(24,-18,-25,-6,-71,12)
  c.quadraticCurveTo(-82,15,-81,5)
  c.fillStyle=brow
  c.fill()
  c.restore()
}
function paintMouth(c,i,m,t) {
  const {happy:h,anger:a,sad:s,surprise:q,blush:b,talk:k}=m
  const ink=['#72302e','#6e3843','#89374e','#623247','#562331','#872338'][i]
  const speech=k*(.7+.3*Math.sin(t*30))
  const {think,panic,rally,wince,inspect,salute,smug,pout,rage,proud}=m
  const {fluff=0,brag=0}=m
  let smile=mix([13,12,16,7,18,17][i]+13*h-40*a-39*s+3*b,-16,q)
  let gap=Math.min(92,63*smooth((h-.19)/.81)+41*a+53*q+3*s+47*speech)
  let w=Math.max(24,[53,47,44,43,52,54][i]+19*h+14*a-13*s-24*q-9*speech)
  // Blend contours, including the opening, so a new shot can interrupt any pose.
  function shape(v,rise,opening,width){
    smile=mix(smile,rise,v);gap=mix(gap,opening,v);w=mix(w,width,v)
  }
  shape(think,7,0,37)
  shape(panic,-21,77+11*speech,42)
  shape(rally,14,92,78)
  shape(wince,-25,0,56)
  shape(inspect,-3,0,53)
  shape(salute,21,0,60)
  shape(smug,34,35,89)
  shape(pout,-12,0,35)
  shape(rage,-23,54+5*speech,84)
  shape(proud,32,34,82)
  if(i===5)shape(m.wink,24,7+34*speech,62)
  // Morph the double curve into a little round 'o'. Her brag uses the
  // syllables supplied by the rig, independent of the ambient chatter cycle.
  const curious=fluff*(1-smooth((h-.32)/.54)), syllable=smooth(k*2.7)
  const round=sat(curious+brag*syllable)
  shape(curious,-21,56+15*k,23)
  shape(brag,mix(17,-32-32*k,syllable),syllable*(86+70*k),mix(56,35+11*k,syllable))
  const cat=mix([13,15,3,7,1,1][i]*(1-sat(a+s+q+inspect+salute+rally+proud))+think*17+pout*7+wince*15,20,brag)*(1-round)
  const mid=smile-cat
  c.save()
  c.translate(W/2-21*think-26*pout,CY+257-(.38-.32*round)*gap-8*proud-8*smug)
  c.rotate((i===4?-.07:i===5?-.08-.1*m.wink:0)+s*.06-.15*smug)
  c.lineCap='round'; c.lineJoin='round'
  c.lineWidth=i===1||i===5?10:8.4
  c.strokeStyle=ink
  const contour=()=>{
    c.beginPath(); c.moveTo(-w,0)
    const edge=w*(.86+.14*round)
    c.bezierCurveTo(-edge,smile*.6,-w*.53,smile+cat*.65,0,mid)
    c.bezierCurveTo(w*.53,smile+cat*.65,edge,smile*.6,w,0)
    if(gap>3){
      const lower=w*(.73+.27*round),depth=smile+gap*(1.35-.34*round)
      c.bezierCurveTo(lower,depth,-lower,depth,-w,0)
    }
  }
  contour()
  if(gap>3) {
    c.fillStyle=stops(c.createLinearGradient(0,0,0,Math.max(14,smile+gap)),[
      0,'#712541',.49,'#b5385f',1,'#e76978'
    ])
    c.fill()
    c.save(); c.clip()
    const tongue=smile+gap*(1-.38*round)
    ellipse(c,-4,tongue+1,w*.82,gap*(.49-.27*round),'#ff848c')
    ellipse(c,6,tongue-gap*(.32-.16*round),w*.23,3,'#ffc0b5')
    const teeth=sat(rage+proud+smug)
    if(teeth>.01){
      c.globalAlpha=teeth
      c.fillStyle='#fffcf3';c.fillRect(-w,-65,2*w,180)
      if(rage>.01){
        c.globalAlpha=rage
        c.beginPath();c.moveTo(-w,12);c.quadraticCurveTo(0,-9,w,12)
        c.moveTo(-w*.5,4);c.lineTo(-w*.46,-12)
        c.moveTo(w*.44,4);c.lineTo(w*.4,18)
        c.strokeStyle='#ab6367';c.lineWidth=5;c.stroke()
        c.strokeStyle=ink;c.lineWidth=8.4
      }
      c.globalAlpha=1
    }
    if(i===0 || i===4 || i===5) {
      c.fillStyle='#fffbec'
      c.beginPath(); c.moveTo(-w*.82,-8); c.lineTo(-w*.59,smile+21)
      c.lineTo(-w*.30,-8+smile); c.lineTo(-w*.5,-45)
      c.fill()
    }
    if(smug>.01){
      c.globalAlpha=smug;c.fillStyle='#af3655'
      c.beginPath();c.moveTo(w*.37,32);c.lineTo(w*.54,53);c.lineTo(w*.79,10);c.lineTo(w*.86,75);c.lineTo(0,84);c.fill()
    }
    c.restore()
    contour()
  }
  c.stroke()
  c.restore()
}
function paint(c,iris,i,m,t,blink) {
  c.clearRect(0,0,W,H)
  const b=sat(.30 + m.blush*.64 + m.anger*.22 + m.happy*.19 + (i===2?.11:i===1?.18:i===5?.13:0))
  c.globalAlpha=b*.65
  glow(c,W/2,356,285,58,'#ff7180a0','#ff71805a')
  for(const side of [-1,1]) {
    const x=W/2+side*257, y=CY+217
    c.globalAlpha=.35+b*.65
    if(i===1||i===5)glow(c,x,y,118,63,'#ff5679ce','#ff78968c')
    else glow(c,x,y,107,55,'#ff556bae','#ff76857b')
    c.globalAlpha=.55+b*.45
    for(let j=-1;j<=1;j++) ellipse(c,x+j*16,y+1,3,13,'#eb505dd0',.47)
    ellipse(c,x+35*side,y-11,6,4,'#fff1d9')
    ellipse(c,x+48*side,y-7,3,2,'#fff1d9')
    if(m.pout>.01){
      c.globalAlpha=m.pout
      glow(c,x-side*27,y+13,115,72,'#f95866bd','#ff637d6e')
      c.beginPath()
      c.arc(x-side*33,y+12,57,side>0?-.63:Math.PI-.9,side>0?.9:Math.PI+.63)
      c.lineCap='round';c.lineWidth=8;c.strokeStyle='#ae5260';c.stroke()
      ellipse(c,x+side*3,y-15,11,6,'#ffe9d7')
    }
  }
  c.globalAlpha=1
  ellipse(c,W/2+1,330,5,3,'#dc79456e',-.12)
  ellipse(c,W/2-3,325,6,3,'#fff9e289',-.14)
  for(const side of [-1,1]) paintEye(c,iris,side,i,m,blink,t)
  if(i===5)for(const side of [-1,1])ellipse(c,W/2+side*188,CY+219,8,7,'#65243a')
  if(i===4) ellipse(c,726,324,5,5,'#582437')
  if(i===3) gleam(c,144,332,11,15,'#fff7c0')
  paintMouth(c,i,m,t)
}

// Small manga accents sit in the hair, independent of the face decal. Each
// layered shape is triangulated and packed into a single draw call.
function makeAccent(i) {
  const pos=[],tint=[]
  function layer(shape,fill,size=1,angle=0,x=0,y=0,z=0,base=fill) {
    const geometry=new THREE.ShapeGeometry(shape,12)
    const coords=geometry.attributes.position
    const a=new THREE.Color(fill), b=new THREE.Color(base), rgb=new THREE.Color()
    const co=Math.cos(angle)*size, si=Math.sin(angle)*size
    for (const n of geometry.index.array) {
      const px=coords.getX(n),py=coords.getY(n)
      pos.push(px*co-py*si+x,py*co+px*si+y,z)
      rgb.copy(b).lerp(a,sat(.5+py*.56))
      tint.push(rgb.r,rgb.g,rgb.b)
    }
    geometry.dispose()
  }
  function dot(x,y,w,h,angle=0) {
    const p=new THREE.Shape()
    p.absellipse(0,0,w,h,0,Math.PI*2,false,angle)
    layer(p,'#ffffff',1,0,x,y,.048)
  }
  if(i===0) {
    for(let n=0;n<4;n++){
      const angle=Math.PI*n*.5
      for(const halo of [1,0]){
        const d=halo*.082
        const p=new THREE.Shape()
        p.moveTo(.13-d,.89+d)
        p.bezierCurveTo(.22-d,.44-d,.44-d,.22-d,.89+d,.13-d)
        p.lineTo(.89+d,.43+d)
        p.bezierCurveTo(.57+d,.47+d,.47+d,.57+d,.43+d,.89+d)
        p.closePath()
        layer(p,halo?'#fff':'#ff1636',1,angle,0,0,halo?0:.025)
      }
    }
  } else if(i===1) {
    const p=new THREE.Shape()
    p.moveTo(-.08,1.12)
    p.bezierCurveTo(-.15,.66,-.66,-.03,-.66,-.38)
    p.bezierCurveTo(-.66,-1.2,.66,-1.2,.66,-.38)
    p.bezierCurveTo(.66,.04,.45,.74,-.08,1.12)
    layer(p,'#ffffff',1.14)
    layer(p,'#167bd5',1,0,0,0,.014)
    layer(p,'#18a8ff',.88,0,0,-.01,.026,'#a6faff')
    dot(.24,.15,.105,.26,.33)
    dot(.32,-.22,.087,.09)
    dot(-.28,-.59,.18,.07,-.73)
  } else if(i===2) {
    const p=new THREE.Shape()
    p.moveTo(0,-.92)
    p.bezierCurveTo(-.2,-.68,-1.06,-.18,-.94,.39)
    p.bezierCurveTo(-.85,.9,-.32,.93,0,.56)
    p.bezierCurveTo(.32,.93,.85,.9,.94,.39)
    p.bezierCurveTo(1.06,-.18,.2,-.68,0,-.92)
    layer(p,'#fff',1.14)
    layer(p,'#ff1757',1,0,0,0,.014)
    layer(p,'#ff859e',.9,0,0,.023,.026,'#ff1757')
    dot(-.5,.48,.18,.08,.56)
    dot(-.69,.2,.073,.073)
    layer(p,'#fff',.52,-.54,-1.12,.93)
    layer(p,'#ff3b70',.43,-.54,-1.12,.93,.018)
  } else if(i===3) {
    const p=new THREE.Shape()
    p.moveTo(0,1.25)
    p.quadraticCurveTo(.17,.18,1,0)
    p.quadraticCurveTo(.17,-.18,0,-1.25)
    p.quadraticCurveTo(-.17,-.18,-1,0)
    p.quadraticCurveTo(-.17,.18,0,1.25)
    for(const [x,y,size] of [[0,0,1],[.85,.95,.48],[1.2,.31,.23]]){
      layer(p,'#fff',size*1.22,0,x,y)
      layer(p,'#ffad18',size,0,x,y,.014)
      layer(p,'#ffed51',size*.79,0,x,y,.024)
      layer(p,'#ffffcb',size*.42,0,x,y,.034)
    }
  } else if(i===5) {
    // Notched cherry petals echo the embroidery on Mika's obi.
    const p=new THREE.Shape()
    p.moveTo(0,0)
    p.bezierCurveTo(-.23,.11,-.68,.78,-.17,1.04)
    p.lineTo(0,.84);p.lineTo(.17,1.04)
    p.bezierCurveTo(.68,.78,.23,.11,0,0)
    for(let n=0;n<5;n++){
      const angle=Math.PI*2*n/5
      layer(p,'#fff',1.18,angle)
      layer(p,'#ff8baf',1,angle,0,0,.014,'#df144c')
    }
    const core=new THREE.Shape()
    core.absarc(0,0,.26,0,Math.PI*2,false)
    layer(core,'#ffda56',1,0,0,0,.027)
    dot(-.08,.09,.08,.08)
  } else {
    for (const halo of [1,0]){
      const d=halo*.08
      const p=new THREE.Shape()
      p.moveTo(-.11+d,-.51)
      p.bezierCurveTo(-.11+d,-.94-d,-1.18-d,-1.17-d,-1.05-d,-.6)
      p.bezierCurveTo(-.98-d,-.25+d,-.57,-.19+d,-.39-d,-.24+d)
      p.lineTo(-.39-d,.82+d);p.lineTo(.93+d,1.13+d)
      p.lineTo(.93+d,-.24)
      p.bezierCurveTo(.93+d,-.72-d,-.07-d,-.86-d,.02-d,-.36)
      p.bezierCurveTo(.08-d,-.05+d,.46,.02+d,.65-d,-.02+d)
      p.lineTo(.65-d,.64-d);p.lineTo(-.11+d,.47-d)
      p.closePath()
      layer(p,halo?'#fff':'#ffe77d',1,0,0,0,halo?0:.022,halo?'#fff':'#ff974e')
    }
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(tint,3))
  const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  mesh.name='Reaction'
  let elapsed=0
  function update(t,dt,{happy,anger,sad,blush,closed,panic,inspect,smug,fluff=0,brag=0,salute,wink=0}){
    const value=[anger,Math.max(sad,blush*(1-sat(fluff+brag+salute)),panic),happy,Math.max(happy,inspect),Math.max(smug,Math.min(happy,closed)),Math.max(happy,wink)][i]
    const weight=smooth((value-.45)/.43)
    mesh.visible=weight>.01
    if(!mesh.visible){elapsed=0;return}
    elapsed+=Math.max(0,dt)
    const bob=Math.sin(t*7)
    const pulse=1+.13*Math.sin(elapsed*24)*Math.exp(-elapsed*3)
    const size=[.218,.211,.213,.186,.23,.186][i]*weight*pulse
    mesh.scale.setScalar(size)
    if(i===0) {
      mesh.position.set(-.6,.57,1.015)
      mesh.rotation.z=-.135+.1*Math.sin(t*23)
    } else if(i===1) {
      mesh.position.set(-.66,.61-.34*smooth(elapsed/.77),1.072)
      mesh.rotation.z=-.35+.07*bob
    } else if(i===5){
      mesh.position.set(-.79,.44+.16*smooth(elapsed/.72)+.046*bob,1.075)
      mesh.rotation.z=-.24+.32*smooth(elapsed/.64)+.09*bob
    } else {
      mesh.position.set(i===3?-.95:1.04,.52+.135*smooth(elapsed/.73)+.08*bob,.89)
      mesh.rotation.z=(i===2?-.29:.12)+.13*Math.sin(t*9)
    }
  }
  return {mesh,update}
}

export function makeFace(index) {
  const canvas=document.createElement('canvas')
  canvas.width=W; canvas.height=H
  const ctx=canvas.getContext('2d')
  const iris=makeIris(index)
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  const mat=new THREE.MeshBasicMaterial({map, transparent:true, depthWrite:false, toneMapped:false})
  const group=new THREE.Mesh(shell(),mat)
  group.name='Expression'
  group.renderOrder=1
  const accent=makeAccent(index)
  group.add(accent.mesh)
  const controls=index===1?namiChannels:index===5?mikaChannels:channels
  let last='', at=-1, nextBlink=-1
  const m={}
  function update(t,dt,input={}) {
    const {happy=0,anger=0,sad=0,surprise=0,blush=0,closed=0,talk=0,gazeX=0,gazeY=0}=input
    Object.assign(m,{happy,anger,sad,surprise,blush,closed,talk,gazeX,gazeY})
    for(const channel of controls)m[channel]=sat(input[channel]||0)
    accent.update(t,dt,m)
    if(nextBlink<0 || t<at) nextBlink=t+1.83+index*.47
    let age=t-nextBlink
    if(age>.22) nextBlink=t+2.35+Math.random()*2.9
    const blink=Math.max(smooth(closed/.83),smooth(age/.068)*(1-smooth((age-.091)/.123)))
    // Upload only changed expressions. Timed blinks stay smooth at high FPS.
    const pose=[happy,anger,sad,surprise,blush,blink,talk,gazeX,gazeY]
    for(const channel of controls)pose.push(m[channel])
    const dynamic=talk>.03||m.rally>.01||m.panic>.01
    const key=pose.map((v,j)=>Math.round(v*(j===4?16:48))).join(',')+(dynamic?'t'+Math.floor(t*30):'')
    if(key===last || (t>at && t-at<.028 && blink<.02 && at>=0)) return
    last=key; at=t
    paint(ctx,iris,index,m,t,blink)
    map.needsUpdate=true
  }
  // Start the idle blink clock at first use, independent of model download time.
  update(0,0)
  nextBlink=-1
  return {group,update}
}
