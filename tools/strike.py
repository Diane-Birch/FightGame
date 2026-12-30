"""Original chisel lettering + die-cut plates for battle callouts (no textures).
Run with the same optional Python 3.12 environment as lettering.py. The small
supporting characters reuse the OFL outlines from Type.bin, never a font file
at runtime. Artwork is in design points; positive y is down.
"""
import math
import struct
import sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'work'/'sculpt'/'python'))
import mapbox_earcut as earcut
import numpy as np
import pyclipper as pc

SCALE=24

def poly(*xy):
    assert len(xy)%2==0
    return [(x,y) for x,y in zip(xy[::2],xy[1::2])]

def h(x,y,end,w=12,tip=0):
    # Angled nib, a broken spur and a rising exit along the top of the bar.
    r=w*.5
    return poly(x-4,y-r-1,x+1,y-r+1,end-5,y-r-1,end+4+tip,y-r-5-.31*tip,
                end,y+r-2,end-7,y+r-3,x+3,y+r,x,y+r+3)

def v(x,y,end,w=14,tail=0):
    r=w*.5
    return poly(x-r-4,y+2,x+r+3,y-5,x+r-1,y+5,x+r,end-6,
                x-r-2-tail*.23,end+4+tail,x-r+1,end-11,x-r,y+10)

def slash(x,y,u,b,w=13,tip=0):
    # A curved, tapering wedge rather than a straight, stroked line.
    a=math.atan2(b-y,u-x)
    c,s=math.cos(a),math.sin(a)
    def pt(k,t,z):return (x+(u-x)*k+c*t-s*z,y+(b-y)*k+s*t+c*z)
    return [pt(0,-3,-.26*w),pt(.36,0,-.55*w),pt(1,tip,0),pt(.72,0,.43*w),
            pt(.41,0,.61*w),pt(0,0,.58*w)]

def mark(x,y,u,b,w=13):
    return poly(x-w*.47,y,x+w*.48,y-5,u+w*.44,b-3,u-w*.43,b+4)

def box(x,y,r,b,w):
    return [v(x+w*.5,y,b,w),h(x+2,y+w*.5,r-2,w),
            v(r-w*.5,y,b,w),h(x+4,b-w*.45,r-2,w)]

def fire(x,n):
    return [mark(x+4,28,x+8,44,9),slash(x+n,19,x+.59*n,39,9,2),
            poly(x+.36*n,9,x+.72*n,1,x+.56*n,58,x+.38*n,80,x-6,105,
                 x+.25*n,70,x+.38*n,44),slash(x+.50*n,56,x+n-2,80,11,7)]

