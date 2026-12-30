"""The two daylight orthographic sets, in Blender artboard units.
The two skyline tracings and peninsula/boat anchors are independent. All
relief, silhouettes, materials and broken reflections are geometry, not UVs.
"""
from math import sin, cos, pi
from random import Random

from landscape import Patch, profile, template, sky
from studio_mesh import (group, mix, dim, tint, band, put, halo, rod, tube, block,
                         FLAT, WATER, SWELL, REFLECTION, SAILER, TRAIL)

# Camera-space landmarks: snow line, far flank, wooded folds, last foothill.
GYM = (
    [(0,242),(286,243),(417,220),(504,210),(565,179),(600,184),
     (661,165),(709,181),(739,173),(800,149),(833,161),(891,151),
     (939,164),(982,187),(1029,175),(1083,157),(1132,151),(1214,181),
     (1254,173),(1315,190),(1360,209),(1440,231)],
    [(0,240),(343,266),(445,232),(520,217),(562,224),(629,200),
     (679,225),(745,206),(816,236),(889,216),(964,227),(1112,198),
     (1227,219),(1321,226),(1440,180)],
    [(0,201),(135,256),(279,251),(380,236),(488,258),(606,230),
     (714,251),(795,242),(864,251),(977,227),(1096,249),(1229,214),(1440,226)],
    [(0,244),(153,271),(296,261),(403,247),(463,258),(541,270),
     (653,285),(766,269),(856,281),(993,253),(1138,231),(1215,245),(1440,183)])
DALI = (
    [(0,269),(333,255),(478,212),(561,187),(611,166),(652,179),
     (690,170),(734,150),(776,158),(804,138),(843,150),(873,142),
     (913,162),(974,129),(1016,149),(1044,158),(1066,151),(1118,176),(1162,145),
     (1238,174),(1311,206),(1439,229),(1672,263)],
    [(0,238),(375,260),(508,223),(569,246),(662,209),(717,201),
     (764,218),(850,173),(935,221),(1014,180),(1097,222),
     (1155,205),(1258,225),(1398,196),(1672,243)],
    [(0,250),(390,278),(542,245),(624,266),(715,215),(786,245),
     (868,274),(969,249),(1068,257),(1150,232),(1272,263),(1672,233)],
    [(0,265),(350,247),(497,295),(586,276),(645,280),(772,303),
     (840,294),(931,282),(1032,256),(1104,263),(1179,248),(1338,291),(1672,243)])

def sat(v):
    return max(0.,min(1.,v))

