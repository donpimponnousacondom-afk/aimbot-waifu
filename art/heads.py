"""AIMPOP / tiny mascots. Build with blender -b --factory-startup -P heads.py.
No textures. Sculpted locks, ornaments, iridescent tips and highlights are mesh.
The heads face -Y, with Z up and one Blender unit per face radius.
The face is blank here. The playable expressions live in src/face.js.
Use -- followed by indices 0 to 5 to regenerate only those GLBs.
"""
import bpy, sys
from math import sin, cos, pi, sqrt, asin
from mathutils import Vector as V, Euler, Matrix
from mathutils.bvhtree import BVHTree
from functools import lru_cache
from pathlib import Path
art=Path(__file__).resolve().parent
models=art.parent/'public'/'models'
models.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=1
tau=pi*2
names=['Yuzu','Nami','Momo','Sora','Rei','Mika']
@lru_cache(None)
def c(s):
    if type(s)==tuple: return s
    def chan(x): return ((x/255+.055)/1.055)**2.4 if x>10 else x/3294.6
    return tuple(chan(int(s[i:i+2],16)) for i in [0,2,4])

def mix(a,b,t=.5):
    t=min(1.,max(0.,t))
    return tuple(x+t*(y-x) for x,y in zip(c(a),c(b)))

def light(a,t):return mix(a,'ffffff',t)

def clamp(t):return min(1,max(0,t))
SKIN='ffe0ca'
INK='242032'
GOLD='ffbf36'
IVORY='fff8ed'
materials=[]
for name,col,r,m in [('Skin',SKIN,.85,0.),('Silk','ffffff',.72,0.),('Satin','ffffff',.48,0.),('Foil','ffffff',.29,.40)]:
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*c(col),1)
    mat.roughness=r
    mat.metallic=m
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=r
    shader.inputs['Metallic'].default_value=m
    shader.inputs['Base Color'].default_value=(*c(col),1)
    data=mat.node_tree.nodes.new('ShaderNodeVertexColor')
    data.layer_name='Pigment'
    data.location=(-360,260)
    mat.node_tree.links.new(data.outputs['Color'],shader.inputs['Base Color'])
    materials.append(mat)

def side(s):return 'L' if s<0 else 'R'

class Piece:
    """One pivoted object. Keep each material to a single draw per joint."""
    def __init__(self,n,loc):
        self.pivot=V(loc)
        self.n=n
        self.v=[]; self.f=[]; self.mi=[]; self.cols=[]
    def vert(self,p,col):
        self.v.append(V(p)-self.pivot)
        self.cols.append(c(col))
        return len(self.v)-1
    def poly(self,ind,m):
        self.f.append(ind)
        self.mi.append(m)
    def bake(self):
        mesh=bpy.data.meshes.new(names[idx]+' / '+self.n)
        mesh.from_pydata(self.v,[],self.f)
        mesh.update()
        obj=bpy.data.objects.new(self.n,mesh)
        col.objects.link(obj)
        obj.location=self.pivot
        used=sorted(set(self.mi))
        for i in used: mesh.materials.append(materials[i])
        mesh.polygons.foreach_set('material_index',[used.index(i) for i in self.mi])
        mesh.polygons.foreach_set('use_smooth',[True]*len(self.mi))
        color=mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
        color.data.foreach_set('color',[w for rgb in self.cols for w in (*rgb,1.)])
        mesh.update()
        return obj

def part(n='Head',loc=(0,0,0)):
    global M
    if n not in pieces:pieces[n]=Piece(n,loc)
    M=pieces[n]

def grid(fn,ns,nt,mat=1,cycle=True,rev=False):
    a=ns+(0 if cycle else 1)
    off=len(M.v)
    for j in range(nt+1):
        for i in range(a):
            p,color=fn(i/ns,j/nt)
            M.vert(p,color)
    for j in range(nt):
        for i in range(ns):
            u,v=off+j*a+i,off+j*a+(i+1)%a
            M.poly((u,v,v+a,u+a)[::(-1 if rev else 1)],mat)

def ball(p,r,color,rot=None,n=14,h=9,mat=1):
    if isinstance(r,(float,int)):r=(r,r,r)
    rot=Euler(rot).to_matrix() if rot else Matrix.Identity(3)
    p=V(p)
    def fn(u,t):
        x,y=u*tau,(t-.5)*pi
        return p+rot @ V((r[0]*sin(x)*cos(y),-r[1]*cos(x)*cos(y),r[2]*sin(y))), color(u,t) if callable(color) else color
    grid(fn,n,h,mat)

def hermite(P,t):
    u=clamp(t)*(len(P)-1)
    i=min(int(u),len(P)-2)
    a,b,d,e=P[max(0,i-1)],P[i],P[i+1],P[min(len(P)-1,i+2)]
    x=(u-i)
    return b+((d-a)+(a*2-b*5+d*4-e+(b*3-a+e-d*3)*x)*x)*(.5*x)

def curve(P,color,n=9,h=12,F=(0,-1,0),mat=1,hair=False,shine=0):
    # Each control point contains a center, a width and optionally a thickness.
    # Rotate local cross sections along the spine to form a smooth swept lock.
    path=[V(k[0:3]) for k in P]
    width=[V([k[3],k[-1]]) for k in P]
    @lru_cache(None)
    def basis(t):
        center=hermite(path,t)
        T=(hermite(path,t+.001)-hermite(path,t-.001)).normalized()
        N=V(F(t) if callable(F) else F).normalized()
        S=T.cross(N).normalized()
        B=S.cross(T).normalized()
        w,d=hermite(width,t)
        return center,S*max(.0002,w),B*max(.0002,d)
    def base(u,t):
        p,s,b=basis(t)
        return p+s*sin(tau*u)+b*cos(tau*u)
    def fn(u,t):
        color0=color(u,t) if callable(color) else color
        if hair:
            edge=clamp(1.0-cos(tau*u))
            color0=mix(color0,mix(hShade,INK,.26),.56*edge)
        return base(u,t),color0
    grid(fn,n,h,mat)
    if shine:
        # shaped reflected windows on the forehead and side locks
        for start,end,offset,size in [(-.102,.044,0,1),(.063,.088,.007,.50)]:
            def patch(u,t):
                k=start+(end-start)*u
                l=shine+offset+size*(.017*(2*t-1)+.011*u-.004*sin(3*pi*u)*t)
                p,s,b=basis(l)
                return p+s*(1.014*sin(tau*k))+b*(1.014*cos(tau*k)),mix(color(k,l) if callable(color) else color,hi,.72)
            grid(patch,5,1,1,False)
    return base,basis

def lock(P,base=None,tip=None,n=11,h=14,F=(0,-1,0),shine=0):
    base=base or hMain
    tip=tip or hTip
    def color(u,t):
        r=mix(mix(base,hShade,.76),base,clamp(t*2.35))
        r=mix(r,tip,clamp((t-.46)*2.72))
        return mix(r,mix(hShade,INK,.13),.44*clamp((t-.83)/.17))
    return curve(P,color,n,h,F,1,True,shine)

def bead(p,r,tint=GOLD,n=12,h=8):ball(p,r,tint,n=n,h=h,mat=3)

