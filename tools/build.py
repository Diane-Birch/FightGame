"""One Punch Hotpot | run from project root with Blender in background mode."""
import bpy, math, sys, random, os, json, struct
import numpy as np
from math import sin,cos,pi,exp,sqrt
from mathutils import Vector, Quaternion
from pathlib import Path
base=Path(__file__).resolve().parents[1]
os.chdir(base)
sys.path.insert(0,str(base/'tools'))
from engrave import nib, glove_marks, flurry
for d in ['work','art','models','mini']: Path(d).mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
sc=bpy.context.scene
fast='--game' in sys.argv
tau=pi*2
rng=random.Random(320)
V=Vector
def col(h):
    if not isinstance(h,str):return h
    return tuple(((c/255+.055)/1.055)**2.4 for c in bytes.fromhex(h))
def mix(a,b,t):
    t=min(1,max(0,t))
    return tuple(x+(y-x)*t for x,y in zip(col(a),col(b)))
def gain(a,t):return tuple(x*t for x in col(a))
def material(name,rough,bump=0,sheen=0,metal=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    n=m.node_tree.nodes;l=m.node_tree.links
    bs=n.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Metallic'].default_value=metal
    if sheen:bs.inputs['Sheen Weight'].default_value=sheen
    a=n.new('ShaderNodeVertexColor');a.layer_name='Tint';a.location=(-410,260)
    l.new(a.outputs[0],bs.inputs['Base Color'])
    if bump and not fast:
        cr=n.new('ShaderNodeTexCoord');cr.location=(-870,-120)
        nz=n.new('ShaderNodeTexNoise');nz.location=(-600,-120)
        nz.inputs['Scale'].default_value=bump
        nz.inputs['Detail'].default_value=2.4
        l.new(cr.outputs['Object'],nz.inputs[0])
        bm=n.new('ShaderNodeBump');bm.location=(-300,-120)
        bm.inputs['Strength'].default_value=.46
        bm.inputs['Distance'].default_value=.017
        l.new(nz.outputs[0],bm.inputs['Height']);l.new(bm.outputs[0],bs.inputs['Normal'])
    return m
skin=material('Vanilla plush',.68,153,.065)
cloth=material('Brushed cotton',.73,155,.042)
leather=material('Leather',.47,125,.016)
eye=material('Glass bead',.22)
velvet=material('Soft suede',.52,142,.028)
copper=material('Hammered copper',.34,60,0,.64)
rubber=material('Matte',.65)
if fast:skin=cloth=leather=eye=velvet=rubber
def group(name):
    global coll
    coll=bpy.data.collections.new(name);sc.collection.children.link(coll)
def pivot(name,p=(0,0,0),parent=None):
    global part
    part=bpy.data.objects.new(name,None);coll.objects.link(part)
    part.empty_display_size=.08;part.empty_display_type='PLAIN_AXES'
    part.parent=parent
    origins[part]=V(p)
    part.location=V(p)-origins.get(parent,V((0,0,0)))
    return part
def use(o):
    global part
    part=o
origins={};batch={}
def mesh(name,vs,fs,cs,mat):
    # cluster geometry by joint/material to keep the mobile draw count low
    key=(part,mat)
    if key not in batch:batch[key]=([],[],[])
    v,f,c=batch[key];k=len(v);p=origins[part]
    v.extend([tuple(V(a)-p) for a in vs])
    f.extend([tuple(k+i for i in face) for face in fs])
    c.extend([col(x) for x in cs])
def flush():
    for (joint,m),(v,f,c) in batch.items():
        me=bpy.data.meshes.new(joint.name+' '+m.name)
        me.from_pydata(v,[],f);me.update()
        me.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=np.bool_))
        a=me.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
        a.data.foreach_set('color',np.column_stack((np.array(c),np.ones(len(c)))).astype('f').ravel())
        me.materials.append(m)
        ob=bpy.data.objects.new(me.name,me);coll.objects.link(ob);ob.parent=joint
    batch.clear()
def grid(name,n,m,fn,mat,wrap=True,flip=False):
    vs=[];cs=[];fs=[]
    for j in range(m+1):
        for i in range(n):
            v,c=fn(i,j);vs.append(v);cs.append(c)
            if j and (wrap or i<n-1):
                a=(j-1)*n+i;b=(j-1)*n+(i+1)%n
                f=(a,b,b+n,a+n)
                fs.append(f[::-1] if flip else f)
    mesh(name,vs,fs,cs,mat)
