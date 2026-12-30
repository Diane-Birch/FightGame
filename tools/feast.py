"""Blender 5.3 | Feast.blend. Seven food models, eat pose and power-up geometry.
Rebuild: blender -b --factory-startup -P tools/feast.py
Export edited models: blender -b models/Feast.blend -P tools/feast.py -- --export
"""
import bpy, math, random, struct, sys
from math import sin,cos,pi,sqrt
from mathutils import Vector,Euler
from pathlib import Path
root=Path(__file__).resolve().parents[1]
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
T=pi*2
V=Vector
rng=random.Random(1457)
def v(p):return (p[0],-p[2],p[1])
def rgb(c):
    if not isinstance(c,str):return c
    return tuple(int(c[i:i+2],16)/255 for i in (0,2,4))
def mix(a,b,t):return tuple(x+(y-x)*t for x,y in zip(rgb(a),rgb(b)))
def lum(c,k):return tuple(min(1,max(0,x*k)) for x in rgb(c))
def linear(c):return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in rgb(c))
flow=[]
def vertex(p,c,alpha=1,u=0,w=0,light=0):
    flow.append((alpha,u,w,light))
    pts.append(v(p));colors.append((*linear(rgb(c)),1))
    return len(pts)-1
def quad(a,b,c,d):faces.append((a,b,c,d))
def sweep(rows,n=10,warp=None,aspect=1,flat=False):
    # Parallel transport of each profile avoids a seam through a bent stem.
    prev=None;start=len(faces)
    axis=V((1,0,0))
    for i,(p,r,col) in enumerate(rows):
        p=V(p)
        t=(V(rows[min(i+1,len(rows)-1)][0])-V(rows[max(0,i-1)][0])).normalized()
        if abs(t.dot(axis))>.97:axis=V((0,0,1)) if abs(t.z)<.94 else V((0,1,0))
        axis=(axis-t*axis.dot(t)).normalized()
        b=axis.cross(t)
        ring=[]
        for j in range(n):
            a=T*j/n
            rr=max(.0001,r)
            offset=axis*cos(a)+b*(sin(a)*aspect)
            q=p+offset*rr
            color=col
            if warp:q,color=warp(i,a,p,q,color)
            ring.append(vertex(q,color))
        if prev is not None:
            for j in range(n):quad(prev[j-1],ring[j-1],ring[j],prev[j])
        else:faces.append(tuple(ring))
        prev=ring
    faces.append(tuple(reversed(prev)))
    if flat:flats.update(range(start,len(faces)))
def path(ps,rs,cols,n=7,**kw):
    if isinstance(cols,str) or type(cols)==tuple:cols=[cols]*len(ps)
    sweep(list(zip(ps,rs,cols)),n,**kw)
def rounded(ps,rs,cs,n,depth=3,**kw):
    # Catmull-Rom rings preserve the hand-authored profile at each knot.
    out=[]
    data=[V((*p,r)) for p,r in zip(ps,rs)]
    for i in range(len(ps)-1):
        a,b,c,d=[data[max(0,min(len(ps)-1,i+j))] for j in [-1,0,1,2]]
        for j in range(depth):
            u=j/depth
            v=b+.5*u*((c-a)+u*((2*a-5*b+4*c-d)+u*(3*(b-c)+d-a)))
            out.append((v[:3],v.w,mix(cs[i],cs[i+1],u)))
    sweep(out+[(ps[-1],rs[-1],cs[-1])],n,**kw)
def lathe(rows,n=16,**kw):sweep([((0,h,0),r,c) for h,r,c in rows],n,**kw)
def egg(center,scale,color,n=9,m=6,rot=(0,0,0),flat=False,rough=0):
    rot=Euler(rot).to_matrix()
    def warp(i,a,p,q,c):
        w=rot@V([k*x for k,x in zip(scale,q)])
        return V(center)+w*(1+rough*sin(3*a+i)*cos(2*i)),lum(c,.87+.16*i/m+.04*cos(a))
    lathe([(sin((i/m-.5)*pi),max(.001,cos((i/m-.5)*pi)),color) for i in range(m+1)],n,warp=warp,flat=flat)
def leaf(p,end,width,lo,hi,bend=0,twist=0,crinkle=0,vein=True,steps=6):
    p,end=V(p),V(end)
    side=V((cos(twist),0,sin(twist)));out=V((-sin(twist),0,cos(twist)))
    mid=[];last=None
    for i in range(steps+1):
        t=i/steps
        m=p.lerp(end,t)+out*(bend*sin(t*pi))
        mid.append(m+out*.012)
        row=[]
        for j in range(-3,4):
            f=j/3
            w=width*(.045+sin(t*pi)**.56)*(.85+.25*t)
            q=m+side*f*w*(1+crinkle*.16*sin(i*4+j))+out*((.08-.18*f*f)*w+crinkle*.045*sin(5*i+3*j)*t*abs(f))
            row.append(vertex(q,lum(mix(lo,hi,t),1.22 if j==0 else .85+.15*cos(j*1.9+t))))
        if last:
            for j in range(6):
                quad(last[j],last[j+1],row[j+1],row[j])

        last=row
    if crinkle>.9:
        for k in [1,3]:
            edge=[mid[j]-side*(.16*k*width)+out*.013 for j in range(3+k,8+k)]
            path(edge,[.001,.007,.009,.006,.001],'547323',5)
        for j in range(2,steps-2,3):
            for sideSign in (-1,1):
                p0=mid[j];p1=mid[j+1];p2=mid[j+2]
                path([p0,p1+side*sideSign*width*.35,p2+side*sideSign*width*.71-out*.026],[.011,.009,.001],mix(lo,hi,.43),6)
    if vein:path(mid,[.004+width*.135*(1-i/steps) for i in range(steps+1)],mix(lo,'fff7aa',.54),5)
