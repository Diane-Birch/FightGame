"""Author Jade in Blender. Centimetres, screen Y down, +Z towards viewer."""
import json
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from studio_mesh import *

# Fitted to the cabinet slots. All three poses share this character's sculpt.
SLOTS=[(16,11,606,580),(15,599,594,618)]
PINE='043e40'
MINT='72fda7'
BRASS='ffbf38'
CREAM='fff0bc'
INK='281632'

def leaf(x,y,z,length,w,angle,col):
    with group(None,x,y,z,turn=angle):
        loft([(-length,.35,.25,0,0,'fffe97'),(-length*.68,w*.73,3,3,0,'d1ff98'),
              (-length*.35,w,5,5,0,'82db63'),(0,1,1,0,0,'4caa69')],col,SILK,12,'Bamboo leaf')
        tube([(0,-length*.82,5),(0,-length*.37,10),(0,0,1)],[.2,1.2,1],'fff99e',GOLD,5)

def crown():
    # Undulating, upturned lip with a depressed centre. Two lobes lift above
    # the eyes. Radial seams delineate the cracked islands of green cuticle.
    rows=[(-20,2,'407847'),(-23,30,'83bb56'),(-32,56,'a1df67'),(-36,76,'55b953'),
          (-33,95,'198f5e'),(-24,111,'057764'),(-15,120,'0e6854'),(-10,122,'40ae62'),
          (-6,121,'b6eb6d'),(-3,117,'ffffb8'),(-1,112,'ffe49d'),(2,95,'ffcb72'),
          (4,64,'ffe3a4'),(5,8,'c28a55')]
    def point(a,r,y):
        d=(r/120)**2
        w=1+d*(.049*sin(5*a+.4)+.024*cos(8*a))
        return (r*w*cos(a),y+d*(12*sin(3*a+.55)+5*sin(5*a)-5),.82*r*w*sin(a))
    loft([(y,r,r,0,0,col) for y,r,col in rows],'ffffff',RIND,72,'Ripple brim',
         lambda j,a,x,y,z:point(a,rows[j][1],y))
    for i in range(36):
        a=i*tau/36
        tube([point(a,r,y+.28) for y,r,_ in rows[10:13]]+[point(a,46,5)],
             [.3,1.7,2,.6],CREAM,MATTE,5,name='Gill')
    # Irregular polygon inlays following the actual curvature of the brim.
    for i in range(17):
        for j in range(3):
            a=(i+.47*(j%2))*tau/17
            rad=[50,82,105][j]+3*sin(i*4+j)
            width=[11,12,8][j]*(1+.24*cos(7*i+j))
            def island(k,angle,x,y,z):
                r=rad+width*x
                b=a+.147*z
                n=next(n for n,(_,rr,_) in enumerate(rows) if rr>=r)
                y0,r0,_=rows[n-1];y1,r1,_=rows[n]
                return point(b,r,y0+(r-r0)*(y1-y0)/(r1-r0)+y)
            loft([(-2,.63,.62),(-1.4,1,1),(2,.85,.84)],
                 ['bde772','8ad867','72d484','3bb373'][(i*7+j)%4],RIND,6,'Jade mosaic',island)
    # Continuous dark turned edge and a narrow warm reflection above it.
    for r,y,w,c in [(121,-6,1.24,'182332'),(118,-3,.73,'efbd4f')]:
        tube([point(j*tau/64,r,y) for j in range(64)],w,c,MATTE,5,loop=True,name='Undercut • Jade')
    # A spray of leaves, a little plum blossom, and a swinging pendant.
    leaf(-62,-35,37,68,14,-38,'b6ff73')
    leaf(-61,-36,39,57,11,-4,'77e897')
    leaf(-59,-33,43,51,12,-76,'87d456')
    for i in range(5):
        a=i*tau/5
        oval(-62+10*cos(a),-39+10*sin(a),60,9,6,4,'fff8d4',CERAMIC,10,i*72)
    oval(-62,-39,65,7,7,6,'ff9a18',GOLD,12)
    tube([(-99,-5,35),(-99,12,36),(-96,32,37)],1.4,BRASS,GOLD,6)
    for j in range(3):
        oval(-98,12+j*10,37,5,6,5,BRASS if j!=1 else '3bdba3',GOLD,10)
    oval(-97,45,37,6,13,6,'ff8220',SILK,10)

