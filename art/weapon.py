"""AIMPOP / AP-05 KITTEN, a ceramic range carbine. No linked assets.
blender --background --factory-startup --python art/weapon.py
Optional '-- review' adds three studio previews next to the Blender file.
Units: +Z up, -X toward the targets, centre of the saddle is the origin.
"""
import bpy, sys, pathlib
from mathutils import Vector
from math import sin, cos, pi, tau
art = pathlib.Path(__file__).resolve().parent
models = art.parent/'public'/'models'
models.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0

def rgb(code):
    return tuple(((v/255+0.055)/1.055)**2.4 if v>10 else v/3294.6 for v in bytes.fromhex(code))+(1,)
def mat(name,color,rough=.35,metal=.0,light=.0):
    m=bpy.data.materials.new(name)
    m.diffuse_color=rgb(color)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value=m.diffuse_color
    p['Roughness'].default_value=rough
    p['Metallic'].default_value=metal
    if light:
        p['Emission Color'].default_value=m.diffuse_color
        p['Emission Strength'].default_value=light
    return m
porcelain=mat('Pearl','f5f8ff',.27,.09)
cold=mat('Frost','bbcde1',.33,.23)
steel=mat('Steel','8091a6',.3,.51)
nickel=mat('Nickel','4b586e',.27,.45)
navy=mat('Slate','283147',.36,.25)
rubber=mat('SoftTouch','161e2e',.61,.12)
cavity=mat('Recess','090d18',.5)
accent=mat('Accent','ff5a14',.29,.13)
ice=mat('Diode','70f8ff',.23,.12,1.35)
def section(label):
    global col
    col=bpy.data.collections.new(label)
    scene.collection.children.link(col)
def mesh(name,verts,faces,m,b=0,n=2):
    d=bpy.data.meshes.new(name)
    d.from_pydata(verts,[],faces)
    d.update()
    o=bpy.data.objects.new(name,d)
    col.objects.link(o)
    d.materials.append(m)
    if b:
        mod=o.modifiers.new("Machined radius",'BEVEL')
        mod.width=b; mod.segments=n; mod.limit_method='ANGLE'; mod.angle_limit=.49
        mod.harden_normals=True
        mod.use_clamp_overlap=True
        mod.loop_slide=False
        norm=o.modifiers.new("Panel normals",'WEIGHTED_NORMAL')
        norm.keep_sharp=True
    return o
def prism(name,m,outline,lo,hi,b=.0,n=2,axis='Y'):
    # XZ Y / ZY X / YX Z. Surface basis cross product points to negative depth.
    points=list(outline)
    if sum(u*y-x*v for (u,v),(x,y) in zip(points,points[1:]+points[:1]))<0:
        points.reverse()
    if lo>hi: lo,hi=hi,lo
    coords=lambda u,v,d: (u,d,v) if axis=='Y' else (d,v,u) if axis=='X' else (v,u,d)
    count=len(points)
    verts=[coords(u,v,d) for d in (lo,hi) for u,v in points]
    faces=[tuple(range(count)),tuple(reversed(range(count,2*count)))]
    for i in range(count):
        j=(i+1)%count
        faces.append((j,i,i+count,j+count))
    return mesh(name,verts,faces,m,b,n)
def p(name,m,outline,w,b=.0,n=2):
    return prism(name,m,outline,-w,w,b,n)
def side(name,m,outline,d,w,b=.0,n=2):
    for sign in (-1,1):
        prism(name,m,outline,sign*d,sign*w,b,n)
def rect(x1,x2,z1,z2,c=0,s=0):
    if z2<z1:z1,z2=z2,z1
    if x2<x1:x1,x2=x2,x1
    if c:
        c=min(c,.48*(x2-x1),.48*(z2-z1))
        pts=[(x1+c,z1),(x2-c,z1),(x2,z1+c),(x2,z2-c),(x2-c,z2),(x1+c,z2),(x1,z2-c),(x1,z1+c)]
    else:
        pts=[(x1,z1),(x2,z1),(x2,z2),(x1,z2)]
    return [(x+s*(z-z1)/(z2-z1),z) for x,z in pts]
