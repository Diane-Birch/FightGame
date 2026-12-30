"""Cangshan and Erhai. Layered perspective with genuine relief, ridges, snow
cornices, terraces, rooflines, water, boats and masonry. No photo dependency."""
from random import Random
from studio_mesh import *

class Patch:
    """Many small details of one reusable object in a single Blender mesh."""
    def __init__(self):
        self.v=[];self.f=[];self.c=[]
    def face(self,pts,c):
        k=len(self.v);self.f.append(tuple(range(k+len(pts)-1,k-1,-1)))
        self.v.extend(pts);self.c.extend([c]*len(pts) if isinstance(c,str) or isinstance(c,tuple) else c)
    def quad(self,x,y,z,w,h,c):
        self.face([(x,y,z),(x+w,y,z),(x+w,y+h,z),(x,y+h,z)],c)
    def jewel(self,x,y,z,w,h,d,c,n=6,tilt=0,high=1.22):
        k=len(self.v);u=cos(tilt);v=sin(tilt)
        for i in range(n):
            a=tau*i/n
            self.v.append((x+w*u*cos(a)-h*v*sin(a),y+w*v*cos(a)+h*u*sin(a),z))
            self.c.append(dim(c,.84-.2*sin(a)))
            self.f.append((k+n,k+i,k+(i-1)%n))
        self.v.append((x-.18*w,y-.18*h,z+d));self.c.append(dim(c,high))
        self.f.append(tuple(range(k,k+n)))
    def finish(self,name,smooth=True):
        return mesh(name,self.v,self.f,self.c,smooth)

def template(key,make,name,x,y,z,sx=1,sy=None,sz=None,t=0,c='ffffff',f=FLAT):
    if key not in cache:cache[key]=make()
    return put(cache[key],c,f,transform(x,y,z,sx,sy,sz,t),name)

def light(x,y,z,r,c='fff7b9',streak=False):
    halo(x,y,z,r*3.3,r*2.8,(*tint(c)[:3],120),n=9)
    oval(x,y,z+.3,r,r*.83,.5,c,FLAT,8,name='Lantern light')
    if streak:
        oval(x,y,z+1,r*.24,r*2.4,.34,c,FLAT,6)
        oval(x,y,z+1,r*2,r*.16,.25,c,FLAT,6)

def cumulus():
    # A lit vapor lobe. The radial vertex falloff softens the silhouette
    # while the back of the volume contributes a cooler blue-grey underside.
    vs=[];fs=[];cols=[];n=10
    for i in range(5):
        a=pi*(.009+.982*i/4);row=[]
        for j in range(n):
            b=tau*j/n
            R=sin(a)*(1+.09*sin(3*b+1.2)+.057*cos(5*b))
            row.append(len(vs))
            vs.append((R*cos(b),R*sin(b),cos(a)))
            k=max(0,sin(b)*R+.16)
            color=mix('fffcf7','8faacf',min(1.,max(0.,.83*k-.06*cos(3*b))))
            cols.append((*color[:3],round(255*abs(cos(a))**.74*(.88 if i<=2 else .25))))
        if i:closed(fs,last,row)
        else:fs.append(row[::-1])
        last=row
    fs.append(last)
    return mesh('Convective • Lobe',vs,fs,cols)

def clouds(x,y,r,z,c,rng):
    with group(None,x,y,z,r):
        cloud=Random(round(x*113+y*37))
        h=cloud.uniform(.42,1.24)
        w=cloud.uniform(.81,1.33)
        tilt=cloud.uniform(-.09,.085)
        peak=cloud.uniform(-34,36)
        halo(-3,5,-7,114*w,21*h,(*tint(c)[:3],116),n=13)
        for j in range(11):
            # Preserve the common scene seed when adjusting cloud silhouettes.
            u=-72+j*14;sy=(6+23*(1-abs(u-peak)/114))*rng.uniform(.61,1.21)*h
            col=mix(c,'ffffff',rng.uniform(.34,.92))
            k=rng.uniform(-3,3);sy*=cloud.uniform(.51,1.31)
            a=u*w+cloud.uniform(-5,5);b=4-sy*.41+tilt*u+cloud.uniform(-4,5)
            halo(a,b+3,k,sy*1.96,sy*1.34,(*col[:3],87),n=10)
            template('cloud',cumulus,'Cloud • Head',a,b,k+4,sy*1.54,sy,sy*.81,c=col)
            if j%3==1:
                template('cloud',cumulus,'Cloud • Spray',a+14,b-3,k+13,sy*.7,sy*.62,sy*.42,c='ffffff')
        halo(0,7,22,117*w,14*h,(*tint(c)[:3],136),n=12)