def ball(p,r,c,mat=skin,ang=None,n=24,m=16,power=1):
    if fast:n=max(8,n//2);m=max(5,m//2)
    def s(x):return math.copysign(abs(x)**power,x)
    def point(i,j):
        a=i*tau/n;b=(j/m-.5)*(pi-.0002)
        v=V((r[0]*s(cos(b)*cos(a)),r[1]*s(cos(b)*sin(a)),r[2]*s(sin(b))))
        if ang:v.rotate(ang)
        u=V(p)+v
        return u,c(*u) if callable(c) else c
    grid('orb',n,m,point,mat)
def lathe(rows,c,mat=skin,n=80,sy=1,warp=None):
    if fast:n=max(20,n//2)
    def point(i,j):
        a=tau*i/n;z,r=rows[j]
        x=r*cos(a);y=r*sin(a)*sy
        if warp:x,y,z=warp(x,y,z,a,j)
        return (x,y,z),c(x,y,z,a,j) if callable(c) else c
    grid('lathe',n,len(rows)-1,point,mat)
def tube(path,r,c,mat=cloth,n=10):
    pts=list(map(V,path));vs=[];cs=[];fs=[];last=None
    if fast:n=max(5,n//2)
    for j,p in enumerate(pts):
        t=(pts[min(len(pts)-1,j+1)]-pts[max(0,j-1)]).normalized()
        if last is None:last=t.orthogonal().normalized()
        u=(last-t*last.dot(t)).normalized();v=t.cross(u);last=u
        rad=r[j] if type(r)==list else r
        for i in range(n):
            a=tau*i/n
            vs.append(p+rad*(cos(a)*u+sin(a)*v));cs.append(c)
            if j:
                h=(j-1)*n+i;b=(j-1)*n+(i+1)%n
                fs.append((h,b,b+n,h+n))
    fs.extend([tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))])
    mesh('line',vs,fs,cs,mat)
def path(fn,n=18):return [fn(i/n) for i in range(n+1)]
def bend(a,b,c,t):return (1-t)**2*V(a)+2*t*(1-t)*V(b)+t*t*V(c)
def q(axis,a):return Quaternion(axis,a)
X=(1,0,0);Y=(0,1,0);Z=(0,0,1)
def wrapband(z,r,h,color,sy,slant=0):
    rows=[(z+h*f,r+w) for f,w in [(-.49,-.09),(-.51,-.038),(-.41,-.006),(-.25,.004),(-.13,.001),(-.04,-.009),(.11,.002),(.32,.008),(.44,-.004),(.51,-.026),(.49,-.09)]]
    def warp(x,y,b,a,j):return x,y,b+slant*x+.014*sin(3*a+.3*j)
    lathe(rows,lambda x,y,b,a,j:gain(color,[.17,.36,.84,1,.8,.2,.66,1.02,1.18,.78,.32][j]),cloth,80,sy,warp)
def sash(start,side,color,length,dz,w,lift=0):
    ox,oy,oz=start
    def at(t,k):
        return (ox+side*(length*t+.038*k),oy+(.065 if oz<.8 else .17)*t+.045*sin(t*6)+.045*k*sin(t*3),oz+dz*t+.075*sin(6*t+lift)+k*w*(.65+t*.42)-max(t-.90,0)*.65*(1-abs(k)))
    def strip(i,j):
        k=i/4-1;t=j/24
        return at(t,k),gain(color,1+.18*sin(6*k+t*2))
    grid('sash',9,24,strip,cloth,False,flip=side>0)
    for k in [-1,1]:
        tube(path(lambda t:at(t,k),22),.012,'36121b',cloth,6)
        if length>.4:
            fold=[V(at(.02+i*.067,.34*k+.13*sin(i*.58)))+V((0,-.007,0)) for i in range(10)]
            tube(fold,[.001+.008*sin(i*pi/9) for i in range(10)],gain(color,.25),cloth,6)
    if length>.5:
        for k in [-.68,.68]:
            tube(path(lambda t:at(.45+.55*t,k),15),.005,'ffc475',cloth,6)
        for i in range(3):
            t=.69+i*.102
            tube([at(t,-.4),at(t-.042,0),at(t,.4),at(t+.042,0),at(t,-.4)],.007,'ffe097',cloth,6)
def porcini():
    rows=[(1.681,.006),(1.68,.45),(1.655,.63),(1.633,.82),(1.63,.95),(1.647,1.02),(1.683,1.064),(1.739,1.083),(1.81,1.078),(1.895,1.055),(2.01,1.0),(2.13,.91),(2.24,.79),(2.325,.65),(2.395,.48),(2.445,.29),(2.466,.14),(2.472,.001)]
    def warp(x,y,z,a,j):
        h=.009*sin(5*a)+.007*cos(8*a)
        return (x*(1+h),y*(1+h),z+.043*x+.012*sin(4*a)*min(1,rows[j][1]*2))
    def tint(x,y,z,a,j):
        k=min(1,max(0,(j-6+.23*sin(13*a)+.24*sin(31*a))/4))
        if j<=5:return mix('271216','6f2917',j/5)
        return gain(mix('301118',mix('c34019','e3692c',max(0,(z-1.82)*1.39)),.38+.62*k),
                    1+.068*sin(20*x+14*y)+.039*sin(40*x-21*y))
    lathe(rows,tint,velvet,176,.93,warp)
    # Grooves read as a dark line under the overhang even during a roll.
    tube(path(lambda a:warp(1.071*cos(a*tau),.996*sin(a*tau),1.695,a*tau,6),88),
         .016,'311318',velvet,6)
    for i in range(44 if fast else 80):
        a=tau*i/(44 if fast else 80)
        tube([warp(r*cos(a),.93*r*sin(a),z,a,4) for r,z in [(.58,1.66),(.72,1.633),(.91,1.626),(1.018,1.65)]],
             [.01,.025,.031,.009],'b36739' if i%3 else '8d4323',skin,7)
    # Engrave short, broken strokes on meridians all around the crown.
    def rind(u,v,lift):
        a=u/186
        z=1.748+.0044*v
        r=float(np.interp(z,[h for h,r in rows[7:]],[r for h,r in rows[7:]]))+.005+lift*.007
        return warp(r*cos(a),.93*r*sin(a),z,a,9)
    marks=[]
    for i in range(17):
        marks+=flurry(69*i,13+(i*37)%95,2+i%2,18,10 if i%3 else -14,4.7)
    mesh('Crown cuts',*nib(rind,marks,'471720','a54a1a'),velvet)
    for iz,(j,num) in enumerate([(9,10),(11,9),(13,7),(15,4)]):
        for i in range(num):
            a=tau*(i+.43*(iz%2)+.11+rng.uniform(-.15,.15))/num
            f=rng.uniform(-.48,.5)
            z,r=[rows[j][b]+abs(f)*(rows[j+(1 if f>0 else -1)][b]-rows[j][b]) for b in range(2)]
            v=warp(r*cos(a),.93*r*sin(a),z,a,j)
            normal=V((cos(a),sin(a)/.93,(rows[j-1][1]-rows[j+1][1])/(rows[j+1][0]-rows[j-1][0]))).normalized()
            sz=rng.uniform(.033,.086)
            ball(v,(sz*1.19,sz,.014),'4f1813',velvet,V(Z).rotation_difference(normal),16,8)
            ball(V(v)+normal*.013,(sz,sz*.82,.025),'ffe9c7',skin,V(Z).rotation_difference(normal),20,10)
            if i%3==0:
                b=a+.115
                ball(warp(r*cos(b),.93*r*sin(b),z,b,j),(.026,.023,.012),'ffdfac',skin,V(Z).rotation_difference(normal),14,10)
def morel():
    # Geodesic patch boundaries from a perturbed staggered seed lattice
    def surface(t,a):
        r=.737*np.maximum(.0001,np.sin(t*pi))**.58*(1.33-.82*t)
        z=1.57+1.46*t
        return np.stack((r*np.cos(a)+.115*t**2,r*.90*np.sin(a),z+0*a),-1)
    seeds=[]
    for j,(t,count) in enumerate([(.014,5),(.115,10),(.284,12),(.49,10),(.682,9),(.835,6),(.951,4),(1,1)]):
        for i in range(count):
            seeds.append(surface(min(.999,t+rng.uniform(-.035,.035)) if j else t,(i+.51*(j%2)+rng.uniform(-.23,.23))*tau/count))
    n,m=(146,98) if fast else (342,230)
    t,a=np.meshgrid(np.linspace(.00001,.99999,m+1),np.arange(n)*tau/n,indexing='ij')
    pos=surface(t,a);x,y,z=pos.transpose(2,0,1)
    p=pos+.015*np.sin(14*pos[..., [1,2,0]]+9*pos)+.008*np.sin(29*pos[..., [2,0,1]]+12*pos)
    d=np.sum((p[:,:,None,:]-np.array(seeds))**2,axis=3)
    k=np.argpartition(d,1,axis=2)[:,:,:2];s1,s2=np.array(seeds)[k].transpose(2,0,1,3)
    f=np.abs(np.sum((p-(s1+s2)/2)*(s2-s1),axis=2))/np.maximum(.001,np.linalg.norm(s1-s2,axis=2))
    ridge=np.exp(-(f/.042)**1.65)
    normal=np.cross(np.roll(pos,-1,1)-np.roll(pos,1,1),np.gradient(pos,axis=0))
    normal/=np.maximum(1e-8,np.linalg.norm(normal,axis=2)[...,None])
    offset=(.185*ridge-.088+.010*np.sin(25*x+19*y+23*z)+.006*np.sin(50*y+33*z)+.004*np.cos(95*x+52*z-21*y))*np.clip(np.sin(pi*t)*5,0,1)
    if fast:
        offset=.60*offset+.1*(np.roll(offset,1,1)+np.roll(offset,-1,1)+np.roll(offset,1,0)+np.roll(offset,-1,0))
    pos+=normal*offset[...,None]
    def at(i,j):
        g=ridge[j,i];v=pos[j,i]
        return v,mix(mix('371217','c45709',g*1.95+.03), 'ffbe56',g**1.27)
    grid('honeycomb',n,m,at,velvet)

def expressions(tag,body,face,sr):
    """Alternate face parts. Model each against the actual tapered head profile."""
    for s,side in [(1,'L'),(-1,'R')]:
        x=s*.249*sr
        pivot(tag+'_Bruise'+side,face(x,1.25,0),body)
        def socket(i,j):
            t=i*tau/32;r=.002+.998*j/11
            w=.16*sr*r*(1+.045*cos(4*t+.67)+.063*sin(3*t))
            z=1.242+.127*r*sin(t)+.02*r*cos(t)*s
            tint=mix('4f2c59','87426b',min(1,r*1.32))
            if r>.63:tint=mix('87426b','db726a',(r-.63)/.23)
            if r>.86:tint=mix('db726a','ffe0a7',(r-.86)/.14)
            return face(x+w*cos(t),z,.005+.017*(1-r*r)),tint
        grid('Shiner',32,11,socket,skin,True,True)
        # Ridges under the eye, asymmetric on purpose.
        for j in [0,1]:
            points=path(lambda t:face(x+s*sr*(.05+.057*j+.03*t),1.21-.013*j+.027*t,.023),4)
            tube(points,[.001,.006,.008,.006,.001],'612443',velvet,8)
        cx=s*.34*sr
        pivot(tag+'_Cheek'+side,face(cx,1.119,0),body)
        def cheek(i,j):
            a=i*tau/32;r=.001+.999*j/12
            x=cx+sr*.177*r*cos(a)
            z=1.113+.113*r*sin(a)+.025*s*r*cos(a)
            y=.122*(1-r*r)**2-.004
            return face(x,z,y),mix('d44e53','ffdfab',r**1.7)
        grid('Puff',32,12,cheek,skin,True,True)
        for j in [0,1]:
            ball(face(cx+s*j*.028,1.152-.016*j,.101-.006*j),(.014-.005*j,.007,.008),'ffd3a2',eye,n=12,m=8)
    pivot(tag+'_Grimace',face(0,1.145,0),body)
    ball(face(0,1.143,.015),(.155,.026,.066),'401524',velvet,n=36,m=20,power=.76)
    ball(face(.025,1.105,.04),(.069,.012,.018),'fe776e',skin,n=22,m=12)
    for j in [-1,0,1]:
        if j==0:pivot(tag+'_Incisor',face(0,1.172,.043),body)
        elif j==1:use(bpy.data.objects[tag+'_Grimace'])
        ball(face(j*.071,1.174-.003*abs(j),.043),(.034,.014,.029),'fff9eb',eye,q(Z,j*.125),n=20,m=14,power=.44)
    pivot(tag+'_Drip',face(0,1.248,0),body)
    ball(face(.008,1.248,.014),(.054,.031,.032),'ce5450',skin,n=24,m=14)
    pts=path(lambda t:face(.031+.072*sin(pi*t*.63)+.012*t,1.247-.164*t,.052+.01*sin(t*pi)),14)
    tube(pts,[.012+.006*math.cos(i*pi/8) for i in range(15)],'b40f27',eye,16)
    ball(pts[-1],(.022,.019,.031),'d70d25',eye,n=18,m=14)
    ball(V(pts[-1])+V((-.005,-.018,.009)),(.005,.004,.01),'ffbc92',eye,n=10,m=8)
    # Separate object, animated in camera space as the tooth leaves the mouth.
    pivot(tag+'_Loose',(0,0,0),body.parent)
    ball((0,0,.018),(.066,.049,.064),'fff9e9',eye,n=30,m=22,power=.58)
    for j in [-1,1]:
        ball((j*.03,0,-.04),(.025,.03,.048),'ffebbf',eye,q(Y,-j*.24),n=18,m=12,power=.74)
    use(body)

def fighter(red):
    tag='Bolete' if red else 'Morel'
    group(tag)
    root=pivot(tag)
    body=pivot(tag+'_Torso',(0,0,.56),root)
    color='c7171d' if red else '00888d'
    dark='911928' if red else '04404d'
    brown='39141b'
    sr=1 if red else .805
    rows=[(.166,.005),(.17,.23),(.196,.394),(.25,.519),(.33,.61),(.46,.665),(.58,.671),(.69,.64),(.78,.624),(.87,.617),(.97,.611),(1.05,.605),(1.11,.602),(1.165,.6),(1.22,.596),(1.275,.593),(1.35,.588),(1.43,.582),(1.53,.574),(1.66,.57),(1.77,.55),(1.83,.49),(1.89,.31),(1.92,.001)]
    def bodycolor(x,y,z,a,j):
        shade=.45+.55*min(1,abs(z-(.73 if red else .95))/.195)
        shade*=min(1,.44+3.3*(1.565-z)) if z<1.565 else .44
        shade*=.57+.43*min(1,(z-.16)*4)
        pink=exp(-((abs(x)-.36*sr)/(.10*sr))**2-((z-1.162)/.078)**2)*.94 if y<0 else 0
        return gain(mix('ffdcad','f55548',pink),shade)
    lathe([(z,r*sr) for z,r in rows],bodycolor,skin,144,.91)
    def face(x,z,ext=.01):
        r=float(np.interp(z,[v[0] for v in rows],[v[1] for v in rows]))*sr
        return (x,-.91*sqrt(max(0,r*r-x*x))-ext,z)
    def stem(u,v,lift):
        a=u/139;z=.185+v*.004
        r=float(np.interp(z,[h for h,r in rows],[r for h,r in rows]))*sr+.003+.007*lift
        return r*cos(a),r*.91*sin(a),z
    marks=[]
    for j in range(9):
        marks+=flurry(j*98,37+j*11%42,3,13,16 if j%2 else -13,4.3)
        marks+=flurry(j*98+23,95,3,14,-11,4.2)
        marks+=flurry(j*98+37,300,4,15,18,4.2)
        if j!=6:marks+=flurry(j*98,178+j*23%45,2,13,15,4)
    mesh('Hatching',*nib(stem,marks,'592a21','c07c46'),skin)
    eyes=pivot(tag+'_Eyes',(0,-.5,1.258),body)
    for s in [-1,1]:
        x=s*.249*sr
        p=face(x,1.259)
        pivot(tag+('_LidL' if s>0 else '_LidR'),p,eyes)
        ball(p,(.065,.048,.082),'30121a',eye,q(Z,s*.41))
        ball(V(p)+V((.004*s-.013,-.043,.032)),(.016,.009,.017),'fff9ed',eye,n=12,m=8)
        use(body)
        pts=path(lambda t:face(s*sr*(.094+.28*t),1.352+.103*t+.016*sin(pi*t),.021),12)
        tube(pts,[.005+.041*(sin(pi*i/12)**.41)*(1.14-.48*i/12) for i in range(13)],'481f1b',velvet,12)
        for j in range(3):
            x=s*(.338+j*.04)*sr
            ball(face(x,1.166+.011*sin(j*2),.003),(.009,.008,.009),'ffb58e',skin,n=10,m=6)
    expressions(tag,body,face,sr)
    mouth=pivot(tag+'_Mouth',face(0,1.16,0),body)
    if red:
        # recessed smile with a curved tongue
        def smile(i,j):
            t=i/26*2-1;u=j/10
            z=1.114+.023*t*t+.077*abs(t)**3+u*.094*(1-t**2)
            return face(t*.144,z,.012),mix('571c1b','ac2932',1-u)
        grid('smile',27,10,smile,velvet,False)
        ball(face(0,1.134,.013),(.073,.013,.022),'ff7368',velvet)
        use(body)
        wrapband(1.556,.629,.189,color,.94,.085)
        ball((-.55,.105,1.527),(.118,.124,.112),color,cloth)
        pivot(tag+'_Scarf',(-.55,.11,1.525),body)
        sash((-.55,.11,1.525),-1,color,.96,.20,.095)
        sash((-.54,.14,1.525),-1,'bc1928',.67,-.086,.067,.9)
        use(body)
        wrapband(.725,.687,.177,color,.90,.033)
        ball((-.287,-.607,.714),(.122,.141,.102),dark,cloth)
        ball((-.287,-.747,.714),(.077,.021,.073),'ffbd57',copper)
        ball((-.287,-.765,.714),(.051,.011,.05),'af3218',leather)
        ball((-.287,-.774,.731),(.034,.011,.016),'ffdd71',copper)
        ball((-.287,-.774,.705),(.013,.011,.023),'ffdd71',copper)
        sash((-.295,-.701,.687),-1,color,.44,-.29,.074,2)
        sash((-.27,-.724,.673),-1,'e42a29',.175,-.27,.056,2)
    else:
        tube(path(lambda t:face((t-.5)*.22,1.151+.035*(t-.5)+.017*sin(pi*t),.01),10),[.008]+[.016]*9+[.008],brown,velvet)
        use(body)
        wrapband(.958,.575,.222,color,.96,-.065)
        wrapband(.875,.555,.14,'075863',.98,.075)
        ball((.49,.003,.953),(.145,.144,.129),color,cloth)
        pivot(tag+'_Scarf',(.50,.052,.974),body)
        sash((.50,.052,.974),1,color,1.03,.105,.114)
        sash((.50,.058,.925),1,'06606a',.86,-.19,.091,.54)
        use(body)
        wrapband(.544,.55,.085,'985127',.92)
        ball((0,-.512,.544),(.082,.021,.078),'ffbd57',copper)
        ball((0,-.526,.544),(.049,.015,.05),'0b5964',leather)
        for j in range(5):
            a=j*tau/5
            ball((.028*sin(a),-.545,.544+.028*cos(a)),(.013,.008,.013),'ffe3a1',cloth,n=10,m=8)
    cap=pivot(tag+'_Cap',(0,0,1.67),body)
    if red:porcini()
    else:morel()
    for s in [-1,1]:
        side='R' if s<0 else 'L'
        joint=pivot(tag+'_Foot'+side,(s*.37*sr,0,.29),root)
        ball((s*.383*sr,0,.227),(.176,.17,.22),'f6cf94',skin,q(Y,-s*.32))
        ball((s*.427*sr,-.077,.121),(.212,.257,.124),'683626',leather,q(Z,.29*s),power=.84)
        ball((s*.427*sr,-.078,.047),(.209,.247,.049),'43252a',rubber,q(Z,.29*s),power=.79)
        def stitch(t):
            return V((s*.427*sr,-.078,.078))+q(Z,.29*s)@V((.206*math.copysign(abs(cos(t))**.84,cos(t)),.25*math.copysign(abs(sin(t))**.84,sin(t)),0))
        tube(path(lambda t:stitch(t*tau)-V((0,0,.009)),28),.014,'260e11',leather,6)
        tube(path(lambda t:stitch(t*tau),28),.009,'df9854',leather,8)
        for z in [.145,.174]:
            tube([V((s*.427*sr,-.078,z))+q(Z,.29*s)@V((xx,-.249+.016*(z>.15),-.008*abs(xx)/.09)) for xx in [-.084,0,.084]],.012,'ffcf8a',cloth,8)
        p=V((s*.524*sr,-.069,.94 if red else .812))
        joint=pivot(tag+'_Arm'+side,p,body)
        end=V((s*(.754 if red else .67),-.687 if s==1 else -.612,1.045 if s==1 else 1.005))
        elbow=V((s*(.796 if red else .68),-.274,.77 if red else .678))
        tube(path(lambda t:bend(p,elbow,end,t),12),[.143+.027*sin(i*pi/12) for i in range(13)],'ffdda4',skin,20)
        ball(p,(.143,.145,.145),'ffdda4')
        axis=(end-elbow).normalized();rot=V(Z).rotation_difference(axis)
        pivot(tag+'_Glove'+side,end,joint)
        wrist=end-axis*.215
        ball(wrist,(.194,.192,.098),dark,leather,rot,power=.64)
        ball(wrist-axis*.051,(.196,.194,.024),'ffc96c',leather,rot)
        ball(end,(.251,.238,.262),lambda x,y,z:gain(color,.86+.26*min(1,max(0,(z-end.z+.23)*2.1))),leather,rot,n=48,m=32,power=.82)
        ball(end+V((-s*.149,-.112,-.091)),(.111,.133,.139),gain(color,.86),leather,q(Y,.5*s))
        # Lay the knuckle scratches ON the superellipsoid in the glove's
        # own space. They share its joint and material, including in replays.
        def palm(u,v,lift):
            x,y=u/66,v/61
            z=max(.001,1-abs(x)**(2/.82)-abs(y)**(2/.82))**(.82/2)
            return end+rot@V((.251*x,.238*y,.262*z+.002+.006*lift))
        mesh('Glove cuts',*nib(palm,glove_marks(),'3b0d1b','762528' if red else '22515a'),leather)
        a0=-1.38 if s==1 else pi-.98
        tube(path(lambda t:end+rot@V((.253*math.copysign(abs(cos(t*tau))**.82,cos(t*tau)),
             .241*math.copysign(abs(sin(t*tau))**.82,sin(t*tau)),.014)),38),.009,'341019',leather,6)
        for j in range(17):
            a=a0+j*tau/17
            def seam(t):return end+rot@V((.253*math.copysign(abs(cos(t))**.82,cos(t)),.24*math.copysign(abs(sin(t))**.82,sin(t)),.019))
            tube([seam(a),seam(a+.10),seam(a+.195)],.007,'ffd091',cloth,6)
    flush()
    return root
if __name__=='__main__':
    left=fighter(True);right=fighter(False)
def pose():
    left.location=(-1.47,0,0);right.location=(1.40,0,0)
    left.rotation_euler.z=.48;right.rotation_euler.z=-.53
    bpy.data.objects['Bolete_ArmL'].rotation_euler.x=-.23
    bpy.data.objects['Morel_ArmR'].rotation_euler.x=-.31
    bpy.data.objects['Morel_Cap'].rotation_euler.y=-.068
def look(obj,target):obj.rotation_euler=(V(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def studio():
    group('Studio')
    pivot('Floor')
    lathe([(-.21,.001),(-.2,2.83),(-.16,2.88),(-.036,2.88),(-.006,2.84),(-.004,.001)],'ffdfac',rubber,156,.73)
    lathe([(-.19,2.87),(-.179,2.9),(-.081,2.9),(-.069,2.87)],'109394',leather,156,.73)
    lathe([(-.071,2.88),(-.064,2.89),(-.049,2.89),(-.04,2.88)],'fbb753',copper,156,.73)
    lathe([(-.002,2.727),(-.001,2.697)],'ca7849',copper,156,.73)
    lathe([(-.002,2.674),(-.001,2.661)],'ca7849',copper,156,.73)
    flush()
    bpy.ops.mesh.primitive_plane_add(size=600,location=(0,0,-.205))
    floor=bpy.context.object
    mat=bpy.data.materials.new('Lagoon');mat.use_nodes=True
    mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*col('70b6be'),1)
    floor.data.materials.append(mat)
    cam=bpy.data.cameras.new('Portrait');o=bpy.data.objects.new('Camera',cam);coll.objects.link(o);sc.camera=o
    o.location=(0,-11,3.77);look(o,(0,0,1.28));cam.lens=55
    sc.world=bpy.data.worlds.new('Sky');sc.world.use_nodes=True
    sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.61,.79,1,1)
    sc.world.node_tree.nodes.get('Background').inputs[1].default_value=.38
    def light(name,power,loc,size,tint):
        ld=bpy.data.lights.new(name,'AREA');ld.energy=power;ld.shape='DISK';ld.size=size;ld.color=col(tint)
        ob=bpy.data.objects.new(name,ld);coll.objects.link(ob);ob.location=loc;look(ob,(0,0,1))
    light('Sun',690,(-4,-4,6),4,'ffe6cc')
    light('Bounce',205,(4,-3,3.5),3,'d2eeff')
    light('Rim',920,(1,2.5,4.8),3,'ffdfac')
    light('Catchlight',65,(0,-4,1.9),2,'fff8ef')
    sc.render.engine='CYCLES';sc.cycles.samples=8;sc.cycles.max_bounces=4
    sc.cycles.use_denoising=True
    sc.render.resolution_x=1000;sc.render.resolution_y=600;sc.render.resolution_percentage=100
    sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - High Contrast'
    sc.view_settings.exposure=-.67
    sc.render.filepath=str(base/'work'/'test.png')
def animate():
    sc.frame_start=1;sc.frame_end=120;sc.render.fps=30
    for frame,name in [(1,'Guard'),(26,'Red feint'),(37,'Red jab'),(71,'Teal windup'),(81,'Teal counter'),(106,'Recover')]:
        sc.timeline_markers.new(name,frame=frame)
    for tag,s in [('Bolete',1),('Morel',-1)]:
        arm=bpy.data.objects[tag+('_ArmL' if s==1 else '_ArmR')]
        body=bpy.data.objects[tag+'_Torso'];cap=bpy.data.objects[tag+'_Cap']
        for f in [1,10,19,26,32,37,40,46,55,64,71,76,81,84,90,99,110,121]:
            t=(f-1)*tau/30
            jab,back=(37,81) if s==1 else (81,37)
            w=exp(-((f-jab)/4.4)**2);h=exp(-((f-back-2)/5.2)**2);c=exp(-((f-jab+6)/4)**2)
            body.location.z=.56+.041*sin(t)-.065*c+.04*h
            body.rotation_euler.y=s*(.025*sin(t)+.137*w-.11*h-.066*c)
            body.rotation_euler.z=s*(.055*sin(t)-.21*w+.12*c)
            arm.rotation_euler.x=-.27+.08*sin(t)-.24*w+.16*c
            arm.scale.y=1+.46*w
            glove=bpy.data.objects[tag+('_GloveL' if s==1 else '_GloveR')]
            glove.scale.y=1/arm.scale.y
            glove.keyframe_insert(data_path='scale',frame=f)
            ribbon=bpy.data.objects[tag+'_Scarf']
            ribbon.rotation_euler.y=.12*sin(t)+.38*w-.29*h
            ribbon.rotation_euler.z=.13*cos(t)+.16*h
            ribbon.keyframe_insert(data_path='rotation_euler',frame=f)
            cap.rotation_euler.y=(0 if s==1 else -.068)+.035*sin(t)-.075*h
            for a,props in [(body,['location','rotation_euler']),(arm,['scale','rotation_euler']),(cap,['rotation_euler'])]:
                for prop in props:a.keyframe_insert(data_path=prop,frame=f)
    sc.frame_set(1)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                st=area.spaces.active;st.overlay.show_overlays=False;st.shading.color_type='VERTEX'
                st.shading.show_cavity=True;st.shading.cavity_type='WORLD';st.region_3d.view_perspective='CAMERA'
                st.region_3d.view_camera_zoom=13
def prize_ring():
    """Chasing, vitreous enamel and interrupted brass rails, in the original
    copper batch. The playable surface stays below the charge tiles."""
    dark='2a101b'
    def chase(profile,steps=176):
        lathe([(h,r) for r,h,c in profile],lambda x,y,z,a,j:profile[j][2],
              copper,steps)
    chase([(1.207,.003,'70231d'),(1.189,.014,dark),(1.146,.017,'41121b'),
           (1.125,.033,'ffdc94'),(1.088,.032,'ef922e'),(1.06,.014,dark),
           (1.036,.004,'43121e')],136)
    chase([(3.76,.004,'652121'),(3.734,.023,dark),(3.693,.018,dark),
           (3.493,.012,'321726'),(3.459,.024,'ffbd57'),(3.428,.024,'f6b249'),
           (3.396,.009,'521c20'),(3.378,.003,'70311e')])
    # Rolled outer edge silhouetted against the audience and the hot oil.
    chase([(5.455,-.117,dark),(5.457,-.065,'301220'),(5.413,-.022,'45141a'),
           (5.379,-.011,'ffcf78'),(5.364,-.02,'e6943b')])
    chase([(5.261,-.05,'f39a41'),(5.234,-.047,'5a1820'),
           (5.192,-.091,dark),(5.174,-.18,'32131a')])
    def stamp(points,colors,h):
        vs=[(x,y,h) for x,y in points]
        if sum(x*v-y*u for (x,y),(u,v) in zip(points,points[1:]+points[:1]))<0:
            vs.reverse();colors=colors[::-1]
        mesh('Chisel',vs,[tuple(range(len(vs)))],colors,copper)
    # Two jagged wings emerging from the mushroom seal. The dark die,
    # bronze bevel and inner flash have distinct profiles, even edge-on.
    for s in [-1,1]:
        for poly,c,h in [
            ([(1.08,-.32),(1.72,.087),(1.48,.104),(2.27,.64),(1.29,.313),(1.47,.245),(1.07,.162)],dark,.009),
            ([(1.09,-.24),(1.59,.057),(1.382,.065),(2.07,.525),(1.39,.307),(1.574,.234),(1.09,.125)],'d37932',.015),
            ([(1.09,-.18),(1.49,.011),(1.283,.026),(1.89,.418),(1.44,.295),(1.578,.227),(1.10,.116)],'ffd484',.021),
            ([(1.28,-.31),(2.12,-.036),(1.64,-.065)],'63211c',.012),
            ([(1.23,-.48),(1.94,-.219),(1.56,-.303)],'ffd089',.013)]:
            stamp([(s*x,y) for x,y in poly],[c]*len(poly),h)
    # Wedge-shaped pieces, with broad dark gaps and a single polished
    # broken edge. Leave the inside of the ring quiet for footwork.
    for k in range(32):
        a=tau*k/32
        cold=cos(a)>.001
        hue=('175467','40b4b2') if cold else ('96211b','fd5829')
        if k%8==0:hue=('8e421e','ffb134')
        def enamel(i,j):
            f=i/5
            r,h,c=[(3.698,.025,dark),(3.663,.038,hue[1]),(3.615,.036,hue[0]),
                   (3.525,.03,hue[0]),(3.497,.021,dark)][j]
            t=a+(f-.5)*.18+(r-3.6)*.154
            if i==0:c=dark
            if i==5:c='ffcb72'
            return (r*cos(t),r*sin(t),h),c
        grid('Enamel',6,4,enamel,copper,False)
        def radial(p,r,z):
            return r*cos(a)-p*sin(a),r*sin(a)+p*cos(a),z
        # Forged facets, not a shiny disc laid over the surface.
        def pin(i,j):
            t=i*pi/3
            w,h,c=[(.074,.037,dark),(.052,.054,'af5322'),(.033,.059,'ffe893')][j]
            return radial(w*sin(t),3.6+w*cos(t),h),c
        grid('Brass hex',6,2,pin,copper)
        stamp([radial(.033*sin(t),3.6+.033*cos(t),0)[:2] for t in [i*pi/3 for i in range(6)]],
              ['fdb245']*3+['fff2bc']*3,.059)
    # Printed impact rays vary in weight, taper and spacing. All are
    # model-space grooves: they track the stage in moving finish cameras.
    rng=random.Random(936)
    for i in range(48):
        a=i*tau/48+rng.uniform(-.023,.023)
        length=rng.uniform(.14,.38)+(.32 if i%6==0 else 0)
        def cut(r,x):return (r*cos(a)-x*sin(a),r*sin(a)+x*cos(a))
        tip=cut(3.34-length,-.15*length)
        stamp([cut(3.369,-.062),cut(3.243,.008),tip,cut(3.31,.034),cut(3.367,.062)],
              ['422026','793320','a14a22','57221d','361322'],.011)
        stamp([cut(3.344,.073),tip,cut(3.199,.045)],['ffd688','a94e2a','e98d48'],.016)
        if i%3==0:
            for j in range(3):
                d=.09+.045*j
                stamp([cut(3.31,d),cut(3.292,d+.027),cut(3.17-.051*j,d-.12)],['5b2420']*3,.012)

def pot():
    group('Hotpot');pivot('Hotpot')
    lathe([(-1,4.87),(-.72,5.12),(-.4,5.29),(-.198,5.34),(-.16,5.36),(-.13,5.42),(-.08,5.43),(-.03,5.38),(-.044,5.28),(-.12,5.20),(-.49,5.15)],lambda x,y,z,a,j:('f8a95a' if j in [4,6,7,8] else 'a5421b'),copper,192)
    lathe([(-.24,5.25),(-.24,4.75),(-.24,4.19)],lambda x,y,z,a,j:mix('b1150b','f45112',.48+.34*sin(27*a+j)),rubber,192)
    lathe([(-.54,4.03),(-.3,4.19),(-.17,4.24),(-.11,4.24),(-.056,4.23),(-.006,4.16),(.001,4.06),(.001,3.99),(.001,3.86),(.001,3.81),(.001,3.77),(.001,2.2),(.001,1.15),(.001,1.10)],lambda x,y,z,a,j:['502027','8f3620','43141a','9c421b','f79332','ffde92','c05c22','562120','68251a','ffba61','984320','bf6433','edab68','82331a'][j],copper,220)
    # A sealed centre (not an open spindle hole). The arena can safely
    # mask scenery behind this disc, even on a close or tilted camera.
    n=110 if fast else 220
    mesh('Copper heart',[(0,0,.001)]+[(1.1*cos(i*tau/n),1.1*sin(i*tau/n),.001) for i in range(n)],
         [(0,i+1,(i+1)%n+1) for i in range(n)],['d67b44']+['82331a']*n,copper)
    prize_ring()
    # Burnished double lip, radial taps and triangular graver marks.
    # The ring and the mushroom crest are geometry, not paint on a disc.
    for radius,z,width,c in [(5.385,-.035,.018,'5a2616'),(4.225,-.041,.024,'491718'),
                              (3.835,.006,.014,'431520'),(1.081,.004,.017,'552020')]:
        tube(path(lambda t:(radius*cos(t*tau),radius*sin(t*tau),z),112),width,c,copper,6)
    def casing(u,v,lift):
        a=u/855;r=3.705-.004*v
        return r*cos(a),r*sin(a),.003+lift*.004
    taps=[m for i in range(37) for m in flurry(i*145,18+i*13%61,2+i%2,22,13,6)]
    mesh('Chased copper',*nib(casing,taps,'5e271d','efa24b'),copper)
    # Inlaid lozenges and a cast mushroom crest. Offset the inlays to prevent z fighting.
    for i in range(48):
        a=i*tau/48;u=V((cos(a),sin(a),0));v=V((-sin(a),cos(a),0))
        # A hollow bevel requires fewer faces than a tube with a little
        # ball. Its four corners stay intact even on the smallest LOD.
        def lozenge(j,k):
            w,h,c=[(1.21,.009,'28101d'),(1,.026,'ffd572'),(.64,.024,'ec8c47'),
                   (.56,.013,'301121'),(.32,.019,'823b20'),(.02,.035,'ffed95')][k]
            return 3.93*u+w*[v*.15,u*.071,-v*.15,-u*.071][j]+V((0,0,h)),c
        grid('Diamond',4,5,lozenge,copper,True,True)
    for s in [-1,1]:
        tube([V((s*5.21,j*.86,-.32)) for j in [-1]]+path(lambda t:(s*(5.23+.63*sin(pi*t)),.86*(2*t-1),-.29+.56*sin(pi*t)**.4),24),.102,'d68538',copper,20)
        for j in [-1,1]:
            ball((s*5.205,j*.86,-.27),(.19,.19,.19),'ffc266',copper,n=16,m=12)
    tube(path(lambda t:(.944*cos(t*tau),.944*sin(t*tau),.018),68),.021,'ffda8f',copper,8)
    for line in [[(-.21,.012),(-.25,-.45),(-.18,-.55),(.18,-.55),(.25,-.45),(.21,.012)],
                 [(-.61,0),(-.55,.29),(-.33,.52),(0,.60),(.33,.52),(.55,.29),(.61,0),(-.61,0)]]:
        tube([(x,y,.008) for x,y in line],.054,'572017',copper,8)
        tube([(x,y,.04) for x,y in line],.036,'ffc975',copper,10)
    for i in range(14):
        a=tau*(i+.37)/14
        p=V((4.7*cos(a),4.7*sin(a),-.22))
        tube(path(lambda t:p+q(Z,a)@V((.142*cos(t*tau),.21*sin(t*tau),.058*cos(t*tau))),18),.047,'89b542',rubber,8)
        for j in range(3):
            ball(p+V((.08*j,.11,.02)),(.048,.044,.041),'ffdc85',rubber,n=10,m=6)
    for i in range(27):
        a=i*tau/27;u=V((cos(a),sin(a),0));v=V((-sin(a),cos(a),0))
        p=u*rng.uniform(4.58,4.94)+V((0,0,-.238))
        if i%3==0:
            ball(p,(.195,.234,.127),'fff0b6',rubber,n=16,m=10)
            ball(p+V((0,0,.064)),(.15,.18,.097),'a04c1f',rubber,n=16,m=10)
        else:
            tube([p+u*.17-v*.38,p-v*.2,p,p+v*.17,p+v*.25],[.004,.073,.098,.078,.028],'f92616',rubber,12)
            tube([p+v*.22,p+v*.30,p+v*.37+u*.071],[.049,.037,.014],'558431',rubber,10)
        for _ in range(3):
            r=rng.uniform(.038,.106)
            ball(p+u*rng.uniform(-.27,.19)+v*.426,(r,r,r*.81),'ffad33',rubber,n=12,m=8)
    flush()
def export(root,name):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in [root,*root.children_recursive]:ob.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.ops.export_scene.gltf(filepath=str(base/'mini'/(name+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_animations=False)
if __name__!='__main__':
    pass
elif fast:
    export(left,'Bolete');export(right,'Morel');pot();export(bpy.data.objects['Hotpot'],'Hotpot')
else:
    pose();studio();animate()
    pot();coll.hide_render=True;coll.hide_viewport=True
    sc.render.resolution_x=1920;sc.render.resolution_y=1152;sc.cycles.samples=16
    for obj in sc.objects:
        if obj.type=='MESH' and obj.parent and obj.parent.name.split('_')[-1].startswith(('Loose','Bruise','Cheek','Drip','Incisor','Grimace')):
            obj.hide_render=True;obj.hide_set(True)
    sc.render.filepath='//../art/Duo-v3.png'
    bpy.ops.wm.save_as_mainfile(filepath=str(base/'models'/'Hotpot-v3.blend'),relative_remap=False)
    if '--save-only' not in sys.argv:bpy.ops.render.render(write_still=True)


