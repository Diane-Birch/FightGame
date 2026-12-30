"""Victory stage: a linked cast of folded foil, cut tails and helical streamers.
Blender 5.3.1. Run with no arguments to build, or -- --verify / --export
with models/Jubilee.blend open to inspect/export the edited camera meshes.
"""
import sys
from math import cos, sin
from pathlib import Path
from random import Random

sys.path.insert(0,str(Path(__file__).resolve().parent))
from studio_mesh import V, GOLD, FOIL, CURL, frame, reset, save, group, mesh, put, sealed, export

def fold(name,n,w,curve,slit=False):
    # The bright rolled edges are actual bevels. The back uses a different
    # cross section so a turning streamer alternates between satin and foil.
    section=[(-.50,0,'5a3947'),(-.46,.52,'fff4ce'),(-.33,.56,'ffffff'),
             (.24,.47,'f8eddf'),(.42,.51,'eabbb3'),(.49,.33,'fff5dc'),
             (.50,-.24,'633d48'),(.43,-.48,'bfa0af'),(.09,-.56,'cfb7c5'),
             (-.42,-.40,'f5e2da'),(-.50,-.28,'775069')]
    vs=[];colors=[];fs=[];m=len(section)
    def centre(t):return V(curve(t)[0])
    for j in range(n+1):
        t=j/n
        mid,a=curve(t)
        tangent=(centre(t+.0001)-centre(t-.0001)).normalized()
        across=V((cos(a),0,sin(a)))
        normal=across.cross(tangent).normalized()
        across=tangent.cross(normal)
        for i,(x,z,c) in enumerate(section):
            notch=(1-abs(x)*2)*w*.54 if slit else x*w*.28
            cut=(1 if j==0 else -1 if j==n else 0)*notch
            vs.append(V(mid)+across*(w*x)+normal*z+tangent*cut)
            colors.append(c)
            if j>0:
                l=(j-1)*m+i;r=(j-1)*m+(i+1)%m
                fs.append((l,l+m,r+m,r))
    fs.extend([tuple(range(m)),tuple(range(n*m,(n+1)*m))[::-1]])
    foil=mesh(name,vs,fs,colors)
    assert sealed(foil)
    return foil

def build():
    reset()
    frame(1440,720,'Jubilee')
    trims=[
        fold('Gilt • confetto',5,9,lambda t:((1.8*sin(3*t),20*t-10,2.1*sin(4*t)),1.38*t-.5)),
        fold('Silk • crimp',8,8,lambda t:((4*sin(5*t),27*t-13.5,3*cos(5*t)),1.9*t-.61),True),
        fold('Satin • forked pennant',15,9,lambda t:((7*sin(t*6-.7),44*t-22,5*cos(t*6)),3.85*t-.6),True),
        fold('Tinsel • double helix',37,7,lambda t:((7.8*sin(11*t),55*t-28,7*cos(11*t)),1.57-11*t)),
        fold('Tinsel • barrel curl',24,10,lambda t:((9.5*cos(7.2*t),44*t-22,9*sin(7.2*t)),7.2*t),True)
    ]
    palette=['ffbd22','ff3821','44f0d9','ffce3c','f92331','ffe286','08cbd6']
    rng=Random(8524)
    for name,rig,count in [('Foil',FOIL,53),('Curl',CURL,28)]:
        with group(name,asset=(name,0,0,1440,720)):
            for i in range(count):
                # The near pieces graze the edges of the plaque without
                # crossing the face. Keep the distant layer behind both.
                if rig==FOIL:
                    x=(i*547+36)%1440
                    motif=[0,1,2,1,0,3,1,4,0][i%9]
                    size=rng.uniform(.67,1.03)
                elif i<21:
                    a,b=[(21,158),(595,711),(1343,1429)][i%3]
                    x=rng.uniform(a,b)
                    motif=[4,2,1,0,3,4,2,3,0,1,2][i%11]
                    size=rng.uniform(.96,1.28)
                else:
                    x=rng.uniform(756,807) if i%2 else rng.uniform(1261,1314)
                    motif=[2,4,1,0,3,1,0][i-21]
                    size=rng.uniform(.84,1.04)
                y=(i*317+(46 if rig==FOIL else 174))%796-40
                with group(None,x,y,0,size,turn=rng.uniform(-52,52),
                           pitch=rng.uniform(-22,22),motion=(rig,0,0)):
                    put(trims[motif],palette[(i*2+rig)%len(palette)],GOLD)
    save('Jubilee','Jubilee')

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if not args:build()
export('Jubilee','--verify' in args)
