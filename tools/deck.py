"""Planked observation decks, cut stone, inlays and terrace furniture."""
from studio_mesh import *
from landscape import Patch,template,profile
from veranda import beam,spar,runner,flower
from random import Random

def stamp(x,y,z,sx,sy,c,hollow=False):
    with group('松茸 • Inlay',x,y,z,sx,sy,1):
        p=path([(-71,-7),(-67,-41),(-28,-65),(0,-65),(33,-65),(70,-38),(72,-8),
                (74,1),(70,5),(62,6),(36,6),(-36,6),(-65,6),(-73,5),(-72,0),(-71,-7)],7)
        def loop(p):
            tube([(u,v,0) for u,v in p],7 if hollow else 11,c,GOLD if hollow else FLAT,8,loop=True)
        loop(p)
        p=path([(-22,6),(-27,23),(-38,38),(-31,48),(-20,57),(22,57),(31,48),
                (36,38),(29,26),(22,6)],6)
        if hollow:tube([(u,v,0) for u,v in p],7,c,GOLD,8)
        else:
            loop(p)
            ring(0,29,0,23,20,11,c,FLAT,26)
            ring(0,31,0,17,16,5,c,FLAT,26)

def deck(kind,edge):
    rng=Random(598)
    gym=kind=='Gym';night=kind=='Inn'
    base={'Gym':459,'Inn':379,'Stage':347}[kind]
    with group('平台 • Chestnut boards'):
        cols=list(range(-18,1498,49))
        def point(x,u):
            # Perspective joinery, not a repeated decal.
            y=base-147+u*(1+.58*u/450)+(x-630)*(.114 if gym else .007)
            return max(profile(edge,x)-4,y)
        def plank(x,y):
            g=max(0,1-abs((x-635)/770)**2)
            if gym:
                q=max(0,1-(y-480)/248)
                tone=mix('583031','de8959',.18+.52*g+.3*q)
            elif night:
                tone=mix('3c1c29','b96951',.29+.71*g-.79*max(0,(y-395)/344))
            else:tone=mix('401e2a','814341',.45*g+.24)
            return dim(tone,rng.uniform(.945,1.061))
        u=0
        for j in range(34):
            gap=10+j*.42 if gym else 11+j*.48
            rows=[[],[],[],[],[]]
            for x in cols:
                a=point(x,u);b=point(x,u+gap)
                co=plank(x,a)
                for i,(delta,k) in enumerate([(0,.21),(.062,.48),(.085,1.28),(.39,1.04),(1,.79)]):
                    y=a+(b-a)*delta
                    rows[i].append((x,y,92+.36*(y-base),dim(co,k)))
            band(rows,WOOD,name='Chestnut • %02d'%j)
            # Irregular kerfs with a warm upper arris and a cool dark core.
            # Each plank has its own perspective cuts. No repeated imprint.
            if rows[0][0][1]<740 and rows[-1][-1][1]>base-30:
                kerfs=Random(47*j)
                for x0 in (215,635,1080):
                    x=x0+kerfs.uniform(-163,165)
                    y0,y1=point(x,u),point(x,u+gap)
                    if y1-y0<4:continue
                    pts=[]
                    for t in (0,.48,1):
                        y=y0+t*(y1-y0)
                        pts.append((x+(y-y0)*.00094*(x-635),y,92.8+.36*(y-base)))
                    tube(pts,[.48,1.2,.42],'27131b',FLAT,4,name='Join • Mortise')
                    for a in (-6,6):
                        xx,yy,zz=pts[1]
                        oval(xx+a,yy,zz+1,1.96,1.17,.8,'402028',MATTE,7,name='Iron nail')
            u+=gap
        for i in range(314):
            x=rng.uniform(-50,1470);y=rng.uniform(base+10,725)
            if y<profile(edge,x):continue
            angle=.115 if gym else .007
            z=94+.36*(y-base)
            w=rng.uniform(9,69);h=rng.uniform(.29,1.13)
            dx=angle*w
            diamond([(x-w,y-dx,z-.36*dx),(x,y-h,z),(x+w,y+dx,z+.36*dx),(x,y+h,z)],rng.choice(['2e1311bc','fcd29c7a']))
        if gym:
            # Dappled cast shadows on either side of the sunlit training spot.
            for s in (-1,1):
                for i in range(18):
                    x=720+s*rng.uniform(336,819);y=rng.uniform(517,780)
                    halo(x,y,193,rng.uniform(114,308),rng.uniform(37,121),'100f2268',rng.uniform(-20,22))
                for i in range(58):
                    x=720+s*rng.uniform(355,781);y=rng.uniform(535,737)
                    halo(x,y,195,rng.uniform(12,65),rng.uniform(6,22),'ffb77b6b',rng.uniform(-24,12),n=9)
            for x,y,w,h,rot in [(48,563,290,39,-8),(147,507,85,16,-5),(721,499,135,26,0),
                                (794,510,72,14,-6),(301,481,61,11,-4)]:
                halo(x,y,195,w,h,'1b1122c2',rot)
            chalk=Random(310)
            with group(None,724,594,202,1,.52,1):
                rim=[(145*cos(tau*j/216),101*sin(tau*j/216),0) for j in range(216)]
                tube(rim,[chalk.uniform(13.6,16.3) for q in rim],'dfa471',FLAT,8,loop=True,name='Flour • Crest')
            flecks=Patch()
            for j in range(387):
                a=chalk.uniform(0,tau);w=chalk.uniform(.45,2.1);r=chalk.uniform(-13,13)
                x=724+(145+r*1.38)*cos(a);y=594+(52+r*.74)*sin(a)
                flecks.jewel(x,y,214,w,w*.63,.8,chalk.choice(['d99670','f8ca9b','fff5c6']),4,a)
            put(flecks.finish('Inlaid • Chalk chips'),'ffffff',FLAT)
            with group(None,724,590,214,turn=-5):stamp(0,0,0,1.04,.51,'dfa471')
        elif night:
            for u in (72,152,623,831,1267,1377):
                halo(u,415,249,79,193,'ff762686')
                for i in range(9):
                    halo(u+rng.uniform(-18,18),422+i*16,250,41,6,'ffb9465b',n=9)
            # The night terrace uses hammered brass inlays rather than the
            # daylight chalk. A dark rebate and bevels catch the lanterns.
            with group('客栈 • Inlaid practice circle',720,489,256,1,.55,1):
                ring(0,2,-7,590,178,15,'461f25',FLAT,100,seg=6)
                ring(0,0,0,590,178,10,'e59846',GOLD,100,seg=8)
                ring(0,0,6,575,163,2.4,'ffd692',GOLD,96,seg=5)
                for j in range(28):
                    a=tau*j/28
                    oval(590*cos(a),178*sin(a),11,5.8,6.9,2,'ffd891',GOLD,7,name='Brass • Tack')
            stamp(719,530,270,1.34,.625,'ffc46b',True)
        else:
            halo(721,572,226,963,145,'1e090beb')

