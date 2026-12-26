# โรงเรียนผ่าครึ่ง: หนึ่งห้องคือหนึ่งฟีเจอร์ (Blender/Cycles)
#   python world.py <โฟลเดอร์ผลลัพธ์> <กว้าง> <ตัวอย่างต่อพิกเซล> [ชื่อช็อต,...]
import bpy, bmesh, math, os, sys, time, random
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); TEX = HERE + '/build/tex/'; OUT, WID, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); ONLY = sys.argv[4].split(',') if len(sys.argv) > 4 else None
bpy.ops.wm.read_factory_settings(use_empty=True); SC = bpy.context.scene; COL = SC.collection; random.seed(4)
FONT = bpy.data.fonts.load(HERE + '/../../android/widget/res/font/anuphan_bold.ttf')
def lin(c): return tuple((((c >> s) & 255) / 255) ** 2.2 for s in (16, 8, 0)) + (1,)
_m = {}
def mat(c, rough=.5, metal=0, glow=0, coat=0):
    k = (c, rough, metal, glow, coat)
    if k not in _m:
        m = bpy.data.materials.new(str(k)); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        for n, v in (('Base Color', lin(c)), ('Roughness', rough), ('Metallic', metal), ('Coat Weight', coat), ('Emission Color', lin(c)), ('Emission Strength', glow)): b.inputs[n].default_value = v
        _m[k] = m
    return _m[k]
def tex(name, glow=.97):
    k = ('t', name, glow)
    if k not in _m:
        m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; b = n['Principled BSDF']; t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(name if name.startswith('/') else TEX + name + '.png'); t.extension = 'EXTEND'
        L = m.node_tree.links; L.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Specular IOR Level'].default_value = .25; b.inputs['Emission Strength'].default_value = glow; b.inputs['Roughness'].default_value = .35; _m[k] = m
    return _m[k]
def isize(name): i = bpy.data.images.load(name if name.startswith('/') else TEX + name + '.png', check_existing=True); return i.size[0] / i.size[1]
PARENT = [None]
def put(me, m, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, bev=0, sub=0):
    o = bpy.data.objects.new('o', me); COL.objects.link(o); o.location = loc; o.rotation_euler = rot; o.parent = PARENT[0]
    for x in (m if isinstance(m, list) else [m]): me.materials.append(x)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 4; b.harden_normals = True
    if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
    return o
def mesh(f): b = bmesh.new(); f(b); me = bpy.data.meshes.new('m'); b.to_mesh(me); b.free(); return me
def box(w, d, h, m, loc, rot=(0, 0, 0), bev=.04):  # loc = กลางฐาน
    return put(mesh(lambda b: (bmesh.ops.create_cube(b, size=1), bmesh.ops.transform(b, matrix=Matrix.Translation((0, 0, h / 2)) @ Matrix.Diagonal((w, d, h, 1)), verts=b.verts))), m, loc, rot, bev=min(bev, w * .45, d * .45, h * .45))
def cyl(r1, r2, h, m, loc, rot=(0, 0, 0), seg=40, bev=.02):
    return put(mesh(lambda b: (bmesh.ops.create_cone(b, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h), bmesh.ops.translate(b, vec=(0, 0, h / 2), verts=b.verts))), m, loc, rot, bev=min(bev, h * .4, max(r1, .01) * .4))
def ball(r, m, loc, sc=(1, 1, 1), rot=(0, 0, 0)): o = put(mesh(lambda b: bmesh.ops.create_uvsphere(b, u_segments=32, v_segments=20, radius=r)), m, loc, rot); o.scale = sc; return o
def limb(pts, r, m, taper=None):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 6; c.use_fill_caps = True; s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1)
    for i, (p, q) in enumerate(zip(s.bezier_points, pts)): p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'; p.radius = taper[i] if taper else 1
    o = bpy.data.objects.new('l', c); COL.objects.link(o); c.materials.append(m); o.parent = PARENT[0]; return o
def slab(name, h, loc, rot=(0, 0, 0), depth=.1, r=.09, edge=0xFFFFFF, glow=.97):  # แผ่นจอแอป หันหน้าไป -y · loc = กลางแผ่น
    w = h * isize(name); r = min(r, h * .3); pts = [(sx * (w / 2 - r) + r * math.cos(a), sz * (h / 2 - r) + r * math.sin(a)) for sx, sz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for a in [math.radians(a0 + i * 90 / 10) for i in range(11)]]
    def f(b):
        F = [b.verts.new((x, 0, z)) for x, z in pts]; B = [b.verts.new((x, depth, z)) for x, z in pts]; ff = b.faces.new(F); uv = b.loops.layers.uv.new()
        for l in ff.loops: l[uv].uv = (l.vert.co.x / w + .5, l.vert.co.z / h + .5)
        b.faces.new(B[::-1]).material_index = 1
        for i in range(len(F)): b.faces.new((F[i], B[i], B[i - 1], F[i - 1])).material_index = 1
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
    return put(mesh(f), [tex(name, glow), mat(edge, .35)], loc, rot, smooth=False)