# Hand-letter the hero words. The terminal letters overshoot the bounds of
# the nominal 100 point em, so e.g. 拳 and 格 actually pierce the keyline.
def letters():
    return {
     '赤':[h(18,22,81,13,6),h(7,42,91,14,9),v(51,5,40,15),
          poly(29,42,45,40,40,70,34,83,10,104,-16,114,9,90,24,72),
          poly(56,39,71,36,69,82,63,94,45,101,36,84,54,86),
          slash(16,54,1,84,13,10),slash(78,52,96,83,15,6)],
     '焰':fire(0,35)+[slash(57,6,37,31,13,7),
          poly(53,14,84,11,93,8,97,16,77,38,66,36,78,22,47,27),
          v(46,46,96,10,4),slash(62,36,44,49,9,3),v(91,43,93,10,1),
          h(77,46,94,9),h(46,68,60,9),h(77,66,90,9),h(45,90,92,11,2)],
     '幻':[poly(23,6,41,3,14,42,36,38,33,49,0,57,-3,44),
          poly(43,23,57,28,17,79,44,71,46,83,1,98,-4,84,18,57),
          mark(37,63,52,88,11),
          poly(49,13,95,8,101,5,94,72,89,90,70,100,53,82,75,84,81,67,83,25,50,30)],
     '影':box(10,4,54,35,8)+[h(14,20,51,6),v(32,34,47,11),
          h(4,46,59,9),*box(9,55,54,73,8),v(32,70,96,10),
          slash(17,78,0,95,10,6),slash(44,77,55,89,10,2),
          slash(90,2,60,29,13,11),slash(93,31,62,57,13,16),
          poly(88,55,103,61,85,81,58,99,36,108,64,83)],
     '拳':[mark(19,7,26,19,13),slash(76,0,62,21,14,3),
          h(14,23,83,11,9),h(5,39,94,12,15),
          poly(43,3,61,-6,47,31,36,49,16,62,-14,76,-31,79,2,57,22,40,36,20),
          poly(55,41,70,36,82,48,104,57,139,64,101,66,92,70,79,64),
          poly(30,52,47,50,62,46,69,54,51,60,27,61),
          h(26,67,74,9,5),h(19,80,83,10,9),
          poly(45,56,59,53,57,90,50,100,32,105,7,99,-9,100,18,93,37,94,43,91)],
     '精':[mark(8,12,13,27,9),slash(37,10,29,27,9,3),h(4,38,39,10),
          v(21,5,94,11,8),slash(19,41,0,78,12,8),slash(26,48,41,66,10,6),
          h(48,14,91,8),h(51,26,88,7),v(68,3,37,11),h(44,39,96,8),
          v(55,49,94,10,3),h(53,52,89,9),h(54,66,85,7),h(53,79,85,7),
          poly(80,48,92,45,90,91,78,101,66,89,79,89)],
     '准':[mark(8,13,19,27,15),slash(21,46,3,91,16,6),
          slash(47,3,24,46,14,10),v(39,29,95,12,9),mark(63,3,72,18,13),
          h(43,23,93,12,6),h(44,45,87,10,2),v(67,23,89,12),
          h(45,65,87,10,2),h(40,87,96,12,6)],
     '格':[h(4,27,40,14,3),v(21,4,96,15,25),
          slash(20,29,-6,78,13,10),slash(27,38,46,58,12,7),
          slash(57,3,36,36,14,9),
          poly(53,15,87,9,95,7,88,23,73,39,61,48,38,55,27,64,45,48,64,33,73,22,49,28),
          poly(45,26,57,21,74,35,94,41,114,45,87,52,70,45),
          *box(42,56,92,91,12)],
     '挡':[h(5,27,39,13,2),
          poly(13,3,31,-4,27,42,41,34,36,48,27,54,25,82,20,94,2,108,11,85,12,63,-6,76,-2,57,14,47),
          mark(47,11,53,29,11),v(68,2,42,15),slash(91,6,77,34,13,5),
          h(44,44,93,13,3),v(89,40,92,14,8),h(48,65,86,11),
          h(38,89,90,13,3)],
     '！':[poly(32,6,68,-3,47,67,28,74),poly(37,78,46,79,51,87,45,96,34,100,25,96,24,87,29,81)],
     '辣':[mark(18,6,24,15,12),h(6,21,43,10),mark(13,30,17,40,9),
          slash(37,26,27,45,10),h(4,46,43,10),h(4,65,41,10),
          poly(19,45,31,42,26,80,17,94,-11,108,8,87,16,72),
          h(48,19,95,11,5),*box(49,33,93,60,10),v(70,3,94,12,10),
          slash(67,56,37,93,13,7),poly(72,59,81,53,94,75,110,91,87,85)],
     '椒':[h(3,29,32,11),v(17,6,92,11,7),slash(14,35,0,72,9,8),slash(22,37,33,53,8,3),
          v(43,5,37,10),h(44,17,56,8),h(31,40,58,10),v(46,42,91,10,5),
          slash(34,53,25,81,8,4),mark(55,54,59,68,7),
          poly(61,15,92,10,99,7,96,30,83,66,66,90,46,103,68,75,80,50,86,22,62,26),
          poly(62,31,73,28,79,55,93,75,110,90,93,88,76,75,66,56)],
     '出':[v(50,4,90,16),v(15,14,49,14),v(84,11,48,15),
          h(13,44,87,12),v(10,62,93,15,4),v(89,56,91,15,4),h(9,88,92,14)],
     '锅':[slash(19,3,0,33,11,4),h(15,17,39,10),h(10,34,33,10),
          h(4,55,35,10),poly(14,34,25,33,24,77,40,68,36,82,9,101,13,88),
          *box(47,7,91,34,9),v(47,43,94,11,4),h(46,47,91,10),
          poly(84,42,96,38,95,87,88,96,69,99,76,87,83,86),
          poly(62,34,73,31,69,63,62,74,48,85,58,63),slash(69,57,86,78,10,3)],
     '啦':[*box(3,19,30,72,10),h(35,27,58,12),h(31,52,57,11,2),
          poly(41,3,56,-5,51,81,47,93,31,108,18,112,33,92,39,78),
          mark(71,6,80,19,14),h(60,27,98,13,12),mark(66,39,70,68,10),
          poly(86,36,101,30,84,78,73,83),h(55,85,97,14,8)],
     '下':[h(4,13,94,16,17),v(45,13,96,19,13),
          poly(55,28,95,51,92,75,79,61,54,46)],
     '开':[h(13,13,89,15,6),h(4,46,99,14,8),v(67,10,93,16,14),
          poly(20,12,39,11,35,56,25,87,-18,113,6,84,17,58)],
     '防':[v(11,9,96,12,12),
          poly(8,9,38,4,43,8,29,41,37,57,35,73,20,82,16,70,25,67,24,54,17,41,27,19,10,22),
          mark(57,4,67,22,16),h(43,28,95,13,11),
          poly(54,24,70,22,62,60,49,86,28,102,44,76,53,47),
          poly(59,45,93,41,86,82,79,93,63,99,54,83,72,82,79,55,59,58)],
     '胜':[poly(7,10,18,7,16,67,11,86,-9,111,2,76,6,43),
          poly(8,8,32,5,42,3,38,85,34,97,16,103,11,87,25,88,28,17,6,20),
          h(12,37,36,10),h(11,63,37,10),
          slash(55,12,41,48,11,6),h(50,29,93,11,5),v(70,2,92,13),
          h(47,56,89,11),h(42,87,96,14,9)],
     '利':[poly(4,14,47,2,61,11,41,17,10,24),h(4,40,55,13,2),
          v(30,16,92,14,15),slash(29,42,0,84,16,13),slash(37,44,55,62,12,6),
          v(66,16,68,12),poly(82,4,99,-5,94,76,90,91,75,105,54,84,76,88,81,79)]
    }

