"""AIMPOP's hand cage, shared by every costume.

The wrist, webbing, fingertips and opposable thumb form one watertight surface.
Work in millimetre-like units: x toward the pinky, h toward the palm and d
along the fingers. The output uses Blender coordinates and character scale.
"""
from math import cos, sin, tau, pi, exp, radians
from mathutils import Vector as V
from functools import lru_cache

KEYS = ('Flat', 'Spread', 'Relax', 'Grip', 'Fist', 'Point')


def subdivide(points, faces):
    """One Catmull-Clark pass. Apply the same stencil to the colour field."""
    zero = V((0, 0, 0))
    def mean(seq):
        return sum(seq, zero)/len(seq)
    centers = [mean([points[i] for i in f]) for f in faces]
    edges = {}
    around = [[] for _ in points]
    totals = [zero.copy() for _ in points]
    def edge(a,b):
        return (a,b) if a < b else (b,a)
    for k,face in enumerate(faces):
        for i,a in enumerate(face):
            b=face[i-1]
            around[a].append(k)
            totals[a]+=points[b]
            edges.setdefault(edge(a,b), []).append(k)
    out=[]
    for i,adj in enumerate(around):
        n=len(adj)
        out.append((mean([centers[j] for j in adj])+totals[i]/n+(n-2)*points[i])/n)
    edge_id={}
    for (a,b),adj in edges.items():
        assert len(adj)==2, 'Open seam in hand cage'
        edge_id[(a,b)]=len(out)
        out.append((points[a]+points[b]+centers[adj[0]]+centers[adj[1]])*.25)
    offset=len(out)
    out.extend(centers)
    quads=[]
    for j,f in enumerate(faces):
        for k,v in enumerate(f):
            quads.append([v,edge_id[edge(v,f[(k+1)%len(f)])],offset+j,edge_id[edge(v,f[k-1])]])
    return out,quads


# Closed hand paths in the plane of a finger. Each row gives distance,
# palmward offset and turning angle at a knuckle, pad or fingertip. A grip
# wraps a round handle; a fist folds farther back into the heel of the palm.
GRIP = [(217, 8, 24), (243, 22, 38), (267, 41, 52),
        (290, 68, 64), (299, 97, 81), (298, 125, 101),
        (286, 155, 116), (268, 178, 137), (243, 194, 155),
        (228, 199, 164), (218, 201, 170)]
FIST = [(214, 11, 34), (234, 28, 54), (249, 53, 67),
        (257, 79, 84), (253, 106, 113), (238, 127, 134),
        (216, 142, 156), (192, 149, 173), (171, 148, 193),
        (158, 143, 206), (153, 139, 211)]

# Position and elliptical radii along the thumb, from the thenar pad to the
# rounded tip. The thumb has a different opposition path for each hand shape.
THUMB = {
    'Flat':[(-117,35,102,57,65),(-137,39,132,48,54),(-153,41,163,39,43),(-163,42,197,35,38),(-166,41,225,33,36),(-166,39,248,29,30),(-164,38,262,19,21),(-163,38,269,7,8)],
    'Spread':[(-121,41,98,57,63),(-151,51,117,49,53),(-177,65,136,42,44),(-200,79,156,36,39),(-217,89,174,35,37),(-229,92,190,31,32),(-235,92,202,21,22),(-237,91,209,7,8)],
    'Relax':[(-118,45,98,56,62),(-141,65,123,49,53),(-159,82,146,42,44),(-175,97,170,37,40),(-184,108,197,35,37),(-186,114,221,31,33),(-185,117,236,21,23),(-183,118,243,7,8)],
    'Grip':[(-108,56,92,56,61),(-121,81,104,48,52),(-125,109,113,42,45),(-119,139,115,37,41),(-104,163,119,35,38),(-82,181,125,34,36),(-66,190,130,23,24),(-58,194,133,8,8)],
    'Fist':[(-106,57,98,56,63),(-116,86,125,48,54),(-117,120,148,42,45),(-107,152,166,38,41),(-85,179,180,36,38),(-54,197,189,34,36),(-31,202,190,23,24),(-21,203,191,8,8)],
    'Point':[(-113,53,98,56,63),(-130,79,123,48,54),(-131,108,145,43,45),(-120,137,161,39,41),(-99,160,169,36,38),(-70,180,172,33,36),(-49,189,172,22,25),(-39,191,172,8,9)]
}


