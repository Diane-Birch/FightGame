"""Architecture and botany for the Bai courtyard, inn and gym."""
from studio_mesh import *
from landscape import Patch,template,light,profile
from random import Random

REDWOOD='a64f30';INDIGO='2a447d';BAMBOO='733b2c'
def beam(x,y,z,w,h,c=REDWOOD,t=0,d=12,b=1.7):
    # One unit rail reused even by the long balusters.
    key='oak'
    if key not in cache:cache[key]=shell(rr(12,12,.75,2),6,12,1,True,'Joinery')
    put(cache[key],c,WOOD,transform(x,y,z,w/12,h/12,d/12,t),'Oak')
    if b>0:
        dx=(h/2-b*.5)*sin(radians(t));dy=-(h/2-b*.5)*cos(radians(t))
        block(x+dx,y+dy,z+d/2+.14,w*.96,b,.48,mix(c,'ffd48e',.62),f=FLAT,t=t,name='Sun edge')

def spar(x0,y0,x1,y1,z,h,c=REDWOOD,d=12,b=1.4):
    a=atan2(y1-y0,x1-x0)
    beam((x1+x0)/2,(y1+y0)/2,z,hypot(x1-x0,y1-y0)+2,h,c,a*180/pi,d,b)

def leafball():
    p=Patch();rng=Random(72)
    p.jewel(0,1,-2,22,14,6,'254532',10)
    # Two folded flanks and a low, dark perimeter instead of jewels.
    # Catch the sky on the lifted side of each blade, like a knife cut.
    for i in range(24):
        a=rng.uniform(-pi,pi);r=rng.uniform(.15,1)
        x,y,z=r*21*cos(a),r*13*sin(a),(1-r)*5+2
        u,v=cos(a),sin(a)
        shade=mix('b2cb54','25493b',max(0,min(1,.40+y*.038+rng.uniform(-.23,.23))))
        w,h=rng.uniform(4.3,7.7),rng.uniform(2.65,4.49)
        k=len(p.v)
        for s,t,d,light in [(-1,0,0,.41),(-.29,-.95,.5,.58),(.45,-.82,.7,.78),
                            (1.1,0,1.1,.89),(.46,.91,.34,.52),(-.29,.83,.31,.48),
                            (.11,-.13,3.24,1.32)]:
            p.v.append((x+s*w*u-t*h*v,y+s*w*v+t*h*u,z+d))
            p.c.append(dim(shade,light))
        p.f.extend((k+6,k+j,k+(j-1)%6) for j in range(6))
    return p.finish('Azalea • Leaves')

def floret(large=True):
    p=Patch()
    for j in range(5):
        a=j*tau/5-.34;u=cos(a);v=sin(a)
        k=len(p.v)
        # Five folded, notched petals and a star-shaped golden heart.
        for x,y,z,c in [(1,0,0,'9d1d39'),(4,-3.1,1.4,'d95d77'),(8.6,-3.2,2.1,'ed9494'),
                        (9.4,-1.2,2.5,'ffd4c9'),(8.45,0,2,'f5959a'),(9.8,1.8,2.3,'ffb9b8'),
                        (7,3.6,2.3,'db7385'),(3.7,2.7,1.8,'b2395a'),(5.6,0,3.3,'ffc8c0')]:
            p.v.append((x*u-y*v,x*v+y*u,z));p.c.append(c)
        p.f.extend((k+8,k+i,k+(i-1)%8) for i in range(8))
        p.f.append(tuple(range(k,k+8)))
        if large:p.jewel(2*cos(a+.2),2*sin(a+.2),2,.62,.6,.86,'ffe681',4)
    p.jewel(0,0,1.9,1.8,1.8,1.6,'ffaf14',6)
    return p.finish('Sakura • Blossom')

