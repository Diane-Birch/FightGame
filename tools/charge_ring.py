"""Build the actual combat ring and its animated material. No external packages.

blender -b --factory-startup -P tools/charge_ring.py -- --build
blender -b models/ChargeRing.blend -P tools/charge_ring.py -- --verify
Forward in Blender is -Y. Sweep is measured in units of one tile pitch.
"""
from pathlib import Path
import sys,struct,math,bpy
from math import sin,cos,pi
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
dest=root/'mini'/'ChargeRing.bin'
args=sys.argv[sys.argv.index('--')+1:]
N=20
step=2*pi/N
def linear(c):
    return tuple((v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for v in (int(c[i:i+2],16)/255 for i in (0,2,4)))+(1.,)
def material():
    m=bpy.data.materials.new("Chi • Gilded enamel")
    m.use_nodes=True
    nt=m.node_tree;nt.nodes.clear()
    def node(t,name,x,y):
        a=nt.nodes.new('ShaderNode'+t);a.name=a.label=name;a.location=(x,y)
        return a
    def link(a,b,k=0,o=0):nt.links.new(a.outputs[o],b.inputs[k])
    sweep=node('Attribute','Sweep',-1240,230);sweep.attribute_name='Sweep'
    absolute=node('Math','Mirror',-1030,230);absolute.operation='ABSOLUTE';link(sweep,absolute,0,2)
    fraction=node('Math','Normalize',-840,230);fraction.operation='MULTIPLY';fraction.inputs[1].default_value=.1;link(absolute,fraction)
    level=node('Value','Charge',-820,-60)
    for f,v in [(1,0),(20,.15),(52,.5),(86,1),(108,1),(112,0),(120,0)]:
        socket=level.outputs[0];socket.default_value=v;socket.keyframe_insert(data_path='default_value',frame=f)
    mask=node('Math','Lit',-580,50);mask.operation='LESS_THAN';link(fraction,mask);link(level,mask,1)
    span=node('Math','Brightness spread',-580,-130);span.operation='MULTIPLY_ADD'
    link(level,span);span.inputs[1].default_value=.835;span.inputs[2].default_value=.165
    u=node('Math','Front to back',-355,315);u.operation='DIVIDE';link(fraction,u);link(span,u,1)
    ramp=node('ValToRGB','Golden falloff',-120,365);link(u,ramp)
    cr=ramp.color_ramp;cr.interpolation='EASE'
    while len(cr.elements)>1:cr.elements.remove(cr.elements[-1])
    for t,col in [(0,'fffee5'),(.045,'fffbb4'),(.108,'ffd838'),(.225,'ffbc16'),(.42,'ff9709'),(.74,'ec6b04'),(1,'ce4e05')]:
        key=cr.elements[0] if t==0 else cr.elements.new(t);key.color=linear(col)
    mix=node('MixRGB','Ruby to gold',215,160);mix.inputs[1].default_value=linear('ad1924');link(mask,mix);link(ramp,mix,2)
    bs=node('BsdfPrincipled','Soft bevel',460,170);link(mix,bs)
    bs.inputs['Roughness'].default_value=.23
    bs.inputs['Metallic'].default_value=.21
    link(mix,bs,'Emission Color');link(mask,bs,'Emission Strength')
    out=node('OutputMaterial','Game ring',830,170);link(bs,out)
    return m
def part(name,verts,faces,fields,mat):
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces);me.update()
    for k,values in fields.items():
        attr=me.attributes.new(k,'FLOAT','POINT');attr.data.foreach_set('value',values)
    for f in me.polygons:f.use_smooth=True
    me.materials.append(mat)
    ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob)
    return ob
def xyz(a,r,h):return (r*sin(a),-r*cos(a),h)
def tiles(mat):
    verts=[];faces=[];sweep=[];coat=[];tile=[]
    # Angular tangents keep the seams radial instead of boxing in each sector.
    # Deep ink wall, one gilt lip and a cut-in return before the centre.
    # Do not alter the sweep axis or the mirrored sector boundaries.
    rows=[(.021,.007,.024,.06),(.006,.014,.032,.18),(0,.027,.035,.26),
          (.002,.048,.036,.51),(.008,.060,.033,1.0),(.017,.069,.030,.82),
          (.027,.066,.027,.36),(.033,.061,.024,0),(.042,.070,.023,.30),
          (.063,.071,.019,.07),(.094,.0715,.011,0)]
    for i in range(N):
        sector=i if i<=10 else i-N
        prev=None;radius=.911
        for inset,h,corner,shine in rows:
            w=radius*step*.464-inset;d=.115-inset
            row=[]
            for j,(sx,sy) in enumerate([(1,-1),(-1,-1),(-1,1),(1,1)]):
                for k in range(5):
                    a=-pi*.5*(j+k/4)
                    x=sx*(w-corner)+corner*cos(a);z=sy*(d-corner)+corner*sin(a)
                    offset=x/(radius*step)
                    row.append(len(verts));verts.append(xyz((sector+offset)*step,radius+z,h))
                    sweep.append(sector+offset);coat.append(shine);tile.append(sector)
            if prev:
                for j in range(len(row)):
                    faces.append((prev[j-1],prev[j],row[j],row[j-1]))
            prev=row
        centre=len(verts);verts.append(xyz(sector*step,radius,.0716))
        sweep.append(sector);coat.append(0);tile.append(sector)
        for j in range(len(prev)):faces.append((prev[j-1],prev[j],centre))
    ob=part('Enamel',verts,faces,dict(Sweep=sweep,Bevel=coat,Tile=tile),mat)
    ob['Tile count']=N
    ob['Unit cost']=5
    ob['Direction']='-Y'
    ob['Notes']='Frame 20: low / 52: half / 86: ready. Golden falloff is exported to the game.'