def coat():
    loft([(-166,28,27),(-153,49,46),(-139,57,54),(-113,58,55),
          (-89,51,49),(-56,45,44),(-32,40,38),(-20,25,25),(-19,1,1)],'fff2d0',MATTE,32,'Ivory stem')
    # A layered travelling mantle with a pointed scalloped hem and gold piping.
    for y,size in [(0,1),(-13,.91)]:
        with group(None,0,y,0,size,1,size):
            loft([(-94,46,44,0,0,'1ba684'),(-86,54,52,0,0,'07634e'),
                  (-62,66,60,0,0,'064844'),(-58,68,62,0,0,'009978'),
                  (-55,68,62,0,0,'ffed78'),(-53,68,62,0,0,'ffac24'),
                  (-52,60,55,0,0,'03323d'),(-61,38,38,0,0,'032941')],
                 'ffffff',VELVET,60,'Lotus mantle',
                 lambda j,a,x,y,z:(x,y+min(1,j*.5)*(8*cos(6*a)+4*cos(3*a)),z))
    for s in [-1,1]:
        oval(s*26,-88,45,34,11,12,'10b67d',SILK,16,-s*17,yaw=s*28)
    oval(0,-79,61,13,13,9,BRASS,GOLD,16)
    oval(0,-78,70,8,9,4,'ff8a16',GLAZE,12)
    oval(-2,-82,74,3,3,1,'fff9cb',GLAZE,8)
    tube([(-6,-74,73),(0,-73,74),(6,-74,73)],1.1,'923b15',MATTE,5)
    for s in [-1,1]:
        oval(s*37,-112,43,9,4.5,2,'ff9073',MATTE,12,yaw=s*38)
        for i in range(2):oval(s*(34+6*i),-113,46-4*i,1.3,1.5,1.4,'fff4c3',MATTE,8)
        tube([(s*12,-138,55),(s*24,-142,50),(s*38,-146,42)],[2.4,3,.5],PINE,MATTE,8)

def fist(side):
    # Segmented jade knuckles, amber seams and a broad fluted bronze cuff.
    oval(0,0,0,28,26,27,'035849',GLAZE,16)
    for i in range(3):
        oval((i-1)*15,-4,13,10.6,22-abs(i-1)*2,15,['0d9972','14ca8e','08a578'][i],DYE,12)
    oval(-side*21,9,10,12,15,13,'0a8d6d',DYE,12,-side*32)
    for i in range(3):
        for j in range(3):
            mark=[]
            for t in (0,.25,.5,.75,1):
                u=-6+2*j+4*t
                v=7+2*j-8*t
                z=13.3+15*sqrt(max(.02,1-(u/10.6)**2-(v/20)**2))
                mark.append(((i-1)*15+u,-4+v,z))
            tube(mark,[.1,.46,.6,.44,.1],INK,FLAT,4,name='Engraved jade')
    for z,r,c in [(-18,23,BRASS),(-25,21,PINE),(-30,21,'ffcf48')]:
        ring(0,0,z,r,r,4,c,GOLD,18,seg=6)
    for s in [-1,1]:
        oval(23*s,0,-21,5,10,9,'ffbc27',GOLD,10)
        oval(27*s,0,-21,3,6,6,MINT,GLAZE,10)

def boot(s):
    with group(None,0,0,0,yaw=s*23):
        loft([(-18,11,15),(-10,17,20),(5,21,27,4),(18,23,32,8),(23,22,31,8),
              (24,20,30,8)],PINE,VELVET,18,'Boot')
        oval(0,23,9,23,6,32,'e79b27',GOLD,16)
        ring(0,20,6,22,30,1.45,INK,MATTE,18,pitch=90,seg=5,name='Boot welt')
        ring(0,-6,0,18,22,3,'ffc62e',GOLD,18,pitch=90,seg=6)
        oval(0,3,27,7,11,6,'13c47f',SILK,10)