# The KO is drawn in a separate, wide em. K has two notches and a lightning
# counterform. Unlike the other characters it spans nearly half the plate.
def knockout():
    k=poly(111,244,184,135,206,117,181,131,225,69,149,72,321,9,
           295,40,302,39,263,104,391,27,435,12,414,34,530,6,
           390,101,401,82,306,120,457,207,354,193,361,196,346,201,
           318,185,315,207,258,142,224,187,243,188,167,216,181,207)
    o=poly(469,139,480,105,547,55,664,26,718,76,679,159,623,197,
           560,210,578,198,524,219,474,177,489,128)
    hole=poly(530,153,573,91,639,69,608,95,661,76,621,140,556,171)
    dot=[(23*math.cos(i*math.pi/10)-4.5*math.sin(i*math.pi/10),19*math.sin(i*math.pi/10))
         for i in range(20)]
    return [(k,[]),(o,[hole]),(dot,[])]

def ring(p):return [(round(x*SCALE),round(y*SCALE)) for x,y in p]

def wind(p,positive=True):return p if pc.Orientation(p)==positive else p[::-1]

def operate(paths,mode=pc.CT_UNION,other=None):
    c=pc.Pyclipper()
    c.StrictlySimple=True
    c.AddPaths(paths,pc.PT_SUBJECT,True)
    if other:c.AddPaths(other,pc.PT_CLIP,True)
    return c.Execute(mode,pc.PFT_NONZERO,pc.PFT_NONZERO)