def bud():
    # A relief, not a billboard. At shrub scale the whole flower measures
    # 5–10 px. Replace 46 triangles and hidden backs with 15 lit facets.
    p=Patch()
    for j in range(5):
        a=j*tau/5-.34;u=cos(a);v=sin(a);k=len(p.v)
        for x,y,z,tint in [(0,0,3,'ffca76'),(5,-4.5,.6,'b4274d'),(9,-2,2,'ffa394'),
                           (8.3,2.8,2.5,'ffcfbf'),(4.1,4.3,1,'d34263')]:
            p.v.append((x*u-y*v,x*v+y*u,z));p.c.append(tint)
        p.f.extend((k,k+t+1,k+t) for t in range(1,4))
    return p.finish('Azalea • Five petals')

def flower(x,y,z,k,angle=0,c='ffffff',thin=1):
    if k<.58:return template('bud',bud,'Azalea • Small flower',x,y,z,k,k*thin,k,angle,c)
    # Drop individual subpixel stamens on small flowers, not the golden
    # centre or the outline of any of the five folded petals.
    large=k>=1.28
    return template(('sakura',large),lambda:floret(large),'Cherry blossom',x,y,z,k,k*thin,k,angle,c)
def shrub(x,y,z,k,rng,bloom=False,night=False):
    c='8e7794' if night else rng.choice(['fbffd6','fff0c0','bfc87a','f8e992','e5ffab'])
    template('shrub',leafball,'Azalea',x,y,z,k,k*rng.uniform(.85,1.5),k,0,c)
    if bloom:
        for i in range(7):
            u=rng.uniform(-15,15);v=rng.uniform(-13,1)
            flower(x+k*u,y+k*v,z+k*11,k*rng.uniform(.24,.52),rng.uniform(0,90),
                   rng.choice(['fff0ee','ffbbbf','ffe1f0']))

def flowering_branch(x,y,z,k=1,side=1,night=False,seed=28):
    rng=Random(seed)
    with group('三月 • Flowering cherry',x,y,z,k*side,k,k,motion=(TREE,0,120)):
        boughs=[
         ([(-42,206),(15,167),(-21,78),(66,38),(119,15),(174,-5),(190,-47)],25,6),
         ([(-16,122),(128,94),(146,19),(252,39),(359,58),(319,83),(490,13)],16,2),
         ([(11,99),(61,108),(65,124),(107,116),(165,104),(186,75),(256,103)],9,1.3),
         ([(129,66),(235,41),(232,111),(310,61),(354,21),(391,33),(414,-19)],6,.7),
         ([(257,40),(348,55),(323,100),(441,119)],4,.67),
         ([(37,53),(56,15),(57,21),(85,-17)],6,.85),
         ([(167,45),(276,10),(268,9),(342,-27)],7,1),
         ([(356,63),(398,23),(440,33),(518,-5)],4,.6)]
        for j,(controls,start,end) in enumerate(boughs):
            line=path(controls,10)
            sizes=[start+(end-start)*(i/(len(line)-1)) for i in range(len(line))]
            pts=[(u,v,j*3+5*sin(i*.57)) for i,(u,v) in enumerate(line)]
            tube(pts,sizes,'58322b' if night else '663224',WOOD,9,name='Cherry • Limb')
            tube([(u,v-sizes[i]*.47,w+sizes[i]*.91) for i,(u,v,w) in enumerate(pts)],
                 [r*.11 for r in sizes],'976039',WOOD,5,name='Cherry • Bark ridge')
            for i in range(3,len(line),3):
                u,v,w=pts[i];a=rng.uniform(-2.5,-.28)
                if i%2 and j>1:a*=-1
                d=rng.uniform(13,45);X=u+d*cos(a);Y=v+d*sin(a)
                if X<3 or Y<-24:continue
                tube([(u,v,w),(u+4,v-3,w+3),(X,Y,w+9)],[2.6,1.7,.55],'553127',WOOD,5,name='Cherry • Twig')
                for l in range(rng.randint(3,6)):
                    U=X+rng.uniform(-19,19);Y1=Y+rng.uniform(-12,12)
                    color=rng.choice(['ffe0e0','fff6f6','ffffff','fff1ec','ffaeb0'])
                    if night:color=mix(color,'d798ce',.34)
                    flower(U,Y1,w+l*2+8,rng.uniform(.74,1.62),rng.random()*95,color,rng.uniform(.58,1))
                if j%2:
                    oval(X+8,Y-2,w+19,8,3.3,2,'a3aa42',MATTE,8,rng.uniform(-40,40),name='Sakura • Leaf')
        for i in range(58):
            u=rng.uniform(9,397);v=rng.uniform(-11,45)
            flower(u,v,rng.uniform(-10,25),rng.uniform(1,2.04),rng.uniform(-47,90),rng.choice(['dd647a','ffdaeb','ffb1ac']))
        # Deep-pink blooms on the shaded side of the same moving limbs.
        # Front blossoms overlap these so the sky peeks through in small gaps.
        for u,v in [(26,63),(101,55),(194,47),(298,36),(393,24),(449,13),(486,3)]:
            for i in range(7):
                flower(u+rng.uniform(-33,32),v+rng.uniform(-21,17),rng.uniform(-23,-9),
                       rng.uniform(.97,1.93),rng.uniform(-22,83),rng.choice(['da7191','ff989e','ffb9c2']))
        for u,v in [(51,45),(15,99),(179,19),(122,37),(231,37),(265,78),(88,110)]:
            flower(u,v,43,2,22)
        if not night:
            halo(89,22,53,57,49,'ffae824c')

