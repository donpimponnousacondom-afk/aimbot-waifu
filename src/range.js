import * as THREE from 'three'

// All surfaces, scenery, lettering and lighting on this rooftop are constructed at
// runtime. Architectural shading is baked into one vertex-colour batch per layer.
const PI = Math.PI
const add = (a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]]
const mix = (a,b,v) => a.map((n,i)=>n+(b[i]-n)*v)
const mul = (a,n) => a.map(v=>v*n)
const tint = (a,b) => a.map((v,i)=>v*b[i])
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit = a => mul(a,1/(Math.hypot(...a)||1))
const clamp = v=>Math.max(0, Math.min(1,v))
function rgb(s) {return [s>>16,(s>>8)&255,s&255]}
const linear = Array.from({length:256},(_,i)=>(i>10 ? ((i/255+.055)/1.055)**2.4 : i/3294.6))
const lut = n=>linear[n>255?255:n<0?0:n|0]
const warm = rgb(0xff7029), white=rgb(0xfffefa), ice=rgb(0xe4f0f8), blue=rgb(0x9ab5cc),
  ink=rgb(0x20304a), metal=rgb(0x526986), silver=rgb(0xb8cdda), teal=rgb(0x34e7fa)
class Paint {
  constructor(software=false) {
    this.software=software
    this.p = []; this.c = []
    this.origin = [0,0,0]; this.cs=1; this.sn=0
  }
  local(x=0,y=0,z=0,r=0) {
    this.origin=[x,y,z]; this.cs=Math.cos(r); this.sn=Math.sin(r)
  }
  v(a,c) {
    this.p.push(this.origin[0]+a[0]*this.cs+a[2]*this.sn,this.origin[1]+a[1],this.origin[2]+a[2]*this.cs-a[0]*this.sn)
    this.c.push(lut(c[0]),lut(c[1]),lut(c[2]))
  }
  tri(a,b,c,ac,bc=ac,cc=ac) {
    this.v(a,ac); this.v(b,bc); this.v(c,cc)
  }
  quad(a,b,c,d,ac,bc=ac,cc=ac,dc=ac) {
    this.tri(a,b,c,ac,bc,cc); this.tri(a,c,d,ac,cc,dc)
  }
  panel(x,y,z,w,h,col,top=col,r=0){
    const l=x-w*.5,b=y-h*.5,s=x+w*.5,t=y+h*.5
    this.quad([l+r,b,z],[s+r,b,z],[s,t,z],[l,t,z],col,col,top,top)
  }
  // Extruded XY plate. The lit upper lip and occluded foot are baked separately.
  block(x,y,z,w,h,d,col,r=0,ao=.84,moving=false) {
    const l=x-w*.5,b=y-h*.5,f=z+d*.5,s=x+w*.5,t=y+h*.5,k=z-d*.5
    const light=clamp(.19-.79*this.sn)
    const base=tint(col,[.79+.24*light,.88+.119*light,.98]), top=tint(col,[1.09,1.04,1.01]),bot=mul(base,ao)
    const left=tint(col,[1,.985,.99]), right=tint(col,[.6,.72,.84]),lower=mul(right,.68)
    if(this.software&&!moving){
      // The player can turn but never walk. Omit faces which cannot be seen
      // from the firing point, and let the painted panel seams suggest bevels.
      const [ox,oy,oz]=this.origin
      const cx=-ox*this.cs+oz*this.sn, cy=1.65-oy, cz=-ox*this.sn-oz*this.cs
      if(cz>f)this.panel(x,y,f,w,h,bot,base)
      if(cz<k)this.panel(x,y,k,w,h,bot,base)
      if(cx<l||cx>s){
        const edge=cx<l?l:s, light=cx<l?left:right, shadow=mul(light,ao)
        this.quad([edge,b,k],[edge,b,f],[edge,t,f],[edge,t,k],shadow,shadow,light,light)
      }
      if(cy>t||cy<b){
        const edge=cy>t?t:b
        this.quad([l,edge,k],[s,edge,k],[s,edge,f],[l,edge,f],cy>t?top:lower)
      }
      return
    }
    let arc = r? [[l+r,b],[s-r,b],[s,b+r],[s,t-r],[s-r,t],[l+r,t],[l,t-r],[l,b+r]]:[[l,b],[s,b],[s,t],[l,t]]
    const xys = arc.map(([i,j])=>[i,j,f]), back=arc.map(([i,j])=>[i,j,k])
    for(let i=0;i<arc.length;i++) {
      let j=(i+1)%arc.length
      let a=xys[i],aa=back[i],v=xys[j],vv=back[j]
      let q=(a[1]-b)/h,u=(v[1]-b)/h
      if(i>0&&i<arc.length-1) {
        this.tri(xys[0],a,v,bot,mix(bot,base,q),mix(bot,base,u))
        this.tri(back[0],aa,vv,bot,mix(bot,base,q),mix(bot,base,u))
      }
      const c=r?[lower,lower,right,right,top,top,left,left][i]:[lower,right,top,left][i]
      this.quad(a,aa,vv,v,mul(c,ao+(1-ao)*q),mul(c,ao+(1-ao)*q),mul(c,ao+(1-ao)*u),mul(c,ao+(1-ao)*u))
    }
  }
  tube(a,b,r,s,col,n=8){
    if(this.software)n=Math.min(4,n)
    const dir=unit(add(b,mul(a,-1)))
    const u=unit(cross(dir,Math.abs(dir[1])>.96?[1,0,0]:[0,1,0])),v=cross(dir,u)
    let lastA,lastB,lastC
    for(let i=0;i<=n;i++) {
      let t=2*PI*i/n
      let p=add(mul(u,Math.cos(t)),mul(v,Math.sin(t)))
      let a1=add(a,mul(p,r)),b1=add(b,mul(p,s))
      let c=tint(col,[.71,.8,.9].map((q,i)=>q+(1.12-q)*clamp(-p[0]*.74+p[1]*.72+p[2]*.15)))
      if(i)this.quad(lastA,a1,b1,lastB,lastC,c,c,lastC)
      lastA=a1;lastB=b1;lastC=c
    }
  }
  batch(parent,fog=true) {
    if(!this.p.length)return
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3))
    const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog,toneMapped:false}))
    parent.add(mesh)
    this.p.length=0;this.c.length=0;this.local()
    return mesh
  }
}
// Build plate labels as a small atlas of vector-like lettering, no external art.
function printPlate(parent,w,h,draw) {
  const canvas=document.createElement('canvas')
  canvas.width=w; canvas.height=h
  draw(canvas.getContext('2d'))
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=4
  const mat=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false})
  const unitSquare=new THREE.PlaneGeometry(1,1)
  return (x,y,z,sx,sy,rot=0,flat=false)=>{
    const mesh=new THREE.Mesh(unitSquare,mat)
    mesh.scale.set(sx,sy,1);mesh.position.set(x,y,z)
    if(flat)mesh.rotation.x=-PI/2
    else mesh.rotation.y=rot
    parent.add(mesh)
    return mesh
  }
}
function wordmark(c) {
  // Reuse the game's own vector paths for the venue sponsor, even when the
  // stage selector is hidden. Fallback lettering keeps the arena standalone.
  c.save()
  const brand=document.querySelectorAll('.brand svg path')
  const letters=document.querySelectorAll('#letters path')
  c.fillStyle='#242438'
  if(brand.length&&letters.length) {
    c.save();c.translate(-16,14);c.scale(5.2,5.2);c.lineCap='round'
    for(const element of brand){
      const shape=new Path2D(element.getAttribute('d'))
      if(element.hasAttribute('stroke')){
        c.lineWidth=+element.getAttribute('stroke-width')
        c.strokeStyle=element.getAttribute('stroke');c.stroke(shape)
      } else {
        const value=element.getAttribute('fill')
        c.fillStyle=value==='currentColor'?'#222438':value
        c.fill(shape)
      }
    }
    c.restore()
    c.translate(264,36);c.transform(1.425,0,-.224,1.54,0,0)
    for(const element of letters){
      c.fillStyle=element.classList.contains('popColor')?'#ff6027':'#222438'
      c.fill(new Path2D(element.getAttribute('d')),'evenodd')
    }
    c.fillStyle='#222438';c.beginPath();c.arc(397,59.5,4.3,0,Math.PI*2);c.fill()
  } else {
    c.font='italic 900 215px Arial, sans-serif';c.textAlign='center'
    c.fillText('AIMPOP',512,202,961)
  }
  c.restore()
}
function atmos(scene,p,rand) {
  const sky=new THREE.Mesh(new THREE.SphereGeometry(156,p.software?16:32,p.software?8:16),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,toneMapped:false,
    vertexShader:`
      varying vec3 v;
      void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`
      varying vec3 v;
      void main(){
        vec3 n=normalize(v);
        float h=clamp(n.y*1.35,0.,1.);
        float sun=max(0.,dot(n,normalize(vec3(-.72,.87,-.69))));
        vec3 base=mix(vec3(.92,.99,1.),vec3(.18,.8,1.),smoothstep(-.2,.6,h));
        base=mix(base,vec3(.035,.48,.93),smoothstep(.2,1.22,h));
        base+=vec3(.45,.22,.07)*pow(sun,9.)+vec3(.9,.65,.3)*pow(sun,48.);
        gl_FragColor=vec4(base,1.);
      }`
  }))
  sky.renderOrder=-100
  scene.add(sky)
  // Layered banks of summer cumulus, built along the horizon with sunlit rims.
  function bank(x,y,z,size) {
    const skyBlue=rgb(0xabe3ff), light=rgb(0xfffefe)
    function tuft(a,b,r,depth){
      const o=[a,b,z+depth],pieces=p.software?10:19
      let last,row
      const center=mix(skyBlue,light,clamp((b-y)/size+.23))
      for(let j=0;j<=pieces;j++){
        const th=2*PI*j/pieces,dx=Math.cos(th),dy=Math.sin(th)
        const border=[a+r*dx,b+r*.88*dy,z+depth-.1]
        const sun=clamp(.24+(b-y)/size+(.42*dy-.14*dx)*r/size)
        const c=mix(skyBlue,light,sun)
        if(last)p.tri(o,last,border,center,row,c)
        last=border;row=c
      }
    }
    for(let i=-6;i<=6;i+=p.software?2:1){
      const radius=size*(.35+.8*(1-Math.abs(i/6)))*rand(.7,1.2)
      const xx=x+size*i*.38
      tuft(xx,y+radius*.42,radius,rand(-3,3))
      for(let k=0;k<(p.software?2:4);k++){
        const t=rand(.05,3)
        tuft(xx+radius*Math.cos(t)*.85,y+radius*(.4+Math.sin(t)*.68),radius*rand(.12,.38),rand(3.2,4.7))
      }
    }
    for(let i=0;i<8;i++){
      const a=x+size*rand(-3.2,3.2),b=y-size*rand(.2,.52),r=rand(.3,1.7)*size
      p.tri([a-r,b,z],[a+r,b+size*.035,z],[a,b+size*.082,z],mix(skyBlue,light,.41))
    }
  }
  for(const [x,y,z,r] of [[-87,19,-102,18],[-28,8,-101,7],[4,7,-104,6],[48,18,-102,13],[86,27,-92,17],[-57,61,-89,4],[19,49,-98,2.6]]){
    bank(x,y,z,r)
  }
  // Two long contrails narrowing towards the horizon.
  for(let i=0;i<2;i++){
    const a=rgb(0xdaf8ff), b=rgb(0x8be4ff)
    p.quad([74,90+i*1.8,-91],[-40,12+i*.3,-91],[-40,12.12+i*.3,-91],[74,90.68+i*1.8,-91],a,b,b,a)
  }
  const clouds=p.batch(scene,false)
  // Faceted volcanic peak, with a second stratum of irregular snow fingers.
  const rock=rgb(0x4a81c5), low=rgb(0xb7dfff), snow=rgb(0xf3fbff)
  let prev
  for(let i=-21;i<=21;i++) {
    let v=i/21,w=Math.abs(v),x=-9
    let row=[-1,.25,.47,.74,.85,1].map((h,j)=>{
      const wx=[47,40,27,13,8,3.25][j]
      const a=Math.sin(v*PI*.54)
      return [x+a*wx,19.9*h+rand(-.25,.25)-(j===3?rand(-.4,3.7):0),-81-6*w+j*.65]
    })
    if(prev){
      let amt=rand(-.1,.12)+v*.2
      const c=mix(rock,low,.22-amt),l=mix(snow,rgb(0x71a1ce),Math.max(.02,.16+amt*1.6))
      for(let j=0;j<row.length-1;j++){
        const lo=j>=3?l:mix(c,low,[1,.7,.39][j])
        const hi=j>=3?l:mix(c,low,[.7,.39,.2][j])
        p.quad(prev[j],row[j],row[j+1],prev[j+1],lo,lo,hi,hi)
      }
    }
    prev=row
  }
  // Thin, wind-stretched wisps separating the summit from the city skyline.
  for(const [a,b,r] of [[7,12,9],[-21,11.6,8],[1,11,5],[-5,9.5,4]]){
    const fog=rgb(0xc2e1f7)
    p.tri([a-r,b,-72],[a+r,b+.12,-72],[a+.15*r,b+.42,-72],fog,low,white)
    p.tri([a-r*.35,b+.19,-72],[a+r*.6,b+.21,-72],[a,b+.61,-72],low,fog,white)
  }
  p.batch(scene,false)
  return clouds
}
function city(scene,p,rand) {
  for(let row=0;row<(p.software?2:3);row++){
    for(let i=-13;i<=13;i++){
      const x=i*4+rand(-1.3,1.3), z=-34-row*10-rand(0,5)
      const h=rand(1.3,4.76)+row*.64+Math.abs(x)*rand(.05,.22),w=rand(1.7,4.1)
      const c=mix(rgb(0x89b4da),rgb(0xf3ffff),rand(.12,.85))
      p.local(x,0,z,rand(-.46,.51))
      p.block(0,h/2-3,0,w,h+6,3,c,0,.68)
      p.block(.12,h+.25,0,w*.7,.5,2.2,silver)
      const panel=mix(c,metal,.34)
      if(i%3===0)p.block(.2,h+1,.15,.062,2,.062,metal)
      if(i%2===0) {
        for(let l=0;l<6;l++)p.panel(0,h-.6-l*.81,1.53,w*.89,.48,panel)
      } else {
        for(let u=-2;u<=2;u++)p.panel(u*w*.18,h*.5,1.53,w*.14,h*.86,panel,c)
      }
    }
  }
  p.local()
  // distant red and white communications spire
  const m=rgb(0xf68b78), pos=[10.9,0,-53]
  p.local(...pos)
  for(const s of [-1,1]){
    p.tube([s*1.1,2,0],[s*.27,10,0],.17,.085,m,5)
    for(let y=5;y<10;y++){
      const r=1.1-(y-2)*.105
      p.tube([s*r,y,0],[-s*(r-.1),y+1,0],.055,.046,y%2?white:m,4)
    }
  }
  p.block(0,10,0,1.32,.9,.82,white)
  p.block(0,10,0,1.38,.34,.87,metal)
  p.tube([0,10,0],[0,13.2,0],.32,.13,m)
  p.block(0,13,0,.69,.52,.52,white)
  for(let i=0;i<5;i++)p.tube([0,13+i*.5,0],[0,13.5+i*.5,0],.095,.095,i%2?white:m)
  p.batch(scene)
}
function turbine(scene,p,x,y,z,r) {
  p.local(x,y,z)
  p.tube([0,-y-5,0],[0,0,0],r*.08,r*.038,ice)
  p.block(0,0,0,r*.18,r*.16,r*.4,white,r*.045)
  p.batch(scene)
  const rotor=new THREE.Group()
  rotor.position.set(x,y,z+r*.23)
  scene.add(rotor)
  p.tube([0,0,-.2],[0,0,.74],r*.089,.015,ice)
  for(let i=0;i<3;i++) {
    const a=i*PI*2/3,c=Math.cos(a)*r,s=Math.sin(a)*r
    const pt=(x,y)=>[x*c-y*s,x*s+y*c,0]
    p.quad(pt(-.021,.067),pt(.024,.067),pt(.044,.27),pt(-.06,.27),silver,white,white,ice)
    p.quad(pt(-.06,.27),pt(.044,.27),pt(-.034,.9),pt(-.061,.9),silver,white,white,ice)
    p.quad(pt(-.061,.9),pt(-.034,.9),pt(-.05,1),pt(-.065,1),warm)
  }
  p.batch(rotor)
  return rotor
}
function deck(scene,rand) {
  // Millimetre-scale joints and painted registration marks are laid out in
  // metres and mipmapped together. A single floor material prevents z-fighting.
  const canvas=document.createElement('canvas'),s=64
  canvas.width=canvas.height=32*s
  const c=canvas.getContext('2d')
  c.scale(s,s);c.translate(16,25)
  const poly=(ps,color)=>{
    c.fillStyle=color;c.beginPath();for(const [x,z] of ps)c.lineTo(x,z)
    c.closePath();c.fill()
  }
  const rect=(x,z,w,h,color)=>{c.fillStyle=color;c.fillRect(x,z,w,h)}
  const dark='#526981',line='#e9faff',orange='#ff7029'
  rect(-16,-25,32,32,'#597797')
  // interlocked gunmetal track plates
  for(let i=-6;i<6;i++)for(let j=-7;j<2;j++) {
    const x=i*3,z=j*4
    const l=rand(63,68)
    rect(x+.012,z+.013,2.978,3.98,`hsl(208,27%,${l}%)`)
    rect(x+.022,z+.034,2.958,.014,'#e1f3ff')
    rect(x+.025,z+.054,.013,3.88,'#d7e8f4')
    for(let k=0;k<2;k++)for(let t=0;t<2;t++){
      const ax=x+.111+k*2.76,bz=z+.099+t*3.79
      rect(ax,bz,.045,.045,'#6d8ba1')
      rect(ax,bz+.04,.045,.014,'#c6dae9')
    }
    rect(x+1.23,z+.09,.54,.046,'#7992a8')
    rect(x+1.23,z+.138,.54,.015,'#cce2f2')
    if((i+j)%3===0)for(let k=0;k<9;k++)rect(x+1.17+.08*k,z+3.75,.026,.13,'#6d889f')
  }
  // glossy skylight across the far end
  const sky=c.createRadialGradient(-4,-21,0,-4,-21,23)
  sky.addColorStop(0,'#e9ffffbc');sky.addColorStop(.64,'#defaff34');sky.addColorStop(1,'#acd5fc05')
  rect(-16,-25,32,32,sky)
  const sheen=c.createLinearGradient(-5,-1,5,-4)
  sheen.addColorStop(0,'#e3f7ff00')
  sheen.addColorStop(.21,'#e3f7ff1a')
  sheen.addColorStop(.46,'#e3f7ff3a')
  sheen.addColorStop(.57,'#e3f7ff13')
  sheen.addColorStop(.84,'#e3f7ff00')
  rect(-16,-25,32,32,sheen)
  for(const x of [-9,-3,3,9]) {
    const dir=Math.sign(x)
    rect(x-.17,-25,.34,31,'#58778e')
    rect(x-.13,-25,.26,31,'#e7f8ff')
    rect(x-.072,-25,.144,31,'#7192ad')
    rect(x-.033,-25,.066,31,'#385974')
    rect(x+.19*dir,-25,.056*dir,31,line)
    for(let j=-11;j<3;j++) {
      const z=j*2
      rect(x-.087,z,.174,.72,dark)
      rect(x-.041,z+.08,.082,.55,(j%2)?'#dfedff':'#8de6ff')
      if(j%2===0) {
        rect(x+.288*dir,z+.7,.082*dir,.94,orange)
        rect(x+.397*dir,z+.7,.041*dir,.94,orange)
      }
      rect(x+.31*dir,z,.31*dir,.054,line)
      for(let k=1;k<5;k++)rect(x+.31*dir,z+k*.4,.11*dir,.026,line)
    }
  }
  for(const x of [-6,0,6]) {
    for(let i=0;i<4;i++){
      const z=-20+i*4
      for(const h of [-1,1]){
        rect(x+2.49*h,z,.041*h,.91,line); rect(x+2.49*h,z,-.48*h,.041,line)
        rect(x+2.49*h,z+3.975-.91,.041*h,.91,line); rect(x+2.49*h,z+3.935,-.48*h,.041,line)
      }
      rect(x-.045,z+1.64,.09,.72,'rgba(249,254,255,.62)')
      rect(x-.24,z+1.955,.48,.09,'rgba(249,254,255,.62)')
    }
    for(const z of [-5.4,-12.1,-19.7]){
      for(let i=0;i<2;i++){
        const w=z===-5.4?.62:.44,j=z+i*.36
        poly([[x-w,j+.29],[x,j],[x+w,j+.29],[x+w,j+.42],[x,j+.13],[x-w,j+.42]],line)
      }
    }
    c.save();c.fillStyle='#f0f9ff';c.font='900 italic 1px sans-serif';c.textAlign='center'
    c.translate(x,-6.2);c.scale(1.05,2.3);c.fillText('0'+(2+x/6),0,0);c.restore()
    for(let k=0;k<8;k++){
      const z=-24+k*4
      for(const h of [-1,1]){
        rect(x+1.73*h,z+.03,.61*h,.021,'#465d7250')
        rect(x+1.73*h,z-.027,.61*h,.029,'#f3ffff78')
        rect(x+1.73*h,z-.036,.022*h,.091,'#53718e80')
        rect(x+2.32*h,z-.036,.022*h,.091,'#53718e80')
      }
    }
  }
  for(let j=-11;j<=11;j++){
    rect(j-.49,-3.76,.94,.12,line)
    rect(j-.49,-3.58,.65,.056,'#94e7ff')
    if(Math.abs(j)>1){
      rect(j-.48,-3.3,.96,.59,dark)
      for(let k=0;k<3;k++){
        const a=j-.41+k*.31
        poly([[a,-3.24],[a+.15,-3.24],[a+.02,-2.76],[a-.13,-2.76]],orange)
      }
    }
  }
  for(const h of [-1,1]){
    rect(9.98*h,-25,.16*h,32,orange)
    rect(10.21*h,-25,.04*h,32,line)
    rect(10.96*h,-25,.41*h,32,dark)
    for(let i=-78;i<10;i++)rect(11.02*h,i*.34,.29*h,.11,'#38556a')
    rect(1.62*h,-3.62,.08*h,9,orange)
    rect(1.74*h,-3.62,.032*h,9,line)
    for(let i=0;i<4;i++)rect(1.10*h+i*h*.13,-3.5,.07*h,.32,line)
  }
  function shade(x,z,r,d,col){
    c.save();c.translate(x,z);c.scale(r,d)
    const ao=c.createRadialGradient(0,0,0,0,0,1)
    ao.addColorStop(0,col);ao.addColorStop(1,'#1c355600')
    rect(-1,-1,2,2,ao);c.restore()
  }
  for(const h of [-1,1]) {
    shade(12*h,-10,3.8,27,'#122c52cd')
    shade(11.6*h,-8,.9,45,'#0b213cff')
    for(let i=0;i<4;i++)shade(11.5*h,1-i*7,3.8,3.4,'#25446986')
    for(let i=0;i<3;i++){
      const z=-15.55+i*8
      shade(11.12*h,z,1.76,1.31,'#0c294dcd')
      shade(11.09*h,z,1.16,.83,'#163556de')
      const a=10.96*h
      poly([[a,z-.57],[a,z+.57],[a+1.4,z+1.71],[a+1.4,z+.54]],'#21376944')
    }
    shade(11.55*h,-18.54,3.2,2.4,'#123251cb')
    shade(11.52*h,-18.44,2.5,1.3,'#182c4fe6')
  }
  shade(0,-21.5,26,2.4,'#102847cc')
  shade(0,4.68,27,2.3,'#102847cc')
  shade(0,4.16,32,.74,'#102847e5')
  for(const x of [-6,0,6]){
    shade(x,-20.3,3.1,.98,'#102847cf')
    poly([[x-1.94,-20.23],[x+1.94,-20.23],[x+3.33,-18.97],[x-.55,-18.97]],'#23395c51')
  }
  // broad sunlight falling through the gap between the side pavilions
  const bloom=c.createRadialGradient(1.4,-5.7,1,1.4,-5.7,8)
  bloom.addColorStop(0,'#fffae922');bloom.addColorStop(1,'#edffff00')
  rect(-7,-16,18,19,bloom)
  // tree shadows and the parapet cast from the sunlit left
  poly([[-15,-24],[-11,-24],[-9,-15],[-9,-11],[-8,-10],[-8,4],[-15,4]],'#314a7840')
  poly([[-15,-21],[-10.6,-21],[-7.54,-18.62],[-7.54,-17.71],[-8.23,-17.71],[-8.23,-16.61],[-15,-16.62]],'#1b386349')
  for(let i=0;i<64;i++){
    shade(rand(-11,-7),rand(-17,0),rand(.35,2.7),rand(.4,2.4),'#3850783a')
  }
  const tex=new THREE.CanvasTexture(canvas)
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(32,32),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}))
  floor.rotation.x=-PI/2;floor.position.z=-9
  scene.add(floor)
}
function court(scene,p,rand) {
  const logo=printPlate(scene,1024,256,wordmark)
  const number=printPlate(scene,256,256,c=>{
    c.fillStyle='#20304a';c.font='italic 1000 172px Arial,sans-serif'
    c.fillText('01',22,185)
    c.fillStyle='#ff6c24';c.fillRect(22,202,198,12)
    c.fillStyle='#20304a';c.font='bold 29px sans-serif';c.fillText('ROOFTOP',30,45,185)
  })
  // Far parapet, with interrupted railings, air vents and three lanes
  p.block(0,.64,-21.65,26,1.3,1.4,metal)
  p.block(0,.12,-20.88,26,.22,.21,ink)
  p.block(0,.42,-20.88,26,.26,.18,blue)
  p.block(0,1.76,-21.55,26,.065,.09,white)
  for(let i=-6;i<=6;i++){
    let x=i*2,j=Math.abs(i)
    p.block(x,1.35,-21.48,.078,1,.11,silver)
    p.block(x,.934,-20.86,1.975,.94,.3,white,.089,.95)
    p.block(x,1.45,-20.91,1.986,.093,.38,ice)
    p.panel(x,1.183,-20.703,1.97,.105,j===3||j===0?warm:blue)
    if(i%3===0){
      p.panel(x,.804,-20.69,1.36,.41,metal,ink,.096)
      for(let k=0;k<10;k++)p.panel(x-.567+k*.126,.807,-20.675,.058,.274,blue,silver,.045)
    }else{
      for(const s of [-1,1])p.panel(x+s*.81,.70,-20.688,.10,.176,metal)
    }
  }
  for(let j=-1;j<2;j++){
    const x=j*6
    p.block(x,1.16,-20.545,3.91,1.77,.5,metal,.18,.72)
    p.block(x,1.23,-20.27,3.72,1.54,.12,white,.14,.95)
    p.block(x,.38,-20.21,3.83,.11,.15,ink)
    p.block(x,.41,-20.12,2.74,.06,.062,teal)
    if(j===0)logo(x,1.22,-20.19,3.13,.783)
    else {
      for(const s of [-1,1]){
        for(let i=0;i<3;i++){
          const a=x+s*(.73+i*.31),h=.67,b=.132
          p.quad([a,1.21+h/2,-20.19],[a+s*b,1.21+h/2,-20.19],[a+s*.32,1.21-h/2,-20.19],[a+s*(.32-b),1.21-h/2,-20.19],j>0?warm:metal)
        }
      }
      const lane=printPlate(scene,256,256,c=>{
        c.fillStyle='#334a69';c.font='900 italic 156px sans-serif';c.textAlign='center'
        c.fillText('0'+(2+j),128,186)
      })
      lane(x,1.21,-20.18,1.46,1.46)
    }
  }
  p.batch(scene)
  for(const h of [-1,1]){
    const rot=-h*PI/2
    p.local(h*12.3,0,-10,rot)
    p.block(0,1.1,0,30,2.18,1.2,metal)
    p.block(0,.15,.63,30,.24,.31,ink)
    p.block(0,2.13,.55,30,.25,.32,blue)
    p.block(0,.51,.66,30,.31,.25,blue)
    p.block(0,.74,.777,30,.09,.04,ink)
    p.block(0,.80,.777,30,.036,.05,teal)
    p.block(0,2.28,.34,30,.113,.84,white)
    for(let i=-5;i<=5;i++){
      const x=i*2.74
      p.block(x,1.50,.65,2.71,1.26,.36,white,.091,.96)
      p.panel(x,1.92,.84,2.68,.22,warm)
      p.panel(x,1.71,.84,2.69,.035,silver)
      p.panel(x-1.11,1.32,.84,.18,.47,metal,ink)
      for(let j=0;j<5;j++)p.panel(x+.48+j*.116,1.29,.842,.071,.36,ink,metal,.023)
      if(i%2===0)p.panel(x-.81,1.45,.84,.27,.078,blue)
      p.block(x,2.59,.01,.085,.64,.103,metal)
    }
    for(const y of [2.59,2.92])p.block(0,y,.01,30,.066,.059,ice)
    for(let i=0;i<3;i++){
      const x=h*(-5.55+8*i)
      p.block(x,1.03,.82,1.31,2.04,.71,ink,.16)
      p.block(x,1.14,1.16,1.22,1.84,.12,ice,.13)
      p.panel(x,1.23,1.228,.97,.94,silver,blue)
      p.panel(x,1.24,1.24,.66,.72,metal,ink)
      for(let k=0;k<5;k++)p.panel(x,.96+.13*k,1.253,.62,.06,blue,silver)
      p.block(x,.48,1.19,.67,.085,.17,warm)
    }
    // Corner trusses, electronic scoring towers and diffused orange light strips
    const x=-h*10.01,height=h===-1?6.85:5.48
    p.block(x,height/2,.01,2.71,height,1.18,metal,.13)
    p.block(x,height/2,.47,2.39,height-.26,1.18,ink,.09)
    p.block(x,height/2,1.03,1.97,height-.6,.45,white,.18)
    p.block(x+.67*h,height/2,1.24,.37,height-.86,.09,warm)
    p.block(x+.376*h,height/2,1.247,.067,height-.83,.085,blue)
    p.block(x-.27*h,2.02,1.234,.59,3.46,.11,metal)
    p.panel(x-.27*h,2.35,1.30,.16,2.28,teal)
    p.block(x,height+.06,.45,2.65,.21,1.3,white,.068)
    p.block(x,height+.36,.34,2.17,.49,.59,ink,.074)
    for(let k=-2;k<=2;k++)p.panel(x+k*.405,height+.38,.646,.299,.234,ice,white)
    p.block(x,height+1,.05,.058,1.92,.058,metal)
    p.block(x,height+1.87,.05,.09,.21,.08,warm)
    // rear corner facing surfaces
    p.local(h*11.54,0,-18.96,h*-.166)
    p.block(0,height*.48,.18,2.66,height*.96,.88,ink,.23)
    p.block(0,height*.51,.69,2.48,height*.90,.29,white,.19,.91)
    p.panel(.94*h,height*.51,.84,.39,height*.81,warm)
    p.panel(.64*h,height*.51,.84,.057,height*.81,metal)
    for(let k=0;k<4;k++)p.panel(-.197*h,2.26+k*.23,.84,1.16,.119,ink,metal,.09)
    p.panel(-.197*h,1.71,.84,1.54,.42,metal,ink,.13)
    p.panel(-.197*h,1.71,.844,.9,.09,teal)
    p.block(0,.47,.77,2.72,.92,.52,metal,.099)
    p.block(0,height*.944,.67,2.63,.32,.46,ice,.089)
    number(h*11.21,height*.712,-18.001,1.84,1.84,h*-.166)
    p.local(h*14.64,0,-9,rot)
    p.block(0,2.56,0,20,5,2.1,blue,.25)
    p.block(0,4.62,1.24,19.65,.66,.53,metal,.23)
    p.block(0,4.53,1.54,18.64,.078,.09,teal)
    p.block(0,5.08,.24,20.23,.33,3.42,white,.13)
    for(let i=-4;i<=4;i++)p.block(2.07*i,3.15,1.049,2.033,2.14,.36,white,.056)
    for(let i=-4;i<=4;i++)p.block(2.07*i,5.58,1.39,.086,.89,.086,metal)
    p.block(0,5.97,1.39,19.79,.084,.085,silver)
    for(let i=-1;i<=1;i++) {
      const x=i*7.26
      p.block(x,3.46,1.74,4.45,1.36,.132,ink,.089)
      p.block(x,3.46,1.84,4.33,1.24,.115,white,.07,.95)
      if(i===0)logo(h*12.711,3.46,-9+h*x,3.87,.96,rot)
      else {
        for(let j=-4;j<=4;j++){
          const a=x+h*j*.429,col=j%3===0?metal:warm
          const a1=a-h*.197,b1=a-h*.25,b2=b1-h*.197
          p.quad([a,3.10,1.912],[a1,3.10,1.912],[b2,3.46,1.912],[b1,3.46,1.912],col)
          p.quad([a,3.82,1.912],[a1,3.82,1.912],[b2,3.46,1.912],[b1,3.46,1.912],col)
        }
      }
    }
    p.batch(scene)
  }
  // The slap can yaw the view past the side rails. Enclose the return wall so
  // even a widescreen camera looking over the shoulder sees a complete roof.
  p.local(0,0,4.71,PI)
  p.block(0,1.67,0,25,3.38,.66,metal)
  p.block(0,.15,.41,24,.29,.26,ink)
  p.block(0,3.59,.18,25,.45,.87,ice,.087)
  p.block(0,3.23,.54,24,.076,.16,teal)
  p.block(0,4.55,.14,24,.082,.084,silver)
  for(let i=-4;i<=4;i++)p.block(2.94*i,4.04,.14,.08,1.08,.08,blue)
  for(let i=-2;i<=2;i++){
    const x=i*4.68
    p.block(x,1.71,.39,4.62,2.78,.27,ice,.14,.9)
    p.block(x,1.54,.55,2.31,2.66,.25,metal,.24)
    p.block(x,1.54,.69,2.09,2.54,.12,ink,.19)
    for(const dir of [-1,1]){
      const door=x+.504*dir
      p.block(door,1.51,.73,.975,2.39,.068,blue,.128)
      p.panel(door,1.75,.768,.67,.91,metal,ink)
      p.panel(door,1.77,.778,.56,.81,blue,metal)
      p.panel(door,.97,.775,.975,.112,warm)
      p.block(x+dir*1.78,1.67,.51,.28,2.69,.29,white,.056)
      p.panel(x+dir*1.79,1.88,.67,.17,1.49,warm)
      for(let k=0;k<4;k++)p.panel(x+dir*1.79,.65+k*.089,.67,.16,.046,ink)
    }
    p.panel(x,2.762,.766,.74,.071,teal)
  }
  p.batch(scene)
  for(const h of [-1,1]){
    p.local(h*12.23,0,3.01,-h*PI/2)
    p.block(0,2.85,0,3.7,5.77,1.47,metal,.18)
    p.block(0,2.79,.72,3.41,5.39,.36,white,.16)
    p.panel(0,2.97,.91,3.21,.47,ink)
    p.panel(0,2.97,.92,2.53,.168,teal)
    p.block(0,5.8,0,3.79,.22,1.62,ice,.085)
    for(const d of [-1,1])p.panel(d*1.34,1.58,.91,.35,1.75,warm)
    number(h*11.29,4.18,3.01,2.05,2.05,-h*PI/2)
    p.batch(scene)
  }

}
function cherry(p,x,y,z,size,rand) {
  const flower = rgb(0xffaccb), shade=rgb(0xb16299),lit=rgb(0xffebe9)
  const bark=rgb(0x754054),bark2=rgb(0xa5657c)
  p.local(x,y,z)
  function bloom(pos,r) {
    const center=add(pos,[0,.06*r,0])
    let previous
    const n=p.software?6:9,base=rand(-.13,.19)
    for(let i=0;i<5;i++){
      const v=PI*(i/4-.5),row=[]
      for(let j=0;j<n;j++){
        const a=j*PI*2/n
        const norm=[Math.cos(v)*Math.sin(a),Math.sin(v),Math.cos(v)*Math.cos(a)]
        const pt=add(center,tint(mul(norm,r*rand(.88,1.12)),[1,.76,1]))
        const light=base+norm[1]*.42-norm[0]*.21+norm[2]*.11+rand(-.135,.12)
        const c=light>0?mix(flower,lit,clamp(light*1.4)):mix(flower,shade,clamp(-light*1.6))
        row.push([pt,c])
      }
      if(previous){
        for(let j=0;j<n;j++){
          const a=previous[j],b=previous[(j+1)%n],c=row[(j+1)%n],d=row[j]
          if(i!==1)p.tri(a[0],b[0],c[0],a[1],b[1],c[1])
          if(i!==4)p.tri(a[0],d[0],c[0],a[1],d[1],c[1])
        }
      }
      previous=row
    }
    // irregular flower sprays break the outline of each canopy
    for(let i=0;i<(p.software?2:32);i++){
      const a=rand(0,PI*2),b=rand(0,PI)
      const point=add(center,mul([Math.cos(a)*Math.sin(b),Math.sin(a)*Math.sin(b)*.77,Math.cos(b)],r*rand(.95,1.18)))
      const s=r*rand(.064,.217)
      const normal=unit(add(point,mul(center,-1)))
      const light=base+normal[1]*.48-normal[0]*.28+rand(-.16,.55)
      const hot=light>0?mix(flower,lit,clamp(light*1.5)):mix(flower,shade,clamp(-light))
      const color=mix(hot,shade,.21), cool=mix(hot,lit,.16)
      const pu=unit(cross(normal,Math.abs(normal[2])<.87?[0,0,1]:[0,1,0]))
      const pv=cross(normal,pu)
      let last,first
      const summit=add(point,mul(normal,s*rand(.4,1.14)))
      for(let j=0;j<=6;j++){
        const th=a+j*PI/3
        const ring=j===6?first:add(point,mul(add(mul(pu,Math.cos(th)),mul(pv,Math.sin(th))),s*rand(.65,1.3)))
        if(j===0)first=ring
        else p.tri(last,ring,summit,color,hot,cool)
        last=ring
      }
    }
  }
  const u=[0,0,0],v=mul([-.12,1,0],size),m=mul([.08,1.78,0],size)
  p.tube(u,v,.31*size,.198*size,bark)
  p.tube(v,m,.208*size,.19*size,bark)
  for(let i=0;i<6;i++) {
    const a=2*PI*i/6
    const start=i%2?v:m
    const fork=mul([Math.cos(a)*1.13,rand(1.7,2.1),Math.sin(a)*1.25],size)
    const b=mul([Math.cos(a)*1.74,rand(2.42,3.3),Math.sin(a)*1.62],size)
    p.tube(start,fork,.144*size,.10*size,bark)
    p.tube(fork,b,.106*size,.073*size,bark)
    for(const dir of [-1,1]){
      const tip=add(b,mul([Math.cos(a+dir*.8)*.94,.52,Math.sin(a+dir*.8)*.9],size))
      p.tube(mix(fork,b,.66),tip,.076*size,.022*size,bark2,5)
      const r=rand(.77,1.19)*size
      bloom(tip,p.software?r*1.14:r)
      if(!p.software)bloom(add(tip,mul([.16,.63,-.18],size)),r*.72)
    }
    bloom(add(b,mul([-.63*Math.cos(a),.97,-.66*Math.sin(a)],size)),size)
  }
  bloom([0,4.33*size,0],1.29*size)
}
// A whale-shaped sponsor blimp, floating well above the playing area.
function airship(scene,p) {
  const balloon=new THREE.Group()
  scene.add(balloon)
  const cyan=rgb(0x379bdb),blueGrey=rgb(0x357eb1)
  const body=(x,y,z,rx,ry,rz,a,b,duo=false)=>{
    let prev
    const U=p.software?(duo?16:6):(rx<.6?12:32),V=p.software?(duo?8:4):(rx<.6?6:12)
    for(let i=0;i<=V;i++) {
      const t=(i/V-.5)*PI,row=[]
      const sin=Math.sin(t),cos=Math.cos(t)
      for(let j=0;j<=U;j++) {
        const theta=2*PI*j/U
        const nx=cos*Math.cos(theta),nz=cos*Math.sin(theta)
        const pos=[x+nx*rx,y+sin*ry,z+nz*rz]
        const sun=clamp(sin*.7-nx*.45+nz*.23+.26)
        const color=duo&&i<V/2?mix(silver,white,sun):mix(a,b,sun)
        row.push({pos,color})
        if(j&&prev){
          const k=prev[j-1],s=prev[j],q=row[j-1]
          p.quad(k.pos,s.pos,pos,q.pos,k.color,s.color,color,q.color)
        }
      }
      prev=row
    }
  }
  body(0,0,0,3.57,1.68,1.67,blueGrey,cyan,true)
  body(2.94,.12,0,1.22,.64,.76,blueGrey,cyan)
  for(let d of [-1,1]){
    body(4.22,.30+d*.52,0,.7,.56,.42,blueGrey,cyan)
    body(-1.83,.17,d*1.40,.224,.244,.114,ink,ink)
    body(-1.88,.24,d*1.496,.07,.078,.045,white,white)
    body(-1.55,-.18,d*1.485,.292,.112,.074,rgb(0xff9297),rgb(0xffadbc))
    body(.52,-.65,d*1.56,1.05,.34,.36,blueGrey,cyan)
    let last
    for(let i=0;i<8;i++){
      const a=i/7, x=-3.32+.92*a,y=-.077-.16*Math.sin(a*PI)
      const z=1.67*Math.sqrt(1-(x/3.57)**2-(y/1.68)**2)
      const pt=[x,y,(z+.045)*d]
      if(last)p.tube(last,pt,.035,.035,ink,4)
      last=pt
    }
    for(let j=0;j<3;j++){
      const x=j*.54+.73,y=.88-j*.082
      const z=1.67*Math.sqrt(1-(x/3.57)**2-(y/1.68)**2)
      body(x,y,z*d,.16-j*.027,.138-j*.023,.113,silver,white)
    }
    p.tube([d*1.12,-1.23,.09],[d*.67,-2.16,.09],.037,.031,metal,4)
  }
  p.block(0,-2.23,0,1.71,.59,.78,white,.14,.84,true)
  p.panel(0,-2.19,.408,1.38,.26,metal,ink,.078)
  p.block(0,-2.54,0,1.31,.13,.55,warm,0,.84,true)
  p.batch(balloon)
  return balloon
}
function windblown(scene,rand) {
  const g=new THREE.BufferGeometry()
  const vertices=[-.66,0,0,-.52,.38,0,0,.26,.1,.52,.38,0,.66,0,0,0,-.72,.24,0,.07,-.15]
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  g.setIndex([0,1,6,1,2,6,2,3,6,3,4,6,4,5,6,5,0,6])
  const m=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,toneMapped:false})
  const n=80,mesh=new THREE.InstancedMesh(g,m,n),node=new THREE.Object3D(),seed=[]
  mesh.frustumCulled=false
  for(let i=0;i<n;i++){
    const s=i%2===0?-1:1
    seed.push([s*rand(6,14),rand(0,11),rand(-19,-5.7),rand(.35,.8),rand(.038,.106)])
    mesh.setColorAt(i,new THREE.Color(i%3===0?0xff94be:0xffcedf))
  }
  scene.add(mesh)
  return t=>{
    for(let i=0;i<n;i++){
      const [x,y,z,v,r]=seed[i]
      const a=t*v+i,b=(y-t*v%11+11)%11
      node.position.set(x+Math.cos(a)*1.4+.42*Math.cos(t*2+i),b,z+Math.sin(a))
      node.rotation.set(.45*Math.cos(a*1.2),a*2.7,a*3.2)
      node.scale.setScalar(r*clamp(Math.min(b,11-b)*2))
      node.updateMatrix()
      mesh.setMatrixAt(i,node.matrix)
    }
    mesh.instanceMatrix.needsUpdate=true
  }
}
export function createRange(software=false){
  const scene=new THREE.Scene()
  scene.fog=new THREE.Fog(0xc0e5ff,22,82)
  scene.background=new THREE.Color(0xc0e5ff)
  const direct=new THREE.DirectionalLight(0xfff0de,2.02)
  direct.position.set(-5.4,8.2,4.9)
  scene.add(direct,new THREE.HemisphereLight(0xe4f6ff,0xd1e4ff,1.71))
  let seed=34129025
  const rand=(a,b)=>{
    seed=(1664525*seed+1013904223)>>>0
    return a+(b-a)*seed/4294967296
  }
  const p=new Paint(software),clouds=atmos(scene,p,rand)
  city(scene,p,rand)
  const rotors=[turbine(scene,p,-11.75,11.37,-35,4.5),turbine(scene,p,-18.6,17,-40,4.76)]
  deck(scene,rand)
  court(scene,p,rand)
  for(const s of [-1,1]){
    cherry(p,13.39*s,5.24,-14.3,1.31,rand)
    p.batch(scene)
    cherry(p,13.22*s,5.24,-7,1.63,rand)
    p.batch(scene)
    cherry(p,14.18*s,1.46,-22.79,1.58,rand)
    p.batch(scene)
  }
  const ship=airship(scene,p),petals=software?null:windblown(scene,rand)
  function update(t=0){
    clouds.position.x=2*Math.sin(t*.035)
    const wide=clamp((window.innerWidth/window.innerHeight-.42)/.76)
    ship.position.set(4.5+8.5*wide+(2.6+1.2*wide)*Math.sin(t*.057),17.8+.26*Math.cos(t*.56),-39)
    ship.scale.setScalar(.78+.22*wide)
    ship.rotation.set(-.29+.075*Math.sin(t*.33),-.06,-.061+.042*Math.cos(t*.74))
    for(let i=0;i<rotors.length;i++)rotors[i].rotation.z=.82+i*3.23+t*(.21+i*.04)
    petals?.(t)
  }
  update(0)
  return {scene,update}
}