def phone(name, h, loc, rot=(0, 0, 0)):  # มือถือ = แผ่นจอ + กรอบ
    w = h * isize(name); g = bpy.data.objects.new('p', None); COL.objects.link(g); g.location = loc; g.rotation_euler = rot; g.parent = PARENT[0]; old = PARENT[0]; PARENT[0] = g
    k = h * .025; box(w + 2 * k, h * .055, h + 2 * k, mat(0x101a38, .25, .2, coat=1), (0, h * .034, -h / 2 - k), bev=h * .055); slab(name, h, (0, 0, 0), depth=.02, r=h * .05); PARENT[0] = old; return g
def word(s, size, m, loc, rot=(math.pi / 2, 0, 0), ext=.08, align='CENTER'):
    c = bpy.data.curves.new('w', 'FONT'); c.body = s; c.font = FONT; c.size = size; c.extrude = ext; c.bevel_depth = size * .018; c.bevel_resolution = 3; c.align_x = align; o = bpy.data.objects.new('w', c); COL.objects.link(o); c.materials.append(m); o.location = loc; o.rotation_euler = rot; o.parent = PARENT[0]; return o
def lamp(kind, loc, e, size=1, rot=(0, 0, 0), col=(1, 1, 1)):
    l = bpy.data.lights.new('l', kind); l.energy = e; l.color = col
    if kind == 'AREA': l.size = size
    elif kind == 'SUN': l.angle = size
    else: l.shadow_soft_size = size
    o = bpy.data.objects.new('l', l); COL.objects.link(o); o.location = loc; o.rotation_euler = rot; return o
ORG = 0xFF7A1A; W = 0xFFFFFF; NAVY = 0x0B1B4D; BLUE = 0x0A6CF1; SKIN = [0xF0B98D, 0xD99A6C, 0xF6CBA6, 0xC98658]; HAIR = [0x1B1210, 0x2A1810, 0x120E14]; YEL = 0xFFC21A; WOOD = 0xE0A060
def kid(loc, face=0, hands=None, sit=False, girl=True, k=0, bag=None, look=0, s=1, adult=False, up=0):
    """ตัวละครดินปั้น สูงราว 1.35 · face = หันกี่องศา (0 = หันเข้าหากล้อง) · hands = [(x,y,z) ซ้าย, ขวา] ในพิกัดตัวเอง"""
    g = bpy.data.objects.new('kid', None); COL.objects.link(g); g.location = loc; g.rotation_euler = (0, 0, math.radians(face)); g.scale = (s,) * 3; g.parent = PARENT[0]; old = PARENT[0]; PARENT[0] = g
    sk, hr, sh, cl = mat(SKIN[k % 4], .55), mat(HAIR[k % 3], .45), mat(0x5FA8FF if adult else W, .7), mat(0x26314F if adult else 0x13266B, .7); z = .36
    if not sit:
        for x in (-.1, .1): limb([(x, 0, z + .06), (x, 0, .2), (x, 0, .07)], .062, sk if not adult else cl); box(.12, .2, .085, mat(0x15151C, .3), (x, -.035, 0), bev=.04)
    else:
        for x in (-.1, .1): limb([(x, 0, z + .06), (x, -.2, z + .07), (x, -.29, z - .06), (x, -.29, z - .27)], .062, sk); box(.12, .2, .085, mat(0x15151C, .3), (x, -.32, z - .36), bev=.04)
    (cyl(.235, .16, .22, cl, (0, 0, z - .02), bev=.03) if girl and not adult else [cyl(.105, .1, .2, cl, (x, 0 if not sit else -.03, z - .04), bev=.03) for x in (-.085, .085)]); cyl(.185, .125, .36, sh, (0, 0, z + .17), bev=.05)
    if not adult: box(.05, .02, .16, mat(0x13266B, .6), (0, -.155, z + .3), (-.17, 0, 0), bev=.008)
    hands = hands or [(-.25, -.05, .42), (.25, -.05, .42)]
    for i, (hx, hy, hz) in enumerate(hands):
        x = -.13 if i == 0 else .13; a = Vector((x, 0, z + .47)); b = Vector((hx, hy, hz)); mid = (a + b) / 2 + Vector((x * .55, .02, -.05)); limb([a, a.lerp(mid, .7)], .062, sh); limb([a, mid, b], .046, sk); ball(.062, sk, b)
    h = bpy.data.objects.new('h', None); COL.objects.link(h); h.parent = g; h.location = (0, 0, z + .74); h.rotation_euler = (math.radians(up), 0, math.radians(look)); PARENT[0] = h
    ball(.265, sk, (0, 0, 0), (1, .95, .96)); ball(.285, hr, (0, .045, .045), (1.0, .95, .98)); ball(.17, hr, (-.11, -.15, .18), (1, .62, .55), (0, .5, 0)); ball(.17, hr, (.11, -.15, .18), (1, .62, .55), (0, -.5, 0))
    fc = ball(.255, sk, (0, -.035, -.05), (.95, .95, .82))
    for x in (-.09, .09): ball(.027, mat(0x14101A, .15), (x, -.27, -.03), (1, .5, 1.25)); ball(.034, mat(0xFF8E7E, .8), (x * 1.65, -.232, -.105), (1, .45, .7))
    limb([(-.04, -.268, -.105), (0, -.27, -.123), (.04, -.268, -.105)], .009, mat(0x7A2B22, .5)); ball(.02, sk, (0, -.285, -.065))
    if girl:
        ball(.13, hr, (0, .26, -.08), (.8, .8, 1.5)); ball(.05, mat(0x3EA0FF, .5), (0, .2, .06), (1.7, 1, 1))
    PARENT[0] = g
    if bag: box(.32, .17, .36, mat(bag, .6), (0, .2, z + .12), bev=.07); box(.22, .07, .15, mat(bag, .45), (0, .3, z + .15), bev=.03)
    PARENT[0] = old; return g
