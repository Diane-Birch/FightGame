"""Export just the nine orthographic camera rigs; share the actual game meshes.
Run with blender -b --factory-startup -P tools/views.py [-- --verify].
"""
from pathlib import Path
import bpy,sys,struct
from mathutils import Vector,Matrix
root=Path(__file__).resolve().parents[1]
out=bytearray(b'CAM1')
# Both glTF and POT2 store X right, Y up, Z towards the camera.
basis=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
def write(key,obj,cam,size,span,dx=0):
    # Coordinates in the original square camera's pixel space; no render step.
    align=Matrix.Diagonal((size/span,-size/span,size/span,1))
    align.translation=(size/2-dx,size/2,0)
    model=align@cam.inverted()@obj.matrix_world@basis
    buf=key.encode('ascii')
    out.extend(struct.pack('<B',len(buf))+buf)
    out.extend(struct.pack('<12f',*(a for row in list(model)[:3] for a in row)))
def scene(file):
    bpy.ops.wm.open_mainfile(filepath=str(root/'models'/file),load_ui=False,use_scripts=False)
    bpy.context.view_layer.update()
    return bpy.context.scene

sc=scene('Feast.blend')
for ob in sorted((o for o in sc.objects if 0<=o.get('export_index',99)<7),key=lambda o:o['export_index']):
    k=ob['export_index']
    write('Food'+str(k),ob,sc.camera.matrix_world,224,sc.camera.data.ortho_scale/7,224*(k-3))
sc=scene('Hotpot-v3.blend')
for i,name in enumerate(('Bolete','Morel')):
    x=1.40 if i else -1.47
    pos=Vector((x,-9,2.12));target=Vector((x,0,1.79 if i else 1.49))
    cam=(target-pos).to_track_quat('-Z','Y').to_matrix().to_4x4()
    cam.translation=pos
    # The game combines material slots at each pivot in the low-poly GLB.
    pivots={ob.parent for ob in bpy.data.collections[name].all_objects if ob.type=='MESH' and not ob.hide_render}
    for ob in sorted(pivots,key=lambda o:o.name):
        write(ob.name,ob,cam,196,2.65 if i else 2.34)
dest=root/'mini'/'Views.bin'
print('Views:',len(out),'bytes')
if '--verify' in sys.argv:assert out==dest.read_bytes()
else:dest.write_bytes(out)
