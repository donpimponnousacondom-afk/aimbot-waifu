"""AIMPOP | the atelier
Run: blender -b --factory-startup --python aimpop/art/outfits.py
The six rigged little outfits use the same local axis layout. Every panel,
ruffle, stitch, charm and shoe is a parametric 3D surface. Colours and
ambient tints are vertex painted for a single draw per fabric part.
"""
import bpy
import os, sys
from pathlib import Path
from math import *
from mathutils import Vector as V, Euler, Matrix
from mathutils.bvhtree import BVHTree
from functools import lru_cache

here=Path(__file__).resolve().parent
models=here.parent/'public'/'models'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene

def make_mat(name,rough,metal):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=rough
    shader.inputs['Metallic'].default_value=metal
    c=mat.node_tree.nodes.new('ShaderNodeVertexColor')
    c.layer_name='Pigment'
    c.location=(-480,50)
    mat.node_tree.links.new(c.outputs['Color'],shader.inputs['Base Color'])
    return mat

fabric=make_mat('Atelier • fabrics', .66,.0)
metal=make_mat('Atelier • metal',.28,.44)
@lru_cache(None)
def rgb(h):
    if isinstance(h,tuple):return h
    return tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4])
def tint(c,w):return tuple(min(1,a*w) for a in rgb(c))
def mix(a,b,x):return tuple(i+(j-i)*x for i,j in zip(rgb(a),rgb(b)))
def shape(v,k=1):return copysign(abs(v)**k,v)
def rot(rx=0,ry=0,rz=0):
    return Euler((rx,ry,rz)).to_matrix()
identity=Matrix.Identity(3)
gold='ffc859'
butter='fff3bc'
skin='ffe0ca'
rose='ff9d8b'
cream='fff4e8'
pearl='fffaff'
black='19192a'
ink='292b43'
inklight='41455f'
steel='b2c5e1'
class Part:
    def __init__(self,name,loc=(0,0,0),parent=None):
        self.vertices=[]; self.faces=[]; self.colors=[]; self.surfaces=[]
        self.obj=bpy.data.objects.new(name, bpy.data.meshes.new(name))
        collection.objects.link(self.obj)
        if parent:self.obj.parent=parent.obj
        self.obj.location=loc
        parts.append(self)
    def finish(self):
        mesh=self.obj.data
        mesh.from_pydata(self.vertices,[],self.faces)
        mesh.materials.append(fabric)
        if any(self.surfaces):mesh.materials.append(metal)
        mesh.polygons.foreach_set('use_smooth',[True]*len(self.faces))
        mesh.polygons.foreach_set('material_index',self.surfaces)
        mesh.update()
        # Bake local contact colour into the cloth itself. Each moving limb
        # only occludes its own surface, avoiding shadows stuck to the torso.
        tree=BVHTree.FromPolygons(self.vertices,self.faces)
        n=20
        dirs=[(tau*i*.61803398875,sqrt((i+.5)/n)) for i in range(n)]
        rays=[V((cos(t)*r,sin(t)*r,sqrt(1-r*r))) for t,r in dirs]
        ao=[]
        for v in mesh.vertices:
            normal=v.normal
            q=V((0,0,1)).rotation_difference(normal)
            start=v.co+normal*.002
            shadow=0
            for ray in rays:
                d=tree.ray_cast(start,q@ray,.17)[3]
                if d is not None:shadow+=1-d/.17
            ao.append(1-.7*(shadow/n)**.83)
        weights=[5.]*len(ao)
        smoothed=[5*x for x in ao]
        for edge in mesh.edges:
            u,v=edge.vertices
            smoothed[u]+=ao[v];smoothed[v]+=ao[u]
            weights[u]+=1;weights[v]+=1
        for v,a in enumerate(smoothed):
            ao=a/weights[v]
            for k in range(3):self.colors[4*v+k]*=pow(ao,(1.02,1.10,.86)[k])
        attr=mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
        attr.data.foreach_set('color',self.colors)
        mesh.update()
    def grid(self,rings,c,hardware=False,closed=True,caps=False,reverse=False,loop=False):
        start=len(self.vertices)
        n=len(rings[0]); nring=len(rings)
        for i,row in enumerate(rings):
            for j,pos in enumerate(row):
                self.vertices.append(pos)
                color=c(i,j) if callable(c) else c
                self.colors.extend((*rgb(color),1))
        def face(ids):
            self.faces.append(ids[::-1] if reverse else ids)
            self.surfaces.append(int(hardware))
        for i in range(nring if loop else nring-1):
            a=start+i*n
            b=start+((i+1)%nring)*n
            for j in range(n if closed else n-1):
                k=(j+1)%n
                face([a+j,a+k,b+k,b+j])
        if caps:
            face(list(range(start+n-1,start-1,-1)))
            face(list(range(start+(nring-1)*n,start+n*nring)))
    def rings(self,xyz,profile,c,n=18,m=identity,power=1,fn=None,hardware=False,shade=True,caps=True):
        # Profile entries [z,radiusX, radiusY, offsetY, offsetX, brightness]
        o=V(xyz)
        arr=[];sh=[]
        for i,row in enumerate(profile):
            z,rx=row[:2];ry=row[2] if len(row)>2 else rx
            y=row[3] if len(row)>3 else 0
            x=row[4] if len(row)>4 else 0
            sh.append(row[5] if len(row)>5 else 1)
            ring=[]
            for j in range(n):
                t=tau*j/n
                p=V((x+shape(sin(t),power)*rx,y-shape(cos(t),power)*ry,z))
                if fn:p=fn(p,t,i)
                ring.append(o+m@p)
            arr.append(ring)
        def local(i,j):
            color=c(i,j) if callable(c) else c
            b=sh[i]
            if shade:b*=.79+.21*sin(pi*(.01+.84*i/(len(profile)-1)))
            return tint(color,b)
        self.grid(arr,local,hardware,caps=caps)
    def orb(self,xyz,r,c,n=12,h=8,m=identity,power=1,hardware=False):
        x,y,z=r if isinstance(r,tuple) else (r,r,r)
        rows=[]
        for i in range(h+1):
            a=(i/h-.5)*(pi-.14)
            k=shape(cos(a),power)
            rows.append((z*shape(sin(a),power),x*k,y*k))
        self.rings(xyz,rows,c,n,m,power=power,hardware=hardware)
    def tube(self,pts,r,c,n=7,hardware=False,loop=False):
        pts=[V(a) for a in pts]
        arr=[]
        for i,p in enumerate(pts):
            q=(pts[(i+1)%len(pts)] if loop or i+1<len(pts) else p)-(pts[i-1] if loop or i else p)
            q.normalize()
            if i==0: u=q.orthogonal().normalized()
            u=(u-q*q.dot(u)).normalized()
            v=q.cross(u)
            w=r[i] if isinstance(r,list) else r
            arr.append([p+w*(u*cos(tau*j/n)+v*sin(tau*j/n)) for j in range(n)])
        self.grid(arr,c,hardware,caps=not loop,loop=loop)
    def piping(self,xyz,rx,ry,r,c,n=20,pleats=0,twist=0,hardware=False):
        x,y,z=xyz
        pts=[]
        for j in range(n):
            t=tau*j/n
            k=1+twist*cos(t*pleats)
            pts.append((x+sin(t)*rx*k,y-cos(t)*ry*k,z))
        self.tube(pts,r,c,5,hardware=hardware,loop=True)
    def bell(self,xyz,r=.1):
        x,y,z=xyz
        self.orb(xyz,r,gold,16,10,hardware=True)
        self.piping((x,y,z+.004),r,r,r*.084,'ffdc7f',hardware=True)
        for side in (-1,1):
            self.orb((x+side*r*.28,y-r*.862,z-r*.34),r*.132,'71402c',8,5)
        self.tube([(x-r*.28,y-r*.85,z-r*.34),(x,y-r*.939,z-r*.34),(x+r*.28,y-r*.85,z-r*.34)],.005,'71402c',5)
        self.orb((x-.3*r,y-.81*r,z+.49*r),r*.118,pearl,6,5)
    def star(self,xyz,r,c=gold,tips=5):
        pts=[]
        for j in range(tips*2):
            a=-tau*j/(tips*2)
            d=r*(1 if not j%2 else (.42 if tips==5 else .34))
            pts.append((sin(a)*d,cos(a)*d))
        self.grid([[V(xyz)+V((x*s,y*r,z*s)) for x,z in pts] for s,y in [(.96,.1),(1,0),(.86,-.18),(.05,-.36)]],c,True,caps=True)
    def bow(self,xyz,r,c,tail=True,knot=None):
        x,y,z=xyz
        for s in (-1,1):
            def squeeze(v,t,i):
                v.z*=1+.38*s*v.x/(r*.52)
                return v
            if tail:
                self.orb((x+s*r*.36,y+.022,z-r*.53),(r*.22,r*.095,r*.59),c,9,6,rot(-.22,-s*.62),.56)
            rows=[]
            for i in range(9):
                a=(i/8-.5)*(pi-.16)
                k=shape(cos(a),.62)
                rows.append((r*.36*shape(sin(a),.7),r*.51*k,r*.189*k, (1-abs(sin(a)))*r*.04))
            self.rings((x+s*r*.5,y+.025,z+r*.09),rows,c,12,rot(0,-s*.19,-s*.11),power=.63,fn=squeeze)
            self.tube([(x+s*r*j,y-r*k,z+r*l) for j,k,l in [(.16,.116,0),(.34,.122,.056),(.65,.069,.10)]],[.003,r*.045,.003],tint(c,.60),5)
        self.orb((x,y-r*.047,z),(r*.23,r*.201,r*.231),knot or c,10,7,power=.73,hardware=knot==gold)
    def heart(self,xyz,r,c):
        rows=[(-.83,.08,.04),(-.39,.59,.22),(.11,.97,.32),(.47,.94,.33),(.71,.74,.24),(.72,.36,.15),(.56,.12,.04)]
        def fold(p,t,i):
            p.z-=r*max(0,(i-2)/4)*.50*max(0,1-sqrt(abs(sin(t))))
            return p
        self.rings(xyz,[[a*r for a in row] for row in rows],c,16,fn=fold)
    def puff(self,xyz,rows,c,depth=.055,repeats=8):
        def fn(p,t,i):
            k=1+cos(repeats*t)*depth*(1-i/len(rows))
            return V((p.x*k,p.y*k,p.z+(k-1)*.063))
        self.rings(xyz,rows,c,repeats*4,fn=fn)
    def lace(self,xyz,r,c=pearl,n=12,h=.115):
        def fn(p,t,i):
            k=cos(n*t)*(1-i/4)
            return V((p.x*(1+k*.095),p.y*(1+k*.095),p.z-k*h*.15))
        self.rings(xyz,[(-h,.95*r),(-h*.91,r),(-h*.71,r*.95),(0,r*.69),(.013,r*.56)],c,n*4,fn=fn)

