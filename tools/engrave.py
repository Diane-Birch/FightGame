"""Pressure-cut marks for the Blender sets. Actual tapered flanks, no UVs.

The same pen follows the forearm in rig space and the curved cabinet sculpt
in camera units. Build one mesh per group, never a draw for every scratch.
"""
from math import hypot, sin, cos, pi
from random import Random


def nib(surface, marks, shade, edge, lift=1):
    vertices, faces, pigments = [], [], []
    for x, y, dx, dy, width, bend in marks:
        length = hypot(dx, dy)
        px, py = -dy/length, dx/length
        for j, pressure in enumerate((.03, .85, 1, .54, .02)):
            t = j * .25
            center = bend * 4 * t * (1-t)
            k = len(vertices)
            for offset, height, pigment in ((-1, .22, shade), (.57, .48, shade), (1.1, .17, edge)):
                w = center + pressure * width * offset
                vertices.append(surface(x + t*dx + px*w, y + t*dy + py*w, height * lift))
                pigments.append(pigment)
            if j:
                faces.extend(((k-3, k, k+1, k-2), (k-2, k+1, k+2, k-1)))
    return vertices, faces, pigments


def glove_marks():
    # Follow the swollen knuckle. Sizes relative to a 132 x 122 palm.
    return [(-50,-16,16,-19,.84,-1.3), (-47,-14,10,-13,.62,-.35),
            (-43,-14,6,-7,.8,-.7), (-54,3,11,-12,.63,-.2),
            (-36,15,20,-15,1.1,1.4), (-26,12,13,-9,.8,1),
            (-29,17,7,-4,.55,.2), (-21,16,5,-3,.5,.4),
            (-4,33,26,-23,1.17,1), (5,30,8,-9,.77,.24),
            (12,26,6,-7,.68,0), (15,6,12,9,.63,-.7),
            (31,-11,12,-12,.92,-1), (34,-8,6,-8,.48,0),
            (27,-11,9,-10,.6,-.2), (-12,-32,16,-10,.65,-1),
            (1,-37,6,-4,.63,0), (-9,1,3,-4,.6,0),
            (-11,5,7,-4,.7,.32),(-15,2,8,-6,.6,.33),
            (-7,10,14,-8,.81,-.3),(-3,14,10,-7,.5,.1),
            (-25,-34,24,-8,.74,-2.1),(-19,-37,10,-4,.52,-.56),
            (-45,17,5,6,.43,-.16),(22,19,8,-8,.44,.47)]


def crown_marks():
    r = Random(88)
    marks = []
    for x,y in [(-159,-49),(-115,-90),(-119,-18),(-65,-125),(-52,-63),
                (-52,-31),(4,-21),(22,-86),(58,-51),(115,-37),(144,-65),
                (93,-109),(-167,-14),(29,-137),(157,-24),(-94,-57)]:
        direction = 1 if r.random() < .6 else -1
        for i in range(r.choice([2,3,4])):
            marks.append((x+i*4, y-r.uniform(-2,2), r.uniform(4,17),
                          direction*r.uniform(5,14), r.uniform(.52,1.24), r.uniform(-1,1)))
    return marks


def flurry(x,y,n,dx,dy,space=3.4):
    return [(x+i*space,y+i*.16*space,dx*(.49+.52*sin((i+1)*pi/(n+1))),
             dy*(.49+.52*sin((i+1)*pi/(n+1))),.82+.32*cos(i),-.33) for i in range(n)]