# ── ตัวตึก: 3×3 ห้อง ห้องกว้าง 4.4 ลึก 3 สูง 3
RW, RD, RH, T = 4.4, 3.0, 3.0, .16
def at(c, r): PARENT[0] = None; g = bpy.data.objects.new('room', None); COL.objects.link(g); g.location = ((c - 1) * (RW + T), 0, r * (RH + T)); PARENT[0] = g; return g.location
ROOMS = {}
def room(key, c, r, wall, floor, sx=-1.35):
    o = at(c, r); ROOMS[key] = o.copy()
    box(RW, .1, RH, mat(wall, .75), (0, RD, 0), bev=0); box(RW, RD, .06, mat(floor, .55), (0, RD / 2, 0), bev=0)
    for s in (-1, 1): box(.06, RD, RH, mat(wall, .75), (s * (RW / 2 - .03), RD / 2, 0), bev=0)
    box(RW, RD, .05, mat(W, .8), (0, RD / 2, RH - .05), bev=0); box(RW, .05, .16, mat(W, .5), (0, RD - .07, .06), bev=.01)
    lamp('AREA', o + Vector((0, 1.0, RH - .12)), 55, 2.2, col=(1, .95, .88))
    for s in (-1, 1): limb([(sx + s * .5, .16, RH), (sx + s * .5, .16, RH - .3)], .012, mat(0x333A55))
    box(1.42, .09, .42, mat(NAVY, .4), (sx, .16, RH - .66), bev=.05); slab('s-' + key, .345, (sx, .1, RH - .45), depth=.02, r=.04)
def desk(x, y, m=WOOD, w=1.0, z=.62): box(w, .55, .07, mat(m, .45), (x, y, z), bev=.03); [box(.05, .05, z, mat(0x3a4468, .4), (x + a * (w / 2 - .08), y + b * .2, 0), bev=.01) for a in (-1, 1) for b in (-1, 1)]
def chair(x, y, m): box(.42, .4, .06, mat(m, .4), (x, y, .3), bev=.03); [box(.045, .045, .3, mat(0x3a4468, .4), (x + a * .16, y + b * .15, 0), bev=.01) for a in (-1, 1) for b in (-1, 1)]; box(.42, .05, .34, mat(m, .4), (x, y + .19, .44), bev=.025)
def books(x, y, z, w, h=.36, d=.2):
    P = [0xE8402E, BLUE, YEL, 0x10A37F, 0x7A3BE8, 0xFF7A1A, W, 0xFF4E8E, NAVY]; e = x + w
    while x < e - .05: t = random.uniform(.05, .1); hh = h * random.uniform(.78, 1); box(t, d, hh, mat(random.choice(P), .5), (x + t / 2, y, z), bev=.01); x += t + .006
def plant(x, y, z=0, s=1):
    cyl(.13 * s, .17 * s, .26 * s, mat(W, .4), (x, y, z)); [limb([(x, y, z + .22 * s), (x + math.cos(a) * .12 * s, y + math.sin(a) * .1 * s, z + .5 * s), (x + math.cos(a) * .3 * s, y + math.sin(a) * .24 * s, z + (.58 + .1 * (i % 3)) * s)], .045 * s, mat(0x179A55, .5), [.3, 1.2, .15]) for i, a in enumerate([k * .9 for k in range(7)])]

room('type', 0, 2, 0xF2452F, 0xFFD0B8)
K = [0xFFFFFF, 0xFFFFFF, YEL, 0xFFFFFF, 0x5FB3FF]
for r in range(3):
    for c in range(6): box(.4, .4, .2 + .12 * r, mat(BLUE if (r, c) == (0, 2) else K[(r * 2 + c) % 5], .35), (-1.88 + c * .45, .55 + r * .46, .06), bev=.07)
phonex = slab('typebox', 2.45, (1.42, 1.55, 1.42), (0, 0, -.2), depth=.12)
kid((-1.44, .55, .27), 24, [(-.34, -.08, 1.12), (.34, -.12, 1.0)], k=0, look=10, bag=ORG)
for i, (x, z) in enumerate(((-.5, 2.2), (-.3, 1.84), (-.5, 1.48))): slab(f'row{i+1}', .3, (x + .25, 1.05 - .1 * i, z), (0, 0, -.12), depth=.07, r=.09)