def glove(hand,s,f):
    """Negative Z runs along the fingers, negative Y faces the palm.
    Each moving crease has interlocking round ends centred on its pivot."""
    # L is camera-left, the character's right arm. With fingers down and
    # palm facing the camera, its thumb is at negative X. s points pinkyward.
    s=-s
    liner=(ink,cream,skin,ink,plum,skin)[i]
    tip=(skin,cream,skin,skin,plum,skin)[i]
    trim=(hot,ice,raspberry,mint,gold,scarlet)[i]
    bare=i in (0,2,3,5)
    pad_color=mix(tip,rose,.31) if bare else mix(tip,trim,.08)
    cuff=i in (0,3)
    def palm(p,t,k):
        # The little finger starts lower on the outside of the palm.
        p.z+=max(0,s*p.x)*.18*max(0,1-k*.19)
        p.y-=.011*(p.x/.152)**2
        return p
    hand.rings((0,0,0),[
        (-.236,.115,.031,0),(-.222,.143,.055,-.002),(-.197,.153,.069,-.003),
        (-.153,.154,.084,-.004),(-.109,.147,.089,-.002),(-.064,.132,.086),
        (-.027,.111,.079),(.015,.102,.076),(.053,.081,.060),(.073,.038,.033)
    ],liner,16,power=.74,fn=palm)
    # Opposable thumb. A broad, soft thenar pad stays with the palm and
    # covers the hinge at all angles, including when the thumb folds in.
    hand.orb((-s*.074,-.039,-.115),(.081,.068,.094),liner,12,8,rot(-.27,s*.29))
    thumb=Part('Thumb'+f,(-s*.081,-.037,-.091),hand)
    thumb.rings((0,0,0),[
        (-.169,.007,.008,-.064,-s*.119),
        (-.166,.021,.022,-.063,-s*.120),
        (-.155,.034,.034,-.062,-s*.122),
        (-.137,.045,.043,-.060,-s*.121),
        (-.112,.050,.045,-.055,-s*.116),
        (-.090,.051,.046,-.050,-s*.107),
        (-.068,.060,.050,-.041,-s*.093),
        (-.043,.069,.055,-.031,-s*.070),
        (-.016,.078,.062,-.017,-s*.043),
        (.006,.076,.064,-.006,-s*.022),
        (.030,.058,.048,.003,-s*.007),
        (.055,.030,.023,.005,0),
        (.061,.010,.008,.005,0)
    ],lambda j,k:liner if cuff and j>=7 else mix(tip,pad_color,max(0,1-j*.19)),12,power=.91)
    if cuff:
        thumb.rings((0,0,0),[
            (-.079,.054,.047,-.044,-s*.100),
            (-.073,.065,.054,-.043,-s*.098),
            (-.062,.070,.057,-.039,-s*.090),
            (-.025,.081,.066,-.025,-s*.055),
            (.008,.080,.069,-.004,-s*.022),
            (.03,.063,.054,.003,-s*.007),
            (.064,.010,.009,.005,0)
        ],lambda j,k:trim if j<=1 else liner,12,power=.91)
    if bare and i!=5:
        thumb.orb((-s*.127,-.021,-.131),(.022,.007,.024), 'ffccb9',9,5,rot(-.19,-s*.05,s*.24),.83)

    # Index has an independent base hinge for pointing. The remaining
    # fingers share a metacarpal control but curl separately at each PIP.
    index=Part('Index'+f,(-s*.105,-.004,-.204),hand)
    group=Part('Fingers'+f,(0,-.004,-.204),hand)
    for k,name in enumerate(('Index','Middle','Ring','Pinky')):
        root=group if k else index
        x=s*(0,-.035,.037,.103)[k]
        z=(0,-.005,.002,.017)[k]
        r=(.038,.039,.037,.032)[k]
        length=(.174,.187,.170,.138)[k]
        a=length*.475
        b=length-a
        # A slight cascade of lengths and a relaxed fan from the knuckles.
        dx=s*(-.012,-.003,.009,.023)[k]
        jx=dx*.49
        root.rings((x,0,z),[
            (-a-r*.67,r*.42,r*.46,-.007,jx),
            (-a-r*.40,r*.81,r*.88,-.006,jx),
            (-a,r*.93,r*1.04,-.005,jx),
            (-a*.58,r*.99,r*1.09,-.002,jx*.52),
            (-a*.21,r*1.05,r*1.18,0,0),
            (0,r*1.06,r*1.22,0,0),
            (.021,r*.94,r*1.07,0,0),
            (.044,r*.52,r*.61,0,0)
        ],lambda j,n:liner if cuff and j>=5 else tip,10,power=.89,shade=False)
        if cuff:
            root.rings((x,0,z),[
                (-.032,r*1.018,r*1.13,-.001,jx*.29),
                (-.029,r*1.10,r*1.23,-.001,jx*.25),
                (-.019,r*1.14,r*1.29,-.001,jx*.13),
                (.002,r*1.18,r*1.35,0,0),
                (.026,r*.92,r*1.19,0,0),
                (.044,r*.45,r*.69,0,0)
            ],lambda j,k:inklight if j<=1 else liner,10,power=.85)
        distal=Part(name+'Tip'+f,(x+jx,-.005,z-a),root)
        distal.rings((0,0,0),[
            (-b,r*.17,r*.20,-.010,jx),
            (-b*.976,r*.40,r*.48,-.009,jx),
            (-b*.88,r*.69,r*.79,-.008,jx),
            (-b*.73,r*.84,r*.99,-.007,jx*.91),
            (-b*.52,r*.88,r*1.04,-.005,jx*.70),
            (-b*.28,r*.89,r*.98,-.002,jx*.38),
            (0,r*.93,r*1.04,0,0),
            (r*.48,r*.83,r*.89,0,0),
            (r*.78,r*.53,r*.61,0,0),
            (r*.93,r*.19,r*.24,0,0)
        ],lambda j,n:mix(tip,pad_color,max(0,1-j*.16)),10,power=.93,shade=False)
        if bare and i!=5:
            # Tiny peach nail beds on the dorsal surface only.
            distal.orb((jx*.83,r*.83-.001,-b*.632),(r*.56,r*.166,b*.248),
                       'ffd0c0',8,5,rot(-.225,-dx*2),.8)
    if cuff or i in (1,4):
        hand.piping((0,-.008,-.149),.160,.092,.007,trim,24)
        hand.star((0,.091,-.100),.037,gold,4)
    elif i==2:
        hand.piping((0,0,-.038),.121,.089,.009,pink,16)

