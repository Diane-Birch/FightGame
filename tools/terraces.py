"""The four original camera sets. All measurements are in the old artboards.
  blender -b --factory-startup --python-exit-code 2 -P tools/terraces.py
  blender -b models/Terraces.blend -P tools/terraces.py -- --export
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from studio_mesh import *
from landscape import horizon,profile,light,Patch,template
from erhai import daylight
from veranda import beam,spar,roof,cottage,compound,window_house,shrub,flower,flowering_branch,petals
from deck import stamp,deck,paving,bench,pepper,supper
from random import Random

def bunting(x,y,z,k,side=1):
    with group('彩旗 • Pennants',x,y,z,k*side,k,k):
        line=bez((0,0,0),(108,36,18),(298,79,3),(435,86,0),24)
        tube(line,3.6,'b8622f',WOOD,8,name='Hemp line')
        tube([(a,b-1.8,c+3) for a,b,c in line],.8,'ffda8d',FLAT,5,name='Hemp line • Sun')
        for i in [2,6,10,14,18,22]:
            u,v,w=line[i];s=1.12-i*.021
            with group(None,u,v,w+12,s,turn=19-i*.52,motion=(PENNANT,0,0)):
                band([[(-24,0,-2,'f3331f'),(0,0,2,'ef2d19'),(24,0,1,'ce130f')],
                      [(-23,5,-1,'ce1e15'),(1,5,4,'d9110b'),(22,5,0,'b61711')],
                      [(-1,60,0,'bd111a'),(0,60,3,'d22525'),(.5,60,3,'cf140e')]],SILK,'Vermilion')
                rod((-23,0,4),(23,0,4),2.8,'e74c29',CERAMIC,7)
                oval(0,20,6,10,6.2,2,'ffdeb8',MATTE,10)
                block(0,29,6,7,6,3,'ffdeb8',f=MATTE)
                oval(0,29,8,1.3,1,.5,'a82814',MATTE,6)

def punchbag():
    with group('沙包 • Heavy bag',0,0,297):
        # Mortise, knee brace, beam and copper cleats stay fixed.
        spar(69,188,168,109,8,34,'883514',41)
        beam(74,302,24,82,402,'af5b2f',4,54)
        beam(42,303,55,12,396,'74311e',4,18)
        beam(104,304,55,15,393,'e68540',4,17)
        for i in range(9):
            x=41+i*8
            tube([(x+2.8*sin(i*4+y*.019),y,55+1.72*(i%3)) for y in range(128,487,27)],
                 .74 if i%2 else 1.46,'974722' if i%2 else 'e28b41',WOOD,5,name='Elm • Grain')
        spar(29,98,249,128,81,33,'b26135',49,3)
        for x,y in [(52,98),(115,108),(197,118)]:
            oval(x,y,109,5.8,5.8,5,'6f3620',GOLD,9)
        for x in [209,234]:
            ring(x,124+(x-204)*.153,97,8.6,20,2.7,'aa5b21',GOLD,18,-9,yaw=27)
        block(196,137,86,27,13,18,'673312',r=5,b=2,f=GOLD)
        with group('Swing • Shadow',motion=(BAG,197,140)):
            halo(192,492,4,89,14,'2d1114aa')
            halo(193,488,5,55,7,'2d11147b')
        beam(101,465,33,28,48,'77341e',d=35)
        beam(152,481,38,111,16,'83411b',d=19)
        block(230,493,52,39,13,14,'edb78e',r=4,b=2,f=STONE,t=9)
        with group('吊环 • Pendulum',197,140,85,motion=(BAG,0,0)):
            for j in range(2):ring(0,10+j*14,0,8,11,3.2,'ae6017',GOLD,14,pitch=15*j,yaw=41*j)
            for s in (-1,1):
                for j in range(5):
                    ring(s*(j*5+4),34+10*j,j*6,5.2,8.4,2.5,'c17425',GOLD,14,-s*21,yaw=(j%2)*55,seg=6)
            loft([(66,20,19),(69,34,31),(75,42,41),(89,46,43),(111,47,44),
                  (245,47,44),(268,46,43),(286,42,39),(295,34,34),(300,19,17)],
                 '4e2219',SILK,28,'Hide • End caps')
            loft([(79,40,42),(82,45,44),(102,47,46),(119,48,47),(241,48,47),
                  (266,47,45),(271,44,42)],'bf2124',SILK,30,'Hide • Scarlet')
            from engrave import nib, flurry
            # Scored hide follows the cylinder, including its pendulum hinge.
            def leather(u,y,dz):
                return (u,y,47*sqrt(max(.01,1-(u/48)**2))+.55+dz)
            scars=flurry(-37,235,5,13,-16)+flurry(12,124,4,11,-9)
            scars+=flurry(-36,147,3,11,9)+[(13,243,16,-23,1.14,1),(19,238,11,-11,.66,.3),
                  (-33,181,9,-21,.72,.7),(2,210,12,6,.58,.9),(-22,117,29,-4,.56,1)]
            vs,fs,cs=nib(leather,scars,'38111a','93402d')
            put(mesh('Hide • Bag cuts',vs,fs,cs),'ffffff',FLAT)
            for y in [101,267]:
                ring(0,y,0,47.8,46,1.8,'8d1510',SILK,30,pitch=87,seg=6)
                for j in range(17):
                    a=.11+j*.175
                    rod((48*cos(a),y+1,48*sin(a)),(48*cos(a+.094),y+1,48*sin(a+.094)),
                        .81,'ffd189',MATTE,5)
            for x in (-33,33):
                oval(x,108,35,2.25,2.2,1.4,'eba150',GOLD,8)
                oval(x,257,35,2.25,2.2,1.4,'eba150',GOLD,8)
            for x in (-20,21):
                block(x,91,44,12,29,11,'783314',r=3,b=2,f=WOOD)
                oval(x,99,50,2.2,2.2,1.3,'ffb058',GOLD,7)
                ring(x,81,43,6,9,2.3,'df9831',GOLD,13)
            with group(None,10,175,47,.36,.45,.29,turn=-7):
                p=path([(-70,0),(-73,-65),(43,-106),(75,-10),(85,23),(35,-10),(0,0),
                        (-21,4),(-69,19),(-70,0)],7)
                tube([(u,v,1) for u,v in p],2.82,'ffe0ae',MATTE,5,loop=True)
                strand([(-21,4),(-38,45),(-24,57),(15,55),(54,53),(54,34),(33,0)],3,3,'ffe3bc',MATTE,6)
                for x in (-3,21):oval(x,19,2,3.6,4.8,3,'ffefcc',CERAMIC,8)

def gym():
    rng=Random(61)
    daylight('Gym')
    # The quay slopes up behind the front garden. Continue it under the
    # closer houses, so no lake shows through beneath the stone footings.
    bank=[(722,411),(841,393),(983,395),(1110,385),(1217,351),(1290,338),(1448,340)]
    band([[(x,y,-159,'93a353') for x,y in bank],
          [(x,y+20,-157,'526e3d') for x,y in bank],
          [(x,456,-155,'69873f') for x,_ in bank]],name='Village • Garden bank')
    # Roof spans measured on the daylight camera, farthest row first.
    houses=[(771,369,.61),(839,367,.75),(931,354,.86),(1062,365,.84),
            (1146,343,.95),(1203,312,1.12),(1326,286,1.23),(1428,291,1.34),
            (952,386,.67),(1013,381,.73),(1114,378,.72),(1184,362,.81),(1253,339,.85)]
    for i,(x,y,k) in enumerate(houses):
        rng.random()  # keep the existing foreground shrubs and petals in place
        cottage(x,y,-153+i*11,k)
    band([[(0,396,-5,'8ea63d'),(635,437,-5,'bed741'),(1439,392,-5,'bbc82a')],
          [(0,491,-3,'396e38'),(635,488,-3,'5d7f27'),(1439,534,-3,'547c31')]],name='Lake • Garden')
    for i in range(48):
        u=10+i*31
        k=1.47+abs(u-660)*.00096
        shrub(u,463-rng.random()*18-max(0,260-u)*.68-max(0,u-1030)*.19,20,k,rng,i%4==0)
    for i in range(21):
        shrub(1014+21*i,441+rng.uniform(-12,36),25,1.91,rng,i%4==0)
    for u in (0,50,99,1136,1167,1227,1340,1429):
        shrub(u,398-rng.uniform(0,42),41,1.3,rng,True)
    edges=[(-25,501),(264,481),(535,480),(773,491),(1050,516),(1440,545),(1499,559)]
    deck('Gym',edges)
    from veranda import rail
    rail(edges,[-34,116,266,552,741,1019,1353,1531])
    flowering_branch(0,0,189)
    punchbag()
    bunting(239,119,268,.84)
    bench(82,552,485,216,False)
    supper(826,397,343)
    # Deliberately out-of-focus front bough at the right-hand edge.
    with group('前景 • Petals',1410,730,576,motion=(TREE,142,70)):
        for i in range(11):
            u=-155+i*21;v=12+.015*(u+28)**2/4+rng.uniform(-43,7)
            col=rng.choice(['ff92b9','ff9db4','ec4a85'])
            flower(u,v,0,2.22,rng.uniform(-90,90),col)
            halo(u,v,26,45,37,(*tint(col)[:3],241))
            halo(u+9,v-4,28,24,26,'ffc7e7e8')
    for u,v in [(87,557),(192,573),(13,603)]:
        oval(u,v+3,531,18,5,1,'69222b',MATTE,9,-6)
        oval(u,v,533,17,5.6,3,'ff99bc',SILK,12,rng.uniform(-19,18))
    petals(1440,566)

def dali():
    rng=Random(11)
    daylight('Dali')
    for x,y,k in [(489,373,.92),(394,332,1.27),(1250,407,.88),(535,375,.52)]:
        cottage(x,y,-154,k)
    for x,y,s in [(179,244,1),(1469,233,-1)]:
        compound(x,y,-135,.66,s)
    for x,y,s in [(0,173,1),(1672,162,-1)]:compound(x,y,-39,1,s)
    for i in range(41):
        u=rng.uniform(0,1672)
        if 755<u<972:continue
        shrub(u,rng.uniform(404,450),64,rng.uniform(1.1,2.3),rng,i%6==1)
    for x in (285,1379):
        oval(x,410,31,85,65,10,'616718',MATTE,15)
        for y in (395,349):
            spar(x,455,x-39,y,41,7,'653424')
            spar(x,455,x+21,y-19,41,7,'4a301e')
    for u in (248,302,1278,1367,1466):
        for j in range(3):shrub(u+rng.uniform(-25,25),377-j*20,47+j*8,1.9,rng,True)
    for u,v in [(0,296),(1666,314),(404,391),(530,434)]:shrub(u,v,53,2.26,rng)
    edge=paving()
    from veranda import rail
    rail(edge,[-5,185,378,523,694,852,1053,1211,1400,1551,1685],small=True)
    for u in (8,307,615,1066,1376,1659):
        y=profile(edge,u)
        halo(u,y,189,58,9,'361e27cb')
        shrub(u,y-13,202,1.45,rng,True)
        for j in range(5):flower(u+rng.uniform(-28,28),y+rng.uniform(-24,-4),228,rng.uniform(.73,1.23),rng.randrange(90))
    flowering_branch(0,-15,258,1.23,1,False,7)
    flowering_branch(1672,6,252,.96,-1,False,38)
    halo(135,26,338,126,87,'ffd87d8f')
    halo(133,37,346,49,41,'fff9c7fa')
    petals(1672,397,17)

def inn():
    rng=Random(845)
    horizon('Inn',1440)
    for i in range(31):
        u=48*i
        shrub(u,377-rng.uniform(-6,16)-max(0,abs(u-720)-517)*.63,43,1.51,rng,False,True)
    for s in (1,-1):window_house(0 if s==1 else 1440,110,-9,s,True)
    p=[(-6,416),(161,390),(402,388),(1041,388),(1263,390),(1452,418)]
    deck('Inn',p)
    from veranda import rail
    rail(p,[-10,161,401,607,831,1035,1263,1455],True)
    bench(90,450,325,171,True)
    with group('瓷瓶 • Hydrangea',1420,382,315):
        halo(0,50,-14,82,14,'1d0921cf')
        loft([(-41,42,35),(-33,48,37),(-19,53,43),(12,52,42),(41,39,29),(49,33,28)],
             '1f4076',GLAZE,24,'Porcelain')
        for u in (-37,42):ring(0,u,0,44 if u<0 else 37,38,3,'ffe9b9',CERAMIC,24,pitch=83)
        for i in range(19):
            u=i%5*19-38;v=i//5*16-21
            for k in range(5):
                a=tau*k/5
                oval(u+3*cos(a),v+3*sin(a),48,3.3,1.6,1,'fff0d7',MATTE,7,t=k*72)
        shrub(-7,-66,1,2.2,rng,False,True)
        for i in range(29):
            u=rng.uniform(-61,28)
            flower(u,rng.uniform(-99,-76)-.42*u,31+i,rng.uniform(.92,1.45),rng.random()*90,'fff5e3')
    flowering_branch(0,0,157,.95,1,True)
    supper(722,349,378,1.05)
    petals(1440,571,9)

def trophy_ring():
    rng=Random(337)
    with group('铜擂台 • Spun copper',720,0,315):
        def disk(y,width,height,z,rows,name,f):
            # Elliptical lathe with separate patina and bright lathe-cut lips.
            vs=[];fs=[];colors=[]
            for j,(r,h,d,c) in enumerate(rows):
                row=[]
                for i in range(104):
                    a=tau*i/104;v=sin(a)
                    row.append(len(vs))
                    vs.append((width*cos(a)*r,y+v*height*r+h,z+d+v*5))
                    if f==COPPER:
                        shade=.99+.023*cos(a*2)
                    elif f==GOLD:
                        shade=.91+.042*cos(a*7)+.21*abs(sin(a))**60
                    else:shade=.87+.11*cos(a*9)+.067*sin(a*21)
                    colors.append(dim(c,shade))
                if j:closed(fs,last,row)
                last=row
            fs.append(last[::-1])
            put(mesh(name,vs,fs,colors),'ffffff',f)
        disk(479,727,151,0,[(.98,17,0,'753019'),(1,14,4,'9b4828'),(1,-6,13,'de8040'),(.98,-8,19,'faa652'),
                            (.956,-7,16,'f6a14b'),(.95,5,8,'b14821'),(.89,6,8,'9c2113')],'Cauldron',GOLD)
        ring(0,472,33,720,149,3.4,'ffb862',GOLD,111,seg=7,name='Outer • Rolled lip')
        ring(0,474,34,696,143,1.8,'ffe0a2',GOLD,104,seg=6,name='Inner • Rolled lip')
        with group('汤面 • Swell',motion=(BROTH,0,478)):
            disk(478,695,136,22,[(1,0,0,'771300'),(.985,0,4,'aa1205'),(.948,0,7,'d22704'),(.81,0,0,'fb4c00')],'Soup',GLAZE)
        for i in range(126):
            a=i*tau/126
            x=sin(a)*rng.uniform(621,680);y=479+cos(a)*rng.uniform(116,132)
            s=1+.42*cos(a)
            if i%3==0:pepper(x,y,49,s*1.9,rng.uniform(-40,40),steam=True)
            else:
                with group(None,x,y,44,s,motion=(BUBBLE,0,0)):
                    r=rng.uniform(4,16)
                    oval(0,0,0,r,r*.84,r,'ff5800',GLAZE,12)
                    oval(-.31*r,-.49*r,.78*r,.2*r,.098*r,.24*r,'fff4a2',CERAMIC,6,t=-30)
        # The near wall must mask the animated chiles even at their highest
        # bob. The far half stays behind the soup. The lip is continuous with
        # the full copper lathe above rather than masking it with a rectangle.
        edge=[]
        for w,h,y,z,c in [(694,139,473,69,'a1481f'),(697,142,472,72,'ffdf8b'),(704,144,471,75,'e68438'),
                          (720,148,471,76,'ffac57'),(725,149,473,77,'ffcf74'),(727,151,475,76,'aa542c'),
                          (727,151,491,74,'994823'),(719,148,496,73,'632b16')]:
            row=[]
            for j in range(79):
                a=pi*j/78
                row.append((w*cos(a),y+h*sin(a),z,dim(c,.93+.12*cos(8*a)+.26*sin(a)**74)))
            edge.append(row)
        band(edge,GOLD,'Cauldron • Near rim')
        disk(470,602,112,72,[(1,19,1,'833517'),(1,0,12,'b54e1b'),(.995,-2,14,'e58c44'),
            (.976,-6,18,'ffbf62'),(.954,-7,19,'b6582d'),(.883,-7,19,'ae5227')],'Stage • Bevel',GOLD)
        rows=[(1,-7,0,'b96233'),(.98,-7,.1,'c87347')]
        for j in range(39,0,-1):
            rows.append((j*.024,-7,j*.075,'c7754d' if j%2 else 'bf6d45'))
        disk(470,573,108,96,rows,'Stage • Copper grain',COPPER)
        ring(0,465,116,593,111,2.5,'ffbd6e',GOLD,114,seg=6,name='Ring • Acanthus')
        ring(0,466,113,599,113,1.4,'ffeab1',GOLD,114,seg=6,name='Ring • Lip')
        ring(0,464,118,530,96,3.3,'ffb862',GOLD,99,seg=5)
        for i in range(36):
            a=i*tau/36
            x=554*cos(a);y=464+102*sin(a);r=7+sin(a)*2
            oval(x,y+1.6,118,r*1.18,4.2,3,'8e3c1b',MATTE,9)
            oval(x,y,122,r,3.67,6,'e59032',GOLD,10)
        ring(3,458,123,140,36,5,'ffcb65',GOLD,73,seg=8)
        stamp(3,461,134,1,.43,'ffcc4b',True)
        halo(0,456,149,237,112,'ffce7538')
        halo(-1,584,151,79,71,'ffbc437b')
        halo(-2,583,152,87,4.3,'ffde68d8')
        halo(-1,619,154,48,7.4,'fff390a4')

def stage():
    rng=Random(78)
    horizon('Stage',1440)
    for s in (1,-1):
        x=0 if s==1 else 1440
        window_house(x,168,-39,s,False)
        with group('场灯 • Floodlight',x+s*103,124,108,s,1,1):
            beam(-20,77,-17,19,215,'9c4a21')
            with group(None,turn=14):
                block(0,0,1,79,56,14,'341520',r=5,b=1.7,f=WOOD)
                beam(0,-26,9,86,9,'5c392d')
                for i in range(6):
                    u=i%3*19-19;v=i//3*18-8
                    oval(u,v,19,8,7.5,6,'fff9b8',FLAT,10)
                    halo(u,v,28,19,19,'ffb2149b')
                    oval(u,v,31,6,6,1,'ffffe9',FLAT,10)
            halo(0,0,33,69,72,'ffaf433e')
        bunting(x,165,145,1.02,s)
        with group('菌子 • Grandstand',x,0,76,s,1,1):
            for i,(u,y,k) in enumerate([(11,284,.82),(67,295,.81),(180,312,.7),(289,335,.48),
                    (245,329,.62),(208,320,.79),(153,326,.78),(105,327,.93),(35,342,1.17)]):
                with group(None,u,y,i*12,k,turn=rng.uniform(-14,5)):
                    c=['e33b6d','e99a26','94685b','855678','d03b24','85a145','dc4086','674094','da2712'][i]
                    oval(0,9,0,30,39,25,'ffdbb4',MATTE,14)
                    loft([(-45,8,5),(-42,19,17),(-33,32,26),(-18,41,35),(-5,39,30),(-4,19,19)],
                         c,GLAZE,16,'Fan • Cap',cached='Fan')
                    for dx,dy,dz in [(-24,-21,27),(-8,-38,21),(4,-25,33),(25,-19,26)]:
                        oval(dx,dy,dz,4.4,3.3,2,'ffdfae',MATTE,8,t=dx)
                    for j in [-1,1]:
                        oval(5+j*11,4,27,2.7,3.6,2.5,'31111b',GLAZE,8)
                        oval(4+j*17,10,27,4.2,2.3,1,'ff9e80',MATTE,7)
                        if i==8:
                            rod((5+j*7,-.6,30),(5+j*14,-3,30),1.42,'58211a',MATTE,6)
                    tube([(-1,9,29),(1,12,29),(5,13,29),(9,12,29),(11,9,29)],
                         1.66,'70211a',MATTE,6,name='Chorus • Smile')
                    if i%2==0:oval(5,12,27,5,3.6,3,'a5332c',MATTE,8)
    p=[(-5,466),(198,426),(435,406),(719,401),(1041,406),(1262,427),(1449,462)]
    deck('Stage',p)
    with group('观众席 • Circle'):
        for i in range(37):
            x=i*40;v=317+64*((x-720)/720)**4
            beam(x,v+34,186,15,82,'99512d',d=17)
        for i in range(18):
            def y(x):return 317+64*((x-720)/720)**4
            spar(i*80,y(i*80),(i+1)*80,y((i+1)*80),201,16,'bb643c',23,3)
    trophy_ring()
    flowering_branch(0,-16,188,.83,1,False,185)
    petals(1440,561,8)

def build():
    reset()
    for k,(label,f) in enumerate([('Gym',gym),('Inn',inn),('Stage',stage),('Dali',dali)]):
        w,h=(1672,941) if label=='Dali' else (1440,720)
        frame(w,h,label)
        with group('%02d • %s'%(k+1,label),asset=(label,0,0,w,h)):
            f()
    save('Terraces','Gym')

if __name__=='__main__':
    if not set(sys.argv)&{'--export','--verify'}:build()
    export('Terraces','--verify' in sys.argv)