room('listen', 1, 2, 0x2456F5, 0xBFD6FF, sx=1.3)
kid((-1.55, .95, .06), 50, [(-.2, -.2, .75), (.2, -.33, 1.02)], adult=True, k=2, s=1.32); cyl(.05, .2, .42, mat(YEL, .35), (-1.05, .62, 1.38), (0, 1.45, .35))
for i in range(13): h = .18 + 1.15 * abs(math.sin(i * .62 + .5)) * (.55 + .45 * math.sin(i * 1.7)); box(.085, .085, h, mat(W, .3), (-.72 + i * .125, 1.0 + .02 * i, 1.32 - h / 2), bev=.042)
slab('listen', 2.5, (1.42, 1.5, 1.42), (0, 0, -.2), depth=.12); kid((.2, .5, .06), -42, [(-.2, -.18, .62), (.2, -.18, .62)], k=0, bag=ORG); plant(-2.0, 2.4, .06, 1.3)

room('camera', 2, 2, 0x0E7A55, 0xBFEBD3, sx=-1.35)
box(2.9, .08, 1.5, mat(WOOD, .5), (-.62, 2.86, .86), bev=.03); PH = HERE + '/../../assets/landing/photos/chalk.jpg'; slab(PH, 1.36, (-.62, 2.78, 1.61), depth=.03, r=.02, glow=.6)
for sx in (-1, 1):
    for sz in (-1, 1): X, Z = -.62 + sx * 1.12, 1.55 + sz * .6; limb([(X - sx * .3, 1.95, Z), (X - sx * .08, 1.95, Z), (X, 1.95, Z - sz * .08), (X, 1.95, Z - sz * .28)], .035, mat(W, .3, glow=.5))
desk(-1.35, 1.2); chair(-1.35, 1.75, YEL); books(-1.7, 1.2, .69, .34, .24, .28); kid((-.35, .65, .06), 155, [(-.16, -.32, 1.02), (.16, -.32, 1.02)], k=0, bag=ORG); phone('camera', .42, (-.22, 1.0, 1.15), (0, 0, .4))
phone('camera', 2.35, (1.35, 1.35, 1.42), (0, 0, -.22))

room('cal', 0, 1, 0xFFB400, 0xFFE9B0, sx=1.35)
slab('cal', 2.3, (-.6, 2.0, 1.42), (0, 0, .08), depth=.16, r=.12)
for s in (-1, 1): limb([(1.12 + s * .2, .95, .06), (1.02 + s * .17, 1.55, 2.15)], .035, mat(W, .4)); limb([(1.12 + s * .2, 2.3, .06), (1.02 + s * .17, 1.6, 2.15)], .03, mat(0xD8DEEE, .4))
for i in range(5): box(.4, .1, .04, mat(W, .4), (1.1 - i * .017, 1.03 + i * .1, .4 + i * .36), bev=.01)
kid((1.08, 1.2, 1.1), 118, [(-.24, -.4, .85), (.3, -.2, .75)], k=0); cyl(.17, .17, .09, mat(0xF2452F, .3, coat=1), (.52, 1.28, 1.9), (1.57, 0, .5)); kid((1.78, .6, .06), -26, [(-.36, -.05, 1.18), (.26, -.1, .45)], girl=False, k=3, up=-8); plant(-1.95, 2.4, .06, 1.2)

room('home', 1, 1, 0x38B2FF, 0xD5F0FF, sx=-1.35)
slab('near', 1.36, (-.24, 2.1, 1.62), (0, 0, .06), depth=.16, r=.12); phone('home', 2.4, (1.52, 1.3, 1.42), (0, 0, -.25))
box(.95, .7, .3, mat(0xF2452F, .8), (-1.5, .95, .06), bev=.12); box(.95, .22, .46, mat(0xF2452F, .8), (-1.5, 1.25, .3), bev=.1); kid((-1.5, .88, .02), 14, [(-.12, -.3, .62), (.34, -.08, 1.1)], sit=True, k=0); box(.32, .2, .38, mat(ORG, .6), (-.72, .75, .06), (0, 0, .4), bev=.07); box(.22, .07, .16, mat(ORG, .45), (-.68, .63, .09), (0, 0, .4), bev=.03); cyl(.4, .4, .06, mat(W, .4), (.15, .85, .36)); cyl(.05, .05, .32, mat(NAVY), (.15, .85, .06)); books(.02, .85, .42, .26, .22, .22)

room('lib', 2, 1, 0x6B2FE0, 0xDCCBFF, sx=1.3)
for x in (-1.45, ):
    box(1.4, .06, 2.7, mat(0x4A1DA8, .6), (x, 2.9, .06), bev=.01)
    for i in range(6): box(1.4, .34, .05, mat(W, .5), (x, 2.75, .1 + i * .47), bev=.01); (i < 5) and books(x - .62, 2.74, .15 + i * .47, 1.2)
    for s in (-1, 1): box(.05, .34, 2.6, mat(W, .5), (x + s * .7, 2.75, .06), bev=.01)