def box(name,m,x1,x2,z1,z2,w,b=.0,n=2,s=.0,c=.0):
    p(name,m,rect(x1,x2,z1,z2,c,s),w,b,n)
def pad(name,m,x1,x2,z1,z2,d,w,b=.0,n=2,s=.0,c=.0):
    side(name,m,rect(x1,x2,z1,z2,c,s),d,w,b,n)
def circle(x,z,r,N=14,a=0):
    return [(x+r*cos(a+tau*i/N),z+r*sin(a+tau*i/N)) for i in range(N)]
def bolt(x,z,d,r=.039):
    side('Bolt well',cavity,circle(x,z,r,12),d-.006,d+.005)
    side('Alloy fastener',steel,circle(x,z,r*.77,12),d+.005,d+.011)
    side('Hex key',rubber,circle(x,z,r*.43,6,.22),d+.011,d+.014)
def barrel(name,m,profile,N=24):
    # Section through horizontal axis. Profile travels from front to back.
    verts=[(x,rad*cos(tau*(k+.5)/N),zc+rad*sin(tau*(k+.5)/N)) for x,rad in profile for k in range(N)]
    faces=[]
    for i in range(len(profile)):
        t=(i+1)%len(profile)
        for k in range(N):
            j=(k+1)%N
            faces.append((i*N+k,i*N+j,t*N+j,t*N+k))
    return mesh(name,verts,faces,m)
def marker(x,z,h,d,material):
    for i in range(3):
        q=x+i*h*.68
        pad('Vector chevron',material,q,q+h*.36,z-h*.5,z+h*.5,d,d+.005,s=h*.5)
def hazard(x,z,r,d,material):
    side('Caution',navy,[(x-r,z-r*.78),(x+r,z-r*.78),(x,z+r)],d,d+.004)
    pad('Caution dash',material,x-r*.10,x+r*.10,z-r*.16,z+r*.36,d+.004,d+.007)
    pad('Caution dot',material,x-r*.1,x+r*.1,z-r*.52,z-r*.32,d+.004,d+.007)
section('01  ·  Pulse brake')
zc=-.418
barrel('Muzzle chamfer',navy,[(-4.15,.122),(-4.15,.169),(-4.117,.202),(-4.02,.202),(-3.997,.18),(-3.997,.11),(-4.123,.11)])
barrel('Bore',cavity,[(-4.13,.098),(-4.13,.111),(-3.72,.111),(-3.72,.001),(-3.88,.001),(-3.88,.098)])
barrel('Emissive aperture',ice,[(-4.144,.112),(-4.144,.124),(-4.13,.125),(-4.13,.112)])
barrel('Pressure ring',accent,[(-4.104,.2),(-4.095,.212),(-4.044,.212),(-4.036,.2),(-4.036,.19),(-4.104,.19)])
barrel('Brake housing',rubber,[(-4.028,.171),(-4.005,.183),(-3.58,.183),(-3.547,.167),(-3.547,.115),(-4.028,.115)])
barrel('Front cap',nickel,[(-4.023,.18),(-4.011,.209),(-3.976,.209),(-3.967,.2),(-3.967,.166),(-4.023,.166)],12)
barrel('Rear cap',nickel,[(-3.631,.174),(-3.624,.202),(-3.572,.202),(-3.558,.188),(-3.558,.166),(-3.631,.166)],12)
for i in range(3):
    x=-3.965+i*.113
    barrel('Cooling rib',navy,[(x,.18),(x+.008,.204),(x+.067,.204),(x+.079,.184),(x+.079,.174),(x,.174)],12)