def paving():
    """Irregular courses with tapered stone cheeks and individual top faces."""
    r=Random(414)
    with group('青石 • Masonry'):
        # Rolled, split and bevelled stones use a common set of masonry moulds.
        # Each prism has a different outline. No UV coordinates.
        def cutstone(seed):
            rng=Random(16+seed)
            p=[(-.49,-.22),(-.33,-.49),(.28,-.48),(.5,-.21),(.48,.28),(.31,.5),(-.25,.47),(-.51,.22)]
            return shell([(x+rng.uniform(-.065,.065),y+rng.uniform(-.048,.048)) for x,y in p],0,.31,.067,True,'Stone • Cut',.045,faceted=True)
        edge=[(0,517),(177,484),(425,468),(835,465),(1250,468),(1520,488),(1672,519)]
        for i in range(19):
            x=i*96
            block(x,profile(edge,x)-12,116,105,34,27,'816056',f=STONE)
        for j in range(2):
            for i in range(52):
                x=i*34-17*(j%2)
                d=profile(edge,x)
                key=i%7
                template(('parapet',key),lambda:cutstone(key),'Stone • Wall',x,d-j*17-8,143,36,20,36,
                         r.uniform(-4,4),r.choice(['cdada2','ae8b71','dbc7b4','be9988']),STONE)
        block(836,772,8,1682,621,15,'c4895e',f=STONE)
        y=459
        for j in range(17):
            h=14+j*2.72
            x=r.uniform(-85,0)
            while x<1760:
                w=(57+j*4.6)*r.uniform(.77,1.4)
                co=r.choice(['d69870','f4b281','cf8a6b','f8b781','db9971','efac7c','f3c28e','d19273'])
                k=r.randrange(9)
                template(('pebble',k),lambda:cutstone(k),'Stone • Paver',x,y+h*.46+r.uniform(-2,2),
                         26+j*4.7+r.uniform(-1,1),w*1.115,h*1.29,36,r.uniform(-4,4),co,STONE)
                x+=w
            y+=h
        # Flakes of mica in the stones. Irregular, angled slivers catch the
        # sun along fractured faces; a darker vein interrupts the occasional one.
        def flakes():
            prng=Random(645);p=Patch()
            for j in range(70):
                x=prng.random()*239;y=prng.random()*96;w=prng.uniform(1.3,16)
                col='fff3cca8' if j%4 else '7d352676'
                dy=prng.uniform(-.26,.26)*w
                p.face([(x-w,y-dy,0),(x,y-prng.uniform(.38,1.1),1),(x+w,y+dy,0),(x,y+.7,0)],
                       ['ffffff00',col,'ffffff00',col])
            return p.finish('Mica • Crystal')
        for j in range(5):
            for i in range(8):
                template('mica',flakes,'Sun • Mica',i*236-22*j,480+100*j,128,1,.81+.08*j,1,t=3*(i%3-1))
        for j in range(79):
            x=j*22
            if 330<x<1315:continue
            k=x if x<836 else 1672-x
            template(('kerb',j%6),lambda:cutstone(j%6),'Kerb',x,475+.00055*(328-k)**2,151,
                     26,11,28,-16 if x<836 else 16,'c3a89e',STONE)
        for j in range(95):
            x=r.choice([r.uniform(0,509),r.uniform(1157,1671)]);y=r.uniform(498,939)
            halo(x,y,179,r.uniform(65,228),r.uniform(19,80),'3519354c',r.uniform(-21,22),n=11)
        for j in range(109):
            x=r.uniform(0,1672);y=r.uniform(484,954)
            halo(x,y,182,r.uniform(22,107),r.uniform(8,39),'ffcf8b81',r.uniform(-25,15),n=9)
        for j in range(71):
            x=r.uniform(0,1672);y=r.uniform(505,946)
            if 460<x<1200:continue
            k=(y-300)/104
            oval(x,y+2,192,k*1.1,k*.44,1.1,'91363c',MATTE,6,r.uniform(-22,22))
            oval(x,y,194,k*1.4,k*.56,1.7,'ff8bae',MATTE,7,r.uniform(-22,22))
        return edge