def offset(paths,n):
    c=pc.PyclipperOffset(2.8)
    c.AddPaths(paths,pc.JT_MITER,pc.ET_CLOSEDPOLYGON)
    return c.Execute(n*SCALE)

def slide(paths,x,y):
    return [[(i+round(x*SCALE),j+round(y*SCALE)) for i,j in line] for line in paths]

class Stamp:
    def __init__(self,code):
        self.code=code
        self.parts=[]

    def layer(self,paint,paths):
        # Triangulation with counters, e.g. the nested negative space in 影.
        if not paths:return
        c=pc.Pyclipper()
        c.StrictlySimple=True
        c.AddPaths(paths,pc.PT_SUBJECT,True)
        tree=c.Execute2(pc.CT_UNION,pc.PFT_NONZERO)
        vs=[];ix=[]
        def add(poly):
            pp=[poly.Contour]+[h.Contour for h in poly.Childs]
            pts=np.array([p for ring in pp for p in ring],dtype=np.int32)
            ends=np.cumsum([len(r) for r in pp],dtype=np.uint32)
            for i in earcut.triangulate_int32(pts,ends):ix.append(len(vs)+int(i))
            vs.extend(pts)
            for h in poly.Childs:
                for outer in h.Childs:add(outer)
        for outer in tree.Childs:add(outer)
        if ix:
            indices='B' if len(vs)<=256 else 'H'
            self.parts.append(struct.pack('<BHH',paint,len(vs),len(ix))+
                b''.join(struct.pack('<hh',*p) for p in vs)+struct.pack('<'+indices*len(ix),*ix))

    def shapes(self,paint,*paths):
        self.layer(paint,[wind(ring(p)) for p in paths])

    def bytes(self):
        return struct.pack('<HB',self.code,len(self.parts))+b''.join(self.parts)

    def metal(self,paths,w=1):
        # A broad black keyline, warm lower facets and a sharp light catching
        # the upper and left edges. Extrusion reuses the boundary in the GPU batch.
        self.layer(1,offset(paths,4.78*w))
        self.layer(2,offset(paths,1.06*w))
        self.layer(3,paths)
        self.layer(4,operate(paths,pc.CT_DIFFERENCE,slide(paths,-1.1*w,-2.15*w)))
        self.layer(5,operate(paths,pc.CT_DIFFERENCE,slide(paths,.88*w,1.51*w)))

    def plate(self,p,weight=1):
        # Each bevel follows every slash in the outer contour.
        shape=[wind(ring(p))]
        self.layer(8,offset(shape,5*weight))
        self.layer(9,offset(shape,1.6*weight))
        self.layer(10,shape)
        inner=offset(shape,-4*weight)
        self.layer(11,inner)
        self.layer(12,operate(inner,pc.CT_DIFFERENCE,slide(inner,5*weight,7*weight)))
        self.layer(13,operate(inner,pc.CT_DIFFERENCE,slide(inner,-5*weight,-8*weight)))

    def stripes(self,x,y,w,count):
        self.shapes(8,poly(x-11,y+8,x+13,y-21,x+w+18,y-28,x+w-4,y))
        for i in range(count):
            a=x+i*w/count;b=y-i*6/count
            self.shapes(14,poly(a,b,a+16,b-18,a+16+w/count*.69,b-20,a+w/count*.69,b-2))

    def bolt(self,x,y,s=1):
        def map(p):return [(x+i*s,y+j*s) for i,j in p]
        shape=[wind(ring(map(poly(0,64,46,29,36,32,67,9,131,-12,73,18,90,15,45,49,51,37))))]
        self.layer(8,offset(shape,3.4*s))
        self.layer(15,shape)
        self.shapes(16,map(poly(10,57,60,23,51,24,120,-7,64,21,75,19,44,43,62,25)))

