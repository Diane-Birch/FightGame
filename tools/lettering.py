"""Triangulate the characters used by the game (offline; no canvas fonts).
See docs/modeling.md for the pinned OFL source and optional build dependencies.
"""
import sys,struct
from pathlib import Path
root=Path(__file__).resolve().parents[1]
work=root/'work'/'sculpt'
sys.path.insert(0,str(work/'python'))
import mapbox_earcut as earcut
import numpy as np
import pyclipper
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

class Outlines(BasePen):
    def __init__(self,gs):
        super().__init__(gs);self.lines=[]
    def _moveTo(self,p):
        self.p=[p]
    def _lineTo(self,p):
        self.p.append(p)
    def _closePath(self):
        line=[]
        for x,y in self.p:
            v=(round(x),round(380-y))
            if not line or line[-1]!=v:line.append(v)
        if line[0]==line[-1]:line.pop()
        if len(line)>2 and abs(area(line))>0:
            self.lines.append(line)
    def _curveToOne(self,p1,p2,p3):
        a=self.p[-1]
        n=steps(a,p1,p2,p3)
        for j in range(1,n+1):
            t=j/n
            self.p.append(tuple(u*(1-t)**3+3*v*t*(1-t)**2+3*w*t*t*(1-t)+q*t**3
                                for u,v,w,q in zip(a,p1,p2,p3)))
    def _qCurveToOne(self,p,b):
        a=self.p[-1];n=steps(a,p,b)
        for j in range(1,n+1):
            t=j/n
            self.p.append(tuple(u*(1-t)**2+2*v*t*(1-t)+w*t*t for u,v,w in zip(a,p,b)))

def steps(a,b,c,*rest):
    bend=max(abs(i-2*j+k) for i,j,k in zip(a,b,c))
    if rest:bend=max(bend,max(abs(i-2*j+k) for i,j,k in zip(b,c,rest[0])))*2
    return min(11,1+int((bend/11)**.5))

def area(p):
    return sum(p[i-1][0]*y-p[i-1][1]*x for i,(x,y) in enumerate(p))

def triangles(lines):
    # Noto Sans SC stores individual, overlapping strokes (even for 下).
    # Union by nonzero winding before triangulation. An overlapping stroke
    # is not a counter; a counter containing an island needs its own mesh.
    vertices=[];index=[];ends=[]
    if not lines:return vertices,ends,index
    paths=pyclipper.Pyclipper()
    paths.AddPaths(lines,pyclipper.PT_SUBJECT,True)
    paths.StrictlySimple=True
    tree=paths.Execute2(pyclipper.CT_UNION,pyclipper.PFT_NONZERO)
    def add(poly):
        contours=[poly.Contour]+[q.Contour for q in poly.Childs]
        assert area(contours[0])>0 and all(area(p)<0 for p in contours[1:])
        v=[xy for p in contours for xy in p];ranges=np.cumsum([len(q) for q in contours],dtype='uint32')
        tris=earcut.triangulate_int32(np.array(v,'int32'),ranges)
        index.extend(int(i)+len(vertices) for i in tris)
        ends.extend(int(l)+len(vertices) for l in ranges)
        vertices.extend(v)
        for hole in poly.Childs:
            for island in hole.Childs:add(island)
    for outer in tree.Childs:add(outer)
    return vertices,ends,index

def alphabet():
    chars=set(chr(i) for i in range(32,127))
    for f in (root/'mini').glob('*.js'):
        if f.name in ['studio.js','vector.js','sound.js']:continue
        chars.update(c for c in f.read_text('utf8') if ord(c)>126 and c!='\ufeff')
    chars.update(c for c in (root/'server'/'league.js').read_text('utf8') if ord(c)>126)
    return chars

def encode(ch,width,lines):
    v,ends,index=triangles(lines)
    out=bytearray(struct.pack('<5H',ord(ch),width,len(v),len(ends),len(index)))
    for x,y in v:out.extend(struct.pack('<hh',x,y))
    for e in ends:out.extend(struct.pack('<H',e))
    out.extend(struct.pack('<'+('B' if len(v)<257 else 'H')*len(index),*index))
    return out

def build():
    base=work/'node_modules'/'@fontsource'/'noto-sans-sc'
    glyphs={'Ⅱ':encode('Ⅱ',825,[[(200,-330),(350,-330),(350,330),(200,330)],
                                 [(475,-330),(625,-330),(625,330),(475,330)]])}
    arrow=[(70,-185),(704,-185),(596,-293),(668,-365),(900,-135),(668,95),(596,23),(704,-85),(70,-85)]
    glyphs['⇄']=encode('⇄',970,[arrow,[(970-x,-y) for x,y in arrow]])
    glyphs['✓']=encode('✓',900,[[(60,40),(150,-50),(340,140),(760,-340),(850,-260),(345,325)]])
    glyphs['−']=encode('−',800,[[(90,-43),(710,-43),(710,43),(90,43)]])
    chars=alphabet()
    for p in sorted((base/'files').glob('*-700-normal.woff2')):
        if p.name.endswith('chinese-simplified-700-normal.woff2'):continue
        font=TTFont(p,lazy=True)
        cmap=font.getBestCmap()
        need=[c for c in chars if c not in glyphs and ord(c) in cmap]
        if not need:continue
        assert font['head'].unitsPerEm==1000
        gs=font.getGlyphSet()
        for ch in need:
            glyph=gs[cmap[ord(ch)]]
            pen=Outlines(gs);glyph.draw(pen)
            glyphs[ch]=encode(ch,glyph.width,pen.lines)
    assert not chars-glyphs.keys(),chars-glyphs.keys()
    data=b'GEO1'+b''.join(glyphs[c] for c in sorted(glyphs))
    print(len(glyphs),'glyphs',len(data),'bytes')
    for name,raw in [('Type.bin',data),('OFL.txt',(base/'LICENSE').read_bytes())]:
        path=root/'mini'/name
        if '--verify' in sys.argv:assert path.read_bytes()==raw,name+' stale'
        else:path.write_bytes(raw)
if __name__=='__main__':build()