def bench(x,y,z,w,night):
    with group('长凳 • Bench',x,y,z,w/190,1,1):
        halo(0,0,-47,164,29,'200e20c4')
        for k in (-1,1):
            for d in [-28,11]:beam(k*69-d*.44,d*.49-30,d,23,54,'814322',d=23)
        band([[(-96,-76,-22,'f59a50'),(86,-83,-22,'ad5125')],
              [(-88,-63,20,'c46e3a'),(95,-63,20,'fcba65')]],WOOD,'Bench • Seat')
        beam(0,-53,34,198,23,'ac5e32',d=29)
        if not night:
            # Rolled towel with separate terry folds and woven red bands.
            with group('毛巾 • Stripe',-26,-90,61,turn=-4):
                rod((-42,0,0),(44,0,0),25,'fff1e7',CERAMIC,20)
                for u in (18,32):rod((u,0,0),(u+7,0,0),26,'ca2220',SILK,24)
                terry=Random(32)
                loops=Patch()
                for i in range(226):
                    a=terry.uniform(-1.5,1.5);u=terry.uniform(-40,44)
                    col='fd6052' if 18<u<25 or 32<u<39 else 'f3ded2'
                    loops.jewel(u,25*sin(a),26*cos(a),terry.uniform(.6,1.6),1,.8,col,5)
                put(loops.finish('毛圈 • Cotton stitches'),'ffffff',FLAT)
                oval(-42,0,10,17,25,19,'e9d7cc',MATTE,18)
                p=[]
                for i in range(49):
                    a=i*.24;r=1.6*i/4+1
                    p.append((-42+cos(a)*r*.73,sin(a)*r,28))
                tube(p,3.8,'fff1ed',MATTE,6)
        else:
            runner(-9,-101,61,82,68,-9,1)

