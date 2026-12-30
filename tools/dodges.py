"""Blender 5.3 • animate the three game rigs, sample their actual pivot transforms.
Run from the project directory with blender -b -t 4 -P tools/dodges.py
Each take has 29 samples. Translation along the floor belongs to the simulation.
"""
import bpy, math, struct, sys
from mathutils import Vector, Matrix
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=120
scene.frame_start=1
scene.frame_end=89
bpy.context.preferences.filepaths.save_version=0
parts=['','Torso','Cap','ArmL','ArmR','FootL','FootR','Scarf']
C=Matrix.Rotation(math.pi/2,4,'X')
rigs=[]
for player,name in enumerate(('Bolete','Morel','Jade')):
    bpy.ops.import_scene.gltf(filepath=str(root/'mini'/f'{name}.glb'))
    def node(n):return bpy.data.objects[name+('_'+n if n else '')]
    body=[node(n) for n in parts]
    bases=[n.location.copy() for n in body]
    track=bpy.data.objects.new('Lane '+name,None)
    scene.collection.objects.link(track)
    track.location.x=(player-.5)*3.5
    node('').parent=track
    geos=[]
    for ob in list(node('').children_recursive):
        if ob.type!='MESH':continue
        if any(k in ob.name for k in ['Loose','Drip','Bruise','Grimace','Cheek']):
            ob.hide_set(True);ob.hide_render=True;continue
        v=np.empty(len(ob.data.vertices)*3,dtype=np.float32)
        ob.data.vertices.foreach_get('co',v)
        geos.append((ob,v.reshape(-1,3)))
    rigs.append((track,body,bases,geos))

# Frame, dive angle, bank, waist scale, clearance, knee tuck, arm pitch,
# arm inward sweep, shoulder twist, split stride and cap follow-through (radians).
takes={
 '01  Pounce / 前扑':[
 (0,0,0,1,0,0,-.34,.06,0,0,-.09),
 (4,.13,.05,.81,.005,.04,.35,.29,-.14,.19,-.20),
 (9,.75,.14,.92,.049,.28,-.85,-.06,-.26,.30,-.22),
 (14,1.06,.18,.94,.077,.33,-1.14,-.21,-.16,.24,-.24),
 (19,.91,.13,.90,.038,.31,-1.02,-.18,.12,.28,.06),
 (24,.27,-.07,.77,0,.16,-.58,.21,.16,.19,.13),
 (28,0,0,1,0,0,-.34,.06,0,0,-.09)],
 '02  Shoulder roll / 抱膝翻滚':[
 (0,0,0,1,0,0,-.34,.06,0,0,-.09),
 (4,.34,-.14,.79,0,.22,-.52,-.49,.32,.08,.01),
 (8,1.24,-.26,.78,.03,.46,-.71,-.81,.48,.12,.14),
 (14,3.141593,-.24,.82,.025,.56,-.71,-.86,.22,.04,.19),
 (20,5.13,-.10,.78,.04,.48,-.58,-.66,-.20,-.12,.07),
 (24,6.06,.07,.75,0,.16,-.21,.13,-.20,-.20,-.20),
 (28,math.tau,0,1,0,0,-.34,.06,0,0,-.09)],
 '03  Low slide / 压身滑步':[
 (0,0,0,1,0,0,-.34,.06,0,0,-.09),
 (4,.11,-.19,.84,0,.05,.19,.19,.18,.19,-.11),
 (9,-.35,-.45,.81,0,.13,-.25,.46,.56,.44,.11),
 (14,-.46,-.59,.74,0,.18,-.48,.48,.73,.51,.26),
 (19,-.37,-.52,.76,0,.14,-.33,.30,.64,.44,.20),
 (24,.12,-.19,.83,0,.09,-.27,.06,.31,.16,-.18),
 (28,0,0,1,0,0,-.34,.06,0,0,-.09)]}
def key(ob,frame):
    for p in ('location','rotation_euler','scale'):ob.keyframe_insert(p,frame=frame)
for ti,(name,poses) in enumerate(takes.items()):
    base=1+ti*30
    scene.timeline_markers.new(name,frame=base)
    for j,p,r,sy,h,k,arm,sweep,twist,split,cap in poses:
        for track,body,bases,geos in rigs:
            def pose(i,x=0,y=0,z=0,rx=0,ry=0,rz=0,scale=1):
                ob=body[i]
                ob.rotation_mode='XYZ'
                ob.location=bases[i]+Vector((x,-z,y))
                ob.rotation_euler=(rx,-rz,ry)
                ob.scale=(1,1,scale)
                key(ob,base+j)
            pose(0,y=h,rx=p*(.81 if ti==0 else 1),rz=r,scale=sy)
            pose(1,y=-.11*k,ry=twist*(.48 if ti==2 else 1),rx=.25*k)
            pose(2,rx=cap,rz=-r*.32)
            for side in (1,-1):
                # Fan the gloves outside the cap on the dive. In the roll
                # keep them over the cheeks and the knees in front of the belt.
                reach=min(1,k/.30) if ti==0 else 0
                guard=min(1,k/.45) if ti==1 else 0
                pitch=arm+.43*guard+.62*reach
                pitch+=side*split*(1.1 if ti==2 else .42)
                pose(3+(side<0),x=side*(.16*reach+.055*guard),y=-.08*reach,
                     rx=pitch,ry=side*(sweep+.56*reach+.47*guard),rz=side*k*.25)
                pose(5+(side<0),x=side*k*.08,y=k*.66+max(0,side*split)*.14,z=side*split+(.98 if ti==1 else .22)*k,rx=.85*k-side*split*1.44)
            pose(7,rx=-k*.95,ry=split,rz=r*.88)

# Bake a separate ground envelope for each cap, glove and shoe geometry.
# Offset the body about its centre to prevent orbiting around the feet in a roll.
data=bytearray(b'DGE2')
for track,body,bases,geos in rigs:
    for ti in range(3):
        samples=[]
        for j in range(29):
            frame=ti*30+j+1
            scene.frame_set(frame)
            ob=body[0]
            lowest=min(float(np.min(v@np.array(o.matrix_world[2][:3],dtype='f')+o.matrix_world[2][3])) for o,v in geos)
            delta=ob.location.z-lowest
            centre=ob.matrix_local.to_3x3()@Vector((0,0,1.04))
            samples.append((frame,Vector((-centre.x,-centre.y,ob.location.z+delta))))
        for frame,loc in samples:
            body[0].location=loc
            body[0].keyframe_insert('location',frame=frame)
        for j in range(29):
            scene.frame_set(ti*30+j+1)
            for ob,offset in zip(body,bases):
                M=C.inverted()@Matrix.Translation(-offset)@ob.matrix_local@C
                # Local transforms fit in [-4,4). Thirteen fractional bits
                # keep the three rigs smaller than two unquantized takes.
                data.extend(struct.pack('<12h',*(round(8192*M[r][c]) for c in range(4) for r in range(3))))
assert len(data)==4+3*3*29*len(parts)*24
target=root/'mini'/'Dodge.bin'
if '--verify' in sys.argv:
    assert target.read_bytes()==data,'Dodge.bin stale'
else:
    target.write_bytes(data)
    scene.frame_set(15)
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'models'/'Dodges.blend'),compress=True)
print('Dodge.bin',len(data),'bytes, 3 rigs x 3 clips x 29 frames')
