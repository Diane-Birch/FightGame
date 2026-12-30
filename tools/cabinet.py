"""Fighter maquettes, nine medals and three enamel seals. Front elevation in the original
1254 and 864 design grids. Edit linked pieces in Blender or rebuild:
  blender -b --factory-startup --python-exit-code 2 -P tools/cabinet.py
  blender -b models/Cabinet.blend -P tools/cabinet.py -- --export
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from studio_mesh import *
from engrave import glove_marks, crown_marks, flurry

POSES=[(16,11,606,580),(677,2,556,586),(15,599,594,618),(677,600,558,615)]
MEDALS=[(20,28,395,380),(420,50,412,317),(861,60,340,335),
        (40,456,357,340),(436,496,370,275),(845,474,377,296),
        (32,854,384,329),(449,844,348,354),(846,850,379,350)]
INK='491406';SUN='ffb20d';CREAM='fff1cd';CARMINE='e10b16';SEA='02777b'
TAN='ffdbb8';TERRA='773921'
LEMON='ffda26'

def bean(x,y,z,rx,ry,rz,c,t=0,n=20,f=GLAZE,name='Polished'):
    return oval(x,y,z,rx,ry,rz,c,f,n,t,name=name)

def dot(x,y,z,w,h,t=0,c='fffef3',n=10):
    return oval(x,y,z,w,h,min(1.6,w,h),c,FLAT,n,t,name='Glint')

def shoe(x,y,w,h,t):
    with group(None,x,y,-28,w/70,h/92,1,turn=t):
        loft([(-42,6,6),(-39,29,32),(-31,45,47),(-19,59,65),(-3,67,71),
              (14,69,77),(25,67,73),(34,52,65),(39,12,20)],'643124',CERAMIC,32,'Chestnut • Toe',cached='Toe')
        loft([(12,68,75),(14,71,79),(19,71,80),(31,71,80),(36,67,75),
              (42,53,57),(45,10,15)],'441e16',GLAZE,32,'Welt',cached='Welt')
        ring(0,17,1,71.5,80.6,2.25,'b76b42',GLAZE,32,pitch=84,seg=6,name='Welt • Piping')
        ring(0,21,1,71.3,80.1,1.25,'3e1610',SILK,32,pitch=84,seg=6,name='Outsole • Crease')
        halo(-24,-14,77,25,15,'eea76930',-24)
        def toe(u,v,dz):
            a=(v+31)/28
            r,d=45+22*a,47+24*a
            if a>1:r,d=67+2*(a-1),71+8*(a-1)
            return (u,v,d*sqrt(max(.002,1-(u/r)**2))+2.6+dz)
        engraving('Etch • Boot',toe,flurry(-32,5,4,11,-18)+flurry(19,4,3,9,-9),'210f1b','8e5131')
        for j in range(11):
            a=.33+j*.245
            tube([(71.7*cos(a+t),23,81*sin(a+t)) for t in (0,.058,.119)],
                 .91,'e19e54',GOLD,5,name='Welt • Stitch')

def dressband(x,y,rx,rz,h,tilt,bow,c,f=VELVET,rolls=2,z=0):
    # Woven band follows the elliptical cross section all the way around the back.
    rows=[]
    for a in range(rolls):
        for k,r,co in [(0,-.6,.35),(.16,1,.78),(.36,2.4,1.05),(.7,2,.86),(.96,.2,.42)]:
            rows.append(((a+k)/rolls,r,dim(c,co)))
    rows.append((1,-4,dim(c,.61)))
    vs=[];fs=[];cols=[];n=44
    for j,(u,inset,col) in enumerate(rows):
        line=[]
        for k in range(n):
            t=k*tau/n
            line.append(len(vs))
            vs.append((x+(rx+inset)*cos(t),y+tilt*cos(t)+bow*sin(t)+h*(u-.5)+1.8*sin(4*t+6*u),
                       z+(rz+inset)*sin(t)))
            cols.append(col)
        if j:closed(fs,last,line)
        else:first=line
        last=line
    closed(fs,last,first)
    put(mesh('Bias cut • Wrapped cloth',vs,fs,cols),'ffffff',f)
    # Variable-pressure channels run along the actual bias of the weave.
    for j in range(1,rolls):
        pts=[]
        u=j/rolls
        for k in range(27):
            a=.12+(pi-.24)*k/26
            pts.append((x+(rx+3)*cos(a),y+tilt*cos(a)+bow*sin(a)+h*(u-.5)+1.8*sin(4*a+6*u),
                        z+(rz+3)*sin(a)))
        tube(pts,[.38+1.29*max(0,sin(pi*k/26))**.8 for k in range(27)],'270f1c',FLAT,5,name='Sash • Ink fold')

def engraving(name,surface,marks,shade='281018',edge='a76348'):
    # At phone scale an opaque knife edge can fall entirely between two
    # samples. Carry the pressure AND the coverage shoulders on the same
    # curved surface as the incision. Both follow the parent deformation.
    v,f,c=[],[],[]
    for x,y,dx,dy,width,bend in marks:
        length=hypot(dx,dy)
        px,py=-dy/length,dx/length
        for j,pressure in enumerate((0,.84,1,.62,0)):
            t=j*.25
            center=bend*4*t*(1-t)
            r=width*pressure
            alpha=round(min(246,122+118*width)*sqrt(pressure))
            k=len(v)
            for offset,height,pigment,a in (
                    (-.59*r-1.35,.21,shade,0),(-.59*r,.38,shade,alpha),
                    (.25*r,.47,shade,alpha),(.82*r+.42,.31,edge,alpha//2),
                    (.82*r+1.46,.16,edge,0)):
                w=center+offset
                v.append(surface(x+t*dx+px*w,y+t*dy+py*w,height))
                c.append((*tint(pigment)[:3],a))
            if j:
                f.extend((i-5,i,i+1,i-4) for i in range(k,k+4))
    put(mesh(name,v,f,c),'ffffff',FLAT)

def body(rows):
    # Rim spill from the cap, warm bounce at the belt and a recessed foot.
    loft([(y,rx,d,0,x,col) for y,x,rx,d,col in rows],'ffffff',MATTE,44,'Stem • Vanilla')
    # Short hatching fans following each actual stem's changing cross section.
    def local(u,y,dz):
        i=next(i for i,row in enumerate(rows) if y<=row[0])
        a,b=rows[i-1],rows[i];t=(y-a[0])/(b[0]-a[0])
        x,w,d=[a[k]+t*(b[k]-a[k]) for k in (1,2,3)]
        return (x+w*u/140,y,d*sqrt(max(.001,1-(u/140)**2))+.72+dz)
    y=rows[-1][0]
    marks=flurry(-114,y-72,6,14,16,4)+flurry(90,y-46,4,15,-16)
    marks+=flurry(-48,y-26,4,12,12,4)+[(18,y-15,21,-6,.85,.6)]
    if rows[0][0]==182:
        marks+=flurry(-96,297,6,22,-23,5)+flurry(-71,298,3,9,-12)
        marks+=flurry(-49,394,4,15,-11,4)+flurry(107,354,3,9,-14)
    engraving('Etch • Stem',local,marks,'432027','995731')

def porcini(x,y,rot,s,spots):
    # Sculpted rolled underside and a second ring of tiny gills. Orient each
    # ivory scale on the actual dome (normal = gradient of its local ellipsoid).
    rows=[(-168,6,4,'ffc39a'),(-165,39,33,'ff965c'),(-157,73,60,'f97436'),
          (-141,109,89,'de5728'),(-121,140,110,'c5441b'),(-96,167,134,'ad3616'),
          (-69,188,150,'b24117'),(-38,202,169,'b14014'),(-12,209,180,'c35b22'),
          (-4,210,180,'dd702b'),(1,209,179,'9f4215'),(3,208,178,'441911'),
          (5,206,176,'261112'),(15,197,171,'602516'),(24,178,164,'72351e'),
          (32,149,153,'613022'),(38,117,128,'4f231a'),(41,75,73,'371814'),(43,16,16,'261016')]
    with group('01 • Porcini / Glazed scales',x,y,14,s,turn=rot):
        loft([(a,b,c,0,0,d) for a,b,c,d in rows],'ffffff',RIND,60,'Porcini • Crown',cached='Red crown')
        # Fan of lamellae under a rolled overhang. Each triangular channel
        # recedes towards the real stem; the front edge carries a copper lip.
        rails=[]
        for j,(level,r,d,_) in enumerate(rows[10:16]):
            rail=[]
            for i in range(105):
                t=pi*i/104
                rib=(i%2)*sin(pi*j/5)
                col=('201013','ad6940' if i%6==1 else '884729')[i%2]
                rail.append((r*cos(t),level,(d+rib*3+1.2)*sin(t),col))
            rails.append(rail)
        band(rails,FLAT,'Porcini • Radial gills')
        tube([(209*cos(pi*i/44),2,180*sin(pi*i/44)) for i in range(45)],2.1,
             '291014',MATTE,6,name='Porcini • Inked lip')
        def sample(y):
            for i,(v,r,d,_) in enumerate(rows):
                if y<=v and i:
                    py,pr,pd,_=rows[i-1];t=(y-py)/(v-py)
                    return pr+(r-pr)*t,pd+(d-pd)*t
            return 1,1
        def rind(u,v,dz):
            r,d=sample(v)
            return (u,v,d*sqrt(max(.01,1-(u/r)**2))+.69+dz)
        engraving('Etch • Bolete',rind,crown_marks(),'361319','9a431b')
        for u,v,w,h,a in spots:
            w*=1.14;h*=1.08
            t=radians(-rot)
            X=((u-x)*cos(t)-(v-y)*sin(t))/s;Y=((u-x)*sin(t)+(v-y)*cos(t))/s
            R,D=sample(Y)
            Z=D*sqrt(max(.015,1-(X/R)**2))
            # The scale's back penetrates the rind; the cap remains a closed volume.
            yaw=max(-62,min(62,X/R*56));pitch=max(-8,min(65,-Y*.39))
            oval(X-1,Y+1.9,Z+.9,1.14*w/s,1.25*h/s,5,'311018',SILK,14,a-rot,pitch=pitch*.65,yaw=yaw*.58,name='Scale • Crease')
            oval(X,Y,Z+2.8,w/s,h/s,6.25,'ffecd4',CERAMIC,18,a-rot,pitch=pitch*.65,yaw=yaw*.58,name='Ivory scale')

def morel():
    # Hand-placed junctions, shared between adjoining alveoli. Each crater
    # descends from a rolled honey-gold crest into a deep burnt-amber well.
    with group('01 • Morel / Honeycomb'):
        loft([(15,20,28,-7,989),(27,54,47,-6,972),(46,83,66,-4,962),
              (76,111,80,0,955),(113,138,92,0,952),(159,165,106,0,950),
              (192,172,109,0,950),(220,160,97,0,950),(249,134,89,0,958),
              (268,109,74,0,962),(277,62,46,0,965)],'b75a08',MATTE,40,'Sponge • Core',cached='Morel core')
        for x,y,w,h,a in [(824,241,19,24,-16),(857,253,26,22,-14),(915,259,17,25,14),
                          (998,267,25,24,19),(1041,262,24,28,31),(1080,249,20,20,39)]:
            with group(None,x,y,82,turn=a):
                loft([(-h,w,w),(-h*.25,w*.92,w*.97),(h*.42,w*.51,w*.65),(h*.86,w*.22,w*.34),(h*.95,1,2)],
                     'dd7c0e',CERAMIC,12,'Lower tooth')
        junctions=[
          (939,32),(954,17),(970,6),(992,14),(1018,17),(1039,46),(1055,58),(1069,87),
          (1088,109),(1099,143),(1108,165),(1124,185),(1116,219),(1103,246),(1075,264),
          (1043,274),(1026,267),(990,267),(950,263),(928,262),(881,255),(845,249),(814,241),
          (790,225),(778,203),(777,178),(793,166),(792,152),(811,137),(820,111),(839,103),
          (868,68),(891,61),(917,33),
          (978,46),(949,33),(906,69),(860,83),(842,117),(820,135),(817,163),(799,193),
          (851,190),(860,138),(909,124),(925,96),(980,90),(998,79),(1044,85),(1046,54),
          (1061,101),(1068,137),(1043,155),(1005,145),(949,164),(942,201),(985,213),
          (1032,220),(1077,218),(1101,181),(880,195),(929,209),(934,235),(898,81)]
        cells=[[0,1,2,3,4,34,35],[4,5,6,49,48,47,34],[35,34,47,46,45,36],
          [33,0,35,36,32],[32,36,45,44,43,38,37,31],[31,37,38,29,30],
          [29,38,43,42,40,39,28],[28,39,40,41,25,26,27],[25,41,22,23,24],
          [41,40,42,21,22],[42,43,44,54,55,60],[44,45,46,53,54],
          [46,47,48,50,51,52,53],[48,49,6,7,50],[50,7,8,9,51],
          [51,9,10,11,59,58,57,52],[52,57,56,55,54,53],[58,59,11,12,13,14],
          [57,58,14,15,16],[56,57,16,17,18,19,62,61,55],[42,60,55,61,62,19,20,21]]
        def surface(x,y):
            return 83+91*sqrt(max(.035,1-((x-951+.19*(y-165))/184)**2-((y-179)/183)**2))
        # Shared mesh with deliberately rounded corners on the cell openings.
        vs=[];fs=[];colors=[]
        for j,cell in enumerate(cells):
            p=[V(junctions[i]) for i in cell]
            if sum(p[k-1].x*v.y-p[k-1].y*v.x for k,v in enumerate(p))<0:p.reverse()
            center=sum(p,V((0,0)))/len(p)
            corners=[]
            for i,q in enumerate(p):
                # A rounded junction instead of three hard straight facets.
                a=q.lerp(p[i-1],.265);b=q.lerp(p[(i+1)%len(p)],.265)
                for t in (0,.25,.5,.75,1):
                    corners.append(a.lerp(q,t).lerp(q.lerp(b,t),t))
            levels=[(1.225,-4,'e48404'),(1.055,1,'fab116'),(.956,4.2,'ffc627'),(.889,4.8,'ffc32e'),
                    (.82,1.4,'cd6305'),(.735,-8.2,'9b4007'),(.554,-18,'b04302'),
                    (.34,-29,'6f210e'),(.125,-36,'371017')]
            for i,(k,dz,col) in enumerate(levels):
                row=[]
                for q in corners:
                    x,y=center+(q-center)*k
                    row.append(len(vs))
                    vs.append((x,y,surface(x,y)+dz+2.5*sin(.097*x+.019*y)+.8*cos(.12*y+.07*x)))
                    # Skylight reaches the up-facing lower inside of each cavity.
                    colors.append(dim(col,1+.25*(y-center.y)/36+.035*sin(.106*x+.07*y)))
                if i:closed(fs,last,row,True)
                last=row
            fs.append(last[::-1])
        put(mesh('21 • Deep honeycomb',vs,fs,colors),'ffffff',NECTAR)

def glove(x,y,z,w,h,c,side,turn=0,stitch=True,cuff=True):
    # side = position of thumb; the palm seam and five individual stitches
    # run across the curved leather instead of floating on a flat disc.
    with group('Gauntlet',x,y,z,w/66,h/61,w/66,turn=turn):
        if cuff:
            # A short turned cuff with a folded rim and a distinct leather welt.
            with group(None,0,37 if stitch else 48,-28,turn=side*5,pitch=22):
                loft([(-36,40,42),(-16,50,47),(-3,49,46),(8,48,47),(14,44,43),
                      (18,43,42),(21,40,39),(22,27,26)],dim(c,.78),DYE,26,'Gauntlet • Cuff',cached='Cuff')
                ring(0,15,0,44,42.6,1.8,dim(c,.53),VELVET,24,pitch=90,seg=6)
                ring(0,17,0,43.5,42,1.9,dim(c,.92),DYE,24,pitch=90,seg=6)
            oval(0,18,-16,64,50,55,dim(c,.81),DYE,28,name='Leather • Padded wrist')
        oval(0,0,0,66,61,63,c,DYE,36,name='Leather • Knuckles')
        oval(53*side,8,23,22,33,32,dim(c,.86),DYE,24,side*16,name='Leather • Thumb')
        def hide(u,v,dz):
            return (u,v,63*sqrt(max(.001,1-(u/66)**2-(v/61)**2))+.64+dz)
        engraving('Etch • Full grain',hide,glove_marks(),'260f19','5a2521')
        # The thumb presses in at the edge of the mitt, with radiating pleats.
        tube([hide(side*(35+abs(j)**2*.44),j*4+3,.26) for j in range(-5,6)],
             [.22,.58,.88,1,1.52,1.67,1.72,1.33,.88,.53,.2],'361422',MATTE,6,name='Palm • Thumb crease')
        for j in ([-.78,-.39,0,.39,.78] if stitch else []):
            line=[]
            for k in range(4):
                a=j+.06*k
                u=58*sin(a);v=42.5-19*sin(a)**2
                line.append((u,v,63*sqrt(max(0,1-(u/66)**2-(v/61)**2))+1.75))
            tube([(a,b,d-1.56) for a,b,d in line],2.64,'250f19',FLAT,6,tips=True,name='Flax • Channel')
            tube([(a,b,d+.43) for a,b,d in line],1.77,'ffca3c',GOLD,6,tips=True,name='Flax • Seam')
        # Arced pale reflection, narrower contact seam.
        if stitch:
            tube([(60*sin(t),52-22*sin(t)**2,63*sqrt(max(0,1-(60*sin(t)/66)**2-((52-22*sin(t)**2)/61)**2))+.24)
                 for t in [-1.15+i*.115 for i in range(21)]],1.05,dim(c,.67),VELVET,6,name='Palm fold')

def eye(x,y,w,h,z=135,a=-6):
    with group('Lid',x,y,z,turn=a,motion=(EYE,0,0)):
        bean(0,0,0,w,h,6,'23100a',n=22,name='Espresso • Eye')
        bean(.3,h*.47,3.15,w*.61,h*.43,2.11,'391b13',n=16,f=MATTE,name='Iris')
        dot(-.15*w,-.38*h,w*.37+4,w*.245,h*.189)
        dot(w*.35,-h*.13,w*.4+4,w*.10,h*.08,c='ffdfa3',n=8)
    # The lid is actual curved geometry. The open pose folds it away, so
    # neither corneal highlight can show through at full closure.
    with group('Blink crease',x,y,z,turn=a,motion=(LASH,0,0)):
        tube([(w*t*.95,h*(.205*t*t-.044),8.6) for t in [i/5 for i in range(-5,6)]],
             [1.15+1.6*(1-(i/5)**2) for i in range(-5,6)],'391611',SILK,8,tips=True,name='Lash')

def mouth(x,y,z,w,h,a=0):
    with group(None,x,y,z,w/50,h/40,1,turn=a):
        lip=path([(-24,-16),(-25,-24),(-17,-17),(1,-17),(20,-17),(25,-24),(25,-16),
                  (26,4),(15,20),(0,20),(-14,20),(-24,5),(-24,-16)],7)
        relief(lip,2,'620b07',6,1.8,MATTE,1.7,'Smile • Cocoa')
        tongue=path([(-19,5),(-16,-5),(15,-6),(19,6),(10,23),(-10,23),(-19,5)],10)
        relief(tongue,4.1,'fe5554',3,.9,SILK,2,'Smile • Peach')

def blush(x,y,w,h):
    halo(x,y,133,w,h,'ff645aa9',-5,n=20,name='Rouge')
    halo(x,y,134,w*.63,h*.61,'f84c3354',-5,n=16,name='Rouge')
    for d in (-3,3):dot(x+d,y-2,135,1.25,1.9,16,'fff7dfcf',8)

def darkstroke(p,r,shade='381a11'):
    strand(p,142,r,shade,SILK,10,10,True,'Brow')

def scarf_end(red):
    c=CARMINE if red else SEA
    # Two separately folded ribbons, cream edge and raised cloud embroidery.
    top=[(0,-7),(-56,-5),(-99,-75),(-165,-72),(-154,-34),(-190,-25),(-195,-7),
         (-134,-7),(-111,47),(0,2)]
    low=[(2,1),(-41,41),(-143,-3),(-194,61),(-166,65),(-145,81),(-139,107),
         (-82,56),(-55,101),(2,15)]
    if not red:
        top=[(1,-31),(-65,-43),(-79,8),(-174,-44),(-201,-60),(-199,-47),(-186,-20),
             (-179,13),(-198,30),(-154,39),(-91,48),(-28,8),(1,1)]
        low=[(1,-18),(-69,21),(-116,39),(-185,41),(-193,48),(-164,94),(-170,114),
             (-135,131),(-51,110),(1,3)]
    relief(path(low),0,dim(c,.88),26,3,VELVET,11,'Scarf • Low fold')
    relief(path(top),12,c,26,3,VELVET,11,'Scarf • High fold')
    trims=[([(-155,-66),(-109,-63),(-65,-10),(-16,-7)],26),
           ([(-163,-18),(-104,-5),(-79,15),(-26,-1)],26),
           ([(-178,56),(-148,21),(-66,45),(-12,12)],14),
           ([(-135,88),(-105,60),(-64,79),(-21,22)],15)] if red else [
           ([(-178,-38),(-120,-9),(-96,-14),(-51,-24)],26),
           ([(-171,15),(-113,34),(-84,17),(-29,1)],27),
           ([(-178,54),(-142,45),(-97,55),(-27,17)],15),
           ([(-164,115),(-131,111),(-75,93),(-13,29)],15)]
    for p,z in trims:strand(p,z,(2.55,.8),'ffd83a',GOLD,7,12)
    for x,y,z,t in ([(-108,-23,29,12),(-101,49,16,-16)] if red else [(-134,1,29,7),(-116,76,16,-23)]):
        with group(None,x,y,z,turn=t):
            strand([(-19,6),(-33,9),(-30,-8),(-21,-6),(-18,-5),(-18,-2),(-17,0),
                    (-17,-16),(5,-17),(4,-2),(3,9),(-11,6),(-7,0)],0,1.93,'ffdd37',GOLD,7,6)
            strand([(-7,9),(7,14),(15,4),(9,-3),(19,-11),(28,-3),(23,4),
                    (20,9),(15,6),(16,3)],0,1.99,'ffdd37',GOLD,7,6)
            strand([(16,8),(28,12),(26,-2),(36,5)],0,(1.9,1),'ffdd37',GOLD,6)
            for dx in (-35,40):bean(dx,4,0,2.7,1.7,1.7,'ffe14c',n=6,f=GOLD)
    for i in range(3):oval(-9+8*i,0,13,11,23,19,dim(c,.68+i*.095),VELVET,14,17,name='Silk • Knot')

def clasp(x,y,z,size,red):
    with group('Buckle',x,y,z,size/28):
        bean(0,2,-3,29,28,7,'8d3503',n=20,f=GOLD)
        bean(0,0,0,28,27,7,'ffc51a',n=24,f=GOLD)
        bean(0,0,5,21,21,4,'be5b06',n=20,f=GOLD)
        ring(0,0,6,24,24,3.8,'ffcc27',GOLD,32)
        if red:
            relief([(-4,-1),(5,-1),(10,11),(6,14),(-8,14),(-9,11)],11,LEMON,5,1,GOLD)
            relief(path([(-16,2),(-17,-8),(-7,-15),(1,-15),(9,-15),(17,-8),(17,1),
                         (13,5),(-9,4),(-16,2)],6),14,'ffdc15',5,1.6,GOLD,2)
        else:
            bean(0,-6,10,8.6,8,4,'5a280c',n=12)
            relief([(-4,-6),(4,-7),(10,10),(8,13),(-8,13),(-10,10)],12,'512208',5,1.7)
        dot(-15,-18,11,3,1.7,-21)

def tie(x,y,k=1):
    with group(None,x,y,129,k):
        for i,pts in enumerate([[(0,0),(-19,16),(-45,46),(-56,75),(-34,80),(-24,88),(-16,87),(-5,65),(8,22),(0,0)],
             [(0,0),(-7,36),(-13,69),(-20,83),(-7,87),(4,84),(19,79),(21,62),(16,20),(0,0)]]):
            relief(path(pts),6+i*2,dim(CARMINE,.88+i*.1),11,1.5,VELVET,5,'Belt • Ends')
        tube([(-11,76,15),(-10,70,15),(-8,74,15),(-2,74,15),(1,72,15),(3,76,15),(10,73,15),(11,69,15)],
             1.4,LEMON,GOLD,6)

def bolete_win():
    shoe(242,1156,70,98,-4);shoe(484,1146,78,92,3)
    with group('Flying headband',215,865,-43,.965,turn=2,motion=(SCARF,0,0)):scarf_end(True)
    tube([(448,897,-5),(478,873,-9),(498,821,-11),(517,782,-8)],(46,43,41,36),TAN,MATTE,20)
    glove(528,740,34,62,60,'e70612',-1,20,False)
    oval(525,733,52,62,50,49,'ee0d18',DYE,26,23)
    body([(758,326,84,64,'d97e48'),(787,317,113,90,'b65d37'),
          (820,330,117,98,'e3915d'),(850,341,118,104,'fedbb7'),(881,354,122,108,'ffe4c9'),
          (920,363,131,111,TAN),(965,375,141,117,'f8c89f'),(1000,375,154,121,'ce8458'),
          (1028,374,159,123,'ffdab3'),(1062,374,155,120,TAN),(1098,373,137,110,'fac39d'),
          (1121,371,108,96,'e7ab88'),(1139,370,68,64,'d88969'),(1146,367,19,15,'d38565')])
    dressband(371,972,150,130,50,-29,39,CARMINE)
    dressband(327,813,116,118,33,-46,0,'bd0212')
    tie(417,1004,1.25);clasp(414,1001,160,33,True)
    blush(315,901,33,24);blush(459,843,19,24)
    eye(434,829,10.5,16,136,-21)
    darkstroke([(311,875),(318,860),(336,858),(350,866)],4.7,'31140b')
    darkstroke([(324,882),(329,873),(337,867),(349,866)],4.4,'321409')
    darkstroke([(307,840),(322,835),(334,839),(349,843)],7.3)
    darkstroke([(412,815),(416,803),(420,796),(426,790)],7)
    mouth(397,877,136,56,46,-19)
    porcini(294,770,-21,.947,[(126,797,5,10,9),(147,761,7,12,26),(196,718,9,12,39),
        (214,750,12,13,31),(303,744,11,13,40),(292,696,14,10,-26),(260,669,13,8,-31),
        (285,637,14,5,-15),(361,635,14,6,2),(388,670,13,10,16),(437,650,13,6,26)])
    oval(220,966,47,60,57,57,TAN,MATTE,24)
    oval(229,977,109,68,57,52,'bf0010',DYE,24,-32)
    glove(255,1006,161,59,55,CARMINE,-1,27,False,False)
    dot(230,953,164,10,5,-35)

def bolete():
    shoe(232,535,68,94,-4);shoe(470,522,73,87,1)
    with group('Flying headband',225,256,-47,motion=(SCARF,0,0)):scarf_end(True)
    tube([(440,351,-1),(498,370,7),(531,324,20)],(48,47,40),TAN,MATTE,20)
    oval(494,361,13,42,43,44,TAN,MATTE,20)
    glove(552,312,69,62,59,'ce1519',-1,29)
    body([(182,354,104,83,'b06538'),(211,352,119,103,'a75833'),(240,354,120,108,'c77749'),
          (264,355,122,111,'e99c69'),(281,354,124,113,'ffdbb7'),(319,354,128,116,'ffdfc0'),
          (369,354,133,118,'ffe1c3'),(395,353,142,119,'fcbd94'),(425,353,150,120,'df9b72'),
          (446,353,153,122,'ffdbb1'),(471,353,146,114,TAN),(495,352,128,104,'fdc499'),
          (519,350,97,82,'f2ac84'),(533,350,59,52,'e49169'),(538,350,14,12,'d78c61')])
    dressband(352,401,148,128,40,-16,26,'ae0a14')
    dressband(353,236,127,123,31,-19,7,'950b14')
    tie(386,430);clasp(389,430,161,27,True)
    eye(366,300,13.7,15.5);eye(456,287,9.4,14.5,130,-9)
    blush(339,327,31,23);blush(471,308,15,19)
    darkstroke([(347,266),(357,267),(376,275),(383,276)],7.25)
    darkstroke([(442,268),(448,262),(453,256),(459,250)],6.25)
    mouth(418,321,135,46,31,-6)
    porcini(342,188,-8.4,1.023,[(150,186,4.5,11,11),(182,160,9,12,28),(201,111,9,6,-41),
        (251,69,13,5,-33),(282,96,12,9,-25),(247,135,9,7,-30),(284,155,13,10,-24),
        (349,148,9,6,-4),(309,46,12,5,-11),(382,39,12,4.5,7),(374,77,15,9,0),
        (405,114,14,10,7),(405,148,13,10,-6),(460,63,12,6,29),(504,105,8,11,-42),(510,147,8,9,-18)])
    oval(225,380,69,60,58,64,TAN,MATTE,24)
    glove(245,365,158,82,76,'c6141b',1,12)

def morel_hero():
    shoe(806,524,63,85,-5);shoe(1022,536,68,89,4)
    with group('Double silk',1042,378,-35,-.93,.65,.92,turn=-4,motion=(SCARF,0,0)):scarf_end(False)
    tube([(844,368,-8),(789,403,5),(756,365,9)],(43,40,31),TAN,MATTE,18)
    oval(789,395,9,39,40,40,TAN,MATTE,20)
    glove(750,330,81,59,59,'077e84',1,-25)
    body([(207,940,86,66,'bc5b27'),(248,931,110,97,'c8723b'),(269,929,105,102,'e49a63'),
          (285,927,102,103,'ffdab5'),(317,924,103,106,'ffe1c0'),(350,922,109,108,'ffe3c8'),
          (380,921,118,111,TAN),(412,918,121,114,'d78e5d'),(430,915,125,116,'ffdfbd'),
          (453,915,126,117,TAN),(478,916,122,115,'ffcaa1'),(500,917,109,104,'fecd9f'),
          (519,920,86,88,'f6bd90'),(535,921,55,54,'eca67b'),(542,923,11,14,'d48961')])
    dressband(921,383,122,124,48,12,25,'04787a',rolls=3)
    dressband(915,453,125,119,14,3,31,'93431e',SILK,1)
    clasp(871,481,135,21,False)
    blush(829,349,18,20);blush(934,363,28,18)
    eye(842,329,9.7,14.7,132,6);eye(918,343,13,15.5,134,8)
    darkstroke([(839,294),(845,298),(852,305),(858,311)],6.25)
    darkstroke([(902,318),(912,315),(927,308),(937,307)],6.9)
    mouth(877,361,131,37,21,6)
    morel()
    oval(1013,410,86,43,47,44,TAN,MATTE,18)
    glove(1010,368,159,71,66,'04797d',-1,-10)

def morel_win():
    shoe(785,1148,71,92,-2);shoe(1015,1155,71,94,2)
    with group('Double silk',1046,994,-35,-.93,.68,.94,turn=-4,motion=(SCARF,0,0)):scarf_end(False)
    tube([(829,914,5),(802,905,9),(764,821,19)],(43,44,39),TAN,MATTE,20)
    glove(749,773,84,61,60,'097e83',1,-21)
    body([(759,964,89,82,'a85227'),(800,953,111,99,'b05b2d'),
          (837,942,112,103,'de8d4f'),(864,933,111,104,'ffdaa9'),(890,925,115,106,'ffe2c1'),
          (920,914,117,107,TAN),(956,906,125,114,'eeaf84'),(987,900,131,117,'df9366'),
          (1015,895,137,119,TAN),(1038,892,137,117,TAN),(1066,892,132,113,'fbc294'),
          (1097,893,115,105,'fdcd9f'),(1121,894,91,90,'f6b286'),(1139,897,54,60,'e39c73'),
          (1146,903,12,11,'da8455')])
    dressband(907,957,134,126,52,35,34,'04787a',rolls=3)
    dressband(892,1036,137,120,17,12,39,'8b3c18',SILK,1)
    clasp(865,1071,135,26,False)
    blush(835,897,25,24);blush(968,932,30,24)
    for x,y,a in [(864,878,12),(954,901,13)]:
        with group(None,x,y,0,turn=a):
            darkstroke([(-17,4),(-11,-10),(10,-12),(17,4)],5.1,'321308')
    darkstroke([(860,845),(871,847),(878,855),(886,862)],6.4)
    darkstroke([(940,876),(951,874),(965,870),(979,873)],6.7)
    mouth(895,927,132,55,48,15)
    with group(None,984,751,0,turn=9):
        with group(None,-951,-154,0):morel()
    oval(1013,1021,83,43,43,46,TAN,MATTE,18)
    glove(1009,987,155,60,58,'02777a',-1,3)

def athletes():
    frame(1254,1254,'Fighters')
    for i,fn in enumerate([bolete,morel_hero,bolete_win,morel_win]):
        with group(['01 • 牛肝菌','02 • 羊肚菌','03 • 牛肝菌 • 胜','04 • 羊肚菌 • 胜'][i],asset=('Hero'+str(i),*POSES[i])):
            fn()

if __name__=='__main__':
    if not set(sys.argv)&{'--export','--verify'}:
        from medals import badges
        reset();athletes();badges(MEDALS)
        save('Cabinet','Fighters')
    export('Cabinet','--verify' in sys.argv)