@lru_cache(None)
def cage(pose):
    pts=[]; faces=[]; paint=[]
    # Paint channels encode warmth, glove coverage and occlusion.
    def vert(v,warm=0,glove=1,light=1):
        pts.append(V(v));paint.append(V((warm,glove,light)))
        return len(pts)-1
    def join(a,b,skip=()):
        for j in range(len(a)):
            if j not in skip:
                k=(j+1)%len(a)
                faces.append([a[j],a[k],b[k],b[j]])
    # Narrow wrist, broad heel, cupped palm and a scalloped knuckle line.
    # The first and last edges of the thumb hole are on rows 3 and 7.
    palm=[]
    for r,(d,w,b) in enumerate([(-79,25,23),(-53,83,66),(-5,99,77),(24,107,79),
                                (50,119,81),(86,135,81),(118,145,79),(149,151,73),
                                (174,153,66),(199,151,53)]):
        row=[]
        for j in range(36):
            if 3<r<7 and j>32:
                row.append(None)
                continue
            u=min(j,34-j)/8-1 if j!=35 else -1
            q=-1 if j<=16 else 1
            if j in (17,35):
                u=1 if j==17 else -1
                q=0
            x=w*u*(1 if not q else .962-.052*u*u)
            thick=b*(1-.18*u*u-.24*u**8)
            h=q*thick+9*u*u
            if q>0:
                h+=20*exp(-((u+.58)/.44)**2-((d-89)/57)**2)
                h-=11*exp(-(u/.50)**2-((d-128)/57)**2)
            kn=max(0,(d-137)/62)
            furrow=(.5+.5*cos((u+1)*4*pi))
            h-=q*kn*furrow*17
            z=d+kn*(6-14*(u+.19)**2-5*furrow)
            if pose in ('Grip','Point','Fist') and d>130:
                curl=kn*(1 if pose!='Point' else min(1,max(0,(u+.65)*4)))
                h+=curl*(8 if q<=0 else -6)
                z-=curl*(0 if pose=='Grip' else 6)
            row.append(vert((x,h,z),.14*kn,1,1-.08*kn*furrow))
        if palm:join(palm[-1],row,range(32,36) if 4<=r<=7 else ())
        else:faces.append(row[::-1])
        palm.append(row)
    row=palm[-1]
    between=[row[35]]
    for j in (4,8,12):
        between.append(vert((pts[row[j]]+pts[row[34-j]])*.5+V((0,0,-8)),.13,1,.81))
    between.append(row[17])
    # Each digit starts with a loop shared with the back and the palm.
    # The web edges between neighbouring loops are shared as well.
    for k in range(4):
        start=k*4
        loop=row[start:start+5]+[between[k+1]]+[row[34-start-j] for j in range(4,-1,-1)]+[between[k]]
        x=(-107,-34,41,108)[k]
        origin=(198,203,197,180)[k]
        length=(189,198,181,153)[k]
        radius=(39,40,37.5,32.8)[k]
        closed=pose in ('Fist','Grip','Point') and not (k==0 and pose=='Point')
        stages=[(.10,1.08,1.32),(.22,1.01,1.18),(.355,.94,1.08),(.44,1.015,1.15),
                (.52,.96,1.06),(.63,.895,1.016),(.735,.92,1.03),(.82,.89,1.00),
                (.92,.74,.84),(.978,.48,.51),(1,.19,.19)]
        for m,(t,rx,ry) in enumerate(stages):
            if closed:
                d,h,angle=(GRIP if pose=='Grip' else FIST)[m]
                short=(5,0,6,20)[k]
                d-=short*(1-.65*t)
                h-=short*t*.65
                angle=radians(angle-(3,0,2,11)[k]*t)
                cx=x+(.2,.8,-1.7,-4.4)[k]*t
            else:
                spread=pose=='Spread'
                curl=(.52,.68,.85,1.08)[k] if pose=='Relax' else (.03 if pose=='Flat' else .115)
                angle=curl*t
                d=origin+length*sin(angle)/curl
                h=length*(1-cos(angle))/curl+u_offset(k)*(1-.68*t)
                cx=x+t*((-27,-6,9,36)[k] if spread else (6,-1,-6,-10)[k])
                if pose=='Point':d+=23*t
            next_ring=[]
            for j in range(12):
                theta=tau*(j-2)/12
                side=sin(theta)
                back=cos(theta)
                # A higher pad, a gently flattened nail bed, and a slimmer
                # lateral edge give the fingers a different front and side.
                dy=-(radius*ry)*back
                if back>0:dy*=1-.15*back**4
                elif .6<t<.95:dy*=1.08
                p=(cx+radius*rx*side,h+dy*cos(angle),d-dy*sin(angle))
                nail=back>.8 and .72<t<.97
                warmth=(.39 if nail else .24 if t>.7 else .11)
                light=(1.15 if nail else 1)-.064*side**4
                if m in (3,6):light-=.085*max(-back,0)
                next_ring.append(vert(p,warmth,(1,.04,0,0,0,0,0,0,0,0,0)[m],light))
            join(loop,next_ring)
            loop=next_ring
        faces.append(loop)

    # Extrude the thumb out of an opening in the palm. Transport an
    # orthogonal frame along the curved path to keep the pad facing inward.
    loop=palm[3][32:36]+[palm[j][0] for j in range(3,7)]+[palm[7][j] for j in (0,35,34,33)]+[palm[j][32] for j in range(7,3,-1)]
    path=THUMB[pose]
    centers=[V((-98,31,83))]+[V(p[:3]) for p in path]
    u=V((-.35,-1,0)).normalized()
    for n,(_,_,_,rx,ry) in enumerate(path):
        c=centers[n+1]
        tangent=(centers[min(n+2,len(path))]-centers[n]).normalized()
        u=(u-tangent*tangent.dot(u)).normalized()
        v=tangent.cross(u)
        ring=[]
        for j in range(16):
            t=tau*(j-6)/16
            p=c+u*(rx*cos(t))+v*(ry*sin(t))
            ring.append(vert(p,.25 if n>4 else .06,1 if n<3 else 0))
        join(loop,ring)
        loop=ring
    faces.append(loop)
    verts,polys=subdivide(pts,faces)
    pigments,_=subdivide(paint,faces)
    return verts,polys,pigments,palm[3],palm[7][1:16]


def u_offset(k):
    return (3,0,1.5,7)[k]


def build(palm,side,liner,tip,rose,mix,tint):
    def xyz(p):
        return V((-side*p.x,-p.y,-p.z))*.001
    base,faces,paint,cuff,seam=cage('Flat')
    palm.vertices=[xyz(p) for p in base]
    palm.faces=faces if side<0 else [f[::-1] for f in faces]
    palm.surfaces=[0]*len(faces)
    for warm,glove,light in paint:
        c=mix(tip,rose,warm) if tip=='ffe0ca' else tip
        if liner!=tip and glove>.48:c=liner
        palm.colors.extend((*tint(c,light),1))
    palm.shapes={name:[xyz(p) for p in cage(name)[0]] for name in KEYS[1:]}
    # Subdivision keeps the original cage vertices first. These contours
    # stay on the surface in every pose, clear of the moving thumb.
    wrist=[xyz(base[i])*1.018 for i in cuff]
    back=[xyz(base[i])+V((0,.002,0)) for i in seam]
    return wrist,back
