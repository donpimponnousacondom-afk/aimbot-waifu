"""AIMPOP / AP-05 left hand, fitted range glove and sleeve.
blender -b --factory-startup -P art/support.py
Coordinates in the weapon frame, -X toward muzzle, -Y on supporting side, +Z up.
"""
import bpy
import pathlib
from math import sin, cos, pi, tau, copysign
from mathutils import Vector as V
art=pathlib.Path(__file__).resolve().parent
models=art.parent/'public'/'models'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
bpy.context.preferences.filepaths.save_version=0
def section(title):
    global col
    col=bpy.data.collections.new(title)
    scene.collection.children.link(col)
def mat(name,code,rough=.52,metal=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    c=tuple(((v/255+.055)/1.055)**2.4 for v in bytes.fromhex(code))+(1,)
    m.diffuse_color=c
    p=m.node_tree.nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value=c
    p['Roughness'].default_value=rough
    p['Metallic'].default_value=metal
    return m
fabric=mat('Range nylon','23283e',.78)
shadow=mat('Neoprene','101524',.74)
rubber=mat('Grip','191f31',.49)
pad=mat('Reinforced leather','343f56',.46)
edge=mat('Binding','546079',.51)
ice=mat('Ivory shell','f1f3ff',.31,.1)
silver=mat('Alloy','8a9eb9',.33,.36)
orange=mat('Accent glove','ff6027',.38)
def solid(name,vertices,faces,material,bevel=0,smooth=True):
    geo=bpy.data.meshes.new(name)
    geo.from_pydata(vertices,[],faces)
    geo.update()
    geo.materials.append(material)
    if smooth:
        for f in geo.polygons:f.use_smooth=True
    o=bpy.data.objects.new(name,geo)
    col.objects.link(o)
    if bevel:
        m=o.modifiers.new('Rolled rim','BEVEL')
        m.width=bevel;m.segments=2;m.limit_method='ANGLE';m.angle_limit=.49
        m.harden_normals=True
        m=o.modifiers.new('Face normals','WEIGHTED_NORMAL')
        m.keep_sharp=True
    return o

# Elliptical sections swept around thumb, fingertips and palm. Local tangents
# define each knuckle so the four fingertips turn back in against the ceramic.
def sp(n,p):
    return copysign(abs(n)**p,n)
def band(name,material,profiles,n=16,base=(1,0,0),power=1,crumple=False):
    vs=[];fs=[];P=[V(a[:3]) for a in profiles];axis=V(base);axes=[]
    for i,(_,__,___,rx,ry,*opt) in enumerate(profiles):
        if opt and isinstance(opt[0],V):d=opt[0]
        else:
            d=((P[i]-P[max(0,i-1)]).normalized()+(P[min(i+1,len(P)-1)]-P[i]).normalized()).normalized()
        v=d.cross(axis).normalized();u=v.cross(d).normalized()
        axes.append((u*rx,v*ry))
        for k in range(n):
            a=tau*k/n
            crease=1+(.033*cos(6*a-.24*i)+.024*sin(3*a+.65*i)+.011*sin(9*a-.3*i)) if crumple else 1
            vs.append(P[i]+(u*(rx*sp(cos(a),power))+v*(ry*sp(sin(a),power)))*crease)
            if i:
                j=(k+1)%n;s=(i-1)*n
                fs.append((s+k,s+j,s+n+j,s+n+k))
    fs.extend([tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))])
    o=solid(name,vs,fs,material)
    for f in o.data.polygons[-2:]:f.use_smooth=False
    def point(r,a,off=0):
        i=min(len(P)-2,int(r))
        q=r-i
        t=sp(cos(a),power);s=sp(sin(a),power)
        def local(j):
            u,v=axes[j]
            vec=u*t+v*s
            return P[j]+vec+vec.normalized()*off
        return local(i).lerp(local(i+1),q)
    return point
def patch(geo,name,mat,rows,n=12):
    vs=[];fs=[]
    for i,(r,a,b,rise) in enumerate(rows):
        for j in range(n+1):
            vs.append(geo(r,a+(b-a)*j/n,rise))
            if i and j:
                k=(i-1)*(n+1)+j-1
                fs.append((k,k+1,k+n+2,k+n+1))
    # A thin return on all sides avoids gaps at grazing angles.
    outline=[*range(n+1)]+[(k+1)*(n+1)-1 for k in range(1,len(rows))]+list(range(len(vs)-2,len(vs)-n-2,-1))+[k*(n+1) for k in range(len(rows)-2,0,-1)]
    start=len(vs)
    for k,j in enumerate(outline):
        i,c=divmod(j,n+1)
        r,a,b,rise=rows[i]
        vs.append(geo(r,a+(b-a)*c/n,-.006))
        ix=(k+1)%len(outline)
        fs.append((j,start+k,start+ix,outline[ix]))
    solid(name,vs,fs,mat)