def underside(mat):
    v=[];f=[];s=[];q=[];d=[]
    for j in range(161):
        for r,glow in [(.655,0),(.751,.22),(.79,.87),(.91,1),(1.027,.84),(1.064,.27),(1.17,0)]:
            v.append(xyz(j*pi/80,r,.005));q.append(glow);s.append(j/8);d.append(0)
            k=len(v)-1
            if j and len(v)%7!=1:f.append((k-8,k-7,k,k-1))
    ob=part('Ground light',v,f,dict(Sweep=s,Bevel=q,Tile=d),mat)
    ob.hide_render=True;ob.hide_set(True)
def stars(mat):
    v=[];f=[];s=[];q=[];d=[]
    for i in range(24):
        k=len(v);phase=i*2.3999632;rad=1.086+(.5+.5*sin(i*15))*.104
        x,y,h=xyz(phase,rad,.085)
        size=.068 if i%4==0 else .029+.013*sin(i*6.1)
        for j in range(-1,8):
            a=j*pi/4
            r=0 if j<0 else size*(.18 if j%2 else 1.12 if j%4 else .91)
            v.append((x+r*cos(a),y,h+r*sin(a)*1.23))
            q.append(1 if j<0 else .06);s.append(phase);d.append(i)
            if j>=0:f.append((k,k+j+1,k+(j+1)%8+1))
    ob=part('Spatter',v,f,dict(Sweep=s,Bevel=q,Tile=d),mat)
    ob.hide_render=True;ob.hide_set(True)
def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat=material();tiles(mat);underside(mat);stars(mat)
    sc=bpy.context.scene;sc.frame_start=1;sc.frame_end=120;sc.frame_set(52)
    sc.render.resolution_x=1152;sc.render.resolution_y=768;sc.render.resolution_percentage=100
    sc.render.engine='CYCLES';sc.cycles.samples=12;sc.view_settings.view_transform='Standard'
    sc.world=bpy.data.worlds.new('Warm studio');sc.world.color=(.055,.027,.033)
    bpy.ops.object.camera_add(location=(0,-4,2.85))
    cam=bpy.context.object;cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO';cam.data.ortho_scale=2.57;sc.camera=cam
    for x,y,power in [(-2,-2,210),(3,1,120)]:
        bpy.ops.object.light_add(type='AREA',location=(x,y,3))
        ob=bpy.context.object;ob.data.energy=power;ob.data.size=2.4
        ob.rotation_euler=(-ob.location).to_track_quat('-Z','Y').to_euler()
    for ob in sc.objects:ob.select_set(False)
    bpy.context.view_layer.objects.active=bpy.data.objects['Enamel']
    bpy.data.objects['Enamel'].select_set(True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'models'/'ChargeRing.blend'),compress=True)
def export():
    ramp=bpy.data.objects['Enamel'].active_material.node_tree.nodes['Golden falloff'].color_ramp
    # Export editable material stops; the fragment shader interpolates them
    # in linear light. No 256-pixel lookup texture.
    assert len(ramp.elements)==7 and ramp.interpolation=='EASE'
    data=bytearray(b'CHI3')
    for e in ramp.elements:
        data.extend(struct.pack('<4f',e.position,*e.color[:3]))
    for name in ['Enamel','Ground light','Spatter']:
        me=bpy.data.objects[name].data
        me.calc_loop_triangles()
        fields=[me.attributes[a].data for a in ('Sweep','Bevel','Tile')]
        data.extend(struct.pack('<HH',len(me.vertices),3*len(me.loop_triangles)))
        for i,v in enumerate(me.vertices):
            x,y,z=v.co;nx,ny,nz=v.normal
            u,b,t=[d[i].value for d in fields]
            data.extend(struct.pack('<3h3bBhhH',*[round(q*16384) for q in (x,z,-y)],
                *[round(q*127) for q in (nx,nz,-ny)],round(b*255),round(u*512),round(t),0))
        for tri in me.loop_triangles:data.extend(struct.pack('<3H',*tri.vertices))
        print(name,len(me.vertices),len(me.loop_triangles),'top',round(me.vertices[180].normal.z,3))
    print('CHI3',len(data),'bytes')
    if '--verify' in args:assert data==dest.read_bytes()
    else:dest.write_bytes(data)
if '--build' in args:build()
export()