def petals(W,z,n=14):
    rng=Random(27)
    for i in range(n):
        x=rng.uniform(-25,W*.38) if i<n*.8 else rng.uniform(W*.48,W-.1)
        y=rng.uniform(3,68);k=rng.uniform(.4,.99)
        with group(None,x,y,z+k*19,k,turn=rng.uniform(-46,48),motion=(PETAL,0,0)):
            oval(0,0,0,10,4.6,1.8,'ffb0ccfa',CERAMIC,8,name='Falling sakura')
            oval(2,1,1.6,7,2,1,'ff799ef8',MATTE,7,t=-7,name='Petal vein')

def runner(x,y,z,w,h,turn=0,kind=0):
    with group('蓝靛 • Bai tie-dye',x,y,z,w/82,h/98,1,turn=turn):
        # Deep folds and raised thread, including the rosette on the apron.
        def folds(u,v):
            return 1.6*sin(u*.51)+.77*cos(u*.18+v*.034)
        band([[(u,v,folds(u,v),dim(INDIGO,1+.18*cos(.51*u))) for u in range(-42,43,3)]
              for v in range(-49,50,14)],SILK,'Indigo • Pleats')
        for u in (-40,40):rod((u,-49,2),(u,49,2),1.14,'8f9ccb',MATTE,6)
        p=Patch()
        if kind==1:
            for i in range(12):
                a=i*pi/6
                p.jewel(17*cos(a),17*sin(a),3,8.4,3.7,1.8,'fff4dc',6,a)
                p.jewel(30*cos(a),30*sin(a),3,4.8,3.3,1.8,'fff4dc',4,a)
                for j in [-1,1]:
                    b=a+j*.132
                    p.jewel(24*cos(b),24*sin(b),3,3.9,2.3,1.7,'ebdbec',4,b+j*.85)
                p.jewel(37*cos(a+.262),37*sin(a+.262),3,2.4,2.2,1.8,'fcf2ed',4,a)
            p.jewel(0,0,3,4,4,2,'ffece9',8)
        else:
            for i in range(16):
                a=i*pi/8
                angle=.097
                p.face([(u*cos(t),u*sin(t),3) for u,t in [(4,a),(36,a-angle),(39,a-.03),(36,a+angle)]],
                       ['f9ebdd','a89abf','fffdf3','eadddf'])
                p.jewel(23*cos(a),23*sin(a),3.3,2,1.7,1,'76689e',6)
        for X,Y in [(-33,34),(33,-34),(33,34),(-33,-34)]:
            for i in range(6):
                a=i*pi/3;p.jewel(X+5*cos(a),Y+5*sin(a),3,3.4,1.3,.8,'fbe6df',5,a)
        if 'linen'+str(kind) not in cache:cache['linen'+str(kind)]=p.finish('Rosette • Embroidered')
        put(cache['linen'+str(kind)],'fff5f7',FLAT)

