"""Piezas de la ficha de figura. Uso: python3 tools/build_sheet_art.py CARPETA_CON_ORIGINALES
Dibuja la lacería, la chapa, los remaches y los impactos; recorta y entona los grabados y texturas de assets/ficha/CREDITOS.md."""
import sys, os, math, random
import cv2, numpy as np, cairocffi as cairo
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "ficha")
os.makedirs(out, exist_ok=True)
rd = lambda n: cv2.imread(os.path.join(src, n))
rng = np.random.default_rng(7)
def save(n, im, q=86): cv2.imwrite(os.path.join(out, n), np.clip(im, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
def noise(w, h, s, sd=1.0):
    n = rng.normal(0, 1, (max(2, h // s + 3), max(2, w // s + 3))).astype(np.float32)
    n = cv2.resize(n, (w + 3 * s, h + 3 * s), interpolation=cv2.INTER_CUBIC)[s:s + h, s:s + w]; return n / n.std() * sd
def surf(w, h): s = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h); return s, cairo.Context(s)
def arr(s): # BGRA sin premultiplicar
    a = np.frombuffer(bytes(s.get_data()), np.uint8).reshape(s.get_height(), s.get_width(), 4).astype(np.float32)
    al = np.maximum(a[..., 3:], 1); a[..., :3] = a[..., :3] * 255 / al; return a

# ── Lacería: cada casilla lleva un tramo de cinta; en cada vértice impar dos cintas se cruzan o rebotan ──
def lace(w, h, u, inside, warp, seed, walls, line, fill, core, band=.58, edge=.13):
    r = random.Random(seed); s, c = surf(w, h); W, H = int(w / u) + 2, int(h / u) + 2
    def pt(x, y): dx, dy = warp(x, y); return ((x + dx) * u, (y + dy) * u)
    def curve(a, b, k): # de centro a centro de casilla, tangente a la diagonal
        (x0, y0), (x1, y1), (vx, vy) = a, b, k; q = []
        for i in range(13):
            t = i / 12; t = -.03 + t * 1.06; m = 1 - t; f = .42
            c0 = (x0 + (vx - x0) * 2 * f, y0 + (vy - y0) * 2 * f); c1 = (x1 + (vx - x1) * 2 * f, y1 + (vy - y1) * 2 * f)
            q.append(pt(m**3 * x0 + 3 * m * m * t * c0[0] + 3 * m * t * t * c1[0] + t**3 * x1, m**3 * y0 + 3 * m * m * t * c0[1] + 3 * m * t * t * c1[1] + t**3 * y1))
        return q
    under, over = [], []
    for y in range(-1, H + 1):
        for x in range(-1, W + 1):
            if (x + y) % 2 == 0: continue
            q = {k: inside(x + dx, y + dy) for k, dx, dy in [("a", -1, -1), ("b", 0, -1), ("c", -1, 0), ("d", 0, 0)]}
            P = {"a": (x - .5, y - .5), "b": (x + .5, y - .5), "c": (x - .5, y + .5), "d": (x + .5, y + .5)}; v = (x, y); n = sum(q.values())
            if n == 4:
                z = r.random()
                if z < walls: pairs = ["ab", "cd"] if z < walls / 2 else ["ac", "bd"]
                else:
                    o, l = ("ad", "bc") if x % 2 else ("bc", "ad"); under.append(curve(P[l[0]], P[l[1]], v)); over.append(curve(P[o[0]], P[o[1]], v)); continue
            else: pairs = [p for p in ("ab", "cd", "ac", "bd") if q[p[0]] and q[p[1]]] if n == 2 else []
            for p in pairs: under.append(curve(P[p[0]], P[p[1]], v))
    def path(p): c.move_to(*p[0]); [c.line_to(*k) for k in p[1:]]
    def ribbon(p):
        for wd, col in ((band, line), (band - edge * 2, fill), (.07, core)):
            path(p); c.set_line_width(wd * u); c.set_source_rgba(*col); c.stroke()
    for p in under: ribbon(p)
    for p in over:
        c.set_operator(cairo.OPERATOR_CLEAR); path(p[2:-2]); c.set_line_width((band + .16) * u); c.stroke(); c.set_operator(cairo.OPERATOR_OVER); ribbon(p)
    return arr(s)
g = lambda v, a=1: (v[0] / 255, v[1] / 255, v[2] / 255, a)

# Frostgrave 1: cenefa plateada en escuadra que se deshace en el hielo
S, u = 1500, 26; R, T = 6, 4; N = 58; w = N * u
wave = lambda x, y: (.24 * math.sin(y * .83 + x * .5) + .16 * math.sin(y * .31), .24 * math.sin(x * .77 + y * .4) + .16 * math.cos(x * .29))
k = lace(w, w, u, lambda x, y: 0 <= x < N and 0 <= y < N and (y < T or x >= N - R), wave, 4, .3, g((150, 154, 176)), g((240, 241, 249)), g((206, 209, 224)))
yy, xx = np.mgrid[:w, :w].astype(np.float32); d = np.maximum(T * u - yy, xx - (w - R * u)) # distancia hacia dentro
haze = cv2.GaussianBlur(noise(w, w, 60, 26) + noise(w, w, 14, 11), (0, 0), 2)
fade = np.clip((d + haze - 4) / 58, 0, 1) * np.clip(xx / 260, 0, 1) * np.clip((w - yy) / 420, 0, 1)
bg = np.float32([222, 206, 203]) + noise(w, w, 9, 3)[..., None]; a = k[..., 3:] / 255
save("laceria.webp", np.dstack([k[..., :3] * a + bg * (1 - a), fade * 235]), 80)
ice = np.float32([253, 249, 247]) + noise(1000, 1200, 170, 2.6)[..., None] * np.float32([.3, .8, 1.2]) + noise(1000, 1200, 40, .9)[..., None]
save("hielo-blanco.webp", ice, 72)

# Frostgrave 2: portada de hielo azul con castillo grabado; página de piedra con ruinas y esquinero
f = rd("concrete_floor.jpg"); f = cv2.cvtColor(cv2.resize(f, (1000, 1000)), cv2.COLOR_BGR2GRAY).astype(np.float32); f = np.vstack([f, f[::-1]])[:1300]; f -= cv2.GaussianBlur(f, (0, 0), 30)
base = np.clip(noise(1000, 1300, 210, .2) + noise(1000, 1300, 60, .12) + .45, 0, 1)[..., None]
blue = np.float32([96, 58, 22]) * (1 - base) + np.float32([172, 124, 72]) * base + f[..., None] * np.float32([1, .9, .75])
yy, xx = np.mgrid[:1300, :1000].astype(np.float32); frost = np.clip((90 - np.minimum(np.minimum(xx, 999 - xx), np.minimum(yy, 1299 - yy)) + noise(1000, 1300, 16, 30)) / 260, 0, .5)[..., None]
save("hielo-azul.webp", blue * (1 - frost) + np.float32([236, 214, 190]) * frost, 74)
def etch(n, box, w, lo, hi): # tinta del grabado como transparencia
    x0, y0, x1, y1 = box; i = cv2.cvtColor(rd(n), cv2.COLOR_BGR2GRAY); H, W = i.shape; i = i[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)]
    i = cv2.resize(i, (w, round(i.shape[0] * w / i.shape[1])), interpolation=cv2.INTER_AREA).astype(np.float32); return np.clip((hi - i) / (hi - lo), 0, 1)
def ink(m, col): return np.dstack([np.full(m.shape, v, np.float32) for v in col] + [m * 255])
def soft(m, l, t, r, b): # desvanecido irregular por cada lado, en píxeles
    h, w = m.shape; y, x = np.mgrid[:h, :w].astype(np.float32); z = noise(w, h, 30, 14) + noise(w, h, 9, 7); o = np.ones_like(m)
    for dist, k in ((x, l), (y, t), (w - 1 - x, r), (h - 1 - y, b)):
        if k: o *= np.clip((dist + z - 8) / k, 0, 1)
    return m * o
m = etch("2014.692.cc.jpg", (.06, .1, .96, .735), 560, 60, 205); save("castillo.webp", ink(soft(m, 50, 40, 50, 50), (252, 236, 214)), 78)
m = etch("2014.692.z.jpg", (.03, .1, .97, .9), 900, 60, 205); save("ruinas.webp", ink(soft(m, 260, 130, 0, 0), (84, 78, 74)), 76)
stone = np.float32([243, 243, 242]) + noise(1000, 1200, 240, 3)[..., None] + noise(1000, 1200, 5, 1.6)[..., None]
yy, xx = np.mgrid[:1200, :1000].astype(np.float32); e = np.minimum(np.minimum(xx, 999 - xx), np.minimum(yy, 1199 - yy)); v = np.clip(1 - (e + noise(1000, 1200, 50, 18)) / 190, 0, 1) ** 1.7
save("piedra.webp", stone * (1 - v * .3)[..., None], 72)
u, N = 20, 22; w = N * u # esquinero escalonado: ancho junto al ángulo, afilado hacia los extremos
step = lambda x, y: 0 <= x < N and 0 <= y < N and ((y < (2 if x < N - 14 else 4) and x >= 2) or (x >= N - (2 if y >= 14 else 4) and y < N - 2))
k = lace(w, w, u, step, lambda x, y: (.2 * math.sin(y * .9), .2 * math.sin(x * .8)), 11, .2, g((104, 106, 110)), g((232, 233, 234)), g((176, 178, 182)))
save("esquinero.webp", k, 84)

# Stargrave: chapa arañada con placas atornilladas; remache e impacto sueltos
w, h = 1100, 1300; s, c = surf(w, h); r = random.Random(3)
for _ in range(1500):
    x, y, L, t = r.random() * w, r.random() * h, r.expovariate(1 / 46), r.gauss(-.75, .5); c.move_to(x, y); c.line_to(x + L * math.cos(t), y + L * math.sin(t))
    v = r.choice([255, 255, 255, 90]); c.set_source_rgba(v / 255, v / 255, v / 255, r.uniform(.12, .6 if v == 255 else .34)); c.set_line_width(r.choice([.6, .8, 1.2])); c.stroke()
sc = arr(s); base = np.float32([213, 208, 205]) + noise(w, h, 260, 5)[..., None] + noise(w, h, 40, 2.4)[..., None] + noise(w, h, 2, 2.2)[..., None]
streak = cv2.warpAffine(cv2.resize(rng.normal(0, 1, (h, 30)).astype(np.float32), (w, h)), np.float32([[1, .5, -300], [0, 1, 0]]), (w, h), borderMode=cv2.BORDER_REFLECT); base += (streak * 1.8)[..., None]
a = sc[..., 3:] / 255; met = base * (1 - a) + sc[..., :3] * a
yy, xx = np.mgrid[:h, :w].astype(np.float32); e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)); met *= (1 - np.clip(1 - (e + noise(w, h, 70, 16)) / 110, 0, 1) ** 2 * .3)[..., None]
save("chapa.webp", met, 78)
def bolt(sz):
    s, c = surf(sz, sz); m = sz / 2; q = sz * .36
    G = cairo.RadialGradient(m + 1, m + 2, q * .7, m + 1, m + 2, q * 1.3); G.add_color_stop_rgba(0, .1, .12, .14, .75); G.add_color_stop_rgba(1, .1, .12, .14, 0); c.set_source(G); c.paint()
    G = cairo.RadialGradient(m - q * .4, m - q * .45, q * .1, m, m, q); [G.add_color_stop_rgb(*k) for k in ((0, .97, .98, .98), (.45, .72, .75, .76), (1, .36, .4, .42))]; c.arc(m, m, q, 0, 7); c.set_source(G); c.fill()
    return s, c
s, c = bolt(64); save("remache.webp", arr(s), 92)
def hole(sz, seed):
    s, c = surf(sz, sz); m = sz / 2; r = random.Random(seed)
    def blob(q, j, n=22): pts = [(m + q * (1 + r.uniform(-j, j)) * math.cos(i / n * 6.2832), m + q * (1 + r.uniform(-j, j)) * math.sin(i / n * 6.2832)) for i in range(n)]; c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]; c.close_path()
    for i in range(9): t = r.random() * 6.28; L = r.uniform(.36, .49) * sz; c.move_to(m + .2 * sz * math.cos(t), m + .2 * sz * math.sin(t)); c.line_to(m + L * math.cos(t), m + L * math.sin(t)); c.set_source_rgba(.15, .15, .17, .55); c.set_line_width(1.3); c.stroke()
    blob(sz * .37, .1); c.set_source_rgb(.55, .58, .6); c.fill(); blob(sz * .33, .12); G = cairo.LinearGradient(m - sz * .3, m - sz * .3, m + sz * .3, m + sz * .3); G.add_color_stop_rgb(0, .5, .52, .54); G.add_color_stop_rgb(1, .98, .98, .98); c.set_source(G); c.fill()
    blob(sz * .24, .14); G = cairo.RadialGradient(m + 3, m + 4, 1, m, m, sz * .25); G.add_color_stop_rgb(0, .16, .13, .12); G.add_color_stop_rgb(1, .02, .02, .03); c.set_source(G); c.fill(); return s
save("impacto.webp", arr(hole(64, 5)), 92)
i = rd("carina_nebula.jpg")[0:700]; i = cv2.resize(i, (1300, 474), interpolation=cv2.INTER_AREA).astype(np.float32); l = i.mean(2, keepdims=True); save("carina.webp", (i * .75 + l * .25), 78)