def arm(s):
    f='L' if s<0 else 'R'
    a=Part('Upper'+f,(s*.45,-.02,.8))
    b=Part('Lower'+f,(0,0,-.52),a)
    hand=Part('Hand'+f,(0,0,-.52),b)
    if i==0:
        a.rings((0,0,0),[(-.625,.078),(-.56,.156),(-.51,.18),(-.465,.164),(-.43,.189),(-.35,.186),(-.16,.19),(-.04,.201),(.06,.172),(.13,.109),(.15,.034)],ink,16)
        a.rings((0,0,0),[(-.359,.184),(-.35,.192),(-.282,.195),(-.269,.188)],hot,16)
        a.rings((0,0,0),[(-.257,.185),(-.25,.194),(-.226,.195),(-.222,.187)],cream,16)
        a.orb((0,-.192,-.068),(.098,.014,.091),hot,11,6,power=.68)
        a.star((0,-.206,-.070),.069,cream,4)
        b.rings((0,0,0),[(-.467,.102),(-.41,.169),(-.37,.19),(-.32,.194),(-.29,.182),(-.261,.199),(-.18,.18),(-.093,.165),(-.06,.182),(.022,.174),(.106,.105),(.115,.033)],ink,16)
        b.rings((0,0,0),[(-.535,.114),(-.525,.148),(-.445,.148),(-.423,.165),(-.4,.15)],hot)
        b.piping((0,0,-.505),.148,.148,.014,cream)
        b.piping((0,0,-.39),.179,.179,.012,black)
    elif i==1:
        a.orb((0,0,-.28),(.145,.145,.372),skin)
        a.puff((0,0,0),[(-.238,.119),(-.184,.195),(-.078,.234),(.025,.229),(.114,.162),(.151,.073),(.16,.019)],'333775',.088)
        a.lace((0,0,-.193),.185,n=9,h=.102)
        a.piping((0,0,-.207),.166,.166,.022,ice)
        b.rings((0,0,0),[(-.46,.133),(-.388,.16),(-.331,.178),(-.12,.151),(0,.148),(.104,.102),(.135,.04)],navy)
        b.lace((0,0,-.365),.217,n=10,h=.138)
        b.piping((0,0,-.369),.165,.165,.025,ice)
        b.piping((0,0,-.322),.179,.179,.008,gold,hardware=True)
        b.bow((0,-.198,-.352),.111,'407acf',False,gold)
        hand.rings((0,0,0),[(-.046,.12,.099),(-.031,.126,.103),(.047,.122,.102),(.071,.104,.09)],pearl,14)
    elif i==2:
        a.puff((0,0,0),[(-.651,.055),(-.578,.161),(-.491,.205),(-.409,.189),(-.313,.218),(-.08,.219),(.052,.198),(.112,.131),(.156,.026)],pink,.038)
        a.heart((0,-.214,-.18),.102,pearl)
        b.puff((0,0,0),[(-.463,.142),(-.421,.183),(-.373,.218),(-.301,.21),(-.26,.196),(-.189,.216),(-.084,.2),(-.036,.19),(.018,.19),(.076,.171),(.146,.046)],pink,.052)
        b.puff((0,0,-.458),[(-.094,.147),(-.067,.181),(.039,.185),(.068,.165)],cream,.029,11)
        b.piping((0,0,-.466),.181,.181,.012,raspberry)
    elif i==3:
        a.orb((0,0,-.28),(.131,.131,.36),skin)
        a.rings((0,0,0),[(-.318,.153),(-.286,.169),(-.185,.202),(-.043,.191),(.08,.171),(.143,.094),(.16,.027)],pearl)
        a.rings((0,0,0),[(-.33,.151),(-.32,.179),(-.246,.188),(-.243,.169)],ink)
        a.piping((0,0,-.279),.184,.184,.011,mint)
        b.rings((0,0,0),[(-.475,.12),(-.285,.138),(-.234,.163),(-.193,.151),(-.132,.163),(.025,.153),(.089,.12),(.133,.026)],ink)
        b.rings((0,0,0),[(-.537,.126),(-.518,.164),(-.431,.173),(-.401,.175),(-.38,.139)],pearl)
        b.piping((0,0,-.422),.17,.17,.014,mint)
        b.bow((0,-.17,-.456),.111,ink,False,mint)
    elif i==4:
        a.orb((0,0,-.278),(.135,.135,.355),skin)
        a.rings((0,0,0),[(-.187,.144),(-.152,.18),(-.08,.196),(.02,.177),(.116,.134),(.15,.03)],plum)
        a.piping((0,0,-.149),.18,.18,.015,gold,hardware=True)
        a.piping((0,0,-.172),.16,.16,.013,red)
        b.rings((0,0,0),[(-.42,.221),(-.366,.204),(-.244,.165),(-.142,.149),(-.083,.16),(.011,.154),(.09,.131),(.134,.043)],plum)
        b.rings((0,0,0),[(-.5,.132),(-.514,.221),(-.504,.235),(-.404,.226),(-.369,.196)],red)
        for z,r in [(-.493,.235),(-.41,.224),(-.026,.155)]:
            b.piping((0,0,z),r,r,.01,gold,n=16,hardware=True)
        b.star((0,-.189,-.277),.076,gold,4)
    elif i==5:
        furisode(a,b,hand,s)
    glove(hand,s,f)

