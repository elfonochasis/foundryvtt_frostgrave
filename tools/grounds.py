"""Suelos de mesa renderizados: 36 × 36 pulgadas a 80 px por pulgada, en cuatro teselas que se funden.
Uso: python3 tools/grounds.py ORIGINALES SALIDA [nombre …]"""
import sys, os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "scenery.py")).read().split('if __name__ == "__main__":')[0])
S, M = 36, 1440  # lado en pulgadas y resolución de las máscaras
Y, X = np.mgrid[0:M, 0:M].astype(np.float32) / M * S - S / 2  # y crece hacia abajo
rng = np.random.default_rng(5)
def fbm(size, oct=5, gain=.5):
    a = np.zeros((M, M), np.float32); amp = 1
    for o in range(oct): n = max(2, int(S / size * 2 ** o) + 3); a += amp * cv2.resize(rng.normal(0, 1, (n, n)).astype(np.float32), (M, M), interpolation=cv2.INTER_CUBIC); amp *= gain
    return (a - a.mean()) / a.std()
def st(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def warp(a, amt=.6, size=3): return cv2.remap(a, ((X + S / 2 + fbm(size) * amt) * M / S), ((Y + S / 2 + fbm(size) * amt) * M / S), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
def lines(paths, w, blur=.3):
    im = np.zeros((M, M), np.uint8); [cv2.polylines(im, [((np.array(p) + S / 2) * M / S).astype(np.int32)], False, 255, max(1, int(w * M / S)), cv2.LINE_AA) for p in paths]; return cv2.GaussianBlur(im, (0, 0), blur * M / S).astype(np.float32) / 255
def curve(a, b, wob=3, n=60): a, b = np.array(a, float), np.array(b, float); t = np.linspace(0, 1, n)[:, None]; d = b - a; q = np.array([-d[1], d[0]]) / np.hypot(*d); ph = rng.uniform(0, 6, 3); return a + d * t + q * (np.sin(t * 5 + ph[0]) * .6 + np.sin(t * 11 + ph[1]) * .25) * wob * np.sin(t * np.pi) ** .3
def img(a, name):
    p = f"/tmp/_m_{name}.png"; cv2.imwrite(p, np.clip(a * 65535, 0, 65535).astype(np.uint16)); i = bpy.data.images.load(p, check_existing=False); i.colorspace_settings.name = "Non-Color"; return i
def mask(t, a, name):
    x = t.nodes.new("ShaderNodeTexImage"); x.image = img(a, name); x.extension = "EXTEND"; g = t.nodes.new("ShaderNodeNewGeometry"); m = t.nodes.new("ShaderNodeMapping"); m.inputs["Scale"].default_value = (1 / S, 1 / S, 1); m.inputs["Location"].default_value = (.5, .5, 0); t.links.new(g.outputs["Position"], m.inputs[0]); t.links.new(m.outputs[0], x.inputs[0]); return x.outputs[0]
def layers(L, hgt, name, disp=1.0, cut=.35):
    """L = [(material, opciones, máscara o None, rugosidad)]; las capas se mezclan por altura para que la nieve o el barro llenen primero las juntas."""
    m = bpy.data.materials.new(name); t, ns, _ = nodes(m); [ns.remove(n) for n in list(ns)]; col = hg = ro = None
    for i, (n, o, k, wet) in enumerate(L):
        if isinstance(n, tuple): c = ns.new("ShaderNodeRGB"); c.outputs[0].default_value = (*n, 1); c = c.outputs[0]; h = noise(t, 2.2, 6); r = None
        else:
            c, r, h = pbr(t, n, o.get("size", 5), coords="World", box=False, rot=o.get("rot", 0), sat=o.get("sat", 1), gain=o.get("gain", 1), tint=o.get("tint", (1, 1, 1)))
            c2, _, h2 = pbr(t, n, o.get("size", 5) * 1.37, coords="World", box=False, rot=o.get("rot", 0) + (0 if o.get("lock") else 1.1), sat=o.get("sat", 1), gain=o.get("gain", 1), tint=o.get("tint", (1, 1, 1)))
            if not o.get("lock"): q = ramp(t, noise(t, .16, 3), .46, .54); c = lerpnode(t, c, c2, q); h = lerpnode(t, h, h2, q, "FLOAT")
        var = ramp(t, noise(t, .11, 5), .3, .7, .82, 1.14); hs = ns.new("ShaderNodeHueSaturation"); t.links.new(c, hs.inputs["Color"]); t.links.new(var, hs.inputs["Value"]); c = hs.outputs[0]
        rv = ns.new("ShaderNodeValue"); rv.outputs[0].default_value = wet; r = rv.outputs[0]
        if k is None: col, hg, ro = c, h, r; continue
        mk = mask(t, k, f"{name}{i}"); a = ns.new("ShaderNodeMath"); a.operation = "MULTIPLY_ADD"; t.links.new(hg, a.inputs[0]); a.inputs[1].default_value = -cut; t.links.new(mk, a.inputs[2]); g2 = ns.new("ShaderNodeMath"); g2.operation = "MULTIPLY_ADD"; t.links.new(noise(t, 1.7, 9), g2.inputs[0]); g2.inputs[1].default_value = .5; g2.inputs[2].default_value = -.25; g3 = ns.new("ShaderNodeMath"); g3.operation = "MULTIPLY_ADD"; t.links.new(g2.outputs[0], g3.inputs[0]); g3.inputs[1].default_value = 1 if o.get("soft", 1) else 0; t.links.new(a.outputs[0], g3.inputs[2]); w_ = o.get("wide", .16) if o.get("soft", 1) else .06; f = ramp(t, g3.outputs[0], .5 - cut * .6 - w_, .5 - cut * .6 + w_); fm = ns.new("ShaderNodeMath"); fm.operation = "MULTIPLY"; fm.inputs[1].default_value = o.get("max", 1); t.links.new(f, fm.inputs[0]); f = fm.outputs[0]
        col, hg, ro = lerpnode(t, col, c, f), lerpnode(t, hg, h, f, "FLOAT"), lerpnode(t, ro, r, f, "FLOAT")
    b = ns.new("ShaderNodeBsdfPrincipled"); t.links.new(col, b.inputs["Base Color"]); t.links.new(ro, b.inputs["Roughness"]); u = ns.new("ShaderNodeBump"); u.inputs["Strength"].default_value = .9; u.inputs["Distance"].default_value = .12 * disp; t.links.new(hg, u.inputs["Height"]); t.links.new(u.outputs[0], b.inputs["Normal"]); o = ns.new("ShaderNodeOutputMaterial"); t.links.new(b.outputs[0], o.inputs[0])
    n = 420; H = cv2.resize(hgt, (n + 1, n + 1), interpolation=cv2.INTER_AREA); g = np.linspace(-S / 2 - .4, S / 2 + .4, n + 1); xx, yy = np.meshgrid(g, g); v = np.dstack([xx, -yy, H]).reshape(-1, 3); j, i = np.mgrid[0:n, 0:n]; a = (j * (n + 1) + i).ravel(); f = np.stack([a, a + n + 1, a + n + 2, a + 1], 1)
    me = bpy.data.meshes.new("g"); me.from_pydata(v.tolist(), [], f.tolist()); me.materials.append(m); me.shade_smooth(); add(me); return lambda x, y: float(H[int(np.clip((-y + S / 2) / S * n, 0, n)), int(np.clip((x + S / 2) / S * n, 0, n))])
def at(a, x, y): return float(a[int(np.clip((-y / S + .5) * M, 0, M - 1)), int(np.clip((x / S + .5) * M, 0, M - 1))])
def scatter(n, dens, f):
    """Coloca n objetos con probabilidad dens(x, y)."""
    c = 0
    for _ in range(n * 40):
        if c >= n: break
        x, y = R(-S / 2, S / 2), R(-S / 2, S / 2)
        if random.random() < at(dens, x, y): f(x, y); c += 1
def shot(name, samples=8, q=82, vig=.14):
    P_ = int(os.environ.get("PPP", 80)); s = bpy.context.scene; s.cycles.samples = samples if P_ >= 60 else 6; s.render.film_transparent = False; T = 18.6;  out = np.zeros((S * P_, S * P_, 3), np.float32); W = np.zeros((S * P_, S * P_, 1), np.float32)
    c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = T; c.clip_end = 100; o = bpy.data.objects.new("c", c); s.collection.objects.link(o); s.camera = o; n = round(T * P_); s.render.resolution_x = s.render.resolution_y = n; s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGB"
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * (S - T) / 2, sy * (S - T) / 2; o.location = (cx, cy, 40); s.render.filepath = "/tmp/_g.png"; bpy.ops.render.render(write_still=True); im = cv2.imread("/tmp/_g.png").astype(np.float32); x0, y0 = round((cx - T / 2 + S / 2) * P_), round((-cy - T / 2 + S / 2) * P_); r = np.minimum(np.arange(n) + 1, 1.1 * P_) / (1.1 * P_); wx = r if sx > 0 else r[::-1]; wy = r if sy < 0 else r[::-1]; w = (wx[None, :] * wy[:, None])[..., None]; out[y0:y0 + n, x0:x0 + n] += im * w; W[y0:y0 + n, x0:x0 + n] += w
    out /= W; yy, xx = np.mgrid[-1:1:S * P_ * 1j, -1:1:S * P_ * 1j].astype(np.float32); out *= (1 - vig * np.clip((xx * xx + yy * yy - .55) / 1.4, 0, 1))[..., None]; out = 128 + (out - 128) * .94
    cv2.imwrite(f"{OUT}/{name}.webp", np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
SC = {}
def suelo(f): SC["mesa-" + f.__name__] = f; return f
pebbles = lambda B, z, a=.05, b=.22: lambda x, y: add(random.choice(B), (x, y, z(x, y) + .02), spin(), (R(a, b) * 1.3, R(a, b), R(a, b) * .8))
SN = dict(size=7, gain=1.0, sat=.5, tint=(.86, .95, 1.06)); DUST = dict(SN, max=.6); PATH = lambda: [curve((-19, 3), (19, -4)), curve((2, -19), (-3, 19)), curve((-14, -19), (4, 1), 2)]

@suelo
def hielo():
    p = np.clip(lines(PATH(), 3.0, .7) + fbm(5) * .10, 0, 1); drift = fbm(9); snow = np.clip(st(drift, -1.0, .5) - p * .62, 0, 1); steps = lines(PATH(), .9, .25)
    h = snow * .30 + drift * .10 + fbm(1.6, 4) * .02 - steps * .05 * snow
    z = layers([("cobblestone_floor_08", dict(size=5.5, gain=.62, sat=.45, tint=(.85, .95, 1.08)), None, .6), ("gravel_floor", dict(size=4, gain=.6, sat=.12, tint=(.88, .95, 1.05), max=.8), np.clip(p * .5 + fbm(3) * .12, 0, 1), .8), ("snow_02", DUST, np.clip(snow + .22, 0, 1), .75), ("snow_02", SN, snow, .75)], h, "hielo", cut=.5)
    B = blocks(stone("fg2")); scatter(420, np.clip(.25 + st(-drift, 0, 1), 0, 1), pebbles(B, z)); scatter(60, st(drift, 0, 1.4), pebbles(B, z, .2, .5)); scatter(36, st(drift, .4, 1.6) * (1 - p), lambda x, y: put("dry_branches_medium_01", x, y, R(.5, 1.1), z(x, y), snow=.3)); scatter(26, st(drift, .4, 1.6) * (1 - p), lambda x, y: put("shrub_04", x, y, R(.4, .7), z(x, y), snow=.4, part=random.randrange(4)))
@suelo
def lago():
    edge = np.maximum(abs(X), abs(Y)) + fbm(5) * 1.3; shore = st(edge, 14.8, 17); isl = st(fbm(6), 1.25, 1.7); land = np.clip(shore + isl, 0, 1); snow = np.clip(land * .8 + st(fbm(4), .3, 1.6) * .55, 0, 1)
    cr = np.zeros((M, M), np.uint8)
    def crack(p, a, L, w): # fractura quebrada con ramas cada vez más finas
        q = [p]
        while L > 0: k = rng.uniform(.3, 1.3); a += rng.normal(0, .22); p = p + np.array([math.cos(a), math.sin(a)]) * k; q.append(p); L -= k; (w > 1 and rng.random() < .22) and crack(p, a + rng.choice((-1, 1)) * rng.uniform(.5, 1.1), L * .5, w - 1)
        cv2.polylines(cr, [((np.array(q) + S / 2) * M / S * 16).astype(np.int32)], False, 150 if w == 1 else 220, 1 if w < 3 else 2, cv2.LINE_AA, 4)
    for _ in range(15): crack(rng.uniform(-15, 15, 2), rng.uniform(0, 6.28), rng.uniform(5, 16), int(rng.integers(1, 4)))
    cr = np.clip(cr / 255 + cv2.GaussianBlur(cr, (0, 0), 7) / 255 * .5, 0, 1).astype(np.float32); deep = st(fbm(8), -.6, 1.2)
    z = layers([((.05, .15, .20), {}, None, .22), ((.13, .28, .34), dict(wide=.55), deep, .25), ("snow_field_aerial", dict(size=9, gain=.62, tint=(.7, .95, 1.05), max=.6), st(fbm(2.5), -.6, 1.4), .3), ((.55, .72, .78), dict(max=.8, soft=0), cr, .4), ("gravel_floor", dict(size=4, gain=.55, sat=.15, tint=(.88, .95, 1.05)), land * .9, .8), ("snow_02", DUST, np.clip(snow + .15, 0, 1), .75), ("snow_02", SN, snow, .75)], land * .5 + snow * .12 + fbm(2) * .015 * land, "lago", .5, cut=.18)
    B = blocks(stone("fg2")); ring = land * (1 - st(edge, 16.4, 17.6)); scatter(500, ring, pebbles(B, z)); scatter(70, ring, pebbles(B, z, .25, .7)); scatter(40, land, lambda x, y: put("shrub_02", x, y, R(.5, .9), z(x, y), snow=.4, part=random.randrange(4))); scatter(18, land, lambda x, y: put("fir_sapling_medium", x, y, R(.8, 1.3), z(x, y), snow=.4, part=random.randrange(3)))
@suelo
def avenida():
    road = 1 - st(abs(X + fbm(7) * .25), 5.6, 6.1); cross = 1 - st(abs(Y + fbm(7) * .25), 3.8, 4.3); rd = np.maximum(road, cross); curb = lines([[(-6, -19), (-6, -4.2)], [(6, -19), (6, -4.2)], [(-6, 4.2), (-6, 19)], [(6, 4.2), (6, 19)], [(-19, -4.2), (-6, -4.2)], [(6, -4.2), (19, -4.2)], [(-19, 4.2), (-6, 4.2)], [(6, 4.2), (19, 4.2)]], .4, .05); drift = fbm(6); snow = np.clip(st(drift, -.5, 1.0) * (1 - rd * .55) + (1 - rd) * .28 - lines([curve((0, -19), (.5, 19), .6), curve((-19, 0), (19, .4), .6)], 2.4, .8) * .5, 0, 1)
    z = layers([("cobblestone_floor_08", dict(size=6, gain=.6, sat=.4, tint=(.86, .95, 1.06)), None, .6), ("monastery_stone_floor", dict(size=8, gain=.78, sat=.3, tint=(.86, .95, 1.06), lock=1, soft=0), rd, .55), ("snow_02", DUST, np.clip(snow + .2, 0, 1), .75), ("snow_02", SN, snow, .75)], (1 - rd) * .16 + snow * .2 + drift * .04, "avenida", cut=.42)
    B = blocks(stone("fg2"), bev=.09)
    for s in (-1, 1):
        for a, b, v, w in ((4.3, 18, True, 6), (4.3, 18, True, -6)):
            q = a
            while q < b: l = R(.8, 1.3); add(random.choice(B), (w + R(-.03, .03), s * (q + l / 2), .16), (R(-.03, .03), R(-.03, .03), 1.5708 + R(-.03, .03)), (l * .97, .34, .3)) if random.random() < .9 else None; q += l
        for w in (-4.2, 4.2):
            q = 6.2
            while q < 18: l = R(.8, 1.3); add(random.choice(B), (s * (q + l / 2), w + R(-.03, .03), .16), (R(-.03, .03), R(-.03, .03), R(-.03, .03)), (l * .97, .34, .3)) if random.random() < .9 else None; q += l
    scatter(480, np.clip(.3 + (1 - rd) * .7, 0, 1), pebbles(B, z)); scatter(50, 1 - rd, pebbles(B, z, .22, .55)); scatter(26, 1 - rd, lambda x, y: put("dry_branches_medium_01", x, y, R(.5, 1), z(x, y), snow=.3))
@suelo
def ruinas():
    P_ = PATH(); road = np.clip(lines(P_, 3.6, .9) + fbm(3) * .06, 0, 1); ruts = lines([np.array(p) + o for p in P_ for o in ((.45, .3), (-.45, -.3))], .22, .08); wet = st(fbm(4), .5, 1.6) * .8 + ruts * road * .6; mud = np.clip(st(fbm(6), -.2, .9) + road * .5, 0, 1); grass = np.clip(st(fbm(5), .5, 1.4) - road, 0, 1)
    z = layers([("mossy_cobblestone", dict(size=5.5, gain=.72, sat=.8, tint=(1.03, 1, .9)), None, .7), ("brown_mud_leaves_01", dict(size=5, gain=.9, sat=1.0, tint=(1.08, .98, .82), wide=.26), mud, .75), ("brown_mud_03", dict(size=5, gain=.78, sat=1.2, tint=(1.2, .98, .76)), road * .9, .5), ("sparse_grass", dict(size=5, gain=1.0, sat=.95, tint=(.98, 1.04, .8)), grass, .8), ((.035, .032, .026), dict(max=.8), np.clip(wet - .42, 0, 1) * 1.6, .06)], mud * .1 - ruts * .1 * road + fbm(3) * .06 + grass * .1, "ruinas", cut=.45)
    B = blocks(stone("fg1")); scatter(520, np.clip(1 - road + .15, 0, 1), pebbles(B, z)); scatter(60, 1 - road, pebbles(B, z, .2, .5)); scatter(700, np.clip(grass + .06 - road * .1, 0, 1), lambda x, y: put("grass_medium_01", x, y, R(.22, .42), z(x, y), part=random.randrange(9))); scatter(90, grass, lambda x, y: put("weed_plant_02", x, y, R(.25, .45), z(x, y), part=random.randrange(6))); scatter(24, 1 - road, lambda x, y: put("dry_branches_medium_01", x, y, R(.4, .9), z(x, y)))
@suelo
def paramo():
    P_ = PATH()[:2]; path = np.clip(lines(P_, 2.2, .8) + fbm(3) * .08, 0, 1); rock = st(fbm(5), .9, 1.7); dry = st(fbm(7), -.3, 1.0); hill = fbm(9)
    z = layers([("sparse_grass", dict(size=6, gain=1.15, sat=1.0, tint=(.98, 1.05, .8)), None, .85), ("withered_grass", dict(size=6, gain=.62, sat=1.0, tint=(1, .98, .78), wide=.5, max=.8), dry, .85), ("forest_ground_04", dict(size=5, gain=.75, sat=1.0, wide=.4, max=.7), st(fbm(4), .5, 1.6) * .8, .8), ("brown_mud_03", dict(size=5, gain=.85, sat=1.2, tint=(1.2, .98, .76)), path, .7), ("rocks_ground_05", dict(size=6, gain=.62, sat=.35, tint=(1.08, 1, .88)), rock * (1 - path), .8)], hill * .22 + rock * .2 - path * .14 + fbm(2) * .04, "paramo", cut=.4)
    B = blocks(mat("rock_boulder_dry", 2.6, gain=.62, sat=.6, vary=.2)); off = 1 - path; scatter(240, np.clip(path * .6 + rock, 0, 1), pebbles(B, z)); scatter(1500, off * np.clip(.35 + dry * .6, 0, 1), lambda x, y: put("grass_medium_01", x, y, R(.25, .5), z(x, y), part=random.randrange(9))); scatter(140, off * (1 - dry), lambda x, y: put("fern_02", x, y, R(.4, .7), z(x, y), part=random.randrange(3))); scatter(90, off, lambda x, y: put("shrub_04", x, y, R(.4, .8), z(x, y), part=random.randrange(4))); scatter(60, off, lambda x, y: put("weed_plant_02", x, y, R(.3, .5), z(x, y), part=random.randrange(6)))
    [scatter(k, np.clip(rock * off, 0, 1), lambda x, y: put(n, x, y, R(.5, 1.2), z(x, y) - .05, flat=.7)) for n, k in (("namaqualand_boulder_03", 9), ("rock_09", 12), ("namaqualand_boulder_05", 9))]
@suelo
def patio():
    moss = st(fbm(4), .35, 1.5); worn = st(fbm(6), .4, 1.4); lv = st(fbm(3), .7, 1.8)
    z = layers([("brown_mud_leaves_01", dict(size=5, gain=.7, sat=.8), None, .85), ("mossy_cobblestone", dict(size=5.5, gain=.6, sat=.75), worn, .7), ("sparse_grass", dict(size=5, gain=1.0, sat=1.0, tint=(.95, 1.06, .78), wide=.24), moss, .85)], -.05 + moss * .1 + worn * .09 + fbm(1.5) * .008, "patio", cut=.62)
    # losas sueltas de tamaños distintos: ninguna se repite y el musgo las tapa donde crece
    K = [stone("fg1", gain=g) for g in (.25, .3, .34, .38)]; u, n = .75, int(S / .75); used = set()
    for j in range(n):
        for i in range(n):
            if (i, j) in used: continue
            w, h = random.choice(((2, 2), (3, 2), (2, 3), (2, 1), (1, 2), (3, 3), (2, 2))); w, h = min(w, n - i), min(h, n - j)
            while any((i + a, j + b) in used for a in range(w) for b in range(h)): w = max(1, w - 1); h = h if w > 1 else 1
            used |= {(i + a, j + b) for a in range(w) for b in range(h)}; x, y = -S / 2 + (i + w / 2) * u, -S / 2 + (j + h / 2) * u
            if random.random() > .03 + at(worn, x, y) * .6: box(w * u - R(.05, .1), h * u - R(.05, .1), .12, random.choice(K), (x, y, -.12 + R(-.02, .02)), (R(-.012, .012), R(-.012, .012), R(-.02, .02)), bev=.035)
    B = blocks(stone("fg1")); scatter(300, np.clip(worn + .1, 0, 1), pebbles(B, z)); scatter(900, moss, lambda x, y: put("grass_medium_01", x, y, R(.18, .36), z(x, y), part=random.randrange(9))); scatter(170, moss, lambda x, y: put("weed_plant_02", x, y, R(.25, .45), z(x, y), part=random.randrange(6))); scatter(70, moss * worn, lambda x, y: put("fern_02", x, y, R(.35, .6), z(x, y), part=random.randrange(3)))
@suelo
def puerto():
    r = np.hypot(X, Y); sand = np.clip(st(fbm(6) + st(np.maximum(abs(X), abs(Y)), 11, 18) * 1.3, .5, 1.7), 0, 1); oil = st(fbm(3), 1.0, 2.0); j = np.minimum(np.abs((X + 18) % 6 - 0), np.abs(6 - (X + 18) % 6)); k = np.minimum((Y + 18) % 6, 6 - (Y + 18) % 6); joint = 1 - st(np.minimum(j, k), .03, .09)
    wear = st(fbm(1.2, 5), -1.3, -.2); ring = (1 - st(abs(r - 8), .10, .13)) * wear; dash = ((np.degrees(np.arctan2(Y, X)) % 15) < 9) * (1 - st(abs(r - 9), .06, .09)) * wear; lane = ((abs(X) < .09) & (r > 10) & ((Y % 2) < 1.2)).astype(np.float32) * wear
    z = layers([("concrete_floor_worn_001", dict(size=8, gain=.85, sat=.5), None, .7), ("cracked_concrete", dict(size=8, gain=.7, sat=.4, max=.8), st(fbm(5), .4, 1.3) * .8, .75), ((.02, .02, .022), dict(max=.7), oil * .7, .3), ((.62, .38, .03), dict(max=.8), cv2.GaussianBlur((ring + lane).astype(np.float32), (0, 0), 1), .6), ((.62, .62, .58), dict(max=.7), cv2.GaussianBlur(dash.astype(np.float32), (0, 0), 1), .6), ((.015, .015, .016), {}, joint.astype(np.float32), .8), ("red_sand", dict(size=6, gain=.95, sat=1.05, tint=(1.12, .94, .74), max=.5), np.clip(sand + .2, 0, 1), .85), ("red_sand", dict(size=6, gain=.95, sat=1.05, tint=(1.12, .94, .74)), sand, .85)], sand * .14 - joint * .03, "puerto", .7, cut=.3)
    B = blocks(mat("cracked_concrete", 2.4, gain=.6)); scatter(260, sand, pebbles(B, z, .04, .16))
    for a in range(24): q = a / 24 * 6.283; lamp(8.5 * math.cos(q), 8.5 * math.sin(q), .02, .05, (.25, .9, 1), 5)
@suelo
def nave():
    u = 1.5; n = int(S / u); G_ = steel("a", size=5, metal=.2); K = [steel(k, size=5, gain=g, metal=.1, sat=.12, **o) for k, g, o in (("a", 1.0, dict(tint=(.86, .97, 1.05))), ("a", .82, dict(tint=(.86, .97, 1.05))), ("e", .75, {}), ("a", 1.1, dict(tint=(.95, 1, 1))))]; surface(S + 1, S + 1, plain((.012, .013, .015)), None, 3, -.12); used = set(); grate = steel("e", gain=.38)
    for j in range(n):
        for i in range(n):
            if (i, j) in used: continue
            w, h = random.choice(((1, 1), (1, 1), (2, 1), (1, 2), (2, 2))); w, h = min(w, n - i), min(h, n - j)
            if any((i + a, j + b) in used for a in range(w) for b in range(h)): w = h = 1
            used |= {(i + a, j + b) for a in range(w) for b in range(h)}; x, y = -S / 2 + (i + w / 2) * u, -S / 2 + (j + h / 2) * u; lane = abs(x) < 2.3 or abs(y) < 2.3
            if random.random() < .06 and not lane: [box(w * u - .12, .05, .06, grate, (x, y - h * u / 2 + .1 + q * .12, -.05), bev=0) for q in range(int((h * u - .12) / .12))]; [box(.06, h * u - .1, .06, grate, (x + (q - 1) * w * u * .4, y, -.07), bev=0) for q in range(3)]; continue
            box(w * u - .035, h * u - .035, .08, random.choice(K[:2] if lane else K), (x, y, -.08 + R(0, .006)), bev=.022, seg=2)
            for a in (-1, 1):
                for b in (-1, 1): cyl(.035, .012, G_, (x + a * (w * u / 2 - .12), y + b * (h * u / 2 - .12), 0), n=10, bev=0)
            if random.random() < .10 and not lane: box(w * u * .45, h * u * .4, .03, random.choice(K), (x, y, 0), bev=.02); cyl(.08, .04, G_, (x, y, .02), n=16)
    for s in (-1, 1):
        for i in range(n * 2):
            p = -S / 2 + (i + .5) * u / 2
            if abs(p) > 2.6: [box(.42, .09, .008, plain((.42, .27, .02), .7), (*(q[::-1] if f else q), .004), (0, 0, 1.5708 if f else 0), bev=0) for f, q in ((0, (p, s * 2.25)), (1, (p, s * 2.25))) if random.random() < .9]
        for i in range(-3, 4): lamp(i * 4.5 + 2.2, s * 2.6, 0, .05, (.25, .9, 1), 6); lamp(s * 2.6, i * 4.5 + 2.2, 0, .05, (.25, .9, 1), 6)
    m = [x for x in bpy.data.materials if x.name.startswith(("metal", "blue"))]
@suelo
def desierto():
    dune = np.sin((X * .5 + Y * 1.1 + fbm(7) * 1.4) * 1.25) * .5 + .5; rock = st(fbm(5), .8, 1.6); cr = np.zeros((M, M), np.float32); rim = np.zeros((M, M), np.float32)
    for _ in range(9): cx, cy, q = *rng.uniform(-16, 16, 2), rng.uniform(.8, 2.6); d = np.hypot(X - cx, Y - cy) / q + fbm(2) * .05; cr = np.maximum(cr, 1 - st(d, .45, .95)); rim = np.maximum(rim, np.exp(-((d - 1) / .16) ** 2))
    z = layers([("red_sand", dict(size=7, gain=.98, sat=1.1, tint=(1.12, .94, .74)), None, .9), ("dirt", dict(size=6, gain=1.0, sat=1.1, tint=(1.25, .88, .66), max=.55, wide=.4), st(fbm(6), 0, 1.2) * .8, .9), ("rocks_ground_02", dict(size=6, gain=.62, sat=.6, tint=(1.15, .92, .82)), np.clip(rock + rim * .5, 0, 1), .85), ((.10, .06, .045), dict(max=.5), cr, .9)], dune * .16 * (1 - rock) + rock * .25 - cr * .5 + rim * .28 + fbm(8) * .2, "desierto", cut=.35)
    B = blocks(mat("rock_boulder_dry", 2.6, gain=.62, sat=.8, vary=.2, tint=(1.15, .88, .76))); scatter(520, np.clip(rock + rim, .04, 1), pebbles(B, z)); scatter(80, np.clip(rock + rim, 0, 1), pebbles(B, z, .2, .55)); [scatter(k, rock, lambda x, y: put(n, x, y, R(.6, 1.4), z(x, y) - .06, flat=.7)) for n, k in (("namaqualand_boulder_04", 9), ("namaqualand_boulder_06", 9), ("boulder_01", 7))]
if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); q = sys.argv[3:]
    for name, f in SC.items():
        if q and name[5:] not in q: continue
        t0 = time.time(); reset(sum(map(ord, name)), sun=2.3, sky=.75); rng = np.random.default_rng(sum(map(ord, name)))
        try: f(); shot(name)
        except Exception as x: import traceback; traceback.print_exc(); print("## FALLA", name, x, flush=True); continue
        print(f"## {name} {os.path.getsize(f'{OUT}/{name}.webp') // 1024}K {time.time() - t0:.0f}s", flush=True)