def backdrops():
    # Wide chop, blue shard, food pennant and knockout: deliberately
    # different silhouettes and aspect ratios, not one rounded notification.
    art=Stamp(1)
    art.plate(poly(8,190,45,145,68,103,44,110,62,75,165,41,151,53,295,25,
                   263,42,431,18,399,42,567,15,539,51,607,31,564,77,
                   601,93,550,119,566,118,486,149,502,130,460,162,376,158,
                   311,150,243,162,171,194,196,168,99,188,129,165,54,195,87,156))
    art.shapes(13,poly(16,181,80,119,45,166,81,153),poly(188,183,244,151,314,146,255,159),
               poly(429,37,547,22,487,46,522,34),poly(82,86,207,47,187,59))
    art.shapes(12,poly(73,67,221,40,167,55),poly(285,42,407,24,389,31),poly(532,92,609,88,546,101))
    art.stripes(84,192,90,3)
    art.bolt(554,18,.8)
    # A three-tongued lick of flame drawn with tight angular tangents.
    tongue=poly(12,114,20,76,32,61,31,69,53,47,74,35,91,19,116,12,138,18,117,21,107,31,135,34,
                124,41,151,36,165,25,184,30,206,11,229,9,251,13,263,8,246,20,222,21,
                194,35,200,32,188,44,160,54,172,45,146,55,116,58,83,76,86,69,41,80,24,93)
    art.layer(8,offset([wind(ring(tongue))],2))
    art.shapes(15,tongue)
    art.shapes(16,poly(19,92,41,64,44,65,71,51,72,54,98,26,113,21,95,37,103,39,116,39,98,54,
                        115,49,158,42,178,35,163,46,121,53,94,65,99,59,55,72),
               poly(170,46,199,19,211,14,240,14,213,18,189,29))
    art.shapes(17,poly(37,76,59,60,72,58,100,42,82,58,87,53,68,66))
    ice=Stamp(2)
    ice.plate(poly(6,212,33,161,18,167,29,143,10,103,79,53,57,76,
                 134,41,111,69,200,31,174,53,287,10,251,43,369,6,
                 356,27,428,13,415,48,440,26,416,111,427,94,390,163,
                 357,196,291,210,309,191,180,215,189,193,95,216,110,192,65,202,89,182))
    ice.shapes(13,poly(15,205,58,156,44,189,103,163,66,190),poly(108,208,193,151,159,193),
               poly(198,201,324,163,266,188),poly(253,53,356,13,310,48,319,34),
               poly(19,107,98,59,45,101,79,86))
    ice.shapes(12,poly(7,208,74,187,33,204),poly(104,209,157,186,122,207),
               poly(309,183,388,165,343,191),poly(211,46,272,20,241,43))
    ice.bolt(108,2,.88)
    meal=Stamp(3)
    meal.plate(poly(13,177,46,128,17,135,32,115,5,110,28,85,22,86,64,53,140,10,
                    108,46,273,16,237,39,335,21,327,31,502,2,458,40,522,15,494,67,
                    512,60,478,119,421,124,340,163,351,143,219,154,231,145,152,168,
                    170,149,63,179,79,157))
    meal.shapes(13,poly(24,167,68,120,40,162,114,130),poly(389,32,483,8,408,47),
                poly(91,165,200,127,172,148),poly(288,140,437,122,333,140))
    meal.shapes(12,poly(20,105,124,27,90,58),poly(154,50,255,24,219,39),poly(376,120,485,82,457,105))
    meal.stripes(259,160,74,3)
    ko=Stamp(4)
    ko.plate(poly(38,221,89,179,42,187,136,111,99,114,257,61,231,84,434,9,396,45,
                  513,25,470,58,612,32,571,80,791,56,765,92,852,87,808,141,
                  850,138,787,210,649,229,689,208,627,232,433,213,371,222,331,213,
                  325,229,287,206,205,223,235,199,132,217,151,196),1.36)
    ko.shapes(13,poly(53,209,184,122,130,171,203,149,122,191),
              poly(327,201,524,117,451,201),poly(561,155,773,68,710,164,844,105,795,152,738,180))
    ko.shapes(12,poly(76,187,163,128,128,155),poly(677,76,784,61,759,76),poly(647,218,779,154,729,199))
    ko.bolt(48,122,.91);ko.bolt(749,67,.84)
    ko.stripes(750,209,68,2)
    return [art,ice,meal,ko]