def alpine(peaks,Y,rng):
    # The distant saddle continues behind every snowfield. The outermost
    # silhouette follows the measured skyline, not a repeating noise ridge.
    rows=[]
    for i in range(265):
        x=(i-1)*peaks[-1][0]/262
        y=profile(peaks,x)+rng.uniform(-2,2)
        c=mix('678ebe','a6cbec',.42+.3*sin(.094*x))
        rows.append([(x,y,-643,mix(c,'f8fdff',sat((Y-y-56)/49))),
                     (x-7,y+9,-639,c),(x-34,Y-26,-628,'91b9df'),
                     (x,Y+4,-619,'b3d3e6')])
    band(list(zip(*rows)),name='苍山 • High passes')
    # Start the flutes along an asymmetric ridgeline, then fan them into
    # the valley. A single shared apex would turn each peak into a cone.
    for i,(x,y) in enumerate(peaks[1:-1],1):
        if min(peaks[i-1][1],peaks[i+1][1])<y or y>Y-70:continue
        h=(Y-y)*.69
        z=-596+(i%4)*4
        phase=rng.random()*6
        lean=rng.uniform(-1.12,.67)
        sides=(rng.uniform(1.48,2.36),rng.uniform(1.02,1.9))
        span=(rng.uniform(35,78),rng.uniform(31,67))
        grid=[]
        for t in (.002,.043,.09,.15,.21,.26,.32,.39,.49,.60,.74,.9,1.08):
            row=[]
            for a in range(-20,21):
                u=a/20
                side=sides[int(u>0)]
                arc=u*side+lean*(1-abs(u))-.41
                cut=.81*sin(a*1.49+phase+6*t)+.6*cos(a*.51+phase)+.34*sin(a*3.1+11*t)
                start=x+u*span[int(u>0)]
                ledge=profile(peaks,start)+1.46*cos(a*1.6+phase)+.5*sin(a*6.3)
                # Little undulations at the sunlit ledges and drift lines.
                dx=t*h*(arc+.13*sin(11*t+phase+u*4)+.053*cut)
                dy=t*h*(1+.121*cut+.055*sin(18*t+a*.37)+rng.uniform(-.05,.05))
                crest=1-abs(u)
                depth=z+32*t+crest*19+cut*2.1
                key=sat(.45-.22*u+.32*sin(a*.65+8*t+phase)+.19*cut+.17*sin(16*t+u*7))
                frost=.116+.077*cut+.092*abs(u)+.128*key+.042*cos(a*3.5)+rng.uniform(-.082,.082)
                snow=sat((frost-t)*29+.45)
                rock=mix('1e3f66','78a8cd',key)
                lit=mix('658fba','fff9ee',sat(.07+key*1.29+.29*abs(u)))
                c=mix(rock,lit,snow)
                c=mix(c,'f8fdff',sat((.075-t)*14+.32*abs(u)**8))
                c=mix(c,'83b2d2',sat((t-.26)*1.11))
                row.append((start+dx,ledge+dy,depth,c))
            grid.append(row)
        band(grid,name='苍山 • Fluted snowfield %02d'%i)
        # The sun catches narrow shelves on the upper slopes. Keep the
        # cornices attached to the actual relief vertices.
        ledges=Patch()
        r=Random(i*1337)
        for j in range(18):
            b=r.randint(1,5);a=r.randint(2,37)
            start=grid[b][a][:3]
            end=grid[b+2][a][:3]
            mid=grid[b+1][a][:3]
            c=r.choice(['d9eeffb6','ffffffc8','b4d9ffcd'])
            ledges.face([(start[0],start[1],start[2]+1.5),
                         (mid[0]+r.uniform(1.1,3.5),mid[1],mid[2]+2.),
                         (end[0],end[1],end[2]+1.6),
                         (mid[0],mid[1],mid[2]+2.)],[c,c,'ddeeff00',c])
        # Pair a broken blue cut with a short raised edge of lit ice.
        # Share the relief's actual flutes rather than parallel stripes.
        for a in (3,6,11,16,20,24,29,32,37):
            j=r.randrange(1,5)
            x0,y0,z0=grid[j][a][:3]
            x1,y1,z1=grid[j+1][a][:3]
            x2,y2,z2=grid[j+3][a][:3]
            w=r.uniform(1.4,3.6)
            ledges.face([(x0,y0,z0+1),(x1-w,y1+.8,z1+3),(x2,y2,z2+1),(x1+.3,y1,z1+3)],
                        ['4471ad00','193b649a','18386400','24487776'])
            ledges.face([(x0,y0,z0+1.5),(x1+.12,y1,z1+3.3),(x2,y2,z2+1.5),(x1+w*.45,y1,z1+3.3)],
                        ['ffffff00','fffbebd6','eef8ff00','eff7ffaa'])
        put(ledges.finish('Ice • Snow shelves'),'ffffff',FLAT)

