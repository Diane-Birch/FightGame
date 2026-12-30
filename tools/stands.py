"""Blender geometry, rig pivots and seating plan for the ringside audience."""
import sys, struct, random
from pathlib import Path
from math import pi, sin, cos
import bpy
sys.path.insert(0,str(Path(__file__).resolve().parent))
import build as b
from build import V, q, X, Y, Z, group, pivot, use, mesh, lathe, ball, tube, flush, grid

# Animation IDs are stored per vertex. Part origins are in metres.
parts={'Body':0,'Hat':1,'ArmL':2,'ArmR':3,'Eyes':4,'Smile':5,'Flag':6,'Deck':7,'Spots':8,'Trim':9,'Band':10,'Brow':11}
palette=['e63731','07968d','fd9428','4d79d2','9e55ce','ec5b92','74a33a','b86432']
team='ed2019'
carbon='241021'
def silk(x):return '078f96' if x>0 else team
def oval(p,r,col,rot=None,n=8,m=5):
    def point(i,j):
        a=i*2*pi/n;t=(j/m-.5)*(pi-.002)
        d=V((r[0]*cos(t)*cos(a),r[1]*cos(t)*sin(a),r[2]*sin(t)))
        if rot:d.rotate(rot)
        return V(p)+d,col
    grid('detail',n,m,point,b.skin)