def pepper(x,y,z,r,a,red='eb180b',steam=False):
    with group(None,x,y,z,r,turn=a,motion=(CHILLI,0,0) if steam else None):
        # Curved tapered chilli with its own calyx and stem.
        def pod():
            p=Patch();vs=[];fs=[];cols=[]
            for j,(u,v,d) in enumerate([(-9,-1,.43),(-5,1,1.6),(-1,1.3,2.3),(4,.15,3.3),(7,0,2.4),(8,0,.62)]):
                row=[]
                for i in range(7):
                    t=tau*i/7
                    row.append(len(vs));vs.append((u,v+d*cos(t),d*sin(t)))
                    cols.append('fff0df' if i==2 else 'edc0af')
                if j:closed(fs,last,row,True)
                last=row
            return mesh('Red lantern pepper',vs,fs,cols)
        if 'pod' not in cache:cache['pod']=pod()
        put(cache['pod'],red,GLAZE)
        rod((7,0,0),(11,-2,0),1.35,'7f8f1b',MATTE,5,end=.4)
        oval(3,-1,3,1.9,.42,.24,'ffce8b',FLAT,6,t=-11)

def vapor(x,y,z):
    with group('热气 • Steam',x,y,z,motion=(STEAM,0,0)):
        for j in range(4):
            rows=[]
            for i in range(24):
                u=i/23
                width=6.5+u*13
                sx=sin(u*10-j*.4)*(.85+j*.13)*(9+u*15)+j*2-5
                alpha=round((1-u**2)*174*(.8+.2*sin(i*.6)))
                rows.append([(sx+k*width,-u*(113-8*j),j*.7,('fff9ef00' if k else (255,248,218,alpha))) for k in (-1,0,1)])
            band(rows,name='Steam • Wisp')

