"""Tapetes de mesa (dos por ambientación) y texturas de la escenografía. Suelos de poco contraste: las fichas mandan. Uso: python3 tools/build_maps.py  (necesita numpy y opencv)"""
import numpy as np, cv2, os
N = 3000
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
    sub = cv2.Subdiv2D((-3 * N, -3 * N, 7 * N, 7 * N)); [sub.insert((float(x), float(y))) for x, y in pts]
    F, _ = sub.getVoronoiFacetList([]); tone = np.zeros((N, N), np.float32)
    for f in F:
        p = f.astype(np.int32); cv2.fillConvexPoly(tone, p, float(R.random())); cv2.polylines(im, [p], True, 0, 3)
    return cv2.distanceTransform(im, cv2.DIST_L2, 5), tone
def save(img, name, vig=.22):
    y, x = np.mgrid[-1:1:N * 1j, -1:1:N * 1j].astype(np.float32); img = img * (1 - vig * np.clip(x * x + y * y - .5, 0, 1.5) / 1.5)[..., None]
    cv2.imwrite(os.path.join(out, name + '.webp'), np.clip(img, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 78])
def cracks(n, w): d, _ = cells(n, 1.5); warp = fbm(6, 6); m = cv2.remap(d, (np.mgrid[0:N, 0:N][1] + (warp - .5) * 160).astype(np.float32), (np.mgrid[0:N, 0:N][0] + (fbm(6, 6) - .5) * 160).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); return 1 - step(m, 0, w)
def flat(h): return np.full((N, N, 3), rgb(h), np.float32)
def grad(a, b, t): return mix(flat(a), flat(b), t)
# Tapetes. Tonos medios y apagados para que destaquen fichas claras y aros de color.
def paving(n, joint, lo, hi, jit): d, t = cells(n, jit); return mix(flat(joint), grad(lo, hi, t * .55 + fbm(60, 4) * .45), step(d, 1.5, 7))
h = fbm(3, 7); snow = grad('#7e95a6', '#a9bcc8', fbm(6, 6)) * light(h, .5)[..., None]
save(mix(paving(40, '#2f4152', '#4c6274', '#647b8c', .42), snow, step(h, .50, .60)), 'mesa-hielo')
ice = mix(grad('#33677f', '#5b93a8', fbm(4, 6)), flat('#a5cfdd'), np.clip(cracks(5, 5) * .55 + cracks(12, 2.5) * .3, 0, 1)); h = fbm(3, 7)
save(mix(ice, grad('#8199a8', '#a7bac6', fbm(8, 5)) * light(h, .5)[..., None], step(h, .60, .70)), 'mesa-lago')
h = fbm(3, 7); street = paving(50, '#2b241b', '#5b4f3e', '#7a6b55', .3)
save(mix(street, grad('#4a3a28', '#65503a', fbm(9, 6)) * light(fbm(8, 5), .5)[..., None], step(h, .54, .66) * .9), 'mesa-ruinas', .3)
h = fbm(3, 7); save(mix(grad('#5b5a3c', '#77734e', fbm(14, 6)), grad('#57452f', '#6f5a3f', fbm(9, 6)), step(h, .48, .60)) * light(h, .6)[..., None], 'mesa-paramo', .3)
def deck(n, lo, hi, line):
    s_ = N // n; im = grad(lo, hi, fbm(6, 6)) * (.94 + cv2.resize(R.random((n, n), dtype=np.float32), (N, N), interpolation=cv2.INTER_NEAREST) * .12)[..., None]; im = np.clip(im, 0, 255).astype(np.uint8).copy(); c = tuple(int(v) for v in rgb(line))
    for i in range(0, N + 1, s_): cv2.line(im, (i, 0), (i, N), c, 5); cv2.line(im, (0, i), (N, i), c, 5)
    return im
im = deck(12, '#4a585c', '#5f6e72', '#333e42'); c = (N // 2, N // 2); cv2.circle(im, c, 800, (70, 150, 190), 14, cv2.LINE_AA)
h = fbm(3, 7); save(mix(im.astype(np.float32), grad('#7a5a3e', '#967252', fbm(9, 6)) * light(h, .6)[..., None], step(h, .58, .72) * .92), 'mesa-puerto')
save(deck(18, '#3f4a50', '#4f5c63', '#2a3338').astype(np.float32), 'mesa-nave', .3)
# Texturas de escenografía
N = 512
def tile(a): b = np.roll(np.roll(a, N // 2, 0), N // 2, 1); y, x = np.mgrid[-1:1:N * 1j, -1:1:N * 1j].astype(np.float32); w = np.clip((np.maximum(abs(x), abs(y)) - .55) / .4, 0, 1); return mix(a, b, w)
def tex(img, name): cv2.imwrite(os.path.join(out, 'terreno', name + '.webp'), np.clip(tile(img), 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82])
os.makedirs(os.path.join(out, 'terreno'), exist_ok=True)
def bricks(lo, hi, joint, bw=128, bh=64):
    y, x = np.mgrid[0:N, 0:N]; r = y // bh; cx = (x + (r % 2) * bw // 2) % N; t = R.random((N // bh, N // bw), dtype=np.float32)[r, cx // bw]; e = np.minimum(np.minimum(cx % bw, bw - cx % bw), np.minimum(y % bh, bh - y % bh)).astype(np.float32)
    return mix(flat(joint), grad(lo, hi, t * .7 + fbm(16, 5) * .3), step(e, 2, 7)) * (1 + .18 * step(e, 12, 4))[..., None]
tex(bricks('#b9c4cb', '#dde4e8', '#4a565e'), 'muro-fg2'); tex(bricks('#b39d77', '#d6c199', '#4b3a24'), 'muro-fg1'); tex(bricks('#8fa0a5', '#aebcc0', '#2f3a3e', 256, 128), 'muro-sg')
tex(bricks('#5f7688', '#7c93a5', '#2b3a47', 64, 32), 'tejado-fg2'); tex(bricks('#8a4a32', '#a9634a', '#41201a', 64, 32), 'tejado-fg1'); y, x = np.mgrid[0:N, 0:N]; tex(grad('#a8652c', '#c98242', (np.sin(x / N * np.pi * 32) * .5 + .5).astype(np.float32)), 'tejado-sg')
d, t = cells(9, .9); tex(mix(flat('#4b4a46'), grad('#8d8a82', '#b9b5aa', t) * light(fbm(12, 4), .8)[..., None], step(d, 3, 10)), 'escombro')
b = fbm(14, 5); tex(grad('#2f4423', '#78924c', step(b, .25, .75)) * light(b, 1.2)[..., None], 'maleza')
w = fbm(5, 4); tex(mix(grad('#1f5f80', '#2f7d9f', w), flat('#8fd0e6'), step(abs(w - .5), .03, .0) * .6), 'agua')
w = fbm(5, 5); tex(mix(grad('#7d1c0c', '#c43a12', w), flat('#ffc04a'), step(abs(w - .5), .07, .0)), 'lava')
tex(bricks('#8c6a43', '#a98357', '#3c2a18', 512, 64), 'madera')
