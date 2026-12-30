"""Blender 4.3+. Rebuild the two glove sweeps and their shared 17-frame action."""
from pathlib import Path
from math import sin,cos,pi
import sys,struct,bpy,io
sys.path.insert(0,str(Path(__file__).resolve().parent))
from effect_mesh import write
project=Path(__file__).resolve().parents[1]
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if '--export-only' in args or '--verify' in args:
    scene=bpy.context.scene
    hot=bpy.data.objects['Citrus • socket']
    cold=bpy.data.objects['Ice • socket']
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.frame_start,scene.frame_end=1,17
    scene.render.fps=60
    scene.world=bpy.data.worlds.new('Dusk')
    scene.world.color=(.025,.012,.043)
    scene.render.engine='CYCLES'
    scene.cycles.samples=4
    scene.cycles.use_denoising=False
    scene.render.resolution_x=880
    scene.render.resolution_y=440
    scene.render.resolution_percentage=100
    scene.view_settings.view_transform='Standard'
    scene.timeline_markers.new('Acceleration',frame=2)
    scene.timeline_markers.new('Contact',frame=9)
    scene.timeline_markers.new('Release',frame=15)
    def linear(h):
        return tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1.,)
    def blade(label,height,palette):
        vs=[];indices=[];colors=[]
        # Tapered six-sided nibs with a dark lip and bright core. The two long
        # rails wrap around the cuff, leaving the centre of the glove clear.
        for length,tip,lift,tail,bow,width,depth in [
            (1.24,.13,.21,.04,.157,.048,.16),(.91,.07,-.2,-.19,-.083,.035,.21),
            (.78,-.23,.36,.32,.065,.018,.095),(.56,-.45,-.11,.045,-.027,.019,.245),
            (.74,-.49,.14,.15,.028,.014,.155),(.32,-.85,-.02,-.114,.018,.017,.114),
            (.51,-.71,.36,.285,.034,.012,.151),(.4,-.76,-.25,-.21,-.046,.014,.25)]:
            n=16 if length>.55 else 8
            for j in range(n+1):
                t=j/n
                x=tip-length*(1-t)
                z=tail+(lift-tail)*t+bow*sin(pi*t)
                y=-depth-.094*sin(t*pi)
                w=width*(.019+sin(pi*t)**.72*(.73+1.34*t))
                k=len(vs)
                for h,(dy,dz) in enumerate([(0,1.28),(-.42,.70),(-.84,.17),(-.52,-.67),(0,-1.19),(.62,0)]):
                    vs.append((x,y+dy*w,z+dz*w))
                    dark=linear('1e0d1a')
                    bright=dark if h in (0,4) else linear(palette[[0,1,2,0,0,1][h]])
                    colors.append(tuple(a+(b-a)*min(1,t*1.7) for a,b in zip(dark,bright)))
                if j:
                    for q in range(6):
                        u=k+q;v=k+(q+1)%6
                        indices.append((u-6,v-6,v,u))
                if j==0:indices.append(tuple(reversed(range(k,k+6))))
                if j==n:indices.append(tuple(range(k,k+6)))
        mesh=bpy.data.meshes.new(label)
        mesh.from_pydata(vs,[],indices)
        mesh.update()
        assert not mesh.validate()
        tint=mesh.color_attributes.new('Tint','FLOAT_COLOR','POINT')
        for d,c in zip(tint.data,colors):d.color=c
        root=bpy.data.objects.new(label+' • socket',None)
        root.location.z=height
        scene.collection.objects.link(root)
        ob=bpy.data.objects.new(label,mesh)
        ob.parent=root
        scene.collection.objects.link(ob)
        mat=bpy.data.materials.new(label+' • enamel')
        mat.use_nodes=True
        nodes=mat.node_tree.nodes
        attr=nodes.new('ShaderNodeVertexColor')
        attr.layer_name='Tint'
        emit=nodes.new('ShaderNodeEmission')
        info=nodes.new("ShaderNodeObjectInfo")
        mat.node_tree.links.new(info.outputs["Alpha"],emit.inputs[1])
        mat.node_tree.links.new(attr.outputs[0],emit.inputs[0])
        mat.node_tree.links.new(emit.outputs[0],nodes.get('Material Output').inputs['Surface'])
        mesh.materials.append(mat)
        for frame,length,rise,roll,opacity in [
          (1,.12,.3,-.16,0),(5,.7,.82,-.08,.76),(9,1,1,0,.98),
          (12,.85,1.12,.045,.66),(15,.39,1.16,.08,.22),(17,.16,1.18,.09,0)]:
            root.scale=(length,1,rise)
            root.rotation_euler.y=-roll
            root.color=(1,1,1,opacity)
            for prop in ('scale','rotation_euler','color'):root.keyframe_insert(data_path=prop,frame=frame)
        return root
    hot=blade('Citrus',.45,('eb350a','ffb819','fffce7'))
    cold=blade('Ice',-.45,('0362c4','06dfff','f2ffff'))
    bpy.ops.object.camera_add(location=(-.49,-4,.06),rotation=(pi/2,0,0))
    scene.camera=bpy.context.object
    scene.camera.data.type='ORTHO'
    scene.camera.data.ortho_scale=3.48
    scene.frame_set(9)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(project/'models/Wakes.blend'),compress=True)
# Bake from the actual editable mesh. Only replace the runtime file after
# both colourways and all curve samples have been serialized successfully.
runtime=project/'mini/Wake.bin'
current=scene.frame_current
with io.BytesIO() as out:
    out.write(b'WAK1')
    for root in (hot,cold):write(out,root)
    for f in range(1,18):
        scene.frame_set(f)
        out.write(struct.pack('<ffff',hot.scale.x,hot.scale.z,-hot.rotation_euler.y,hot.color[3]))
    data=out.getvalue()
scene.frame_set(current)
if '--verify' in args:
    assert runtime.read_bytes()==data, 'Re-export needed'
    print('PASS both wake meshes and 17 samples match Wakes.blend')
else:
    runtime.write_bytes(data)