def stud(p,r,col,ar=1,spin=0,tilt=0,mat=3):
    p=V(p)
    rot=Euler((0,spin,tilt)).to_matrix()
    ctr=M.vert(p+rot@V((0,-r*.25,0)),light(col,.65))
    ring=[]
    for i in range(8):
        a=i*pi/4
        w=1 if i%2==0 else .34
        ring.append(M.vert(p+rot@V((sin(a)*w*r*ar,0,cos(a)*w*r)),col))
    back=M.vert(p+rot@V((0,r*.3,0)),col)
    for a,b in zip(ring,ring[1:]+ring[:1]):
        M.poly((ctr,b,a),mat)
        M.poly((back,a,b),mat)

def pin(p,r,angle,col,width=.027,slope=.0):
    x,y,z=p
    def q(t):
        return x+r*t*cos(angle),y+r*t*cos(angle)*slope,z+r*t*sin(angle),width
    curve([q(-1),q(0),q(1)],col,8,2,mat=2)
    for t in [-1,1]:ball(q(t)[:3],width,col,n=8,h=5,mat=2)

def torus(p,r,thick,col,rot=(0,0,0),n=20,m=7,mat=3):
    R=Euler(rot).to_matrix()
    def fn(u,t):
        a,b=u*tau,t*tau
        d=r+thick*cos(b)
        return V(p)+R@V((d*cos(a),thick*sin(b),d*sin(a))),col
    grid(fn,n,m,mat,rev=True)

def split(t,p,q,r):return mix(p,q,t*2) if t<.5 else mix(q,r,t*2-1)

def hairbase(i):
    global hMain,hShade,hTip,hi
    hMain,hShade,hTip,hi=[
        ('ff7730','aa2428','ffab4a','ffe78c'),
        ('485ad4','1b2161','71caff','b5e9ff'),
        ('ff8eb9','ac3f77','ffc3d5','fff8dc'),
        ('84eed0','177985','b6ffd4','f7ffbc'),
        ('442448','1a1529','8d3359','c685ad'),
        ('39263f','1e142c','c21d4a','9a647e')][i]
    part()
    ball((0,0,0),(1,.87,.93),SKIN,n=64,h=40,mat=0)
    if i==5:return
    # back cap lifted from face
    ball((0,.135,.17),(1.095,.94,.975),lambda u,t:split(t,hShade,mix(hMain,hShade,.48),hMain),n=36,h=21)
    for s in [-1,1]:
        ball((.935*s,-.104,-.245),(.17,.145,.2),'ffbc9b')
        ball((.942*s,-.19,-.24),(.109,.074,.147),'f88a7b',n=10,h=6)
    # short or long hair mantle
    if i==1:nami_mantle()
    else:short_mantle(i)
    # domed front of hair, separate layered bangs
    ball((0,-.045,.576),(.963,.809,.582),lambda u,t:mix(hShade,hMain,t),n=32,h=16)

def short_mantle(i):
    length=[.95,None,.62,.65,1.12][i]
    for j in range(11):
        a=1.27+(tau-2*1.27)*j/10
        X,Y=sin(a),-cos(a)
        sign=1 if X>0 else -1
        L=length+.11*sin(5*j+1.3)
        flare=[1.11,1.22,.96,.93,1.03][i]
        x=flare*X
        lock([(.78*X,.15+.7*Y,.84,.12,.1),
              (.99*X,.09+.90*Y,.425,.24,.14),
              (1.016*X,.115+.84*Y,-.12,.241,.15),
              (1.012*X,.08+.75*Y,-.46*L-.13,.195,.126),
              (x,.00+.794*Y,-.86*L,.112,.082),
              (x+.08*sign,.14+.78*Y,-L,.001,.001)],
             F=(X,Y,.03),base=mix(hMain,hShade,.21 if j%2==0 else .42),n=9,h=11)

def bangs(i):
    # Draw forward from crown to brow. Locks taper to off-center points.
    if i==5:return
    for s in [-1,1]:
        lock([(.068*s,.064,1.035,.10,.045),(.42*s,-.107,1.02,.272,.139),(.75*s,-.335,.767,.35,.159),
              (.915*s,-.448,.314,.236,.153),(.896*s,-.435,-.136,.196,.14),(.958*s,-.455,-.53,.129,.117),
              (.999*s,-.513,-.77,.002,.001)],F=(s*.58,-1,.38),shine=.447)
        # narrow curved temple locks end in little hooks
        z=[-.80,-.688,-.59,-.666,-.855][i]
        d=1 if i in (0,1,3) else -1
        lock([(.22*s,-.44,.966,.109,.04),(.637*s,-.57,.79,.194,.121),
              (.812*s,-.604,.39,.188,.132),(.797*s,-.629,-.015,.15,.113),
              (.799*s,-.583,-.34,.138,.101),((.833+d*.062)*s,-.538,z+.132,.09,.071),((.827+d*.111)*s,-.588,z,.001,.001)],
             base=mix(hMain,hTip,.16),F=(s*.47,-1,.21),shine=.346)
        # strand placed on the inside of temple
        lock([(.635*s,-.642,.547,.03),(.702*s,-.727,.226,.069,.061),
              (.689*s,-.703,-.165,.052,.041),(.703*s,-.68,-.361,.02),(.746*s,-.612,-.523,.001)],
             base=mix(hMain,hShade,.13),F=(s*.44,-1,.18),n=7,h=11)
        # thin flowing secondary locks casting edges over thick temple curls
        lock([(.543*s,-.545,.833,.001),(.761*s,-.677,.594,.032,.024),(.874*s,-.715,.265,.039,.037),
            (.87*s,-.726,-.151,.04,.031),(.87*s,-.685,-.408,.025,.02),((.852+d*.063)*s,-.601,z+.099,.001)],
            base=mix(hMain,hTip,.48),tip=light(hTip,.23),n=8,h=16,F=(s*.43,-1,.26))
        lock([(.97*s,-.268,.521,.048), (1.041*s,-.378,.23,.069,.061),(1.052*s,-.358,-.208,.058,.043),
            (1.097*s,-.324,-.472,.026,.023),(1.185*s,-.247,-.563,.001)],
            base=mix(hMain,hShade,.32),tip=hMain,n=8,h=14,F=(s*.7,-1,.24))
        # short side flick
        if i in (0,1,2):
            lock([(.916*s,-.15,.502,.087),(.995*s,-.273,.15,.106), (1.111*s,-.292,-.13,.073),(1.257*s,-.273,-.204,.001)],
                F=(s*.52,-1,.24),n=8,h=10)
    if i==1:return nami_fringe()
    if i==2:return curtain(i)
    if i==4:return swept(i)
    # center fringe
    sweep=[-.115,.065,.028,-.033,.11][i]
    for s in [-1,1]:
        bright=(s==-1 and i==0)
        lock([(sweep,.011,1.04,.057,.058),(sweep+.25*s,-.443,1,.231,.113),
                (sweep+.38*s,-.745,.741,.273,.114),(.528*s,-.824,.443,.205,.117),
                (.714*s,-.744,.278,.081,.071),(.793*s,-.717,.075,.001,.001)],
                F=(.37*s,-1,.24),shine=.52 if not bright else 0)
        if bright:
            lock([(sweep+.095*s,-.34,.997,.036,.034),(.33*s,-.751,.852,.118,.121),
                (.394*s,-.91,.598,.117,.086),(.516*s,-.926,.384,.095,.073),
                (.657*s,-.838,.224,.001,.001)],
                base='fff5de',tip='fffaf0',F=(.22*s,-1,.23),n=11,h=14)
        else:
            lock([(sweep+.055*s,-.207,1.055,.052,.067),(.26*s,-.679,.881,.172,.111),
                (.36*s,-.911,.60,.162,.116),(.45*s,-.932,.341,.117,.086),
                (.554*s,-.845,.191,.001,.001)],base=mix(hMain,hTip,.19),F=(.25*s,-1,.32),shine=.442,n=12,h=14)
            lock([(.302*s,-.836,.76,.001),(.385*s,-1.017,.609,.032,.026),(.415*s,-1.029,.469,.021,.022),(.457*s,-1.022,.32,.001)],base=light(hTip,.14),tip=hTip,n=7,h=8,F=(.22*s,-1,.15),shine=0)
    d=-1 if i in [1,3] else 1
    lock([(sweep,.022,1.046,.043,.063),(sweep,-.46,1.024,.213,.114),
          (sweep*.59,-.84,.732,.228,.13),(.017*d,-.955,.369,.195,.121),(.062*d,-.96,.171,.089,.057),(.154*d,-.961,.038,.001,.001)],shine=.482,n=14,h=18,F=(0,-1,.31))
    lock([(sweep,-.728,.819,.063,.071),(-.155*d,-.952,.477,.113,.09),
          (-.126*d,-1.006,.287,.083,.061),(-.201*d,-.959,.12,.001,.001)],
          base=mix(hMain,hTip,.08),n=8,h=12,shine=0,F=(0,-1,.27))