slab('subj', 2.2, (.42, 1.95, 1.35), (0, 0, -.06), depth=.16, r=.12); kid((-1.0, 1.1, .06), 10, [(-.2, -.2, .62), (.2, -.2, .62)], k=0, bag=ORG); books(-1.12, .83, .72, .24, .3, .26)
for i, c in enumerate((0xE8402E, BLUE, YEL, 0x10A37F)): box(.62, .42, .13, mat(c, .4), (1.72, .95, .06 + i * .135), (0, 0, .15 * (i - 1)), bev=.02)
kid((1.72, 1.0, .58), -22, [(-.14, -.3, .55), (.14, -.3, .55)], sit=True, girl=False, k=1); box(.34, .24, .035, mat(0xFF4E8E, .4), (1.6, .66, 1.12), (.8, 0, -.38), bev=.01)

room('sketch', 0, 0, 0xFF4E8E, 0xFFD3E2, sx=-1.35)
slab('sketch', 2.45, (.62, 1.75, 1.45), (-.1, 0, -.1), depth=.1)
for s in (-1, 1): limb([(.62 + s * .8, 2.1, .06), (.62 + s * .1, 1.98, 2.8)], .035, mat(NAVY, .4))
kid((-.75, .8, .06), 128, [(-.2, -.36, .98), (.2, -.34, .72)], k=0, bag=ORG); PC = ((-1.35, .42, .55), (.02, 1.32, 1.62)); a, b = map(Vector, PC); d = (b - a); q = d.to_track_quat('Z', 'Y').to_euler(); L = d.length
cyl(.1, .1, L - .3, mat(YEL, .35), a, q, 6); cyl(.1, .015, .3, mat(0xF5D9B4, .7), a + d.normalized() * (L - .3), q, 6, 0); cyl(.104, .104, .12, mat(0xC9D2E6, .2, .9), a - d.normalized() * .1, q); cyl(.1, .1, .16, mat(0xFF7FA8, .6), a - d.normalized() * .25, q)
for i, c in enumerate((0xF2452F, BLUE, 0x10A37F, YEL)): cyl(.15, .15, .3, mat(W, .3), (-1.9 + i * .37, 2.35, .06)); cyl(.135, .135, .02, mat(c, .15), (-1.9 + i * .37, 2.35, .355), bev=.004)
kid((1.8, .85, .06), -30, [(-.3, -.1, 1.1), (.25, -.1, .5)], girl=False, k=2)

room('room', 1, 0, 0xFF7A1A, 0xFFDDC0, sx=-1.35)
cyl(.75, .75, .07, mat(W, .35), (-.55, .85, .6)); cyl(.08, .08, .55, mat(0x3a4468), (-.55, .85, .06))
for i, a in enumerate((205, 270 + 180, 335)): A = math.radians(a); x, y = -.55 + 1.02 * math.cos(A), .95 + .72 * math.sin(A); chair(x, y + .05, [BLUE, YEL, 0x10A37F][i]); kid((x, y, -.02), [55, 0, -55][i], [[(-.15, -.3, .72), (.15, -.3, .72)], [(-.36, 0, 1.18), (.2, -.3, .7)], [(-.15, -.3, .72), (.38, -.05, 1.1)]][i], sit=True, k=i, girl=i != 1, bag=None)
VOTE = slab('vote', .82, (-.32, 2.2, 1.98), (0, 0, .05), depth=.1); slab('chat', 2.5, (1.52, 1.5, 1.42), (0, 0, -.22), depth=.12)

room('timer', 2, 0, 0x00A79D, 0xBDF0EB, sx=-1.35)
slab('doing', 1.22, (.1, 2.1, 2.0), (0, 0, -.06), depth=.14, r=.12)
desk(-.55, 1.05, WOOD, 1.5); chair(-.7, 1.6, 0xF2452F); kid((-.7, 1.5, .02), 0, [(-.2, -.36, .74), (.2, -.36, .74)], sit=True, k=0); box(.42, .3, .03, mat(W, .7), (-.7, 1.0, .69), bev=.005); books(-.22, 1.05, .69, .3, .22, .24)
cyl(.1, .13, .03, mat(NAVY), (-1.15, 1.1, .69)); limb([(-1.15, 1.1, .7), (-1.25, 1.12, 1.1), (-1.0, 1.05, 1.28)], .018, mat(NAVY)); cyl(.15, .05, .16, mat(YEL, .4), (-1.0, 1.05, 1.18)); lamp('POINT', ROOMS['timer'] + Vector((-1.0, 1.05, 1.1)), 8, .06, col=(1, .8, .5))
GL = (1.55, .95); cyl(.52, .52, .1, mat(YEL, .3), (*GL, .06)); cyl(.52, .52, .1, mat(YEL, .3), (*GL, 1.36)); [cyl(.03, .03, 1.2, mat(YEL, .3), (GL[0] + .42 * math.cos(t), GL[1] + .42 * math.sin(t), .16)) for t in (.7, 2.5, 4.0, 5.5)]
g = bpy.data.materials.new('glass'); g.use_nodes = True; B = g.node_tree.nodes['Principled BSDF']; B.inputs['Transmission Weight'].default_value = 1; B.inputs['Roughness'].default_value = .02; B.inputs['IOR'].default_value = 1.12
cyl(.38, .05, .6, g, (*GL, .16)); cyl(.05, .38, .6, g, (*GL, .76)); cyl(.33, .02, .34, mat(0xFF7A1A, .7), (*GL, .18)); cyl(.03, .2, .26, mat(0xFF7A1A, .7), (*GL, .78)); cyl(.018, .018, .5, mat(0xFF7A1A, .7), (*GL, .4))