def lantern(x,y,z,r,lit=False):
    with group('Lacquer • Lantern',x,y,z,r,motion=(LANTERN,0,-56)):
        rod((0,-61,0),(0,-33,0),1.5,'ffc877',GOLD,8)
        rows=[(-38,12,12),(-36,24,24),(-30,34,34),(-16,42,42),(0,45,45),(16,42,42),
              (28,34,34),(36,24,24),(39,12,12)]
        loft(rows,'ff5b20' if lit else 'e42c17',GLAZE,22,'Silk • Lamp',cached='lantern')
        for k in range(7):
            a=pi*(k+.5)/7
            tube([(u*cos(a),v,d*sin(a)) for v,u,d in rows],.78,'ff9e44',SILK,5,name='Lantern • Rib')
        for sign in [-1,1]:rod((0,35*sign,0),(0,43*sign,0),17,'c67b26',GOLD,16)
        for t in range(-3,4):
            rod((t*2.7,42,1),(t*3.9,67,1),1.8,'fec644',GOLD,5)
        if lit:
            halo(0,3,47,92,80,'ff580ecc')
            halo(0,12,51,39,34,'ffca377e')
            oval(0,-4,50,15,9,3,'fff8b6',CERAMIC,10)
            for s in (-1,1):oval(16*s,0,50,9,5,3,'fff6ad',CERAMIC,8,s*14)

def roof(x,y,z,w,h,t=0,night=False):
    with group('檐 • Flying eave',x,y,z,w/200,h/60,w/200,turn=t):
        def tiles():
            p=Patch()
            def ridge(u,v):
                return -18*(abs(u)*.01)**4-5*(abs(u)*.01)**12-37*(1-v)
            for j in range(22):
                u=-100+200*j/22;a=u+200/22
                for k in range(3):
                    b=k/3;d=b+1/3
                    def edge(x,l):
                        return (x*(.79+.21*l),ridge(x,l),l*22)
                    p.face([edge(u,b),edge(a,b),edge(a,d),edge(u,d)],
                           ['343650','202237','4b4660','6d6371'])
                    for q in [-1,1]:
                        def lip(x,l,r):
                            X,Y,Z=edge(x,l)
                            return (X+q*r,Y-r*.22,Z+3-r*.64)
                        p.face([lip(u,b,0),lip(u,b,3.6),lip(u,d,3.6),lip(u,d,0)],
                               'afa5a1' if q<0 else '65647a')
                v=ridge(u,1)
                p.jewel(u,v,25,4.3,4.8,3,'737488',8)
                p.jewel(u-1,v-.15,29,2.4,2.9,1,'343347',6)
            return p.finish('Grey barrel tiles')
        template('roof',tiles,'Clay • Pantiles',0,0,0,c='ac8fa5' if night else 'ffffff')
        for d,u,h0,c in [(15,8,7,'53281d'),(8,14,5,'945431'),(-3,23,2,'b87e48'),(-37,4,3,'817983')]:
            p=[(x,-18*(abs(x)*.01)**4-5*(abs(x)*.01)**12+d,u) for x in range(-100,101,8)]
            tube(p,h0,c,WOOD if d>=0 else CERAMIC,6,name='Eave • Rafter')
        for s in [-1,1]:
            tube([(s*88,-11,22),(s*99,-32,22),(s*110,-40,24)],[4,4,2],'6b6378',CERAMIC,8,name='Ridge finial')
            oval(s*110,-41,24,2.5,3,2.5,'ebc691',GOLD,7)