def impact_numbers():
    # Original lettering on a 100 point grid. Cut the outside of each turn
    # like a fist-shaped slab; leave counters big enough for phone screens.
    return {
        '0':[poly(2,23,26,4,81,1,98,19,95,47,89,53,95,51,93,77,71,98,14,101,0,82),
             poly(34,30,44,24,66,23,63,70,54,77,30,78)],
        '1':[poly(1,23,43,5,85,0,77,70,97,68,95,93,4,102,7,79,38,75,43,35,4,47,17,32)],
        '2':[poly(1,37,6,18,30,2,84,1,99,19,94,48,38,76,99,68,86,80,91,79,
                  88,95,-2,102,2,67,63,36,65,22,40,24,33,33)],
        '3':[poly(-3,8,85,0,98,17,94,37,73,48,96,55,91,81,69,98,8,102,-2,78,
                  52,75,62,68,62,60,21,63,33,42,61,37,67,24,6,31,17,20)],
        '4':[poly(44,3,9,45,1,44,0,76,53,73,50,102,84,94,85,70,98,69,101,45,
                  88,47,92,-2),poly(32,51,60,19,56,50)],
        '5':[poly(10,7,103,-1,88,13,95,12,91,26,41,29,37,41,80,35,98,50,93,78,
                  70,98,11,102,-3,79,55,74,63,68,63,59,0,66)],
        '6':[poly(1,25,27,5,84,-1,99,20,43,27,34,33,33,43,78,35,97,49,93,80,71,98,
                  17,102,0,84,2,58,12,49,1,52),poly(32,63,65,58,62,74,53,79,30,80)],
        '7':[poly(-4,8,101,-1,97,23,48,93,7,104,26,74,19,77,59,26,21,31,3,47)],
        '8':[poly(5,19,26,4,80,0,98,15,95,37,78,48,97,57,93,82,73,98,15,102,
                  -2,87,1,62,19,51,3,41),poly(36,25,65,22,63,38,34,41),
             poly(32,62,65,58,62,76,30,79)],
        '9':[poly(5,23,28,5,84,0,99,18,96,43,87,48,96,47,90,81,69,98,11,102,
                  -2,81,51,75,60,68,61,58,17,65,1,51),poly(36,30,44,25,67,23,65,40,34,44)],
        '−':[poly(-4,45,105,32,91,47,98,45,84,61,1,69,12,56)]
    }

def impact_flash():
    # Small torn slashes framing the amount, not a full speech balloon.
    stamp=Stamp(8)
    front=poly(-26,91,7,60,-14,61,16,40,6,31,46,34,79,15,72,28,
               127,-5,102,32,124,25,106,50,117,51,80,76,101,74,60,95,23,87,-1,107,10,81)
    stamp.layer(8,offset([wind(ring(front))],3))
    stamp.shapes(11,front)
    stamp.shapes(12,poly(-21,88,22,50,0,59,23,41,60,42),poly(83,30,118,4,97,37),
                 poly(108,56,68,86,95,60))
    stamp.shapes(16,poly(-10,51,18,16,11,37),poly(106,57,138,41,115,64),
                 poly(-6,97,21,76,9,93))
    stamp.shapes(17,poly(114,31,122,13,127,24,142,17,130,31,130,39,124,32))
    return stamp

