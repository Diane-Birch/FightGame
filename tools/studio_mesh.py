"""Small solid-modelling vocabulary shared by the terrace and cabinet scenes.

Design units = 1/100 m; x right, y down, +z towards an orthographic camera.
All dimensions, colours, silhouettes and surface details are authored here or
in the two scene scripts. There is no image reader, UVs or baked lighting map.
Duplicate shapes use Blender linked mesh data. Geometry is exported *from*
Blender, not generated a second time by the game.
"""
from contextlib import contextmanager
from functools import lru_cache
from math import sin, cos, pi, tau, sqrt, atan2, hypot, radians
from pathlib import Path
from struct import pack
import sys
import bpy
from mathutils import Vector as V, Matrix, Euler
from mathutils.geometry import tessellate_polygon

ROOT=Path(__file__).resolve().parents[1]
UNIT=.01
FLAT,MATTE,SILK,GLAZE,GOLD,WOOD,CERAMIC,DYE,VELVET,WATER,STONE,RIND,NECTAR,COPPER=range(14)
finishes=['Pigment','Felt','Silk','Lacquer','Gold','Walnut','Porcelain','Gloves','Sash','Lake','Granite','Porcini','Wild honey','Spun copper']
A=Matrix.Identity(4)
Y=Matrix.Diagonal((1,-1,1,1))
scale=Matrix.Diagonal((UNIT,-UNIT,UNIT,1))
cache={}
materials={}
parent=None
rig=None

@lru_cache(None)
def tint(s):
    if not isinstance(s,str):return s if len(s)==4 else (*s,255)
    c=bytes.fromhex(s.lstrip('#'))
    return (*c,255) if len(c)==3 else tuple(c)

def mix(a,b,t):
    return tuple(round(i+(j-i)*t) for i,j in zip(tint(a),tint(b)))

def dim(c,v):
    r,g,b,a=tint(c)
    return tuple(min(255,max(0,round(k*v))) for k in (r,g,b))+(a,)

@lru_cache(None)
def linear(c):
    a=tint(c)
    return tuple(k/3294.6 if k<10.315 else ((k/255+.055)/1.055)**2.4 for k in a[:3])+(a[3]/255,)

def surface(finish,alpha):
    key=(finish,alpha)
    if key in materials:return materials[key]
    m=bpy.data.materials.new(finishes[finish]+(' • Light' if alpha else ''))
    m.use_nodes=True
    nt=m.node_tree
    nt.nodes.clear()
    def node(typ,x,y):
        n=nt.nodes.new('ShaderNode'+typ);n.location=(x,y)
        return n
    def link(a,aa,b,bb):nt.links.new(a.outputs[aa],b.inputs[bb])
    paint=node('VertexColor',-795,165);paint.layer_name='Pigment'
    color=node('ObjectInfo',-795,-95)
    mult=node('MixRGB',-495,156);mult.blend_type='MULTIPLY';mult.inputs[0].default_value=1
    link(paint,'Color',mult,1);link(color,'Color',mult,2)
    out=node('OutputMaterial',480,84)
    if finish==FLAT:
        bs=node('Emission',-218,190);link(mult,0,bs,'Color')
    else:
        bs=node('BsdfPrincipled',-200,190);link(mult,0,bs,'Base Color')
        bs.inputs['Roughness'].default_value=[0,.61,.44,.28,.26,.48,.36,.26,.42,.24,.68,.54,.36,.33][finish]
        bs.inputs['Metallic'].default_value=.42 if finish in (GOLD,COPPER) else .025
        link(mult,0,bs,'Emission Color')
        bs.inputs['Emission Strength'].default_value=.24
    if alpha:
        opacity=node('Math',-476,-323);opacity.operation='MULTIPLY'
        link(paint,'Alpha',opacity,0);link(color,'Alpha',opacity,1)
        transparent=node('BsdfTransparent',-100,-212)
        comp=node('MixShader',255,162);link(opacity,0,comp,0)
        link(transparent,0,comp,1);link(bs,0,comp,2)
        bs=comp
    link(bs,0,out,0)
    materials[key]=m
    return m