barrel('Sliding barrel',steel,[(-3.566,.113),(-3.566,.14),(-3.265,.14),(-3.265,.11)])
barrel('Barrel collar',navy,[(-3.476,.131),(-3.452,.17),(-3.282,.17),(-3.282,.131)])
for x in (-3.453,-3.424,-3.395):
    barrel('Locking ridge',nickel,[(x,.16),(x,.181),(x+.014,.181),(x+.014,.16)],16)
barrel('Lock ring',accent,[(-3.36,.159),(-3.36,.197),(-3.3,.197),(-3.3,.159)])
section('02  ·  Forend')
# Central bed and contrasting edge at the break between receiver and shroud.
p('Forend bed',rubber,[(-3.307,-.262),(-3.23,-.163),(-.95,-.163),(-.88,-.75),(-2.87,-.75),(-3.307,-.574)],.255,.033)
p('Nose bumper',navy,[(-3.33,-.60),(-3.335,-.246),(-3.23,-.113),(-3.045,-.113),(-3.175,-.625)],.278,.036)
p('Nose accent',accent,[(-3.29,-.633),(-3.162,-.104),(-2.828,-.104),(-2.92,-.705),(-3.083,-.705)],.298,.028)
hazard(-3.101,-.391,.079,.297,porcelain)
p('Compression seam',cavity,[(-3.061,-.706),(-2.886,-.121),(-2.36,-.121),(-2.28,-.731)],.302,.02)
p('Pearl upper guard',porcelain,[(-3.029,-.691),(-2.872,-.096),(-1.379,-.096),(-1.195,-.317),(-1.371,-.655),(-2.036,-.655),(-2.192,-.739),(-2.966,-.739)],.318,.042,3)
# Each long, angled intake is edged with a raised, shadowed rim.
for i in range(5):
    q=-2.862+i*.193
    pad('Intake rim',cold,q,q+.127,-.445,-.21,.311,.322,.004,1,s=.061,c=.029)
    pad('Intake well',navy,q+.009,q+.118,-.434,-.22,.321,.327,s=.054,c=.022)
    pad('Intake shadow',cavity,q+.012,q+.095,-.413,-.231,.327,.330,s=.049,c=.02)
    pad('Louver',steel,q+.008,q+.117,-.414,-.395,.330,.334,s=.005)
bolt(-2.913,-.579,.318,.041)
bolt(-1.488,-.31,.318,.035)
pad('Cooling line',rubber,-2.801,-1.472,-.575,-.49,.309,.326,.007,1,c=.03,s=.019)
pad('Beam',ice,-2.734,-2.18,-.549,-.518,.325,.328,c=.01,s=.01)
for k in range(4):
    q=-1.882+k*.079
    pad('Cell',steel,q,q+.045,-.55,-.518,.326,.329,s=.01)
marker(-1.818,-.318,.112,.319,accent)
p('Floating floor plate',navy,[(-3.031,-.724),(-2.132,-.724),(-1.933,-.597),(-1.10,-.597),(-1.088,-.772),(-2.833,-.793)],.307,.021)
p('Foregrip',rubber,[(-2.821,-.766),(-1.908,-.75),(-1.863,-.799),(-2.051,-.907),(-2.536,-.907),(-2.807,-.83)],.234,.024)
for i in range(7):
    q=-2.578+i*.089
    box('Grip tooth',navy,q,q+.059,-.922,-.779,.24,.009,1,s=.043)
