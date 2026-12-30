"""A3 costume library: three sets of hats, nine coats, five pairs of cuffs.

blender -b --factory-startup --python-exit-code 2 -P tools/finery.py
blender -b models/Finery.blend --python-exit-code 2 -P tools/finery.py -- --verify

The asset rectangle is centred on the GLB socket. Four world units per
frame, Y up. A part can be reshaped or moved in Blender and re-exported.
No camera culling: all surfaces, even the backs of the gems, are solid.
"""
import sys
from pathlib import Path
from contextlib import contextmanager
from math import sin, cos, sqrt, tau, pi, degrees
sys.path.insert(0,str(Path(__file__).resolve().parent))
from studio_mesh import (reset,frame,group,save,export,mesh,put,oval,ring,closed,
                         dim,transform,GLAZE,GOLD,MATTE,SILK,VELVET)
from engrave import flurry,nib

gold,pale,ink,ice='ed9c2b','fff1b5','24121c','aafaff'
palette=[('176eb3','c8faff'),('302345','ffbe51'),('1450bd','66ffff'),
         ('d42516','ffad27'),('661bb6','ff91fe')]
titles=[('橘子汽水','巡夜飞行员','赤金龙王'),('蜜糖小蜂','极地音浪','星月祭司'),('桃花春信','霜雪剑客','翡翠孔雀')]
claws=('海盐缠带','黑金护腕','冰晶之心','熔岩狮爪','星河脉冲')

def boss(c,x,y,z,rx,ry,rz,roll=0,n=12,rings=None,yaw=0,name='Enamel',finish=None):
    with group(None,x,-y,z,yaw=degrees(yaw)):
        metal=c in (gold,pale)
        return oval(0,0,0,rx,ry,rz,c,finish if finish is not None else GOLD if metal else GLAZE,
                    n,-degrees(roll),lat=rings,name=name)

def rim(c,x,y,z,w,h,d=.028,n=24,*,pitch=0):
    return ring(x,-y,z,w,h,d,c,GOLD if c!=ink else VELVET,n,pitch=pitch,seg=6,name='Reeded edge')

# A dark girdle separates the table of each stone from the reflecting
# facets. The same cut is instanced at every scale and angle.
brilliant=None
def gem(c,x,y,z,w,h,roll=0):
    global brilliant
    if brilliant is None:
        vs=[];faces=[];paint=[];last=[]
        for rz,k,tint in [(-.85,.13,'84485e'),(-.12,1,'733649'),(.08,1,'cb8767'),
                          (.27,.81,'ffebc8'),(.84,.35,'ffffff')]:
            row=[]
            for j in range(6):
                a=j*pi/3+pi/2
                row.append(len(vs));vs.append((k*cos(a),-k*sin(a),rz))
                paint.append(dim(tint,.82 if j%2 else 1))
            if last:closed(faces,last,row)
            else:faces.append(row[::-1])
            last=row
        faces.append(last)
        brilliant=mesh('Brilliant • six-cut',vs,faces,paint,smooth=False)
    put(brilliant,c,GLAZE,transform(x,-y,z,w,h,w*.76,-degrees(roll)))

def flower(x,y,z,r,c):
    for j in range(5):
        a=j*tau/5
        for lift,k,tint in [(-.065,1.09,'751935'),(0,1,c)]:
            boss(tint,x-sin(a)*r*.55,y+cos(a)*r*.55,z+r*lift,r*.39*k,r*.56*k,r*.2,
                 a,10,5,name='Silk petal',finish=SILK)
        boss('f1a45f',x-sin(a)*r*.5,y+cos(a)*r*.5,z+r*.19,r*.035,r*.23,r*.032,a,8,4,name='Petal fold')
    boss(gold,x,y,z+r*.16,r*.34,r*.34,r*.26,name='Flower heart')
    boss(pale,x+r*.093,y+r*.096,z+r*.37,r*.107,r*.11,r*.07,0,8,4)