def frame(w,h,name):
    """One scene per original camera. F12 and the game share the same framing."""
    global parent,A
    if bpy.context.scene.collection.objects or bpy.context.scene.camera:
        sc=bpy.data.scenes.new(name)
        bpy.context.window.scene=sc
    else:sc=bpy.context.scene
    sc.name=name
    parent=sc.collection;A=Matrix.Identity(4)
    sc.render.resolution_x=w;sc.render.resolution_y=h;sc.render.resolution_percentage=100
    sc.render.film_transparent=True
    sc.view_settings.view_transform='Standard'
    sc.render.engine='CYCLES';sc.cycles.samples=12;sc.cycles.max_bounces=2
    sc.cycles.transparent_max_bounces=18
    sc.world=bpy.data.worlds.new(name+' • Ambient');sc.world.color=(.4,.35,.36)
    cam=bpy.data.cameras.new(name);cam.type='ORTHO';cam.ortho_scale=w*UNIT;cam.clip_end=120
    sc.camera=bpy.data.objects.new('01 • '+name,cam)
    parent.objects.link(sc.camera)
    target=V((w*UNIT*.5,-h*UNIT*.5,1))
    sc.camera.location=target+V((0,0,39))
    for label,loc,watt,rgb,size in [
        ('Softbox',(8,8,10),2490,(1,.87,.75),5),('Lake bounce',(-7,3,9),990,(.7,.82,1),6),
        ('Upper rim',(0,9,2),1500,(1,.71,.43),4)]:
        light=bpy.data.lights.new(label,'AREA');light.energy=watt;light.size=size;light.color=rgb
        o=bpy.data.objects.new(label,light);parent.objects.link(o)
        o.location=target+V(loc)
        o.rotation_euler=(-V(loc)).to_track_quat('-Z','Y').to_euler()
    return sc

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    cache.clear();materials.clear()

def save(name,first):
    keyframes()
    bpy.context.window.scene=bpy.data.scenes[first]
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active;sp.overlay.show_overlays=False
            sp.shading.type='SOLID';sp.shading.color_type='OBJECT';sp.shading.show_cavity=True
            sp.region_3d.view_perspective='CAMERA'
            sp.region_3d.view_camera_zoom=14
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'models'/(name+'.blend')),compress=True)

def transform(x=0,y=0,z=0,sx=1,sy=None,sz=None,turn=0,pitch=0,yaw=0):
    mat=Euler((radians(pitch),radians(yaw),radians(turn))).to_matrix().to_4x4()
    mat.translation=(x,y,z)
    return mat @ Matrix.Diagonal((sx,sx if sy is None else sy,sx if sz is None else sz,1))

@contextmanager
def group(name=None,*args,asset=None,motion=None,**kwargs):
    global parent,A,rig
    old,basis,oldrig=parent,A,rig
    if name:
        child=bpy.data.collections.new(name)
        parent.children.link(child);parent=child
    if asset:
        key,x,y,w,h=asset
        parent['key']=key;parent['frame']=[float(k) for k in (x,y,w,h)]
    A=A@transform(*args,**kwargs)
    if motion:
        kind,x,y=motion
        p=A@V((x,y,0))
        rig=(kind,p.x,p.y)
    try:yield parent
    finally:parent=old;A=basis;rig=oldrig

def mesh(name,vs,fs,colors=None,smooth=True):
    m=bpy.data.meshes.new(name)
    m.from_pydata([(x,-y,z) for x,y,z in vs],[],fs,shade_flat=not smooth)
    if smooth:m.shade_smooth()
    m.update()
    attr=m.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
    if colors is None:colors=['ffffff']*len(vs)
    assert len(colors)==len(vs)
    attr.data.foreach_set('color_srgb',[q/255 for c in colors for q in tint(c)])
    m['blend']=any(tint(c)[3]!=255 for c in colors)
    m.materials.append(surface(MATTE,False))
    return m