def seam(geo,name,material,points,r=.006,n=6):
    pp=[geo(*p) for p in points]
    base=(pp[-1]-pp[0]).normalized()
    axis=min((V((1,0,0)),V((0,1,0)),V((0,0,1))),key=lambda a:abs(a.dot(base)))
    band(name,material,[(*p,r,r) for p in pp],n,axis)
section('01 · Palm and fingers')
palm=band('Flex palm',fabric,[
    (-1.763,-.901,-1.34,.286,.245),
    (-1.877,-.768,-1.211,.327,.258),
    (-2.001,-.655,-1.094,.383,.271),
    (-2.165,-.519,-.978,.432,.269),
    (-2.255,-.39,-.933,.453,.24),
    (-2.3,-.252,-.947,.45,.203),
    (-2.314,-.125,-.983,.448,.161),
    (-2.32,.006,-1.019,.421,.13),
    (-2.327,.091,-1.028,.37,.056)],24,power=.84)
patch(palm,'Little finger gusset',rubber,[(1.36,-.5,-.14,.011),(2,-.61,.14,.017),(3,-.73,.46,.021),(4,-.54,.6,.021),(5,-.37,.68,.019),(6,-.32,.6,.016),(6.74,-.08,.38,.008)])
seam(palm,'Heel stitch',edge,[(1.6,-.1,.015),(2,.05,.019),(3,.37,.023),(4,.52,.023),(5,.6,.021),(6,.51,.018)])
for i,(name,x,l,rad) in enumerate([
    ('Forefinger',-2.645,1,.119),('Middle',-2.428,1.08,.121),
    ('Ring',-2.213,.98,.109),('Little',-2.017,.78,.098)]):
    z=-1.016+i*.012
    finger=band(name,rubber,[
        (x,-.122,z,.78*rad,.89*rad),(x,-.051,z,rad,1.06*rad),
        (x,.102,z+.004,rad,1.04*rad),(x,.215,z+.038,.96*rad,1.03*rad),
        (x,.294,z+.102,.97*rad,.98*rad),(x-.008,.367,z+.188,.93*rad,.95*rad),
        (x-.019,.419,z+.295*l,.88*rad,.94*rad),(x-.033,.427,z+.413*l,.84*rad,.87*rad),
        (x-.046,.415,z+.526*l,.8*rad,.83*rad),(x-.057,.392,z+.603*l,.72*rad,.77*rad),
        (x-.063,.37,z+.648*l,.46*rad,.51*rad),(x-.067,.356,z+.663*l,.18*rad,.23*rad)],14,power=.87)
    for j in (3.9,6.82):
        patch(finger,'Flex seam',shadow,[(j-.2,.28,2.86,.003),(j,.21,2.94,.008),(j+.19,.29,2.86,.003)],8)
    patch(finger,'Knuckle pad',pad,[(1.6,.8,2.35,.002),(2.1,.46,2.68,.012),(3.1,.48,2.66,.013),(3.58,.85,2.3,.005)],8)
section('02 · Thumb saddle')
thumb=band('Thumb',rubber,[
    (-1.943,-.689,-1.117,.23,.26),
    (-2.021,-.587,-.951,.23,.259),
    (-2.119,-.518,-.803,.192,.226),
    (-2.205,-.465,-.659,.157,.186),
    (-2.265,-.45,-.549,.142,.159),
    (-2.321,-.444,-.461,.133,.154),
    (-2.409,-.438,-.394,.129,.15),
    (-2.508,-.432,-.348,.127,.146),
    (-2.602,-.425,-.319,.123,.14),
    (-2.686,-.417,-.302,.115,.132),
    (-2.744,-.41,-.296,.092,.109),
    (-2.781,-.4,-.297,.055,.064),
    (-2.796,-.397,-.299,.019,.027)],20,(0,-1,0),.9)
patch(thumb,'Thenar reinforcement',fabric,[(.1,-.9,.55,.009),(1,-1.2,.98,.019),(2,-1.1,1.17,.019),(3,-.88,1.19,.018),(3.42,-.57,.79,.009)])
for a in (-.72,.79):
    seam(thumb,'Double piping',edge,[(r,a,.019) for r in (.64,1,2,3,3.32)],.006)
patch(thumb,'Proximal plate',pad,[(3.7,-.66,.75,.007),(4,-.85,1.18,.018),(5,-.77,1.19,.023),(6,-.53,1.04,.018),(6.31,-.34,.81,.006)])
for r in (6.56,6.95):
    patch(thumb,'Hinge rib',shadow,[(r-.15,-1,1.47,.003),(r,-1.07,1.5,.012),(r+.15,-1,1.47,.003)])