def store(name,size=None):
    idx=len(objects)
    if size:
        lo=[min(p[k] for p in pts) for k in range(3)]
        hi=[max(p[k] for p in pts) for k in range(3)]
        factor=size/max(h-l for h,l in zip(hi,lo))
        for i,p in enumerate(pts):pts[i]=tuple((p[k]-(hi[k]+lo[k])*.5)*factor for k in range(3))
    me=bpy.data.meshes.new(name)
    me.from_pydata(pts,[],faces);me.update()
    for f in me.polygons:f.use_smooth=f.index not in flats
    ca=me.color_attributes.new(name='Paint',domain='POINT',type='FLOAT_COLOR')
    ca.data.foreach_set('color',[x for c in colors for x in c])
    mask=me.color_attributes.new(name='Flow',domain='POINT',type='FLOAT_COLOR')
    mask.data.foreach_set('color',[x for c in flow for x in c]);flow.clear()
    me.color_attributes.active_color=ca
    ob=bpy.data.objects.new(name,me)
    (pantry if idx<7 else fx).objects.link(ob)
    ob['export_index']=idx
    ob.location=((idx%7-3)*2.36,0,0 if idx<7 else -2.3-(idx-7)//7*2.5)
    ob.data.materials.append(material);objects.append(ob)
    pts.clear();faces.clear();colors.clear();flats.clear()
def scoring(n,marks,ink):
    # Ride the original rows of the vegetable, not a planar projection.
    # The edge of each nick is almost flush. Rotation reveals its dark lip.
    for row,a,slant in marks:
        for i in range(3):
            line=[]
            for k in range(5-i):
                x,y,z=pts[(row+k)*n+(a+i+slant*k)%n]
                line.append((x,z,-y))
            count=len(line)-1
            path(line,[.0005+(.009-.001*i)*sin(pi*k/count) for k in range(count+1)],ink,5)
def foods():
    # Lantern chilli. Thin tip curls across the silhouette, ribbed calyx, specular stripes.
    curve=[(-.66,-.52,0),(-.53,-.54,0),(-.29,-.49,0),(-.07,-.36,0),(.13,-.16,0),(.25,.07,0),(.29,.25,0),(.27,.4,0),(.23,.47,0)]
    rounded(curve,[.005,.065,.135,.207,.256,.282,.267,.203,.075],
        ['b31822','da1125','f52a16','ff3015','f8220e','ed1110','d90717','b30a12','7e1613'],32,
        warp=lambda i,a,p,q,c:(p+(q-p)*(1+.043*cos(5*a+i*.044)),lum(c,1+.065*cos(4*a))))
    scoring(32,[(6,5,1),(12,10,1),(15,22,-1),(9,27,1)],'650f20')
    path([(.26,.34,0),(.25,.415,0),(.22,.493,0),(.18,.57,0),(.2,.69,0),(.29,.75,0)],[.17,.224,.126,.062,.054,.042],['387325','63aa18','95ce25','52971d','317422','b3da42'],24,warp=lambda i,a,p,q,c:(q+V((0,-.096*(1+cos(a*6)) if i==0 else 0,0)),c))
    egg((.155,.112,.253),(.019,.104,.014),'ffb587',11,8,(0,0,-.147))
    egg((.119,-.046,.248),(.015,.025,.013),'ffcc87',9,5)
    leaf((.18,.579,0),(-.156,.787,.04),.091,'41701b','b5e32d',.024,.2,.1,False,11)
    store('Chilli',1.86)
    # Carrot, with incised growth grooves and separate leaves.
    rounded([(-.21,-.83,0),(-.17,-.63,0),(-.11,-.37,0),(-.04,-.12,0),(0,.11,0),(.015,.28,0),(.01,.37,0),(0,.405,0)],
         [.011,.074,.147,.216,.269,.297,.24,.083],['f27b12','ff9614','ff8017','ff7909','ff8b0a','ffa927','ffb332','f77d15'],28,
         warp=lambda i,a,p,q,c:(p+(q-p)*(1+.023*sin(a*7+i/3)),lum(c,1+.046*cos(a*8))))
    scoring(28,[(6,10,-1),(10,2,1),(13,16,1),(16,25,-1)],'923218')
    for j,(x,y,r) in enumerate([(-.14,-.51,.115),(-.073,-.227,.19),(-.013,.029,.263),(.01,.207,.29)]):
        vec=[.84+(-1)**j*(a-.55) if j%2==0 else 2.22+(a-.55) for a in (0,.32,.67,.92,1.1)]
        path([(x+cos(a)*r,y+.02*sin(3*a),sin(a)*r) for a in vec],[.001,.015,.018,.01,.001],'902f15',6)
    for i in range(6):
        a=i*T/6
        leaf((0,.35,0),(.5*cos(a)+.09,.81+.14*sin(5*a),.38*sin(a)),.163,'34651c','9bd322',.042,a*.4,.66)
    for j in range(3):
        a=T*j/3
        u=V((cos(a),0,sin(a)))
        for h in (.42,.61):
            m=V((.025,h,0))+u*.111
            leaf(m,m+u*.256+V((.05,.139,0)),.063,'34801d','a6e53a',.034,a*.27,.33)
    store('Carrot',1.9)
    # Irregular ribeye, ivory fat rim and curved seams of marbling.
    def steak(i,a,p,q,c):
        x,y,z=q;r=(1+.14*sin(2*a+.55)-.099*cos(3*a)+.045*cos(5*a+.7))
        return V((x*r,y,z*r)),lum(c,1+.065*sin(a*7))
    lathe([(-.21,.56,'873335'),(-.19,.73,'f2b271'),(-.14,.81,'fff1cb'),(-.04,.83,'cb5947'),(.08,.84,'da5746'),(.17,.814,'ffd892'),(.21,.77,'fff4ce'),(.224,.63,'fff1cc'),(.23,.604,'fa6051'),(.234,.28,'cb2529'),(.235,.001,'ed3632')],56,warp=steak,aspect=.82)
    # Inlaid ribbons follow the cut surface; no raised lines casting stray shadows.
    def ribbon(points,w,y,tint):
        last=None
        for j in range(28):
            t=j/27;s=1-t
            a,b,c,d=[V(p) for p in points]
            p=a*s**3+3*b*s*s*t+3*c*s*t*t+d*t**3
            slope=((b-a)*s*s+2*(c-b)*s*t+(d-c)*t*t).normalized()
            n=V((-slope.y,slope.x))*w*(.09+sin(pi*t)**.55)
            row=[vertex((p.x+k*n.x,y,p.y+k*n.y),lum(tint,.83+.17*(k==0))) for k in (-1,0,1)]
            if last:
                for q in range(2):quad(last[q],last[q+1],row[q+1],row[q])
            last=row
    ribbon([(-.55,-.32),(-.087,-.24),(-.43,.42),(.258,.401)],.026,.236,'ffb091')
    ribbon([(-.29,-.096),(-.145,-.14),(-.22,-.345),(.036,-.457)],.016,.237,'ffba97')
    ribbon([(.113,-.444),(.24,-.23),(.15,-.021),(.55,.087)],.015,.237,'ffc9a5')
    ribbon([(.061,.348),(.16,.192),(.243,.093),(.503,.134)],.012,.237,'ffb48b')
    for u in (-.26,-.033,.194):
        ps=[(u+.104,-.288),(u+.05,-.178),(u-.102,.096),(u-.154,.252)]
        ribbon(ps,.046,.24,'bc492c');ribbon(ps,.029,.242,'582021')
        for k in range(3):
            x=u-.043-k*.047;y=-.166+k*.072
            ribbon([(x-.065,y-.038),(x-.012,y),(x+.026,y-.014),(x+.078,y+.046)],.009,.245,'732022')
    store('Steak',1.82)
    # Napa cabbage, layered ruffled leaves and tapered white midribs.
    egg((0,-.004,0),(.395,.69,.38),'e2ec7d',14,10)
    for j in range(2):
        for i in range(6):
            a=(i+.5*j)*T/6
            rad=.38+j*.13;h=.844-j*.385+.12*sin(i*4)
            leaf((-.18*sin(a),-.71,.18*cos(a)),(-rad*sin(a),h,rad*cos(a)),.313+.024*j,'ffefbb','bad837' if not j else '4caa31',.17+j*.041,a,.94,True,13)
    egg((0,-.68,0),(.284,.139,.29),'f7eab3')
    store('Cabbage',1.77)
    # Eight rows of modelled kernels and peeled silk leaves.
    lathe([(-.83,.13,'90a222'),(-.59,.263,'f59813'),(.29,.307,'e98404'),(.66,.23,'f08309'),(.79,.055,'ffdb20')],13)
    for i in range(8):
        h=-.541+i*.17;r=.305-.068*((i-3)/4)**2
        for j in range(10):
            a=T*(j+.057*i)/10
            pigment=rng.choice(['ffcc16','ffdf39','ffb607','ffdd48','ffca02'])
            egg((r*cos(a),h,r*sin(a)),(.109,.106,.102),pigment,10,6,rot=(0,-a,0))
            # Burnished, toasted shoulder where two kernels meet.
            if (i+j)%3==1:
                u=.349-.068*((i-3)/4)**2
                path([(u0*cos(t),h-.063,u0*sin(t)) for t,u0 in [(a-.17,u+.006),(a,u+.046),(a+.17,u)]],
                     [.001,.012,.001],'aa5111',5)
    for j,a in enumerate([0,1.21,2.55,3.74,5.06]):
        leaf((0,-.87,0),(-.61*sin(a),-.18+.39*sin(j*4),.62*cos(a)),.26,'508925','bed92c',.19,a,.2)
    for i in range(9):
        a=i*T/9
        path([(.12*cos(a),.64,.12*sin(a)),(.154*cos(a),.741,.154*sin(a)),(.072*cos(a),.822,.072*sin(a))],[.018,.016,.001],'ffe887',6)
    store('Corn',1.83)
    # Ochre skin with inset eyes, lifted lips and freckling.
    egg((0,0,0),(.72,.557,.553),'de953f',36,22,(0,0,.35),rough=.036)
    scoring(36,[(2,5,1),(6,11,1),(12,2,1),(11,24,-1),(13,33,1)],'70351f')
    for i in range(29):
        t=rng.uniform(-.95,.95);a=i*2.39996
        p=V((.72*cos(t)*cos(a),.557*sin(t),.553*cos(t)*sin(a)))
        p=Euler((0,0,.35)).to_matrix()@p
        r=rng.uniform(.016,.042)
        egg(p*.992,(r*1.1,r*.76,r*.8),'a55727' if i%3 else 'ffca6f',6,4)
    for j in range(2):
        x=(-.37,.116)[j];y=(.07,.257)[j]
        egg((x,y,.425),(.089,.061,.035),'fcc067')
        egg((x,y+.018,.452),(.059,.038,.021),'74381d')
    for i in range(58):
        a=i*2.39996;h=.97*sin(7*i)
        q=Euler((0,0,.35)).to_matrix()@V((.72*cos(h)*cos(a),.557*sin(h),.553*cos(h)*sin(a)))
        egg(q*.992,(.014,.011,.012),['ffbb55','c88032','b76b25'][i%3],5,3)
    store('Potato',1.61)
    # Rare matsutake: fluted stalk, raised skirt, gold rim, radial gills and scales.
    lathe([(-.84,.16,'e48d24'),(-.82,.29,'ffbc38'),(-.7,.392,'ffda62'),(-.44,.364,'fff294'),(-.096,.227,'ffcd41'),(.047,.342,'fff2a2'),(.12,.268,'f98b04'),(.255,.262,'ffbd1a')],48,
        warp=lambda i,a,p,q,c:(p+(q-p)*(1+.043*cos(a*10+i*.33)),lum(c,1+.08*cos(a*10+i*.33))))
    lathe([(.165,.195,'994117'),(.129,.546,'ffb319'),(.12,.729,'ffdf4b'),(.169,.777,'fff599'),(.271,.762,'ffc30a'),(.441,.684,'f89100'),(.687,.431,'ffbb02'),(.77,.235,'ffe336'),(.794,.01,'fff96f')],56,
        warp=lambda i,a,p,q,c:(q+V((0,.022*sin(4*a)*sin(i/8*pi),0)),lum(c,1+.041*cos(a*7))))
    # Model the dark welt under the cap, above the radial gills.
    path([(.772*cos(T*j/48),.161,.772*sin(T*j/48)) for j in range(49)],
         [.019]*49,'8a3a14',6)
    for i in range(32):
        a=T*i/32
        path([(r*cos(a),y,r*sin(a)) for r,y in [(.205,.149),(.54,.11),(.745,.122)]],[.002,.024,.002],'fff5a5',5)
    for i in range(13):
        a=i*2.4;y=.345+.25*(i%3)/2;r=.697-.187*(i%3)/2
        egg((r*cos(a),y,r*sin(a)),(.042,.062,.071),'fff29a',9,6,(0,-a,.64))
    for i in range(8):
        a=i*T/8
        path([(.372*cos(a),-.55,.372*sin(a)),(.359*cos(a),-.4,.359*sin(a)),(.268*cos(a),-.19,.268*sin(a))],[.002,.018,.001],'eba20e',6)
    store('Matsutake',1.78)
def band(r,y0,y1,metal='ce882c',n=32):
    lathe([(y0,r*.89,'532916'),(y0+.011,r,'ae5c19'),(y0+.024,r*1.017,'ffe893'),(y1-.016,r,metal),(y1-.006,r,'ffce5c'),(y1,r*.91,'6b381b')],n)
def ribbon(fn,paint,n=24,m=6):
    # Curved, tapered surface with authored alpha, flow distance and cross-section.
    prev=None
    for i in range(n+1):
        t=i/n;row=[]
        for j in range(m+1):
            s=2*j/m-1
            col,op,glow=paint(t,s)
            row.append(vertex(fn(t,s),col,op,t,.5+.5*s,glow))
        if prev:
            for j in range(m):quad(prev[j],prev[j+1],row[j+1],row[j])
        prev=row
def thread(fn,w,col,n=20):
    path([fn(i/n) for i in range(n+1)],[.0004+w*max(0,sin(i*pi/n))**.49 for i in range(n+1)],col,6)
def pebble(x,y,z,size,c='ffc76b',n=9):
    egg((x,y,z),(size,)*3,c,n,5)
def badge(outline,layers):
    start=len(faces);last=None
    for z,r,col in layers:
        row=[vertex((x*r,y*r,z),col) for x,y in outline]
        if last:
            for j in range(len(row)):quad(last[j-1],last[j],row[j],row[j-1])
        else:faces.append(tuple(reversed(row)))
        last=row
    faces.append(tuple(last));flats.update(range(start,len(faces)))
def shell(count,r,h,offset,brass=False):
    # Hand-cut plates. The recessed side and bevel have different vertex colours.
    for j in range(count):
        a=j*T/count+offset
        shade=rng.choice(['765746','664d44','655049','5c4c42','514443'])
        edge=[(-.95,-.53),(-.61,-.92),(.42,-.96),(.98,-.4),(.83,.72),(.26,.98),(-.77,.94)]
        if brass:edge=[(-1,-.65),(-.75,-1),(.73,-1),(.99,-.62),(.93,.72),(.7,.97),(-.75,.97),(-.98,.69)]
        first=len(faces);prev=None
        profile=[(1,.88,'281a1e'),(1,.994,'733918' if brass else '2d2120'),(.84,1.043,'ffb339' if brass else 'af8a64')]
        if brass:profile+=[(.72,1.035,'7c3614'),(.62,1.064,'c69d64')]
        profile+=[(.53 if brass else .61,1.105,shade)]
        for u,d,col in profile:
            row=[]
            for X,Y in edge:
                b=a+pi*.956*X*u/count
                rr=r*(d+.016*cos(Y*3+j))
                row.append(vertex((rr*sin(b),h*Y*u,rr*cos(b)),lum(col,1+.24*Y+.085*cos(X*4))))
            if prev:
                for k in range(len(row)):quad(prev[k-1],prev[k],row[k],row[k-1])
            prev=row
        c=vertex((r*1.132*sin(a),.013*cos(a),r*1.132*cos(a)),lum(shade,1.24))
        for k in range(len(row)):faces.append((row[k-1],row[k],c))
        flats.update(range(first,len(faces)))
def effects():
    # 07 / Chilli fire. Positive local X points away from the cheek.
    for j,(dx,y,h,width,lean,depth) in enumerate([(-.24,-.21,.71,.083,-.08,-.11),(.025,-.32,1.16,.179,.37,-.08),(.192,-.212,.839,.123,.31,.018),(.027,-.286,.723,.067,.36,.157)]):
        def flame(t,s):
            r=(.001+sin(pi*t**.78)**.88)*(1.21-.49*t)
            return (dx+lean*sin(2.17*t)+.087*sin(t*10.7+j)+s*width*r,y+t*h,depth+.08*r*cos(s*2.4)+.047*sin(7*t+s))
        def heat(t,s):
            edge=abs(s)
            c=mix('fff8b0' if j==3 else 'ffdf26','ff4c04',min(1,t*t+.57*edge))
            return mix(c,'e60818',edge**2),(.99-.94*edge**4)*min(1,8*t,9*(1-t)),.5*(1-edge)
        ribbon(flame,heat,30,10)
        thread(lambda t:flame(t,-.87),.009,'711124',16)
    thread(lambda t:(-.245+.52*t,-.15-.147*sin(t*pi),.16+.055*sin(t*pi)),.024,'ffbd19')
    store('Chilli • Ember curls')
    # 08 / Three long emerald strokes, trailing along -Z.
    for j in range(3):
        def leafwave(t,s):
            sw=sin(t*pi)**.79
            return ((j-1)*.201+.173*sin(4*t+j)+s*.139*sw,.085+j*.113+t*(.205+j*.078)+.137*sin(t*6.35+j)+s*(.181-j*.018)*sw,-t*(1.81-.16*j))
        ribbon(leafwave,lambda t,s:(mix('abff55','008458',abs(s)**.39),(.99-.45*abs(s)**3)*(1-t**2.7),.09),24,6)
        thread(lambda t:leafwave(t,-.54),.012,'edff87')
        thread(lambda t:leafwave(t,.98),.013,'15303a',14)
    store('Carrot • Wind ribbons')
    def arc(r,h,a,b,col,w=.024,n=11):
        ps=[(r*cos(a+(b-a)*j/n),h,r*sin(a+(b-a)*j/n)) for j in range(n+1)]
        path(ps,[w if b-a>=6.28 else .001+w*sin(j*pi/n)**.58 for j in range(n+1)],col,6)
    # 09 / Forward pressure crescent, NOT a spinning wrist ring.
    for j in range(2):
        def wave(t,s):
            a=(t-.5)*(2.65 if not j else 2.04)
            radius=.68+j*.10+(.069-.039*j)*s*sin(t*pi)**.57
            return (radius*cos(a)-.43,radius*sin(a),.11*sin(t*pi)*s)
        ribbon(wave,lambda t,s:(mix('fffdd3','ff7400',abs(s)),(.86-.57*abs(s))*sin(pi*t)**.41,.5),38,6)
        thread(lambda t:wave(t,.86),.013,'fff19b')
        thread(lambda t:wave(t,-1),.014,'561529',17)
    store('Beef • Compression')
    cross=[(-1,-.32),(-.32,-.32),(-.32,-1),(.32,-1),(.32,-.32),(1,-.32),(1,.32),(.32,.32),(.32,1),(-.32,1),(-.32,.32),(-1,.32)]
    badge(cross,[(-.057,.137,'0b2427'),(-.028,.177,'06382d'),(.034,.168,'159d29'),(.061,.138,'fcffe2'),(.064,.119,'4ff613'),(.067,.091,'2dcb11')])
    thread(lambda t:(-.046+.082*t,.136,.071),.009,'ffffff')
    store('Napa • Glass cross')
    # 11 / A curved whole kernel with an ivory germ.
    lathe([(-.146,.017,'ffecb6'),(-.115,.051,'fff4c7'),(-.078,.071,'ffde73'),(.018,.113,'ffb000'),(.089,.113,'ffc10c'),(.122,.091,'ffdf4d'),(.135,.049,'ffed7c'),(.139,.012,'ffffab')],18,aspect=.77,
        warp=lambda i,a,p,q,c:(q+V((.038*(1-i/7)**2,0,.011*cos(a*3))),lum(c,.95+.063*sin(a*3))))
    egg((-.043,.06,.079),(.015,.029,.008),'fff9b9',8,4)
    store('Corn • Golden grain')
    # 12 / Split stone and brass tassets on a leather foundation.
    band(.979,.046,.172,'714126')
    shell(11,1,.163,0,True)
    band(1.031,.113,.19,'cd761b')
    for j in range(11):
        a=T*j/11;pebble(1.06*sin(a),.15,1.06*cos(a),.034)
    store('Potato • Girdle')
    # 13 / A little gilt coronet. Domed mushroom relief, twisted cloud filigree,
    # pearls, setting and ribbed central medallion all modelled in the same units.
    band(.371,-.092,.028,'da8110',48)
    arc(.385,.021,0,T,'ffdb63',.022,40)
    arc(.38,-.081,0,T,'fff2a8',.015,40)
    for i in range(30):
        a=T*i/30;pebble(.377*sin(a),-.038,.377*cos(a),.015,'ffe6a2',6)
    for sign in (-1,1):
        ps=[(sign*x,y,z) for x,y,z in [(0,.046,.326),(.197,.16,.255),(.319,.158,.129),(.439,.268,.018)]]
        rounded(ps,[.088,.069,.057,.025],['a65409','f5970a','ffbf17','e57913'],12)
        rounded([(x,y+.043,z+.034) for x,y,z in ps],[.026,.026,.024,.007],['ffc43b','ffe898','ffe088','fff3b3'],9)
        path([(sign*.314,.024,.142),(sign*.388,.179,.082),(sign*.442,.275,.023)],[.094,.051,.02],'e68812',11)
        for depth in [-.036,.02]:
            def cloud(t):
                a=4.94*t;r=.082*(1-.78*t)
                X=.263+r*cos(a);Y=.105+r*sin(a)
                return (sign*X,Y,.299-X*.25+depth)
            thread(cloud,.022,'ffe481' if depth>0 else '9c4b09',24)
        pebble(sign*.438,.278,.014,.038,'eda317')
        pebble(sign*.443,.334,.014,.054,'fff6dc',14)
        thread(lambda t:(sign*.369*(1-t),.022+.164*sin(t*pi),-.356*t),.037,'ffb920')
    egg((0,.186,.257),(.211,.222,.069),'a35507',30,13)
    path([(.205*cos(t*pi/32),.192+.216*sin(t*pi/32),.304) for t in range(33)],[.021]*33,'ffdf63',9)
    for j in range(11):
        a=pi*(.06+.088*j)
        thread(lambda t:((.113+.072*t)*cos(a),.201+(.108+.073*t)*sin(a),.328),.0063,'ffe187',6)
    egg((0,.194,.34),(.047,.082,.031),'fff3aa',15,8)
    egg((0,.279,.343),(.124,.058,.04),'ffc12c',21,9)
    for j in (-1,0,1):pebble(.056*j,.302-.01*abs(j),.379,.01,'fff5bc',6)
    pebble(0,.42,.262,.047,'ffb719')
    pebble(0,.485,.261,.064,'fff8ee',16)
    egg((0,.037,.372),(.143,.136,.057),'ffb723',21,9)
    egg((0,.037,.396),(.127,.12,.056),'742b05',21,9)
    egg((0,.037,.409),(.119,.111,.057),'fff5ad',21,9)
    store('Matsutake • Crown')
    badge([(sin(j*pi/4)*(.22 if j%2 else 1),cos(j*pi/4)*(.22 if j%2 else 1)) for j in range(7,-1,-1)],[(-.019,.111,'ffb20d'),(0,.135,'ffe23a'),(.026,.105,'fff8a8')])
    store('Glint')
    # Shadow and broken gilt dish around the landing point.
    lathe([(.003,.486,'ffbe38'),(.011,.463,'fff1a4'),(.014,.402,'d0580a'),(.017,.342,'9a3518'),(.018,.235,'692429'),(.019,.01,'5d1824')],32)
    for i in range(3):
        a=T*i/3
        arc(.559,.028,a,a+1.67,'fff1a2',.024,10)
    store('Dish')
    # Open mouth, lower lip, tongue and upper teeth, anchored to the face.
    egg((0,0,0),(.174,.148,.048),'692026',24,12)
    egg((0,-.006,.017),(.149,.126,.049),'38121d',24,12)
    egg((0,-.073,.056),(.112,.047,.015),'ff6572',12,6)
    egg((0,.078,.049),(.099,.032,.021),'fff1cf',11,6)
    store('Bite')
    egg((0,0,0),(.075,.105,.076),'ff9b1b',8,6)
    egg((-.024,.046,.059),(.022,.034,.019),'fff7ae',6,4)
    store('Broth')
    # 18 / Golden, slowly rising spore threads, one set for either side.
    for j in range(3):
        def spore(t,s):
            return (s*.031*sin(t*pi)+.287*sin(6.76*t+j*.47)+j*.049,.023+t*(1.87-j*.25),.144*cos(7.3*t+j))
        ribbon(spore,lambda t,s:(mix('fffcb0','ff8d00',abs(s)),(.91-.76*abs(s))*(1-t**2),.34),31)
    store('Matsutake • Filigree')
    # 19 / Glove, handcrafted palm, thumb and inlaid marbling. Mirror for right.
    egg((0,.019,.054),(.352,.352,.331),'ab1a19',36,22)
    egg((-.241,-.111,.069),(.141,.173,.217),'8c1f16',19,11,(.23,-.26,-.4))
    egg((.002,-.073,-.159),(.251,.228,.121),'641b19',22,11)
    def glove(a,h,r=1.009):
        return (.352*r*cos(h)*sin(a),.019+.352*r*sin(h),.054+.331*r*cos(h)*cos(a))
    # Bifurcating cream seams lie directly on the surface, not on a billboard.
    for start,end,h0,h1,width,wave in [(-2.72,2.88,.39,-.14,.063,0),(-2.36,-.82,-1.04,.24,.12,2),
            (-.99,.58,1.13,-.06,.135,1),(.56,1.86,-.05,1.31,.095,5),(.26,1.83,-1.3,-.39,.107,3),
            (1.7,2.61,-.36,.74,.104,0),(-.76,-.17,.83,1.28,.065,4),(-2.96,-1.62,.98,.31,.101,2)]:
        def seam(t,s):
            a=start+(end-start)*t+.046*sin(t*7+wave)
            h=h0+(h1-h0)*t+.126*sin(t*7.2+wave)+.019*sin(35*t+wave)+s*width*(.14+sin(t*pi)**.62)*(.79+.22*cos(t*16))
            return glove(a,h,1.015)
        ribbon(seam,lambda t,s:(mix('ffe6bd','ee9780',abs(s)),1,0),30,4)
        for u,direction in [(.46,1),(.69,-1)]:
            def fork(t,s):
                u1=u+.204*t
                a=start+(end-start)*u1+.046*sin(u1*7+wave)+.08*sin(t*4)
                h=h0+(h1-h0)*u1+.126*sin(u1*7.2+wave)+direction*(.33*t+.037*sin(13*t))+.022*s*(1-t*t)
                return glove(a,h,1.016)
            ribbon(fork,lambda t,s:(mix('ffd19a','f09b74',t),1,0),10,2)
    for j in range(17):
        h=-1.02+.115*j
        thread(lambda t:glove(-1.14,h+t*.068,1.018),.006,'ed9954',5)
    # Cuff around local Z, with brass trim and a stylized bull relief.
    def cuff(z,r,c):
        path([(r*sin(a*T/36),r*cos(a*T/36)-.028,z) for a in range(37)],[.025]*37,c,8)
    path([(0,-.032,z) for z in [-.392,-.358,-.25,-.185]],[.202,.254,.266,.236],['472128','6e301a','7d3518','461f19'],28)
    cuff(-.36,.246,'ffc157');cuff(-.196,.268,'ee8614')
    for j in range(8):
        a=j*pi/4;pebble(.262*sin(a),.256*cos(a)-.03,-.277,.024,'ffc858')
    for side in (-1,1):
        # Embossed bull head on wrist.
        egg((.241*side,-.027,-.27),(.046,.137,.124),'4c1a16',12,8)
        egg((.279*side,-.026,-.271),(.036,.075,.06),'ffc641',14,8)
        for d in [-1,1]:
            rounded([(.293*side,.006,-.271+.032*d),(.307*side,.029,-.271+.087*d),(.305*side,.085,-.271+.083*d)],[.019,.015,.002],['ffbf33','fdd97c','fffdb5'],7)
        pebble(.305*side,-.094,-.27,.033,'e89512')
    store('Beef • Oxhide glove')
    # 20 / Napa fan, explicit midrib and side veins. The animated leaves open
    # from the ground and leave room for the eyes and feet.
    def napa(t,s):
        w=(.097+.243*t)*sin(pi*t)**.42
        return (.31*t+s*w*(1+.12*sin(t*32+3*s)),t*1.13+.036*sin(5*s*pi)*t**5,.114*sin(4*t)+.132*s*s+.029*sin(13*t+s*7))
    ribbon(napa,lambda t,s:(mix('eaffbc','33b70b',min(1,.24*abs(s)+t**.67)),.94-.15*abs(s),.1),23,14)
    thread(lambda t:napa(t,0),.027,'f9ffb2')
    for j in range(4):
        for side in (-1,1):
            thread(lambda t:napa(.096+j*.175+t*.299,side*t*.86),.008,'edff94',10)
    for side in (-1,1):thread(lambda t:napa(t,side),.011,'dbff86',26)
    store('Napa • Leaf')
    # 21 / Green-gold, translucent leaflets swept off the heels.
    def blade(t,s):
        return (t-.5,.167*sin(pi*t)+s*.16*sin(pi*t)**.8,.061*sin(t*6)+s*.071*sin(t*pi))
    ribbon(blade,lambda t,s:(mix('a8ff3b','00793e',abs(s)**.6),1,.08),20,6)
    thread(lambda t:blade(t,0),.011,'edff83')
    for j in range(3):
        for side in (-1,1):thread(lambda t:blade(.09+j*.18+t*.369,t*side*.87),.003,'c9ff80',7)
    store('Carrot • Leaf')
    # 22 / Refractive dewdrop, highlights held in geometry.
    lathe([(-.096,.01,'c7ffdd'),(-.081,.044,'edffc6'),(-.034,.073,'b3efbd'),(.015,.068,'429473'),(.062,.043,'87e3a7'),(.133,.003,'f8fff2')],15)
    egg((-.021,.02,.056),(.017,.031,.011),'ffffff',9,5)
    pebble((.029),-.06,.04,.013,'efffff')
    store('Napa • Dew')
    # 23 / Golden ribbons along a parabolic kernel path, with fine electric filaments.
    ribbon(lambda t,s:(t,.052*s*sin(pi*t)**.33+.193*sin(t*pi),0),lambda t,s:(mix('ff9731','fff6aa',t),(.95-.83*abs(s))*t,.4),19,4)
    for j in range(2):
        thread(lambda t:(t,.199*sin(t*pi)+.033*sin(43*t+j*8)*sin(t*pi)+j*.029,.013),.011,'fff597' if j else 'ffb917',13)
    store('Corn • Arc')
    # 24 & 25 / Faceted cabochons on the coronet.
    for c,n in [('dc102e','Ruby'),('17c2b6','Tourmaline')]:
        egg((0,.037,.453),(.098,.095,.065),c,12,7,flat=True)
        egg((-.028,.078,.507),(.022,.014,.01),'ffffff',8,4)
        store('Matsutake • '+n)
    # 26 / Armor cuffs facing +Y. Two offset courses of basalt, veined with lava.
    band(.269,-.154,.163,'67321e',24)
    shell(8,.286,.119,0)
    for h in [-.162,.13]:
        band(.295,h,h+.057,'de8929',24)
        for j in range(9):
            a=T*j/9;pebble(.301*sin(a),h+.034,.301*cos(a),.015)
    for i in range(6):
        a=i*T/6+.19
        path([(.317*sin(a+d),h,.317*cos(a+d)) for d,h in [(-.136,.092),(.017,.036),(-.053,-.035),(.112,-.093)]],[.002,.011,.007,.002],['ae4313','ffd040','f86c11','d0612a'],5)
    store('Potato • Basalt cuffs')
    # 27 / Detached shales.
    egg((0,0,0),(.087,.061,.074),'97715a',6,4,(.35,.471,.632),flat=True,rough=.34)
    store('Potato • Shale')
    # 28 / Ridged pepper calyx at each wrist.
    lathe([(-.136,.167,'25401d'),(-.114,.203,'b9d92d'),(-.014,.23,'4e9823'),(.073,.239,'85ce1d')],36,
        warp=lambda i,a,p,q,c:(q+V((0,.104*max(0,cos(a*6))**2 if i==3 else 0,0)),lum(c,1+.147*sin(6*a))))
    arc(.201,-.112,0,T,'ffb334',.018,24)
    store('Chilli • Calyx')
    # 29 / Golden seed sparks.
    egg((0,0,0),(.035,.069,.022),'ffb319',8,5)
    store('Chilli • Seed')
    # 30 / Billboarding plane. All glow, rays and sparks share these Blender vertices.
    for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]:vertex((x,y,0),'ffffff',1,.5+x*.5,.5+y*.5)
    quad(0,1,2,3)
    store('Light • Particle')
    # 31 / Rings of healing light on the ground, tapering at the ends.
    for j in range(4):
        a=j*pi/2
        arc(.93,.0,a,a+1.43,'efffa0',.014,20)
        arc(1.08,.026,a+.42,a+1.56,'befe2b',.008,21)
    store('Napa • Ripple')
