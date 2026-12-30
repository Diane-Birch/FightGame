"""Blender: create a lacquered match drum with a raised mushroom seal.
blender -b --factory-startup --python-exit-code 2 -P tools/drum.py
"""
import bpy
from math import pi, cos, sin
from pathlib import Path
from mathutils import Vector, Quaternion

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
gold, light, dark = 'cb7227', 'ffdc86', '31131e'
jade, mint, red, cream = '056866', '4cd8b3', 'ca2119', 'ffe2b5'
parts = []

# Design in game coordinates: X right, Y up, Z towards viewer.
def pos(v):
    x,y,z = v
    return Vector((x,-z,y))

def finish(color, name):
    o=bpy.context.object
    o.name=name
    mesh=o.data
    for layer in list(mesh.uv_layers):mesh.uv_layers.remove(layer)
    attr=mesh.color_attributes.new(name='Enamel', type='BYTE_COLOR', domain='POINT')
    rgb=[int(color[i:i+2],16)/255 for i in (0,2,4)]
    for pt in attr.data:
        pt.color_srgb=(*rgb,1)
    for face in mesh.polygons:
        face.use_smooth=True
    parts.append(o)
    return o

def ball(name, center, radius, color, angle=0, n=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=n,ring_count=n//2,location=pos(center))
    o=finish(color,name)
    o.scale=(radius[0],radius[2],radius[1])
    o.rotation_euler[1]=-angle
    return o

def rod(name,a,b,r,col,r2=None):
    a,b=pos(a),pos(b)
    bpy.ops.mesh.primitive_cone_add(vertices=16,radius1=r,radius2=r if r2 is None else r2,
        depth=(b-a).length,location=(a+b)*.5)
    o=finish(col,name)
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    for face in o.data.polygons:
        face.use_smooth=len(face.vertices)==4

def ring(radius,wire,z,color):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius,minor_radius=wire,
        major_segments=64,minor_segments=8,location=pos((0,0,z)),rotation=(pi/2,0,0))
    finish(color,'Chased brass')

for s in [-1,1]:
    rod('Drumstick',(-s*.76,-.9,-.28),(s*.94,1.12,-.28),.051,gold,.073)
    rod('Silk grip',(-s*.81,-.96,-.28),(-s*.48,-.57,-.28),.073,jade)
    ball('Mallet',(s*.92,1.09,-.28),(.145,.206,.145),red,-s*.69)
    ball('Grip cap',(-s*.81,-.96,-.28),(.087,.087,.087),light)
    ball('Gilt collar',(s*.82,.97,-.28),(.145,.044,.145),light,-s*.69)
    ball('Ear',(s*.997,-.02,0),(.129,.135,.122),gold)
    ball('Jade pin',(s*1.025,-.019,.095),(.081,.09,.052),mint)
    rod('Silk knot',(s*1.023,-.05,0),(s*1.023,-.39,0),.022,dark)
    for y,c,r in [(-.26,jade,.082),(-.35,light,.062)]:
        ball('Bead',(s*1.023,y,.003),(r,r,r),c)
    for i in range(-2,3):
        rod('Fringe',(s*1.023+i*.036,-.77+.014*abs(i),.02),
            (s*1.023+i*.014,-.39,.02),.031,red if i%2 else 'ff5420',.014)
    ball('Binding',(s*1.023,-.41,.02),(.084,.038,.072),gold)

ball('Lacquer',(0,0,0),(1,1,.45),dark,n=48)
for r,w,z,col in [(.92,.091,-.10,gold),(.93,.077,.088,red),(.911,.068,.176,light),
                  (.813,.098,.226,dark),(.814,.08,.26,red),(.72,.035,.32,gold),
                  (.667,.043,.341,jade),(.613,.017,.367,light)]:
    ring(r,w,z,col)
ball('Skin',(0,0,.285),(.703,.703,.102),'98131b',n=48)
# A cast black lip, small grouped incisions and inlaid radial hammers.
ring(.629,.012,.384,dark)
ring(.772,.019,.322,dark)
for j in range(8):
    for k in range(3):
        a=pi*(j*.25+.058+.015*k)
        r=.574-.014*k
        rod('Chisel',(.521*cos(a),.521*sin(a),.358),
            (r*cos(a+.08),r*sin(a+.08),.351),.009,dark,.0013)
for i in range(24):
    t=i*pi/12
    r=.816
    ball('Stud',(r*cos(t),r*sin(t),.337),(.041,.041,.034),light if i%3 else mint,n=10)
# Three-dimensional cap, spots, fierce brows and cheeks.
ball('Seal shadow',(0,-.155,.39),(.307,.358,.062),dark,n=32)
ball('Stalk',(0,-.145,.415),(.285,.326,.081),cream,n=32)
ball('Cap trim',(0,.178,.413),(.529,.342,.106),gold,n=36)
ball('Vermilion',(0,.18,.449),(.49,.313,.12),red,n=32)
ball('Top spot',(0,.336,.548),(.101,.074,.036),light)
for s in [-1,1]:
    ball('Spot',(s*.273,.239,.546),(.061,.087,.024),cream,-s*.55)
    ball('Brow',(s*.139,-.046,.554),(.132,.043,.037),dark,s*.34)
    ball('Eye',(s*.118,-.148,.493),(.038,.074,.025),dark)
    ball('Rouge',(s*.191,-.232,.485),(.051,.023,.017),'ff763b')
    ball('Cloud',(s*.425,-.238,.39),(.11,.054,.052),light,s*.43)
    ball('Cloud tip',(s*.39,-.304,.391),(.069,.032,.035),gold,s*.43)
ball('Pout',(0,-.278,.492),(.052,.019,.017),dark)

# Keep named, editable solids in the source; bake into one vertex-colour draw.
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'models'/'Drum.blend'),compress=True)
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active=parts[0]
bpy.ops.object.join()
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.context.object.name='Drum.Body'
bpy.ops.export_scene.gltf(filepath=str(root/'mini'/'Drum.glb'),export_format='GLB',
    use_selection=True,export_yup=True,export_texcoords=False,export_vertex_color='ACTIVE',
    export_all_vertex_colors=True,export_animations=False)