def supper(x,y,z,r=1):
    rng=Random(26)
    # Coordinates are relative to the centre of the bubbling soup.
    with group('铜锅 • Hearth',x,y,z,r):
        halo(-8,115,-92,156,27,'1e0d23d8')
        halo(1,112,-88,101,17,'270f1eeb')
        for u in (-95,-57,78,99):beam(u,89,-24,23,54,'8d4225',d=21,b=1)
        # Low tea table with slats and a folded blue runner.
        block(0,61,-24,236,23,94,'aa552b',r=8,b=3,f=WOOD)
        for u in range(-112,111,27):
            diamond([(u,49,-48),(u+25,49,-48),(u+29,62,36),(u-1,62,36)],
                    'dd7c3e',WOOD)
        beam(0,74,32,235,16,'994723',d=28)
        runner(29,89,61,105,49,-1,1)
        band([[(-34,47,35,'182f63'),(65,47,35,'324678')],[(-23,65,65,'3b5393'),(82,65,65,'385090')]],
             SILK,'Cloth • Fold')
        copper='cd651e'
        loft([(23,37,28),(41,39,28),(47,45,35),(52,46,37),(54,41,34)],
             copper,GOLD,36,'Copper • Brazier',cached='Brazier')
        for i in range(-3,4):
            a=i*.45;oval(40*sin(a),44,31*cos(a),3.6,2.8,2,'381212',MATTE,8)
        ring(0,53,2,46,33,2.3,'f5a544',GOLD,36,pitch=81)
        # Double wall with a cutaway upper opening. It visibly wraps in
        # front of the broth at the lower inside lip.
        rows=[]
        for h,w,d,col in [(-2,69,59,'ed9837'),(8,68,55,'de6219'),(19,63,48,'bf460b'),
                          (29,55,45,'de7225'),(36,40,35,'954015'),(38,25,29,'62301a')]:
            rows.append((h,w,d,0,0,col))
        def arc(i,a,x,y,z):
            return (x,y+sin(a)*(10-i*1.3),z)
        def beaten(j,a,x,y,z):
            # The fluting of hammered copper continues around the back wall.
            s=.37*sin(19*a+j*.82)+.13*sin(47*a)
            return arc(j,a,x+s*cos(a),y,z+s*sin(a))
        def sheen(base):
            return lambda j,a:dim(base,.86+.39*abs(cos(a*3+.51))**8+.16*abs(cos(18*a+.2)))
        loft([(*row[:-1],sheen(row[-1])) for row in rows],'ffffff',GOLD,68,'Hammered pot',beaten,cached='Hammered')
        ring(0,36,7,39,32,1.52,'7c2e10',GOLD,40,pitch=84,name='Copper • Flange')
        for s in (-1,1):
            with group(None,s*67,0,7,s,1,1):
                tube(bez((-6,-4,6),(28,-28,6),(20,11,10),(-7,18,17),12),3.2,'e99a3f',GOLD,8,name='Lug')
                oval(-4,9,24,5,6,7,'9e3e08',GOLD,10)
        # The liquid meniscus and peppers sit just above the copper rim.
        with group('滚汤 • Rolling surface',motion=(BROTH,0,0)):
            oval(0,-1,39,68,11,29,'ce1908',GLAZE,36,name='Sichuan broth')
            for j in range(18):
                a=tau*j/18
                oval(55*cos(a),6*sin(a),69,4.2,1.03,.74,'ff8c18',GLAZE,8,8*sin(a),name='Chilli oil')
        ring(0,-1,37,71,19,3.4,'fba549',GOLD,46,pitch=57)
        ring(0,-1,37,67,18.6,1.35,'ffe392',GOLD,46,pitch=59)
        for i in range(40):
            u=rng.uniform(-61,61);v=rng.uniform(-5,7)*sqrt(1-(u/65)**2)
            if i%3==0:
                pepper(u,v,71,.63,rng.uniform(-32,32),steam=True)
            elif i%3==1:
                with group(None,u,v-1,70,motion=(BUBBLE,0,0)):
                    oval(0,0,0,4.8,3.65,3.5,'ff7617',GLAZE,10,name='Simmer')
                    oval(-1,-1,3,.98,.63,.34,'ffe795',FLAT,6)
                with group(None,u,v-1,70.5,motion=(RIPPLE,0,0)):
                    ring(0,0,0,3.8,1.4,.54,'ffba56da',FLAT,12,seg=4,name='Simmer • Wake')
            else:oval(u,v,73,2.7,1.48,2,rng.choice(['ffbd48','fada86','a6bd32']),CERAMIC,8)
        with group(None,0,-3,82):
            loft([(-42,14,12),(-39,15,14),(-18,18,17),(-4,24,22),(1,25,22)],
                 copper,GOLD,26,'Chimney',cached='Chimney')
            ring(0,-41,4,15,5,1.83,'ffbf65',GOLD,24,pitch=52)
            oval(0,-41,7,14,2.5,6,'592113',MATTE,14)
        vapor(0,-46,96)
        # A separate small dish, with individual chillies.
        with group('椒碟 • Side',-72,49,107):
            loft([(-1,36,25),(6,31,22),(13,20,18),(15,18,16)],'723928',CERAMIC,20,'Bowl',cached='Bowl')
            oval(0,0,4,37,7,23,'6c3718',MATTE,20)
            ring(0,0,7,36,11,1.5,'ffe9a7',GOLD,24,pitch=58)
            for i in range(17):
                u=rng.uniform(-25,25)
                pepper(u,-rng.uniform(2,13),28+i*.7,.92,rng.uniform(-50,40),rng.choice(['f91a04','c31307','e20e00']))