# ── เปลือกตึก หลังคา ดาดฟ้า
PARENT[0] = None; BW = 3 * RW + 4 * T; BH = 3 * RH + 3 * T; sh = mat(W, .55)
for i in range(4): box(T, RD + .3, BH, sh, (-BW / 2 + T / 2 + i * (RW + T), RD / 2, 0), bev=.03)
for i in range(4): box(BW, RD + .36, T, sh, (0, RD / 2, i * (RH + T) - T), bev=.03)
box(BW, .2, BH, sh, (0, RD + .2, 0), bev=.03); box(BW + .5, RD + .7, .22, mat(BLUE, .45), (0, RD / 2, BH), bev=.08)
TOP = BH + .22; TX = 0
for sx in (-1, 1):
    for y in (.5, 1.9): box(.2, .2, 2.0, sh, (sx * 1.05, y, TOP), bev=.04)
box(2.7, 2.1, .16, sh, (0, 1.2, TOP), bev=.04); box(2.8, 2.2, .16, sh, (0, 1.2, TOP + 2.0), bev=.05); cyl(2.05, .1, 1.05, mat(0xF2452F, .5), (0, 1.2, TOP + 2.16), (0, 0, math.pi / 4), 4, .04)
def lathe(p, m, loc, rot=(0, 0, 0)):
    def f(b):
        vs = [b.verts.new((x, 0, z)) for x, z in p]; es = [b.edges.new(v) for v in zip(vs, vs[1:])]; bmesh.ops.spin(b, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=64); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.001); bmesh.ops.recalc_face_normals(b, faces=b.faces)
    return put(mesh(f), m, loc, rot, sub=1)
BR = (0, .3, 0); lathe([(0, 0), (.14, -.01), (.3, -.08), (.4, -.28), (.46, -.62), (.55, -.88), (.7, -1.06), (.72, -1.13), (.66, -1.14), (.5, -.9), (.4, -.6), (.3, -.2), (0, -.1)], mat(0xFFB81A, .22, .55), (0, 1.0, TOP + 1.85), BR); ball(.13, mat(NAVY, .3), (-.32, 1.0, TOP + .78))
limb([(0, 1.0, TOP + 1.8), (0, 1.0, TOP + 2.05)], .05, mat(NAVY)); kid((1.75, .6, TOP), -35, [(-.34, -.05, 1.15), (.34, -.05, 1.15)], k=0); kid((-1.95, .6, TOP), 30, [(-.2, -.2, .7), (.34, -.05, 1.15)], girl=False, k=1)
limb([(1.35, .55, TOP + 1.15), (.6, .8, TOP + 1.0), (-.3, 1.0, TOP + .75)], .015, mat(W))
slab('notify', .95, (4.0, .35, TOP + 1.25), (0, 0, -.1), depth=.12, r=.14); [box(.08, .08, .8, mat(NAVY), (4.0 + s * 1.5, .42, TOP), bev=.02) for s in (-1, 1)]
slab('s-roof', .62, (-3.9, .35, TOP + .95), (0, 0, .1), depth=.12, r=.1); [box(.08, .08, .7, mat(NAVY), (-3.9 + s * .9, .42, TOP), bev=.02) for s in (-1, 1)]
for x in (-6.2, 6.3): plant(x, 1.2, TOP, 2.2)
# ── สนามและประตู
Y0 = set(bpy.data.objects); GR = box(90, 90, .3, mat(0x35B86B, .9), (0, 5, -.46), bev=.05); box(3.2, 14, .04, mat(0xFFE2B0, .8), (0, -7, -.17), bev=.01)
def tree(x, y, s=1): cyl(.13 * s, .1 * s, 1.0 * s, mat(0x9A5B34, .8), (x, y, -.16)); ball(.75 * s, mat(0x179A55, .85), (x, y, 1.4 * s)); ball(.5 * s, mat(0x23B568, .85), (x + .45 * s, y - .2, 1.15 * s)); ball(.5 * s, mat(0x23B568, .85), (x - .4 * s, y - .1, 1.75 * s))
for x, y, s in ((-9.4, .5, 1.6), (-11.5, 3, 2.1), (9.4, .8, 1.7), (11.8, 2.8, 2.2), (-8.6, -3.6, 1.1), (8.8, -3.4, 1.15), (-14, 0, 1.5), (14.5, -.5, 1.6)): tree(x, y, s)
YARD = [o for o in bpy.data.objects if o not in Y0]; GY = -5.2; GATE = bpy.data.objects.new('gate', None); COL.objects.link(GATE); PARENT[0] = GATE
for s in (-1, 1): box(.45, .45, 3.1, mat(W, .5), (s * 2.35, GY, -.16), bev=.06); ball(.26, mat(YEL, .3), (s * 2.35, GY, 4.08)); [box(.1, .1, 1.1, mat(BLUE, .4), (s * (2.9 + i * .36), GY, -.16), bev=.03) for i in range(16)]; box(5.8, .08, .1, mat(BLUE, .4), (s * 5.5, GY, .6), bev=.02); box(5.8, .08, .1, mat(BLUE, .4), (s * 5.5, GY, .1), bev=.02)
box(5.6, .42, 1.15, mat(BLUE, .4), (0, GY, 2.75), bev=.14); word('SABAii', 1.05, mat(W, .3), (0, GY - .25, 2.97), ext=.06)
QRL = Vector((-4.6, GY - 1.0, 1.42)); box(2.2, .3, 2.95, mat(NAVY, .4), (QRL.x, QRL.y + .2, -.16), bev=.1); slab('qr', 2.5, QRL, depth=.1, r=.12)
kid((-2.95, GY - 1.75, -.16), 118, [(-.17, -.36, .98), (.17, -.36, .98)], k=3, bag=0xF2452F); phone('room', .4, (-3.28, GY - 1.9, .95), (0, 0, -.45)); kid((-2.15, GY - 1.3, -.16), 60, [(-.25, -.1, .45), (.38, 0, 1.15)], girl=False, k=0, bag=0x10A37F)
kid((.7, GY - 3.2, -.16), 168, [(-.38, 0, 1.12), (.25, -.05, .5)], k=0, bag=0xFF7A1A)