def leg(s):
    f='L' if s<0 else 'R'
    k=Part('Leg'+f,(s*.655,-.12,.14))
    shoe=Part('Foot'+f,(0,0,-.483),k)
    if i==5:
        slippers(k,shoe,s)
        return
    stocking=(ink,pearl,pearl,ink,plum)[i]
    k.rings((0,0,0),[(-.5,.111),(-.402,.128),(-.246,.143),(-.171,.163),(-.112,.172),(.011,.182),(.098,.156),(.161,.112),(.184,.052)],stocking,n=14)
    ribbon=(hot,ice,raspberry,mint,gold)[i]
    if i==0:
        k.rings((0,0,0),[(-.296,.14),(-.258,.157),(-.203,.163),(-.18,.153)],cream,n=14)
        k.piping((0,0,-.23),.163,.165,.016,hot,14)
        k.orb((0,-.144,.021),(.126,.046,.132),inklight,12,8,power=.72)
        k.orb((0,-.174,.021),(.113,.023,.102),black,12,8,power=.61)
        k.tube([(-.069,-.195,.021),(0,-.208,.058),(.069,-.195,.021)],.014,hot,n=6)
    elif i in (1,3):
        k.lace((0,0,-.264),.177,pearl,8,.12)
        k.piping((0,0,-.257),.146,.146,.017,ribbon,14)
    elif i==2:
        for j in range(3):k.piping((0,0,-.205-j*.051),.143-j*.005,.143-j*.005,.027,pink if j==1 else cream,14)
    else:
        k.rings((0,0,0),[(-.44,.14),(-.29,.155),(-.136,.178),(-.093,.193),(-.079,.176)],red,n=16)
        k.piping((0,0,-.094),.187,.187,.014,gold,16,hardware=True)
        for side in (-1,1):
            k.tube([(side*.12,-.134,-.102),(side*.054,-.168,-.171),(0,-.172,-.205)],.01,gold,6,hardware=True)
        k.orb((0,-.16,-.222),(.04,.023,.049),gold,8,6,hardware=True)
    outsole=(black,navy,raspberry,black,black)[i]
    top=(cream,'3e499f',pink,ink,plum)[i]
    shoe.rings((0,0,0),[(-.221,.141,.247,-.079),(-.216,.185,.29,-.079),(-.196,.203,.302,-.079),(-.164,.207,.306,-.079),(-.154,.20,.303,-.079)],outsole,16,power=.72)
    shoe.rings((0,0,0),[(-.173,.195,.298,-.079),(-.154,.213,.313,-.078),(-.12,.215,.312,-.078),(-.104,.201,.305,-.078)],(cream,navy,cream,'63677c',red)[i],16,power=.72)
    shoe.rings((0,0,0),[(-.135,.19,.276,-.079),(-.102,.202,.308,-.078),(-.044,.207,.303,-.079),(.015,.194,.276,-.067),(.072,.183,.22,-.03),(.084,.171,.19,-.008),(.123,.153,.175,-.006)],top,16,power=.78)
    # Toe and heel rubber pads read clearly while the feet kick.
    for j in range(3):
        shoe.orb((0,-.089*(j+1),-.218),(.149-j*.011,.029,.012),tint(outsole,1.72),9,5,power=.58)
    shoe.orb((0,.09,-.218),(.143,.084,.013),tint(outsole,1.72),10,5,power=.55)
    if i==0:
        shoe.orb((0,-.253,-.025),(.188,.151,.093),hot,16,8,power=.74)
        shoe.rings((0,0,0),[(.061,.158,.179),(.091,.18,.194),(.143,.172,.181),(.149,.15,.166)],hot,15)
        shoe.orb((0,-.228,.069),(.101,.069,.113),ink,12,7,rot(-.62),.65)
        for j in range(3):
            shoe.tube([(-.115,-.215+j*.026,.057+j*.033),(-.081,-.299+j*.027,.059+j*.036),(0,-.332+j*.019,.071+j*.037),(.081,-.299+j*.027,.059+j*.036),(.115,-.215+j*.026,.057+j*.033)],.013,cream,7)
        shoe.orb((.189*s,-.052,-.007),(.023,.106,.066),ink,9,7)
        shoe.star((0,-.406,-.036),.048,cream,4)
    elif i in (1,3):
        shoe.orb((0,-.094,.088),(.151,.181,.076),stocking,12,7)
        shoe.orb((0,-.125,.102),(.179,.042,.084),top,14,7,power=.7)
        shoe.orb((s*.173,-.126,.091),(.025,.037,.036),gold,8,5,hardware=True)
        if i==1:
            shoe.bow((0,-.371,.026),.137,ice,False,gold)
        else:
            shoe.star((0,-.391,-.04),.064,mint,4)
    elif i==2:
        shoe.orb((0,-.275,-.004),(.187,.143,.138),cream,14,7)
        for side in (-1,1):
            shoe.orb((side*.082,-.286,.129),(.051,.035,.108),cream,9,5,rot(.32,side*.17))
            shoe.orb((side*.083,-.318,.151),(.03,.017,.065),pink,8,5,rot(.32,side*.17))
            shoe.orb((side*.071,-.406,.01),.019,black,7,4)
            shoe.orb((side*.107,-.387,-.024),(.03,.014,.017),pink,7,4)
        shoe.orb((0,-.416,-.011),(.02,.012,.014),raspberry,7,4)
    else:
        shoe.rings((0,0,0),[(.06,.166,.196),(.09,.172,.199),(.149,.165,.176),(.151,.154,.172)],plum,n=15)
        shoe.piping((0,0,.098),.174,.194,.012,gold,n=14,hardware=True)
        shoe.bow((0,-.208,.081),.13,red,False,gold)
        shoe.star((0,-.392,-.064),.068,gold,4)