def setup():
    global objects,pantry,fx,material,pts,faces,colors,flats
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects=[];pts=[];faces=[];colors=[];flats=set()
    scene=bpy.context.scene
    pantry=bpy.data.collections.new('01 • 沸腾开饭   /   Ingredients')
    fx=bpy.data.collections.new('02 • 吃相与增益   /   Power-ups')
    for group in [pantry,fx]:scene.collection.children.link(group)
    material=bpy.data.materials.new('Glaze • 手绘顶点色')
    material.use_nodes=True
    nodes=material.node_tree.nodes
    bs=nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=.34
    color=nodes.new('ShaderNodeVertexColor');color.layer_name='Paint'
    color.location=(-430,210)
    material.node_tree.links.new(color.outputs['Color'],bs.inputs['Base Color'])
    foods();effects()
    assert len(objects)==32
    fx.hide_render=True
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            sh=area.spaces.active.shading;sh.type='SOLID';sh.color_type='VERTEX';sh.show_cavity=True
            area.spaces.active.region_3d.view_rotation=Euler((1.39,0,0)).to_quaternion()
            area.spaces.active.region_3d.view_location=(0,0,-5)
            area.spaces.active.region_3d.view_distance=16
    for i,angle in enumerate([-.41,-.39,-.46,.27,-.31,-.19,.17]):
        objects[i].rotation_euler=(.88 if i==2 else .025,angle,0)
    cd=bpy.data.cameras.new('Menu');camera=bpy.data.objects.new('Menu',cd)
    scene.collection.objects.link(camera)
    scene.camera=camera;cd.type='ORTHO';cd.ortho_scale=2.36*7
    camera.location=(0,-13,2.2)
    camera.rotation_euler=(V((0,0,0))-camera.location).to_track_quat('-Z','Y').to_euler()
    for p,energy,tone in [((-6,-8,10),1850,(1,.94,.82)),((6,-5,6),1110,(1,.98,.93)),((0,5,7),2350,(1,.85,.5))]:
        light=bpy.data.lights.new('Softbox','AREA');light.energy=energy;light.color=tone;light.size=7
        ob=bpy.data.objects.new('Softbox',light);scene.collection.objects.link(ob)
        ob.location=p;ob.rotation_euler=(-V(p)).to_track_quat('-Z','Y').to_euler()
    world=bpy.data.worlds.new('Apricot');world.color=(.52,.48,.44);scene.world=world
    scene.view_settings.view_transform='Standard';scene.view_settings.exposure=-.34
    scene.render.engine='CYCLES';scene.cycles.samples=96;scene.cycles.max_bounces=2
    scene.cycles.use_denoising=False
    scene.render.resolution_x=7*224;scene.render.resolution_y=224;scene.render.resolution_percentage=100
    scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA';scene.render.image_settings.compression=100
    scene.render.filepath='//../work/Menu-preview.png'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'models'/'Feast.blend'),compress=True)