def spurs(lines,Y,rng):
    # Each successive skirt of foothills has a lower contrast, blue side
    # in shadow, and moss-green light catching the broken upper edge.
    for j,curve in enumerate(lines):
        z=-493+42*j
        palette=[('6291b2','36496a','91abc4'),('5f8582','1e3855','426177'),
                 ('6c8563','213b51','485957')][j]
        count=round(curve[-1][0]/6.7)
        columns=[]
        for i in range(count+11):
            x=i*curve[-1][0]/count
            top=profile(curve,x)+1.8*sin(.111*x+j)+2*sin(.048*x)+rng.uniform(-1.55,1.55)
            slope=(profile(curve,x+14)-profile(curve,x-14))/28
            column=[]
            for t in (0,.055,.12,.18,.25,.33,.43,.56,.72,1):
                u=x+16*t*sin(.042*x+j)-(37 if j==0 else 24)*t
                valley=sin(.056*x+4*t)+.5*sin(.15*x+t*6)+.29*cos(.295*x-t)
                f=sat(.32+.18*valley+.7*slope+.44*t+rng.uniform(-.15,.15))
                c=mix(palette[0],palette[1],f)
                if j==2:
                    c=mix(c,'94a965',sat(-slope*.38+.46-t+.18*sin(.05*x)+rng.uniform(-.21,.17)))
                elif j==1:c=mix(c,'749969',sat(.42-.73*t-.45*slope))
                if j==0:c=mix(c,'adcff5',.22)
                column.append((u,top+(Y+6-top)*t+valley*4*t,z+18*t+4*valley,mix(c,palette[2],t*t)))
            columns.append(column)
        band(list(zip(*columns)),name='山麓 • Fold %d'%(j+1))
        if j==2:
            # Narrow bands of neighbouring crowns follow the folds. Lower
            # edges sink into the slope rather than floating above it.
            wood=Patch()
            for i in range(470):
                x=rng.uniform(90,curve[-1][0]-90)
                y=profile(curve,x)+rng.uniform(2,20)+4*sin(.023*x)
                h=rng.uniform(1.1,3.8)
                if y>Y-5:continue
                w=h*rng.uniform(1,2)
                c=mix('5ba29f','b8da71',rng.uniform(.02,.96))
                wood.face([(x-w,y,z+23),(x-w*.35,y-h,z+23),(x+w*.26,y-.8*h,z+23),
                           (x+w,y,z+23),(x,y+h*2,z+25)],
                          ['66888600',(*c[:3],201),(*c[:3],130),'58987800','477a9600'])
            put(wood.finish('坡林 • Forest fringe'),'ffffff',FLAT)
            # Mid-distance oaks break the shore into stepped planes of
            # sun and cool shadow. The border is grown along the hill,
            # set behind the nearer rooflines and reflected tree line.
            seed=Random(904)
            for layer in range(3):
                x=120.0
                while x<curve[-1][0]-80:
                    x+=seed.uniform(5,12)
                    h=seed.uniform(5.3,10.4)
                    y=profile(curve,x)+.74*h+layer*7+sin(x*.091+layer*.3)*2.3+seed.uniform(-2,2)
                    if y+h>Y+2:continue
                    light=.42+.28*sin(x*.047+layer*.13)+seed.uniform(-.22,.24)-.09*layer
                    c=mix('203f50','a0b058',sat(light))
                    bank_tree(x,y,z+28+layer*5+seed.random(),h*seed.uniform(.96,1.52),h,c)

def cloudbank(x,y,w,z,rng):
    # Low hanging strands through the saddles, not opaque discs.
    halo(x,y,z,w*1.34,17,'e6f7ff56',-4,18)
    for i in range(18):
        u=(i-9)/9
        h=rng.uniform(6,15)*(1-.63*abs(u))
        halo(x+u*w,y-7*u+rng.uniform(-5,5),z+1+i*.17,
             h*rng.uniform(2.5,4.8),h,(*tint('f6fcff')[:3],round(.73*rng.randrange(75,145))),-4,12)

def mountains(gym,Y,rng):
    with group('02 • 苍山 / Snow and wooded spurs'):
        ridge,*lines=GYM if gym else DALI
        alpine(ridge,Y,rng)
        spurs(lines,Y,rng)
        mists=[(592,215,72),(789,231,96),(970,213,119),(1158,225,70)] if gym else [
               (518,248,76),(731,193,63),(904,242,92),(1119,238,119)]
        for x,y,w in mists:cloudbank(x,y,w,-425,rng)

