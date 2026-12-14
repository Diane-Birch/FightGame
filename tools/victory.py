"""Blender 5.3.1. Key two original victory gestures on the shipped fighter rigs.
Run from the source root: blender -b -P tools/victory.py
The root faces the camera. Runtime yaw handles both sides of the arena.
"""
import bpy, math, struct, sys
from mathutils import Vector
from pathlib import Path
root=Path(__file__).resolve().parents[1]
parts=['','Torso','Cap','ArmL','ArmR','FootL','FootR','Scarf']
names=('Bolete','Morel')
def obj(name,p):
    return bpy.data.objects[name+('_'+p if p else '')]
def setup():
    bpy.ops.wm.open_mainfile(filepath=str(root/'models'/'Dodges.blend'))
    scene=bpy.context.scene
    scene.frame_set(1)
    scene.frame_start,scene.frame_end,scene.render.fps=1,31,30
    scene.timeline_markers.clear()
    for k,n in [(1,'收势'),(6,'蓄力'),(13,'腾空 / 转身'),(20,'落地 / 亮拳'),(31,'定格')]:
        scene.timeline_markers.new(n,frame=k)
    for name in names:
        for part in parts:
            b=obj(name,part)
            b.animation_data_clear()
            if not part:b.location=(0,0,0)
            b['rest']=list(b.location)
            b.rotation_mode='XYZ'
        for side in 'LR':obj(name,'Glove'+side).animation_data_clear()
    for act in list(bpy.data.actions):
        if not act.users:bpy.data.actions.remove(act)
    # Bolete: a dip, jump with both fists in a V, soft landing and second pump.
    # frame, flex, reach, knee bend, cap lag, twist, bank
    for j,flex,reach,knee,lag,twist,lean in [
        (0, 0,0,0,0,0,0),(4,-.164,-.24,.04,.18,-.13,-.04),
        (7,.018,.55,.12,-.12,.06,.035),(11,.049,1,.28,-.22,.11,.055),
        (14,.045,.98,.25,-.13,-.035,-.035),(18,-.044,.69,.045,.09,-.07,-.044),
        (19,-.075,.58,0,.14,-.06,-.03),(21,-.16,.38,0,.23,-.06,-.055),
        (25,.052,1,0,-.22,.076,.045),(28,.028,.91,0,-.11,.055,.029),
        (30,.036,.94,0,-.14,.052,.026)]:
        name='Bolete'
        key(name,j,'Torso',up=flex,yaw=twist,bank=lean,pitch=-.08*reach-.42*flex)
        key(name,j,'Cap',up=.036*reach,bank=-lean*.9,pitch=-.16+lag)
        key(name,j,'Scarf',yaw=-.48*reach,bank=-1.65*knee,pitch=lag*1.4)
        for side,p in [(1,'L'),(-1,'R')]:
            r=reach*(1-.045*side)
            key(name,j,'Arm'+p,x=.10*r*side,up=.29*r,z=.02*r,
                pitch=-.34-1.045*r,yaw=side*(.06+.46*r),bank=-side*.365*r,stretch=1+.60*r)
            key(name,j,'Foot'+p,x=side*(.27*knee+.038*reach),up=knee*(1+.22*side),z=knee*side,
                pitch=-1.47*knee*side,yaw=side*.17*reach)
    # Key the ballistic arc at the native 30 fps. No hovering at toe-off.
    for j in range(31):
        t=max(0,min(1,(j-5)/14))
        key('Bolete',j,'',up=4*.40*t*(1-t))
    # Morel: step wide, draw the gloves across the chest, pivot into a diagonal
    # salute with the other glove resting on the sash. Settle with a small nod.
    for j,step,coil,point,bank,twist,cap in [
        (0,0,0,0,0,0,0),(4,.12,.47,0,.026,-.14,.076),
        (8,.56,1,0,-.07,-.44,.18),(11,.89,.87,.12,-.12,-.26,.085),
        (15,1,.1,.83,.066,.19,-.21),(18,1,0,1,.137,.32,-.245),
        (22,1,0,.90,.087,.245,-.04),(26,1,0,.945,.109,.268,-.15),
        (30,1,0,.94,.106,.271,-.125)]:
        name='Morel'
        key(name,j,'',x=-.065*step,yaw=-.46*step)
        key(name,j,'Torso',up=-.108*coil+.035*point,yaw=twist,bank=bank,pitch=.18*coil-.085*point)
        key(name,j,'Cap',bank=-bank*.48,yaw=.17*step,pitch=-.12+cap)
        key(name,j,'Scarf',yaw=.43*coil-.71*point,bank=.5*coil-.38*point,pitch=1.55*cap)
        key(name,j,'ArmL',x=.12*point-.115*coil,up=.17*point+.045*coil,
            yaw=.06-1.11*coil+.61*point,bank=-.65*point,pitch=-.34-.31*coil-.98*point,stretch=1+.59*point)
        key(name,j,'ArmR',x=.095*coil-.052*point,up=-.046*point,
            yaw=-.06+1.19*coil-.31*point,bank=.24*point,pitch=-.34+.48*coil+.78*point)
        lift=.15*math.sin(step*math.pi)
        key(name,j,'FootL',x=.275*step,up=lift,z=.082*step,pitch=-lift*1.55,yaw=.29*step)
        key(name,j,'FootR',x=-.086*step,z=-.17*step,yaw=-.28*step)
    scene.frame_set(18)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'models'/'Victory.blend'),compress=True)
def key(name,j,p,x=0,up=0,z=0,yaw=0,bank=0,pitch=0,stretch=1):
    ob=obj(name,p)
    ob.location=Vector(ob['rest'])+Vector((x,-z,up))
    ob.rotation_euler=(pitch,-bank,yaw)
    ob.scale=(1,stretch,1)
    for field in ('location','rotation_euler','scale'):ob.keyframe_insert(field,frame=j+1)
    if p.startswith('Arm'):
        glove=obj(name,'Glove'+p[-1])
        glove.scale=(1,1/stretch,1)
        glove.keyframe_insert('scale',frame=j+1)
def bake():
    data=bytearray(b'VIC1')
    for name in names:
        for j in range(31):
            bpy.context.scene.frame_set(j+1)
            for p in parts:
                ob=obj(name,p)
                loc=ob.location-Vector(ob['rest'])
                e=ob.rotation_euler
                values=(loc.x,loc.z,-loc.y,e.z,-e.y,e.x,ob.scale.y)
                data.extend(struct.pack('<7h',*(round(v*16384) for v in values)))
    assert len(data)==6948
    return data
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if not args:setup()
target=root/'mini'/'Victory.bin'
blob=bake()
if '--verify' in args:assert target.read_bytes()==blob
else:target.write_bytes(blob)
print('Victory.bin',len(blob),'bytes | 2 fighters x 31 frames x 8 pivots')