def skirt(t,c,w,strip=None):
    n=64
    pleat=lambda a: .051*cos(16*a)
    def folds(p,a,k):
        v=pleat(a)*(1-k*.13)
        return V((p.x*(1+v),p.y*(1+v),p.z-v*.221+.081*(sin(a)**2)))
    rows=[(.126,.56,.365),(.119,.618,.431),(.145,.625,.439),(.18,.609,.425),(.289,.519,.378),(.365,.443,.316),(.417,.403,.296)]
    t.rings((0,0,0),rows,c,n,fn=folds)
    if strip:
        t.piping((0,0,.156),.625,.436,.012,strip,n,16,.037)
    t.rings((0,0,0),[(.378,.4,.317),(.396,.427,.316),(.446,.394,.31),(.447,.359,.29)],w,n=24)
def whale_tail():
    # The entire stuffed fluke wags from the seam underneath the back sash.
    # Keep the pivot separate from the hair's animated whale-tail sprout.
    tail=Part('TailR',(.11,.246,.226))
    def plush(path,colors):
        centers=[V(p[:3]) for p in path]
        rows=[]
        for j,(x,y,z,r,w) in enumerate(path):
            direction=(centers[min(j+1,len(path)-1)]-centers[max(0,j-1)]).normalized()
            across=V((0,1,0)).cross(direction).normalized()
            normal=direction.cross(across)
            rows.append([centers[j]+across*(r*cos(k*tau/16))+normal*(w*sin(k*tau/16)) for k in range(16)])
        tail.grid(rows,lambda j,k: tint(colors[j],.84+.16*abs(sin(tau*k/16))),caps=True)
    plush([(-.07,0,.064,.125,.11),(.02,.144,.012,.169,.138),(.193,.292,-.087,.167,.165),
           (.417,.356,-.145,.136,.14),(.607,.374,-.148,.112,.128),(.846,.357,-.09,.104,.12),
           (.989,.322,-.01,.094,.111),(1.095,.281,.039,.061,.084)],
          [navy,navy,'34367d','3d4099','484eb9','5058cd','5560db','5560db'])
    plush([(.847,.354,-.092,.071,.075),(.97,.326,-.008,.114,.117),(1.052,.312,.127,.148,.135),
           (1.107,.3,.265,.133,.119),(1.17,.302,.385,.079,.085),(1.23,.312,.445,.038,.045),
           (1.272,.313,.477,.008,.009)],
          ['5058cd','5560db','5466de','4a88e9','59b7f4','89e9ff','b6faff'])
    plush([(.872,.356,-.067,.071,.058),(.999,.32,-.008,.121,.113),(1.148,.28,-.022,.146,.136),
           (1.313,.236,-.089,.129,.125),(1.467,.213,-.12,.081,.088),(1.57,.204,-.127,.034,.045),
           (1.625,.205,-.119,.007,.008)],
          ['5058cd','5560db','5466de','4a88e9','59b7f4','89e9ff','b6faff'])
    for x,y,z,r in [(1.13,.151,.018,.028),(1.206,.125,-.002,.021),(1.27,.116,-.032,.014)]:
        tail.orb((x,y,z),r,'b9f1ff',8,5)

def apron(t):
    # Pleated petticoat, bib straps and a padded patch on the apron front.
    def hem(p,a,k):
        r=1+.046*cos(16*a)
        return V((p.x*r,p.y*r,p.z+.085*sin(a)**2-.011*cos(16*a)))
    t.rings((0,0,0),[(.086,.582,.393),(.093,.637,.447),(.115,.636,.451),(.153,.603,.433)],pearl,64,fn=hem)
    t.piping((0,0,.416),.418,.331,.038,ice)
    t.bow((0,.365,.458),.302,'b3e4ff',True,pearl)
    t.orb((0,.423,.473),(.063,.036,.068),gold,10,7,hardware=True)
    for s in (-1,1):
        t.orb((s*.244,-.243,.683),(.085,.062,.27),pearl,11,7,rot(.16,s*.322,0))
        for j in range(5):
            t.orb((s*(.258+.029*j),-.281+j*.011,.532+.072*j),(.066,.058,.068),pearl,8,5)
        t.bow((s*.485,-.235,.304),.122,'426ac6',False,gold)
    t.bow((0,-.389,.789),.255,'4279d2',False,ice)
    t.star((0,-.457,.79),.082,gold)
    def scallop(p,a,k):
        rise=cos(a*20)*(.04,.053,.058,.046,.023,0)[k]
        return V((p.x*(1+rise),p.y*(1+rise),p.z+rise*.235-p.x*p.x*.224))
    t.rings((0,-.326,.404),[
        (-.028,.324,.212),(-.012,.394,.257),(.026,.413,.275),(.049,.408,.271),(.082,.356,.226),(.09,.313,.207)
    ],pearl,100,rot(pi/2),power=.83,fn=scallop)
    t.orb((0,-.304,.404),(.371,.156,.238),pearl,28,12,power=.79)
    # Little blue narwhal calf with a golden horn, blush and an upturned tail.
    t.rings((0,-.455,.416),[
        (-.18,.011,.009),(-.176,.038,.019),(-.15,.071,.032),(-.113,.09,.042),
        (-.056,.099,.048),(-.001,.094,.047,0,.005),(.045,.079,.044,0,.013),
        (.081,.059,.038,.005,.021),(.113,.044,.03,.008,.023),(.146,.031,.023,.013,.012),
        (.162,.022,.021,.017,-.008),(.168,.014,.017,.019,-.029)
    ],'498cec',16,rot(0,pi/2))
    t.orb((-.049,-.469,.372),(.102,.034,.048),'aae8ff',16,8)
    for s in (-1,1):
        t.orb((.166+s*.035,-.436,.465),(.025,.025,.064),'4777d9',10,7,rot(0,s*.86))
    t.rings((-.116,-.464,.477),[(0,.031),(.043,.021),(.096,.003)],gold,9,rot(0,-.39),hardware=True)
    t.orb((.013,-.492,.387),(.027,.016,.051),'3954be',11,6,rot(0,-.79))
    t.orb((-.103,-.498,.435),(.018,.012,.02),navy,9,6)
    t.orb((-.108,-.509,.442),.006,pearl,7,4)
    t.orb((-.071,-.502,.406),(.024,.006,.012),'ff9ca7',9,5)
    t.star((.057,-.464,.544),.036,gold,4)

