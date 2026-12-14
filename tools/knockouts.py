"""Author the non-cinematic defeat takes on the existing Blender fighter rigs.
Run Blender from the project root. Exported matrices are local to the GLB pivots.
The game maps the launch trajectory to the arena, camera and hit direction.
"""
from pathlib import Path
import bpy, math, struct
from mathutils import Vector, Matrix
import numpy as np

root=Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(root/'models'/'Dodges.blend'))
scene=bpy.context.scene
scene.frame_set(1)
scene.frame_start,scene.frame_end,scene.render.fps=1,59,42
bpy.context.preferences.filepaths.save_version=0
scene.timeline_markers.clear()
scene.timeline_markers.new('01  Knockdown / 仰倒',frame=1)
scene.timeline_markers.new('02  Ultimate / 奥义击飞',frame=31)
C=Matrix.Rotation(math.pi/2,4,'X')
names=['','Torso','Cap','ArmL','ArmR','FootL','FootR','Scarf']
rigs=[]
for name in ('Bolete','Morel'):
    bones=[bpy.data.objects[name+('_'+n if n else '')] for n in names]
    bases=[ob.location.copy() for ob in bones]
    bases[0].zero()
    for ob,base in zip(bones,bases):
        ob.animation_data_clear()
        ob.location=base
        ob.rotation_mode='XYZ'
        ob.rotation_euler=(0,0,0)
        ob.scale=(1,1,1)
    geom=[]
    for ob in bones[0].children_recursive:
        if ob.type!='MESH' or ob.hide_render:continue
        v=np.empty(len(ob.data.vertices)*3,dtype='f')
        ob.data.vertices.foreach_get('co',v)
        geom.append((ob,v.reshape(-1,3)))
    rigs.append((bones,bases,geom))
for act in list(bpy.data.actions):
    if not act.users:bpy.data.actions.remove(act)
# frame, backward pitch, bank, cap drag, arm swing, spread, knee lift, shoe angle
takes=[
 [(0,0,0,-.09,-.34,.06,0,0),
  (3,-.19,.05,-.22,.11,.34,.02,.08),
  (7,-.52,.12,-.31,.54,.69,.13,.26),
  (12,-1.12,.16,-.04,.49,.86,.25,-.35),
  (15,-1.59,.07,.18,.27,1.03,.16,-.42),
  (18,-1.38,-.04,-.09,.41,.91,.08,.17),
  (22,-1.56,.01,.05,.29,1.06,.01,-.05),
  (28,-1.54,.01,.02,.30,1.02,0,0)],
 [(0,0,0,-.09,-.34,.06,0,0),
  (3,-.24,.11,-.27,.32,.29,.08,.2),
  (7,-1.03,.25,-.15,.84,.63,.29,.52),
  (13,-2.78,.48,.24,-.24,.89,.44,-.56),
  (19,-4.43,.63,.10,-.91,.46,.15,.17),
  (24,-5.64,.77,-.21,.26,.73,.32,.51),
  (28,-6.43,.92,-.07,.73,.99,.24,.24)]]
for take,keys in enumerate(takes):
    for j,pitch,bank,cap,arm,spread,knee,shoe in keys:
        frame=1+take*30+j
        for bones,bases,geom in rigs:
            def key(i,rx=0,ry=0,rz=0,up=0,forward=0):
                ob=bones[i]
                ob.location=bases[i]+Vector((0,-forward,up))
                ob.rotation_euler=(rx,-rz,ry)
                ob.keyframe_insert('location',frame=frame)
                ob.keyframe_insert('rotation_euler',frame=frame)
            key(0,pitch,0,bank)
            key(1,-knee*.26,bank*.22,-bank*.14)
            key(2,cap,0,-bank*.45)
            for sign in (1,-1):
                key(3+(sign<0),arm+sign*knee*.73,sign*spread,sign*knee*.44)
                key(5+(sign<0),shoe+sign*knee,0,sign*knee*.48,knee*(1+sign*.23),sign*knee*.44)
            key(7,-knee*1.1,bank*.63,-knee)
data=bytearray(b'KOT1')
for bones,bases,geom in rigs:
    for take in range(2):
        locs=[]
        for j in range(29):
            t=j/28
            frame=1+take*30+j
            scene.frame_set(frame)
            centre=bones[0].matrix_local.to_3x3()@Vector((0,0,1.11))
            if take:
                # Centre of mass stays on the flight path regardless of tumbling.
                z=1.11-centre.z
            else:
                low=min(float(np.min(v@np.array(ob.matrix_world[2][:3],dtype='f')+ob.matrix_world[2][3])) for ob,v in geom)
                bounce=.093*math.sin(math.pi*(j-15)/7) if 15<j<22 else 0
                z=bones[0].location.z-low+bounce
            locs.append((frame,Vector((-centre.x,-centre.y,z))))
        for frame,loc in locs:
            bones[0].location=loc
            bones[0].keyframe_insert('location',frame=frame)
        for j in range(29):
            scene.frame_set(1+take*30+j)
            for ob,base in zip(bones,bases):
                M=C.inverted()@Matrix.Translation(-base)@ob.matrix_local@C
                data.extend(struct.pack('<12f',*(M[r][c] for c in range(4) for r in range(3))))
    # Preview full travel in the editor on a separate parent, outside the joint bake.
    lane=bones[0].parent
    for j in range(29):
        t=j/28
        lane.location.y=.46*(1-(1-t)**3)
        lane.location.z=0
        lane.keyframe_insert('location',frame=1+j)
        lane.location.y=10.8*t
        lane.location.z=4*t+2.1*t*(1-t)
        lane.keyframe_insert('location',frame=31+j)
assert len(data)==44548
(root/'mini'/'Knockout.bin').write_bytes(data)
scene.frame_set(12)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'models'/'Knockouts.blend'),compress=True)
print('Knockout.bin',len(data),'bytes, 2 rigs, 2 takes, 29 samples per take')