def cirrus(kind):
    # Streaks of altocumulus lit underneath by the setting sun. Linked
    # clusters of the same lobed solid as the day clouds; no image planes.
    dusk=kind=='Stage'
    r=Random(824)
    banks=[(241,101),(364,28),(505,67),(629,99),(748,46),(866,111),
           (995,55),(1167,69),(1276,22),(1355,91),(499,126),(680,146)] if dusk else [
           (228,103),(481,113),(604,91),(823,88),(1015,131),(1186,99)]
    for x,y in banks:
        angle=(685-x)*.014 if dusk else 1.4
        with group(None,x,y,-684,turn=angle):
            hue=mix('ff7983','ffd986',y/166) if dusk else 'e488bb'
            halo(1,0,-3,151,14,(*tint(hue)[:3],93 if dusk else 63),n=9)
            for j in range(9):
                u=(j-4)*29+r.uniform(-11,11)
                v=r.uniform(-6,6);k=r.uniform(.6,1.4)
                c=(*tint(hue)[:3],r.randrange(120,214) if dusk else 78)
                template('cloud',cumulus,'Sundown • Wisp',u,v,j,k*36,k*7,k*5,t=r.uniform(-7,4),c=c)
                if dusk and j%3:
                    halo(u-6,v+2,14,k*43,k*4,'fff2a250',n=9)

def sky(kind,W,Y,rng):
    with group('01 • 天光 / Sky'):
        rows={
          'Gym':[(0,'244682'),(73,'466da7'),(131,'7496bc'),(210,'bbcad4'),(330,'788397')],
          'Dali':[(0,'203e78'),(75,'40669a'),(161,'789ec0'),(245,'f8e8d1'),(350,'c1bfc3')],
          'Inn':[(0,'10152b'),(72,'1b3464'),(122,'474577'),(190,'c46958'),(259,'9b443a')],
          'Stage':[(0,'393867'),(42,'984865'),(91,'d7544a'),(143,'ff9554'),(202,'ffde87'),(280,'c75f3c')]
        }[kind]
        band([[(-20,y,-720,c),(W+20,y,-720,c)] for y,c in rows],name='Dome • Horizon')
        if kind in ('Stage','Inn'):cirrus(kind)
        if kind=='Stage':
            halo(640,176,-703,550,183,'fff494dc')
            halo(635,193,-663,113,78,'fff9a6ff')
            oval(635,198,-651,21,20,17,'fffede',FLAT,22,name='Afterglow')
            halo(635,204,-347,158,66,'ff682479')
            halo(631,202,-342,64,48,'ffe86883')
            halo(631,191,-340,108,5,'fff2846a')
            oval(635,199,-587,19.5,18,7,'fffdeb',FLAT,24,name='Sun • Disc')
            for i in range(32):
                halo(rng.uniform(30,W-30),rng.uniform(12,175),-681,rng.uniform(42,216),
                     rng.uniform(6.2,19),rng.choice(['ffb39659','ffb26467','fed18f66','925d9253']),-8,n=9)
        elif kind=='Inn':
            halo(1090,44,-700,97,95,'ff9d7bb3');halo(1090,44,-693,46,48,'ffce74d6')
            oval(1090,44,-664,24,24,18,'ffe9b3',FLAT,28,name='Harvest Moon')
            for i in range(16):
                x,y=rng.uniform(-17,17),rng.uniform(-14,17)
                oval(1090+x,44+y,-644,rng.uniform(1,5),rng.uniform(1,4),.8,'f6b9805e',FLAT,7)
            for i in range(91):
                x,y=rng.uniform(105,W-70),rng.uniform(5,107)
                if abs(x-1090)<36:continue
                if i%13==0:light(x,y,-665,1.48,'fcf3ce',True)
                else:oval(x,y,-680,rng.uniform(.5,1.38),1,.4,'fff7d6',FLAT,6)
            for i in range(20):
                halo(rng.uniform(60,W-60),rng.uniform(79,183),-684,rng.uniform(65,138),rng.uniform(4,17),
                     'f9879c60',-5,n=9)
        else:
            banks=[(96,118,1),(287,144,.45),(471,128,.86),(653,148,.54),(971,124,.98),
                   (1116,151,.67),(1251,127,.73),(1403,111,.85)] if kind=='Gym' else [
                   (307,196,.68),(522,154,1.24),(718,96,1.23),(1149,65,1.42),(1434,148,1)]
            for x,y,k in banks:clouds(x,y,k,-678,'f1f6ff',rng)
            for i in range(13):
                x=rng.uniform(16,W);y=rng.uniform(20,155)
                halo(x,y,-679,rng.uniform(33,86),rng.uniform(3,10),'e4f5ff9f',-11,n=8)
            if kind=='Dali':
                halo(138,49,-592,300,200,'fff09bef')
                for i in range(5):
                    a=.31+i*.122
                    halo(140+165*cos(a),36+165*sin(a),-358,271,14,'ffebd56d',a*180/pi)