def fox():
    # black and gilt crossed hairpins
    for s in [-1,1]:
        part('Ear'+side(s),(s*.748,-.05,.873))
        F=(.12*s,-1,.01)
        P=[(.536*s,.015,.693,.285,.17),(.718*s,-.017,.956,.367,.197),(.868*s,-.08,1.279,.27,.15),(.964*s,-.123,1.535,.148,.107),(1.026*s,-.151,1.716,.045,.04),(1.043*s,-.138,1.745,.001,.001)]
        def shade(u,t):
            return mix(mix(hShade,hMain,t*3),INK,clamp((t-.463)*30))
        curve(P,shade,n=16,h=18,F=F,mat=2)
        curve([(.633*s,-.167,.841,.135,.04),(.783*s,-.227,1.071,.238,.052),(.92*s,-.265,1.397,.103,.041),(.978*s,-.245,1.54,.001,.001)],
              lambda u,t:mix('ffc598','e97364',t),n=12,h=12,F=F)
        # cream ear tufts
        for j in range(3):
            x=[.70,.81,.92][j]
            strand=[(-.103,.288),(.04,.44),(.119,.228)][j]
            curve([((x-.093)*s,-.238,.828,.087,.07),(x*s,-.292,.991,.118,.092),((x+strand[0]*.63)*s,-.302,1.033+strand[1]*.41,.076,.064),
                   ((x+strand[0])*s,-.263,.981+strand[1],.001,.001)],lambda u,t:mix('ffdfb4',IVORY,t),n=10,h=10,F=F)
        part()
        if s==1:
            for j in [-1,1]:pin((.845,-.814-.023*j,.317),.142,j*.728,INK,.033,.52)
            bead((.842,-.875,.317),.037)
            pin((.823,-.798,.552),.097,-.609,INK,.028,.46)
            pin((.819,-.816,.56),.078,-.609,GOLD,.013,.46)
        else:
            torus((-1.101,-.46,-.41),.101,.022,GOLD,(.13,.18,-.34))
            stud((-1.136,-.515,-.568),.122,GOLD,.85,.18)
    part('Sprout',(-.114,.01,1.019))
    lock([(-.114,.01,1.019,.038),(.001,-.07,1.218,.059),(.237,-.113,1.314,.055),(.366,-.134,1.272,.001)],n=9,h=13)
    part()

def shade_assembly(obs):
    """Bake ambient contact shading into the pigment for each poseable part."""
    verts=[]; faces=[]
    for n,o in obs.items():
        p=pieces[n]
        offset=len(verts)
        verts.extend(v+p.pivot for v in p.v)
        faces.extend(tuple(offset+i for i in f) for f in p.f)
    tree=BVHTree.FromPolygons(verts,faces)
    # Spherical Fibonacci lattice avoids noise along smooth ombré tips.
    rays=[]
    for i in range(32):
        angle=i*2.39996323
        z=(i+.5)/16-1
        radius=sqrt(1-z*z)
        rays.append(V((cos(angle)*radius,sin(angle)*radius,z)))
    for n,o in obs.items():
        p=pieces[n]
        colors=[]
        for v,(r,g,b) in zip(o.data.vertices,p.cols):
            normal=v.normal
            pt=v.co+p.pivot+normal*.003
            total=0.
            for ray in rays:
                w=normal.dot(ray)
                if w<.04:continue
                dist=tree.ray_cast(pt,ray,.33)[-1]
                if dist is not None:total+=w*(1-dist/.33)
            factor=min(1.,total/7.9)
            # The fine raised markings on polished lacquer stay bright.
            if n=='FoxMask':factor*=.38
            if n=='Head' and v.index<64*41:
                r*=1-.4*factor
                g*=1-.69*factor
                b*=1-.59*factor
            else:
                r*=1-.75*factor
                g*=1-.78*factor
                b*=1-.66*factor
            colors.extend((r,g,b,1.))
        o.data.color_attributes['Pigment'].data.foreach_set("color",colors)
        o.data.update()

def save(i):
    # Export an isolated model at the origin before arranging the Blender lineup.
    global idx,pieces,col
    idx=i; pieces={}
    col=bpy.data.collections.new(names[i])
    scene.collection.children.link(col)
    hairbase(i);bangs(i); [fox,nami,momo,sora,rei,mika][i]()
    obs={n:p.bake() for n,p in pieces.items()}
    shade_assembly(obs)
    if 'FoxMask' in obs:
        # Model in its pinned orientation for contact shading, then leave
        # the ornament facing forward when the player resets its rotation.
        mask,bell=obs['FoxMask'],obs['FoxBell']
        undo=mask_rotation.to_matrix().transposed()
        mask.data.transform(undo.to_4x4())
        bell.data.transform(undo.to_4x4())
        bell.location=undo@(bell.location-mask.location)
        mask.rotation_euler=mask_rotation
    for n,o in obs.items():
        if n!='Head':o.parent=obs['FoxMask' if n=='FoxBell' else 'Head']
        o.select_set(True)
    bpy.context.view_layer.objects.active=obs['Head']
    print(names[i],sum(2*len(p.f) for p in pieces.values()),'triangles')
    bpy.ops.export_scene.gltf(filepath=str(models/('head%d.glb'%i)),export_format='GLB',use_selection=True,export_yup=True,export_vertex_color='MATERIAL',export_animations=False,export_texcoords=False,export_materials='EXPORT')
    for n,o in obs.items():
        o.name=names[i]+'_'+n
        o.select_set(False)
    obs['Head'].location=((i%3-1)*3.84,0,(-1 if i>=3 else 1)*1.75)
    return obs