def put(m,c='ffffff',f=MATTE,mat=None,name=None):
    ob=bpy.data.objects.new(name or m.name,m)
    parent.objects.link(ob)
    ob.matrix_world=scale @ (A if mat is None else A@mat) @ Y
    ob.color=linear(c)
    ob['finish']=f
    if rig:ob['motion']=list(rig)
    alpha=m['blend'] or tint(c)[3]!=255
    ob.material_slots[0].link='OBJECT'
    ob.material_slots[0].material=surface(f,alpha)
    if alpha:ob.visible_shadow=False
    return ob

def closed(fs,a,b,flip=False):
    n=len(a)
    for i in range(n):
        t=[a[i-1],a[i],b[i],b[i-1]]
        fs.append(t[::-1] if flip else t)

def loft(rows,c,f=MATTE,n=32,name='Turned',wobble=None,cached=None):
    """Stack rings parallel to the XZ plane, top to bottom. Each row is
    (y, half width, half depth, z, x, vertex colour)."""
    if cached in cache:return put(cache[cached],c,f)
    vs=[];fs=[];cols=[];lines=[]
    for j,row in enumerate(rows):
        y,r,d,z,x,col=(*row,*(0,0,0,0,0,'ffffff')[len(row):])
        line=[]
        for i in range(n):
            a=tau*i/n
            p=(x+r*cos(a),y,z+d*sin(a))
            if wobble:p=wobble(j,a,*p)
            line.append(len(vs));vs.append(p)
            cols.append(col(j,a) if callable(col) else col)
        if lines:closed(fs,lines[-1],line)
        lines.append(line)
    fs.extend([lines[0][::-1],lines[-1]])
    m=mesh(name,vs,fs,cols)
    if cached is not None:cache[cached]=m
    return put(m,c,f)

