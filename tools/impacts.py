"""One Punch Hotpot | animated two-character blocking, contact & directional recoil."""
import sys,struct,bpy
from pathlib import Path
from math import pi,sin,cos
sys.path.insert(0,str(Path(__file__).resolve().parent))
import build as b
from effect_mesh import write

def burst(guard):
    b.group('冰裂 • Guard' if guard else '火花 • Contact')
    root=b.pivot('Chime' if guard else 'Spark')
    ink='100f23' if guard else '2b0a16'
    if guard: shade,mid,tip,hot='093869','0cafce','a3ffff','f1ffff'
    else: shade,mid,tip,hot='801021','ff4212','ffc22b','fff5bf'
    mat=b.material(root.name+' • enamel',.24,metal=.28)
    shader=mat.node_tree.nodes.get('Principled BSDF')
    attr=next(n for n in mat.node_tree.nodes if n.type=='VERTEX_COLOR')
    mat.node_tree.links.new(attr.outputs[0],shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value=.71
    # A black flange on either side of the convex flashing face. All six
    # rails are part of one solid, so there are no coplanar ink decals.
    def sweep(fn,n):
        vs=[];cs=[];fs=[]
        for i in range(n+1):
            t=i/n;x,z,d,normal,w,h=fn(t)
            rail=[(-1.29*w,0),(-.72*w,.33*h),(-.15*w,h),(.77*w,.43*h),(1.31*w,0),(0,-h)]
            for j,(r,q) in enumerate(rail):
                vs.append((x+cos(normal)*r,-d-q,z+sin(normal)*r))
                cs.append([ink,mid if i>1 else shade,hot if t<.82 else tip,tip if t<.64 else mid,ink,shade][j])
                if i:
                    a=(i-1)*6+j;u=(i-1)*6+(j+1)%6
                    fs.append((a,u,u+6,a+6))
        fs.extend([tuple(reversed(range(6))),tuple(range(6*n,6*n+6))])
        b.mesh('prism',vs,fs,cs,mat)
    def arc(start,extent,r,w,offset):
        def point(t):
            a=start+t*extent
            x=r+(.011 if guard else .084)*t
            if guard:x*=.888/cos((a%(pi/3))-pi/6)
            profile=.001+sin(pi*t)**.72*(1.14-.41*t)
            return x*cos(a),x*sin(a),offset+.105*sin(2*a+t),a,w*profile,.039*profile
        sweep(point,max(9,int(14*extent)))
    if guard:
        for j in range(6):
            arc(j*pi/3+.056,.925,.595,.057,.045)
            arc(j*pi/3+.305,.54,.678,.023,-.056)
    else:
        for start,extent,r,w,d in [(0,1.92,.50,.043,.02),(2.13,1.16,.52,.05,-.055),(3.43,2.27,.44,.056,0),
                                       (1.17,1.38,.646,.024,.098),(4.69,1.27,.61,.023,.009)]:
            arc(start,extent,r,w,d)
    def shard(a,start,end,width,depth,skew):
        def shape(t):
            x=start+(end-start)*t;angle=a+skew*t*t
            s=.0008+sin(pi*t)**.72*(1.46-.99*t)
            return x*cos(angle),x*sin(angle),depth*t,angle-pi/2,width*s,width*.66*s
        sweep(shape,7)
    def crack(a,length,bend,width,depth):
        # An asymmetric tapered comic lightning fork. The inside corner is
        # folded backwards and the flanks support the broad face.
        points=[(.105,0,.08),(.346,bend*.64,1),(.49,-bend*.31,.53),
                (.435,bend,.85),(.64,bend*.71,.66),(1,.23*bend,.02)]
        def broken(t):
            u,v,w=points[round(5*t)]
            x=u*length
            return x*cos(a)-v*sin(a),x*sin(a)+v*cos(a),depth+.06*t,a+pi/2,width*w,.05*w
        sweep(broken,5)
    for j in range(6 if guard else 7):
        a=j*2*pi/(6 if guard else 7)+(.0 if guard else -.14)
        crack(a,(.66+.09*(j%2)) if guard else .91+.31*sin(j*5.6),
              (.066 if guard else .127)*(-1 if j%2 else 1),.041 if guard else .074,.102)
    for j in range(12 if guard else 17):
        a=j*2*pi/(12 if guard else 17)+.17
        end=.94+.135*sin(2.32*j) if guard else .81+.33*cos(j*2.86)+.21*abs(cos(a))
        shard(a,.39 if guard else .096+.154*(j%3),end,.036 if guard else .052+.033*sin(j*1.9),
              .21*sin(a*4.1),.012 if guard else .097)
        if j%2==0:
            shard(a+.08,end+.022,end+.17,.023,.06,.029)
    if not guard:
        for j in range(6):shard(.51+j*pi/3,.005,.38,.055,.116,0)
    b.flush()
    # Orient outward once before the GPU culls the rear faces.
    import bmesh
    mesh=root.children[0].data
    bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]);bm.to_mesh(mesh);bm.free();mesh.update()
    return root