# Mika's festival set. The same flower is an embroidered motif on the cloth
# and a gold-edged enamel clasp on the obi. The radial notch splits each tip.
scarlet='ed1935'; poppy='fa2440'; wine='b4194c'; damson='302338'
thread='ffe1b7'; honey='ffd168'; azure='159cec'

def sakura(part,xyz,r,m=identity,clasp=False,bend=0):
    contour=(.81,.99,.94,.74,.44,.74,.94,.99)
    if clasp:
        rows=[(1,.04,honey),(1,-.07,honey),(.91,-.14,honey),(.84,-.15,cream),
              (.54,-.22,pearl),(.46,-.24,scarlet),(.05,-.27,wine)]
    else:
        rows=[(1,.08,'ffd6ce'),(1,0,cream),(.86,-.067,pearl),(.08,-.09,'ffb7bb')]
    rings=[]
    for scale,y,c in rows:
        ring=[]
        for j in range(5*len(contour)):
            a=-tau*j/(5*len(contour))
            u=scale*contour[j%len(contour)]
            x=sin(a)*u
            ring.append(V(xyz)+m@V((x,y+bend*x*x,cos(a)*u))*r)
        rings.append(ring)
    part.grid(rings,lambda j,k:rows[j][2],caps=True)
    part.orb(V(xyz)+m@V((0,-r*(.27 if clasp else .083),0)),r*.158,honey,8,5,hardware=True)

def furisode(a,b,hand,s):
    # Rounded shoulder and dropped bell sleeve. Keep the cuff on the forearm
    # so the articulated fingers can fold around the rail independently.
    a.rings((0,0,0),[(-.667,.057),(-.641,.123),(-.577,.184),(-.511,.197),
        (-.444,.19),(-.289,.198),(-.156,.207),(-.064,.217),(.004,.209),
        (.081,.177),(.133,.12),(.168,.046)],scarlet,20)
    a.piping((0,0,-.116),.215,.215,.006,'c60b30')
    a.piping((0,0,-.103),.216,.216,.005,'ff5363')
    b.rings((0,0,0),[(-.564,.074),(-.516,.114),(-.378,.131),(-.29,.115)],skin,14)
    # The first rings turn back inside the opening to form a padded lining.
    profile=[(-.304,.128,wine),(-.407,.166,wine),(-.475,.203,'ff9b9f'),
             (-.504,.212,cream),(-.513,.224,cream),(-.507,.238,cream),
             (-.466,.244,cream),(-.459,.251,wine),(-.445,.259,scarlet),
             (-.426,.258,poppy),(-.346,.243,poppy),(-.216,.218,scarlet),
             (-.112,.201,scarlet),(-.064,.189,'ce1138'),(-.033,.195,scarlet),
             (.033,.182,scarlet),(.11,.125,scarlet),(.151,.04,wine)]
    b.rings((0,0,0),[p[:2] for p in profile],lambda j,k:profile[j][2],24)
    b.piping((0,0,-.409),.255,.255,.008,thread,24)
    b.piping((0,0,-.456),.249,.249,.007,wine,24)
    for az,z,r,rad in [(1.00,-.258,.092,.230),(-1.48,-.258,.078,.230),(3.06,-.27,.063,.233)]:
        sakura(b,(s*rad*sin(az),-rad*cos(az),z),r,rot(-.18,0,s*az),bend=r/(rad*2))
    for az,z in [(.41,-.313),(1.54,-.198),(-.93,-.308)]:
        rad=.181-.19*z
        b.orb((s*rad*sin(az),-rad*cos(az),z),(.014,.008,.031),thread,8,4,rot(-.18,s*.49,s*az))
    hand.piping((0,0,-.021),.112,.084,.013,wine,16)
    hand.piping((0,0,-.033),.116,.085,.007,honey,16)

def slippers(k,shoe,s):
    k.rings((0,0,0),[(-.5,.111),(-.402,.128),(-.246,.143),(-.184,.148)],damson,n=14)
    k.rings((0,0,0),[(-.26,.147),(-.22,.16),(-.136,.178),(-.097,.178),
                       (-.054,.182),(.025,.184),(.098,.16),(.155,.116),(.186,.053)],scarlet,16)
    k.piping((0,0,-.204),.165,.165,.016,cream,18)
    k.piping((0,0,-.242),.152,.152,.009,wine,18)
    # A single soft padded foot, with a blanket-stitched oval sole.
    shoe.rings((0,0,0),[(-.221,.116,.184,-.065),(-.214,.161,.237,-.068),
        (-.18,.193,.275,-.073),(-.122,.218,.302,-.081),(-.054,.228,.311,-.083),
        (.016,.225,.301,-.083),(.075,.21,.263,-.063),(.119,.187,.212,-.032),
        (.158,.16,.176,-.008),(.189,.136,.14),(.196,.104,.112)],'382a46',20,power=.91)
    shoe.piping((0,-.067,-.204),.164,.242,.013,'1f172e',24)
    shoe.orb((0,-.067,-.214),(.152,.231,.019),damson,16,6)
    for j in range(14):
        a=tau*j/14
        shoe.tube([(.137*sin(b),-.067-.213*cos(b),-.223) for b in (a-.097,a+.097)],.006,'b3657d',5)
    shoe.piping((0,-.004,.168),.161,.171,.02,scarlet,20)
    shoe.piping((0,-.003,.184),.153,.155,.01,thread,20)
    shoe.bow((0,-.266,.11),.127,scarlet,False,honey)
    shoe.orb((0,-.298,.108),.031,honey,10,6,hardware=True)
    sakura(shoe,(s*.117,-.364,-.037),.067,rot(.073,0,s*.619),bend=.20)