def water(W,Y,rng):
    with group('03 • 洱海 / Lapping water'):
        # A perspective grid. The outline is fixed. Interior vertices carry
        # crossing wave trains and a blue-to-turquoise depth gradient.
        rows=[]
        for i in range(16):
            d=204*(i/15)**1.58
            c=mix('7194a8','36618d',sat(d/32)) if d<32 else mix('36618d','1e5c8b',sat((d-32)/104))
            row=[]
            for j in range(87):
                x=(j-1)*W/84
                shade=.025*cos(x*.021+d*.06)+.027*sin(x*.059-d*.16)+rng.uniform(-.03,.03)
                if W==1672:shade+=.067
                row.append((x,Y-2+d,-332+i*.83,dim(c,1+shade)))
            rows.append(row)
        with group(None,0,0,0,motion=(SWELL,W*.5,Y)):
            band(rows,WATER,'洱海 • Wave field')
        def comb():
            p=Patch()
            r=Random(451)
            for i in range(43):
                x=r.uniform(-80,80);y=r.uniform(-21,21);w=r.uniform(3,25)
                h=r.uniform(.24,.81)
                a=r.randrange(75,195)
                p.face([(x-w,y,0),(x-w*.09,y-h,.1),(x+w,y-.23,.2),(x+w*.16,y+h,.1)],
                       ['ffffff00',(255,255,255,a),'ffffff00',(255,255,255,round(.51*a))])
            return p.finish('风纹 • Broken crests')
        for j in range(4):
            for i in range(12):
                u=i*142+rng.uniform(-25,25)
                v=Y+21+j*43
                with group(None,u,v,-292+j,motion=(SWELL,0,0)):
                    template('capillary',comb,'洱海 • Ripple group',0,0,0,1+j*.13,.84+j*.12,1,
                             c=rng.choice(['ccffffb7','e7ffff94','b3faffca','07599074']))
        # A broken line of solar caustics, broader in the foreground.
        sun=618 if W==1440 else 818
        for i in range(4):
            y=Y+12+i*28;x=sun-16*i
            with group(None,x,y,-275,motion=(SWELL,0,0)):
                halo(0,0,-3,52+i*24,29,'b8ffff65')
                template('capillary',comb,'银光 • Glints',0,0,0,.32+i*.132,.6,1,c='faffff')
        for i in range(24):
            x=rng.uniform(303,W-155);y=Y+rng.uniform(10,99)
            with group(None,x,y,-269,motion=(SWELL,0,0)):
                s=rng.uniform(.47,1.05)
                halo(0,0,0,13*s,1.4*s,'fffffffe',n=7)
                halo(0,0,1,1.15*s,7*s,'ffffffee',n=7)
        # A fragmented path of sunlight. Hundreds of flecks share one rig.
        p=Patch()
        for i in range(228):
            d=rng.uniform(4,102);u=sun-d*.82+rng.gauss(0,19+.56*d)
            v=Y+d;w=rng.uniform(.4,3.9);h=rng.uniform(.17,1.18)
            p.face([(u-w,v,0),(u,v-h,0),(u+w,v,0),(u,v+h,0)],
                   ['dbffff12','ffffffee','dbffff11','fffdeeb2'])
        with group(None,0,0,-274,motion=(SWELL,sun,Y)):
            put(p.finish('洱海 • Dancing sunlight'),'ffffff',FLAT)

def mirror(x,y,z,w,h,c):
    def folded():
        p=Patch()
        for i in range(8):
            a=i/8;b=(i+1)/8
            u=.71-a*.22+.17*sin(16*a)
            p.face([(-u,a,0),(u,a,0),(u+.21,b,.08),(-u+.13,b,.08)],
                   [(255,255,255,round(l*(1-a)**1.2)) for l in (23,142,143,22)])
        return p.finish('水影 • Eight ribbons')
    template('watermirror',folded,'倒影 • Bank',x,y,z,w,h,1,c=c)

def bank_tree(x,y,z,w,h,c):
    def crown():
        p=Patch()
        # A single scalloped volume with a lifting sun-side shoulder.
        # Fourteen flanks share one elevated centre; no hidden spheres.
        shape=[(-1,.08),(-.92,-.31),(-.61,-.45),(-.5,-.76),(-.24,-.94),
               (.06,-.87),(.26,-.64),(.65,-.72),(.83,-.48),(.88,-.2),
               (1.08,.06),(.98,.46),(.36,.82),(-.42,.71),(-.88,.49)]
        n=len(shape)
        for i,(u,v) in enumerate(shape):
            p.v.append((u,v,.15*sin(i*2.1)))
            p.c.append(dim('d6eed7',.86-.35*v+.147*u+.132*sin(i*3)))
            p.f.append((n,i,(i-1)%n))
        p.v.append((.22,-.16,1.23));p.c.append('a0c2bd')
        p.face([(-.28,-.78,.42),(-.13,-.94,.41),(.05,-.79,.49),(.16,-.61,.91),
                (-.048,-.68,.71)],['adc49b','e5efc6','f5eb9d','dce995','c2d995'])
        p.face([(.24,-.48,.83),(.49,-.66,.56),(.72,-.53,.49),(.93,-.3,.62),(.49,-.41,.95)],
               ['abc9a8','ddebab','ecf3bd','c9d489','bdd590'])
        return p.finish('湖畔 • Canopy')
    template('canopy',crown,'白族村 • Trees',x,y,z,w,h,2.6,c=c)

