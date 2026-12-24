# Run with the high-detail Blender scene loaded.
import bpy, os
from mathutils import Vector
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sc=bpy.context.scene
sc.render.resolution_x=sc.render.resolution_y=196
sc.cycles.samples=9
sc.render.film_transparent=True
cam=sc.camera
cam.data.type='ORTHO'
for ob in sc.objects:
    if ob.type=='MESH' and (ob.parent is None or ob.parent.name=='Floor'):ob.hide_render=True
def portrait(name):
    red=name=='Bolete'
    for tag in ['Bolete','Morel']:bpy.data.collections[tag].hide_render=tag!=name
    x=-1.47 if red else 1.4
    cam.data.ortho_scale=2.34 if red else 2.65
    cam.location=(x,-9,2.12)
    cam.rotation_euler=(Vector((x,0,1.49 if red else 1.79))-cam.location).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=str(root/'work'/(name+'-preview.png'))
    bpy.ops.render.render(write_still=True)
portrait('Bolete')
portrait('Morel')
bpy.data.collections['Bolete'].hide_render=False
bpy.data.collections['Morel'].hide_render=True
sc.render.resolution_x=sc.render.resolution_y=512
sc.render.film_transparent=False
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.09,.67,.8,1)
sc.world.node_tree.nodes.get('Background').inputs[1].default_value=1.2
cam.location=(-1.31,-9,2.54)
cam.data.ortho_scale=2.54
cam.rotation_euler=(Vector((-1.40,0,1.41))-cam.location).to_track_quat('-Z','Y').to_euler()
sc.render.filepath=str(root/'art'/'Icon.png')
bpy.ops.render.render(write_still=True)