patch(thumb,'Tip cap',fabric,[(7.21,-.97,1.46,.004),(8,-1.12,1.62,.011),(9,-1.06,1.64,.01),(10,-1,1.61,.008),(11,-.86,1.26,.004)])
seam(thumb,'Edge seam',pad,[(r,-.76,.011) for r in (7.4,8,9,10,11)],.006)
patch(thumb,'Thumb index',orange,[(4.22,.13,.98,.022),(4.5,.10,.98,.025)],5)

section('03 · Forearm')
W=V((-1.848,-.793,-1.237))
D=V((.669,-.933,-.803)).normalized()
U=V((.71,0,1));V1=D.cross(U).normalized();U=V1.cross(D)
def wrap(name,mat,profile,n=28,power=.88,cloth=False):
    return band(name,mat,[(*(W+d*D),r,r*1.14,D) for d,r in profile],n,U,power,cloth)
wrap('Soft undersuit',shadow,[(-.16,.241),(-.097,.277),(.069,.292),(.57,.323)])
wrap('Wrist bellows',rubber,[(-.081,.299),(-.042,.307),(-.016,.299),(.017,.316),(.043,.301),(.072,.317),(.104,.312)])
strap=wrap('Wrist strap',pad,[(.042,.312),(.064,.334),(.085,.336),(.225,.335),(.24,.325)])
wrap('Edge tape',orange,[(.057,.325),(.063,.339),(.088,.34),(.094,.335)])
wrap('Welt',shadow,[(.185,.334),(.2,.344),(.232,.344),(.24,.325)])
patch(strap,'Clasp',rubber,[(1,-.32,.68,.014),(1.6,-.44,.76,.032),(3.33,-.44,.76,.032),(3.8,-.34,.69,.01)])
patch(strap,'Clasp insert',silver,[(1.58,-.35,.66,.033),(1.94,-.32,.65,.039),(2.98,-.32,.65,.039),(3.13,-.34,.67,.033)])
wrap('Cuff lining',rubber,[(.221,.341),(.247,.375),(.398,.385),(.439,.355)])
cuff=wrap('Ceramic cuff',ice,[(.258,.37),(.29,.397),(.334,.401),(.563,.423),(.586,.421),(.619,.39)])
wrap('Trim',orange,[(.29,.395),(.296,.402),(.325,.406),(.334,.401)])
wrap('Back lip',shadow,[(.603,.401),(.635,.414),(.667,.415),(.683,.387)])
patch(cuff,'Cuff plate',fabric,[(1.9,-.55,.27,.005),(2.16,-.63,.37,.02),(2.79,-.56,.51,.02),(2.92,-.42,.42,.005)])
for i in range(3):
    q=-.34+i*.196
    patch(cuff,'Chevron',orange,[(2.24,q-.056,q+.032,.025),(2.69,q+.035,q+.123,.025)],4)
sleeve=wrap('Jacket',fabric,[(.565,.339),(.654,.39),(.734,.434),(.819,.449),(.882,.446),(.953,.429),(1.064,.476),(1.131,.486),(1.203,.471),(1.254,.488),(1.486,.521),(1.653,.514),(2,.554),(2.74,.564),(3.56,.577)],32,.95,True)
wrap('Cuff gasket',pad,[(.657,.404),(.679,.424),(.713,.433),(.733,.418)])
patch(sleeve,'Sleeve guard',pad,[(6.1,-.35,.39,.009),(7,-.54,.55,.025),(8,-.61,.59,.025),(9,-.67,.63,.03),(10,-.73,.66,.03),(11,-.72,.65,.03),(12,-.67,.66,.041),(13,-.61,.64,.04)])
for a in (-.53,.54):seam(sleeve,'Jacket stitch',edge,[(i,a,.037) for i in range(8,14)],.008)

bpy.context.view_layer.update()
scene['design']='AIMPOP / AP-05 left support glove'
bpy.ops.wm.save_as_mainfile(filepath=str(art/'support.blend'),compress=True)
for o in scene.objects:o.select_set(True)
bpy.context.view_layer.objects.active=next(iter(scene.objects))
bpy.ops.object.join()
obj=bpy.context.object
obj.name='AP-05 left support'
obj.data.calc_loop_triangles()
print('Support tris',len(obj.data.loop_triangles))
bpy.ops.export_scene.gltf(filepath=str(models/'support.glb'),export_format='GLB',export_animations=False,export_texcoords=False,export_lights=False,export_cameras=False,export_apply=True,export_yup=True)