p('Forend join',navy,[(-1.61,-.77),(-1.25,-.078),(-.91,-.078),(-.84,-.777)],.325,.031)
p('Angled accent',accent,[(-1.493,-.786),(-1.19,-.087),(-.958,-.087),(-1.222,-.786)],.338,.016)
section('03  ·  Lower receiver')
p('Receiver spine',rubber,[(-1.35,-.785),(-1.048,-.101),(.883,-.101),(1.256,-.285),(1.256,-.65),(.946,-.776),(.316,-.776),(.147,-.73),(-.255,-.73),(-.325,-.896),(-1.124,-.896)],.305,.025)
p('Carrier',navy,[(-1.221,-.786),(-.96,-.081),(.98,-.081),(1.14,-.262),(1.14,-.705),(.87,-.82),(.267,-.8),(.139,-.735),(-.146,-.735),(-.231,-.905),(-1.119,-.905)],.333,.027)
p('Well cuff',cold,[(-1.192,-.805),(-1.127,-.682),(-.117,-.682),(-.196,-.868),(-.289,-.951),(-1.118,-.951)],.349,.022)
p('Well rim',navy,[(-1.185,-.783),(-1.06,-.562),(-.263,-.562),(-.158,-.665),(-.315,-.914),(-1.062,-.914)],.362,.018)
p('Well armor',porcelain,[(-1.167,-.79),(-1.049,-.59),(-.268,-.59),(-.184,-.677),(-.331,-.906),(-1.052,-.906)],.376,.024)
pad('Tongue',navy,-1.048,-.448,-.857,-.796,.374,.383,.004,1,s=.043,c=.013)
pad('Witness line',accent,-1.013,-.608,-.835,-.815,.383,.387,s=.012)
bolt(-.388,-.721,.376,.038)
bolt(.143,-.629,.333,.04)
# Split lower and upper armor.
p('Receiver main plate',porcelain,[(-1.189,-.644),(-.981,-.102),(.883,-.102),(1.022,-.213),(.859,-.45),(.414,-.45),(.247,-.558),(-.199,-.558),(-.304,-.644)],.352,.035,3)
p('Back section',cold,[(.303,-.587),(.484,-.477),(.886,-.477),(1.011,-.302),(1.12,-.366),(1.12,-.629),(.937,-.756),(.482,-.756)],.34,.022)
side('Selector frame',rubber,[(.39,-.594),(.516,-.507),(.876,-.507),(.935,-.571),(.868,-.679),(.51,-.679)],.331,.356,.014)
side('Selector pin',steel,circle(.566,-.594,.065),.356,.38,.008,1)
pad('Selector lever',nickel,.562,.824,-.625,-.569,.371,.4,.01,c=.015)
pad('Selector dash',accent,.733,.798,-.607,-.583,.398,.404)
for i in range(3):
    pad('Selector register',navy,.98+i*.033,.999+i*.033,-.555,-.471,.34,.344,s=.016)
bolt(-1.02,-.527,.352,.035)
bolt(.845,-.26,.352,.037)
# Angular mark, custom display lettering cut from colored ceramic.
# Repeat word left-to-right on either flank.
letters={
 'A':(9,[[(0,0),(2.8,10),(6.4,10),(9,0),(6,0),(5.69,1.65),(3.3,1.65),(2.94,0)],[(3.76,3.8),(5.23,3.8),(4.5,7.3)]]),
 'I':(3,[[(0,0),(3,0),(3,10),(0,10)]]),
 'M':(10,[[(0,0),(0,10),(3.27,10),(5,5.98),(6.73,10),(10,10),(10,0),(7.22,0),(7.22,5.1),(5.75,1.91),(4.25,1.91),(2.78,5.1),(2.78,0)]]),
 'P':(8,[[(0,0),(0,10),(6.37,10),(8,8.45),(8,4.38),(6.48,2.7),(3,2.7),(3,0)],[(3,5.13),(4.9,5.13),(5.24,5.5),(5.24,7.12),(4.84,7.55),(3,7.55)]]),
 'O':(8.7,[rect(0,8.7,0,10,1.67),rect(2.91,5.74,2.5,7.51,.49)]),
 '0':(8.7,[rect(0,8.7,0,10,1.67),rect(2.91,5.74,2.5,7.51,.49)]),
 '5':(8,[[(0,0),(0,2.49),(5,2.49),(5,4.03),(0,4.03),(0,10),(8,10),(8,7.5),(2.7,7.5),(2.7,6.1),(6.4,6.1),(8,4.56),(8,1.6),(6.4,0)]])}