def kimono(t):
    # An underskirt peeks out where the padded lap curves over the knees.
    def drape(p,a,j):
        v=.023*cos(9*a+.28)*(1-j*.058)
        return V((p.x*(1+v),p.y*(1+v),p.z+.117*sin(a)**2-.48*v))
    panels=[(.10,.59,.395,damson),(.094,.66,.446,damson),(.101,.691,.456,damson),
            (.119,.698,.462,damson),(.128,.688,.456,cream),(.153,.677,.449,cream),
            (.156,.686,.456,wine),(.171,.693,.46,scarlet),(.19,.686,.455,scarlet),
            (.262,.61,.422,poppy),(.304,.539,.387,scarlet),(.356,.46,.344,scarlet),
            (.412,.417,.311,wine)]
    t.rings((0,0,0),[row[:3] for row in panels],lambda j,k:panels[j][3],54,fn=drape)
    # Red crossover with an ivory inner collar. The left lapel rides over
    # the right, and both disappear under the sash.
    t.orb((0,.024,.868),(.327,.30,.109),scarlet,20,8)
    for s in (-1,1):
        path=[(s*.24,.021,.906),(s*.23,-.131,.91),(s*.202,-.218,.878),
              (s*.109,-.309,.815),(0,-.339,.736),(-s*.101,-.296,.668),(-s*.19,-.205,.563)]
        if s<0:path=path[:5]
        t.tube([(x,y-.018,z+.039) for x,y,z in path],.032,cream,8)
        t.tube(path,.049,'c10f2b',8)
        t.tube([(x,y-.018,z+.009) for x,y,z in path],.043,poppy,8)
    # The thin blue obiage and golden cord frame a large enamel blossom.
    t.rings((0,0,0),[(.344,.451,.359),(.356,.469,.373),(.39,.46,.366),
        (.523,.433,.351),(.604,.453,.361),(.633,.446,.357),(.646,.414,.338)],damson,32)
    t.rings((0,0,0),[(.58,.443,.357),(.596,.459,.37),(.618,.463,.37),
        (.645,.457,.364),(.662,.422,.343)],azure,32)
    t.piping((0,0,.369),.469,.371,.008,'9f5062',32)
    t.piping((0,0,.482),.454,.36,.016,honey,32,hardware=True)
    for x,z in [(-.174,.482),(.102,.482)]:
        y=-.37*sqrt(1-(x/.453)**2)
        t.orb((x,y,z),(.031,.024,.046),honey,10,6,hardware=True)
    sakura(t,(-.165,-.357,.484),.062,rot(0,0,-.28),bend=.064)
    for j in range(2):
        t.tube([(.124,-.416,.409),(.21,-.415+j*.013,.359+j*.02),
                (.264,-.411+j*.009,.285+j*.02),(.286,-.399,.23)],.011,honey,6)
    t.orb((.286,-.412,.231),.033,honey,10,7,hardware=True)
    t.rings((.286,-.415,.206),[(-.124,.043),(-.118,.052),(-.074,.039),(-.012,.03),(.005,.02)],wine,9)
    t.piping((.286,-.416,.177),.033,.033,.01,thread,12)
    sakura(t,(.105,-.395,.49),.157,rot(0,0,.138),clasp=True)
    # Double fan bow at the back, with an embroidered flower on its knot.
    t.bow((0,.365,.50),.493,damson,True,scarlet)
    t.bow((0,.428,.508),.348,scarlet,False,azure)
    for s in (-1,1):
        t.tube([(s*.077,.483,.526),(s*.17,.526,.571),(s*.254,.518,.624)],
               [.016,.014,.006],honey,6)
        t.tube([(s*.077,.483,.499),(s*.172,.526,.483),(s*.245,.519,.444)],
               [.014,.013,.005],wine,6)
    sakura(t,(0,.527,.504),.128,rot(0,0,pi),clasp=True)