def cloud(x, y, z, s): [ball(r * s, mat(W, .9, glow=.25), (x + a * s, y, z + b * s), (1, .7, .8)) for a, b, r in ((0, 0, 1), (1.05, -.1, .75), (-1.1, -.12, .7), (.45, .5, .7), (-1.75, -.25, .4), (1.75, -.25, .42))]
PARENT[0] = SKY = bpy.data.objects.new('sky', None); COL.objects.link(SKY)
for c in ((-15, 16, 12, 2.0), (15.5, 18, 9.5, 2.3), (-22, 24, 6.5, 2.4), (7, 26, 17, 1.7), (-6, 22, 17.5, 1.5), (26, 26, 15, 2)): cloud(*c)
def grp(n, loc=(0, 0, 0)): o = bpy.data.objects.new(n, None); COL.objects.link(o); o.location = loc; PARENT[0] = o; return o
# ฉากจบ 1: ทั้งโรงเรียนตั้งอยู่บนมือถือเครื่องเดียว
PH2 = grp('phone2'); PW = 19.5; PHH = PW * 844 / 390; box(PW + 1.1, PHH + 1.1, 1.2, mat(0x101a38, .25, .2, coat=1), (0, 1.4 + 6.5, -1.42), bev=.55); sl = slab('home', PHH, (0, 1.4 + 6.5, -.2), (-math.pi / 2, 0, 0), depth=.05, r=2.2)
# ฉากจบ 2: โลโก้กับทุกคน
LG = grp('logo', (200, 0, 0)); box(60, 40, .3, mat(BLUE, .6), (0, 6, -.3), bev=0); box(60, .3, 30, mat(BLUE, .7), (0, 9, -.3), bev=0)
slab(HERE + '/../../icon-512.png', 2.6, (-3.55, 1.2, 1.75), (0, 0, .12), depth=.5, r=.6); box(2.0, .8, .45, mat(NAVY, .4), (-3.55, 1.45, 0), bev=.08); word('SABAii', 2.75, mat(W, .35), (1.55, 1.2, .5), ext=.28); box(6.9, 1.1, .45, mat(NAVY, .4), (1.55, 1.3, 0), bev=.08)
kid((-1.75, -.2, 0), 14, [(-.38, 0, 1.18), (.38, 0, 1.18)], k=0, bag=ORG); kid((-5.6, .4, 0), 26, [(-.25, -.05, .45), (.36, -.05, 1.12)], girl=False, k=1); kid((5.9, .3, 0), -26, [(-.36, -.05, 1.12), (.25, -.05, .45)], k=2); kid((4.6, -.3, 0), -14, [(-.3, -.05, 1.1), (.3, -.05, 1.1)], girl=False, k=3); kid((3.98, 1.12, 1.46), -6, [(-.14, -.28, .5), (.14, -.28, .5)], sit=True, k=1)
NIGHT = grp('night'); ball(1.5, mat(0xFFE7A8, .8, glow=1.1), (-17, 24, 17.5)); [ball(random.uniform(.04, .1), mat(W, .5, glow=3), (random.uniform(-34, 34), 30, random.uniform(3, 27))) for _ in range(110)]
PARENT[0] = None; D_PH = phone('dhome', 2.42, ROOMS['home'] + Vector((1.52, 1.24, 1.42)), (0, 0, -.25))
def tree_of(o): return [o] + [x for c in o.children for x in tree_of(c)]
G = {'gate': tree_of(GATE), 'sky': tree_of(SKY), 'phone2': tree_of(PH2), 'logo': tree_of(LG), 'dark': tree_of(D_PH), 'yard': YARD, 'vote': [VOTE], 'night': tree_of(NIGHT)}
def show(*on):
    for k, os_ in G.items():
        for o in os_: o.hide_render = k not in on
