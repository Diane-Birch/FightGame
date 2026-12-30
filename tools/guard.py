"""Blender 5.3.1: face guard, gold-edged enamel mushroom shield and breakaway pieces.
Rebuild after Dodges.blend. The runtime reads geometry, arm poses and shard tracks.
"""
from pathlib import Path
from mathutils import Matrix,Vector
import bpy, math, struct
from math import sin,cos,pi
root=Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(root/'models'/'Dodges.blend'))
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.frame_set(1)
scene.frame_start,scene.frame_end,scene.render.fps=1,88,30
scene.timeline_markers.clear()
for f,n in [(1,'架拳'),(7,'护脸'),(10,'受力'),(19,'裂纹'),(32,'右上角脱落'),(45,'开裂'),(58,'左侧脱落'),(71,'破防')]:
    scene.timeline_markers.new(n,frame=f)
C=Matrix.Rotation(pi/2,4,'X')
names=['','Torso','Cap','ArmL','ArmR','FootL','FootR','Scarf']
data=bytearray(b'GRD1')
for name in ['Bolete','Morel']:
    scene.frame_set(1)
    bones=[bpy.data.objects[name+('_'+n if n else '')] for n in names]
    bases=[ob.location.copy() for ob in bones]
    bases[0].zero()
    for ob in bones:ob.animation_data_clear()
    for frame,up,hit in [(1,0,0),(4,.61,0),(7,1,0),(10,1,1),(15,1,0),(71,1,0),(77,0,1),(88,0,0)]:
        def key(i,x=0,y=0,z=0,rx=0,ry=0,rz=0):
            ob=bones[i]
            ob.location=bases[i]+Vector((x,-z,y))
            ob.rotation_mode='XYZ'
            ob.rotation_euler=(rx,-rz,ry)
            ob.scale=(1,1,1)
            ob.keyframe_insert('location',frame=frame)
            ob.keyframe_insert('rotation_euler',frame=frame)
        key(0,z=-.065*hit)
        key(1,y=-.062*up-.034*hit,rx=-.052*up-.09*hit,rz=.032*hit)
        key(2,y=.043*up,rx=-.09-.205*up-.065*hit)
        for side in (1,-1):
            key(3+(side<0),x=-side*.043*up,y=up*(.106+side*.02)+.04*hit,z=.073*up,
                rx=-.34-up*(.16+side*.038)+.08*hit,ry=side*(.06-.84*up-.03*hit),rz=side*.12*up)
            key(5+(side<0),x=side*.072*up,z=side*.135*up,ry=side*.12*up)
        key(7,ry=-.39*up,rz=-.17*hit)
    for frame in (1,4,7,10):
        scene.frame_set(frame)
        for ob,base in zip(bones,bases):
            M=C.inverted()@Matrix.Translation(-base)@ob.matrix_local@C
            data.extend(struct.pack('<12f',*(M[r][c] for c in range(4) for r in range(3))))
for act in list(bpy.data.actions):
    if not act.users:bpy.data.actions.remove(act)

# Each boundary is shared by its neighbours. Jagged seams therefore fit together
# exactly on a pristine shield, even after vertex quantization.
outer=[(0,.77),(.38,.63),(.65,.49),(.62,.035),(.50,-.34),(.29,-.58),(0,-.78),(-.29,-.58),(-.5,-.34),(-.62,.035),(-.65,.49),(-.38,.63)]
rings=[(0,.163,0),(.26,.152,.025),(.42,.134,-.035),(.55,.119,.042),(.68,.098,-.03),(.79,.079,.021),(.835,.071,0),(.866,.096,0),(.948,.077,0),(1,.018,0),(1,-.055,0)]
colours=['074657','158583','0C666E','074855','052A40','77E5D6','451823','FFE8A2','CB731D','32111A']
def point(i,j):
    x,y=outer[i%12];r,z,w=rings[j];w*=1 if i%2 else -1
    return Vector((x*r+y*w,y*r-x*w,z))
def tri(a,b,c,color):
    if (b-a).cross(c-a).length<1e-6:return
    triangles.append((a,b,c,color))
def quad(a,b,c,d,color):
    tri(a,b,c,color);tri(a,c,d,color)
def plate(profile,z,colour):
    # Raised ivory enamel and a shadow flange inside the badge.
    mx=sum(p[0] for p in profile)/len(profile)
    my=sum(p[1] for p in profile)/len(profile)
    for i,(x,y) in enumerate(profile):
        u,v=profile[i-1]
        a,b=Vector((u,v,z)),Vector((x,y,z))
        tri(Vector((mx,my,z+.026)),a,b,colour)
        seam(a,b,.009,'39121A',.005)
        quad(a,b,Vector((x,y,z-.043)),Vector((u,v,z-.043)),'985129')
def seam(a,b,w,col,rise):
    tangent=b-a;d=Vector((-tangent.y,tangent.x,0)).normalized()*w
    p,q=a+Vector((0,0,rise)),b+Vector((0,0,rise))
    quad(p-d,p+d,q+d,q-d,col)
