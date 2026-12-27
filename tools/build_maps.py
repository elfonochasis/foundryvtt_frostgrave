"""Tapetes de mesa procedurales, uno por ambientación. Uso: python3 tools/build_maps.py  (necesita numpy y opencv)"""
import numpy as np, cv2, os
N = 2400
R = np.random.default_rng(7)
out = os.path.join(os.path.dirname(__file__), '..', 'assets')
def fbm(base=4, octs=7, gain=.55, seed=None):
    a = np.zeros((N, N), np.float32); amp = 1; tot = 0
    for o in range(octs):
        n = min(N, base * 2 ** o)
        a += amp * cv2.resize(R.random((n, n), dtype=np.float32), (N, N), interpolation=cv2.INTER_CUBIC); tot += amp; amp *= gain
    a /= tot
    return np.clip((a - .5) * 2.2 + .5, 0, 1)
def mix(a, b, t): t = t[..., None]; return a * (1 - t) + b * t
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (5, 3, 1)], np.float32)
def step(x, a, b): return np.clip((x - a) / (b - a), 0, 1)
def light(h, k): h = cv2.GaussianBlur(h, (0, 0), 5); k *= .4; gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=5); gy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=5); return np.clip(1 - (gx + gy) * k, .62, 1.22)
def cells(n, jit=.42, aspect=1.0):
    """Losas irregulares: distancia al borde y tono por losa."""
    m = np.zeros((N, N), np.int32); pts = []
    for j in range(-1, n + 2):
        for i in range(-1, int(n * aspect) + 2):
            pts.append(((i + .5 * (j % 2) + .5 + R.uniform(-jit, jit) * .5) * N / (n * aspect), (j + .5 + R.uniform(-jit, jit) * .5) * N / n))
    pts = np.array(pts, np.float32)
    im = np.full((N, N), 255, np.uint8)
    sub = cv2.Subdiv2D((-1500, -1500, N + 3000, N + 3000)); [sub.insert((float(x), float(y))) for x, y in pts]
    F, _ = sub.getVoronoiFacetList([]); tone = np.zeros((N, N), np.float32)
    for f in F:
        p = f.astype(np.int32); cv2.fillConvexPoly(tone, p, float(R.random())); cv2.polylines(im, [p], True, 0, 3)
    return cv2.distanceTransform(im, cv2.DIST_L2, 5), tone
def save(img, name, vig=.35):
    y, x = np.mgrid[-1:1:N * 1j, -1:1:N * 1j].astype(np.float32); img = img * (1 - vig * np.clip(x * x + y * y - .5, 0, 1.5) / 1.5)[..., None]
    cv2.imwrite(os.path.join(out, name + '.webp'), np.clip(img, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80])
def cracks(n, w): d, _ = cells(n, 1.5); warp = fbm(6, 6); m = cv2.remap(d, (np.mgrid[0:N, 0:N][1] + (warp - .5) * 160).astype(np.float32), (np.mgrid[0:N, 0:N][0] + (fbm(6, 6) - .5) * 160).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); return 1 - step(m, 0, w)
# Frostgrave 2: plaza helada
big, fine = fbm(3, 8), fbm(40, 5)
d, t = cells(34); stone = mix(np.full((N, N, 3), rgb('#33465a'), np.float32), np.full((N, N, 3), rgb('#5d7488'), np.float32), t * .7 + fine * .3)
stone = mix(np.full((N, N, 3), rgb('#0e1a26'), np.float32), stone, step(d, 2, 9))
ice = mix(np.full((N, N, 3), rgb('#1d5674'), np.float32), np.full((N, N, 3), rgb('#7cc3dd'), np.float32), fbm(5, 7))
ice = mix(ice, np.full((N, N, 3), rgb('#e6f8ff'), np.float32), np.clip(cracks(7, 5) * .8 + cracks(16, 3) * .4, 0, 1))
snow = mix(np.full((N, N, 3), rgb('#8fabc0'), np.float32), np.full((N, N, 3), rgb('#cfe0ea'), np.float32), fbm(8, 7))
img = mix(stone, ice, step(fbm(3, 5), .66, .69)); h = big * .8 + fine * .2; img = mix(img, snow * light(h, 1.4)[..., None], step(h, .50, .57)); save(img, 'mesa-hielo')
# Frostgrave 1: callejón embarrado y pergamino viejo
big, fine = fbm(3, 8), fbm(50, 5); d, t = cells(44, .3)
stone = mix(np.full((N, N, 3), rgb('#4d4335'), np.float32), np.full((N, N, 3), rgb('#94836a'), np.float32), t * .65 + fine * .35)
stone = mix(np.full((N, N, 3), rgb('#1d1610'), np.float32), stone, step(d, 2, 8))
mud = mix(np.full((N, N, 3), rgb('#2f2317'), np.float32), np.full((N, N, 3), rgb('#6a4f33'), np.float32), fbm(9, 7))
img = mix(stone, mud * light(fbm(10, 6), 1.2)[..., None], step(big, .52, .62) * .92); snow = mix(np.full((N, N, 3), rgb('#9c917e'), np.float32), np.full((N, N, 3), rgb('#c9bfab'), np.float32), fine)
h = fbm(4, 8); img = mix(img, snow * light(h, 1.6)[..., None], step(h, .60, .68) * .9); save(img, 'mesa-ruinas', .5)
# Stargrave: puerto espacial en un mundo de polvo
img = mix(np.full((N, N, 3), rgb('#333f43'), np.float32), np.full((N, N, 3), rgb('#4d5c60'), np.float32), fbm(6, 7)); s = N // 12; tone = cv2.resize(R.random((12, 12), dtype=np.float32), (N, N), interpolation=cv2.INTER_NEAREST); img *= (.88 + tone * .24)[..., None]
pl = img.astype(np.uint8).copy()
for i in range(0, N + 1, s):
    for (a, b) in (((i, 0), (i, N)), ((0, i), (N, i))): cv2.line(pl, a, b, (28, 23, 18), 7); cv2.line(pl, (a[0] + 5, a[1] + 5), (b[0] + 5, b[1] + 5), (120, 112, 100), 1)
for i in range(12):
    for j in range(12):
        for dx, dy in ((18, 18), (s - 18, 18), (18, s - 18), (s - 18, s - 18)): cv2.circle(pl, (i * s + dx, j * s + dy), 5, (40, 34, 28), -1, cv2.LINE_AA)
mk = np.zeros((N, N, 3), np.uint8); c = (N // 2, N // 2)
cv2.circle(mk, c, 640, (46, 181, 255), 16, cv2.LINE_AA); cv2.circle(mk, c, 200, (46, 181, 255), 10, cv2.LINE_AA)
for a in range(0, 360, 45): r = np.deg2rad(a); cv2.line(mk, (int(c[0] + np.cos(r) * 700), int(c[1] + np.sin(r) * 700)), (int(c[0] + np.cos(r) * 860), int(c[1] + np.sin(r) * 860)), (46, 181, 255), 16, cv2.LINE_AA)
wear = step(fbm(20, 6), .36, .6); m = (mk.max(2) > 0).astype(np.float32) * wear * .8; img = mix(pl.astype(np.float32), mk.astype(np.float32), m)
img = img * (1 - .45 * step(fbm(5, 7), .6, .8))[..., None]; dust = mix(np.full((N, N, 3), rgb('#6f4a2e'), np.float32), np.full((N, N, 3), rgb('#b07d4e'), np.float32), fbm(9, 7)); h = fbm(3, 8); img = mix(img, dust * light(h, 1.5)[..., None], step(h, .55, .68) * .93); save(img, 'mesa-puerto')