def cottage(x,y,z,k):
    # One lacquer ridge high above the lime-washed gable.
    with group('Village • Bai',x,y,z,k):
        def house():
            p=Patch()
            p.quad(-43,0,0,86,55,['e9e6ef','fffef7','f0edef','beb8c6'])
            p.face([(-43,-1,0),(-68,-14,-4),(-68,39,-4),(-43,55,0)],
                   ['8e869b','868296','cec3c3','c9bfc8'])
            # Side gable and return of the roof behind the near tile row.
            p.face([(-68,-13,-4),(-59,-34,-6),(-43,-26,-2),(-43,0,0)],
                   ['dfdbd7','948d99','b8adba','b5b0b8'])
            p.face([(-73,-17,-3),(-63,-36,-3),(-43,-33,-2),(-54,-11,-2)],
                   ['535267','848098','545976','393f5a'])
            p.face([(-73,-17,-2),(-54,-12,-1),(-54,-10,-1),(-73,-14,-2)],'343549')
            p.quad(-43,0,.5,86,9,['71697a','746e80','eae6ed','d6d2de'])
            p.quad(-43,48,.5,86,7,'9b98a3')
            p.quad(-43,28,.5,86,1.25,'cfc6c4')
            for x in (-36,-24,14,26):
                p.quad(x-1,10,1,11,14,'f8f1e5')
                p.quad(x,10.5,2,9,13,'844b33')
                p.quad(x+.8,11.4,2.25,7.4,11,['353447','444454','8b8680','7d726c'])
                p.quad(x-1,23.5,3,11,1.3,'88573d')
                for u in (3,5.5):p.quad(x+u,11,2.5,.65,12,'c4915e')
                for v in (14,20):p.quad(x,v,2.6,9,.75,'b98156')
            for u in (-64,-54):
                d=(u+64)*.53
                p.face([(u,-1+d,0),(u+6,2+d,0),(u+6,13+d,0),(u,10+d,0)],'665366')
                p.quad(u+3,d,1,.7,11,'b28a6c')
                p.face([(u-1,10+d,1),(u+7,14+d,1),(u+7,15+d,1),(u-1,11+d,1)],'9b7561')
            p.quad(-10,29,1,20,26,'573d38')
            for u in (-8,.5):p.quad(u,31,2,7.5,24,['724735','58372b','935941','a77852'])
            p.quad(-12,27,3,24,3,'525064')
            for j in range(18):
                a=j*6-54
                def q(u,b):
                    return (u*(.8+.2*b),-27*(1-b)**1.35-11*(u/54)**4,b*6)
                p.face([q(a,0),q(a+6,0),q(a+6,1),q(a,1)],
                       ['514c5d','323648','525366','868898'])
                p.jewel(a,-11*(a/54)**4,7,3.1,2,1,'605e76',7)
                p.jewel(a,-11*(a/54)**4,8,1.4,1.1,.6,'414559',6)
                for i in range(3):
                    b=i/3
                    def rib(u,v):
                        X,Y,Z=q(u,v)
                        return (X,Y,Z+1.1)
                    p.face([rib(a,b),rib(a+1.7,b),rib(a+1.7,b+1/3),rib(a,b+1/3)],
                           ['a09ba5','545673','70778a','c4bec0'])
            return p.finish('Garden • Distant house')
        template('cottage',house,'Village • Houses',0,0,0)
        tube([(-58,-15,4),(-50,-7,4),(-21,-2,4),(21,-2,4),(48,-7,4),(58,-15,4)],
            2.5,'3a3b50',MATTE,6)
        tube([(-53,-39,1),(-42,-31,1),(0,-27,1),(42,-31,1),(54,-38,1)],2.4,'545167',CERAMIC,6)