def text(label,x,z,h,d,colors,bg):
    scale=h*.1
    width=sum(letters[c][0]+.7 for c in label)-.7
    spacing=0
    for i,c in enumerate(label):
        w,segments=letters[c]
        for j,pts in enumerate(segments):
            for sign in (-1,1):
                u0=d+j*.003
                area=[(x+scale*((spacing+u+.183*v) if sign==-1 else (width+1.83-(spacing+u+.183*v))),z+v*scale) for u,v in pts]
                prism('Decal / '+c,colors[i] if j==0 else bg,area,sign*u0,sign*(u0+.003))
        spacing+=w+.7
text('AIMPOP',-.662,-.462,.197,.353,[navy]*3+[accent]*3,porcelain)
marker(-1.009,-.696,.084,.3765,navy)
pad('Fine line',steel,-.802,-.63,-.704,-.679,.3765,.38,s=.014)
for i,w in enumerate([.018,.008,.01,.024,.014,.006]):
    pad('Etched bar',navy,-.619+i*.027,-.619+i*.027+w,-.736,-.653,.3765,.38,s=.043)
def badge(x,z,d,s):
    def layer(desc,m,q,k):
        side('Mascot / '+desc,m,[(x+u*s,z+v*s) for u,v in q],d+k*.003,d+(k+1)*.003)
    layer('ears',navy,[(-.95,.96),(-.35,.49),(.35,.49),(.95,.96),(.95,-.36),(.48,-.77),(-.48,-.77),(-.95,-.36)],0)
    for i in (-1,1):
        layer('eyes',porcelain,rect(i*.43-.106,i*.43+.106,-.315,.138,.074),1)
    layer('nose',accent,[(0,-.345),(-.137,-.163),(.137,-.163)],1)
badge(-.853,-.347,.353,.134)
section('04  ·  Cells')
p('Cell stack',rubber,[(-1.034,-.894),(-.337,-.894),(-.697,-1.711),(-.931,-2.028),(-1.436,-1.782),(-1.202,-1.332)],.244,.03)
p('Cell armor',navy,[(-1.026,-.939),(-.344,-.939),(-.661,-1.639),(-.883,-1.941),(-1.465,-1.727),(-1.208,-1.34)],.265,.027)
side('Overmold',nickel,[(-1.215,-1.39),(-1.05,-1.05),(-.478,-1.05),(-.749,-1.62),(-.915,-1.842),(-1.369,-1.679)],.258,.277,.011)
for i in range(4):
    q=-1.01+i*.122
    side('Cell groove',rubber,[(q,-1.098),(q+.072,-1.098),(q-.11,-1.52-i*.022),(q-.214,-1.651-i*.041),(q-.29,-1.63-i*.041),(q-.188,-1.486-i*.022)],.276,.282,.002,1)
p('Cell cap',accent,[(-1.535,-1.82),(-1.444,-1.665),(-.782,-1.878),(-.891,-2.036)],.289,.019)
p('Heel',rubber,[(-1.56,-1.843),(-1.512,-1.782),(-.851,-2.012),(-.898,-2.079),(-1.01,-2.079)],.293,.015)
side('Clip',rubber,[(-1.244,-1.43),(-1.18,-1.316),(-.567,-1.316),(-.622,-1.43)],.256,.296,.009)
for i in range(4):
    q=-.96+i*.08
    pad('Power level',ice if i<3 else steel,q,q+.05,-1.388,-1.357,.294,.299,s=.014)