def oval(x,y,z,rx,ry,rz,c,f=MATTE,n=16,t=0,*,pitch=0,yaw=0,name='Pearl',lat=None):
    lat=lat or max(4,n//2)
    key=('o',n,lat)
    if key not in cache:
        vs=[(0,-1,0)];fs=[];line=[]
        for j in range(1,lat):
            r=sin(pi*j/lat)
            row=list(range(len(vs),len(vs)+n))
            vs.extend((r*cos(tau*i/n),-cos(pi*j/lat),r*sin(tau*i/n)) for i in range(n))
            if line:closed(fs,line,row)
            else:fs.extend((0,row[i],row[i-1]) for i in range(n))
            line=row
        fs.extend((line[i-1],line[i],len(vs)) for i in range(n))
        vs.append((0,1,0))
        cache[key]=mesh('Ellipsoid',vs,fs)
    return put(cache[key],c,f,transform(x,y,z,rx,ry,rz,t,pitch,yaw),name)

def rr(w,h,r=0,n=5):
    u=w/2;v=h/2;r=min(r,u-.001,v-.001)
    if r<=0:return [(-u,-v),(u,-v),(u,v),(-u,v)]
    return [(x+r*cos((j+i/n)*pi/2),y+r*sin((j+i/n)*pi/2))
            for j,(x,y) in enumerate(((u-r,v-r),(-u+r,v-r),(-u+r,-v+r),(u-r,-v+r)))
            for i in range(n+1)]

def outline(pts,dist):
    """Offset polygon along the bisector, capping very acute mitres."""
    p=list(map(V,pts));q=[]
    for i,b in enumerate(p):
        u=(b-p[i-1]).normalized();v=(p[(i+1)%len(p)]-b).normalized()
        n=V((-u.y-v.y,u.x+v.x))
        q.append(tuple(b+n*(dist/max(.36,1+u.dot(v)))))
    return q

def shell(pts,z,deep,bevel,smooth=True,name='Relief',dome=0,faceted=False):
    p=list(pts)
    if sum(p[i-1][0]*y-p[i-1][1]*x for i,(x,y) in enumerate(p))<0:p.reverse()
    vs=[];fs=[];cols=[];line=[]
    # Use a shared rounded profile even on non-convex silhouettes.
    b=min(bevel,deep*.48)
    levels=[(0,-deep,'cccccc'),(0,0,'ffffff')]
    if b>.001:
        levels=[(b*.72,-deep,'afa2a2'),(0,-deep+b*.8,'b9a9a6'),(0,-b,'e2d3ce'),
                (.28*b,-.26*b,'fff6eb'),(b,0,'ffffff')]
    for offset,d,col in levels:
        poly=outline(p,offset) if offset else p
        row=list(range(len(vs),len(vs)+len(p)))
        vs.extend((x,y,z+d) for x,y in poly);cols.extend([col]*len(poly))
        if line:closed(fs,line,row,True)
        else:fs.append(row)
        line=row
    if dome:
        x=sum(x for x,y in p)/len(p);y=sum(y for x,y in p)/len(p)
        if faceted:
            # A split stone needs one ridge, not three rounded polishing rings.
            apex=len(vs);vs.append((x,y,z+dome));cols.append('fff8ec')
            fs.extend((i,j,apex) for i,j in zip(line,line[-1:]+line[:-1]))
            return mesh(name,vs,fs,cols,smooth)
        for scale_,dz in [(.75,.72),(.34,.97),(.05,1)]:
            row=list(range(len(vs),len(vs)+len(p)))
            vs.extend((x+(u-x)*scale_,y+(v-y)*scale_,z+dz*dome) for u,v in poly)
            cols.extend(['ffffff']*len(p))
            closed(fs,line,row,True);line=row
    fs.append(line[::-1])
    return mesh(name,vs,fs,cols,smooth)

def relief(pts,z,c,deep=6,bevel=1,f=MATTE,dome=0,name='Relief',smooth=True):
    return put(shell(pts,z,deep,bevel,smooth,name,dome),c,f)

def block(x,y,z,w,h,d,c,r=0,b=0,f=MATTE,t=0,*,pitch=0,yaw=0,name='Block',n=4):
    # z is the centre; bevel is the radius of the top and bottom arrises.
    key=('b',w,h,d,r,b,n) if r or b else ('cube',)
    cube=not(r or b)
    if key not in cache:
        cache[key]=shell(rr(1,1) if cube else rr(w,h,r,n),.5 if cube else d/2,
                         1 if cube else d,b,not cube,'Chamfer')
    return put(cache[key],c,f,transform(x,y,z,w if cube else 1,h if cube else 1,d if cube else 1,t,pitch,yaw),name)

def bez(a,b,c,d,n=12):
    return [tuple(u*(1-t)**3+3*v*t*(1-t)**2+3*w*t*t*(1-t)+q*t**3
                  for u,v,w,q in zip(a,b,c,d)) for t in [i/n for i in range(n+1)]]

def path(p,n=8):
    out=[p[0]]
    assert len(p)%3==1
    for i in range(0,len(p)-1,3):out+=bez(*p[i:i+4],n)[1:]
    if (V(out[-1])-V(out[0])).length<1e-5:out.pop()
    return out

def tube(p,r,c,f=MATTE,n=8,*,loop=False,tips=False,name='Piping',col=None):
    """Swept round section with parallel transport for branches and filigree."""
    pts=list(map(V,p))
    radii=[r]*len(pts) if isinstance(r,(int,float)) else list(r)
    assert len(radii)==len(pts)
    vs=[];fs=[];cols=[];lines=[];axis=None
    for i,q in enumerate(pts):
        a=pts[i-1] if loop or i else q
        b=pts[(i+1)%len(pts)] if loop or i<len(pts)-1 else q
        d=(b-a).normalized()
        if axis is None:axis=V((0,0,1)) if abs(d.z)<.96 else V((1,0,0))
        v=d.cross(axis).normalized()
        axis=v.cross(d).normalized()
        line=[]
        for k in range(n):
            t=k*tau/n
            line.append(len(vs))
            vs.append(tuple(q+(cos(t)*axis+sin(t)*v)*radii[i]))
            if col:cols.append(col(i,t))
        if lines:closed(fs,lines[-1],line,True)
        lines.append(line)
    if loop:closed(fs,lines[-1],lines[0],True)
    else:
        fs.extend((lines[0],lines[-1][::-1]))
        if tips:
            for i in [0,-1]:
                s=radii[i]
                oval(*pts[i],s,s,s,c,f,max(8,n),name=name+' • Tip')
    return put(mesh(name,vs,fs,cols or None),c,f)

def strand(points,z,r,c,f=MATTE,n=8,steps=8,tips=False,name='Scroll'):
    p=path(points,steps)
    if isinstance(r,tuple):
        a,b=r;r=[a+(b-a)*i/(len(p)-1) for i in range(len(p))]
    return tube([(x,y,z) for x,y in p],r,c,f,n,tips=tips,name=name)

def rod(a,b,r,c,f=MATTE,n=8,name='Rod',end=1):
    key=('rod',n,end)
    if key not in cache:
        vs=[(mult*cos(i*tau/n),mult*sin(i*tau/n),z) for z,mult in [(0,1),(1,end)] for i in range(n)]
        low=list(range(n));high=list(range(n,2*n))
        fs=[low,high[::-1]];closed(fs,low,high,True)
        cache[key]=mesh('Rod',vs,fs,smooth=n>=8)
    d=V(b)-V(a)
    if d.length<.0001:return
    m=d.to_track_quat('Z','Y').to_matrix().to_4x4()@Matrix.Diagonal((r,r,d.length,1))
    m.translation=V(a)
    return put(cache[key],c,f,m,name)

def ring(x,y,z,rx,ry,r,c,f=GOLD,n=36,t=0,*,pitch=0,yaw=0,seg=8,name='Band'):
    key=('band',rx,ry,r,n,seg)
    if key not in cache:
        vs=[];fs=[];lines=[]
        for i in range(n):
            a=tau*i/n
            line=[]
            for j in range(seg):
                b=tau*j/seg
                line.append(len(vs))
                vs.append(((rx+r*cos(b))*cos(a),(ry+r*cos(b))*sin(a),r*sin(b)))
            lines.append(line)
        for i in range(n):closed(fs,lines[i-1],lines[i])
        cache[key]=mesh('Torus',vs,fs)
    return put(cache[key],c,f,transform(x,y,z,1,1,1,t,pitch,yaw),name)

def halo(x,y,z,w,h,c,t=0,n=18,name='Penumbra'):
    key=('halo',n)
    if key not in cache:
        vs=[(0,0,.01)];fs=[];colors=['ffffff']
        for k,(r,alpha) in enumerate([(.39,160),(.72,49),(1,0)]):
            row=list(range(len(vs),len(vs)+n))
            vs.extend((r*cos(tau*i/n),r*sin(tau*i/n),.01*(1-r)) for i in range(n))
            colors.extend([(255,255,255,alpha)]*n)
            if not k:fs.extend((0,row[i],row[i-1]) for i in range(n))
            else:closed(fs,last,row)
            last=row
        cache[key]=mesh('Falloff',vs,fs,colors)
    return put(cache[key],c,FLAT,transform(x,y,z,w,h,1,t),name)

def band(rows,f=FLAT,name='Ribbon',c='ffffff'):
    """Loft an open surface through a set of equal-length cross-sections.
    Each vertex is (x,y,z,colour), ordered left to right, then down."""
    vs=[];fs=[];cols=[]
    for j,row in enumerate(rows):
        for i,(x,y,z,col) in enumerate(row):
            k=len(vs)
            if i and j:
                m=len(row);fs.append((k-m-1,k-1,k,k-m))
            vs.append((x,y,z));cols.append(col)
    return put(mesh(name,vs,fs,cols),c,f)

def diamond(pts,c,f=FLAT,name='Facet'):
    return put(mesh(name,pts,[list(range(len(pts)))[::-1]]),c,f)

@lru_cache(None)
def sealed(m):
    # Cull at export only on closed, consistently wound solids. Open sheets
    # (sky, fabric, steam) and any edited non-manifold surfaces stay two-sided.
    edges={}
    for poly in m.polygons:
        v=poly.vertices
        for i,b in enumerate(v):
            a=v[i-1];key=(min(a,b),max(a,b))
            count,total=edges.get(key,(0,0))
            edges[key]=(count+1,total+(1 if a<b else -1))
    return all(k==(2,0) for k in edges.values())

def encoded(m,front):
    # Point colours, signed octets for normals, 16-bit local bounds. Do not
    # merge split normals at the corners of a flat-shaded architectural block.
    m.calc_loop_triangles()
    colors=m.color_attributes['Pigment'].data
    data=[];ix=[];idx={}
    assert not m.uv_layers and len(m.vertices)>2,m.name
    # Face orientation comes from signed volume, not the object's possibly
    # reflected world transform. Full solids are retained in the .blend.
    direction=0
    if front:
        mid=m.vertices[0].co
        vol=sum((tri.center-mid).dot(tri.normal)*tri.area for tri in m.loop_triangles)
        if abs(vol)>1e-7:direction=1 if vol>0 else -1
    for tri in m.loop_triangles:
        if direction and direction*tri.normal.z<=0:continue
        for i in tri.vertices:
            n=m.vertices[i].normal if tri.use_smooth else tri.normal
            normal=tuple(round(v*127) for v in (n.x,-n.y,n.z))
            key=(i,normal)
            if key not in idx:
                co=m.vertices[i].co
                idx[key]=len(data)
                data.append(((co.x,-co.y,co.z),normal,tuple(round(v*255) for v in colors[i].color_srgb)))
            ix.append(idx[key])
    assert len(data)<65536 and ix,m.name
    lo=[min(p[i] for p,n,c in data) for i in range(3)]
    step=[max(.000001,(max(p[i] for p,n,c in data)-lo[i])/65535) for i in range(3)]
    mono=all(c==(255,255,255,255) for p,n,c in data)
    buf=bytearray(pack('<HIB6f',len(data),len(ix),int(mono),*lo,*step))
    for p,n,c in data:
        buf.extend(pack('<3H3b',*(round((p[i]-lo[i])/step[i]) for i in range(3)),*n))
        if not mono:buf.extend(c)
    buf.extend(pack('<'+('B' if len(data)<=256 else 'H')*len(ix),*ix))
    return buf,len(data),len(ix)//3

def srgb(x):
    return round(255*max(0,min(1,12.92*x if x<.0031308 else 1.055*x**(1/2.4)-.055)))

@lru_cache(None)
def corners(m):
    # Use the saved vertices, not the viewport bounds of inactive scenes.
    lo=[min(v.co[j] for v in m.vertices) for j in range(3)]
    hi=[max(v.co[j] for v in m.vertices) for j in range(3)]
    return [V((a,b,c)) for a in (lo[0],hi[0]) for b in (lo[1],hi[1]) for c in (lo[2],hi[2])]

def in_frame(ob,frame):
    # Only scenery has a fixed full-screen crop. A gust can move the
    # farthest cherry tips < 7 units in either direction. Keep double the
    # travel, plus the full animation range for falling and swinging parts.
    k=int(ob.get('motion',(0,))[0])
    if k not in (0,TREE):return True
    margin=15 if k==TREE else 2
    x,y,w,h=frame
    transform=scale.inverted() @ ob.matrix_basis
    points=[transform@p for p in corners(ob.data)]
    return (max(p.x for p in points)>x-margin and min(p.x for p in points)<x+w+margin and
            max(p.y for p in points)>y-margin and min(p.y for p in points)<y+h+margin)

def export(name,verify=False):
    for sc in bpy.data.scenes:
        sc.frame_set(1);sc.view_layers[0].update()
    sealed.cache_clear();corners.cache_clear()
    parts=sorted((g for g in bpy.data.collections if 'key' in g),key=lambda g:g['key'])
    lut={};payloads={};templates=[];instances=[];total=0
    for g in parts:
        objects=[o for o in g.all_objects if o.type=='MESH' and not o.hide_render]
        if name=='Terraces':objects=[o for o in objects if in_frame(o,g['frame'])]
        assert objects,g.name
        records=bytearray();key=g['key'].encode('ascii')
        records.extend(pack('<B',len(key))+key+pack('<4fH',*g['frame'],len(objects)))
        vert=tri=0
        for o in objects:
            m=o.data
            # Non-active scenes can have identity matrix_world until the
            # first depsgraph evaluation. The keyed pivots are neutral at
            # bind time; derive the transform from the saved local matrix.
            assert o.parent is None or 'hinge' in o.parent,o.name
            mat=scale.inverted() @ o.matrix_basis @ Y
            rgba=[*(srgb(x) for x in o.color[:3]),round(255*o.color[3])]
            # For transparent geometry, render back to front after opaque parts.
            f=int(o['finish'])+(128 if m['blend'] or rgba[3]<255 else 0)
            kind,x,y=o.get('motion',(0,0,0))
            # A fixed orthographic shot has a constant line of sight even
            # under a planar flip, translation or swing. Keep all triangles
            # for tilted, translucent or heavily deforming pieces.
            # Wardrobe pieces and the three lobby fighters turn through
            # 360 degrees. Front-only export leaves holes mid-somersault.
            front=(name!='Finery' and g['key'] not in ('Hero0','Hero1','Jade0')
                   and f<128 and kind not in (SCARF,EYE,LASH,PETAL,PENNANT,FOIL,CURL)
                   and abs(mat[0][2])+abs(mat[1][2])<1e-6*mat[2][2]
                   and sealed(m))
            key=(m,front)
            if key not in lut:
                # Poses in the .blend stay independently editable. Only fold
                # byte-identical camera meshes, including normals and colour;
                # each instance keeps its own finish, rig, transform and tint.
                template=encoded(m,front)
                signature=bytes(template[0])
                if signature not in payloads:
                    payloads[signature]=len(templates)
                    templates.append(template)
                lut[key]=payloads[signature]
            t=lut[key];vert+=templates[t][1];tri+=templates[t][2]
            records.extend(pack('<HBB4B12f2f',t,f,int(kind),*rgba,*(v for row in list(mat)[:3] for v in row),x,y))
        instances.append(records)
        print('%10s   %5d objects  %7d vertices  %7d triangles'%(g['key'],len(objects),vert,tri))
        total+=tri
    data=bytearray(pack('<4sHH',b'OBJ2',len(templates),len(parts)))
    data.extend(b''.join(t[0] for t in templates));data.extend(b''.join(instances))
    dest=ROOT/'mini'/(name+'.bin')
    print(name,len(templates),'templates,',total,'triangles,',len(data),'bytes')
    if verify:assert dest.read_bytes()==data,name+' stale'
    else:dest.write_bytes(data)

# IDs also used by the real-time vertex rig (mini/studio.js). The first
# frame is always the bind pose. Blender keys make the pivots independently
# inspectable; the runtime adds wind propagation and per-vertex falloff.
SCARF,EYE,BAG,TREE,PETAL,STEAM,BUBBLE,CHILLI,LANTERN,PENNANT,BOAT,LASH,BROTH,RIPPLE=range(1,15)
SWELL,REFLECTION,SAILER,TRAIL=range(15,19)
FOIL,CURL=19,20
def keyframes():
    for sc in bpy.data.scenes:
        anchors={}
        sc.frame_start=1;sc.frame_end=240;sc.render.fps=30
        for ob in list(sc.objects):
            if 'motion' not in ob:continue
            k,x,y=ob['motion'];k=int(k)
            point=V((x*UNIT,-y*UNIT,0))
            key=(k,round(x,3),round(y,3))
            if key not in anchors:
                role=['','Silk','Eyelid','Swing','Branch','Petal','Steam','Bubble',
                      'Chilli','Lantern','Flags','Sail','Lash','Soup','Wake',
                      'Lake','Shore mirror','Erhai sail','Sail mirror','Foil','Curl'][k]
                ctrl=bpy.data.objects.new('Wind • '+role,None)
                ctrl['hinge']=k;ctrl.empty_display_size=.13
                ob.users_collection[0].objects.link(ctrl)
                anchors[key]=ctrl
                phase=(x*.679+y*.371)%tau
                keys=range(241) if k in (EYE,LASH) else range(0,241,5)
                if k in (FOIL,CURL):
                    # Key both off-camera ends on consecutive frames. Never
                    # interpolate a streamer back up through the stage.
                    speed=(2 if k==CURL else 1)*864/240
                    wraps={j for j in range(1,241) if (y+72+j*speed)%864<speed}
                    keys=sorted(set(keys)|wraps|{f-1 for f in wraps})
                for j in keys:
                    t=tau*j/240;f=1+j
                    if k in (EYE,LASH):
                        d=min(abs(j-b) for b in (49,135,146,214))
                        if j not in (0,240) and d>5:continue
                        if k==EYE:ctrl.scale.y=max(.04,min(1,d/3.4))
                        else:ctrl.scale.x=ctrl.scale.y=max(.0001,1-d/2.7)
                        ctrl.keyframe_insert(data_path='scale',frame=f)
                    elif k in (SCARF,BAG,TREE,LANTERN,PENNANT,PETAL):
                        a={SCARF:.09,BAG:.052,TREE:.018,LANTERN:.055,PENNANT:.05,PETAL:.72}[k]
                        freq=4 if k==SCARF else 3
                        ctrl.rotation_euler.z=a*sin(freq*t)
                        ctrl.keyframe_insert(data_path='rotation_euler',frame=f)
                        if k==PETAL:
                            ctrl.location=point+V((.5*sin(t),1.24*(cos(t)-1),0))
                            ctrl.keyframe_insert(data_path='location',frame=f)
                    elif k in (FOIL,CURL):
                        # Wrap off camera; the ribbon is always modelled on both sides.
                        rise=(y+72+j*speed)%864-72
                        drift=(43 if k==CURL else 29)*(sin(3*t+phase)-sin(phase))
                        ctrl.location=point+V((drift*UNIT,(y-rise)*UNIT,0))
                        ctrl.rotation_euler=(.51*sin(4*t),3*t,.85*sin(3*t))
                        for field in ('location','rotation_euler'):
                            ctrl.keyframe_insert(data_path=field,frame=f)
                    elif k in (SWELL,REFLECTION,SAILER,TRAIL):
                        # The moving mirror and hull share the waterline pivot.
                        # A short seamless excursion for scrubbing the Blender timeline.
                        if k in (SAILER,TRAIL):
                            dx=12*sin(t)
                            dy=.82*(sin(3*t+phase)-sin(phase))
                            ctrl.rotation_euler.z=.033*sin(3*t)*(1 if k==SAILER else -1)
                            ctrl.keyframe_insert(data_path='rotation_euler',frame=f)
                        else:
                            dx=(1.7 if k==REFLECTION else 3.1)*(sin(2*t+phase)-sin(phase))
                            dy=.36*sin(3*t)
                        ctrl.location=point+V((dx*UNIT,dy*UNIT,0))
                        ctrl.keyframe_insert(data_path='location',frame=f)
                    else:
                        a={STEAM:.17,BUBBLE:.036,CHILLI:.018,BOAT:.009,BROTH:.014,RIPPLE:.023}[k]
                        ctrl.location=point+V((a*sin(t*3),a*(sin(phase+t*5)-sin(phase)),0))
                        if k==RIPPLE:
                            ctrl.scale.x=ctrl.scale.y=1+.56*sin(t*5)
                            ctrl.keyframe_insert(data_path='scale',frame=f)
                        ctrl.keyframe_insert(data_path='location',frame=f)
            ctrl=anchors[key];ob.parent=ctrl
            ob.matrix_parent_inverse=Matrix.Translation(-point)
            if k in (SCARF,EYE,LASH,BAG,TREE,LANTERN,PENNANT):ctrl.location=point
        sc.frame_set(1)