# ── แสง กล้อง ช็อต
WD = bpy.data.worlds.new('w'); SC.world = WD; WD.use_nodes = True; BG = WD.node_tree.nodes['Background']
SUN = lamp('SUN', (0, 0, 0), 3.3, .12, (math.radians(52), math.radians(-22), 0), (1, .95, .86))
cam = bpy.data.cameras.new('c'); CO = bpy.data.objects.new('c', cam); COL.objects.link(CO); SC.camera = CO
def aim(p, t, lens=42, f=None, fs=1.6):
    CO.location = p; CO.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens; cam.dof.use_dof = f is not None
    if f is not None: cam.dof.focus_distance = f; cam.dof.aperture_fstop = fs
def day(*g): show(*(g or ('yard', 'sky', 'vote'))); BG.inputs[0].default_value = lin(0x8FD3FF); BG.inputs[1].default_value = .85; SUN.data.energy = 3.3; SUN.data.color = (1, .95, .86)
def night(): show('yard', 'dark', 'night', 'vote'); BG.inputs[0].default_value = lin(0x22328F); BG.inputs[1].default_value = .75; SUN.data.energy = .9; SUN.data.color = (.55, .68, 1)
def R(k, dx=.9, dy=-5.2, dz=1.75, tx=.05, tz=1.42, lens=38): o = ROOMS[k]; return lambda: (day(), aim(o + Vector((dx, dy, dz)), o + Vector((tx, 1.4, tz)), lens, (Vector((dx, dy, dz)) - Vector((tx, 1.6, tz))).length, .5))
SHOTS = {
 '01': lambda: (day('yard', 'sky', 'gate', 'vote'), aim((1.6, -16.5, 1.0), (-.35, -4, 3.7), 29)),
 '02': lambda: (day(), aim((7.0, -27, 9.4), (0, 0, 6.6), 38)),
 '03': R('type', -.5, tx=0), '04': R('listen', .8), '05': R('camera', -.7), '06': R('home', .6), '07': R('cal', -.6), '08': R('lib', .7), '09': R('sketch', -.6), '10': R('timer', .6),
 '11': R('room', -.75, -4.8, 1.7, tx=-.5, tz=1.55),
 '12': lambda: (R('room', .5, -3.7, 1.6, tx=.62, tz=1.35)(), show('yard', 'sky')),
 '13': lambda: (day('yard', 'sky', 'gate', 'vote'), aim((-1.6, -12.4, 1.7), (-3.5, GY - 1.0, 1.4), 40)),
 '14': lambda: (day(), aim((1.2, -12.4, TOP + 2.2), (.35, .8, TOP + 1.5), 36)),
 '15': lambda: (night(), aim((-6.5, -24, 7.4), (0, 0, 6.8), 36)),
 '16': lambda: (day('phone2', 'vote'), aim((11, -34, 25), (0, 1.5, 2.6), 38)),
 '17': lambda: (day('logo'), aim((200.2, -13.5, 2.6), (200.15, 1, 1.6), 41)),
}
SC.render.engine = 'CYCLES'; C = SC.cycles; C.device = 'CPU'; C.samples = SPP; C.use_adaptive_sampling = True; C.adaptive_threshold = .03; C.use_denoising = True; C.denoiser = 'OPENIMAGEDENOISE'; C.max_bounces = 6; C.caustics_reflective = C.caustics_refractive = False; C.sample_clamp_indirect = 4
SC.render.resolution_x, SC.render.resolution_y = WID, WID * 9 // 16; SC.render.use_persistent_data = True; SC.view_settings.view_transform = 'Khronos PBR Neutral'; SC.view_settings.exposure = -.1; SC.render.image_settings.file_format = 'PNG'
if __name__ == '__main__':
    for k, f in SHOTS.items():
        if ONLY and k not in ONLY: continue
        if os.path.exists(f'{OUT}/{k}.png'): continue  # หยุดแล้วรันต่อได้ · อยากวาดใหม่ให้ลบภาพนั้น
        t = time.time(); f(); SC.render.filepath = f'{OUT}/{k}.png'; bpy.ops.render.render(write_still=True); print('ช็อต', k, round(time.time() - t, 1), flush=True)