section('05  ·  Trigger group')
p('Trigger cage',navy,[(-.31,-.852),(-.22,-.796),(-.093,-1.066),(.484,-1.066),(.439,-1.144),(-.161,-1.144)],.144,.02)
p('Trigger',accent,[(.045,-.718),(.194,-.718),(.135,-.891),(.16,-.959),(.246,-1.005),(.197,-1.032),(.106,-.997),(.055,-.928)],.073,.012)
p('Grip structure',navy,[(.261,-.741),(.905,-.741),(.874,-.986),(1.153,-1.8),(.625,-1.931),(.505,-1.872),(.264,-1.146),(.34,-.925)],.245,.04,3)
p('Palm cushion',rubber,[(.908,-1.037),(1.189,-1.767),(.76,-1.874),(.56,-1.808),(.369,-1.199),(.485,-1.037)],.254,.034)
side('Grip inlay',navy,[(.566,-1.105),(.838,-1.105),(1.075,-1.714),(.663,-1.805),(.486,-1.248)],.247,.269,.012)
for i in range(6):
    q=.52+i*.03
    pad('Grip ribs',rubber,q,q+.323,-1.28-i*.079,-1.247-i*.079,.264,.279,.006,1,s=.017)
p('Heel line',accent,[(.552,-1.838),(1.175,-1.702),(1.201,-1.786),(.591,-1.916)],.265,.015)
p('Heel cap',rubber,[(.566,-1.897),(1.207,-1.757),(1.247,-1.849),(.648,-1.989)],.27,.021)
side('Swivel',nickel,circle(.576,-.946,.069),.226,.267,.008)
bolt(.576,-.946,.267,.042)
section('06  ·  Shoulder stock')
# Open bridge leaves a triangular cutout through the stock.
p('Stock rail',rubber,[(.838,-.106),(1.997,-.106),(2.283,-.278),(2.283,-.548),(1.94,-.567),(1.769,-.48),(1.067,-.48)],.262,.025)
p('Yoke',navy,[(.991,-.198),(1.319,-.168),(1.319,-.513),(1.225,-.691),(1.085,-.691)],.29,.032)
p('Return brace',rubber,[(1.099,-.576),(2.123,-.871),(2.173,-.99),(2.013,-.99),(1.117,-.731)],.165,.026)
pad('Brace inlay',nickel,1.108,1.18,-.71,-.623,.152,.175,.006,1)
side('Brace strut',nickel,[(1.278,-.67),(1.791,-.815),(1.816,-.87),(1.297,-.717)],.157,.179,.008)
p('Yoke collar',accent,[(1.086,-.113),(1.248,-.113),(1.167,-.53),(1.098,-.693),(1.008,-.693)],.304,.019)
p('Sliding cheek rail',navy,[(1.125,-.117),(1.39,-.051),(2.077,-.051),(2.341,-.212),(2.341,-.579),(2.047,-.579),(1.962,-.502),(1.292,-.502),(1.085,-.392)],.303,.032,3)
p('Butt pad frame',navy,[(2.145,-.169),(2.349,-.223),(2.349,-1.053),(2.044,-1.053),(1.866,-.914),(1.866,-.592)],.285,.028)
p('Cushion trim',accent,[(2.234,-.163),(2.376,-.225),(2.376,-1.077),(2.224,-1.077)],.307,.022)
p('Butt pad',rubber,[(2.357,-.163),(2.456,-.225),(2.456,-1.087),(2.336,-1.087),(2.301,-1.01),(2.301,-.238)],.322,.033,3)
for i in range(7):
    box('Shoulder rib',navy,2.369,2.468,-.342-i*.107,-.293-i*.107,.328,.009,1)