def jacket(role,look):
    x=[.711,.585,.656][role];z=[.656,.566,.634][role]
    fabric=[('196e7c','1d3779','911432'),('612e21','5232a0','402174'),('bd3061','153680','08595a')][role][look-3]
    edge=ice if look==4 else gold
    stone=[('ffbf19','26c9ff','ff4412'),('ffb929','db80ff','f792ff'),('ff99bd','77deff','09fb9a')][role][look-3]
    boss(fabric,0,-.012,0,x,.39,z,0,32,16,name='Coat • fitted',finish=SILK)
    # Sewn border, actual piping and a hand-cut band running all the way
    # around the back. The sash stays visible below it when posing.
    for y in (-.195,.098):
        k=sqrt(1-((y+.012)/.39)**2)
        rim(ink,0,y,0,x*k,z*k,.032,32,pitch=90)
        rim(edge,0,y+.003,0,x*k+.021,z*k+.021,.019,32,pitch=90)
    def pleat(u,v,lift):
        a=u/100;y=.01+v*.004
        k=sqrt(1-((y+.012)/.39)**2)
        return (x*k+.007+.006*lift)*sin(a),-y,(z*k+.007+.006*lift)*cos(a)
    cuts=[]
    for j in range(14):
        cuts+=flurry(23+j*45,-34+j*5%11,3,11,21 if j%3 else -13,2.5)
    put(mesh('Herringbone • hand cuts',*nib(pleat,cuts,ink,'eb9753')),f=MATTE)
    for side in (-1,1):
        boss(edge if look!=3 else stone,side*.194,.044,z-.021,.034,.22,.027,-side*1.025,10,5,side*.32)
        if look==5:
            for j in range(3):
                gem(stone if j==1 else gold,side*(.246+j*.094),-.099+j*.036,z-.072-j*.052,.036,.059,side*.47)
    y=.142 if role==2 else -.025
    d=.77 if role==2 else z
    if role==2 and look==3:flower(0,y,d,.139,pale)
    else:
        boss(ink,0,y,d-.015,.155,.158,.059)
        boss(edge,0,y,d,.138,.141,.061,name='Button')
        gem(stone,0,y,d+.046,.096,.128)
        gem(pale,-.016,y+.034,d+.107,.025,.05)

def gauntlet(hand):
    base,edge=palette[hand-1]
    rim(ink,0,-.012,-.145,.268,.28,.042)
    rim(edge,0,-.012,-.118,.277,.29,.022)
    rim(edge,0,-.012,-.193,.25,.262,.016)
    for j in range(14):
        a=j*tau/14
        boss(gold if j%2 else pale,.297*cos(a),-.012+.307*sin(a),-.157,
             .017,.028,.015,a-.35,8,4,name='Waxed thread')
    if hand==1:
        for j in range(3):rim(base if j==1 else edge,0,0,j*.047,.266,.27,.02)
        return
    for s in (-1,1):
        x=s*.251
        boss(gold,x,0,0,.046,.143,.14)
        boss(base,x*1.09,0,0,.043,.113,.113)
        gem(edge,x*1.24,0,0,.043,.106)
        if hand==5:
            for j in range(3):gem(pale if j==1 else edge,s*(.191+.082*j),.279-.052*j,-.04,.05,.153-.02*j,-s*1.02)
    if hand==5:rim(edge,0,0,.032,.31,.319,.012)
    for t in (-1,0,1):
        if hand==2:boss(gold,t*.122,.189,.156,.044,.045,.047)
        if hand==3:gem(ice if t==0 else edge,t*.149,.246,-.056,.074,.2 if t==0 else .132,-t*.48)
        if hand==4:boss(pale if t==0 else edge,t*.125,.197,.142,.045,.07,.165,-t*.32)
    rim(ink,0,0,.24,.123,.126,.029)
    rim(gold,0,0,.254,.121,.124,.018)
    gem(edge,0,0,.27,.098,.13)
    gem(pale,0,.02,.327,.037,.059)


def citrus():
    boss('65bb32',-.19,.829,.02,.324,.096,.145,.4,name='Citron • leaf')
    boss('487220',.015,.829,0,.048,.132,.045,.1,name='Calyx')
    boss(ink,.53,.436,.796,.254,.254,.048,n=24)
    boss('fff9ce',.53,.436,.818,.235,.235,.04,n=24)
    rim(gold,.53,.436,.844,.225,.225,.014)
    for j in range(8):
        a=j*pi/4
        boss('ff7d12',.53-.116*sin(a),.436+.116*cos(a),.859,.036,.086,.022,a,name='Citrus • slice')
    boss(pale,.53,.436,.872,.029,.029,.016)

def pilot():
    # Tilt both glass cups with the slope of the crown. Recessed cheeks
    # on the frame prevent the raised porcelain flecks poking through.
    boss(ink,0,.347,.989,.183,.054,.043,name='Bridge')
    boss(gold,0,.352,1.029,.15,.024,.02,name='Bridge • brass')
    for s in (-1,1):
        with group('Lens',s*.35,-.341,.897,pitch=16,yaw=s*15):
            boss(ink,0,0,-.029,.367,.282,.159,n=20)
            rim(gold,0,0,.102,.289,.224,.04,32)
            rim(ink,0,0,.139,.257,.202,.017)
            boss('1379bb',0,0,.124,.263,.197,.087,n=22,name='Convex glass')
            for off,k in [(-.044,1),(.036,.53)]:
                boss(ice,off,.04,.21,.105*k,.023*k,.013,.67,name='Sky • reflection')
        boss(gold,s*.974,.26,.22,.151,.206,.194)
        for j in range(3):
            boss(ice if j==1 else pale,s*(1.09+j*.074),.322+j*.075,.21,.265-.037*j,.064,.086,
                 s*.44,name='Winged temple')