def bow(p,r,color,rot=(0,0,0),pincolor=GOLD,trail=True):
    R=Euler(rot).to_matrix()
    def tp(a,b,d,w,h):return (*tuple(V(p)+R@V((a*r,b*r,d*r))),w*r,h*r)
    for s in [-1,1]:
        def loop(U,t):
            a=U*tau
            q=.078+.306*(sin(t*1.846)**.8)
            x=.066+.87*t-.14*(1-abs(sin(a)))*t*t
            z=q*sin(a)+(.101*t*t)
            y=q*.48*cos(a)-.003-.186*t
            return V(p)+R@V((s*x*r,y*r,z*r)),mix(mix(color,INK,.51),color,clamp(t*1.45))
        grid(loop,12,8,2,True,rev=s==-1)
        edge=V(p)+R@V((r*s*.826,-r*.182,r*.088))
        ball(edge,(.097*r,.142*r,.329*r),mix(color,INK,.41),rot,10,7,2)
        curve([tp(s*.08,-.05,-.05,.05,.024),tp(s*.434,-.166,.08,.046,.023),tp(s*.644,-.198,.214,.002,.001)],light(color,.10),n=7,h=7,F=R@V((0,-1,0)),mat=2)
        if trail:
            curve([tp(.02*s,.08,0,.146,.039),tp(.311*s,.115,-.45,.176,.041),tp(.388*s,.112,-.8,.165,.035),tp(.576*s,.066,-1.03,.044,.023)],
               lambda u,t:mix(mix(color,INK,.61),color,t),n=8,h=8,F=R@V((0,-1,0)),mat=2)
    ball(p,(.235*r,.195*r,.23*r),color,rot=rot,n=11,h=7,mat=2)
    if pincolor:bead(V(p)+R@V((0,-r*.143,0)),.154*r,pincolor,n=10,h=6)

def ruffled(n,sweep,p,maxrad,ht,frill,band):
    # layered fluted bonnet around crown
    for trim in [0,1]:
        def edge(u,t):
            a=sweep*(u*2-1)
            w=sin(n*tau*u)
            hem=t if not trim else .875+.115*t
            radius=maxrad+ht*hem*(.92-.102*cos(tau*n*u))
            pos=V(p)+V((sin(a)*radius,-.2*hem+.065*w*hem+cos(a)*.045,cos(a)*radius))
            tint=mix(frill,'bdc6e7',.36*(1-w)**2*.38+clamp(.5-hem))
            if trim:pos.y-=.008
            return pos, (band if trim else tint)
        grid(edge,n*10,3 if not trim else 2,1,False)

def heart(p,r,color,rot=(0,0,0)):
    # solid, beveled heart-shaped button
    R=Euler(rot).to_matrix()
    def outline(u,t):
        a=tau*u
        x=sin(a)**3
        z=(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))/16
        b=t*pi
        return V(p)+R@V((x*r*sin(b),-.46*r*cos(b),z*r*sin(b))),mix(color,light(color,.12),cos(b))
    grid(outline,24,7,2,True,False)
    ball(V(p)+R@V((-.489*r,-.384*r,.361*r)),(.156*r,.070*r,.096*r),'fff6ed',rot=rot,n=9,h=6)

def curtain(i):
    # cropped layered hime fringe
    for j in range(7):
        a=(j-3)/3
        z=.247+.028*cos(a*3.4)+.021*sin(j*5.2)
        y=.951-a*a*.251
        x=a*.725
        shift=.08 if i==2 else .0
        P=[(shift+.055*a,.021,1.065,.047,.09),(.286*a+shift*.9,-.456,1.006,.156,.121),
           (.61*a+shift*.58,-.787+.122*a*a,.757,.192,.147),
           (x-.009*a,-y+.014,.446,.167,.118),
           (x,-y,z+.092,.148,.094),(x+.001,-y,z+.036,.123,.062),(x+.001,-y,z,.001,.001)]
        lock(P,base=mix(hMain,hTip,.16*(j%2)),tip=mix(hMain,hTip,.5),F=(x*.698,-1,.19),shine=.401,n=16,h=25)
        if j in [1,4,6]:
            lock([(x*.736,-y-.085,.498,.008),(x-.025,-y-.081,.347,.037),(x-.044,-y-.066,z-.085,.001)],
                base=mix(hMain,hTip,.6),tip=hTip,n=7,h=8,F=(x*.71,-1,.13))

def swept(i):
    # side part, one large wave and an inset cream streak
    for s in [-1,1]:
        lock([(.157,-.13,1.097,.037,.036),(.162+.304*s,-.525,1.0,.191,.164),
            (.573*s,-.775,.687,.259,.166),(.697*s,-.726,.399,.172,.12),(.823*s,-.621,.035,.01,.004)],
            F=(s*.43,-1,.28),shine=.512)
    lock([(.24,-.371,.967,.048,.036),(-.084,-.712,.855,.257,.152),(-.351,-.907,.553,.286,.166),(-.598,-.824,.298,.137,.109),(-.863,-.736,.188,.001,.001)],
        F=(-.18,-1,.21),shine=.408,n=14,h=18)
    lock([(.178,-.523,.969,.071,.059),(.117,-.883,.697,.258,.172),(-.046,-.979,.405,.198,.117),
        (-.281,-.944,.237,.104,.057),(-.473,-.887,.198,.001,.001)],F=(0,-1,.23),n=15,h=16,shine=.416)
    lock([(.205,-.408,1.031,.057,.046),(.136,-.774,.781,.106,.086),(.15,-.948,.447,.084,.093),(.063,-.971,.217,.042,.044),(-.06,-.936,.071,.001,.001)],
        base=mix(hMain,hTip,.29),F=(.14,-1,.21))
    lock([(.21,-.343,1.07,.041,.039),(.38,-.7,.916,.205,.168),(.481,-.927,.625,.166,.101),(.607,-.855,.354,.126,.095),(.764,-.793,.189,.001,.001)],
        base='fff1dd',tip='fff6ef',F=(.31,-1,.316),n=14,h=17)
    lock([(.322,-.465,1.04,.002),(.503,-.764,.903,.041),(.647,-.879,.601,.038),(.719,-.829,.443,.001)],
        base='fff6ef',tip='ffbdc7',F=(.35,-1,.23),n=8,h=12)
    lock([(.203,-.512,1.05,.041),(.237,-.92,.723,.049,.097),(.277,-1.011,.527,.035,.071),(.367,-.998,.351,.001)],base=light(hTip,.16),tip=hTip,F=(.14,-1,.21))

def nami_mantle():
    # Let the hair flow like a wave, from the crown to the back of her skirt.
    # The central locks stay behind her shoulders as she twists to salute.
    for j in range(-4,5):
        x,y=sin(.311*j),cos(.311*j)
        a=.063*sin(j*4.1)
        b=.084*cos(j*3.7)
        s=1 if j>0 else -1
        lock([(.26*x,.13+.25*y,.997,.069,.041),
              (.69*x,.156+.626*y,.904,.21,.115),
              (.967*x,.162+.855*y,.59,.264,.141),
              (1.049*x,.172+.91*y,.076,.274,.197),
              (1.03*x+a,.28+.74*y,-.44,.274,.196),
              (1.15*x,.442+.59*y,-.976+b,.265,.161),
              (1.14*x+s*.025,.526+.553*y,-1.259+b,.21,.128),
              (1.136*x+s*.103,.567+.56*y,-1.405+b,.124,.089),
              (1.136*x+s*.236,.603+.621*y,-1.506+b,.001,.001)],
             F=(x,y,.04),base=mix(hMain,hShade,.09 if j%2 else .25),
             tip=mix(hMain,hTip,.35 if j%2 else .23),n=10,h=22,shine=.31)
    for s in [-1,1]:
        # Two floating outer curls on each side get their own follow-through.
        part('Tail'+side(s),(.907*s,.161,.064))
        lock([(.815*s,.173,.535,.076,.058),
              (.977*s,.206,.235,.174,.159),
              (1.047*s,.317,-.338,.186,.215),
              (1.229*s,.551,-.834,.218,.204),
              (1.283*s,.596,-1.135,.19,.139),
              (1.189*s,.583,-1.35,.105,.075),
              (.992*s,.547,-1.401,.048,.053),
              (.925*s,.543,-1.32,.001,.001)],
              base=hMain,tip=mix(hMain,hTip,.64),n=11,h=23,F=(s*.51,-.82,.14))
        lock([(.837*s,.082,.138,.09),(.978*s,.179,-.348,.174,.153),
              (1.127*s,.42,-.782,.168,.135),(1.085*s,.474,-1.058,.128,.10),
              (1.194*s,.441,-1.222,.088,.071),(1.355*s,.47,-1.222,.058,.042),
              (1.469*s,.471,-1.09,.001,.001)],
              base=mix(hMain,hShade,.18),tip=mix(hMain,hTip,.65),n=10,h=21,F=(s*.34,-1,.12))
        lock([(.978*s,.057,.168,.029),(1.069*s,.249,-.287,.118,.10),
              (1.35*s,.581,-.641,.096,.065),(1.535*s,.595,-.97,.057,.047),
              (1.538*s,.548,-1.18,.026,.023),(1.411*s,.49,-1.282,.001,.001)],
              base=mix(hMain,hShade,.33),tip=mix(hMain,hTip,.51),n=9,h=20,F=(s*.67,-1,.07))
        lock([(1.023*s,.118,-.426,.009),(1.139*s,.23,-.652,.027),
              (1.172*s,.29,-.858,.033),(1.15*s,.352,-1.019,.018),
              (1.213*s,.38,-1.153,.001)],base=mix(hMain,hTip,.15),n=8,h=12)
        part()