def fan(flag):
    tag='Pennant' if flag else 'Button'
    group(tag)
    body=pivot(tag+'_Body')
    lathe([(.09,.015),(.12,.204),(.18,.282),(.33,.34),(.55,.358),(.73,.36),(.89,.333),(.985,.22),(1,.01)],
          lambda x,y,z,a,j:['421629','733422','d68142','f49457','ffdc9f','ffeabd','b26845','6f3026','321421'][j],b.skin,22,.95)
    for s in [-1,1]:
        oval((s*.158,-.04,.092),(.116,.162,.103),'6a321e')
        # A lifted eyebrow and a pair of cheek flicks. Same body batch.
        for side in [0,1]:
            x,y=s*(.198+side*.032),-.301+side*.02
            mesh('Dimple',[(x,y,.561),(x+s*.022,y+.01,.59),(x+s*.034,y+.02,.602)],
                 [(0,1,2)],['632522']*3,b.skin)
        oval((s*.224,-.277,.559),(.075,.019,.039),'f4694a',q(Z,s*.65),7,3)
        for k in range(2):
            x=s*(.19+.039*k);y=-.313+.025*k
            mesh('Cheek ink',[(x,y,.532),(x+.011*s,y,.527),(x+.041*s,y+.019,.58)],
                 [(0,1,2)],['a21f25']*3,b.skin)
    pivot(tag+'_Brow',(0,-.33,.759),body)
    for s in [-1,1]:
        brow=[(s*x,y,z+(.042 if flag and x<.14 else 0)) for x,y,z in
              [(.058,-.35,.739),(.176,-.308,.803),(.236,-.262,.789),(.081,-.349,.706)]]
        mesh('Brow',brow,[(0,1,2,3)],[carbon]*4,b.skin)
    pivot(tag+'_Eyes',(0,-.33,.659),body)
    for s in [-1,1]:
        oval((s*.14,-.324,.659),(.044,.038,.066),'1e0e16',q(Z,s*.38))
        oval((s*.14-.008,-.359,.684),(.014,.01,.016),'fff8dc',n=5,m=3)
    pivot(tag+'_Smile',(0,-.34,.499),body)
    def grin(i,j):
        t=(i-4)/4
        z=.416+(.102 if flag else .173)*t*t+j*.149*(1-t*t)
        return ((.088 if flag else .13)*t,-.36+.023*t*t,z),['591022','240c18'][j]
    grid('laugh',9,1,grin,b.skin,False)
    oval((0,-.362,.448),(.064,.01,.026),'ff7b67',n=7,m=3)
    if not flag:
        mesh('Tooth',[(-.095,-.351,.57),(-.068,-.36,.528),(.065,-.36,.528),(.095,-.351,.57)],
             [(0,1,2,3)],['fff9cd']*4,b.skin)
    pivot(tag+'_Trim',(0,0,.345),body)
    lathe([(.245,.31),(.264,.365),(.311,.371),(.323,.357),(.361,.37),(.385,.359),(.392,.336)],
          lambda x,y,z,a,j:[carbon,team,'ffa635',carbon,team,'ffb645',carbon][j],b.cloth,20,.96,
          lambda x,y,z,a,j:(x,y,z+.046*x+.009*sin(a*4+.34*j)))
    oval((0,-.363,.316),(.077,.027,.078),carbon,n=8,m=3)
    oval((0,-.382,.318),(.059,.021,.06),'ffcc4b',n=8,m=3)
    # Two cap silhouettes and real domed white spots.
    hat=pivot(tag+'_Hat',(0,0,.96),body)
    rise=.105 if flag else 0
    profile=[(.914,.015),(.891,.379),(.91,.47),(.93,.526),(.972,.535),(1.01,.535),
             (1.10,.507),(1.223+rise*.36,.439),(1.34+rise*.75,.314),(1.404+rise,.173),(1.432+rise,.006)]
    lathe(profile,lambda x,y,z,a,j:['311022','aa6239','ffcf88',carbon,'351123'][j]
          if j<5 else 'db352b',b.skin,26,.97)
    # Follow the curvature instead of drawing floating lines on a plane.
    def brim(a,z):
        j=next(i for i,(h,r) in enumerate(profile) if h>=z)
        h0,r0=profile[j-1];h1,r1=profile[j]
        r=r0+(r1-r0)*(z-h0)/(h1-h0)+.009
        return r*sin(a),-.97*r*cos(a),z
    for a,z in [(-1.1,1.08),(-.42,1.024),(.55,1.215),(.88,1.028)]:
        for j in range(3):
            k=a+j*.043;y=z+j*.013
            pts=[brim(k,y),brim(k+.023,y+.033),brim(k+.162-j*.017,y+.095-j*.013),brim(k+.073,y+.038)]
            mesh('Etch',pts,[(0,1,2,3)],['451420']*4,b.skin)
    # Pleated gills on the underside, following the rolled profile.
    for i in range(19):
        a=(i-9)*.151
        def fold(t,r,z):return r*sin(t),-.97*r*cos(t),z
        mesh('Gill',[fold(a,.363,.879),fold(a-.044,.506,.916),fold(a+.037,.506,.916)],
             [(0,1,2)],['572023','34111b','9b4927'],b.skin)
    pivot(tag+'_Spots',(0,0,.96),hat)
    for j in range(5):
        a=(j-2)*.827
        h=1.155+.146*(j%2)+rise*(.25+.38*(j%2))
        # A dark inset, rolled lip and ivory dome in a single three-step cap.
        center=V(brim(a,h))
        rot=q(Z,a)@q(X,-.55-.27*(j%2))
        def scale(i,k):
            t=i*pi/4;r,d,c=[(1.22,.001,carbon),(.96,.011,'5f241b'),(.82,.027,'ffe1a9'),(.04,.034,'fff4dc')][k]
            return center+rot@V((.073*r*cos(t),-d,.057*r*sin(t))),c
        grid('Scale',8,3,scale,b.skin)
    # Creased team headbands, knot, two forked tails and a brass lozenge.
    # Separately hinged so a spectator may also cheer bare-headed.
    pivot(tag+'_Band',(0,0,.96),hat)
    lathe([(.924,.528),(.941,.548),(.972,.555),(.992,.55),(1.023,.543),(1.035,.539)],
          lambda x,y,z,a,j:[carbon,'8d1821',team,team,'ffbf4d',carbon][j],b.cloth,22,.977,
          lambda x,y,z,a,j:(x,y,z+.048*x+.009*sin(a*4+j*.24)))
    def jewel(r,y,c):
        mesh('Pin',[(0,y,.98-r),(r,y,.98),(0,y,.98+r),(-r,y,.98)],[(0,1,2,3)],[c]*4,b.cloth)
    jewel(.093,-.554,carbon);jewel(.066,-.562,'ffdd80')
    oval((-.519,-.111,.96),(.085,.08,.078),team,n=6,m=3)
    for sign in [-1,1]:
        def tail(i,j):
            t=i/4
            return (-.515-.267*t,-.122+.067*sin(t*5),.962+.145*t*sign+.042*sin(t*4)+.038*(j-1)),[carbon,team,'ffc56e'][j]
        grid('Fork',5,2,tail,b.cloth,False)
    for s in [-1,1]:
        arm=pivot(tag+('_ArmL' if s<0 else '_ArmR'),(s*.279,-.04,.434),body)
        tube([(s*.27,-.04,.434),(s*.4,-.126,.494),(s*.489,-.183,.608)],[.081,.076,.064],'ffe39e',b.skin,8)
        tube([(s*.422,-.165,.512),(s*.47,-.181,.567)],.091,carbon,b.cloth,8)
        tube([(s*.432,-.17,.528),(s*.455,-.179,.551)],.097,'ffb545',b.cloth,8)
        oval((s*.508,-.198,.639),(.109,.096,.112),team,n=8,m=4)
        oval((s*.444,-.262,.62),(.055,.056,.066),team,n=6,m=3)
        mesh('Glint',[(s*.51,-.289,.681),(s*.557,-.282,.642),(s*.54,-.28,.682)],
             [(0,1,2)],['ffeebc']*3,b.skin)
        if s==1 and flag:
            pivot(tag+'_Flag',(.494,-.189,.627),arm)
            tube([(.486,-.288,.536),(.642,-.218,1.70)],.021,'642022',b.cloth,8)
            oval((.642,-.218,1.70),(.045,.045,.052),'ffd054',n=6,m=4)
            def fabric(i,j):
                f=i/8
                return (.636+.593*f-.043*(1-j/4),-.22+.048*sin(6*f),1.454+.195*(1-.7*f)*[-1,-.79,0,.81,1][j]-.043*f),[carbon,team,team,team,'ffda69'][j]
            grid('Flag',9,4,fabric,b.cloth,False)
            mesh('Spark',[(x,-.301,z) for x,z in [(.797,1.568),(.71,1.43),(.804,1.424),
                 (.772,1.34),(1.027,1.477),(.848,1.46),(.889,1.555)]],[tuple(range(7))],['ffe5a5']*7,b.cloth)
    flush()
    return body