p('Stock side plate',porcelain,[(1.287,-.109),(1.428,-.07),(2.068,-.07),(2.279,-.19),(2.279,-.999),(2.028,-.999),(1.834,-.84),(1.834,-.708),(2.016,-.471),(1.968,-.414),(1.293,-.414),(1.225,-.337)],.34,.033,3)
side('Latch rail',navy,[(1.37,-.198),(2.024,-.198),(2.109,-.247),(2.045,-.331),(1.369,-.331),(1.324,-.292)],.334,.346,.005,1)
pad('Stock relief',cavity,1.398,2.009,-.303,-.226,.344,.35,c=.033)
pad('Stock latch',accent,1.444,1.653,-.316,-.213,.35,.37,.01,s=.029,c=.014)
for i in range(3):
    q=1.48+i*.043
    pad('Latch ridge',navy,q,q+.017,-.29,-.238,.369,.373,s=.015)
for i in range(5):
    q=1.716+i*.059
    pad('Position',steel,q,q+.019,-.281,-.243,.35,.353)
text('05',1.959,-.821,.142,.341,[navy,navy],porcelain)
marker(2.035,-.886,.059,.342,accent)
bolt(2.167,-.476,.34,.044)
box('Cheek rest',cold,1.282,2.134,-.099,-.025,.263,.026,3,s=.049)
box('Cheek pad',rubber,1.337,2.104,-.055,-.008,.215,.018,2,s=.034)
for i in range(6):
    q=1.414+i*.111
    for sideSign in [-1,1]:
        prism('Embossed grip',navy,[(0,q),(.134*sideSign,q+.058),(.134*sideSign,q+.083),(0,q+.025)],-.012,-.004,axis='Z')

section('07  ·  Spine and saddle')
# Rails read as a staggered pattern in first person, but stay flush ahead of the coach.
box('Spine',rubber,-3.11,1.119,-.164,-.087,.211,.024,2,s=.043)
box('Rail',nickel,-3.018,-.654,-.105,-.061,.132,.011)
for i in range(15):
    q=-3.003+i*.152
    prism('Picatinny lug',navy,[(-.086,-.155),(-.052,-.188),(-.018,-.146),(-.018,.146),(-.052,.188),(-.086,.155)],q,q+.103,.006,1,'X')
for i in (0,1,13,14):
    q=-3.003+i*.152
    prism('Index',accent,rect(-.119,.119,q+.034,q+.067),-.019,-.014,axis='Z')
# Trim and warning chevrons around base of saddle.
box('Dock',navy,-.787,.768,-.136,-.036,.281,.029,2,c=.042)
box('Dock gasket',accent,-.724,.7,-.064,-.018,.251,.012)
box('Perch',rubber,-.675,.671,-.04,0,.236,.013,2,c=.014)
# The rider uncovers the top plate while aiming. Mold shallow anti-slip ribs
# and a recessed, two-tone kitten badge into the saddle.
prism('Dock insert',cavity,rect(-.176,.176,-.565,.568,.053),-.004,.003,axis='Z')
prism('Grip mat',rubber,rect(-.163,.163,-.54,.548,.045),.002,.006,axis='Z')
for q in [-.482,-.401,-.32,.314,.394,.474]:
    for sign in (-1,1):
        prism('Grip tread',navy,[(0,q-.046),(.136*sign,q+.013),(.136*sign,q+.043),(0,q-.016)],.005,.014,.002,1,'Z')
prism('Kitten rim',nickel,[(-.113,-.221),(-.057,-.123),(.057,-.123),(.113,-.221),(.113,.084),(.049,.198),(-.049,.198),(-.113,.084)],.005,.01,axis='Z')
prism('Kitten inset',cavity,[(-.103,-.164),(-.061,-.092),(.061,-.092),(.103,-.164),(.103,.073),(.041,.176),(-.041,.176),(-.103,.073)],.009,.013,axis='Z')
for sign in (-1,1):
    prism('Kitten eye',cold if sign>0 else accent,rect(sign*.038,sign*.066,-.013,.09,.009),.012,.015,axis='Z')
for sign in (-1,1):
    y=sign*.219
    prism('Perimeter light',ice,rect(y-.009,y+.009,-.573,.573),-.002,.001,axis='Z')