def compound(x,y,z,k=1,side=1):
    with group('白墙黛瓦 • Court house',x,y,z,side*k,k,k):
        block(119,151,-33,327,262,53,'f6e7e1',f=CERAMIC)
        relief([(72,25),(169,-53),(281,25),(281,115),(112,115)],-3,'fff4f1',26,1.5)
        roof(185,18,1,255,56,10)
        block(88,154,6,202,268,29,'5f2d1c',f=WOOD)
        for j in range(5):
            u=6+j*39;h=212-j*4
            block(u,151,21,36,h,6,'401c16',f=WOOD)
            beam(u,204,32,33,88,'9d5730',d=8)
            beam(u,208,39,24,73,'7e3a23',d=4)
            for t in (-1,0,1):beam(u+t*9,112,34,2.5,109,'a96b46',d=4,b=0)
            for t in range(5):beam(u,75+18*t,42,32,2.2,'955734',d=4,b=.31)
            beam(u-19,141,44,7,268,'96522f')
        for u in (-8,54,119,192):
            beam(u,143,52,15,267,'8d4225',d=20)
            block(u,265,56,23,21,23,'786456',r=3,b=1)
        roof(84,28,61,304,48,14)
        for j in range(5):
            lantern(3+j*41,44+j*8.7,97,.39)
        runner(91,140,84,64,100,-3)
        runner(156,177,80,39,81,-2)
        for j in range(4):
            v=84+j*32
            block(239,v,-1,15,18,12,'79616d',f=WOOD)
            block(239,v,8,9,12,3,'564457')
            for u in (237,241):block(u,v,10,1,13,1,'c38c61',f=FLAT)
            block(239,v+1,11,10,1,1,'c38c61',f=FLAT)
            block(239,v+9,10,18,2,2,'995835',f=WOOD)
        for j in range(3):beam(272+j*6,121,3,2,191,'b49c91')

def window_house(x,y,z,side,night):
    with group('亭 • Lake house',x,y,z,side,1,1):
        block(-5,103,-21,178,236,17,'291925',f=WOOD)
        shade='ffdb7d' if night else '5d454b'
        for j in range(2 if night else 4):
            u=3+j*50
            block(u,92,-9,38,111,23,shade,f=FLAT)
            for i in range(3):beam(u-20+20*i,92,8,4,118,'71331d',d=6,b=.4)
            for i in [42,64,107,133]:beam(u,i,11,40,3,'8a4426',d=4,b=.55)
        for j in ([-4,76] if night else [-4,71,153]):
            beam(j,132,17,17,275,'8e4528',d=25)
            beam(j+5,124,31,2.1,247,'cc7947',d=1,b=0)
        roof(22,13,31,335,88,9,night)
        if night:
            lantern(125,59,74,1,True)
            halo(23,98,44,73,91,'ffa6298e')

def rail(xys,posts,night=False,small=False):
    with group('榫卯 • Balustrade'):
        color='79402a' if night else 'ad5430'
        for l,r in zip(posts,posts[1:]):
            n=max(2,round((r-l)/88))
            for i in range(n):
                x=l+(r-l)*i/n;v=l+(r-l)*(i+1)/n
                y=profile(xys,x);b=profile(xys,v)
                if i:beam(x,y-(35 if small else 46),126,10 if small else 13,57 if small else 86,color,d=14)
                for dy,h,z in ([(-26,6,133),(-49,9,135)] if small else [(-12,17,134),(-55,8,114),(-83,14,139)]):
                    spar(x,y+dy,v,b+dy,z,h,color,13,min(h*.2,2.3))
        for x in posts:
            if night and 250<x<1190:continue
            y=profile(xys,x);k=.57 if small else 1
            with group(None,x,y,149,k):
                beam(0,-53,2,31,110,color,d=24)
                beam(-11,-56,15,4,103,dim(color,1.37),b=0,d=3)
                beam(10,-56,15,4,103,dim(color,.68),b=0,d=3)
                beam(0,-119,4,36,20,dim(color,1.1),d=35)
                beam(0,-107,1,30,5,'5c2616',d=33,b=.4)
                oval(0,-79,18,3,3,2.5,'8f4924',GOLD,8)
            if night and (abs(x-163)<15 or abs(x-1264)<15):
                with group(None,x,y-91,176):
                    block(0,0,0,45,44,37,'763715',r=3,b=1.5)
                    block(0,0,21,37,32,6,'ffca4e',r=2,b=1,f=FLAT)
                    beam(0,0,27,4,34,'ab521e',d=3,b=0)
                    beam(0,-21,4,53,11,'ba7041',d=49)
                    halo(0,0,42,73,68,'ff8a1c89')
                    halo(0,0,43,29,27,'ffffcbde')