def profile(points,x):
    for a,b in zip(points,points[1:]):
        if x<=b[0]:return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])
    return points[-1][1]

def mountains(kind,W,Y,rng):
    # Landmark peaks are in camera space. Lower rings fold and split into
    # ribs, separated by narrow glacial valleys. Actual snow-cap triangles
    # jut out over the rock rather than relying on a background illustration.
    peaks={
      'Dali':[(0,266),(312,250),(506,206),(618,170),(673,181),(804,139),(837,149),
              (876,138),(926,152),(977,132),(1055,152),(1154,144),(1347,190),(1672,230)],
      'Gym':[(0,210),(325,232),(526,213),(629,171),(674,180),(719,163),(765,177),
             (792,157),(830,170),(877,158),(917,164),(970,185),(1016,166),(1060,184),
             (1134,158),(1230,190),(1269,176),(1440,227)],
      'Inn':[(0,188),(341,166),(497,145),(616,127),(751,100),(778,110),(812,102),
             (937,118),(1030,143),(1178,117),(1285,144),(1440,128)],
      'Stage':[(0,120),(120,140),(179,169),(237,148),(316,183),(349,160),(475,190),
               (630,213),(745,185),(840,164),(884,157),(1016,182),(1080,146),(1165,174),
               (1260,141),(1330,159),(1440,143)]
    }[kind]
    tones={
       'Gym':('638fd2','1f5191','428cd3','ffffff','bcd7f8','568aa7','5e9e7b'),
       'Dali':('84b5ea','2866a9','56a9d9','ffffff','c0ddff','65aad1','80b6b6'),
       'Inn':('405586','0d2452','264379','b9bdea','6370aa','182c5c','17284b'),
       'Stage':('937eac','413f71','6d5d84','ffe7eb','c896b6','50426a','433955')
    }[kind]
    day=kind in ('Gym','Dali')
    with group('02 • 苍山十九峰 / Cangshan'):
        n=188
        ridge=[];patch=Patch()
        for j in range(n+1):
            x=W*j/n
            peak=profile(peaks,x)+rng.uniform(-3.4,3.4)+2.2*sin(x*.195)
            level=max(2,(Y-peak)*.22)
            if kind=='Gym' and x<545 or kind=='Inn' and x<513 or kind=='Dali' and x<535:
                level*=.08
            u=(peak-profile(peaks,x+32))/32
            depth=rng.uniform(-8,9)
            illum=rng.choice([.9,.98,1,1.04,1.09])
            col=mix(tones[1],tones[0],min(.9,max(.12,.43+u*.66+depth*.013)))
            base=[(x,peak,-568,dim(col,illum)),
                  (x-u*32+depth*.63,peak+(Y-peak)*(.24+depth*.007),-539+depth,col),
                  (x+u*39+depth*.76-36,peak+(Y-peak)*(.57+depth*.018),-502+depth*1.2,mix(col,tones[2],.74)),
                  (x-12,Y+3,-482,tones[2])]
            ridge.append(base)
            if j:
                px,py,_,_=ridge[-2][0]
                k=rng.uniform(.2,1.15)*level
                shade=tones[3] if (x<px or peak<py) else tones[4]
                if level>2.1:
                    p=[(px,py-1,-522),(x,peak-1,-522),(x-6-u*k,peak+k*.58,-506),(px-10-u*k,py+k,-499)]
                    patch.face(p,[tones[3],tones[3],shade,tones[4]])
                    for i in range(3):
                        v=rng.random();a=x+(px-x)*v;b=peak+(py-peak)*v
                        dx=rng.uniform(-1.2,.33)*k;dy=rng.uniform(.49,1.46)*k
                        patch.face([(a,b,-490),(a+3.8,b+2,-490),(a+dx,b+dy,-482)],shade)
                if j>5 and j<n-2:
                    for a in range(3):
                        b=x+rng.uniform(-12,9);h=peak+(Y-peak)*(.21+.16*a)
                        dy=rng.uniform(5,19)
                        patch.face([(b,h,-475),(b+1.8,h+2,-475),
                                    (b-13+u*26,h+dy,-464)],mix(col,tones[2],.79))
        band(list(zip(*ridge)),name='Glacier • Folded ridges')
        put(patch.finish('Snow • Cornices'),'ffffff',FLAT)
        for k in range(3):
            rows=[]
            for j in range(104):
                x=(j-1)*W/101
                edge=abs(2*x/W-1)**2.3
                h=(.04+.135*edge)*Y
                h+=.09*Y*(1+sin(x*.012+1.4*k))*.45
                h+=Y*(.15*edge+.06*sin(x*.019))*(1-k*.37)
                h=max(2,h*(1-.15*k)+rng.uniform(-3,3))
                if kind=='Stage':h*=.43
                if kind=='Inn' and x>920:h+=max(0,56*sin((x-920)*.005))
                y=Y-h
                c=mix(tones[5],tones[6],.3*k)
                rows.append([(x,y,-445+k*30,dim(c,rng.uniform(.84,1.18))),
                    (x-7,y+h*.42,-427+k*30,dim(c,rng.uniform(.78,1.13))),
                    (x,Y+1,-419+k*30,mix(tones[5],tones[6],.55))])
            band(list(zip(*rows)),name='Blue • Foothills')
        if day:
            # Broken, tree-covered spurs and bands of mist at the lake shore.
            trees=Patch();rand=Random(90)
            for j in range(194):
                x=rand.uniform(0,W);edge=abs(2*x/W-1)**2
                y=Y-(1.3+edge*1.84)*(10+6*sin(x*.017)+5*sin(x*.007))*.67
                r=rand.uniform(2,8)
                trees.jewel(x,y,-351+r,1.71*r,r*.72,2,rand.choice(['487386','589498','81aa83','4d8d8f']),5)
            put(trees.finish('Woods • Lower spurs'),'ffffff',FLAT)
            for u in [.28,.4,.55,.69,.76]:
                clouds(u*W,Y-rng.uniform(42,78),rng.uniform(.59,.97),-391,'e9f8ff',rng)