def deck():
    group('Gallery')
    root=pivot('Gallery_Deck')
    # Curved wooden risers follow the copper lip, with hand rails and brass caps.
    for radius,height,depth in [(5.64,-.685,1.12),(6.76,-.39,1.19)]:
        def stair(i,j):
            a=-1.946+3.892*i/80
            r,h=[(radius,-1.75),(radius,height-.07),(radius-.016,height-.04),(radius,height),
                 (radius+depth,height),(radius+depth,-1.75)][j]
            c=['512737','7c3922','edac4b','ad4d27','74351d','3e1721'][j]
            if j in (1,3,4):c=b.gain(c,.81+.15*sin(5*i)+.04*sin(i*j))
            return (r*sin(a),r*cos(a),h),c
        grid('oak',81,5,stair,b.cloth,False)
        for end in [0,80]:
            pts=[stair(end,k)[0] for k in [0,3,4,5]]
            mesh('end',pts,[(0,1,2,3)],['421e29','984025','a74c28','44212a'],b.skin)
            for fraction in (.09,.32,.55,.78,.97):
                p=V(pts[0]).lerp(V(pts[1]),fraction)
                tube([p,p+V(pts[2])-V(pts[1])],.025 if fraction<.9 else .045,'6a3727' if fraction<.9 else 'efa646',b.skin,10)
        for k in range(41):
            a=(k-20)*.097
            tube([(r*sin(a),r*cos(a),height+.002) for r in (radius,radius+depth)],.014,'50272b',b.skin,8)
    for x,y,z,size,*etc in seats:
        oval((x,-z,y+.014),(.482*size,.325*size,.019),'562427',n=10,m=2)
    for rad,y,width,col in [(5.67,-.353,.061,'7c3623'),(5.666,-.293,.017,'ffc254'),(5.67,-.636,.036,'bb5831')]:
        tube([(rad*sin(a),rad*cos(a),y) for a in [-1.94+3.88*i/88 for i in range(89)]],width,col,b.cloth,14)
    for j in range(19):
        a=(j-9)*.215
        x,y=5.67*sin(a),5.67*cos(a)
        tube([(x,y,-.78),(x,y,-.22)],.072,'9a4328',b.skin,16)
        oval((x,y,-.215),(.092,.092,.066),'efad3d',n=8,m=4)
    for j in range(17):
        a=(j-8)*.228
        x,y=7.93*sin(a),7.93*cos(a)
        tube([(x,y,-.39),(x,y,.131)],.067,'763724',b.skin,12)
        oval((x,y,.14),(.099,.099,.089),'ed9646')
    for h,w,col in [(.032,.073,'854027'),(.1,.016,'ffb953')]:
        tube([(7.93*sin(a),7.93*cos(a),h) for a in [-1.834+3.668*i/68 for i in range(69)]],w,col,b.skin,12)
    flush()
    return root

