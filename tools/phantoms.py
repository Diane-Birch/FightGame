"""One Punch Hotpot | sculpt, export and animate the two projection rigs in Blender."""
from pathlib import Path
from math import pi,cos,sin,copysign
import sys,struct,bpy
sys.path.insert(0,str(Path(__file__).resolve().parent))
import build as b
from build import V,grid,group,ball,tube,pivot,path,bend,flush,leather
from engrave import nib,flurry
# The local strike direction is -Y in Blender, +Z in the game.
def signed(a,p=.8):return copysign(abs(a)**p,a)
def loft(rows,n=24,p=.78):
    # Each station defines advance, half width, half height, centre height and tint.
    def vertex(i,j):
        d,rx,rz,h,color=rows[j]
        a=2*pi*i/n
        return (rx*signed(cos(a),p),-d,h+rz*signed(sin(a),p)),color
    grid('shell',n,len(rows)-1,vertex,b.leather)
def cuff(z,x,h,thick,color,lit):
    loft([(z+u*thick,x*s,h*s,0,c) for u,s,c in
          [(-.5,.81,color),(-.48,.98,color),(-.28,1,lit),(.23,1,lit),(.48,.98,color),(.5,.78,color)]])
def line(points,r,color,n=10):tube(points,r,color,b.leather,n)
def streak(a,m,c,width,tint):
    line(path(lambda t:bend(a,m,c,t),9),[.002+width*sin(k*pi/9)**.72 for k in range(10)],tint)
def mitten():
    group('Crimson • Twin Comets')
    obj=pivot('Comet')
    loft([(-1.04,.008,.008,0,'6a0e27'),(-1.035,.271,.27,0,'8b1123'),(-.98,.325,.30,0,'cc1422'),
          (-.57,.347,.33,0,'6e1022'),(-.46,.33,.334,0,'780e21'),(-.38,.43,.401,.042,'d11519'),
          (-.24,.494,.48,.055,'fb2513'),(.005,.517,.503,.056,'ff4117'),(.212,.495,.478,.05,'fd3316'),
          (.36,.43,.403,.038,'fd260c'),(.465,.303,.263,.022,'ff681b'),(.51,.106,.094,.01,'ff9426'),
          (.514,.002,.002,.01,'ffb432')],32,.79)
    # The curved knuckle carries three brush clusters, deep umber in
    # shadow and a gilded turn at the ridgeline. Joined to the same prop.
    def knuckle(u,v,h):
        a=u/100;d=v/110
        r=.517-.09*abs(d)-.11*d*d
        return ((r+.013+h*.012)*signed(cos(a)),-d,.055+(r+h*.015)*signed(sin(a)))
    marks=flurry(-21,-15,4,23,20,5.5)+flurry(80,-12,3,18,17,6)+flurry(295,-7,5,21,20,6)
    b.mesh('Knuckle cuts',*nib(knuckle,marks,'3b0d1e','ffae37'),leather)
    cuff(-.75,.36,.34,.36,'531123','bd131e')
    for d in (-.941,-.56):cuff(d,.373,.355,.073,'ed6c16','ffe890')
    cuff(-.424,.389,.375,.04,'97311c','ffae32')
    ball((.354,-.045,-.235),(.219,.316,.212),'fd3a18',b.leather,b.q(b.Z,-.36),n=32,m=20,power=.86)
    # Stitched piping along the palm, side emblems and flame inlays.
    line([(.519*signed(cos(a)),.225,.056+.497*signed(sin(a))) for a in [j*pi/24 for j in range(49)]],.022,'421225')
    line([(.517*signed(cos(a)),.21,.056+.491*signed(sin(a))) for a in [j*pi/24 for j in range(49)]],.013,'ffc142')
    for s in [-1,1]:
        ball((s*.358,.746,0),(.033,.149,.151),'ffbd37',b.leather,n=24,m=18)
        ball((s*.389,.746,0),(.02,.108,.11),'c52c0c',b.leather,n=20,m=14)
        for k in [-1,1]:
            line([(s*.41,.801,k*.065),(s*.414,.70,0),(s*.41,.801,-k*.065)],.016,'fff29d')
        streak((s*.425,.33,.19),(s*.565,.09,.13),(s*.45,-.344,.112),.036,'ffe388')
        streak((s*.43,.35,.12),(s*.553,.103,.07),(s*.499,-.18,.05),.024,'ffac26')
        streak((s*.369,.59,.0),(s*.34,.77,.16),(s*.23,1.58,.32),.067,'ff8124')
    flush()
    return obj