spark,chime=burst(False),burst(True)
b.left=b.fighter(True);b.right=b.fighter(False);b.pose();b.studio()
sc=b.sc;sc.frame_start=1;sc.frame_end=70;sc.render.fps=48
sc.camera.location=(0,-8.85,3.03);b.look(sc.camera,(0,0,1.33))
b.left.rotation_euler.z=1.13;b.right.rotation_euler.z=-1.1
ob=bpy.data.objects
body=ob['Bolete_Torso'];cap=ob['Bolete_Cap'];glove=ob['Bolete_GloveL']
arm=ob['Bolete_ArmL'];foot=ob['Bolete_FootL'];victim=ob['Morel_Torso'];hat=ob['Morel_Cap']
def key(actor,frame,*props):
    for name in props:actor.keyframe_insert(data_path=name,frame=frame)
# frame, hip height, forward lean, side roll, torsion, cap follow, arm extension, front sole
for frame,dip,lean,roll,turn,follow,reach,heel in [
    (1,0,0,0,0,0,0,0),(6,-.062,-.12,-.058,.18,.075,-.09,.083),
    (10,-.104,-.166,-.134,.334,.104,-.18,.135),(13,-.061,.024,-.062,.095,.04,.17,.087),
    (16,.021,.232,.049,-.267,-.035,.87,.003),(17,.029,.246,.067,-.30,-.069,1,0),
    (19,.025,.247,.074,-.32,-.093,.988,0),(22,.002,.159,.06,-.247,-.096,.68,0),
    (26,-.058,.046,.036,-.087,-.024,.154,0),(29,-.035,-.017,-.016,.028,.027,-.02,0),
    (33,0,0,0,0,0,0,0)]:
    body.location.z=.56+dip;body.rotation_euler=(lean,-roll,turn)
    cap.rotation_euler.x=follow
    arm.scale.y=1+.68*reach;arm.rotation_euler=(-.34-.29*reach,0,-.31*reach)
    glove.scale=(1+.17*reach,(1+.17*reach)/arm.scale.y,1+.17*reach)
    foot.location.z=.29+heel
    b.left.location.x=-1.24+.225*reach
    key(b.left,frame,'location');key(body,frame,'location','rotation_euler')
    key(cap,frame,'rotation_euler');key(arm,frame,'scale','rotation_euler');key(glove,frame,'scale');key(foot,frame,'location')
for f,shock,lag,fold in [(0,0,0,0),(1,.55,.09,.038),(3,1,.41,.061),(6,.86,.97,.038),
                         (10,.61,.61,.01),(16,.26,.091,.054),(23,.04,-.08,.019),(32,0,0,0)]:
    frame=17+f
    victim.rotation_euler=(-.32*shock,.087*shock,.16*shock)
    hat.rotation_euler.x=-.21*lag;victim.location.z=.56-fold
    b.right.location.x=.94+.46*shock
    key(b.right,frame,'location');key(victim,frame,'location','rotation_euler');key(hat,frame,'rotation_euler')
for actor,init in [(spark,17),(chime,54)]:
    for frame,size,angle in [(-1,0,-.12),(0,.44,0),(1,.72,.032),(3,1,.108),(7,1.18,.26),(11,1.27,.387),(12,0,.41)]:
        actor.location=(.41,-.59,1.27);actor.scale=(size,)*3;actor.rotation_euler.y=angle
        key(actor,init+frame,'location','rotation_euler','scale')
for obj in sc.objects:
    if obj.type=='MESH' and obj.parent and obj.parent.name.split('_')[-1].startswith(('Loose','Bruise','Cheek','Drip','Incisor','Grimace')):
        obj.hide_render=True;obj.hide_set(True)
with (b.base/'mini'/'Impact.bin').open('wb') as out:
    out.write(b'IMP1');write(out,spark);write(out,chime)
    # Sample the editable Blender F-curves at 33 positions per action.
    for frame in range(1,34):
        sc.frame_set(frame)
        out.write(struct.pack('<7f',body.location.z-.56,body.rotation_euler.x,-body.rotation_euler.y,
                     body.rotation_euler.z,cap.rotation_euler.x,(arm.scale.y-1)/.68,foot.location.z-.29))
    for frame in range(17,50):
        sc.frame_set(frame)
        out.write(struct.pack('<3f',-victim.rotation_euler.x/.32,-hat.rotation_euler.x/.21,.56-victim.location.z))
    for frame in range(17,29):
        sc.frame_set(frame)
        out.write(struct.pack('<2f',spark.scale.x,spark.rotation_euler.y))
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            st=area.spaces.active;st.overlay.show_overlays=False;st.shading.color_type='VERTEX'
            st.shading.show_cavity=True;st.region_3d.view_perspective='CAMERA'
sc.frame_set(20)
sc.render.resolution_x=1280;sc.render.resolution_y=720;sc.render.resolution_percentage=100
sc.render.filepath='//../art/Impact.png'
bpy.ops.wm.save_as_mainfile(filepath=str(b.base/'models'/'Impacts.blend'),relative_remap=False)
if '--save-only' not in sys.argv:bpy.ops.render.render(write_still=True)