def supporting(lines):
    # Pull only the exposed corners, not the counters. A tight wedge on
    # the right side of a horizontal bar and a cut tail on downstrokes.
    glyph=[]
    for line in lines:
        outer=pc.Orientation(line)
        contour=[]
        for i,(x,y) in enumerate(line):
            a,b=line[i-1];u,v=line[(i+1)%len(line)]
            X=x*.1
            Y=y*.1+50
            if outer:
                turn=(x-a)*(v-y)-(y-b)*(u-x)
                if turn>4700:
                    if x-a>82 and abs(y-b)<14 and v-y>42:
                        X+=3+max(0,X-70)*.16;Y-=3.1
                    if y-b>105 and x-u>64:
                        Y+=3.6+.08*max(0,Y-58)
                    if a-x>85 and abs(y-b)<25 and y-v>51:
                        X-=1.65;Y+=2.9
                if X<22 and Y>77:X-=.32*(22-X);Y+=.28*(Y-77)
                if X>83 and Y<27:X+=.43*(X-83);Y-=.28*(27-Y)
            contour.append((X,Y))
        glyph.append(ring(contour))
    return offset(operate(glyph),-.27)

def load_type():
    raw=(ROOT/'mini'/'Type.bin').read_bytes()
    assert raw[:4]==b'GEO1'
    glyphs={};pos=4
    while pos<len(raw):
        code,advance,n,r,m=struct.unpack_from('<5H',raw,pos);pos+=10
        points=list(struct.iter_unpack('<hh',raw[pos:pos+n*4]));pos+=n*4
        first=0;lines=[]
        for (end,) in struct.iter_unpack('<H',raw[pos:pos+r*2]):
            lines.append(points[first:end]);first=end
        pos+=r*2+m*(1 if n<=256 else 2)
        glyphs[chr(code)]=lines
    return glyphs

def build():
    art=backdrops()
    for i,(front,holes) in enumerate(knockout()):
        chunk=Stamp(5+i)
        chunk.metal([wind(ring(front))]+[wind(ring(p),False) for p in holes],1.35 if i<2 else .87)
        if i==0:
            chunk.shapes(5,poly(125,230,220,120,192,163),
                         poly(257,128,426,36,384,68),poly(174,68,282,28,254,49),
                         poly(304,130,417,191,363,165))
            chunk.shapes(4,poly(256,139,306,176,315,198),poly(187,198,202,190,130,232))
        if i==1:
            chunk.shapes(5,poly(484,123,550,63,626,42,557,74),
                         poly(658,74,673,64,698,71,680,83),poly(536,206,629,163,583,192))
        if i==2:chunk.shapes(17,poly(-17,-3,-10,-12,2,-15,11,-13,-7,-9))
        art.append(chunk)
    art.append(impact_flash())
    digits=impact_numbers()
    master=letters()
    chars=('赤焰幻影拳苍岚无影腿翠旋破风拳烈焰崩拳苍风回旋踢翠叶旋风爆炎寸劲迅雷穿心翠岚回旋'
           '辣椒胡萝卜牛肉白菜玉米土豆金色松茸出锅啦！掉出来了，快抢！'
           '精准格挡闪避防御弹反处决破防反击护盾碎裂蒸汽救场闪取消气力不足陪练归位连击蓄力重拳'
           '下锅开锅时间到胜利平局惜败第局0123456789−')
    types=load_type()
    for ch in sorted(set(chars)):
        stamp=Stamp(ord(ch))
        if ch in digits:p=[wind(ring(line),i==0) for i,line in enumerate(digits[ch])]
        elif ch=='，':p=[ring(poly(45,66,69,62,56,90,28,105,41,86))]
        elif ch in master:p=operate([wind(ring(line)) for line in master[ch]])
        else:p=supporting(types[ch])
        stamp.metal(p,1.21 if ch in digits else 1)
        assert len(stamp.parts)==5,ch
        art.append(stamp)
    blob=b'SPL1'+b''.join(m.bytes() for m in art)
    dest=ROOT/'mini'/'Strike.bin'
    if '--verify' in sys.argv:assert dest.read_bytes()==blob,'Strike.bin stale'
    else:dest.write_bytes(blob)
    print(dest.name,len(art),'dies',len(blob),'bytes')

if __name__=='__main__':build()