def outfit():
    t=Part('Torso')
    # Seat, thigh and knee connection
    lining=(ink,navy,pink,ink,plum,scarlet)[i]
    t.orb((0,0,.182),(.497,.315,.202),lining,18,8)
    for s in (-1,1):
        t.orb((s*.447,-.068,.183),(.345,.193,.18),'ffbfd2' if i==2 else lining,14,8,rot(0,s*.044,-s*.162))
        t.orb((s*.443,-.07,.237),(.227,.215,.159),lining,12,6,rot(0,s*.26,-s*.162))
    t.orb((0,0,.944),(.191,.196,.206),skin,12,7)
    body=[(.183,.278,.219),(.232,.4,.319),(.325,.421,.328),(.413,.377,.301),(.517,.361,.302),(.634,.405,.326),(.738,.45,.329),(.818,.45,.315),(.886,.38,.27),(.926,.239,.221),(.949,.144,.139)]
    t.rings((0,0,0),body,(cream,navy,pink,pearl,plum,scarlet)[i],24)
    if i==0:
        # Cropped bomber in layered panels
        t.orb((0,.086,.851),(.532,.418,.201),hot,18,8)
        t.orb((0,.083,.891),(.491,.38,.196),ink,18,8)
        t.rings((0,0,0),[(.199,.391,.29),(.219,.451,.324),(.336,.448,.332),(.356,.437,.322)],black,24)
        t.piping((0,0,.29),.452,.333,.017,hot,24)
        for s in (-1,1):
            arr=[]
            for j,(z,x,y) in enumerate(body[1:9]):
                edge=[.29,.297,.33,.31,.317,.444,.512,.731][j]
                arr.append([V((s*(x+.046)*sin(a),-(y+.046)*cos(a),z+.025)) for a in [edge+(pi+.06-edge)*k/14 for k in range(15)]])
            t.grid(arr,ink,closed=False,reverse=s<0)
            for k in (0,-1):
                t.tube([a[k] for a in arr],.019,hot,7)
            t.tube(arr[0],.021,hot,7)
            t.tube(arr[-1],.017,hot,7)
            t.tube([(s*.38,-.169,.469),(s*.331,-.221,.444),(s*.287,-.257,.414),(s*.239,-.293,.38)],.018,cream,7)
            # collar and cords
            t.orb((s*.289,-.245,.824),(.218,.107,.099),hot,13,7,rot(.07,-s*.465,-s*.097))
            t.tube([(s*.263,-.315,.787),(s*.251,-.348,.717),(s*.237,-.34,.66),(s*.22,-.348,.594)],.015,cream,7)
            t.orb((s*.22,-.35,.588),(.025,.026,.057),gold,8,5,hardware=True)
        t.piping((0,0,.904),.36,.285,.063,black)
        t.piping((0,-.278,.826),.052,.08,.019,gold,n=13,hardware=True)
        t.bell((0,-.395,.748),.117)
        t.star((0,-.332,.482),.089,hot,4)
    elif i==1:
        skirt(t,navy,blue)
        apron(t)
        whale_tail()
    elif i==2:
        skirt(t,'ffa6c4',pink)
        t.orb((0,.063,.862),(.526,.426,.21),pink,16,8)
        t.piping((0,0,.867),.445,.332,.076,cream)
        t.orb((0,-.287,.572),(.294,.092,.257),cream,18,9,power=.86)
        t.heart((0,-.38,.54),.133,raspberry)
        t.orb((-.035,-.421,.58),(.027,.009,.023),pearl,7,4)
        t.bow((0,-.396,.796),.182,raspberry,False,cream)
        for s in (-1,1):
            t.tube([(s*.196,-.353,.823),(s*.21,-.371,.686),(s*.25,-.37,.517)],.021,pearl,7)
            t.puff((s*.251,-.357,.519),[(-.086,.034),(-.053,.076),(-.01,.087),(.053,.081),(.089,.043)],pearl,.106,6)
    elif i==3:
        skirt(t,ink,mint)
        for s in (-1,1):
            t.orb((s*.194,-.275,.813),(.283,.058,.104),ink,15,8,rot(.17,-s*.526,s*.162))
            t.tube([(s*.411,-.245,.879),(s*.262,-.343,.767),(s*.092,-.356,.65)],.02,mint,n=7)
            t.tube([(s*.41,-.24,.837),(s*.262,-.344,.73),(s*.089,-.357,.617)],.012,mint,n=6)
        t.bow((0,-.37,.692),.223,black,True,mint)
        t.star((0,-.44,.692),.043,gold,4)
        t.piping((0,0,.396),.424,.323,.012,ink)
        for j in range(5):
            t.orb(((j-2)*.076,-.329-.014*(2-abs(j-2)),.428),(.021,.017,.026),gold,7,4,hardware=True)
        for s in (-1,1):
            t.tube([(s*.14,-.348,.415),(s*.187,-.405,.313),(s*.241,-.438,.223)],.012,mint)
            t.star((s*.241,-.438,.21),.053,gold,4)
    elif i==4:
        skirt(t,plum,red)
        t.rings((0,0,0),[(.328,.428,.341),(.37,.451,.35),(.466,.42,.336),(.526,.384,.323)],red,n=24)
        t.piping((0,0,.359),.445,.348,.016,gold,n=22,hardware=True)
        t.piping((0,0,.517),.391,.332,.013,gold,n=22,hardware=True)
        for s in (-1,1):
            t.tube([(s*.269,-.238,.909),(s*.156,-.344,.792),(0,-.365,.666),(-s*.158,-.329,.536)],[.065,.047,.046,.048],red,7)
            t.tube([(s*.316,-.254,.917),(s*.196,-.372,.787),(s*.025,-.403,.64),(-s*.131,-.376,.528)],.014,gold,6,hardware=True)
        t.bow((0,-.386,.43),.247,plum,True,gold)
        t.orb((0,-.372,.764),.057,gold,10,7,hardware=True)
        t.orb((0,-.416,.769),.036,red,9,6)
        for q in range(5):
            a=tau*q/5
            t.orb((.078*sin(a),-.381,.76+.078*cos(a)),(.035,.024,.059),red,n=9,h=5,m=rot(0,a))
        for s in (-1,1):
            t.rings((s*.273,-.364,.217),[(-.084,.044),(.03,.022),(.071,.014)],red,8)
            t.tube([(s*.032,-.391,.423),(s*.212,-.379,.349),(s*.269,-.371,.296)],.01,gold,n=7,hardware=True)
            t.orb((s*.271,-.37,.276),.028,gold,7,5,hardware=True)
    elif i==5:
        kimono(t)

hot='ff702b';navy='222259';blue='575ee6';ice='6fcaff'
pink='ff9aba';raspberry='e73974';mint='72efd0'
plum='371f40';red='dc2046'

for i,name in enumerate(['Yuzu','Nami','Momo','Sora','Rei','Mika']):
    parts=[]
    collection=bpy.data.collections.new(name)
    sc.collection.children.link(collection)
    outfit()
    for s in (-1,1):
        arm(s); leg(s)
    for part in parts:
        part.finish()
        part.obj.select_set(True)
    tri=sum(len(p.vertices)-2 for a in parts for p in a.obj.data.polygons)
    print('Outfit',name,tri,'triangles')
    bpy.context.view_layer.objects.active=parts[0].obj
    bpy.ops.export_scene.gltf(filepath=str(models/('body%d.glb'%i)),use_selection=True,export_format='GLB',export_vertex_color='MATERIAL',export_normals=True,export_animations=False)
    anchor=bpy.data.objects.new(name,None)
    collection.objects.link(anchor)
    anchor.location.x=(i-2.5)*2.65
    anchor.empty_display_size=.1
    for part in parts:
        ob=part.obj; ob.select_set(False)
        side=-1 if ob.name.endswith('L') else 1
        if not ob.parent:ob.parent=anchor
        if ob.name.startswith('Upper'):
            ob.rotation_euler=Euler((-.45,-.53*side,0))
        if ob.name.startswith('Lower'):
            ob.rotation_euler=Euler((-.96,.72*side,0))
        if ob.name.startswith('Hand'):
            ob.rotation_euler=Euler((.39,.45*side,-.41*side))
        if ob.name.startswith('Fingers'):
            ob.rotation_euler.x=-.5
        if 'Tip' in ob.name:
            ob.rotation_euler.x=-.28
        if ob.name.startswith('Leg'):
            ob.rotation_euler=Euler((-.16,-.16*side,.21*side))
        ob.name=name+'.'+ob.name
        ob.data.name=ob.name
for space in (s for a in bpy.context.screen.areas for s in a.spaces if s.type=='VIEW_3D'):
    space.overlay.show_overlays=False
    space.shading.color_type='VERTEX'
    space.shading.show_cavity=True
    space.shading.cavity_type='WORLD'
    space.region_3d.view_distance=10.6
    space.region_3d.view_rotation=Euler((pi*.46,0,.12)).to_quaternion()
    space.region_3d.view_perspective='ORTHO'
sc.render.engine='BLENDER_WORKBENCH'
sc.display.shading.color_type='VERTEX'
sc.display.shading.show_cavity=True
sc.display.shading.cavity_type='WORLD'
sc.display.shading.studio_light='paint.sl'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(here/'outfits.blend'),compress=True)
