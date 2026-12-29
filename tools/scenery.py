"""Escenografía renderizada en 3D, vista cenital. 1 unidad de Blender = 1 pulgada de mesa.
Uso: python3 tools/scenery.py ORIGINALES SALIDA [filtro …]      (necesita bpy, numpy y opencv)
ORIGINALES lleva tex/<material>_{diff,rough,disp,ao}.jpg y mod/<modelo>/<modelo>.gltf de polyhaven.com (CC0; lista en assets/terreno/CREDITOS.md).
La luz es casi cenital para que la pieza pueda girarse; la sombra arrojada la pone la mesa."""
import bpy, bmesh, sys, os, math, random, json, time
import numpy as np, cv2
from mathutils import Vector, Matrix, noise as N
SRC, OUT = sys.argv[1], sys.argv[2]
PPI = 128  # píxeles por pulgada
rad = math.radians

# ───────── Escena ─────────
def reset(seed=1, sun=1.9, sky=.95):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear(); MODELS.clear(); random.seed(seed); N.seed_set(seed)
    s = bpy.context.scene; s.render.engine = "CYCLES"; c = s.cycles; c.device = "CPU"; c.samples = 40; c.use_adaptive_sampling = True; c.adaptive_threshold = .05; c.use_denoising = True; c.max_bounces = 4; c.diffuse_bounces = 2; c.transparent_max_bounces = 12; c.seed = seed
    s.render.film_transparent = True; s.view_settings.view_transform = "Standard"; s.view_settings.look = "None"
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.80, .88, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = sky
    l = bpy.data.lights.new("sol", "SUN"); l.energy = sun; l.angle = rad(30); l.color = (1, .95, .86); o = bpy.data.objects.new("sol", l); o.rotation_euler = (rad(-26), rad(-26), 0); s.collection.objects.link(o)
    return s
def shoot(path, w, h, samples=40, transparent=True, ppi=PPI):
    s = bpy.context.scene; c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = max(w, h); c.clip_end = 200; o = bpy.data.objects.new("c", c); o.location = (0, 0, 60); s.collection.objects.link(o); s.camera = o
    s.render.resolution_x, s.render.resolution_y = round(w * ppi), round(h * ppi); s.cycles.samples = samples; s.render.film_transparent = transparent
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA" if transparent else "RGB"; s.render.filepath = path; bpy.ops.render.render(write_still=True)
def add(me, loc=(0, 0, 0), rot=(0, 0, 0), sc=(1, 1, 1), mat=None):
    o = bpy.data.objects.new("o", me); o.location = loc; o.rotation_euler = rot; o.scale = sc if hasattr(sc, "__len__") else (sc,) * 3; bpy.context.scene.collection.objects.link(o)
    if mat and not me.materials: me.materials.append(mat)
    return o

# ───────── Materiales ─────────
MATS, MODELS = {}, {}
def nodes(m): m.use_nodes = True; t = m.node_tree; return t, t.nodes, t.links
def lerpnode(t, a, b, f, kind="RGBA"):
    x = t.nodes.new("ShaderNodeMix"); x.data_type = kind; i = {"RGBA": (0, 6, 7, 2), "FLOAT": (0, 2, 3, 0)}[kind]
    for k, v in ((i[0], f), (i[1], a), (i[2], b)):
        if hasattr(v, "links"): t.links.new(v, x.inputs[k])
        else: x.inputs[k].default_value = v
    return x.outputs[i[3]]
def ramp(t, v, a, b, lo=0, hi=1):
    x = t.nodes.new("ShaderNodeMapRange"); x.interpolation_type = "SMOOTHSTEP"; t.links.new(v, x.inputs[0]); [setattr(x.inputs[i + 1], "default_value", k) for i, k in enumerate((a, b, lo, hi))]; return x.outputs[0]
def noise(t, scale, detail=5, vec=None, w=0):
    x = t.nodes.new("ShaderNodeTexNoise"); x.inputs["Scale"].default_value = scale; x.inputs["Detail"].default_value = detail
    if vec is None: vec = t.nodes.new("ShaderNodeNewGeometry").outputs["Position"]
    t.links.new(vec, x.inputs["Vector"]); return x.outputs[0]
def snow_mix(t, shader, amount=.5):
    """Nieve sobre lo que mira hacia arriba, con borde irregular."""
    g = t.nodes.new("ShaderNodeNewGeometry"); sep = t.nodes.new("ShaderNodeSeparateXYZ"); t.links.new(g.outputs["Normal"], sep.inputs[0]); n = noise(t, 1.1, 6, g.outputs["Position"]); n2 = noise(t, 9, 3, g.outputs["Position"])
    up = ramp(t, sep.outputs[2], .55, .85); a = t.nodes.new("ShaderNodeMath"); a.operation = "MULTIPLY_ADD"; t.links.new(n2, a.inputs[0]); a.inputs[1].default_value = .16; t.links.new(n, a.inputs[2]); k = ramp(t, a.outputs[0], .68 - amount * .32, .74 - amount * .32)
    m = t.nodes.new("ShaderNodeMath"); m.operation = "MULTIPLY"; t.links.new(up, m.inputs[0]); t.links.new(k, m.inputs[1])
    b = t.nodes.new("ShaderNodeBsdfPrincipled"); b.inputs["Base Color"].default_value = (.50, .58, .68, 1); b.inputs["Roughness"].default_value = .75; bu = t.nodes.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = .7; bu.inputs["Distance"].default_value = .12; t.links.new(a.outputs[0], bu.inputs["Height"]); t.links.new(bu.outputs[0], b.inputs["Normal"])
    x = t.nodes.new("ShaderNodeMixShader"); t.links.new(m.outputs[0], x.inputs[0]); t.links.new(shader, x.inputs[1]); t.links.new(b.outputs[0], x.inputs[2]); return x.outputs[0]
def pbr(t, name, size, bump=.5, tint=(1, 1, 1), gain=1.0, sat=1.0, vary=.0, coords="Object", rot=0, box=True, metal=0, rough=None):
    """Devuelve (color, rugosidad, altura) de un material fotográfico; size = pulgadas que ocupa la textura."""
    tc = t.nodes.new("ShaderNodeTexCoord"); v = tc.outputs[coords] if coords != "World" else t.nodes.new("ShaderNodeNewGeometry").outputs["Position"]; mp = t.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1 / size,) * 3; mp.inputs["Rotation"].default_value = (0, 0, rot); t.links.new(v, mp.inputs[0]); info = t.nodes.new("ShaderNodeObjectInfo")
    if coords == "Object": # cada piedra muestrea un trozo distinto
        c = t.nodes.new("ShaderNodeCombineXYZ"); [t.links.new(info.outputs["Random"], c.inputs[i]) for i in range(3)]; ad = t.nodes.new("ShaderNodeVectorMath"); ad.operation = "MULTIPLY_ADD"; t.links.new(c.outputs[0], ad.inputs[0]); ad.inputs[1].default_value = (7.3, 13.7, 5.1); t.links.new(mp.outputs[0], ad.inputs[2]); vec = ad.outputs[0]
    else: vec = mp.outputs[0]
    def im(k, data):
        p = f"{SRC}/tex/{name}_{k}.jpg"
        if not os.path.exists(p): return None
        x = t.nodes.new("ShaderNodeTexImage"); x.image = bpy.data.images.load(p, check_existing=True); x.image.colorspace_settings.name = "Non-Color" if data else "sRGB"
        if box: x.projection = "BOX"; x.projection_blend = .25
        t.links.new(vec, x.inputs[0]); return x.outputs[0]
    col = im("diff", False); hs = t.nodes.new("ShaderNodeHueSaturation"); hs.inputs["Saturation"].default_value = sat; t.links.new(col, hs.inputs["Color"])
    if vary: t.links.new(ramp(t, info.outputs["Random"], 0, 1, gain * (1 - vary), gain * (1 + vary)), hs.inputs["Value"])
    else: hs.inputs["Value"].default_value = gain
    mu = t.nodes.new("ShaderNodeMix"); mu.data_type = "RGBA"; mu.blend_type = "MULTIPLY"; mu.inputs[0].default_value = 1; t.links.new(hs.outputs[0], mu.inputs[6]); mu.inputs[7].default_value = (*tint, 1)
    return mu.outputs[2], im("rough", True) if rough is None else None, im("disp", True)
def finish(t, col, ro, hgt, bump=.5, dist=.08, snow=0, metal=0, rough=.7):
    b = t.nodes.new("ShaderNodeBsdfPrincipled"); t.links.new(col, b.inputs["Base Color"]); b.inputs["Metallic"].default_value = metal
    if ro is not None: t.links.new(ro, b.inputs["Roughness"])
    else: b.inputs["Roughness"].default_value = rough
    if hgt is not None: u = t.nodes.new("ShaderNodeBump"); u.inputs["Strength"].default_value = bump; u.inputs["Distance"].default_value = dist; t.links.new(hgt, u.inputs["Height"]); t.links.new(u.outputs[0], b.inputs["Normal"])
    s = b.outputs[0]
    if snow: s = snow_mix(t, s, snow)
    o = next((n for n in t.nodes if n.type == "OUTPUT_MATERIAL"), None) or t.nodes.new("ShaderNodeOutputMaterial"); t.links.new(s, o.inputs[0])