def greave():
    group('Jade • Gale Kick')
    obj=pivot('Gale')
    loft([(-1.48,.005,.005,0,'122755'),(-1.42,.23,.237,0,'15407a'),(-1.27,.327,.30,0,'0969a1'),
          (-.98,.336,.333,.01,'109cbd'),(-.67,.292,.275,0,'1153a1'),(-.41,.25,.236,0,'092865'),
          (-.26,.271,.256,0,'087797'),(-.12,.305,.346,.034,'0fbaba'),(.08,.31,.55,.215,'079eb7'),
          (.236,.336,.665,.301,'0e82ad'),(.348,.327,.658,.313,'10458b'),(.36,.01,.01,.28,'183560')],28,.75)
    cuff(-1.255,.355,.353,.18,'112044','107ab1')
    for z,r in [(-1.154,.35),(-.50,.278)]:
        cuff(z,r,r,.028,'100e23','11162c')
    for z,x in [(-1.365,.357),(-1.152,.367),(-.486,.282)]:
        cuff(z,x,x,.069,'197195','98fff2')
    for z in (-.85,-.726,-.602):cuff(z,.319-(z+.85)*.21,.305-(z+.85)*.21,.04,'0d4674','36e3e1')
    # Solid toe cap and a raised two-piece sole with separate tread bars.
    ball((0,-.231,.8),(.336,.235,.236),'30e4de',b.leather,n=36,m=24,power=.78)
    loft([(.302,.315,.648,.301,'182250'),(.359,.34,.699,.312,'22bad1'),(.392,.347,.704,.312,'d9fff1'),
          (.429,.344,.7,.312,'6fffff'),(.448,.316,.684,.312,'0f89c4'),(.476,.308,.669,.311,'18256b'),
          (.479,.004,.004,.311,'15478e')],32,.752)
    def sole(u,v,h):
        return (u*.006,-.48-h*.014,.32+v*.007)
    b.mesh('Tread cuts',*nib(sole,flurry(-38,-37,4,13,21)+flurry(12,39,3,13,18),'0b1528','137b97'),leather)
    for i in range(10):
        h=-.22+i*.121
        w=.27-.09*((h-.31)/.57)**2
        line([(-w,-.49,h),(0,-.49,h+.058),(w,-.49,h)],.029,'55ffe6' if i%3==0 else '1fbacb')
    for z in (.31,.45,.59):
        line([(-.19,.095-.35*z,z-.05),(0,.173-.35*z,z+.012),(.19,.095-.35*z,z-.05)],.032,'c6fff3')
    for s in [-1,1]:
        ball((s*.302,0,.059),(.042,.211,.21),'ffba50',b.leather,n=32,m=16)
        ball((s*.34,0,.059),(.039,.162,.159),'155884',b.leather,n=32,m=16)
        line([(s*.38,.083,-.018),(s*.38,-.092,.05),(s*.38,.062,.138)],.029,'a2fff3')
        streak((s*.298,.088,.16),(s*.32,.72,.443),(s*.186,1.46,.631),.094,'4ae9ee')
        streak((s*.305,.181,.15),(s*.323,.738,.307),(s*.224,1.63,.315),.052,'a8fff2')
    flush()
    return obj
from effect_mesh import write
mitt,boot=mitten(),greave()
with (b.base/'mini'/'Phantom.bin').open('wb') as out:
    out.write(b'PHM1')
    write(out,mitt);write(out,boot)
# Pairs use linked mesh data. Animate them in staggered pairs for the turntable.
for i,root in enumerate((mitt,boot)):
    coll=root.users_collection[0]
    mirror=root.copy();coll.objects.link(mirror)
    for child in root.children:
        twin=child.copy();coll.objects.link(twin);twin.parent=mirror
    for j,actor in enumerate([root,mirror]):
        s=2*j-1
        for frame,distance,lift,bank in [(1,0,0,0),(16,-.32,.06,.2),(24,1.18,.45,.52),
                                      (33,1.29,.5,.69),(48,.12,.07,.14),(62,0,0,0)]:
            actor.location=((i-.5)*3.6+s*.72,-distance,.78+lift+j*.73)
            actor.rotation_euler=(.12-.19*lift,s*bank,.68*s*.43)
            actor.scale=(-s,1,1)
            actor.keyframe_insert('location',frame=frame+4*j)
            actor.keyframe_insert('rotation_euler',frame=frame+4*j)
scene=b.sc
scene.frame_end=66;scene.render.fps=30;scene.frame_set(30)
group('Studio')
cam=bpy.data.objects.new('Twin strike',bpy.data.cameras.new('Twin strike'))
b.coll.objects.link(cam);cam.location=(5,-11,4);b.look(cam,(0,-1,1.65));cam.data.lens=51;scene.camera=cam
scene.world=bpy.data.worlds.new('Blue hour');scene.world.color=(.033,.026,.082)
for p,hue,w in [((-3,-4,6),'ffeed6',490),((4,-5,4),'d4efff',430),((0,1,5),'b6caff',790)]:
    lamp=bpy.data.lights.new('Glow','AREA');lamp.energy=w;lamp.size=4;lamp.color=b.col(hue)
    lampObj=bpy.data.objects.new('Glow',lamp);b.coll.objects.link(lampObj);lampObj.location=p;b.look(lampObj,(0,-1,1.25))
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            st=area.spaces.active;st.overlay.show_overlays=False;st.shading.color_type='VERTEX'
            st.shading.show_cavity=True;st.region_3d.view_perspective='CAMERA'
scene.render.engine='CYCLES';scene.cycles.samples=8;scene.cycles.use_denoising=True
scene.render.resolution_x=1280;scene.render.resolution_y=720;scene.render.resolution_percentage=100
scene.render.filepath='//../art/Phantoms.png'
bpy.ops.wm.save_as_mainfile(filepath=str(b.base/'models'/'Phantoms.blend'),relative_remap=False)
if '--save-only' not in sys.argv:bpy.ops.render.render(write_still=True)
