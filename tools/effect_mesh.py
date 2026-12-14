"""Compact skinned prop data. Coordinates are exported in Y-up game space."""
import struct
def write(out,root):
    mesh=next(o.data for o in root.children if o.type=='MESH')
    mesh.calc_loop_triangles()
    out.write(struct.pack('<II',len(mesh.vertices),len(mesh.loop_triangles)*3))
    tint=mesh.color_attributes['Tint'].data
    for v in mesh.vertices:
        x,y,z=v.co;nx,ny,nz=v.normal
        rgb=[min(255,round(255*t**(1/2.2))) for t in tint[v.index].color[:3]]
        out.write(struct.pack('<fffbbbBBBxB',x,z,-y,round(nx*127),round(nz*127),round(-ny*127),*rgb,0))
    for f in mesh.loop_triangles:out.write(struct.pack('<HHH',*f.vertices))
    print(root.name,len(mesh.vertices),'vertices',len(mesh.loop_triangles),'triangles')