groups=[]
for i in range(12):
    triangles=[]
    for j,col in enumerate(colours):
        if j<5 and i%3==1:col=['138184','189490','0F8083','096974','064758'][j]
        quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),col)
    # Engraved double key line, attached to each breakaway segment.
    # Opening a seam removes the correct portion of the chasing as well.
    for j,w,col in [(6,.012,'2E0F1A'),(8,.014,'581D1B'),(9,.013,'240F1D')]:
        seam(point(i,j),point(i+1,j),w,col,.012)
    if i%3!=1:
        for k in range(3):
            p=point(i,3).lerp(point(i+1,3),.11+.13*k)
            q=point(i,4).lerp(point(i+1,4),.34+.16*k)
            delta=q-p
            mid=p.lerp(q,.54)+Vector((-delta.y,delta.x,0))*.11
            off=Vector((0,0,.008))
            tri(p+off,q+off,mid+off,'08203A')
    # Bronze interior at the open rim of a missing shard.
    for h in (i,i+1):
        for j in range(9):
            a,b=point(h,j),point(h,j+1)
            quad(a,b,Vector((b.x,b.y,-.055)),Vector((a.x,a.y,-.055)),'7E421D')
    tri(Vector((0,0,-.055)),point(i,10),point(i+1,10),'A45A23')
    groups.append(('Panel %02d'%i,0,2 if i in (1,2) else 4 if i in (8,9) else 5,triangles))
triangles=[]
plate([(-.11,-.20),(-.076,.035),(.076,.035),(.11,-.20),(0,-.245)],.195,'FFCF6C')
plate([(-.30,-.017),(-.253,.112),(-.16,.207),(-.048,.25),(.065,.25),(.18,.19),(.266,.098),(.30,-.017)],.204,'FFF0B3')
groups.append(('Gilded mushroom',0,5,triangles))
for i,stage in [(1,1),(7,1),(3,2),(11,3),(5,3),(8,4),(10,4)]:
    triangles=[]
    for j in range(2,9):
        a,b=point(i,j),point(i,j+1)
        seam(a,b,.026,'391727',.025)
        seam(a,b,.009,'FF9B3A',.031)
    a=point(i,4);b=point(i-1 if i%2 else i+1,5).lerp(point(i,5),.56)
    seam(a,b,.021,'441923',.026)
    groups.append(('Fracture %02d'%i,stage,5,triangles))
mats={}
def material(col):
    if col not in mats:
        m=bpy.data.materials.new(col)
        m.diffuse_color=tuple((v/255)**2.2 for v in bytes.fromhex(col))+(1,)
        mats[col]=m
    return mats[col]
def blenderVec(p):return Vector((p.x,-p.z,p.y))
def gameVec(p):return Vector((p.x,p.z,-p.y))
data.extend(struct.pack('<I',len(groups)))
for i,(title,start,end,tris) in enumerate(groups):
    mesh=bpy.data.meshes.new(title)
    pts=[blenderVec(v) for a,b,c,col in tris for v in (a,b,c)]
    ctr=sum(pts,Vector())/len(pts)
    mesh.from_pydata([p-ctr for p in pts],[],[(k,k+1,k+2) for k in range(0,len(pts),3)])
    palette=list(dict.fromkeys(t[3] for t in tris))
    for col in palette:mesh.materials.append(material(col))
    for face,t in zip(mesh.polygons,tris):face.material_index=palette.index(t[3])
    mesh.update()
    ob=bpy.data.objects.new(title,mesh)
    scene.collection.objects.link(ob)
    ob.parent=bpy.data.objects['Lane Bolete']
    base=ctr+Vector((0,-1.015,1.24))
    first=6+start*13 if start else 1
    pop=6+end*13
    ob.location=base
    for frame,visible in [(1,not start),(max(1,first-1),not start),(first,True),(pop-1,True)]:
        ob.scale=(1,1,1) if visible else (0,0,0)
        ob.keyframe_insert('scale',frame=frame)
    data.extend(struct.pack('<BBH3f',start,end,len(tris)*3,*gameVec(ctr)))
    for j in range(5):
        t=j/4
        side=1 if ctr.x>0 else -1
        ob.location=base+Vector(((ctr.x*1.2+side*.18)*t,-(.2+.11*(i%4))*t,(1.09+ctr.z*.93)*t-2.98*t*t))
        ob.rotation_euler=((1.35+.28*(i%5))*t,-side*2.6*t,side*.85*t)
        ob.scale=(1-.95*t**4,)*3 if not start else (0,0,0)
        frame=pop+j*4
        for prop in ('location','rotation_euler','scale'):ob.keyframe_insert(prop,frame=frame)
        data.extend(struct.pack('<7f',*gameVec(ob.location-base),ob.rotation_euler.x,ob.rotation_euler.z,-ob.rotation_euler.y,ob.scale.x))
    for face in mesh.polygons:
        normal=gameVec(face.normal)
        if normal.z<0:normal.negate()
        rgb=[round(255*c) for c in mesh.materials[face.material_index].diffuse_color[:3]]
        for idx in face.vertices:
            v=gameVec(mesh.vertices[idx].co)
            data.extend(struct.pack('<3h3b3B',*(round(p*12000) for p in v),*(round(p*127) for p in normal),*rgb))
    clone=ob.copy();clone.name='Morel '+title
    clone.parent=bpy.data.objects['Lane Morel']
    scene.collection.objects.link(clone)
scene.frame_set(7)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':area.spaces.active.shading.color_type='MATERIAL'
(root/'mini'/'Guard.bin').write_bytes(data)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'models'/'Guard.blend'),compress=True)
print('Guard.bin',len(data),'bytes',len(groups),'submeshes')