def lake(kind,W,Y,rng):
    with group('03 • 洱海 / Water'):
        top,mid,end,gleam={
          'Gym':('87d8fa','2c99ef','0b87da','b7f5ff'),
          'Dali':('90eaff','43cdfa','0597ed','e9faff'),
          'Inn':('384786','1c3273','071d4d','8a8ec6'),
          'Stage':('c293a7','765881','464372','ffc7b0')
        }[kind]
        grid=[]
        for i in range(17):
            y=Y+i**1.37*5.8-2
            base=mix(top,mid,min(1,i/3)) if i<4 else mix(mid,end,min(1,(i-3)/6))
            grid.append([(j*W/21,y,-310+i*.7,dim(base,rng.uniform(.95,1.14))) for j in range(22)])
        band(grid,WATER,'Water • Far shallows')
        # Long facets across the lake break at the sun and at the village lights.
        def ripples():
            r=Random(39);p=Patch()
            for k in range(58):
                x=r.uniform(0,190);y=r.uniform(0,65)
                w=r.uniform(2,39);h=r.uniform(.26,1.26)
                a=r.randrange(27,132)
                p.face([(x-w,y,0),(x,y-h,.2),(x+w,y,-.1),(x+.14*w,y+h,0)],
                    ['ffffff00',(255,255,255,a),'ffffff00',(235,245,255,round(.53*a))])
            return p.finish('Wind • Ripples')
        for j in range(11):
            for i in range(3):
                template('ripples',ripples,'Capillary waves',j*165,Y+2+55*i,-284+i,1,.84+i*.12,1,
                         c=gleam if j%3 else dim(gleam,.65))
        if kind in ('Dali','Stage'):
            sun=634 if kind=='Stage' else 575
            c='ffeb85' if kind=='Stage' else 'e2ffff'
            halo(sun,Y+65,-276,98,230,(*tint(c)[:3],181))
            halo(sun,Y+27,-273,41,130,(*tint(c)[:3],184))
            for i in range(75):
                x=sun+rng.gauss(0,31);y=Y+rng.uniform(0,118)
                oval(x,y,-272,rng.uniform(3,30),rng.uniform(.2,1.1),.21,
                     (*tint(c)[:3],rng.randint(60,250)),FLAT,6)
        for j in range(33):
            x=rng.uniform(0,W);y=Y+rng.uniform(2,135)
            if j%5==0:light(x,y,-259,1.6,gleam,True)
            else:oval(x,y,-266,rng.uniform(.4,2.6),.85,.3,(*tint(gleam)[:3],156),FLAT,6)