def nami_fringe():
    # Broad, soft bangs with rounded lower edges and tiny wisps in the part.
    sea=mix(hMain,hTip,.37)
    for s in [-1,1]:
        lock([(.061,-.027,1.057,.06,.066),(.32*s,-.39,1.003,.231,.117),
              (.495*s,-.715,.765,.298,.137),(.573*s,-.815,.45,.213,.124),
              (.668*s,-.802,.224,.128,.085),(.747*s,-.748,.151,.031,.023),
              (.79*s,-.722,.158,.001,.001)],tip=sea,n=13,h=20,F=(.37*s,-1,.26),shine=.438)
        lock([(.041,-.015,1.041,.09,.082),(.18*s,-.454,1.02,.221,.111),
              (.28*s,-.805,.781,.248,.135),(.344*s,-.949,.467,.19,.11),
              (.406*s,-.952,.315,.133,.085),(.475*s,-.942,.238,.082,.051),
              (.589*s,-.875,.183,.001,.001)],
              base=mix(hMain,hTip,.045),tip=sea,n=14,h=21,F=(.21*s,-1,.23),shine=.42)
    lock([(.061,.0,1.05,.043,.063),(.049,-.494,1.034,.188,.128),
          (.011,-.859,.765,.218,.148),(-.035,-.966,.411,.209,.139),
          (-.052,-.986,.225,.151,.096),(-.019,-.995,.129,.072,.061),
          (.073,-.963,.06,.001,.001)],tip=mix(hMain,hTip,.44),shine=.431,n=15,h=21,F=(0,-1,.24))
    lock([(.122,-.785,.807,.039),(.166,-.933,.589,.105,.078),
          (.186,-.974,.334,.096,.083),(.156,-.96,.208,.05,.058),
          (.19,-.973,.145,.001)],tip=sea,n=9,h=14,F=(0,-1,.15))

def nami():
    # A scalloped cotton edge on top of the fluted backing.
    ruffled(11,1.068,(0,-.37,.109),1.025,.325,'fffefa','bad3ff')
    for j in range(-6,7):
        a=j*.163
        ball((sin(a)*1.243,-.575,.097+cos(a)*1.243),(.149,.067,.175),'fffdfa',
             rot=(-.08,a,0),n=11,h=8)
        ball((sin(a)*1.20,-.644,.097+cos(a)*1.20),(.021,.014,.026),'d3e2ff',
             rot=(0,a,0),n=7,h=5)
    curve([(sin(a)*1.123,-.55,.1+cos(a)*1.045,.078,.073) for a in [-1.32+j*2.64/16 for j in range(17)]],mix(hShade,INK,.17),n=10,h=32)
    curve([(sin(a)*1.118,-.617,.1+cos(a)*1.057,.017,.016) for a in [-1.29+j*2.58/16 for j in range(17)]],IVORY,n=8,h=32)
    for s in [-1,1]:
        part('Ear'+side(s),(s*.883,-.054,.17))
        curve([(.855*s,-.108,.239,.133,.084),
            (1.102*s,-.168,.169,.219,.122),(1.322*s,-.206,.046,.15,.089),
            (1.528*s,-.208,-.04,.057,.033),(1.617*s,-.23,-.041,.001,.001)],lambda u,t:split(t,hShade,'4247b7','68b9fb'),n=12,h=16)
        for x,z,r in [(1.116,-.014,.115),(1.258,-.075,.102),(1.395,-.099,.078),(1.508,-.077,.041)]:
            ball((s*x,-.228,z),(r*1.12,r*.59,r),'fffdf6',n=11,h=7)
        for j in range(3):
            ball((s*(1.145+j*.082),-.294,.179-j*.051),.035-j*.006,'a0f4ff',n=9,h=6)
        part()
        bow((1.023*s,-.718,.37),.344,'389ee9',(.11,s*.148,s*.387),'fffefa')
        stud((.785*s,-.789,.2),.081,'bceeff',spin=.16*s,tilt=.46*s)
        # seafoam tips curl along jawline
        lock([(.971*s,-.186,-.014,.06,.044),(1.011*s,-.249,-.372,.19,.167),
           (1.051*s,-.313,-.583,.156,.109),(1.186*s,-.359,-.577,.077,.064),(1.258*s,-.371,-.467,.001,.001)],
           base=mix(hMain,hShade,.12),tip='7ceeff',F=(s*.5,-1,.19),n=12,h=16)
        lock([(.971*s,-.267,.034,.057), (1.043*s,-.366,-.313,.11,.087),
            (1.189*s,-.36,-.439,.075,.052),(1.318*s,-.334,-.331,.001)],F=(s*.45,-1,.18),n=9,h=10)
        torus((1.164*s,-.209,-.26),.086,.014,'a1ebff')
        bead((1.272*s,-.203,-.293),.04,'e5ffff',n=9,h=7)
    part('Sprout',(-.327,.006,1.0))
    # whale-tail ahoge
    curve([(-.327,.006,1.0,.081),(-.229,-.07,1.383,.074),(.02,-.096,1.681,.049),(.26,-.112,1.707,.046),(.49,-.151,1.602,.065)],lambda u,t:mix(hMain,hShade,.35*t),n=9,h=20)
    curve([(.447,-.153,1.619,.067),(.637,-.167,1.631,.114),(.795,-.196,1.733,.076),(.853,-.221,1.869,.001)],lambda u,t:mix(hMain,'7af6ff',t),n=11,h=12)
    curve([(.472,-.144,1.614,.067),(.572,-.142,1.483,.098),(.562,-.147,1.271,.056),(.527,-.138,1.234,.001)],lambda u,t:mix(hMain,'7af6ff',t),n=11,h=12)
    part()

