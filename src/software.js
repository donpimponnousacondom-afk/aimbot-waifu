import {Matrix4,Matrix3,Frustum,DoubleSide,BackSide} from 'three'

// CPU triangle renderer for browsers without WebGL2. Use the same scene graph,
// face painter, rig, camera, textures, and target projection as the GPU path.
// Vertex data is decoded once, including normalized meshopt attributes.
const srgb=Uint8Array.from({length:4097},(_,i)=>Math.round(255*(i<13?12.92*i/4096:1.055*(i/4096)**(1/2.4)-.055)))
function byte(v){return srgb[Math.max(0,Math.min(4096,Math.floor(v*4096)))]}
const decoded=new WeakMap(),textures=new WeakMap()
function readGeometry(g){
 let v=decoded.get(g)
 if(v)return v
 const {position:p,color:c,normal:n,uv}=g.attributes
 const N=p.count,data=new Float32Array(N*11)
 for(let i=0,k=0;i<N;i++,k+=11){
   data[k]=p.getX(i);data[k+1]=p.getY(i);data[k+2]=p.getZ(i)
   if(c){data[k+3]=c.getX(i);data[k+4]=c.getY(i);data[k+5]=c.getZ(i)}
   else data[k+3]=data[k+4]=data[k+5]=1
   if(n){data[k+6]=n.getX(i);data[k+7]=n.getY(i);data[k+8]=n.getZ(i)}
   if(uv){data[k+9]=uv.getX(i);data[k+10]=1-uv.getY(i)}
 }
 v={data,N,index:g.index?g.index.array:null,morphs:readMorphs(g,data)}
 decoded.set(g,v)
 return v
}
// Decode shape keys once per geometry. Attribute getters handle packed,
// normalized and interleaved buffers just as they do for the rest mesh.
function readMorphs(g,base){
 const {position=[],normal=[]}=g.morphAttributes
 const count=Math.max(position.length,normal.length)
 if(!count)return null
 const targets=[]
 for(let i=0;i<count;i++){
   const delta=new Float32Array(g.attributes.position.count*6)
   for(const [attr,offset,start] of [[position[i],0,0],[normal[i],6,3]]){
     if(!attr)continue
     for(let j=0,k=start,b=offset;j<attr.count;j++,k+=6,b+=11){
       delta[k]=attr.getX(j)-(g.morphTargetsRelative?0:base[b])
       delta[k+1]=attr.getY(j)-(g.morphTargetsRelative?0:base[b+1])
       delta[k+2]=attr.getZ(j)-(g.morphTargetsRelative?0:base[b+2])
     }
   }
   targets.push(delta)
 }
 return {targets,poses:new WeakMap()}
}
// Two hands may share one geometry but hold different poses. Keep weights
// and the blended vertex buffer on the mesh, leaving the rest data intact.
function poseData(mesh,base,{targets,poses}){
 const weights=mesh.morphTargetInfluences
 if(!weights)return base
 let pose=poses.get(mesh)
 if(!pose){
   pose={data:base.slice(),weights:new Float64Array(targets.length)}
   poses.set(mesh,pose)
 }
 let changed=false
 for(let i=0;i<targets.length;i++)if(pose.weights[i]!==weights[i]){changed=true;break}
 const data=pose.data
 if(!changed)return data
 pose.weights.set(weights)
 data.set(base)
 for(let i=0;i<targets.length;i++){
   const w=weights[i]
   if(!w)continue
   const d=targets[i]
   for(let j=0,k=0;j<data.length;j+=11,k+=6){
     data[j]+=w*d[k];data[j+1]+=w*d[k+1];data[j+2]+=w*d[k+2]
     data[j+6]+=w*d[k+3];data[j+7]+=w*d[k+4];data[j+8]+=w*d[k+5]
   }
 }
 return data
}
function pixels(t){
 if(!t)return null
 let cached=textures.get(t)
 if(cached?.version===t.version)return cached
 let canvas=t.image,w=canvas.width,h=canvas.height
 cached={w,h,version:t.version,bytes:canvas.getContext('2d').getImageData(0,0,w,h).data}
 textures.set(t,cached);return cached
}
const STRIDE=10
export class SoftwareRenderer{
 constructor(canvas){
   this.domElement=canvas
   this.ctx=canvas.getContext('2d',{alpha:true})
   this.cpu=true
   this.clip=new Matrix4();this.normal=new Matrix3();this.vp=new Matrix4()
   this.frustum=new Frustum();this.projected=new Float32Array(40000*STRIDE)
   this.ratio=1
 }
 getPixelRatio(){return this.ratio}
 setPixelRatio(n){this.desired=n}
 setSize(w,h){
   const ratio=this.ratio=Math.min(this.desired,Math.sqrt((document.querySelector('#menu')?.hidden?540000:1350000)/(w*h)))
   this.width=this.domElement.width=Math.max(1,Math.round(w*ratio))
   this.height=this.domElement.height=Math.max(1,Math.round(h*ratio))
   this.frame=this.ctx.createImageData(this.width,this.height)
   this.words=new Uint32Array(this.frame.data.buffer)
   this.z=new Float32Array(this.width*this.height)
   this.setViewport(0,0,w,h)
 }
 setViewport(x,y,w,h){
   this.cx=(x+w*.5)*this.ratio;this.cy=this.height-(y+h*.5)*this.ratio
   this.sx=w*this.ratio*.5;this.sy=h*this.ratio*.5
 }
 clear(){this.words.fill(0);this.clearDepth()}
 clearDepth(){this.z.fill(-Infinity)}
 sky(camera){
   const pitch=camera.rotation.x
   for(let y=0;y<this.height;y++){
     const n=Math.max(0,Math.min(1,((this.cy-y)/this.sy*.58+pitch)*1.75))
     const r=224-204*Math.pow(n,.74),g=249-111*n,b=255-12*n*n
     const color=0xff000000|(b<<16)|(g<<8)|r
     this.words.fill(color,y*this.width,(y+1)*this.width)
   }
 }
 render(scene,camera){
   scene.updateMatrixWorld();camera.updateMatrixWorld()
   this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
   this.frustum.setFromProjectionMatrix(this.vp)
   this.fog=scene.fog
   if(this.fog)this.sky(camera)
   const late=[]
   scene.traverseVisible(o=>{
     if(!o.isMesh||o.material.isShaderMaterial||o.isInstancedMesh||!o.material.visible)return
     if(o.frustumCulled&&!this.frustum.intersectsObject(o))return
     if(o.material.transparent)late.push(o)
     else this.draw(o)
   })
   for(const o of late)this.draw(o)
   if(!this.fog)this.ctx.putImageData(this.frame,0,0)
 }
 draw(o){
   const geo=o.geometry,mat=o.material
   const {data:base,N,index,morphs}=readGeometry(geo)
   const data=morphs?poseData(o,base,morphs):base
   const m=this.clip.multiplyMatrices(this.vp,o.matrixWorld).elements
   const norm=this.normal.getNormalMatrix(o.matrixWorld).elements
   const lit=mat.isMeshStandardMaterial
   const fog=!!this.fog&&mat.fog
   let c=mat.color
   const ar=c.r,ag=c.g,ab=c.b,metal=mat.metalness||0
   if((N+6)*STRIDE>this.projected.length)this.projected=new Float32Array((N+6)*STRIDE)
   const a=this.projected
   const sx=this.sx,sy=this.sy,cx=this.cx,cy=this.cy
   for(let i=0,j=0;i<data.length;i+=11,j+=STRIDE){
      const x=data[i],y=data[i+1],z=data[i+2]
      const w=m[3]*x+m[7]*y+m[11]*z+m[15],q=1/w
      const xx=m[0]*x+m[4]*y+m[8]*z+m[12], yy=m[1]*x+m[5]*y+m[9]*z+m[13]
      a[j]=cx+sx*xx*q;a[j+1]=cy-sy*yy*q
      a[j+2]=(m[2]*x+m[6]*y+m[10]*z+m[14])*q
      a[j+3]=w
      let r=data[i+3]*ar,g=data[i+4]*ag,b=data[i+5]*ab
      if(lit){
        const nx=data[i+6],ny=data[i+7],nz=data[i+8]
        const X=norm[0]*nx+norm[3]*ny+norm[6]*nz,Y=norm[1]*nx+norm[4]*ny+norm[7]*nz,Z=norm[2]*nx+norm[5]*ny+norm[8]*nz
        const iv=1/Math.sqrt(X*X+Y*Y+Z*Z+1e-11)
        const bright=Math.max(0,(-.52*X+.71*Y+.51*Z)*iv)
        const rim=Math.max(0,(.23*X+.57*Y-.78*Z)*iv)
        const fill=Math.max(0,(.77*X+.3*Y+.55*Z)*iv)
        let s=(.47+.57*bright+.62*rim+.19*fill+.066*Y*iv)*(1-.52*metal)
        const gloss=Math.max(0,(-.32*X+.42*Y+.851*Z)*iv)
        const spec=gloss>.79?(metal*.46+.023)*gloss**22:0
        r=r*s+spec;g=g*(s-.025)+spec;b=b*(s-.034)+spec
        if(mat.emissiveIntensity&&mat.emissive){r+=mat.emissive.r*mat.emissiveIntensity;g+=mat.emissive.g*mat.emissiveIntensity;b+=mat.emissive.b*mat.emissiveIntensity}
      }
      if(fog&&w>22){let v=Math.min(1,(w-22)/60);v=v*v*(3-2*v);r+=(.527-r)*v;g+=(.784-g)*v;b+=(1-b)*v}
      a[j+4]=byte(r);a[j+5]=byte(g);a[j+6]=byte(b);a[j+7]=data[i+9]*q;a[j+8]=data[i+10]*q;a[j+9]=q
   }
   const tex=pixels(mat.map),two=mat.side===DoubleSide,back=mat.side===BackSide
   const start=geo.drawRange.start, end=Math.min(start+geo.drawRange.count,index?index.length:N)
   for(let j=start;j<end;j+=3){
      const ia=(index?index[j]:j)*STRIDE,ib=(index?index[j+1]:j+1)*STRIDE,ic=(index?index[j+2]:j+2)*STRIDE
      if(a[ia+3]<.05||a[ib+3]<.05||a[ic+3]<.05){
        if(a[ia+3]>=.05||a[ib+3]>=.05||a[ic+3]>=.05)this.near(ia,ib,ic,N*STRIDE,tex,two,back)
      }else this.tri(ia,ib,ic,tex,two,back)
   }
 }
 // Clip triangles crossing the eye plane, including the ground and parapet.
 near(i,j,k,tmp,tex,two,back){
   const a=this.projected, polygon=[]
   let l=k
   for(const h of [i,j,k]){
     const w=a[h+3],v=a[l+3]
     if((v<.05)!==(w<.05)){
       const t=(.05-v)/(w-v),s=(1-t)*v*20,r=t*w*20
       for(let n=0;n<10;n++)a[tmp+n]=a[l+n]*s+a[h+n]*r
       for(let n=4;n<7;n++)a[tmp+n]=a[l+n]*(1-t)+a[h+n]*t
       a[tmp+9]=20;polygon.push(tmp);tmp+=STRIDE
     }
     if(w>=.05)polygon.push(h)
     l=h
   }
   for(let n=2;n<polygon.length;n++)this.tri(polygon[0],polygon[n-1],polygon[n],tex,two,back)
 }
 tri(i,j,k,tex,two,back){
   const a=this.projected
   const ax=a[i],ay=a[i+1],bx=a[j],by=a[j+1],cx=a[k],cy=a[k+1]
   const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay
   const area=ux*vy-uy*vx
   if(!two&&(back?area<0:area>0)||Math.abs(area)<.006)return
   const l=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),r=Math.min(this.width-1,Math.floor(Math.max(ax,bx,cx)-.5))
   if(l>r)return
   const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(this.height-1,Math.floor(Math.max(ay,by,cy)-.5))
   if(y0>y1)return
   const ia=1/area,du=vy*ia,dv=-uy*ia,sx=l+.5-ax
   const z=this.z,words=this.words,z0=a[i+2],z1=a[j+2]-z0,z2=a[k+2]-z0
   const r0=a[i+4],g0=a[i+5],b0=a[i+6],r1=a[j+4]-r0,g1=a[j+5]-g0,b1=a[j+6]-b0,r2=a[k+4]-r0,g2=a[k+5]-g0,b2=a[k+6]-b0
   for(let y=y0;y<=y1;y++){
     let u=(sx*vy-(y+.5-ay)*vx)*ia,v=((y+.5-ay)*ux-sx*uy)*ia,o=y*this.width+l
     for(let x=l;x<=r;x++,o++,u+=du,v+=dv){
       if(u<-.00001||v<-.00001||u+v>1.00001)continue
       const depth=-(z0+u*z1+v*z2)
       if(depth<z[o])continue
       if(tex){
         const w=1-u-v,q=1/(a[i+9]*w+a[j+9]*u+a[k+9]*v)
         const tx=Math.min(tex.w-1,Math.max(0,(a[i+7]*w+a[j+7]*u+a[k+7]*v)*tex.w*q|0))
         const ty=Math.min(tex.h-1,Math.max(0,(a[i+8]*w+a[j+8]*u+a[k+8]*v)*tex.h*q|0))
         const bytes=tex.bytes,b=((ty*tex.w+tx)<<2),alpha=bytes[b+3]
         if(!alpha)continue
         if(alpha===255)words[o]=0xff000000|(bytes[b+2]<<16)|(bytes[b+1]<<8)|bytes[b]
         else{
           const prev=words[o],f=alpha/255,d=1-f
           words[o]=0xff000000|((bytes[b+2]*f+(prev>>16&255)*d)<<16)|((bytes[b+1]*f+(prev>>8&255)*d)<<8)|(bytes[b]*f+(prev&255)*d)
         }
       }else{
         words[o]=0xff000000|((b0+u*b1+v*b2)<<16)|((g0+u*g1+v*g2)<<8)|(r0+u*r1+v*r2)
       }
       z[o]=depth
     }
   }
 }
}