def mat(name, size=2, snow=0, bump=.6, dist=.06, metal=0, **k):
    key = json.dumps([name, size, snow, bump, metal, k])
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new(name); t, ns, _ = nodes(m); [ns.remove(n) for n in list(ns)]
    c, r, h = pbr(t, name, size, **k); finish(t, c, r, h, bump, dist, snow, metal, k.get("rough") or .7); MATS[key] = m; return m
def plain(col, rough=.6, metal=0, emit=0, snow=0):
    key = f"p{col}{rough}{metal}{emit}{snow}"
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new("p"); t, ns, _ = nodes(m); [ns.remove(n) for n in list(ns)]; b = ns.new("ShaderNodeBsdfPrincipled"); b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if emit: b.inputs["Emission Color"].default_value = (*col, 1); b.inputs["Emission Strength"].default_value = emit
    s = snow_mix(t, b.outputs[0], snow) if snow else b.outputs[0]; o = ns.new("ShaderNodeOutputMaterial"); t.links.new(s, o.inputs[0]); MATS[key] = m; return m

# ───────── Formas ─────────
def rough_block(rough=.06, bev=.12, seed=0, cuts=5):
    """Sillar unitario con cantos gastados."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=bev, segments=2, profile=.6, affect="EDGES"); bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > .3], cuts=cuts, use_grid_fill=True)
    for v in bm.verts: d = N.noise(v.co * 2.1 + Vector((seed * 9.1, seed * 3.3, 0))) * rough * 1.6 + N.noise(v.co * 6 + Vector((0, seed * 7.7, 0))) * rough * .5; v.co += v.co.normalized() * d
    me = bpy.data.meshes.new("b"); bm.to_mesh(me); bm.free(); me.shade_smooth(); return me
def blocks(m, n=8, **k):
    l = [rough_block(seed=i, **k) for i in range(n)]; [b.materials.append(m) for b in l]; return l
def box(l, w, h, m, loc=(0, 0, 0), rot=(0, 0, 0), bev=.03, seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(l, w, h), verts=bm.verts)
    if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, l / 3, w / 3, h / 3), segments=seg, affect="EDGES")
    me = bpy.data.meshes.new("x"); bm.to_mesh(me); bm.free(); me.materials.append(m)
    if bev: me.shade_smooth(); me.set_sharp_from_angle(angle=rad(50))
    return add(me, (loc[0], loc[1], loc[2] + h / 2), rot)
def cyl(r, h, m, loc=(0, 0, 0), rot=(0, 0, 0), n=40, r2=None, bev=.02):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if bev: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if not e.is_contiguous or e.calc_face_angle(0) > .8], offset=bev, segments=2, affect="EDGES")
    me = bpy.data.meshes.new("c"); bm.to_mesh(me); bm.free(); me.materials.append(m); me.shade_smooth(); me.set_sharp_from_angle(angle=rad(40)); return add(me, (loc[0], loc[1], loc[2] + h / 2), rot)
def surface(w, h, m, f=None, step=.06, z=0, mask=None):
    """Malla de terreno; f(x, y) da la altura y mask descarta celdas."""
    nx, ny = max(2, int(w / step)), max(2, int(h / step)); vs = []; keep = {}; fs = []
    for j in range(ny + 1):
        for i in range(nx + 1): x, y = (i / nx - .5) * w, (j / ny - .5) * h; vs.append((x, y, z + (f(x, y) if f else 0)))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            if mask and not mask(*vs[a][:2]): continue
            fs.append((a, a + 1, a + nx + 2, a + nx + 1))
    me = bpy.data.meshes.new("s"); me.from_pydata(vs, [], fs); me.materials.append(m); me.shade_smooth(); return add(me)
def model(name, snow=0, part=None):
    """Malla unida de un modelo, centrada, con la base en 0 y lado mayor en planta igual a 1."""
    key = (name, snow, part)
    if key in MODELS: return MODELS[key]
    pre = set(bpy.data.objects); pm = set(bpy.data.materials); bpy.ops.import_scene.gltf(filepath=f"{SRC}/mod/{name}/{name}.gltf"); new = [o for o in bpy.data.objects if o not in pre]; out = []
    dg = bpy.context.evaluated_depsgraph_get(); roots = sorted((o for o in new if o.type == "MESH"), key=lambda o: o.name)
    if part is not None: roots = [roots[part % len(roots)]]
    bm = bmesh.new(); ms = []
    for o in roots:
        me = o.data.copy(); me.transform(o.matrix_world); off = len(ms); ms += list(me.materials); 
        for p in me.polygons: p.material_index += off
        bm.from_mesh(me)
    [bpy.data.objects.remove(o) for o in new]; xs = [v.co for v in bm.verts]; lo = Vector([min(c[i] for c in xs) for i in range(3)]); hi = Vector([max(c[i] for c in xs) for i in range(3)]); s = 1 / max(hi.x - lo.x, hi.y - lo.y)
    bmesh.ops.transform(bm, matrix=Matrix.Scale(s, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))), verts=bm.verts); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); [me.materials.append(x) for x in ms]
    if snow:
        for x in {m for m in ms if m}:
            t = x.node_tree; o = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL"); l = o.inputs[0].links
            if l: t.links.new(snow_mix(t, l[0].from_socket, snow), o.inputs[0])
    MODELS[key] = me; me["dims"] = [(hi.x - lo.x) * s, (hi.y - lo.y) * s, (hi.z - lo.z) * s]; return me
def put(name, x, y, size, z=0, deg=None, snow=0, tilt=0, flat=1, part=None): return add(model(name, snow, part), (x, y, z), (random.uniform(-tilt, tilt), random.uniform(-tilt, tilt), rad(random.uniform(0, 360) if deg is None else deg)), (size, size, size * flat))
def catcher(w, h, z=-.07):  # por debajo de todo: coplanario con el agua daría manchas negras
    me = bpy.data.meshes.new("k"); me.from_pydata([(-w, -h, z), (w, -h, z), (w, h, z), (-w, h, z)], [], [(0, 1, 2, 3)]); o = add(me); o.is_shadow_catcher = True; return o
def fb(x, y, s=1.0, o=4): return N.fractal(Vector((x * s, y * s, 3.7)), .9, 2.1, o)

# ───────── Ambientaciones ─────────
STONE = {"fg2": dict(name="worn_rock_natural_01", size=3, snow=.42, vary=.28, sat=.28, gain=.72, tint=(.86, .94, 1)), "fg1": dict(name="sandstone_cracks", size=2.6, snow=0, vary=.3, sat=.38, gain=.66, tint=(1, .95, .86)), "sg": dict(name="concrete_panels", size=5, vary=.2, sat=.4, gain=.85)}
stone = lambda g, **k: mat(**{**STONE[g], **k})
SNOW = {"fg2": .42, "fg1": 0, "sg": 0}
R = random.uniform
def spin(): return [R(0, 6.3) for _ in range(3)]
def debris(B, n, place, a=.06, b=.24, z=0):
    for _ in range(n): s = R(a, b); x, y = place(); add(random.choice(B), (x, y, z + s * .3), spin(), (s * R(1, 1.7), s, s * R(.6, 1)))
def ruin(B, l, w, top, course=.3, rows=2, out=.1):
    """Muro de sillares en hiladas, comido por arriba. top(x) = altura."""
    z = 0
    while z < 3.2:
        for r in range(rows):
            x = -l / 2 - R(0, .35); y0 = (r - (rows - 1) / 2) * w / rows
            while x < l / 2 - .06:
                k = min(R(.34, .74), l / 2 + .04 - x); c = max(x + k / 2, -l / 2 + k / 2 - .04)
                if z < top(c) + R(-.12, .12): add(random.choice(B), (c, y0 + R(-.018, .018), z + course / 2), (R(-.04, .04), R(-.04, .04), R(-.05, .05)), (k * .985, w / rows * R(.95, 1.06), course * 1.04))
                x += k
        z += course
def roll(seed):
    st = seed
    def f(): nonlocal st; st = st * 16807 % 2147483647; return (st - 1) / 2147483646
    return f
def outline(v, r):
    """El mismo contorno que calcula maps.mjs para la variante v."""
    q = roll(v); p = [r * (.8 + q() * .32) for _ in range(14)]; pts = [(p[i] * math.cos(rad(i / 14 * 360)), -p[i] * math.sin(rad(i / 14 * 360))) for i in range(14)]
    def edge(x, y): # 1 en el centro, 0 en el borde, negativo fuera
        a = (-math.atan2(y, x)) % (2 * math.pi) / (2 * math.pi) * 14; i = int(a) % 14; j = (i + 1) % 14; (x1, y1), (x2, y2) = pts[i], pts[j]; d = math.hypot(x, y) or 1e-6; ux, uy = x / d, y / d; den = ux * (y2 - y1) - uy * (x2 - x1); R_ = abs((x1 * (y2 - y1) - y1 * (x2 - x1)) / (den or 1e-6)); return 1 - d / R_
    return pts, edge
def inside(edge, r, lo=.05, hi=1): # punto al azar dentro del contorno
    while True:
        x, y = R(-r * 1.15, r * 1.15), R(-r * 1.15, r * 1.15)
        if lo < edge(x, y) < hi: return x, y
def roof(l, w, hgt, m, tile=(.30, .26), hole=None, over=.16, ridge=None, jit=.03):
    """Tejado a dos aguas, teja a teja; el caballete corre por x."""
    T = [box(tile[0] * .97, tile[1] * 1.45, .045, m, (0, 0, -50), bev=.012, seg=1).data for _ in range(1)]; W = w / 2 + over; slope = math.atan2(hgt, W); S = math.hypot(W, hgt); n = int(S / tile[1]) + 1; c = int((l + 2 * over) / tile[0])
    for s in (-1, 1):
        for j in range(n):
            d = S - (j + .5) * S / n; y = s * math.cos(slope) * d; z = 1.6 + hgt - math.sin(slope) * d
            for i in range(c + 1):
                x = -l / 2 - over + (i + (.5 if j % 2 else 0)) * tile[0]
                if x > l / 2 + over or (hole and hole(x, y)) or random.random() < .012: continue
                add(random.choice(T), (x + R(-jit, jit) * .4, y, z + .03 + R(0, .012)), (-s * (slope - .10) + R(-jit, jit), R(-jit, jit), R(-jit, jit) * 1.4), 1)
    x = -l / 2 - over
    while x < l / 2 + over: k = R(.34, .46); add(rough_block(seed=int(x * 9), bev=.2), (x + k / 2, 0, 1.6 + hgt + .04), (0, 0, R(-.04, .04)), (k, .2, .12), ridge or m); x += k * .97
def tiles_mat(g, i=0): return mat("rock_face", 2.4, snow=.46, vary=.35, sat=.2, gain=.42, tint=(.82, .95, 1.15)) if g == "fg2" else mat("clay_roof_tiles_03" if i % 2 == 0 else "roof_planks", 2.4, vary=.34, sat=.85, gain=.72)
def wood(g, **k): return mat("weathered_planks" if g == "fg2" else "old_planks_02", 1.8, snow=SNOW[g] * .75, vary=.3, sat=.8 if g == "fg1" else .5, gain=.8, **k)
def planks(l, w, m, z=0, bw=.24, along="x", keep=None, th=.06, gap=.985):
    n = max(1, round((w if along == "x" else l) / bw)); bw = (w if along == "x" else l) / n
    for i in range(n):
        o = -(w if along == "x" else l) / 2 + (i + .5) * bw; L = l if along == "x" else w; a = -L / 2
        while a < L / 2 - .05:
            k = min(R(1.1, 2.4), L / 2 - a); c = a + k / 2; x, y = (c, o) if along == "x" else (o, c)
            if not keep or keep(x, y): box(k * .992, bw * gap, th, m, (x, y, z + R(-.012, .012)), (0, R(-.01, .01), (0 if along == "x" else math.pi / 2) + R(-.012, .012)), bev=.014, seg=1)
            a += k
# metal de Stargrave
def steel(kind="a", **k):
    if kind == "a": k = {"sat": .14, "tint": (.88, .97, 1.04), "gain": 1.15, "metal": .1, **k}
    if kind == "e": k = {"sat": .12, "tint": (1.5, 1.3, 1.15), **k}
    return mat({"a": "metal_plate", "b": "rusty_painted_metal", "c": "blue_metal_plate", "d": "green_metal_rust", "e": "blue_metal_plate"}[kind], k.pop("size", 3), bump=.35, metal=k.pop("metal", .35), **{"vary": .1, "gain": .85, **k})
def hazard(l, w, loc, rot=0, n=None):
    n = n or max(3, int(l / .16)); [box(l / n * .98, w, .014, plain((.75, .5, .03) if i % 2 else (.03, .03, .03), .6), (loc[0] + math.cos(rot) * (i + .5 - n / 2) * l / n, loc[1] + math.sin(rot) * (i + .5 - n / 2) * l / n, loc[2]), (0, 0, rot), bev=0) for i in range(n)]
def lamp(x, y, z, r=.05, col=(1, .55, .15), e=9): cyl(r, .04, plain(col, emit=e), (x, y, z), n=16, bev=0); cyl(r * 1.5, .025, steel("a"), (x, y, z), n=20)

P = {}
def piece(f): P[f.__name__] = f; return f
def variants(*v): return lambda f: (f.__dict__.update(v=v), f)[1]

@piece
@variants(("fg2", 15), ("fg2", 22), ("fg2", 30), ("fg2", 40), ("fg1", 15), ("fg1", 22), ("fg1", 30), ("fg1", 40), ("sg", 15), ("sg", 22), ("sg", 30), ("sg", 40))
def muro(g, k):
    L = k / 10
    if g == "sg":
        m, d = steel("a", tint=(.8, .88, .9)), steel("e", gain=.55); box(L, .4, 2.6, m, bev=.04); box(L - .1, .5, .3, d, bev=.05); n = max(2, round(L / .75))
        for i in range(n + 1): x = -L / 2 + .07 + i * (L - .14) / n; box(.13, .5, 2.72, d, (x, 0, 0), bev=.03)
        for i in range(n): x = -L / 2 + .07 + (i + .5) * (L - .14) / n; box((L - .14) / n - .22, .24, .03, steel("c" if i % 2 else "e", gain=.8), (x, 0, 2.6), bev=.02); random.random() < .5 and lamp(x, 0, 2.63, .035, (.25, .9, 1), 7)
        cyl(.045, L - .2, steel("b"), (0, .14, 2.62 - (L - .2) / 2), (0, math.pi / 2, 0), 14); [hazard(.22, .07, (s * (L / 2 - .07), 0, 2.725), math.pi / 2, 5) for s in (-1, 1)]
    else:
        B = blocks(stone(g)); a, b = R(0, 50), R(.5, .9); ruin(B, L, .5, lambda x: 2.0 + fb(x + a, k, b) * 1.7 - max(0, abs(x) - L / 2 + .5) * .9)
        debris(B, int(L * 9), lambda: (R(-L / 2 - .1, L / 2 + .1), random.choice((-1, 1)) * (.27 + abs(random.gauss(0, .1)))), .05, .2)
        if g == "fg1": [put("grass_medium_01", R(-L / 2, L / 2), random.choice((-1, 1)) * R(.28, .4), R(.2, .32), part=random.randrange(9)) for _ in range(int(L * 3))]
    return L + .9, 1.5
@piece
@variants(("fg2", 1), ("fg2", 2), ("fg1", 1), ("fg1", 2), ("sg", 1), ("sg", 2))
def bajo(g, v):
    if g == "sg":
        m = mat("cracked_concrete", 2.5, gain=.85, sat=.5); 
        for i in range(2 if v == 1 else 3): n = 2 if v == 1 else 3; l = 3 / n; x = -1.5 + (i + .5) * l; o = box(l - .05, .46, .25, m, (x, R(-.02, .02), 0), (0, 0, R(-.03, .03)), bev=.05); box(l - .07, .2, .55, m, (x, 0, .25), bev=.06); hazard(l - .2, .15, (x, 0, .8)) if (i + v) % 2 else None
    else:
        B = blocks(stone(g)); a = R(0, 50); ruin(B, 3, .5, lambda x: .72 + fb(x + a, v, 1.1) * .7, .24); debris(B, 34, lambda: (R(-1.6, 1.6), random.choice((-1, 1)) * (.26 + abs(random.gauss(0, .13)))), .05, .22)
        if g == "fg1": [put("grass_medium_01", R(-1.5, 1.5), random.choice((-1, 1)) * R(.26, .42), R(.2, .34), part=random.randrange(9)) for _ in range(12)]
    return 3.9, 1.5
@piece
@variants(("fg2", 1), ("fg2", 2), ("fg1", 1), ("fg1", 2), ("sg", 1), ("sg", 2))
def edificio(g, v):
    if g == "sg":
        m, d = steel("c" if v == 1 else "b", size=4, gain=.9), steel("a", gain=.6); box(4, 3, 2.7, m, bev=.12, seg=3); [box(.1, 3.04, 2.76, d, (x, 0, 0), bev=.03) for x in (-1.95, -.65, .65, 1.95)]; [box(4.04, .1, 2.76, d, (0, y, 0), bev=.03) for y in (-1.45, 1.45)]
        box(1.05, .95, .1, steel("e"), (-1.3, .7, 2.7), bev=.03); cyl(.36, .1, d, (-1.3, .7, 2.8), n=32); cyl(.27, .06, steel("b"), (-1.3, .7, 2.88), n=32); hazard(.9, .08, (-1.3, .24, 2.8))
        put("exterior_aircon_unit", .1, .75, .85, 2.7, 0); put("exterior_aircon_unit", .1, -.75 if v == 1 else .1, .85, 2.7, 180); box(.95, 2.3, .22, steel("a", tint=(.9, .9, .85)), (1.3, 0, 2.7), bev=.05); [box(.8, .06, .02, plain((.02, .02, .02)), (1.3, -1 + i * .16, 2.92), bev=0) for i in range(13)]
        for y in (-1.1, -.9, -.7): cyl(.06, 1.1, steel("b" if y < -1 else "a"), (-1.2, y, 2.76 - .55 + .02), (0, math.pi / 2, 0), 16)
        [lamp(x, y, 2.76, .05, (1, .35, .1)) for x in (-1.85, 1.85) for y in (-1.35, 1.35)]; return 4.8, 3.8
    B = blocks(stone(g)); W = wood(g); t = tiles_mat(g, v); hx, hy = (1.0, .75) if v == 1 else (-1.1, -.7); h = lambda x, y: math.hypot((x - hx) * .9, y - hy) < .52 + fb(x * 2, y * 2 + v) * .55
    box(3.7, 2.7, 1.5, plain((.012, .011, .012), 1)); roof(4 - .2, 3 - .2, 1.15, t, hole=h, ridge=stone(g))
    for i in range(12): x = -1.9 + i * .345; [box(.09, 1.75, .1, W, (x, s * .74, 1.98), (-s * .655, 0, R(-.03, .03)), bev=.015) for s in (-1, 1)]
    cx, cy = (-1.2, -.7) if v == 1 else (1.2, .75); [ruin2(B, cx, cy, z) for z in range(7)]; cyl(.13, .03, plain((.01, .01, .01), 1), (cx, cy, 3.02), n=20)
    if v == 2: [box(R(.5, .9), .16, .05, W, (hx + R(-.5, .5), hy + R(-.4, .4), 2.3), (R(-.3, .3), R(-.3, .3), R(0, 3))) for _ in range(5)]
    return 4.9, 3.9
def ruin2(B, cx, cy, z):
    for i in range(8): a = i / 8 * 6.283 + z * .4; add(random.choice(B), (cx + .23 * math.cos(a), cy + .23 * math.sin(a), 1.6 + z * .21), (0, 0, a + 1.57), (.2, .16, .22))
@piece
@variants(("fg2", 1), ("fg1", 1), ("sg", 1))
def torre(g, v):
    if g == "sg":
        m, d = steel("a", tint=(.95, .92, .84), size=4), steel("e", gain=.55); cyl(1.52, 5, m, n=72, bev=.1); [cyl(1.6, .16, d, (0, 0, z), n=72, bev=.04) for z in (.1, 4.9)]; cyl(1.15, .1, steel("c"), (0, 0, 5.03), n=64, bev=.03); [box(1.02, .09, .1, d, (.98 * math.cos(a), .98 * math.sin(a), 5.02), (0, 0, a), bev=.02) for a in [i / 10 * 6.283 for i in range(10)]]
        dish = cyl(.12, .3, d, (0, 0, 5.1), n=48, r2=.78, bev=0); cyl(.7, .02, plain((.75, .77, .74), .5), (0, 0, 5.36), n=48, bev=0); cyl(.05, .5, d, (0, 0, 5.36)); [cyl(.02, .74, d, (.33 * math.cos(a), .33 * math.sin(a), 5.2), (0, .85, a)) for a in (0, 2.1, 4.2)]; lamp(0, 0, 5.86, .07, (1, .2, .08), 12)
        [lamp(1.4 * math.cos(a), 1.4 * math.sin(a), 5.06, .05, (.25, .9, 1)) for a in [i / 5 * 6.283 for i in range(5)]]; return 4, 4
    B = blocks(stone(g)); W = wood(g)
    for z in range(3):
        for r, n in ((1.44, 22), (1.14, 17)):
            for i in range(n): a = (i + .5 * (z % 2)) / n * 6.283; add(random.choice(B), (r * math.cos(a), r * math.sin(a), 4.3 + z * .3), (0, 0, a + 1.57), (r * 6.283 / n * .98, .31, .31))
    for i in range(22):
        if i % 4 < 2 and i not in (9,): a = i / 22 * 6.283; [add(random.choice(B), (1.44 * math.cos(a), 1.44 * math.sin(a), 5.2 + k * .27), (0, 0, a + 1.57), (.4, .3, .28)) for k in range(2)]
    cyl(1.05, .1, plain((.02, .018, .016), 1), (0, 0, 4.2)); planks(2.1, 2.1, W, 4.4, .2, keep=lambda x, y: math.hypot(x, y) < 1.04 and not (x > .3 and -.75 < y < -.15)); box(.62, .6, .05, W, (.62, -.45, 4.36), (0, .5, .1)); put("wine_barrel_01", -.45, .5, .42, 4.46, snow=SNOW[g]); put("wooden_crate_02", -.6, -.3, .4, 4.46, 20, snow=SNOW[g]); debris(B, 16, lambda: (random.choice((-1, 1)) * R(1.62, 1.8), R(-.9, .9)), .06, .2)
    return 4, 4
@piece
@variants(("fg2", 1), ("fg1", 1), ("sg", 1))
def columna(g, v):
    if g == "sg":
        d = steel("e", gain=.6); cyl(.48, .3, d, n=8, bev=.04); cyl(.36, 2.7, steel("a"), n=40, bev=.04); cyl(.42, .1, d, (0, 0, 2.4), n=40); cyl(.27, .04, plain((.2, .9, 1), emit=5), (0, 0, 2.7), n=36, bev=0); cyl(.2, .1, d, (0, 0, 2.7), n=36); [box(.1, .16, 2.5, d, (.4 * math.cos(a), .4 * math.sin(a), 0), (0, 0, a)) for a in (0, 1.57, 3.14, 4.71)]; return 1.8, 1.8
    m = stone(g, vary=.1); B = blocks(m); box(.98, .98, .28, m, bev=.06); 
    bm = bmesh.new(); n = 80; vs = [[bm.verts.new(((.37 - .035 * abs(math.sin(i / n * 6.283 * 9))) * math.cos(i / n * 6.283), (.37 - .035 * abs(math.sin(i / n * 6.283 * 9))) * math.sin(i / n * 6.283), z)) for i in range(n)] for z in (.28, 2.4)]; [bm.faces.new((vs[0][i], vs[0][(i + 1) % n], vs[1][(i + 1) % n], vs[1][i])) for i in range(n)]; bm.faces.new(vs[1]); me = bpy.data.meshes.new("f"); bm.to_mesh(me); bm.free(); me.materials.append(m); add(me); cyl(.42, .12, m, (0, 0, .28), n=48, bev=.05); cyl(.27, .05, m, (.02, -.01, 2.4), n=30, bev=.02)
    debris(B, 14, lambda: (lambda a: (.6 * math.cos(a), .6 * math.sin(a)))(R(0, 6.3)), .06, .2); return 1.9, 1.9
@piece
@variants(("fg2", 1), ("fg2", 2), ("fg1", 1), ("fg1", 2), ("sg", 1), ("sg", 2))
def cajas(g, v):
    s = SNOW[g] * .8
    if g == "sg":
        if v == 1: put("wooden_military_crate", -.3, .12, .8, deg=0); put("plastic_crate_01", .38, .2, .5, deg=8); put("metal_jerrycan_green", .5, -.3, .3, deg=60); put("old_military_crate", -.15, -.3, .62, deg=4); put("plastic_crate_02", -.2, .1, .42, .36, 20)
        else: [box(.62, .44, .5, steel(k, size=1.6), (x, y, z), (0, 0, r), bev=.03) for k, x, y, z, r in (("b", -.34, .22, 0, .03), ("c", .33, .24, 0, -.05), ("d", -.32, -.26, 0, -.04), ("b", .36, -.24, 0, .08), ("c", -.05, .1, .5, .35))]; [box(.66, .05, .02, plain((.03, .03, .03)), (x, y, .5), (0, 0, r)) for x, y, r in ((.33, .24, -.05), (-.32, -.26, -.04), (.36, -.24, .08))]
    elif v == 1: put("wooden_crate_01", -.32, .13, .72, deg=4, snow=s); put("wooden_crate_02", .35, -.12, .66, deg=-12, snow=s); put("wine_barrel_01", .42, .33, .3, deg=0, snow=s); put("wooden_bucket_01", -.35, -.36, .28, snow=s)
    else: put("wooden_crate_02", -.35, -.05, .72, deg=93, snow=s); put("wine_barrel_01", .15, .25, .4, deg=10, snow=s); put("wine_barrel_01", .52, .05, .38, deg=80, snow=s); put("wooden_bucket_01", .28, -.28, .28, snow=s); put("wooden_crate_01", -.32, 0, .42, .42, 30, snow=s)
    return 2.2, 1.8
@piece
@variants(("fg2", 1), ("fg1", 1), ("sg", 1), ("sg", 2), ("sg", 3))
def contenedor(g, v):
    if g != "sg":
        W = wood(g); box(3.8, 1.6, 1, plain((.02, .018, .016), 1))
        for s in (-1, 1):
            for i in range(18): box(.235, 1.0, .05, W, (-1.99 + (i + .5) * 4.06 / 18, s * .43, 1.62 + R(0, .02)), (-s * .42, 0, R(-.015, .015)), bev=.012, seg=1)
            [box(4.1, .08, .06, W, (0, s * y, z), bev=.01) for y, z in ((.2, 1.9), (.72, 1.66))]
        box(4.15, .14, .1, W, (0, 0, 1.9)); return 4.9, 2.7
    m = steel(["b", "c", "d"][v - 1], size=3.4, metal=.15, sat=1.1); d = steel("e", gain=.5); box(3.86, 1.66, 1.9, m, bev=.02); n = 26; [box(.075, 1.56, .05, m, (-1.82 + i * 3.64 / (n - 1), 0, 1.9), bev=.02) for i in range(n)]; [box(4, .1, 2, d, (0, s * .85, 0), bev=.02) for s in (-1, 1)]; [box(.1, 1.8, 2, d, (s * 1.95, 0, 0), bev=.02) for s in (-1, 1)]; [box(.24, .24, 2.05, steel("a"), (a * 1.88, b * .78, 0), bev=.03) for a in (-1, 1) for b in (-1, 1)]
    [box(.34 - .08 * i, .07, .012, plain((.62, .62, .56), .8), (-1.35, .45 - i * .13, 1.95), bev=0) for i in range(3)]; box(.5, .5, .02, steel("e", gain=.7), (.6, -.3, 1.95), bev=.02); hazard(1.5, .12, (1.86, 0, 2.01), math.pi / 2, 9); return 4.9, 2.7
def patch(v, w, h, amp=.5): return lambda x, y: max(abs(x) / (w / 2), abs(y) / (h / 2)) < .97 - max(0, fb(x + v * 9, y, .9) * amp + .12)
@piece
@variants(("fg2", 1), ("fg2", 2), ("fg1", 1), ("fg1", 2), ("sg", 1), ("sg", 2))
def piso(g, v):
    """Interior de una casa de 5 × 4,4; las paredes van aparte."""
    s = SNOW[g] * .6
    if g == "sg":
        box(4.7, 4.1, .03, steel("e", gain=.45)); [box(.74, .74, .03, steel(random.choice("aace"), size=2.5, gain=R(.6, .8)), (-1.95 + i * .78, -1.56 + j * .78, .03), bev=.012, seg=1) for i in range(6) for j in range(5) if random.random() < .97]
        box(1.3, .5, .45, steel("c"), (-1.4, 1.65, .03), bev=.05); [box(.34, .2, .02, plain(c, emit=3), (-1.8 + i * .4, 1.68, .48), bev=.01) for i, c in enumerate(((.1, .8, .9), (.9, .5, .1), (.1, .8, .9)))]; put("wooden_military_crate", 1.7, 1.5, .8, .06, 0); put("industrial_storage_cart", 1.75, -1.3, .8, .06, 90); put("portable_generator", -1.8, -1.5, .7, .06, 90); hazard(1.4, .09, (0, -1.95, .06)); hazard(1.4, .09, (0, 1.95, .06)); put("metal_toolbox", .7, .3, .3, .06)
    else:
        B = blocks(stone(g)); W = wood(g)
        if v == 1: planks(4.7, 4.1, W, 0, .23, keep=patch(v, 4.7, 4.1))
        else: planks_stone(g, 4.7, 4.1, patch(v + 3, 4.7, 4.1))
        put("wooden_table_02" if v == 1 else "round_wooden_table_01", .9, -.75, 1.1 if v == 1 else .9, .06, 20, snow=s); put("wine_barrel_01", -1.95, 1.6, .42, .06, snow=s); put("wooden_crate_01", 1.9, 1.5, .6, .06, 8, snow=s); put("GothicBed_01", -1.55, -1.1, 1.25, .06, 90, snow=s) if v == 1 else put("stone_fire_pit", -1.5, -1.1, .9, .05, snow=s); debris(B, 60, lambda: (R(-2.1, 2.1), R(-1.8, 1.8)), .05, .2, .04); debris(B, 26, lambda: (R(1, 2.2), R(.4, 1.8)), .1, .32, .05); [box(R(.8, 1.8), .11, .11, W, (R(-1.2, 1.2), R(-.2, 1.3), .08), (0, R(-.08, .02), R(0, 3))) for _ in range(4)]
    return 5.4, 4.8
def planks_stone(g, w, h, keep, m=None):
    m = m or stone(g, vary=.22); B = [rough_block(seed=i, bev=.06, rough=.03) for i in range(8)]; [b.materials.append(m) for b in B]; y = -h / 2
    while y < h / 2 - .1:
        d = R(.38, .56); d = min(d, h / 2 - y); x = -w / 2 - R(0, .3)
        while x < w / 2: l = R(.4, .85); c = x + l / 2; (keep(c, y + d / 2) and abs(c) + l / 2 < w / 2 + .2) and add(random.choice(B), (c, y + d / 2, .02 + R(-.015, .015)), (R(-.02, .02), R(-.02, .02), R(-.02, .02)), (l * .965, d * .95, .09)); x += l
        y += d
@piece
@variants(("fg2", 1), ("fg1", 1), ("sg", 1))
def rincon(g, v):
    """Suelo y cascotes al abrigo de una esquina en ruinas de 4 × 3,5."""
    k = lambda x, y: x / 3.6 + .5 + (.5 - y / 3.2) * -1 + 1 > 0 and (x + 1.9) / 3.8 + (1.6 - y) / 3.3 < .92 + fb(x, y, .8) * .5
    if g == "sg": [box(.74, .74, .03, steel(random.choice("aace"), size=2.5, gain=R(.6, .8)), (-1.5 + i * .78, 1.2 - j * .78, 0), (0, 0, R(-.02, .02)), bev=.012, seg=1) for i in range(5) for j in range(4) if i + j < 5]; put("Barrel_01", -1.45, 1.2, .42); put("Barrel_02", -1.0, 1.32, .4); put("old_tyre", -1.4, .5, .55); put("plastic_crate_01", -.3, 1.2, .5, deg=6)
    else: B = blocks(stone(g)); W = wood(g); planks_stone(g, 3.7, 3.2, k); debris(B, 60, lambda: (-1.7 + abs(random.gauss(0, 1)), 1.4 - abs(random.gauss(0, .9))), .06, .3, .03); [box(R(.8, 1.6), .1, .1, W, (R(-1.4, .2), R(0, 1.2), .12), (0, R(-.1, .1), R(0, 3))) for _ in range(3)]; put("wine_barrel_01", -1.45, 1.1, .42, .04, snow=SNOW[g])
    return 4.6, 4
@piece
@variants(*[(g, v) for g in ("fg2", "fg1", "sg") for v in (1, 2, 3)])
def escombro(g, v):
    r = 2; pts, e = outline(v, r); B = blocks(stone(g) if g != "sg" else mat("cracked_concrete", 2.4, vary=.2, gain=.8, sat=.5)); top = lambda x, y: max(0, e(x, y)) ** .7 * .75
    base = mat({"fg2": "gravel_floor", "fg1": "rocks_ground_02", "sg": "gravel_floor"}[g], 2.4, snow=SNOW[g], gain=.75, sat=.6, coords="World"); surface(4.8, 4.8, base, lambda x, y: top(x, y) * .55 + fb(x, y, 2) * .06 - .05, .03, mask=lambda x, y: e(x, y) > -.02 + fb(x, y, 2.2) * .12)
    for n, a, b in ((150, .06, .16), (110, .15, .32), (34, .3, .55)):
        for _ in range(n): x, y = inside(e, r, .02 if b < .2 else .1 if b < .4 else .22); s = R(a, b); add(random.choice(B), (x, y, top(x, y) * .55 + s * .2), spin() if b < .4 else (R(-.5, .5), R(-.5, .5), R(0, 6)), (s * R(1, 1.6), s, s * R(.6, .9)))
    if g == "sg": [put(n, *inside(e, r, .25), z, .25, tilt=.5) for n, z in (("old_tyre", .6), ("Barrel_02", .45), ("Barrel_01", .45), ("old_tyre", .5))]; [cyl(.05, R(.8, 1.7), steel("b"), (*inside(e, r, .3), 0), (math.pi / 2 + R(-.2, .2), 0, R(0, 6)), 12) for _ in range(6)]; [box(R(.5, .9), R(.4, .7), .03, steel(random.choice("bcd")), (*inside(e, r, .3), .45), (R(-.4, .4), R(-.4, .4), R(0, 3))) for _ in range(6)]
    else: W = wood(g); [box(R(.7, 1.7), .12, .12, W, (*inside(e, r, .3), .5), (R(-.2, .2), R(-.25, .25), R(0, 3))) for _ in range(7)]
    return 5, 5
@piece
@variants(*[(g, v) for g in ("fg2", "fg1", "sg") for v in (1, 2, 3)])
def maleza(g, v):
    r = 1.4; pts, e = outline(v, r); s = SNOW[g] * .9
    if g == "sg":
        surface(3.4, 3.4, mat("red_sand", 2, sat=.8, gain=.75, coords="World"), lambda x, y: max(0, e(x, y)) * .12, .025, mask=lambda x, y: e(x, y) > .02 + fb(x, y, 2.4) * .2)
        for n, k, a, b, lo in (("quiver_tree_02", 3, .8, 1.1, .3), ("searsia_burchellii", 9, .5, .8, .12), ("fern_02", 16, .4, .65, .05), ("weed_plant_02", 12, .3, .5, .02)): [put(n, *inside(e, r, lo), R(a, b), part=random.randrange(6)) for _ in range(k)]
        for m in {m for me in MODELS.values() for m in me.materials if m}: tintmat(m, (.62, .9, 1.25), .9)
    else:
        surface(3.4, 3.4, mat("brown_mud_leaves_01" if g == "fg1" else "forest_ground_04", 2, snow=s, gain=.6, coords="World"), lambda x, y: max(0, e(x, y)) * .1, .025, mask=lambda x, y: e(x, y) > .02 + fb(x, y, 2.4) * .2)
        L = (("fir_sapling_medium", 5, .8, 1.15, .28), ("shrub_02", 12, .5, .8, .12), ("dry_branches_medium_01", 5, .5, .9, .1), ("shrub_04", 9, .4, .7, .06)) if g == "fg2" else (("shrub_03", 9, .6, 1, .2), ("shrub_04", 12, .5, .85, .1), ("fern_02", 12, .4, .65, .05), ("grass_medium_01", 34, .22, .4, .0), ("weed_plant_02", 9, .3, .5, .02))
        for n, k, a, b, lo in L: [put(n, *inside(e, r, lo), R(a, b), snow=s, part=random.randrange(6)) for _ in range(k)]
        [tintmat(m, (.5, .62, .42)) for m in {m for k, me in MODELS.items() if k[0] == "shrub_03" for m in me.materials if m}]
    return 3.8, 3.8
def tintmat(m, c, sat=1):
    t = m.node_tree
    for b in [n for n in t.nodes if n.type == "BSDF_PRINCIPLED"]:
        i = b.inputs["Base Color"]
        if i.links: x = t.nodes.new("ShaderNodeMix"); x.data_type = "RGBA"; x.blend_type = "MULTIPLY"; x.inputs[0].default_value = 1; t.links.new(i.links[0].from_socket, x.inputs[6]); x.inputs[7].default_value = (*c, 1); t.links.new(x.outputs[2], i)
def water(col, deep, shallow=None, ice=False, vec=None):
    m = bpy.data.materials.new("agua"); t, ns, _ = nodes(m); [ns.remove(n) for n in list(ns)]; b = ns.new("ShaderNodeBsdfPrincipled"); n = noise(t, 1.0, 4, vec and vec(t)); n2 = noise(t, 5.5, 4, vec and vec(t)); c = lerpnode(t, (*deep, 1), (*col, 1), ramp(t, n, .35, .7)); 
    t.links.new(c, b.inputs["Base Color"]); b.inputs["Roughness"].default_value = .18; b.inputs["IOR"].default_value = 1.33; u = ns.new("ShaderNodeBump"); u.inputs["Strength"].default_value = .8; u.inputs["Distance"].default_value = .14; t.links.new(n2, u.inputs["Height"]); t.links.new(u.outputs[0], b.inputs["Normal"]); o = ns.new("ShaderNodeOutputMaterial"); t.links.new(b.outputs[0], o.inputs[0]); return m
WATER = {"fg2": ((.045, .15, .20), (.014, .065, .10)), "fg1": ((.085, .095, .05), (.032, .042, .028)), "sg": ((.03, .18, .19), (.010, .075, .10))}
def pool(g, v, deep):
    r = 2.4; pts, e = outline(v, r); c, d = WATER[g]; k = 1 if deep else 1.5; w = water([x * k for x in c], [x * k * (1 if deep else 1.6) for x in d]); surface(5.6, 5.6, w, None, .05, 0, mask=lambda x, y: e(x, y) > -.03)
    shore = mat({"fg2": "gravel_floor", "fg1": "brown_mud_03", "sg": "red_sand"}[g], 2.6, snow=SNOW[g] and .55, gain=.7, sat=.75, coords="World"); surface(5.8, 5.8, shore, lambda x, y: .12 - max(0, e(x, y) + .02) * 1.5 + fb(x, y, 1.6) * .07 - max(0, -e(x, y) - .02) * 2.2, .03, mask=lambda x, y: -.09 + fb(x, y, 2) * .05 < e(x, y) < .3)
    B = blocks(stone(g) if g != "sg" else mat("rock_boulder_dry", 2.4, gain=.7))
    for _ in range(70): a = R(0, 6.283); q = pts[int(a / 6.283 * 14) % 14]; f = R(.9, 1.03); i = random.randrange(14); p1, p2, h = pts[i], pts[(i + 1) % 14], random.random(); s = R(.06, .26); add(random.choice(B), ((p1[0] * (1 - h) + p2[0] * h) * f, (p1[1] * (1 - h) + p2[1] * h) * f, .06), spin(), (s * 1.4, s, s * .8))
    if not deep: debris(B, 46, lambda: inside(e, r, .12), .08, .3, -.03)
    if g == "fg2":
        ice = mat("snow_field_aerial", 3, gain=.62, tint=(.72, .9, 1), bump=.3, coords="World"); 
        for _ in range(26 if deep else 16):
            x, y = inside(e, r, .1); q = R(.2, .55); n = random.randint(5, 8); bm = bmesh.new(); f = bm.faces.new([bm.verts.new((q * R(.7, 1.1) * math.cos(i / n * 6.283), q * R(.7, 1.1) * math.sin(i / n * 6.283), 0)) for i in range(n)]); ex = bmesh.ops.extrude_face_region(bm, geom=[f]); [setattr(z, "co", z.co + Vector((0, 0, .05))) for z in ex["geom"] if isinstance(z, bmesh.types.BMVert)]; me = bpy.data.meshes.new("i"); bm.to_mesh(me); bm.free(); me.materials.append(ice); add(me, (x, y, -.01 + R(0, .02)))
    if g == "fg1": [put("grass_medium_02", *inside(e, r, -.02, .2), R(.25, .42), part=random.randrange(6)) for _ in range(46)]
    if g == "sg": [put("fern_02", *inside(e, r, -.02, .12), R(.3, .5), part=random.randrange(3)) for _ in range(12)]; [tintmat(m, (.6, .9, 1.3)) for m in {m for me in MODELS.values() for m in me.materials if m}]
    return 6, 6
@piece
@variants(*[(g, v) for g in ("fg2", "fg1", "sg") for v in (1, 2)])
def agua(g, v): return pool(g, v, True)
@piece
@variants(*[(g, v) for g in ("fg2", "fg1", "sg") for v in (1, 2)])
def vado(g, v): return pool(g, v, False)
@piece
@variants(("fg2", 1), ("fg2", 2))
def lava(g, v):
    r = 1.8; pts, e = outline(v, r); m = bpy.data.materials.new("lava"); t, ns, _ = nodes(m); [ns.remove(n) for n in list(ns)]; vo = ns.new("ShaderNodeTexVoronoi"); vo.feature = "DISTANCE_TO_EDGE"; vo.inputs["Scale"].default_value = 1.7; n = noise(t, 1.6, 5); ge = ns.new("ShaderNodeNewGeometry"); ad = ns.new("ShaderNodeVectorMath"); ad.operation = "ADD"; t.links.new(ge.outputs["Position"], ad.inputs[0]); t.links.new(n, ad.inputs[1]); t.links.new(ad.outputs[0], vo.inputs["Vector"]); k = ramp(t, vo.outputs[0], .02, .17, 1, 0)
    em = ns.new("ShaderNodeEmission"); t.links.new(lerpnode(t, (.8, .06, .004, 1), (1, .5, .08, 1), ramp(t, n, .4, .65)), em.inputs[0]); em.inputs[1].default_value = 2.4; cr = ns.new("ShaderNodeBsdfPrincipled"); cr.inputs["Base Color"].default_value = (.02, .014, .012, 1); cr.inputs["Roughness"].default_value = .75; u = ns.new("ShaderNodeBump"); u.inputs["Strength"].default_value = .8; t.links.new(noise(t, 6, 6), u.inputs["Height"]); t.links.new(u.outputs[0], cr.inputs["Normal"]); x = ns.new("ShaderNodeMixShader"); t.links.new(k, x.inputs[0]); t.links.new(cr.outputs[0], x.inputs[1]); t.links.new(em.outputs[0], x.inputs[2]); o = ns.new("ShaderNodeOutputMaterial"); t.links.new(x.outputs[0], o.inputs[0]); surface(4.4, 4.4, m, None, .05, mask=lambda x, y: e(x, y) > -.03)
    B = blocks(mat("burned_ground_01", 2, gain=.4, vary=.2))
    for _ in range(150): i = random.randrange(14); p1, p2, h = pts[i], pts[(i + 1) % 14], random.random(); f = R(.92, 1.06); s = R(.08, .34); add(random.choice(B), ((p1[0] * (1 - h) + p2[0] * h) * f, (p1[1] * (1 - h) + p2[1] * h) * f, .04), spin(), (s * 1.3, s, s * .8))
    return 4.6, 4.6
@piece
@variants(("fg2", 1), ("fg1", 1), ("sg", 1))
def puente(g, v):
    if g == "sg":
        g_ = steel("e", gain=.5); [box(2.1, .035, .05, g_, (0, -2.05 + i * .1, .4), bev=0) for i in range(42)]; [box(.05, 4.2, .1, g_, (-.95 + i * .38, 0, .36), bev=0) for i in range(6)]; [box(.17, 4.2, .28, steel("b"), (s * 1.11, 0, .34), bev=.04) for s in (-1, 1)]; [hazard(4.1, .09, (s * 1.11, 0, .625), math.pi / 2, 26) for s in (-1, 1)]; [lamp(s * 1.11, y, .63, .045, (.25, .9, 1)) for s in (-1, 1) for y in (-1.9, 0, 1.9)]
    else:
        W = wood(g); B = blocks(stone(g)); [box(.16, 4.1, .2, W, (x, 0, .16), bev=.03) for x in (-.8, 0, .8)]; [box(R(2.1, 2.3), .235, .09, W, (R(-.05, .05), -2.03 + (i + .5) * .254, .36 + R(-.01, .015)), (R(-.02, .02), 0, R(-.03, .03)), bev=.02, seg=1) for i in range(16) if i != 11]; [box(.12, 4.2, .1, W, (s * 1.06, 0, .72), (0, 0, R(-.01, .01)), bev=.03) for s in (-1, 1)]; [box(.17, .17, .85, W, (s * 1.06, y, 0), bev=.03) for s in (-1, 1) for y in (-2, -.7, .7, 2)]
    return 3, 5
@piece
@variants(("fg2", 1), ("fg1", 1), ("sg", 1))
def canal(g, v):
    """Tira de 8 × 5 que empalma consigo misma en horizontal; el agua ocupa 3,2."""
    L = 8
    def loop(t): ge = t.nodes.new("ShaderNodeNewGeometry"); s = t.nodes.new("ShaderNodeSeparateXYZ"); t.links.new(ge.outputs["Position"], s.inputs[0]); m = [t.nodes.new("ShaderNodeMath") for _ in range(4)]; m[0].operation = "MULTIPLY"; t.links.new(s.outputs[0], m[0].inputs[0]); m[0].inputs[1].default_value = 6.2832 / L; m[1].operation = "SINE"; m[2].operation = "COSINE"; [t.links.new(m[0].outputs[0], m[i].inputs[0]) for i in (1, 2)]; c = t.nodes.new("ShaderNodeCombineXYZ"); [t.links.new(m[i].outputs[0], c.inputs[i - 1]) for i in (1, 2)]; t.links.new(s.outputs[1], c.inputs[2]); return c.outputs[0]
    c, d = WATER[g]; surface(L * 1.5, 3.4, water(c, d, vec=loop), None, .5, 0)
    def rep(f): [f(k * L) for k in (-1, 0, 1)]
    st = random.getstate
    if g == "sg":
        m, k = steel("a", size=4, coords="Object"), steel("e", gain=.55)
        for s in (-1, 1):
            for i in range(8): x = -L / 2 + i + .5; rep(lambda o: box(.985, .34, .5, k if i % 2 else m, (x + o, s * 1.75, 0), bev=.03)); rep(lambda o: hazard(.8, .08, (x + o, s * 1.68, .5), 0, 6)) if i % 4 == 0 else None
            [rep(lambda o: lamp(-L / 2 + 1.5 + i * 2 + o, s * 1.78, .5, .045, (.25, .9, 1))) for i in range(4)]
    else:
        B = blocks(stone(g), bev=.1)
        for s in (-1, 1):
            for r, z in ((1.68, .16), (1.98, .1)):
                x = -L / 2; 
                while x < L / 2 - .01:
                    l = R(.42, .8); l = L / 2 - x if L / 2 - x - l < .4 else l; b = random.choice(B); y, q = s * r + R(-.03, .03), (R(-.04, .04), R(-.04, .04), R(-.04, .04)); zz = z + R(-.03, .03)
                    rep(lambda o: add(b, (x + l / 2 + o, y, zz), q, (l * .97, .3, .34))); x += l
        for _ in range(90): x, y, q, a, b = R(-L / 2, L / 2), random.choice((-1, 1)) * (R(1.35, 1.6) if random.random() < .5 else R(2.1, 2.4)), spin(), R(.06, .2), random.choice(B); rep(lambda o: add(b, (x + o, y, .02), q, (a * 1.4, a, a * .8)))
        if g == "fg2":
            ice = mat("snow_field_aerial", 3, gain=.62, tint=(.72, .9, 1), bump=.3)
            for _ in range(46):
                x, y, q, n = R(-L / 2, L / 2), random.choice((-1, 1)) * R(.5, 1.5), R(.15, .5), random.randint(5, 8); bm = bmesh.new(); f = bm.faces.new([bm.verts.new((q * R(.7, 1.1) * math.cos(i / n * 6.283), q * R(.7, 1.1) * math.sin(i / n * 6.283), 0)) for i in range(n)]); ex = bmesh.ops.extrude_face_region(bm, geom=[f]); [setattr(z, "co", z.co + Vector((0, 0, .05))) for z in ex["geom"] if isinstance(z, bmesh.types.BMVert)]; me = bpy.data.meshes.new("i"); bm.to_mesh(me); bm.free(); me.materials.append(ice); rep(lambda o: add(me, (x + o, y, 0)))
        else: [(lambda x, y, z, k, d: rep(lambda o: put("grass_medium_02", x + o, y, z, deg=d, part=k)))(R(-L / 2, L / 2), random.choice((-1, 1)) * R(1.4, 1.55), R(.22, .38), random.randrange(6), R(0, 360)) for _ in range(40)]
    return 8, 5.2
# ── Atrezo sin efecto en las reglas ──
@piece
@variants(("fg2", 1), ("fg1", 1), ("sg", 1))
def plaza(g, v):
    """Pavimento central de 11 de diámetro."""
    if g == "sg":
        r = 5.3; [box(1.02, 1.02, .05, steel(random.choice("aaaee"), size=4, gain=R(.52, .66)), (-5 + (i + .5) * 1.04, -5 + (j + .5) * 1.04, 0), bev=.015, seg=1) for i in range(10) for j in range(10) if math.hypot(-5 + (i + .5) * 1.04, -5 + (j + .5) * 1.04) < 5.15]
        for a in range(48): q = a / 48 * 6.283; box(.5, .16, .012, plain((.62, .42, .04), .8), (4.2 * math.cos(q), 4.2 * math.sin(q), .05), (0, 0, q + 1.57), bev=0) if a % 4 else lamp(4.75 * math.cos(q), 4.75 * math.sin(q), .05, .07, (.25, .9, 1), 7)
        for q in (0, 1.571, 3.142, 4.712): [box(1.0 - i * .22, .1, .012, plain((.7, .7, .66), .8), ((2.4 + i * .28) * math.cos(q), (2.4 + i * .28) * math.sin(q), .05), (0, 0, q + 1.57), bev=0) for i in range(4)]
        for a in range(32): q = a / 32 * 6.283; box(.24, .1, .012, plain((.7, .7, .66), .8), (1.5 * math.cos(q), 1.5 * math.sin(q), .05), (0, 0, q + 1.57), bev=0)
        return 11.6, 11.6
    m = stone(g, vary=.24); m2 = stone(g, vary=.12, gain=.5); B = [rough_block(seed=i, bev=.07, rough=.03) for i in range(8)]; [b.materials.append(m) for b in B]; D = [rough_block(seed=i, bev=.07, rough=.03) for i in range(4)]; [b.materials.append(m2) for b in D]; r = .45
    add(random.choice(D), (0, 0, .03), (0, 0, .4), (.7, .7, .12))
    while r < 5.3:
        dark = any(abs(r - q) < .2 for q in (1.7, 3.3, 4.9)); w = .3 if dark else R(.36, .5); n = max(6, int(r * 6.283 / R(.5, .7))); o = R(0, 1)
        for i in range(n):
            a = (i + o) / n * 6.283
            if fb(math.cos(a) * r, math.sin(a) * r, .55) * 1.5 + max(0, r - 3.4) * .42 > .72: continue
            add(random.choice(D if dark or (i % (n // 6 or 1) == 0 and r > 1.9) else B), ((r + w / 2) * math.cos(a), (r + w / 2) * math.sin(a), .02 + R(-.02, .02)), (R(-.02, .02), R(-.02, .02), a), (w * .95, (r + w / 2) * 6.283 / n * .95, .1))
        r += w
    debris(blocks(m), 60, lambda: (random.gauss(0, 2.6), random.gauss(0, 2.6)), .05, .16, .05); return 11.6, 11.6
def deco(name, sets): 
    def f(g, v): return sets[v - 1](g)
    f.__name__ = name; f.v = [(g, i + 1) for g in ("fg2", "fg1") for i in range(len(sets))]; P[name] = f
sn = lambda g: SNOW[g] * .85
def _tree(g): put("dead_tree_trunk_02", 0, 0, 2.6, deg=20, snow=sn(g)); [put("dry_branches_medium_01", R(-1, 1), R(-.4, .4), R(.6, 1), snow=sn(g)) for _ in range(4)]; return 3.4, 2.2
def _stump(g): put("tree_stump_01", 0, 0, .9, snow=sn(g)); put("tree_stump_02", .9, .3, .6, snow=sn(g)); [put("shrub_04", R(-.6, 1.1), R(-.6, .6), R(.3, .5), snow=sn(g), part=i) for i in range(5)]; return 2.8, 2
def _fire(g): put("stone_fire_pit", 0, 0, 1.1); [cyl(.045, .5, plain((.02, .015, .012), 1), (R(-.1, .1), R(-.1, .1), 0), (math.pi / 2, 0, i * .8), 12) for i in range(4)]; [add(rough_block(seed=i, cuts=1), (random.gauss(0, .13), random.gauss(0, .13), .1), spin(), R(.04, .1), plain((1, (.12, .22, .34)[i % 3], .02), emit=(2, 4, 6)[i % 3])) for i in range(40)]; [cyl(.13, 1.0, wood(g), (0, y, z - .5 + .13), (0, math.pi / 2, q), 24) for y, z, q in ((.95, 0, .05), (-1, 0, -.1))]; put("wooden_bucket_01", .85, .3, .26, snow=sn(g)); return 2.8, 2.8
def _obelisk(g): B = blocks(stone(g)); m = stone(g, vary=0); box(1.5, 1.5, .16, m, bev=.05); box(1.12, 1.12, .3, stone(g, vary=0, gain=.55), (0, 0, .16), bev=.06); cyl(.56, 2.4, m, (0, 0, .46), (0, 0, math.pi / 4), n=4, r2=.27, bev=.03); cyl(.27, .3, m, (0, 0, 2.86), (0, 0, math.pi / 4), n=4, r2=.02, bev=0); debris(B, 22, lambda: (random.choice((-1, 1)) * R(.8, 1), R(-.9, .9)), .06, .2); return 2.4, 2.4
def _barrels(g): put("wine_barrel_01", -.25, .15, .45, deg=0, snow=sn(g)); put("wine_barrel_01", .25, .3, .45, deg=60, snow=sn(g)); put("wine_barrel_01", -.05, -.35, .45, deg=140, snow=sn(g)); return 1.8, 1.8
def _rocks(g): [put(n, x, y, s, -.06, snow=sn(g), flat=.8) for n, x, y, s in (("namaqualand_boulder_03", -.4, 0, 1.1), ("namaqualand_boulder_05", .55, .3, .8), ("rock_07", .4, -.5, .6), ("stone_01", -.2, .75, .4), ("rock_09", 1, -.1, .4))]; return 2.8, 2.4
deco("tronco", [_tree]); deco("tocon", [_stump]); deco("hoguera", [_fire]); deco("obelisco", [_obelisk]); deco("barriles", [_barrels]); deco("rocas", [_rocks])
def sgdeco(name, f): h = lambda g, v: f(); h.__name__ = name; h.v = [("sg", 1)]; P.setdefault(name + "-sg", h)
def _gen(): put("portable_generator", 0, .1, 1.1, deg=0); put("Barrel_01", .85, .1, .42); put("metal_toolbox", -.75, -.2, .36, deg=30); [cyl(.02, .7, plain((.02, .02, .02)), (-.3 + i * .1, -.55, .02 - .35), (math.pi / 2, 0, .8 + i * .3), 8) for i in range(3)]; return 2.6, 1.8
def _drums(): [put(n, x, y, .45) for n, x, y in (("Barrel_01", -.4, .2), ("Barrel_02", .08, .28), ("Barrel_02", -.15, -.2), ("barrel_03", .5, -.05), ("propane_tank", .45, .5))]; return 1.9, 1.7
def _tyres(): t = model("old_tyre"); [add(t, (x, y, z), (math.pi / 2, 0, q), k) for x, y, z, q, k in ((-.45, .05, .13, 0, .8), (-.4, .1, .36, 1, .76), (.38, -.25, .13, 2, .78))]; put("wooden_crate_02", .4, .5, .5, deg=12); return 1.9, 1.8
def _pipes(): [cyl(.17, 2.6, steel(k), (0, y, z - 1.3 + .17), (0, math.pi / 2, R(-.02, .02)), 28) for k, y, z in (("b", -.36, 0), ("b", 0, 0), ("a", .36, 0), ("b", -.18, .3), ("a", .18, .3))]; [cyl(.12, 2.62, plain((.01, .01, .01), 1), (0, y, z - 1.31 + .17), (0, math.pi / 2, 0), 24) for y, z in ((-.36, 0), (0, 0), (.36, 0), (-.18, .3), (.18, .3))]; [box(.12, 1.2, .1, wood("fg1"), (x, 0, 0)) for x in (-.9, .9)]; return 3.2, 1.7
def _rocksg(): [put(n, x, y, s, -.06, flat=.8) for n, x, y, s in (("namaqualand_boulder_04", -.4, 0, 1.1), ("namaqualand_boulder_06", .55, .3, .8), ("boulder_01", .4, -.5, .6), ("stone_01", -.2, .75, .4))]; return 2.8, 2.4
def _cargo(): put("industrial_storage_cart", -.5, 0, .9, deg=0); put("wooden_military_crate", .55, .15, .8, deg=84); put("small_lpg_tank", .1, -.45, .28); put("metal_jerrycan_green", .15, .45, .3, deg=20); return 2.3, 1.7
for n, f in (("generador", _gen), ("barriles", _drums), ("neumaticos", _tyres), ("tuberias", _pipes), ("rocas", _rocksg), ("carga", _cargo)): sgdeco(n, f)

def bake(todo):
    os.makedirs(OUT, exist_ok=True); done = 0
    for name, g, v, f in todo:
        fn = f"{name}-{g}-{v}"; t0 = time.time(); reset(sum(map(ord, fn))); 
        try: w, h = f(g, v)
        except Exception as x: import traceback; traceback.print_exc(); print('## FALLA', fn, x, flush=True); continue
        flat = name in ("canal", "plaza"); ppi = 100 if name == "plaza" else PPI
        if name != "canal": catcher(w, h)
        shoot("/tmp/_s.png", w, h, 48, True, ppi); im = cv2.imread("/tmp/_s.png", -1).astype(np.float32); a = im[..., 3]; solid = (a > 250).astype(np.uint8); near = np.exp(-(cv2.distanceTransform(1 - solid, cv2.DIST_L2, 5) / (ppi * .2)) ** 2); a = np.where((im[..., :3].max(2) < 8) & (a < 250), np.clip(a - 8, 0, 255) * near, a)  # la sombra de contacto se queda pegada a la pieza
        yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]; e = np.minimum(np.minimum(xx, a.shape[1] - 1 - xx), np.minimum(yy, a.shape[0] - 1 - yy)) if name != "canal" else np.full(a.shape, 99); im[..., 3] = a * np.clip(e / 16, 0, 1)
        if g == "fg1": im[..., :3] *= np.float32([.80, .87, .92])  # piedra más parda, menos rosada
        cv2.imwrite(f"{OUT}/{fn}.webp", np.clip(im, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84]); done += 1; print(f"## {done}/{len(todo)} {fn} {w}x{h} {os.path.getsize(f'{OUT}/{fn}.webp') // 1024}K {time.time() - t0:.0f}s", flush=True)
if __name__ == "__main__":
    q = sys.argv[3:]; L = [(k.split("-")[0], g, v, f) for k, f in P.items() for g, v in f.v]; bake([x for x in L if not q or any((f"{x[0]}-{x[1]}-{x[2]}").startswith(z) for z in q)])