def momo():
    for s in [-1,1]:
        # coiled crown buns and yellow scrunchies
        ball((.977*s,.016,.551),(.428,.391,.469),lambda u,t:split(t,hShade,hMain,hTip),n=20,h=13)
        for j in range(4):
            q=-.34+j*.214
            lock([((.646+j*.083)*s,.079,.896,.017),((.852+q*.5)*s,-.211,.855-q*.078,.133,.093),
                ((1.03+q*.69)*s,-.366+q*q*.8,.661-q*.25,.129,.078),
                ((1.177+q*.396)*s,-.293,.477-q*.46,.112,.087),
                ((1.172+q*.214)*s,-.082,.295-q*.41,.001)],
                base=mix(hMain,hTip,.08*j),tip=hMain,n=10,h=13,shine=.418,F=(s*.32,-1,.18))
        bow((1.088*s,-.633,.391),.296,'ffdb6c',(.125,s*.425,s*.38),'ff5682')
        p=(s*.787,-.831,.25)
        heart(p,.134,IVORY,rot=(.04,.197*s,.446*s))
        heart((s*.764,-.879,.249),.098,'ff4f77',rot=(.04,.197*s,.446*s))
        # ballet curls in front of ears
        lock([(.994*s,-.441,-.054,.05),(.955*s,-.537,-.466,.119,.086),
          (.926*s,-.517,-.655,.099,.085),(.842*s,-.524,-.707,.059),(.805*s,-.59,-.615,.001)],base=hTip,tip='ffd6d8',n=10,h=15,F=(s*.47,-1,.17))
        part('Ear'+side(s),(s*.469,-.03,.892))
        if s==1:
            profile=[(.39,-.029,.884,.135,.093),(.467,-.067,1.232,.189,.151),(.566,-.141,1.603,.213,.148),(.618,-.205,1.856,.164,.122),(.612,-.211,1.946,.096,.084),(.603,-.21,1.978,.001,.001)]
        else:
            profile=[(.39,-.023,.884,.135,.091),(.497,-.08,1.256,.203,.142),(.688,-.135,1.514,.217,.147),(.877,-.215,1.507,.175,.131),(1.052,-.32,1.354,.143,.123),(1.097,-.357,1.221,.105,.09),(1.089,-.361,1.17,.001,.001)]
        curve([(x*s,y,z,w,d) for x,y,z,w,d in profile],lambda u,t:mix('ffc5bd','fffdf3',clamp(t*2.7)),n=16,h=28)
        close=[(.459*s,-.167,1.095,.019,.016)]+[(s*x,y-d*.836,z,w*.63,d*.266) for x,y,z,w,d in profile[1:-2]]+[(profile[-2][0]*s,profile[-2][1]-.067,profile[-2][2]-.045*s,.001,.001)]
        curve(close,lambda u,t:mix('fb7898','ffa9ac',t),n=13,h=22)
        part()
    pin((-.569,-.966,.349),.078,.352,IVORY,.021,-.43)
    pin((-.568,-.958,.422),.078,.352,IVORY,.021,-.43)


def sora():
    # Long twin tails with ribbon loops; light oval frames for her precision persona
    for s in [-1,1]:
        part('Tail'+side(s),(.901*s,.076,.605))
        lock([(.773*s,.068,.608,.106), (1.078*s,.074,.675,.268,.209),
          (1.347*s,.126,.301,.311,.284),(1.261*s,.206,-.305,.296,.243),
          (1.374*s,.263,-.903,.226,.198),(1.575*s,.15,-1.167,.126,.117),
          (1.797*s,.069,-1.183,.001)],base=mix(hMain,hShade,.486),tip=mix(hMain,hTip,.45),F=(s*.514,-1,.16),n=14,h=23,shine=.36)
        lock([(.797*s,.219,.673,.108), (1.214*s,.307,.645,.206,.198), (1.539*s,.22,.209,.191,.157),
          (1.562*s,.209,-.287,.138,.136),(1.619*s,.233,-.632,.063,.071), (1.746*s,.217,-.695,.001)],
          base=mix(hMain,hShade,.271),tip=hMain,n=10,h=14,F=(s*.663,-1,.151))
        lock([(.769*s,.109,.669,.106),(1.13*s,-.021,.739,.224,.19),
          (1.323*s,-.079,.334,.251,.222),(1.242*s,-.162,-.259,.214,.181),
          (1.242*s,-.115,-.842,.197,.159),(1.339*s,-.024,-1.246,.128,.116),
          (1.581*s,.071,-1.493,.001)],base=hMain,tip=hTip,n=13,h=23,F=(s*.28,-1,.16),shine=.327)
        lock([(.885*s,-.089,.568,.069),(1.117*s,-.174,.551,.123,.104),
          (1.218*s,-.268,.091,.143,.121),(1.144*s,-.281,-.311,.121,.092),
          (1.106*s,-.209,-.697,.091,.086),(1.168*s,-.161,-1.009,.061,.041),
          (1.025*s,-.146,-1.19,.001)],base=mix(hMain,hTip,.3),tip=mix(hMain,hShade,.45),n=11,h=22,shine=.281)
        lock([(1.168*s,-.178,.539,.006), (1.33*s,-.267,.236,.052,.04), (1.342*s,-.29,-.121,.032,.039),
             (1.344*s,-.274,-.487,.023), (1.343*s,-.27,-.711,.001)],base=light(hTip,.23),tip=hTip,n=8,h=12)
        lock([(1.371*s,-.074,.322,.036), (1.46*s,-.189,-.277,.071,.068), (1.406*s,-.144,-.701,.063,.047),
             (1.526*s,-.08,-1.001,.046,.039), (1.727*s,-.105,-1.064,.001)],base=mix(hShade,hMain,.47),tip=hMain,n=8,h=16)
        part('Ear'+side(s),(.936*s,-.35,.657))
        bow((.989*s,-.607,.779),.53,'272336',(-.05,-.621*s,.313*s),'ffba39')
        stud((.943*s,-.728,.835),.097,'ffd979',spin=.118*s,tilt=.412*s)
        part()
        # Small gilt diamond pins
        stud((.812*s,-.779,.288),.126,GOLD,ar=.836,spin=.273*s,tilt=.396*s)
        stud((.722*s,-.854,.406),.062,IVORY,ar=.836,spin=.273*s,tilt=.396*s)
        # narrow oval metal frames
        def frame(u,t):
            a=u*tau
            q=t*tau
            x=.362+.302*cos(a)
            z=-.153+.271*sin(a)
            depth=-.966+.357*x*x
            thick=.013+.0065*sin(a)
            return (s*(x+thick*cos(q)*cos(a)),depth+thick*sin(q),z+thick*cos(q)*sin(a)),mix('5e3853','332435',sin(a)+.21)
        grid(frame,36,7,2,True,rev=s==1)
        pin((.661*s,-.828,-.101),.038,.047*s,'2e2032',.025,.34*s)
        bead((.677*s,-.838,-.101),.018,'ffaf66',8,6)
        curve([(.675*s,-.831,-.101,.021),(.768*s,-.708,-.096,.019),(.902*s,-.307,-.038,.017)],INK,8,7,F=(s*.833,-.47,.05),mat=2)
    curve([(-.067,-.966,-.137,.017),(0,-.975,-.117,.016),(.067,-.966,-.137,.017)],'4a3243',n=9,h=8,mat=2)
    part('Sprout',(-.036,-.006,1.116))
    for j in [-1,1]:
        lock([(-.036,-.006,1.079,.033),(.029*j,-.015,1.224,.043),(.181*j,-.054,1.299+.049*j,.04),(.314*j,-.062,1.29+.045*j,.001)],n=8,h=10)
    part()

