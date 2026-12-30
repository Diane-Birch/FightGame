"""Miniature cloisonné objects for the nine original lobby buttons."""
from studio_mesh import *
from engrave import nib,flurry

BROWN='491005';GOLDEN='ffb00d';LIGHT='ffda49';RED='ec211a';DARK='a40704'
IVORY='fff1cf';TURQ='009d99'

def orb(x,y,z,w,h,d,c,t=0,f=GLAZE,n=20):
    return oval(x,y,z,w,h,d,c,f,n,t,name='Enamel')

def glint(x,y,z,w,h,t=0,c='fffedb'):
    orb(x,y,z,w,h,.8,c,t,FLAT,10)

def shield(p,z,c,depth=12,r=2,dome=0,f=GLAZE,edge=0):
    if edge:
        q=list(p)
        if sum(q[i-1][0]*y-q[i-1][1]*x for i,(x,y) in enumerate(q))<0:q.reverse()
        relief(outline(q,-edge),z-depth,BROWN,10,2,MATTE,name='Burnished edge')
    return relief(p,z,c,depth,r,f,dome,'Cloisonné')

def star(x,y,z,r,case=True):
    p=[]
    for i in range(10):
        a=(i*.2-.5)*pi
        k=r*(.58 if i%2 else 1)
        p.append(V((cos(a)*k,sin(a)*k)))
    q=[]
    for i,b in enumerate(p):
        q.extend([b.lerp(p[i-1],.15),b*.945,b.lerp(p[(i+1)%10],.15)])
    with group(None,x,y,z):
        if case:
            shield([tuple(v*1.26) for v in q],-7,BROWN,10,2,1)
        shield([tuple(v) for v in q],1,'d37502',10,1.8,1,GOLD)
        vertices=[(0,0,r*.38)]
        colors=['fffeca'];faces=[]
        for j,s in enumerate([.9,.98,1.0]):
            for i,v in enumerate(q):
                b=len(vertices)
                if not j:faces.append((0,1+i,1+(i-1)%len(q)))
                u,w=v*s
                vertices.append((u,w,([.17,.05,-.02][j]+.075*(i//3%2))*r))
                colors.append(['ffcf23','ffb309','ec7504'][j] if v.y>0 else ['ffe971','ffd11c','f39305'][j])
            row=list(range(len(vertices)-len(q),len(vertices)))
            if j:closed(faces,last,row)
            last=row
        put(mesh('Five ridges',vertices,faces,colors),'ffffff',GOLD)
        glint(-r*.53,-r*.19,r*.24,r*.13,r*.033,-10)

def laurel():
    for s in [-1,1]:
        with group('Laurel',150,0,0,s,1,1):
            curve=[(10,268),(-17,247),(-131,235),(-96,132)]
            strand(curve,-14,10,BROWN,GLAZE,8,14,True)
            strand(curve,7,4.5,GOLDEN,GOLD,8,14,True)
            for x,y,t,size in [(-88,116,31,1),(-110,152,-17,.91),(-84,143,43,.86),(-106,190,-36,1),
                                    (-84,177,33,.85),(-89,224,-65,1),(-73,206,14,.91),
                                    (-54,250,-89,1.1),(-53,227,-28,.98)]:
                with group(None,x,y,0,size,turn=t):
                    orb(0,0,-15,16,27,8,BROWN,n=12)
                    loft([(-22,1,1),(-18,6,4),(-8,10,6),(2,11,7),(12,8.8,5),(21,1,1)],
                         'ffc325',GOLD,10,'Golden leaf',cached='leaf')
                    rod((0,15,5),(0,-15,6),1.2,'ffe68e',GOLD,5,end=.22)
    star(154,62,24,31);star(102,80,22,23);star(207,80,22,23)
    with group('Champion',148,153,49,turn=26):
        orb(4,-3,-38,70,66,22,BROWN,n=30)
        block(-6,34,-26,98,84,24,BROWN,25,4)
        # A single padded fist. Draw the wrist, rolled knuckle and thumb
        # together; pressing the thumb into the palm makes the radial folds.
        contour=path([(-47,44),(-60,19),(-70,-28),(-31,-51),
                      (2,-75),(47,-63),(61,-32),(76,-9),(69,11),(54,23),
                      (43,34),(25,28),(22,15),(22,10),(18,20),(24,38),
                      (26,50),(-35,54),(-47,44)],10)
        if sum(contour[i-1][0]*v[1]-contour[i-1][1]*v[0] for i,v in enumerate(contour))<0:contour.reverse()
        vs=[];fs=[];paint=[]
        for j in range(24):
            a=j*pi/46;w=max(.02,cos(a))
            row=[]
            for X,Y in contour:
                x=(X+5)*w-5;y=(Y+8)*w-8
                dx=x-23;dy=y-5
                d=hypot(dx,dy);b=atan2(dy,dx)
                fold=max(0,1-d/29)*(.62+.38*cos(5*b+.67))**3
                z=3+sin(a)*53-17*max(0,1-d/25)**1.65-5*fold
                shade=1-.28*max(0,1-d/20)-.3*fold
                col=mix('ffcc32','d77300',max(0,min(1,.4+y*.009+x*.003)))
                row.append(len(vs));vs.append((x,y,z));paint.append(dim(col,shade))
            if j:closed(fs,last,row,True)
            else:fs.append(row)
            last=row
        fs.append(last[::-1])
        put(mesh('Knuckle • Embossed leather',vs,fs,paint),'ffffff',GOLD)
        # A narrow grouping of recessed seams, each tapered towards the thumb.
        for line in [[(21,4,39),(18,2,46),(11,-1,51),(6,-7,54)],
                     [(21,5,39),(25,0,43),(27,-5,44),(26,-14,45)],
                     [(24,6,39),(30,7,42),(38,6,40),(43,2,38)]]:
            p=bez(*line,8)
            tube(p,[1.53-.17*i for i in range(len(p))],'9b3905',MATTE,6)
        def brass(u,v,dz):
            q=((u+5)/61)**2+((v+8)/53)**2
            return (u,v,4+53*sqrt(max(.02,1-q))+dz)
        marks=flurry(-41,-1,3,11,-15,4)+flurry(-14,-29,3,12,-9)+flurry(-27,9,3,11,8)
        put(mesh('Chased brass',*nib(brass,marks,'763307','f4a82d')),'ffffff',FLAT)
        glint(-30,-25,50,8,3,-58)
        with group(None,-6,57,47):
            loft([(-18,40,31),(-13,47,38),(8,46,38),(13,43,38)],GOLDEN,GOLD,24,'Boxing cuff')
            orb(0,15,30,43,16,19,'a04803',f=GOLD)
            ring(0,15,46,41,16,3.75,'ffb227',GOLD,32,pitch=-17)
            ring(0,-11,3,46,39,1.7,'a84900',GOLD,28,pitch=83)
            ring(0,-15,2,43,36,2.7,'ffe678',GOLD,24,pitch=83)
            glint(-17,-7,37,6,3)

def friends():
    for side in [0,1]:
        color=RED if side==0 else TURQ
        with group('Friendly',431,0,0,1 if not side else -1,1,1):
            orb(-56,189,-21,62,60,22,BROWN,-13)
            orb(-55,189,26,54,54,45,'ffdfbd',-12,CERAMIC)
            with group(None,-66,155,27,turn=-18):
                orb(0,-6,-46,75,53,34,BROWN)
                loom=[(-51,6,6),(-48,25,20),(-39,43,34),(-26,59,45),(-9,65,48),(6,66,46),(17,60,42)]
                loft(loom,color,GLAZE,26,'Friendly • Cap',lambda i,a,x,y,z:(x,y+8*(x/66)**2-3,z),cached='Friendly')
                strand([(-57,22),(-27,6),(22,9),(52,17)],39,3.8,dim(color,.52),GLAZE,8)
                # Shaped lower edge, rising above the face.
                orb(0,15,9,54,23,18,'ffdbb3',0,CERAMIC)
                for u,v,h in [(-47,-21,9),(-23,-36,11),(23,-37,10)]:
                    orb(u,v,33,h,5,2,IVORY,-8,CERAMIC,12)
            for x,y in [(-60,173),(-26,167)]:
                orb(x,y,83,4.2,5.7,4,'230d06',-19,n=12)
            with group(None,-38,186,83,turn=-12):
                shield(path([(-13,-6),(-8,-3),(9,-3),(12,-6),(10,9),(-9,12),(-13,-6)],6),4,'651505',3,.6)
                orb(0,4,5,8,3.6,1,'ff5047',f=SILK,n=10)
            halo(-72,191,79,17,11,'ff575699')
            for x,y,r in [(-84,217,26),(-78,213,23),(-5,179,10)]:
                orb(x,y,72,r+4.5,r+4.5,11,BROWN)
                orb(x,y,90,r,r,19,color,n=16)
            glint(-83,200,112,4,2,-21)
    for x,t in [(397,-32),(431,0),(466,32)]:
        with group(None,x,73,2,turn=t):
            block(0,0,-8,34,55,12,BROWN,15,2)
            shield(path([(-9,-16),(-10,-27),(10,-27),(9,-16),(9,-10),(5,12),(4,17),
                         (3,22),(-3,22),(-4,17),(-6,9),(-9,-7),(-9,-16)],4),8,GOLDEN,11,2,1,GOLD)

def calendar():
    with group('Diary',710,164,0):
        for x,y,z,w,h,c in [(0,5,0,219,190,BROWN),(0,3,13,204,177,'ae210c'),
                            (-2,5,26,199,165,'ffd993'),(-5,-3,39,198,168,RED),(-2,10,54,142,97,'ffe1a1')]:
            p=[(u-v*.078+x,v+y) for u,v in rr(w,h,26 if w>160 else 14)]
            shield(p,z,c,14,4,1,CERAMIC if w<160 else GLAZE)
        for x in [-39,43]:
            orb(x,-63,48,15,15,6,'660b02')
            p=[(x,-66,59),(x-11,-111,61),(x+17,-118,39),(x+17,-84,5)]
            tube(bez(*p,16),14,BROWN,MATTE,10)
            tube(bez(*[(u,v,d+10) for u,v,d in p],16),8.6,'ffd987',GOLD,12,tips=True)
        tube([(-37,2,61),(-14,26,61),(31,-15,61)],9,'eb130d',GLAZE,12,tips=True)
        orb(-14,26,61,9,9,9,'eb130d',n=12)
        strand([(-69,-80),(-61,-85),(-29,-84),(54,-84)],47,1.8,'fff0bf',CERAMIC,5)

def cup():
    with group('Chalice',150,398,0):
        for s in [-1,1]:
            with group(None,0,0,-12,s,1,1):
                p=path([(50,-19),(126,-84),(125,17),(68,28),(61,29),(57,34),(62,40)],8)
                tube([(x,y,0) for x,y in p],19,BROWN,MATTE,10,tips=True)
                tube([(x,y,16) for x,y in p],10,GOLDEN,GOLD,10,tips=True)
        for y,w,h in [(-29,74,49),(7,73,55),(76,32,38),(111,69,31)]:
            block(0,y,-52,w*2,h*2,18,BROWN,min(w,h)*.78,2)
        loft([(98,47,44),(105,59,49),(123,61,53),(129,49,44)],'773921',GOLD,32,'Mahogany')
        loft([(86,29,29),(90,43,43),(94,45,45),(104,49,49),(108,43,43)],'ffc31f',GOLD,28)
        loft([(39,29,29),(59,19,19),(73,19,19),(87,31,31)],'ffab0d',GOLD,22)
        loft([(-59,62,49),(-54,67,52),(-24,66,51),(3,62,48),(24,55,44),(42,44,37),
              (54,32,25),(61,15,14)],'ffb100',GOLD,32,'Bell • Gold')
        orb(0,-58,5,65,10,44,'be5706',f=GOLD)
        ring(0,-58,11,63,31,3,'ffeb9c',GOLD,36,pitch=74)
        star(0,4,60,39,False)
        glint(-44,-35,48,3,9,-6)

def gloves():
    for side in (-1,1):
        with group('Knuckle',427+side*54,411,0,-side,1,1,turn=-side*-18):
            orb(0,0,-34,70,70,24,BROWN)
            block(-9,60,-14,102,68,21,BROWN,20,4)
            orb(0,0,4,61,61,52,'eb1e16',n=26)
            if side<0:
                orb(49,15,9,25,32,17,BROWN)
                orb(48,15,33,19,27,26,RED,n=18)
            block(-10,72,28,85,42,24,'bc5b00',11,4,GOLD)
            block(-10,65,36,84,32,18,GOLDEN,9,4,GOLD)
            block(-17,65,48,39,14,10,'ffcb15',5,2,GOLD)
            orb(0,64,55,8,8,6,'ffc218',f=GOLD)
            glint(-23,-34,46,8,6,-33)

def canopy():
    block(711,452,0,211,140,33,BROWN,18,5)
    block(711,498,0,228,52,35,BROWN,19,4)
    block(711,496,24,211,36,33,'ffc131',14,4,GOLD)
    block(711,452,31,191,96,32,'ffb512',7,3,GOLD)
    block(712,449,44,153,103,22,'ffdfb2',7,3,CERAMIC)
    for i in range(5):
        a=617+47*i;b=643+34*i;c=RED if i%2==0 else IVORY
        poly=[(b-17,342),(b+17,342),(a+24,397),(a-24,397)]
        shield(poly,84,c,20,3,0,GLAZE,9)
        orb(a,406,52,30,30,10,BROWN)
        p=path([(a-23.3,393),(a-27,414),(a-18,430),(a,430),
                (a+18,430),(a+27,414),(a+23.3,393)],6)
        shield(p,88,c,22,4,1.6,GLAZE)
    block(711,478,69,57,32,12,BROWN,12,3)
    block(711,478,78,32,18,13,'fff0bd',4,2,GOLD)
    p=path([(672,467),(671,442),(746,442),(752,464),
            (756,488),(734,471),(712,471),(687,471),(671,484),(672,467)],7)
    shield(p,90,RED,11,3,4,GLAZE,4)
    glint(695,458,95,7,3,-14)

def barbell():
    # The near and far plates run along the *same* inclined shaft. This
    # exposes the near hub, while the opposite end shows its inner disk.
    with group('Iron',154,704,0,turn=-16):
        with group('Axle',turn=-90,pitch=-29):
            loft([(-101,22,22),(-66,24,24),(69,24,24),(107,22,22)],GOLDEN,GOLD,22,'Handle')
            for sign in (-1,1):
                with group(None,0,79*sign,0,1,sign,1):
                    loft([(-21,69,69),(-16,79,79),(13,79,79),(21,71,71)],
                         '95180f',GLAZE,32,'Outer casing',cached='Case')
                    loft([(-27,57,57),(-24,68,68),(-18,78,78),(-11,79.8,79.8),(4,79.8,79.8),(14,78,78),
                          (22,67,67),(24,59,59)],RED,GLAZE,40,'Iron • Plate',cached='Plate')
                    for h,r,c,d in [(-25,66,'fe4c38',3.5),(-27,29,'93160b',5),(25,57,'86170d',4)]:
                        ring(0,h,0,r,r,d,c,GLAZE,32,pitch=90)
                    loft([(24,52,52),(27,59,59),(46,59,59),(52,55,55),(55,44,44)],
                         'ed2813',GLAZE,32,'Iron • Disk',cached='Disk')
                    ring(0,47,0,57,57,3,'fd4633',GLAZE,32,pitch=90)
                    loft([(53,33,33),(57,35,35),(61,31,31)],BROWN,GLAZE,24,'Hub',cached='Hub')
                    loft([(59,28,28),(62,30,30),(68,29,29),(73,24,24)],GOLDEN,GOLD,24,'Plug',cached='Plug')
                    ring(0,72,0,23,23,2.8,'ffd228',GOLD,24,pitch=90)
        strand([(-42,-12),(-19,-13),(21,-13),(46,-12)],27,1.9,'ffee9e',GOLD,6)

def coin():
    with group('Mint',426,703,0,turn=17):
        orb(1,1,-42,111,118,37,BROWN)
        orb(1,4,-10,104,111,39,'a74a03',f=GOLD,n=40)
        orb(-3,-4,6,99,105,34,'ffb013',f=GOLD,n=36)
        ring(-4,-5,28,87,93,11,'ffbc12',GOLD,48,seg=12)
        ring(-4,-5,21,73,78,3.5,'d97701',GOLD,40)
    with group('Mint mark',425,694,57):
        p=path([(-26,7),(-43,45),(-40,59),(-5,59),(36,59),(44,47),(27,10),
             (21,0),(12,1),(12,11),(16,33),(13,38),(0,38),(-16,38),(-15,33),(-12,12),
             (-10,1),(-19,-2),(-26,7)],6)
        shield(p,4,'ffd247',17,5,0,GOLD,4)
        p=path([(-62,-4),(-55,-39),(-29,-58),(0,-58),(34,-58),(62,-29),(62,-3),
                (58,23),(35,2),(0,2),(-38,2),(-67,24),(-62,-4)],9)
        shield(p,14,'ffb90e',17,6,5,GOLD,4)
        glint(-24,-41,19,9,4,-36)

def scroll():
    with group('Flame kick',710,700,0,turn=-11):
        # Rolled sheet with a curved spine and extruded kung-fu insignia.
        rows=[]
        for v in range(9):
            u=v/8
            x=(u-.5)*24
            rows.append([(x+170*(k/8-.5),(u-.5)*136+4*sin(k*pi/8),30+6*sin(pi*u)-5*sin(pi*k/8),
                            mix('ffcb84','fff0c7',.88*sin(u*pi))) for k in range(9)])
        shield([(-108,-72),(74,-72),(109,76),(-76,76)],8,'d47810',18,5,0,GOLD,9)
        band(rows,CERAMIC,'Curved vellum')
        for sign in (-1,1):
            with group(None,sign*14,67*sign,27):
                block(0,0,-22,208,64,20,BROWN,28,6)
                rod((-85,0,0),(85,0,0),24,'ffda9d',CERAMIC,20)
                for e in [-1,1]:
                    rod((75*e,0,0),(91*e,0,0),25.5,RED,GLAZE,20)
                    orb(89*e,0,1,16,25,17,'bc1308')
                orb(-104,0,8,20,29,15,BROWN)
                orb(-106,0,16,13,19,12,GOLDEN,f=GOLD)
                glint(-106,-8,29,3.3,5)
        for a,b in [(-2.41,-.29),(.4,1.83)]:
            for offset in [0,5]:
                angles=[a+(b-a)*i/12 for i in range(13)]
                pts=[(9+(54+offset)*cos(t),9+(43+offset)*sin(t),40) for t in angles]
                tube(pts,[.7+3.8*sin(k*pi/12) for k in range(13)],'b4200c',SILK,6,name='Brushstroke')
        ink='951e08'
        orb(4,-18,42,10,10,2,ink,f=MATTE,n=12)
        shield([(-6,-20),(21,-20),(12,-17),(-9,-14)],45,ink,5,.7)
        shield([(-11,-12),(6,-14),(18,-2),(31,-3),(53,-1),(55,6),(30,10),(12,17),
                (0,28),(-13,46),(-30,51),(-19,44),(-19,23),(-11,13),(-16,2),(-34,8),(-37,-1)],
                43,ink,4,.7)
        tube([(-24,3,42),(-44,7,42),(-36,-7,42)],[4,6,3],ink,MATTE,8,tips=True)
        block(54,4,45,9,13,7,ink,4,1)

def envelope():
    # Folded ivory stationery in a deep brass case under an embossed wax seal.
    block(0,3,-8,249,177,39,BROWN,28,8,SILK)
    block(0,0,8,237,165,38,'d67823',22,8,GOLD)
    shield([(-107,-61),(107,-61),(107,58),(-107,58)],33,'ffbe55',16,4,0,CERAMIC)
    shield([(-107,62),(0,-19),(107,62)],40,'ffe098',12,3,0,CERAMIC,3)
    shield([(-107,-64),(107,-64),(12,21),(0,25),(-12,21)],51,IVORY,14,3,1,CERAMIC,4)
    for s in (-1,1):
        tube([(87*s,56,44),(62*s,37,44),(40*s,22,44)],[1,3,1],BROWN,MATTE,6)
    ring(0,17,49,38,38,5,'6e1506',SILK,24)
    orb(0,17,51,39,39,14,'be0d0d')
    ring(0,17,59,32,32,5,RED,GLAZE,24)
    star(0,17,70,22,False)

def herald():
    with group('Bell',-11,-17,0,turn=-18):
        block(-36,65,0,49,102,47,BROWN,14,7,SILK,-12)
        block(-36,63,10,41,95,51,TURQ,12,6,GLAZE,-12)
        rod((-112,0,0),(-37,0,0),41,BROWN,GLAZE,20)
        rod((-108,0,0),(-46,0,0),42,RED,GLAZE,20)
        rod((-65,0,0),(-50,0,0),50,GOLDEN,GOLD,20)
        # Trumpet profile: bright rolled outer lip and recessed inner bell.
        with group(None,0,0,0,turn=-90):
            loft([(-50,40,40),(-30,41,41),(3,53,53),(40,75,75),
                  (64,92,92),(72,93,93),(76,88,88)],IVORY,CERAMIC,28,'Flared horn')
            ring(0,68,0,92,92,13,RED,GLAZE,32,pitch=90)
            ring(0,51,0,83,83,5,'f69a27',GOLD,32,pitch=90)
    for a in [-.53,0,.53]:
        p=[(78+t*cos(a)*1.03,-37+t*sin(a),51) for t in (21,37,53)]
        tube(p,[6,9,4],LIGHT,GOLD,7,tips=True)

def cog():
    # Thick beveled teeth meet the boss and surround a dark inset.
    for i in range(8):
        with group(None,0,0,0,turn=i*45):
            block(0,-90,-12,52,72,42,BROWN,8,6,SILK)
            block(0,-90,4,49,67,47,'ffdd9e',7,5,CERAMIC)
    rod((0,0,-24),(0,0,22),97,'c7732b',GOLD,40)
    rod((0,0,18),(0,0,31),91,'ffe3a7',CERAMIC,40)
    ring(0,0,32,81,81,7,'ffe1a1',CERAMIC,36)
    ring(0,0,33,48,48,5,'f7c271',GOLD,36)
    rod((0,0,33),(0,0,38),48,BROWN,MATTE,28)
    rod((0,1,38),(0,1,39),41,'09232e',FLAT,28)

def badges(rects):
    frame(864,864,'Medals')
    for i,fn in enumerate([laurel,friends,calendar,cup,gloves,canopy,barbell,coin,scroll]):
        with group('%02d • %s'%(i+1,fn.__name__.title()),asset=('Medal'+str(i),*[q*864/1254 for q in rects[i]])):
            fn()
    frame(864,288,'Seals')
    for i,fn in enumerate([envelope,herald,cog]):
        with group('Seal • '+fn.__name__,i*288+144,144,0,asset=('Seal'+str(i),i*288,0,288,288)):
            fn()