def villa():
    p=Patch()
    p.quad(-9,-9,0,18,10,['9f9eb0','b4bbc8','fffef4','f4ecde'])
    p.face([(-9,-9,0),(-15,-11,-2),(-15,-2,-2),(-9,1,0)],'a5acb3')
    p.face([(-15,-11,-2),(-9,-8,1),(-6,-14,2)],'f9f7f4')
    p.face([(-17,-11,3),(-9,-15,3),(9,-15,3),(14,-9,4),
            (8,-8,4),(-9,-8,4),(-12,-12,3)],'424f6b')
    p.face([(-11,-14,4),(8,-14,4),(12,-10,5),(-7,-10,5)],
           ['59617b','66758c','9aa1af','707e95'])
    p.quad(-10,-15,5,20,.8,'cec9c1')
    p.quad(-9.7,-8.65,4.2,19.4,.94,'273145')
    p.quad(-9,-7.7,1,18,.72,'939ca7')
    p.quad(-1,-4,1,3,5,'766255')
    for u in (-7,-4,2,5):p.quad(u,-6,1,1.8,2.9,'584e53')
    return p.finish('洱海 • Courtyard')

def pagoda(x,y,z):
    with group('白塔 • Shoreline landmark',x,y,z):
        p=Patch()
        for j in range(11):
            w=6.1-j*.28
            h=5.8 if j==0 else 3.72
            v=-j*3.72
            p.face([(-w,v-h,0),(w,v-h,0),(w,v,0),(-w,v,0)],
                   ['d1d1d3','9295a5','c1c1ca','fffde5'])
            p.quad(-w,v-h,1,1.12*w,h,['cbc8c8','b6b7b8','fffdee','fffffd'])
            p.quad(-w-1,v-h,2,2*w+2,1.05,'897778')
            p.quad(-1.4,v-h+1.35,2,1.4,2,'51596a')
        put(p.finish('三塔 • White masonry'),'ffffff',FLAT)
        rod((0,-40,0),(0,-48,0),4,'8d6254',FLAT,8,end=.12)

def peninsula(left,right,coast,rise,z,seed,near=False,tower=False):
    # Each spit carries its own group of houses and trees. A compressed,
    # translucent counterpart runs below the real shoreline at the same x.
    r=Random(seed)
    width=right-left
    def height(x):
        t=sat((x-left)/width)
        return rise*sin(t*pi)**.66*(.85+.1*sin(.084*x)+.11*cos(.15*x))
    def edge(x):
        return coast+1.4*sin(.078*x)+.64*sin(.16*x)
    k=1 if near else .58
    section=[]
    for i in range(30):
        x=left+i*width/29
        h=height(x);y=edge(x)
        section.append([(x,y-h,z,'b0c872'),(x,y-h*.46,z+1,'5a9260'),
                        (x,y-1,z+2,'5d855f'),(x,y+.67,z+4,'ece6be'),
                        (x,y+1.94,z+4,'8dccc8')])
    band(list(zip(*section)),name='Shoreline • Bank')
    reflections=[]
    for i in range(round(width/(10*k))):
        x=r.uniform(left+6,right-6);y=edge(x);h=height(x)
        u=r.uniform(5,14)*k;v=min(h*.72+1,r.uniform(5,13)*k)
        if i%9==1:v*=1.37;u*=.4
        c=r.choice(['73a161','aab75b','84b16c','4c886b','779b58','71a28a','b1bf6d'])
        d=max(v*.81,r.uniform(.52,.98)*h)
        bank_tree(x,y-d,z+6+i%4,u,v,c)
        reflections.append((x,y+1,u*1.07,1.26*(v+d),'275e77'))
    for i in range(round(width/(49*k))):
        x=left+width*r.uniform(.17,.88);y=edge(x)
        a=k*r.uniform(.76,1.25);d=height(x)*r.uniform(.15,.63)
        template('villa',villa,'洱海 • Bai village',x,y-d,z+13+i*.74,
                 a*r.choice([-1,1]),a,a,c=r.choice(['ffffff','fcfcff','f4f6fb']))
        reflections.append((x,y+1,10*a,34*a+d,'fffce5'))
        if i%3==1:
            template('villa',villa,'洱海 • Rear wing',x+14*a,y-d-5*a,z+12,
                     .76*a,a*.8,a,c='e5eef8')
    for i in range(round(width/(15*k))):
        x=r.uniform(left+11,right-11);y=edge(x)
        v=r.uniform(3.2,7.2)*k
        bank_tree(x,y-v*.93,z+24,1.45*v,v,r.choice(['cfdb84','79a756','a9c961','65986c']))
    if tower:
        pagoda(921,edge(921)-6,z+29)
        reflections.append((921,edge(921)+1,5,45,'fffee4'))
    with group(None,motion=(REFLECTION,left,coast)):
        for x,y,w,h,c in reflections:mirror(x,y,z-7,w,h,c)