def rei():
    # Two curved vermilion horns with gilded bases, dangling earrings and loose highlighted locks
    for s in [-1,1]:
        part('Ear'+side(s),(.713*s,-.073,.717))
        curve([(.626*s,-.079,.627,.142),(.793*s,-.108,.931,.233,.208),
           (1.029*s,-.114,1.164,.158,.15),(1.123*s,-.145,1.39,.082,.084),(1.099*s,-.204,1.611,.001,.001)],
           lambda u,t:split(t,'5b1d41','fa394b','aa1735'),n=16,h=22,F=(s*.187,-1,.103),mat=2)
        for j in range(2):
            torus(((.843+j*.073)*s,-.111,.972+j*.084),.221-j*.018,.034-j*.015,GOLD,(pi*.5,s*.786,0),n=22)
        p=(.852*s,-.338,.978)
        bead(p,.067,'ffb138')
        bead((.853*s,-.396,.98),.044,'dd1237')
        part()
        # floating triangular black wings
        for j in range(2):
            y=.082+j*.121
            curve([(.811*s,y,.376-j*.18,.096,.074), (1.126*s,y,.372-j*.171,.139,.083),
              ((1.327-j*.081)*s,y,.511-j*.237,.115,.061),((1.539-j*.091)*s,y,.603-j*.218,.001,.001)],
              lambda u,t:mix('372541','491f54',t),n=11,h=11)
            curve([(.992*s,y-.069,.387-j*.162,.011), (1.173*s,y-.084,.38-j*.165,.027),
             ((1.338-j*.081)*s,y-.065,.495-j*.21,.001)],'ac335f',n=7,h=8)
        # two long tapered pieces in front of ears
        part('Tail'+side(s),(.899*s,-.334,.216))
        lock([(.834*s,-.332,.399,.075),(.965*s,-.287,.079,.161,.132),
              (1.037*s,-.37,-.419,.148,.154),(1.108*s,-.481,-.866,.135,.119),
              (1.021*s,-.569,-1.19,.068,.05), (.943*s,-.544,-1.362,.001)],
              base=hMain,tip='a3345c',n=12,h=21,F=(s*.431,-1,.193),shine=.298)
        lock([(1.038*s,-.397,-.112,.037), (1.086*s,-.379,-.627,.093,.083),
              (1.205*s,-.291,-.974,.065,.044),(1.337*s,-.213,-1.17,.001)],
             base=mix(hMain,hShade),tip='f54769',n=10,h=14,F=(s*.554,-1,.117))
        torus((1.111*s,-.51,-.196),.111,.025,GOLD,(.231,.189*s,.531*s),n=17)
        stud((1.131*s,-.566,-.36),.111,'ffd75a',ar=.82,spin=.17*s,tilt=.347*s)
        bead((1.126*s,-.58,-.496),.049,'ed3149')
        curve([(1.118*s,-.565,-.549,.008),(1.117*s,-.599,-.69,.041),(1.115*s,-.573,-.741,.016)],'f1365c',n=8,h=6,mat=2)
        part()
    # little kanzashi comb
    for j in [-1,1]:
        pin((-.958-.064*j,-.507,.575-.091*j),.371,-.76,'1e1b31',.022,-.841)
        x=-.958-.064*j-.263
        y=-.507+.21
        z=.575-.091*j+.252
        bead((x,y,z),.086,'e42a4c')
        bead((x-.036,y-.046,z+.027),.051,'ffe48b')
    for j in range(5):
        a=j*tau/5
        ball((-.875+.124*sin(a),-.722-.067*sin(a),.425+.124*cos(a)),(.085,.062,.1),'e22b53',rot=(0,a,-.57),n=11,h=7,mat=2)
    bead((-.863,-.79,.425),.086,'ffc242')
    bead((-.837,-.852,.449),.043,'fff1cb')
    part('Sprout',(-.018,.123,1.022))
    lock([(-.057,.196,1.013,.071),(-.376,.149,1.222,.073),(-.514,.116,1.11,.056),(-.54,.114,.884,.001)],n=11,h=13)
    part()

# Mika is sewn in large panels rather than individual pointed strands.
scarlet='fa2440'
lining='ffe1b7'
honey='ffd168'
mask_rotation=Euler((-.22,-.27,.45))
mask_pivot=V((.756,-.795,.765))

def mika_cap():
    # Unroll the fringe from the crown. Each panel has an indented welt on
    # either side and curls under slightly at its blunt lower edge.
    bounds=[-pi,-2.16,-1.28,-.85,-.564,-.356,.203,.455,.78,1.26,2.1,pi]
    for j,(a,b) in enumerate(zip(bounds,bounds[1:])):
        def surface(u,t):
            f=.5-.5*cos(u*pi)
            a0=a+(b-a)*f
            angle=a0+.075*sin(t*pi)*cos(a0)
            q=abs(a0)
            cut=clamp((q-.49)/.29)
            cap=.151+.012*cos((a0+.05)*7.2)-cut*.075
            n=clamp((q-.714)/.555)
            edge=cap*(1-n*n*(3-2*n))-(.82+.14*cos(a0*2))*n*n*(3-2*n)
            # Round the felt's folded edge over a thin darker inner layer.
            fold=clamp(1-t/.16)
            seam=clamp(1-min(f,1-f)*19)
            edge+=.038*seam**2+.047*fold**2
            latitude=(edge-.18)/1.07
            theta=latitude+(pi*.5-latitude)*max(0,(t-.054)/.946)
            theta-=.068*n*(1-t)
            radius=cos(theta)*(1-.132*fold**3-.01*seam**2)
            z=.18+1.064*sin(theta)
            x=1.135*radius*sin(angle)
            y=.062-1.071*radius*cos(angle)
            shade=split(t,'27192e','37263c','493247')
            # A soft band across the fringe catches light like brushed velvet.
            shine=max(0,cos((t-.404-.058*sin(angle*2.7))*pi))**47
            shade=mix(shade,'815578',(.31+.09*(j%3))*shine)
            shade=mix(shade,'180f22',max(.65*seam,.75*fold))
            return (x,y,z),shade
        grid(surface,12,23,1,False)
        if j in (1,2,4,8,10):
            # Two-thread seam. The shorter stitches taper at the crown.
            def thread(t):
                x,y,z=surface(.055,t)[0]
                return x*1.004,(y-.062)*1.004+.062,z+.004
            curve([(*thread(.175+k*.806/16),.006) for k in range(17)],'251a30',5,23)
            for k in range(11):
                t=.199+k*.062
                curve([(*thread(t+l*.014),.0069) for l in range(3)],'77566b',5,2)
    for s in [-1,1]:
        # Felt sideburns sit away from the face so brows remain readable.
        curve([(.672*s,-.473,.73,.021,.011),(.825*s,-.592,.376,.178,.111),
               (.866*s,-.595,-.029,.184,.128),(.856*s,-.583,-.392,.166,.113),
               (.788*s,-.558,-.702,.117,.086),(.679*s,-.593,-.916,.061,.042),
               (.589*s,-.626,-1.031,.001,.001)],
              lambda u,t:split(t,hMain,'442038',hTip),16,24,(.5*s,-1,.21),hair=True)
        curve([(.654*s,-.554,.643,.063,.022),(.801*s,-.678,.352,.16,.098),
               (.941*s,-.625,.094,.134,.072),(1.095*s,-.507,.005,.066,.059),
               (1.24*s,-.423,.059,.001,.001)],
              lambda u,t:split(t,hMain,'302138','8f2049'),12,18,(.46*s,-1,.28),hair=True)