def sculpt(pose):
    # Store pivots separately from the art poses. No mesh is imported.
    @contextmanager
    def joint(part,loc,link='Torso',hidden=False,**kwargs):
        if pose and hidden:
            yield False
            return
        with group(part,*loc,**kwargs) as g:
            if not pose:
                g['joint']=part;g['link']=link;g['origin']=list(map(float,loc))
                g.hide_render=g.hide_viewport=hidden
            yield True
    win=pose==2
    with joint('Torso',(0,-56,0),''):
        with group(None,0,56,0):coat()
    with joint('Cap',(0,-161,0),turn=-8 if win else -4 if pose else 0,pitch=-4 if pose else 0):crown()
    with joint('Scarf',(0,-82,-39),turn=7 if pose else 0):
        for s in [-1,1]:
            leaf(s*17,0,-4,84,23,s*126,'089584')
            leaf(s*13,0,-3,62,16,s*163,'1bc986')
    with joint('Mouth',(0,-111,55)):
        tube([(-10,0,0),(-5,3,1),(1,3,1),(7,0,1),(12,-5,0)],
             [1.5,2.2,2.5,2,1],INK,MATTE,8)
        oval(6,3,1,2.7,3,2,'ffffff',CERAMIC,10)
    with joint('Eyes',(0,-125,50)):pass
    for s,key in [(1,'L'),(-1,'R')]:
        with joint('Lid'+key,(s*24,-125,50),'Eyes',motion=(EYE,0,0) if pose else None):
            with group(None,0,0,0,turn=-s*15,yaw=s*25):
                oval(0,0,0,8.5,11,4,INK,GLAZE,14)
                oval(0,3,3,6,6,2,'076659',GLAZE,12)
                oval(-2,-4,4,3,3,1.6,'ffffff',GLAZE,10)
                tube([(-s*8,-7,3),(0,-9,4),(s*14,-10,1)],[2.1,3.1,.5],INK,MATTE,7)
        pos=(s*52.4,-94,6.9)
        hand=(s*75.4,-104.5 if s>0 else -100.5,68.7 if s>0 else 61.2)
        if pose:
            hand=(s*79,-139 if win and s>0 else -72 if s<0 else -108,48 if s<0 else 63)
        with joint('Arm'+key,pos):
            tube([(0,0,0),((hand[0]-pos[0])*.72,(hand[1]-pos[1])*.45+8,19),
                  tuple(b-a for a,b in zip(pos,hand))],[14,13,11],CREAM,MATTE,12)
        with joint('Glove'+key,hand,'Arm'+key,turn=s*18 if pose else 0,yaw=s*23 if pose else 0):fist(s)
        with joint('Foot'+key,(s*34,-29-(20 if win and s<0 else 0),0),''):boot(s)
        with joint('Bruise'+key,(s*24,-125,49),hidden=True) as show:
            if show:oval(0,0,0,14,14,5,'76374b',MATTE,12,yaw=s*25)
        with joint('Cheek'+key,(s*34,-111,44),hidden=True) as show:
            if show:oval(0,0,0,13,9,8,'ff7959',MATTE,12)
    for part,loc in [('Loose',(0,0,0)),('Incisor',(3,-111,59)),('Grimace',(0,-108,55)),('Drip',(0,-118,56))]:
        with joint(part,loc,'' if part=='Loose' else 'Torso',True) as show:
            if not show:continue
            if part=='Grimace':oval(0,0,0,13,7,4,INK,MATTE,12)
            elif part=='Drip':oval(0,6,0,2,8,2,'e4371b',GLAZE,10)
            else:block(0,0,0,6,7,4,'ffffff',1,.5,CERAMIC)


def gale():
    # Three swept blades and three gold threads around the striking arm.
    frame(320,320,'Jade • Gale')
    with group('翠旋破风拳',160,160,0) as g:
        g['gale']=True
        for i in range(3):
            for edge in [False,True]:
                vs=[];fs=[];cols=[];lines=[]
                for j in range(33):
                    u=j/32;a=i*tau/3+4.6*u+(.48 if edge else 0)
                    r=25+49*sin(pi*u)**.72+12*(1-u)
                    z=43-196*u
                    w=.28+(4 if edge else 25)*sin(pi*u)**.83
                    row=[]
                    for dr,dz,col in [(0,-.50,'0d1930'),(.26,-.19,'03614c'),(.31,.14,'00d992'),
                                      (.04,.92,'f6ffb7'),(-.09,1.09,'152a29'),(-.36,.07,'21ce85')]:
                        if edge:col='fff492' if dz>0 else 'ee8821'
                        row.append(len(vs))
                        vs.append(((r+dr*w)*cos(a),-(r+dr*w)*sin(a),z+dz*w))
                        cols.append(col)
                    if lines:closed(fs,lines[-1],row,True)
                    lines.append(row)
                fs.extend([lines[0],lines[-1][::-1]])
                put(mesh('Tea whirlwind',vs,fs,cols),'ffffff',GLAZE)