def export_mesh(stream,root):
    vertices=bytearray()
    indices=[]
    for obj in [root,*root.children_recursive]:
        if obj.type!='MESH':continue
        obj.data.calc_loop_triangles()
        start=len(vertices)//20
        colors=obj.data.color_attributes['Tint'].data
        part=parts[obj.parent.name.split('_')[-1]]
        for v in obj.data.vertices:
            x,y,z=v.co+b.origins[obj.parent]
            nx,ny,nz=v.normal
            rgb=[min(255,round(255*max(0,c)**(1/2.2))) for c in colors[v.index].color[:3]]
            vertices.extend(struct.pack('<fffbbbBBBBx',x,z,-y,round(nx*127),round(nz*127),round(-ny*127),*rgb,part))
        for f in obj.data.loop_triangles:
            indices.extend(start+i for i in f.vertices)
    print('Audience mesh',root.name,len(vertices)//20,len(indices)//3)
    stream.write(struct.pack('<II',len(vertices)//20,len(indices)))
    stream.write(vertices)
    stream.write(struct.pack('<%dH'%len(indices),*indices))

seats=[]
rng=random.Random(208)
for row,count in enumerate((21,24)):
    for i in range(count):
        angle=(i-(count-1)/2)*(.179 if not row else .156)
        size=(.943 if not row else .866)+rng.uniform(-.076,.062)
        rad=(6.18 if not row else 7.31)+rng.uniform(-.025,.025)
        seats.append((rad*sin(angle),-.68 if not row else -.39,-rad*cos(angle),size,angle,
                      rng.random()*2*pi,(i*3+row*2)%8,int((i+row*3)%6==2),row))
fans=[fan(False),fan(True)]
rail=deck()
with open(b.base/'mini'/'Gallery.bin','wb') as out:
    out.write(b'CRW1')
    for root in [*fans,rail]:export_mesh(out,root)
    for seat in seats:out.write(struct.pack('<9f',*seat))
# A linked, editable placement and motion study for Blender.
for fanroot in fans:
    bpy.data.collections[fanroot.name.split('_')[0]].hide_render=True
    bpy.data.collections[fanroot.name.split('_')[0]].hide_viewport=True
b.sc.frame_end=120
b.sc.render.fps=30
group('Ringside')
for i,(x,y,z,size,a,phase,tint,variant,row) in enumerate(seats):
    tree=[fans[variant],*fans[variant].children_recursive]
    clones={orig:orig.copy() for orig in tree}
    for original,obj in clones.items():
        b.coll.objects.link(obj)
        if original.parent:obj.parent=clones[original.parent]
        joint=original.parent.name.split('_')[-1] if original.parent else ''
        if joint=='Band' and .37*row+.5*sin(phase*2)<-.055:
            obj.hide_render=True;obj.hide_set(True)
        if original.type=='MESH' and joint in ('Hat','Trim','Flag','Band','ArmL','ArmR'):
            obj.data=original.data.copy()
            for vert in obj.data.color_attributes['Tint'].data:
                if vert.color[0]>.37 and vert.color[1]<.065:
                    vert.color=(*b.col(palette[tint] if joint=='Hat' else silk(x)),1.)
    actor=clones[tree[0]]
    actor.scale=(size,)*3;actor.rotation_euler.z=-a*.62
    for frame in range(1,122,6):
        wave=(frame-1)*2*pi/24+phase
        actor.location=(x,-z,y+.16*max(0,sin(wave))**2)
        actor.keyframe_insert('location',frame=frame)
        for original,obj in clones.items():
            if original.name.endswith(('_ArmL','_ArmR','_Hat')):
                side=-1 if original.name.endswith('_ArmR') else 1
                obj.rotation_euler.y=side*(.12*sin(wave) if original.name.endswith('_Hat') else .2+.42*sin(wave+side))
                obj.keyframe_insert('rotation_euler',frame=frame)
camera=bpy.data.cameras.new('Arena camera')
cam=bpy.data.objects.new('Arena camera',camera);b.coll.objects.link(cam)
cam.location=(0,-16,10.3);b.look(cam,(0,1.85,-.36));camera.lens=36;b.sc.camera=cam
b.sc.world=bpy.data.worlds.new('Dusk')
b.sc.world.use_nodes=True
sky=b.sc.world.node_tree.nodes.get('Background')
sky.inputs[0].default_value=(.24,.16,.22,1)
sky.inputs[1].default_value=.62
for name,energy,loc,diam,color in [
        ('Lanterns',2240,(0,.3,6),7,'ffeace'),('Sky',1800,(6,-4,8),6,'ffe5c3'),
        ('Rim',2900,(2,10,6),6,'ffdfa1')]:
    ld=bpy.data.lights.new(name,'AREA')
    ld.energy=energy;ld.size=diam;ld.color=b.col(color);ld.shape='DISK'
    ob=bpy.data.objects.new(name,ld);b.coll.objects.link(ob)
    ob.location=loc;b.look(ob,(0,3,0))
b.sc.render.engine='CYCLES';b.sc.cycles.samples=12;b.sc.cycles.max_bounces=4
b.sc.cycles.use_denoising=True
b.sc.render.resolution_x=1440;b.sc.render.resolution_y=810;b.sc.render.resolution_percentage=100
b.sc.render.filepath='//Ringside-'
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            st=area.spaces.active
            st.overlay.show_overlays=False;st.shading.color_type='VERTEX'
            st.shading.show_cavity=True;st.shading.cavity_type='WORLD'
            st.region_3d.view_perspective='CAMERA'
# The editable scene also includes a full ring and its two animated fighters.
# Build after exporting the gallery so the runtime does not import duplicates.
b.left=b.fighter(True);b.right=b.fighter(False)
b.pose();b.pot();b.animate()
for obj in b.sc.objects:
    if obj.type=='MESH' and obj.parent and obj.parent.name.split('_')[-1].startswith(
            ('Loose','Bruise','Cheek','Drip','Incisor','Grimace')):
        obj.hide_render=True;obj.hide_set(True)
b.sc.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(b.base/'models'/'Ringside.blend'))

