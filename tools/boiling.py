"""A / Full rolling boil. Run with Blender 5.3 from the game directory.
blender -b models/Ringside.blend -P tools/boiling.py -- --build
blender -b models/BoilingPot.blend -P tools/boiling.py -- --verify
Without switches, rebake meshes and emitter settings from the edited scene.
"""
import bpy, math, struct, sys, random
from pathlib import Path
from math import pi, sin, cos, exp, sqrt
from mathutils import Vector,Matrix
base=Path(__file__).resolve().parents[1]
sc=bpy.context.scene
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
T=2*pi
rng=random.Random(3107)
rnd=rng.uniform
H=-.139
F=120
N=11
def rgb(h):
    return tuple((q/255/12.92 if q<11 else ((q/255+.055)/1.055)**2.4) for q in bytes.fromhex(h))+(1.,)
def folder(name):
    c=bpy.data.collections.new(name)
    sc.collection.children.link(c)
    return c
def obj(name,dat,coll):
    o=bpy.data.objects.new(name,dat);coll.objects.link(o);return o
def node(m,t,name,x,y):
    a=m.node_tree.nodes.new('ShaderNode'+t);a.label=a.name=name;a.location=(x,y);return a
def connect(m,a,b):m.node_tree.links.new(a,b)
def mat(name,c,rough,metal=.0,coat=.0,emit=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=rgb(c)
    bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    for k,v in [('Base Color',rgb(c)),('Roughness',rough),('Metallic',metal),('Coat Weight',coat),
                ('Coat Roughness',.095),('Emission Color',rgb(c)),('Emission Strength',emit)]:bs.inputs[k].default_value=v
    return m,bs
def ramp(m,name,colors,x,y):
    a=node(m,'ValToRGB',name,x,y);r=a.color_ramp
    r.elements.remove(r.elements[-1]);r.interpolation='EASE'
    for j,(p,c) in enumerate(colors):
        v=r.elements.new(p) if j else r.elements[0];v.position=p;v.color=rgb(c)
    return a
def broth():
    m,b=mat('01  •  Chili oil   /   辣油纹理','bc2105',.23,.09,.54,.085)
    a=node(m,'TexCoord','Pot space',-940,210)
    n=node(m,'TexNoise','Oil ribbons',-675,185);n.noise_dimensions='4D'
    for k,v in [('Scale',2.3),('Detail',4.),('Roughness',.54),('Distortion',1.58)]:n.inputs[k].default_value=v
    for f,w in [(1,.08),(61,.66),(121,.08)]:
        n.inputs['W'].default_value=w;n.inputs['W'].keyframe_insert('default_value',frame=f)
    r=ramp(m,'Paprika / sesame oil',[(.18,'490508'),(.35,'8d0904'),(.5,'a31400'),(.62,'ce2e00'),(.72,'ff7408'),(.87,'ffd83a')],-347,280)
    connect(m,a.outputs['Object'],n.inputs['Vector']);connect(m,n.outputs['Fac'],r.inputs['Fac'])
    for s in ['Base Color','Emission Color']:connect(m,r.outputs[0],b.inputs[s])
    bump=node(m,'Bump','Fine convection',-307,-89)
    bump.inputs['Strength'].default_value=.19;bump.inputs['Distance'].default_value=.055
    connect(m,n.outputs[0],bump.inputs['Height']);connect(m,bump.outputs[0],b.inputs['Normal'])
    return m
def amber(name,clear=False):
    m,b=mat(name,'ee5306',.133,.17,.62,.27)
    b.inputs['IOR'].default_value=1.39
    b.inputs['Transmission Weight'].default_value=.26 if not clear else .32
    b.inputs['Alpha'].default_value=.95 if not clear else .46
    n=node(m,'LayerWeight','Thin edge',-740,150)
    n.inputs['Blend'].default_value=.42
    g=ramp(m,'Backlit amber',[(0,'b22801'),(.18,'ef4701'),(.36,'ff7905'),(.56,'ffb014'),(.76,'ffca36'),(1,'fff3ab')],-405,170)
    connect(m,n.outputs['Facing'],g.inputs['Fac'])
    for s in ['Base Color','Emission Color']:connect(m,g.outputs[0],b.inputs[s])
    return m
def vapor():
    m,b=mat('08  •  Steam   /   蒸汽','fff1c6',.9,emit=.44)
    a=node(m,'Attribute','Vapour density',-565,96);a.attribute_name='Mist'
    d=node(m,'Math','Feathered',-308,65);d.operation='MULTIPLY';d.inputs[1].default_value=.47
    connect(m,a.outputs[2],d.inputs[0]);connect(m,d.outputs[0],b.inputs['Alpha'])
    return m
def geometry(k,label,verts,faces,material,mask=None):
    d=bpy.data.meshes.new(label)
    d.from_pydata(verts,[],faces);d.update();d.materials.append(material)
    for q in d.polygons:q.use_smooth=True
    tint=d.color_attributes.new(name='Viewport',domain='POINT',type='FLOAT_COLOR')
    tint.data.foreach_set('color',list(material.diffuse_color)*len(verts))
    if mask is not None:
        a=d.attributes.new('Mist','FLOAT','POINT');a.data.foreach_set('value',mask)
    d['brew_index']=k
    return d
def revolve(k,name,n,rows,material):
    v=[];f=[];prev=None
    for r,h in rows:
        now=len(v)
        for j in range(n):
            a=j*T/n
            # Hand-blown facets on large soup bells; not mathematically
            # perfect chrome spheres. Keep the base and the waterline fixed.
            glass=k in (1,2,6)
            wobble=(.036*cos(5*a+.67*h)+.027*sin(3*a))*r*r if glass else 0
            v.append((r*(1+wobble)*cos(a),r*(1-wobble)*sin(a),h*(1+.31*wobble)))
        if prev is not None:
            for j in range(n):
                l=(j+1)%n;f.append((prev+j,prev+l,now+l,now+j))
        prev=now
    return geometry(k,name,v,f,material)
def cap(k,name,n,steps,m,bottom=-.12,top=pi/2):
    return revolve(k,name,n,[(cos(a),sin(a)) for a in [bottom+(top-bottom)*j/steps for j in range(steps+1)]],m)
def sheet(m):
    n=224;v=[];f=[]
    for j in range(11):
        r=5.213-j*.0999
        for i in range(n):
            a=T*i/n;x=r*cos(a);y=r*sin(a)
            z=H+.016*sin(12*x+2.6*y)*cos(9*y)+.013*sin(6*y-5*x)+.018*(abs(j-5)/5)**5
            v.append((x,y,z))
            if j:
                p=(j-1)*n+i;q=(j-1)*n+(i+1)%n
                f.append((p,q,q+n,p+n))
    return geometry(0,'Rolling broth • 红油汤面',v,f,m)
def mist(m):
    v=[];f=[];w=[]
    for j in range(19):
        t=j/18
        for i in range(7):
            x=i/3-1;v.append((.232*sin(8*t-1.7)*t+x*(.16+.37*t),.11*sin(t*7),t))
            w.append(max(0,1-x*x)**2*sin(pi*t)**.68*(1-t*.7))
            if i and j:
                k=len(v)-1;f.append((k-8,k-7,k,k-1))
    return geometry(5,'Curl • 水汽薄纱',v,f,m,w)
def edge_height(a):
    # Seven swept points, a short rest and a second knife-like spur.
    turn=a*7+.68*sin(3*a)
    return .334+.667*(.5+.5*cos(turn))**5+.109*sin(4*a)+.059*cos(9*a)+.113*sin(a)+.13*(.5+.5*cos(turn-1.45))**12
def lip(a):
    return .25*edge_height(a)+.069*sin(6*a+2)
def crown(m):
    n=128;v=[];f=[]
    for j in range(12):
        t=(1-cos(pi*j/11))/2
        for i in range(n):
            a=i*T/n
            h=edge_height(a)
            r=1.02-.38*sin(pi*t**.7)+t*t*lip(a)+.063*cos(4*a)*(1-t)
            v.append((r*cos(a)+.12*t*t,r*sin(a),h*t-.053))
            if j:
                p=(j-1)*n+i;q=(j-1)*n+(i+1)%n;f.append((p,q,q+n,p+n))
    return geometry(7,'Crown • 七瓣水花',v,f,m)
def ripple(m):
    return revolve(4,'Ripples • 破泡涟漪',24,[(1,.0),(.988,.038),(.946,.041),(.922,.0)],m)
def rim(m):
    # Gold beads linking the tips of the splash.
    n=128;v=[];f=[]
    for i in range(n):
        a=i*T/n
        h=edge_height(a)
        r=1.02+lip(a)
        for j in range(6):
            b=j*T/6;th=.014+.049*h**3
            v.append(((r+th*cos(b))*cos(a)+.12,(r+th*cos(b))*sin(a),h-.053+th*sin(b)))
            p=i*6+j;q=i*6+(j+1)%6;f.append((p,(p+6)%(n*6),(q+6)%(n*6),q))
    # Rounded knobs at the tips, plus narrow liquid bridges on the trailing side.
    for j in range(7):
        a=max([j*T/7+(k-30)*.009 for k in range(61)],key=edge_height)
        h=edge_height(a);radius=1.02+lip(a);rad=.029+.032*h
        for l in range(7):
            v0=len(v);lat=pi*(l/6-.5)
            for i in range(10):
                t=T*i/10
                v.append((radius*cos(a)+.12+rad*cos(lat)*cos(t),radius*sin(a)+rad*cos(lat)*sin(t),h-.053+rad*1.56*sin(lat)))
                if l:
                    p=v0+i;z=v0+(i+1)%10;f.append((p-10,z-10,z,p))
    return geometry(10,'Liquid rim • 水花金边',v,f,m)
def templates():
    oil=broth();gem=amber('02  •  Amber bubbles   /   琥珀汤泡')
    tiny=mat('03  •  Oil beads   /   金油珠','ff8008',.19,.19,.37,.19)[0]
    pearl=mat('04  •  Froth   /   碎沫','ffbd38',.24,.17,.44,.22)[0]
    capmat=amber('06  •  Membrane   /   薄泡膜',True)
    wave=amber('07  •  Red splash   /   涌起的红汤');next(n for n in wave.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Alpha'].default_value=.82
    return [sheet(oil),cap(1,'Bell • 大泡',16,7,gem),cap(2,'Pearl • 小泡',10,4,gem),
        cap(3,'Foam • 泡沫',6,3,pearl,-.5),ripple(tiny),mist(vapor()),
        cap(6,'Pocket • 食材泡',40,14,capmat),crown(wave),cap(8,'Droplet • 飞沫',9,6,tiny,-pi/2),
        cap(9,'Simmer • 跳珠',7,5,tiny,-pi/2),rim(pearl)]
def key(o,f,loc=None,scale=None,rot=None):
    for a,val in (('location',loc),('scale',scale),('rotation_euler',rot)):
        if val is None:continue
        setattr(o,a,val);o.keyframe_insert(a,frame=f)
def setup_steam(o,k,x,y,r,ph,cycles,h):
    # Phase offsets are authored in Blender, then evaluated at game time on the GPU.
    if not k:return
    n=cycles*(13 if k in [1,2,4,9] else 8)
    for j in range(n+1):
        u=j/n;t=(u*cycles+ph)%1
        z=H-.004;dx=dy=0
        if k in [1,2]:
            b=max(.001,min(1,t*3.2,(1-t)*10))
            q=r*(.59+.41*sin(t*1.85))*sqrt(b)
            s=(q,q,q*h*(.45+.58*sin(t*1.81))*b)
        elif k==3:
            q=r*(.79+.21*sin(t*T))
            s=(q,q,q*.94);z+=.019+.009*sin(t*T)
        elif k==4:
            q=r*(.57+.84*t)
            s=(q,q,r*(1-t));z+=.017-.055*t*t
        elif k==9:
            b=min(1,t*9,(1-t)*6);q=r*max(.001,b)
            s=(q,q,q*1.25);z+=h*4*t*(1-t)-.025
            dx=.11*sin(37*ph)*(t-.5);dy=.11*cos(37*ph)*(t-.5)
        else:
            dx=.16*sin(t*T+ph*3)
            s=(r*(.64+.27*cos(t*T)),r,h*(.85+.2*sin(t*T)));z+=.05
        # The pressure pocket displaces the surrounding simmer briefly.
        if k in [1,2,9]:
            d=math.hypot(x+2.232,y+4.16)
            ease=max(0,min(1,(.77-d)/.34))*max(0,min(1,(u*F-31)/10,(75-u*F)/13))
            s=tuple(v*(1-.96*ease) for v in s)
            z-=.062*ease
        key(o,1+u*F,(x+dx,y+dy,z),s)
def rolling(meshes):
    coll=[folder('A1 • Chili oil  红油'),folder('A2 • Rolling boil  大小汤泡'),folder('A3 • Froth  贴水金沫'),
          folder('A4 • Steam  水蒸气'),folder('A5 • Drizzle  飞溅油珠')]
    def add(k,x=0,y=0,r=1,ph=0,cycles=1,h=1):
        g=0 if k==0 else 1 if k in [1,2] else 3 if k==5 else 4 if k==9 else 2
        o=obj(meshes[k].name,meshes[k],coll[g])
        o['emit']=[float(a) for a in (x,-y,r,ph,cycles,h)]
        if k==5:o.visible_shadow=False
        setup_steam(o,k,x,y,r,ph,cycles,h)
        return o
    add(0)
    centers=[]
    for i in range(53):
        a=T*(i+rnd(-.19,.19))/53
        rad=4.72+rnd(-.18,.18);r=min(rnd(.156,.322),5.15-rad,rad-4.28)
        x=rad*cos(a);y=rad*sin(a);ph=rng.random();cycles=rng.choice([3,4,4,5])
        h=rnd(.73,1.12);add(1,x,y,r,ph,cycles,h)
        centers.append((x,y,r))
        if i%2==0:add(4,x,y,r+.048,(ph+.078)%1,cycles)
        if i%3==0:add(9,x,y,rnd(.028,.058),ph,cycles,rnd(.26,.5))
        if i%5==1:add(5,x,y,rnd(.58,.85),ph,2,rnd(1.28,2.19))
    for i in range(132):
        for _ in range(22):
            a=rng.random()*T;rad=rnd(4.37,5.08);r=rnd(.057,.148)
            x=rad*cos(a);y=rad*sin(a)
            if all((x-u)**2+(y-v)**2>(.93*w+.72*r)**2 for u,v,w in centers):break
        else:continue
        add(2,x,y,r,rng.random(),rng.choice([4,5,6,7]),rnd(.79,1.2))
        centers.append((x,y,r))
    for i in range(86):
        a=rng.random()*T;rad=rnd(4.34,5.105)
        for j in range(5):
            t=a+.012*j;q=rad+rnd(-.052,.052)
            add(3,q*cos(t),q*sin(t),rnd(.015,.042),rng.random(),rng.choice([4,5,6]))
    for i,(x,y,r) in enumerate(centers[:53]):
        for j in range(6):
            a=2.4*i+j*.21;th=r*(.81+.17*sin(7*j))
            add(3,x+cos(a)*th,y+sin(a)*th,.013+.012*(j%3),rng.random(),5)
    print('Bubbles',len(centers))
def append_model(name,part,coll):
    with bpy.data.libraries.load(str(base/'models'/(name+'.blend')),relative=True) as (d,l):
        assert part in d.objects,part
        l.objects=[part]
    o=l.objects[0];coll.objects.link(o);return o
def burst(meshes):
    g=folder('A6 • Bubble launch   食材出锅')
    root=obj('Burst • 涌泡点',None,g)
    sx=-2.232;sy=-4.16
    root.location=(sx,sy,H)
    shell=obj('Inflate • 包裹辣椒',meshes[6],g);shell.parent=root
    shell.visible_shadow=False
    for f,r,h in [(1,0,0),(35,0,0),(42,.31,.22),(48,.54,.63),(50,.56,.71),(52,.56,.26),(54,.3,.025),(55,0,0),(121,0,0)]:
        key(shell,f,scale=(r,r,h))
    for k in (7,10):
        o=obj(meshes[k].name,meshes[k],g);o.parent=root
        for f,r,h in [(1,0,0),(49,0,0),(51,.38,.35),(54,.54,.69),(56,.61,.57),(60,.73,.24),(63,.65,.025),(64,0,0),(121,0,0)]:
            key(o,f,scale=(r,r,h))
    for i in range(20):
        o=obj('Spill • 飞沫',meshes[8],g);o.parent=root
        a=i*2.4;r=rnd(.56,1.26);h=rnd(.39,1.02);size=rnd(.018,.052)
        o['spray']=[a,r,h,size]
        for j in range(10):
            t=j/9;rr=.21+t*r;q=size*min(1,t*6,(1-t)*5)
            key(o,49+t*16,(cos(a)*rr+.16*t,sin(a)*rr+.17*t,h*4*t*(1-t)+.23*(1-t)),(q,q,q*(1.23+.81*(1-t))),(t*.53,-.75*sin(a),a))
    o=append_model('Feast','Chilli',g)
    o.name='Chilli • 破泡与落地';next(n for n in o.data.materials[0].node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Coat Weight'].default_value=.57
    for f in [1,34,38,43,48,49,50,*range(51,69),70,72,74,76,80,95,106,109,112,121]:
        u=min(1,max(0,(f-50)/16));q=min(1,max(0,(f-36)/11))
        x=sx+u*2.5;y=sy+u*2.44
        z=H-.16+.475*q if f<=50 else .176+u*.279+4*u*(1-u)*1.31
        if f>=66:z=.455+(.254*sin(pi*(f-66)/6) if f<=72 else .105*sin(pi*(f-72)/4) if f<=76 else 0)
        size=(.411+.30*u)*q*min(1,max(0,(112-f)/6))
        key(o,f,(x,y,z),(size,)*3,(.12+.24*sin(2*pi*u),-.29+.21*sin(T*u),-.08+.54*sin(pi*u)))
    for f,label in [(1,'01  满锅翻滚'),(42,'02  汤泡鼓起'),(49,'03  食材浮现'),(54,'04  破泡飞溅'),(66,'05  落地'),(76,'06  拾取')]:
        sc.timeline_markers.new(label,frame=f)
def art():
    # Display the existing game assets, including the real twenty-sector stance rings.
    g=folder('A7 • Inlaid energy   能量环')
    obj1=append_model('ChargeRing','Enamel',g)
    obj1.name='Gold tiles • 红方'
    ring,bs=mat('Ring • 漆红与鎏金','be141b',.26,.36,.19)
    a=node(ring,'Attribute','Angle',-877,120);a.attribute_name='Sweep'
    u=node(ring,'Math','Mirror',-670,120);u.operation='ABSOLUTE'
    t=node(ring,'Math','Distance',-493,120);t.operation='MULTIPLY';t.inputs[1].default_value=.1
    color=ramp(ring,'Heat',[(0,'fffbc4'),(.15,'ffea44'),(.44,'ff9406'),(.45,'b00915'),(1,'99070e')],-297,180)
    connect(ring,a.outputs[2],u.inputs[0]);connect(ring,u.outputs[0],t.inputs[0]);connect(ring,t.outputs[0],color.inputs[0])
    for s in ['Base Color','Emission Color']:connect(ring,color.outputs[0],bs.inputs[s])
    bs.inputs['Emission Strength'].default_value=.21;obj1.data.materials[0]=ring
    for i,name in enumerate(['Bolete','Morel']):
        sign=1 if not i else -1
        f=bpy.data.objects[name]
        f.location=(-1.64*sign,.21,.01);f.rotation_euler.z=sign*.94;f.scale=(.92,)*3
        o=obj1 if not i else obj('Gold tiles • 青方',obj1.data,g)
        o.location=(f.location.x,f.location.y,.014);o.rotation_euler.z=sign*pi/2;o.scale=(.96,)*3
    # Keep the garnish from the source mesh but put its upper parts above the new soup.
    me=bpy.data.objects['Hotpot Matte'].data
    for v in me.vertices:
        if v.index>=576:
            d=math.hypot(v.co.x+2.232,v.co.y+4.16)
            v.co.z+=.084-.26*min(1,max(0,(.79-d)/.27))
    for o in bpy.data.collections['Ringside'].objects:
        if o.type=='LIGHT':o.data.energy*=.53
        if o.type=='LIGHT' and o.name.startswith('Rim'):o.location.x=4.8;o.data.energy*=.65
    next(n for n in sc.world.node_tree.nodes if n.type=='BACKGROUND').inputs[0].default_value=(.39,.24,.21,1.)
    next(n for n in sc.world.node_tree.nodes if n.type=='BACKGROUND').inputs[1].default_value=.57
    for name,power,loc,target,w,h,c in [
        ('Window • long reflection',1070,(-5,-6.7,5),(0,-3,0),3.9,.62,'ffedcc'),
        ('Apricot • caustic',620,(4.6,-2.2,4.5),(0,-1,0),2.2,1.2,'ffddaa'),
        ('Sky • ribbon',720,(1,1.1,5.7),(0,-4.2,0),5.7,.49,'fff5d6')]:
        light=bpy.data.lights.new(name,'AREA');light.energy=power;light.color=rgb(c)[:3];light.shape='RECTANGLE';light.size=w;light.size_y=h
        o=obj(name,light,g);o.location=loc;look(o,target)
    cam=sc.camera;cam.location=(0,-15,8.8);look(cam,(0,-.2,.37));cam.data.lens=47;cam.name='01 • Roll  全景'
    cam2=obj('02 • Burst  破泡特写',bpy.data.cameras.new('Macro'),g)
    cam2.location=(-1.95,-8.28,3.12);look(cam2,(-1.69,-3.71,.56));cam2.data.lens=40
    cam2.data.dof.use_dof=True;cam2.data.dof.focus_distance=5.2;cam2.data.dof.aperture_fstop=.54
    # Link the actual courtyard collection. No packed horizon, UV plane or
    # compositor background. Keep the entire facade behind the combat arena.
    with bpy.data.libraries.load(str(base/'models'/'Terraces.blend'),link=True,relative=True) as (src,dst):
        dst.collections=[next(k for k in src.collections if k.endswith('• Dali'))]
    instance=obj('苍山院落 • Dali',None,folder('A8 • Lakeside   苍山洱海'))
    instance.instance_type='COLLECTION';instance.instance_collection=dst.collections[0]
    bpy.context.view_layer.update()
    distance=46
    span=distance*cam.data.sensor_width/cam.data.lens*1.38
    unit=span/16.72
    instance.matrix_world=cam.matrix_world @ Matrix.Translation((-8.36*unit,4.705*unit,-distance)) @ Matrix.Scale(unit,4)
def look(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def build():
    assert bpy.data.objects.get('Hotpot') and not bpy.data.collections.get('A1 • Chili oil  红油')
    sc.timeline_markers.clear()
    m=templates();rolling(m);burst(m);art()
    sc.frame_start=1;sc.frame_end=120;sc.render.fps=30;sc.frame_set(54)
    sc.render.engine='CYCLES';sc.cycles.max_bounces=4;sc.cycles.transparent_max_bounces=6
    sc.cycles.samples=16;sc.cycles.use_denoising=True
    sc.view_settings.view_transform='Standard';sc.view_settings.look='None';sc.view_settings.exposure=-1.62
    sc.render.resolution_x=1800;sc.render.resolution_y=1125;sc.render.resolution_percentage=100
    sc.render.filepath='//BoilingPot-';sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGB'
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                v=area.spaces.active
                v.region_3d.view_perspective='CAMERA';v.region_3d.view_camera_zoom=9
                v.overlay.show_overlays=False;v.shading.color_type='VERTEX';v.shading.show_cavity=True
                v.shading.light='STUDIO';v.shading.show_specular_highlight=True
    title=bpy.data.texts.new('START • 满锅翻滚')
    title.write('一拳下锅   /   A  满锅翻滚   /   120 帧 · 30 fps\n空格播放。第 49 帧看泡膜中的辣椒，第 54 帧看出锅，第 66 帧看落点。\n选中相机 02 后按 Ctrl + 数字键盘 0 查看近景。F12 渲染。\nA1 至 A6 分组可独立编辑汤面、汤泡、金沫、蒸汽、油珠与破泡动画。\n游戏运行时使用 11 个原型网格及发射点参数，导出方法详见源码包 README.md。')
    sc['Guide']='1–120 · 30 fps. F49 bubble, F54 burst, F66 landing. Select camera 02 for close-ups.'
    sc['Workflow']='Boiling.py --verify checks the 11 source meshes and the phase, radius and placement of the emitters.'
    bpy.context.preferences.filepaths.save_version=0
    # Keep the source paths of the appended dish and enamel meshes portable
    # along with the linked courtyard when the project changes machines.
    bpy.ops.file.make_paths_relative()
    bpy.ops.wm.save_as_mainfile(filepath=str(base/'models'/'BoilingPot.blend'),compress=True)
def export():
    coll=sorted([o for o in sc.objects if 'emit' in o],key=lambda o:(o.data['brew_index'],o.name))
    jets=sorted([o for o in sc.objects if 'spray' in o],key=lambda o:o.name)
    arr=sorted([m for m in bpy.data.meshes if 'brew_index' in m],key=lambda m:m['brew_index'])
    assert len(arr)==N
    data=bytearray(struct.pack('<4sHHHh',b'BOI1',N,len(coll),len(jets),round(H*4096)))
    for i,m in enumerate(arr):
        assert m['brew_index']==i;m.calc_loop_triangles()
        data.extend(struct.pack('<HH',len(m.vertices),3*len(m.loop_triangles)))
        mask=m.attributes.get('Mist')
        for v in m.vertices:
            x,y,z=v.co;nx,ny,nz=v.normal
            data.extend(struct.pack('<3h3bB',*[round(p*4096) for p in (x,z,-y)],*[round(p*127) for p in (nx,nz,-ny)],round(mask.data[v.index].value*255) if mask else 255))
        for f in m.loop_triangles:data.extend(struct.pack('<3H',*f.vertices))
        print(i,m.name,len(m.vertices),len(m.loop_triangles))
    for o in coll:data.extend(struct.pack('<B3x6f',o.data['brew_index'],*o['emit']))
    for o in jets:data.extend(struct.pack('<4f',*o['spray']))
    p=base/'mini'/'Boiling.bin'
    if '--verify' in args:assert p.read_bytes()==data,'Bake mismatch'
    else:p.write_bytes(data)
    print('BOI1',len(data),'bytes',len(coll),'emitters',len(jets),'droplets')
if '--build' in args:build()
export()
if '--render' in args:
    i=args.index('--render')
    size=int(args[i+1]);sc.cycles.samples=int(args[i+2])
    sc.render.resolution_x=size;sc.render.resolution_y=round(size*.625)
    sc.render.image_settings.file_format='PNG'
    for job in args[i+3:]:
        part,frame=job.split('-')
        sc.camera=next(o for o in sc.objects if o.type=='CAMERA' and o.name.startswith(part+' •'))
        sc.frame_set(int(frame));sc.render.filepath=str(base/'work'/(job+'.png'))
        bpy.ops.render.render(write_still=True)