def shoreline(gym):
    with group('04 • 白族村落 / Village'):
        if gym:
            islands=[(-77,137,295,8),(121,390,297,15),(342,524,295,9),
                     (488,695,294,8),(708,883,294,7),(868,1186,297,10)]
        else:
            islands=[(176,402,319,6),(411,668,318,13),(635,788,317,6),
                     (810,944,317,8),(904,1198,318,13),(1122,1465,321,10)]
        for i,b in enumerate(islands):peninsula(*b,-264-3*i,502+i)
        if gym:peninsula(777,1190,306,25,-219,865,True,True)
        else:peninsula(1036,1310,353,22,-219,735,True)

def sailboat(x,y,k,side):
    with group('白帆 • Sloop',x,y,-171,k*side,k,k):
        with group('船体 • Keel and sail',motion=(SAILER,0,0)):
            # Chine, sheer strake, gunwale and sunlit rim.
            band([[(-22,-6,0,'fff9d2'),(-9,-4,3,'f5dea1'),(9,-4,3,'fff4d3'),(21,-7,0,'ffc666')],
                  [(-21,-4,1,'a06542'),(-9,-2,5,'c89352'),(9,-2,5,'ac612f'),(20,-5,1,'cf8940')],
                  [(-16,0,0,'724632'),(-8,1,2,'71463a'),(12,1,2,'804933'),(17,0,0,'79513d')]],
                 name='柚木 • Hull')
            block(3,-5,3,8,3,3,'725449',f=FLAT)
            rod((0,-44,0),(0,-2,0),.62,'815133',FLAT,7,end=1.35)
            rod((-16,-9,0),(14,-9,0),.65,'a47950',FLAT,6)
            for s,w,h in [(-1,17,42),(1,13,34)]:
                rows=[]
                for j in range(9):
                    v=.018+.982*j/8
                    row=[]
                    for i in range(7):
                        u=i/6;belly=sin(pi*u)*sin(pi*.8*v)
                        a=s*(1.16+w*v*u+.89*belly)
                        b=-h+(h-9)*v+belly-1.36*u*v
                        c=mix('faf6e2','ffffff',sat(.46+sin(pi*u))) if s==-1 else mix('e6dccc','fffced',u)
                        row.append((a,b,1+belly*4,dim(c,1-.095*u**4)))
                    rows.append(row if s==1 else row[::-1])
                band(rows,name='迎风 • Cut sail')
                tube([(s*1.16,-42 if s==-1 else -34,1),(s*(w+1.16),-10,1)],
                     .36,'fffad7',FLAT,5,name='Bow line')
            rod((0,-44,0),(0,-41,0),.77,'c5783e',FLAT,6)
        with group('帆影与尾波 • Reflection',motion=(TRAIL,0,0)):
            p=Patch()
            for i in range(10):
                a=i/10;u=17*(1-.78*a);v=3+i*3.29
                c=(*tint('704736' if i==0 else 'fff3d8')[:3],int((1-a)*250))
                p.face([(-u,v,0),(-.49*u,v-1.07,1),(.64*u,v-.95,1),(u,v,0),(.1*u,v+1.09,1)],
                       ['ffffff00',c,c,'ffffff00',c])
            put(p.finish('倒帆 • Rippling mirror'),'ffffff',FLAT)
            foam=Patch()
            for j in (-1,1):
                for i in range(8):
                    u=j*(16+4*i);v=1+i*.4+.47*cos(3*i)
                    foam.face([(u-4,v,0),(u,v-1,0),(u+6,v,0),(u,v+.6,0)],
                              ['dcffff00','ffffffce','ebffff00','b1fbffd0'])
            put(foam.finish('船迹 • Foam'),'ffffff',FLAT)
            for j in (-1,1):
                for i in range(3):
                    halo(j*(17+i*11),.7+i*1.05,-1,14+i*6,1.85-i*.14,
                         ('efffffea','ddffff92','eaffff60')[i],j*1.4,9)
            halo(0,1,-4,23,2,'125078bc')

def daylight(kind):
    gym=kind=='Gym'
    W,Y=(1440,294) if gym else (1672,318)
    sky(kind,W,Y,Random(520+len(kind)))
    mountains(gym,Y,Random(97))
    water(W,Y,Random(57))
    shoreline(gym)
    boats=[(477,337,.96,1),(698,326,.49,-1),(763,326,.45,1)] if gym else [
           (720,338,.46,-1),(912,376,1.08,1),(1017,335,.39,1)]
    for boat in boats:sailboat(*boat)