def stupa(x,y,z,r,night=False):
    with group('三塔 / Pagoda',x,y,z,r):
        for j in range(10):
            u=8-j*.39
            p=-j*4.5
            block(0,p,0,u*1.5,5,5,'ffe189' if night else 'ffdfb9',f=FLAT)
            block(0,p-2,1,u*2,1.3,6,'ffad28' if night else '7c4539',f=FLAT)
            block(0,p,4,1.5,2,1,'fffacf' if night else '5f4751',f=FLAT)
        rod((0,-42,0),(0,-51,0),4,'db722d' if night else '482f33',FLAT,6,end=.07)
        if night:halo(0,-22,7,22,44,'ffac1794')

def settlement(kind,W,Y,rng):
    night=kind=='Inn';stage=kind=='Stage'
    def hamlet():
        r=Random(2);p=Patch()
        for j in range(10):
            x=j*12+r.uniform(-3,3);y=r.uniform(-10,0)
            p.jewel(x+2,y,0,10,7,4,'80965f',7)
            p.quad(x,y-2,4,8,6,'fff2e4')
            p.face([(x-2,y-2,5),(x+1,y-6,5),(x+8,y-6,5),(x+11,y-1,6)],'465572')
            p.quad(x+2,y,5,2,2,'887b87')
            if j%2:p.jewel(x+10,y,6,6,8,3,'769345',6)
        return p.finish('Village')
    def lit_hamlet():
        # Two storeys under high eaves, warm and dark windows across the
        # shore. Reuse a short, irregular row rather than a line of lights.
        r=Random(313);p=Patch()
        for i in range(8):
            x=i*13;y=r.uniform(-3,1);w=r.uniform(8,17);h=r.uniform(6,15)
            p.jewel(x,y-4,1,13,9,3,'202b4b',7)
            p.quad(x,y-h,4,w,h,'664059' if i%2 else '43334f')
            p.face([(x-2,y-h+1,6),(x+1,y-h-3,7),(x+w-2,y-h-3,7),(x+w+2,y-h+1,6)],'1b294d')
            p.quad(x,y-h+1,7,w,.83,'c47859')
            for a in range(2 if h>10 else 1):
                for b in range(3):
                    c=r.choice(['ffb254','ffeda1','58374a','fff2a5','ffa353'])
                    p.quad(x+w*(.07+b*.33),y-4.5-a*4.8,8,w*.2,3,c)
            if i%3:p.jewel(x+w-1,y-4,11,3.6,6,3,'162b4e',6)
        return p.finish('Lakeside • Windows')
    with group('04 • 白族民居 / Shore'):
        if not stage:
            if night:
                lights=Random(26)
                for j in range(19):
                    u=68+j*69
                    template('lights',lit_hamlet,'Inn • Waterside',u,Y+2,-273+j%3,.79,
                              lights.uniform(.57,1.06),.72)
                    if j%4 in (0,2):
                        halo(u+49,Y-3,-261,95,23,'ff8b4547')
                        halo(u+54,Y+27,-260,14,76,'ffac6957')
                for u,v in [(246,220),(301,213),(409,219),(545,217),(595,211),(935,220),
                            (1014,206),(1107,205),(1145,193),(1193,181),(1232,175)]:
                    oval(u+19,v-1,-302,54,9,2,'182949',FLAT,13,-6)
                    template('lights',lit_hamlet,'Inn • Upper village',u,v,-288,.55,.63,.76,t=-5,c='ffcfb3')
                    halo(u+29,v-5,-275,46,16,'ff945c4d')
                for j in range(7):
                    x=140+j*176
                    for k in range(10):
                        u=x+rng.uniform(-19,173);v=Y-rng.uniform(1,14)
                        w=rng.uniform(1,3)
                        light(u,v,-255,w,'ffea91')
                        halo(u,Y+34,-252,w*4.4,71,'ff936449')
                        for l in range(4):
                            oval(u+rng.uniform(-3,3),Y+6+l*12+rng.uniform(-6,6),-247,
                                 w*rng.uniform(.55,2.6),rng.uniform(.5,1.6),.2,'ffdb9484',FLAT,6)
            else:
                for i in range(31):
                    template('hamlet',hamlet,'Fisherfolk',W*i/31,Y-2+rng.uniform(-3,2),-264+rng.uniform(-4,3),W/3140,rng.uniform(.36,.61),.7,c='e6f4ff')
        # Near peninsula with an illuminated pagoda. Village silhouettes are
        # geometric reliefs with individual eaves and windows.
        x,y={'Inn':(864,230),'Stage':(851,255),'Gym':(921,296),'Dali':(1220,346)}[kind]
        span=103 if stage else (208 if kind=='Dali' else 149)
        if night:span=187
        for j in range(43):
            k=j/42;u=x+span*(2*k-.83)
            t=sin(pi*k)
            v=y+5-t*(13+rng.uniform(-5,9))-(11*k if night else 0)
            c=rng.choice(['1f2940','212e54','354170']) if night else rng.choice(['497956','8d9e59','859765','61845e'])
            if stage:c=mix(c,'56273e',.42)
            oval(u,(v+y+8)*.5,-212,rng.uniform(10,23),max(1,(y+11-v)*.56),12,c,MATTE,9)
            if night:
                if j%3==0:template('lights',lit_hamlet,'Lamps',u,v+5,-202,.35,.6,.5,c='ffcea7')
                light(u,v+3,-194,rng.uniform(1.2,2.7),'ffdf72')
            elif j%4==0:
                template('hamlet',hamlet,'Distant villas',u,v+7,-189,.29,.48,.4,c='ffc59f' if stage else 'ffffff')
        if kind!='Dali':stupa(x,y-6,-182,.83,night)
        if kind=='Gym':
            # The right shore slopes down to the water. Place each house on
            # the spit, not on the lake or clipped against the distant peaks.
            bank=[]
            for i in range(36):
                u=944+i*15
                height=282-73*((u-944)/542)**1.54+5*sin(.053*u)
                bank.append([(u,height,-229,'9bab5d'),(u,height+12,-227,'527d4a'),
                             (u,292,-225,'92ad58'),(u,302+4*sin(i*.54),-207,'4e784b'),
                             (u,304+4*sin(i*.54),-205,'edf1ce')])
            band(list(zip(*bank)),name='Shore • Emerald peninsula')
            for i in range(7):
                template('hamlet',hamlet,'Town',982+i*74,295+sin(3*i)*1.8,-197,.74,.74,.83)
        oval(x+28,y+10,-192,span*1.05,1.05,.6,'ffe4c893',FLAT,14)
        for j in range(20):
            u=x+span*rng.uniform(-.75,1.22)
            oval(u,y+rng.uniform(11,24),-191,rng.uniform(5,17),.67,.41,'fee4ad76',FLAT,7)