def wind_mesh(verify):
    group=next(g for g in bpy.data.collections if g.get('gale'))
    raw=bytearray();tri=[]
    for ob in sorted(group.objects,key=lambda ob:ob.name):
        m=ob.data;offset=len(raw)//20
        mat=ob.matrix_basis;normals=mat.to_3x3().inverted().transposed()
        for v in m.vertices:
            xyz=mat @ v.co-V((1.6,-1.6,0))
            normal=(normals @ v.normal).normalized()
            rgb=m.color_attributes['Pigment'].data[v.index].color_srgb
            raw.extend(pack('<3f3b3B2x',*xyz,*(round(127*n) for n in normal),*(round(255*c) for c in rgb[:3])))
        for t in m.loop_triangles:tri.extend(offset+i for i in t.vertices)
    raw=pack('<4sII',b'GLF1',len(raw)//20,len(tri))+raw+pack('<%dH'%len(tri),*tri)
    path=ROOT/'mini/Gale.bin'
    if verify:assert path.read_bytes()==raw,'Gale.bin stale'
    else:path.write_bytes(raw)

def combat(verify):
    # Bake the neutral Blender collection into one coloured mesh per moving part.
    data=bytearray()
    nodes=[dict(name='Jade',children=[])]
    doc=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,
             meshes=[],accessors=[],bufferViews=[])
    def stream(rows,fmt,kind,code,**options):
        data.extend(bytes(-len(data)%4))
        offset=len(data)
        for row in rows:data.extend(pack('<'+fmt,*row))
        i=len(doc['accessors'])
        doc['bufferViews'].append(dict(buffer=0,byteOffset=offset,byteLength=len(data)-offset))
        doc['accessors'].append(dict(bufferView=i,componentType=code,count=len(rows),type=kind,**options))
        return i

    groups=sorted((g for g in bpy.data.collections if 'joint' in g),key=lambda g:g['joint'])
    ids={'':0};origins={'':V((0,0,0))}
    for g in groups:
        key=g['joint'];ids[key]=len(nodes)
        x,y,z=g['origin']
        origins[key]=V((x,-y,z))*.01
        nodes.append(dict(name='Jade_'+key,children=[]))
    for g in groups:
        key=g['joint'];parent=g['link']
        nodes[ids[parent]]['children'].append(ids[key])
        obj=nodes[ids[key]]
        obj['translation']=list(origins[key]-origins[parent])
        xyz=[];norm=[];rgba=[];tri=[]
        for o in sorted(g.objects,key=lambda ob:ob.name):
            m=o.data;mat=o.matrix_basis
            offset=len(xyz)
            normals=mat.to_3x3().inverted().transposed()
            pigments=m.color_attributes['Pigment'].data
            for v in m.vertices:
                xyz.append(tuple(mat @ v.co-V((1.6,-2.82,0))-origins[key]))
                norm.append(tuple((normals @ v.normal).normalized()))
                rgba.append(tuple(round(65535*a*b) for a,b in zip(pigments[v.index].color,o.color)))
            for t in m.loop_triangles:
                tri.extend((offset+i,) for i in t.vertices)
        if not xyz:continue
        p=stream(xyz,'3f','VEC3',5126,min=list(map(min,zip(*xyz))),max=list(map(max,zip(*xyz))))
        n=stream(norm,'3f','VEC3',5126)
        c=stream(rgba,'4H','VEC4',5123,normalized=True)
        idx=stream(tri,'H','SCALAR',5123)
        obj['children'].append(len(nodes))
        nodes.append(dict(name=obj['name']+' Matte',mesh=len(doc['meshes'])))
        doc['meshes'].append(dict(name=obj['name'],primitives=[dict(indices=idx,attributes=dict(POSITION=p,NORMAL=n,COLOR_0=c))]))
    data.extend(bytes(-len(data)%4))
    doc['buffers']=[dict(byteLength=len(data))]
    meta=json.dumps(doc,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    glb=pack('<4s4I',b'glTF',2,28+len(meta)+len(data),len(meta),0x4e4f534a)+meta+pack('<I4s',len(data),b'BIN\0')+data
    path=ROOT/'mini/Jade.glb'
    if verify:assert path.read_bytes()==glb,'Jade.glb stale'
    else:path.write_bytes(glb)

if __name__=='__main__':
    if not set(sys.argv)&{'--export','--verify'}:
        reset()
        frame(640,1280,'Jade')
        for i,(x,y,w,h) in enumerate(SLOTS):
            with group(['青头菌 • 出战','青头菌 • 胜利'][i],x+w*.49,y+h-14,0,2.06,
                       yaw=17 if not i else -12,asset=('Jade'+str(i),x,y,w,h)):
                sculpt(i+1)
        frame(320,320,'Jade • Combat')
        with group('青头菌 • 实战',160,282,0):sculpt(0)
        gale()
        save('Jade','Jade')
    verify='--verify' in sys.argv
    export('Jade',verify)
    combat(verify)
    wind_mesh(verify)