def dragon():
    rim('e08b18',0,.37,.93,.32,.255,.023)
    for s in (-1,1):
        for j in range(6):
            t=j/5
            boss('ed7622' if j<2 else gold,s*(.577+.398*t),.55+.51*t,.06,.152-.096*t,
                 .172-.038*t,.154-.11*t,-s*(1.1-.98*t),name='Crest • overlapping scales')
        gem(pale,s*.779,.943,.068,.07,.204,s*.24)
        for j in range(4):
            gem(gold if j%2 else 'ff7628',s*(.18+j*.213),.3+j*.057,1-.079*j,.118,.264,-s*(.48+j*.163))
    rim(ink,0,.35,1.006,.184,.219,.055)
    rim(gold,0,.35,1.024,.184,.219,.039)
    gem('ff471c',0,.35,1.05,.162,.216)
    gem(pale,0,.38,1.14,.07,.13)

def bee():
    for s in (-1,1):
        boss(ink,s*.28,1.259,.04,.034,.315,.036,-s*.49,name='Antenna')
        boss(gold,s*.43,1.534,.04,.122,.119,.109)
        boss(pale,s*.684,.51,.11,.185,.36,.128,-s*.64,name='Wax wing')
        boss(gold,s*.689,.51,.226,.014,.27,.015,-s*.64)
    flower(.38,.345,.67,.198,'fffde8')

def phones():
    for s in (-1,1):
        boss(ink,s*.71,.302,.057,.203,.342,.308,n=18,name='Velvet pad')
        boss('7941ea',s*.807,.3,.093,.178,.28,.277,n=18)
        rim(ice,s*.73,.297,.323,.169,.195,.028)
        for j in range(3):boss(ice,s*(.73+(j-1)*.084),.3,.352,.019,.134 if j==1 else .072,.019)
    for j in range(-3,4):
        boss(ice if j%2 else 'ed89ff',j*.129,.56,.74-.011*j*j,.038,.118+.107*cos(j*1.7),.032,name='Waveform')

def moon():
    rim('be77ff',0,.668,-.19,.94,.865,.031,40)
    for j in range(13):
        a=(.18+j*.137)*pi
        boss(gold,.94*cos(a),.668+.865*sin(a),-.18,.093,.184,.073,a,name='Astrolabe')
    for s in (-1,1):
        gem(pale,s*.795,1.274,-.163,.073,.25,-s*.418)
        for j in range(5):boss(gold,s*(.706+j*.024),.49-.125*j,.48,.043,.071,.041,n=10)
        gem('ff8eff',s*.805,-.153,.48,.084,.166)
    rim(gold,0,.487,.747,.222,.225,.027)
    gem('ffaeff',0,.487,.765,.118,.286)
    gem(pale,0,.49,.833,.054,.153)

def peach():
    for s in (-1,1):boss('358961',.67+s*.17,.436,.75,.094,.268,.061,-s*.92)
    flower(.63,.406,.84,.271,'fff0ed')
    flower(.91,.23,.658,.133,'ff4e6b')

def frost():
    for s in (-1,1):
        for j in range(3):
            gem('58cfff' if j==1 else ice,s*(.71+j*.163),.31+.069*j,.39,.094,.493-.047*j,-s*(.75+j*.27))
    for j in range(6):gem(ice,0,.287,1.039,.054,.3,j*pi/6)
    gem('148aff',0,.287,1.092,.114,.136)

def peacock():
    for j in range(-3,4):
        a=j*.456;x=sin(a);y=cos(a)
        boss('128673',x*.897,.44+y*.508,-.264,.203,.658,.062,-a,name='Train')
        boss(gold,x*1.341,.44+y*.952,-.191,.157,.205,.048,-a)
        boss('194cc1',x*1.341,.44+y*.952,-.145,.121,.162,.045,-a)
        gem('55ffcb',x*1.341,.44+y*.952,-.101,.068,.1,-a)
    for j in range(-2,3):gem(gold,j*.197,.327,1.037-j*j*.028,.088,.254,-j*.475)
    gem('0cffbb',0,.346,1.104,.131,.238)

@contextmanager
def socket(key,title,cx,cy,k):
    with group(key+' • '+title,cx,cy,0,k,asset=(key,cx-k*2,cy-k*2,k*4,k*4)):
        yield

def gallery():
    frame(1080,930,'Hats')
    for role,layer in enumerate([(citrus,pilot,dragon),(bee,phones,moon),(peach,frost,peacock)]):
        for j,fn in enumerate(layer):
            with socket('Hat%d%d'%(role,j+3),titles[role][j],180+j*360,234+role*310,103):fn()
    frame(1080,720,'Coats')
    for role,row in enumerate(titles):
        for j,title in enumerate(row):
            with socket('Coat%d%d'%(role,j+3),title,180+360*j,120+240*role,202):jacket(role,j+3)
    frame(1200,300,'Cuffs')
    for j,title in enumerate(claws):
        with socket('Cuff%d'%(j+1),title,120+240*j,163,240):gauntlet(j+1)

if __name__=='__main__':
    if not set(sys.argv)&{'--export','--verify'}:
        reset();gallery()
        save('Finery','Hats')
    export('Finery','--verify' in sys.argv)