def sail(x,y,r):
    with group('Wind • 帆',x,y,-171,r,motion=(BOAT,0,0)):
        rod((0,-34,0),(0,0,0),.72,'825754',FLAT,5)
        diamond([(-1,-33,1),(-1,-5,1),(-10,-5,5)],'fffdf5')
        diamond([(2,-27,1),(9,-6,5),(2,-5,1)],'faeee3')
        diamond([(-14,-3,6),(14,-3,6),(10,1,5),(-10,1,5)],'fff1c9')
        rod((-11,0,7),(10,0,7),.86,'994834',FLAT,6)
        for t in range(4):
            oval((-1)**t*2,3+t*4,0,13-t*2,.63,.28,('fffeedcc','ffeeee85')[t%2],FLAT,8)

def horizon(kind,W):
    rng=Random(520+len(kind))
    Y={'Gym':294,'Dali':318,'Inn':230,'Stage':253}[kind]
    sky(kind,W,Y,rng);mountains(kind,W,Y,rng);lake(kind,W,Y,rng);settlement(kind,W,Y,rng)
    for v in {'Gym':[(481,338,1),(677,324,.42),(766,325,.5),(902,340,.35),(1043,330,.45)],
              'Dali':[],'Stage':[(525,268,.84),(647,260,.63),(864,289,.55)],'Inn':[]}[kind]:sail(*v)