def mika_tails():
    for s in [-1,1]:
        part('Tail'+side(s),(.947*s,.121,.515))
        # One stuffed crescent per side. Terminate behind the elbow so the
        # hand can point, salute and come back to rest without snagging.
        def fabric(u,t):
            col=mix('22172e',hMain,.82*sin(pi*t))
            col=mix(col,hTip,clamp((t-.44)/.49)**1.34)
            return mix(col,hShade,.43*clamp(1-cos(u*tau))+.08*sin(4*tau*u))
        p=[(.83*s,.195,.623,.001,.001),(.989*s,.195,.477,.244,.228),
           (1.121*s,.243,.107,.319,.288),(1.166*s,.315,-.344,.351,.32),
           (1.225*s,.401,-.813,.388,.358),(1.37*s,.496,-1.243,.415,.38),
           (1.621*s,.594,-1.563,.325,.302),(1.839*s,.614,-1.7,.186,.188),
           (1.921*s,.6,-1.737,.084,.093),(1.944*s,.594,-1.744,.001,.001)]
        skin,_=curve(p,fabric,22,36,F=(s*.15,-1,.05))
        for sign in (-1,1):
            # Keep each seam on a sampled meridian of the curved surface.
            meridian=sign*3/22
            curve([(*skin(meridian,j/36),.0075) for j in range(4,34)],
                  lambda u,t:mix('4b334e','d85971',clamp((t-.46)*2)),6,29)
            for k in range(6):
                t=.586+k*.049
                curve([(*skin(meridian,t+j*.009),.0105) for j in range(3)],'ed8695',5,3)
        part('Ear'+side(s),(s*.987,-.105,.52))
        # A pair of forked ribbon loops, stitched with floating gold threads.
        for j in [-1,1]:
            q=[(.964,-.246,.544,.074,.042),(1.141,-.285,.572+j*.112,.167,.089),
               (1.313,-.298,.593+j*.251,.139,.063),(1.444,-.239,.615+j*.309,.053,.032),
               (1.519,-.198,.596+j*.341,.001,.001)]
            ribbon,_=curve([(s*x,y,z,w,d) for x,y,z,w,d in q],
                           lambda u,t:split(t,'a40b32',scarlet,'e4153e'),12,16,mat=2)
            curve([(*ribbon(.083*s*j,t/16),.012) for t in range(4,14)],honey,6,9,mat=3)
            curve([(*ribbon(-.092*s*j,t/16),.014*(1-t/15)) for t in range(3,13)],'830f31',6,9)
        ball((s*1.042,-.303,.568),(.143,.126,.132),scarlet,n=13,h=10,mat=2)
        for k in range(5):
            a=k*tau/5
            ball((s*1.051+.068*sin(a),-.418,.573+.068*cos(a)),
                 (.04,.03,.059),lining,(0,a,0),n=8,h=6)
        bead((s*1.051,-.447,.573),.045,honey)
        part()

def mika_mask():
    # Shape the mask facing out so an identity rotation is the worn pose.
    # In the native file it is pinned at an angle on her right temple.
    part('FoxMask',(0,0,0))
    ink='28162b'
    porcelain='fffaf0'
    vermilion='eb193b'
    for s in [-1,1]:
        curve([(.136*s,.006,.136,.096,.067),(.254*s,.0,.22,.143,.082),
               (.336*s,.009,.351,.088,.062),(.376*s,.027,.497,.031,.029),
               (.389*s,.038,.527,.001,.001)],porcelain if s<0 else vermilion,14,18)
        curve([(.217*s,-.07,.197,.016,.008),(.272*s,-.072,.272,.059,.017),
               (.337*s,-.04,.39,.027,.014),(.365*s,-.025,.458,.001,.001)],
               vermilion if s<0 else '561035',11,13)
    # A diamond-shaped lacquer shell. Red paint wraps one temple, leaving
    # a white bridge, muzzle and cheek. The eyes and whiskers sit on top.
    def width(t):
        return .392*max(.0001,sin(t*pi))**.61*(.74+.44*t)
    def depth(t):
        return .161*max(.0001,sin(t*pi))**.55
    def shell(u,t):
        # Follow the paint line with two closely spaced columns instead
        # of letting linear vertex interpolation leave a sawtooth edge.
        z=-.353+t*.684
        edge=asin(.9999*clamp((.091-.101*sin(z*9))/width(t)))
        k=round(58*u)
        if k<21:
            angle=edge+.01+(pi-2*edge-.02)*k/20
            color=vermilion
        else:
            angle=pi-edge+.01+(pi+2*edge-.02)*(k-21)/36
            color=porcelain
        return (sin(angle)*width(t),-cos(angle)*depth(t),z),color
    grid(shell,58,33)
    def front(x,z):
        t=(z+.353)/.684
        return -depth(t)*sqrt(max(0,1-(x/width(t))**2))
    def line(points,col,n=10):
        curve([(x,front(x,z)-.003,z,r,r*.49) for x,z,r in points],col,8,n)
    for s in [-1,1]:
        line([(s*x,z,r) for x,z,r in [(.071,-.059,.002),(.115,-.009,.019),
                        (.188,.01,.031),(.265,.023,.022),(.327,.07,.001)]],ink,14)
        line([(s*.144,.097,.001),(s*.201,.136,.015),(s*.257,.148,.002)],
             vermilion if s<0 else honey)
        for j in range(2):
            line([(s*.182,-.104-j*.069,.001),(s*.249,-.081-j*.063,.016),
                  (s*(.312-j*.023),-.048-j*.053,.001)],vermilion if s<0 else porcelain)
        line([(0,-.249,.011),(s*.049,-.27,.009),(s*.087,-.247,.001)],ink)
    curve([(0,-.134,-.198,.001,.001),(0,-.14,-.207,.052,.026),
           (0,-.134,-.225,.046,.023),(0,-.125,-.255,.002,.001)],ink,12,10)
    stud((0,-.143,.161),.06,honey,ar=.78,mat=3)
    bead((0,-.161,.161),.015,'fff4d2',8,6)
    M.pivot=mask_pivot
    rot=mask_rotation.to_matrix()
    M.v=[rot@v for v in M.v]
    # Keep the bell under the mask hierarchy, with its own pivot at the loop.
    hanger=V((0,-.041,-.316))
    part('FoxBell',hanger)
    torus((0,-.042,-.364),.05,.011,honey,n=14)
    p=V((0,-.061,-.492))
    bead(p,.114,'ffb226',18,12)
    torus(p,.114,.011,honey,rot=(pi*.5,.16,0),n=20)
    ball(p+V((.001,-.105,-.043)),(.019,.011,.02),ink,n=9,h=6)
    curve([(.001+p.x,p.y-.101,p.z-.043,.007),(.001+p.x,p.y-.083,p.z-.08,.008),
           (.001+p.x,p.y-.061,p.z-.098,.003)],ink,6,6)
    M.pivot=mask_pivot+rot@hanger
    M.v=[rot@v for v in M.v]
    part()

def mika():
    mika_cap()
    mika_tails()
    mika_mask()

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    draws=[save(i) for i in (map(int,args) if args else range(len(names)))]
    if not args:
        for workspace in bpy.data.screens:
            for area in workspace.areas:
                if area.type=='VIEW_3D':
                    space=area.spaces.active
                    space.region_3d.view_rotation=Euler((pi*.5,0,0)).to_quaternion()
                    space.region_3d.view_distance=10.6
                    space.region_3d.view_perspective='ORTHO'
                    space.shading.color_type='VERTEX'
                    space.overlay.show_overlays=False
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(art/'heads.blend'),compress=True)