box('Rear stop',navy,.704,1.043,-.195,-.023,.302,.027,c=.045)
box('Rear accent',accent,.99,1.163,-.168,-.042,.301,.019,c=.032)
box('Lock',rubber,.759,1.135,-.058,-.017,.12,.011)
for sgn in (-1,1):
    y=sgn*.211
    prism('Cap screw',rubber,circle(y,.869,.052,14),-.044,-.018,.003,1,'Z')
    prism('Retainer',steel,circle(y,.869,.039,14),-.02,-.013,.002,1,'Z')
    prism('Recess',navy,circle(y,.869,.019,6),-.014,-.01,axis='Z')
for i in range(3):
    q=.79+.095*i
    prism('Charge light',ice,rect(-.068,.068,q,q+.049,.009),-.021,-.011,axis='Z')
# Minimal floor line graphics on the visible upper shoulder of the white handguard.
for sign in (-1,1):
    y=sign*.229
    prism('Rail tracer',steel,rect(y-.014,y+.014,-2.296,-1.614),-.099,-.092,axis='Z')
    for i in range(3):
        q=-2.673+i*.104
        prism('Fiducial',accent,rect(y-.038,y+.038,q,q+.058,s=.03*sign),-.098,-.091,axis='Z')
# Save non-destructive source, then collapse construction layers for the game.
bpy.context.view_layer.update()
scene['design']='AIMPOP / AP-05 ceramic carbine'
scene['muzzle']=(-4.15,0,zc)
bpy.ops.wm.save_as_mainfile(filepath=str(art/'weapon.blend'),compress=True)
for o in bpy.context.selected_objects: o.select_set(False)
for o in scene.objects:o.select_set(True)
bpy.context.view_layer.objects.active=next(iter(scene.objects))
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
gun=bpy.context.object
gun.name='AP-05'
gun.data.name='AIMPOP Carbine'
gun.data.calc_loop_triangles()
print('MESH TRIS',len(gun.data.loop_triangles))
bpy.ops.export_scene.gltf(filepath=str(models/'weapon.glb'),export_format='GLB',export_animations=False,export_texcoords=False,export_lights=False,export_cameras=False,export_apply=True,export_yup=True)
if 'review' in sys.argv:
    scene.render.engine='CYCLES'
    scene.cycles.samples=12
    scene.cycles.max_bounces=3
    scene.cycles.use_denoising=False
    scene.world=bpy.data.worlds.new('Studio')
    scene.world.use_nodes=True
    bg=scene.world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value=(.64,.72,.82,1)
    bg.inputs['Strength'].default_value=.56
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    def point(o,dest):
        o.rotation_euler=(Vector(dest)-o.location).to_track_quat('-Z','Y').to_euler()
    def area(x,y,z,energy,size,color):
        bpy.ops.object.light_add(type='AREA',location=(x,y,z))
        l=bpy.context.object
        l.data.energy=energy
        l.data.size=size
        l.data.color=color
        point(l,(-1,0,-.5))
    area(-4,-5,6,670,4.6,(1,.9,.82))
    area(3,3,4,960,3.8,(.69,.84,1))
    area(5,-3,.5,180,3.8,(1,.81,.76))
    bpy.ops.object.camera_add()
    cam=bpy.context.object
    scene.camera=cam
    scene.render.resolution_percentage=100
    def view(label,pt,aim,w,h,lens):
        cam.location=pt
        point(cam,aim)
        cam.data.lens=lens
        scene.render.resolution_x=w
        scene.render.resolution_y=h
        scene.render.filepath=str(art/(label+'.png'))
        bpy.ops.render.render(write_still=True)
    view('side',(-1.5,-11,1.34),(-.86,0,-.98),1470,647,54)
    view('product',(-6.48,-9.6,3.46),(-.85,0,-.86),1440,768,60)
    view('shoulder',(2.73,-1.04,.98),(-1.4,0,-.31),1000,780,36)