def export():
    obs=sorted((o for o in bpy.context.scene.objects if 'export_index' in o),key=lambda o:o['export_index'])
    data=bytearray(b'POT2')
    assert len(obs)==32
    for idx,ob in enumerate(obs):
        assert ob['export_index']==idx
        mesh=ob.data
        mesh.calc_loop_triangles()
        cols=mesh.color_attributes['Paint'].data
        # Flow: opacity, longitudinal parameter, lateral parameter, emissivity.
        mask=mesh.color_attributes['Flow'].data
        verts=bytearray();tri=bytearray();lut={}
        for t in mesh.loop_triangles:
            for k in t.vertices:
                vertex=mesh.vertices[k]
                normal=vertex.normal if t.use_smooth else t.normal
                pos=vertex.co
                b=struct.pack('<3h3b3B',*(round(x*16384) for x in (pos.x,pos.z,-pos.y)),*(round(x*127) for x in (normal.x,normal.z,-normal.y)),*(max(0,min(255,round(c*255))) for c in cols[k].color_srgb[:3]))
                b+=bytes(max(0,min(255,round(x*255))) for x in mask[k].color)
                if b not in lut:
                    lut[b]=len(lut);verts.extend(b)
                tri.extend(struct.pack('<H',lut[b]))
        print(idx,ob.name,len(lut),len(tri)//6)
        data.extend(struct.pack('<HH',len(lut),len(tri)//2));data.extend(verts);data.extend(tri)
    print('Feast.bin',len(data))
    dest=root/'mini'/'Feast.bin'
    if '--verify' in args:assert dest.read_bytes()==data
    else:dest.write_bytes(data)
if not args or '--build' in args:setup()
export()
if not args or '--render' in args:
    bpy.context.scene.render.filepath=str(root/'work'/'Menu-preview.png')
    bpy.ops.render.render(write_still=True)
