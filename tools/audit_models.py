"""Blender source check, independent of the exported mesh readers.
blender -b --factory-startup --python-exit-code 2 -P tools/audit_models.py
"""
from pathlib import Path
import bpy

root=Path(__file__).resolve().parents[1]
files=sorted((root/'models').glob('*.blend'))
expected={
    'Jubilee':{'Jubilee':(1440,720)},
    'Cabinet':{'Fighters':(1254,1254),'Medals':(864,864),'Seals':(864,288)},
    'Finery':{'Hats':(1080,930),'Coats':(1080,720),'Cuffs':(1200,300)},
    'Terraces':{'Gym':(1440,720),'Inn':(1440,720),'Stage':(1440,720),'Dali':(1672,941)}
}
assert {'BoilingPot','Cabinet','Finery','Terraces','Drum','Feast','Hotpot-v3','Jubilee'}<={p.stem for p in files}
for path in files:
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
    # A rendered result or Blender's internal fallback is not an asset.
    assert not [i.name for i in bpy.data.images if i.type=='IMAGE'],path.name
    for datablocks in (bpy.data.worlds,bpy.data.materials,bpy.data.node_groups):
        for block in datablocks:
            nodes=block if hasattr(block,'nodes') else block.node_tree
            if nodes:
                assert not [n.name for n in nodes.nodes if n.type in ('TEX_IMAGE','TEX_ENVIRONMENT')],block.name
    meshes=[o for o in bpy.data.objects if o.type=='MESH']
    assert meshes,path.name
    # A later render should never reintroduce the retired sprites in the
    # source directory. External part libraries must survive a fresh clone.
    for sc in bpy.data.scenes:
        target=Path(bpy.path.abspath(sc.render.filepath)).resolve()
        assert all(root/k not in target.parents for k in ('mini','douyin')),(path.name,target)
    if path.stem=='BoilingPot':
        assert all(p.startswith('//') and Path(bpy.path.abspath(p)).is_file()
                   for p in bpy.utils.blend_paths() if p),path.name
        assert any(l.filepath=='//Terraces.blend' for l in bpy.data.libraries),[l.filepath for l in bpy.data.libraries]
        assert any(o.instance_collection and o.instance_collection.get('key')=='Dali'
                   for o in bpy.context.scene.objects),path.name
    if path.stem in expected:
        assert all(not m.data.uv_layers and 'Pigment' in m.data.color_attributes for m in meshes)
        sizes=expected[path.stem]
        assert set(bpy.data.scenes.keys())==set(sizes),list(bpy.data.scenes.keys())
        for sc in bpy.data.scenes:
            assert sc.camera.data.type=='ORTHO'
            assert (sc.render.resolution_x,sc.render.resolution_y)==sizes[sc.name]
            assert abs(sc.camera.data.ortho_scale-.01*sizes[sc.name][0])<.0001
            bpy.context.window.scene=sc
            controls={}
            for ob in sc.objects:
                if ob.type!='MESH' or 'motion' not in ob:continue
                k=int(ob['motion'][0])
                assert ob.parent and ob.parent.get('hinge')==k,ob.name
                assert ob.parent.animation_data and ob.parent.animation_data.action,ob.name
                controls.setdefault(k,ob)
            required={
                'Jubilee':{19,20},
                'Hats':set(),'Coats':set(),'Cuffs':set(),
                'Fighters':{1,2,12},'Medals':set(),'Seals':set(),'Gym':{3,4,5,6,7,8,10,13,14,15,16,17,18},
                'Inn':{4,5,6,7,8,9,13,14},'Stage':{4,5,7,8,10,11,13},'Dali':{4,5,9,15,16,17,18}
            }[sc.name]
            assert set(controls)==required,(sc.name,set(controls))
            def matrices(frame):
                sc.frame_set(frame);bpy.context.view_layer.update()
                return {k:o.matrix_world.copy() for k,o in controls.items()}
            first=matrices(1);turn=matrices(14);blink=matrices(50);last=matrices(241)
            def delta(a,b):return max(abs(a[r][c]-b[r][c]) for c in range(4) for r in range(3))
            for k,m in first.items():
                assert delta(m,blink[k] if k in (2,12) else turn[k])>1e-6,(sc.name,k,'no movement')
                assert delta(m,last[k])<.0001,(sc.name,k,'loop')
            print('MOTION',sc.name,len(controls),'controller families')
    print('MODEL',path.name,len(meshes),'mesh objects; zero image assets')
print('PASS',len(files),'Blender files')
