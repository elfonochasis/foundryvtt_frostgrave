"""Recorta las piezas de la ficha de figura. Uso: python3 tools/build_sheet_art.py CARPETA_CON_ORIGINALES
Originales (ver assets/ficha/CREDITOS.md): 1930.105.jpg, 2001.79.b.jpg, 1930.661.21.b.jpg, 1974.4.1.jpg, granite_tile_03.jpg, PIA14934.jpg, carina_nebula.jpg"""
import sys, os
import cv2, numpy as np
src, out = sys.argv[1], os.path.join(os.path.dirname(__file__), "..", "assets", "ficha")
os.makedirs(out, exist_ok=True)
rd = lambda n: cv2.imread(os.path.join(src, n))
def save(n, im, w, q=84):
    im = cv2.resize(im, (w, round(im.shape[0] * w / im.shape[1])), interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(out, n), im, [cv2.IMWRITE_WEBP_QUALITY, q])
def alpha(im, m): return np.dstack([im, m])
def poly(shape, pts, blur=5):
    m = np.zeros(shape[:2], np.uint8); cv2.fillPoly(m, [np.array(pts, np.int32)], 255); return cv2.GaussianBlur(m, (blur, blur), 0)

# Frostgrave 1: inicial miniada, vaciada por dentro para el retrato
a = rd("1930.105.jpg")
px = [(395,42),(350,50),(300,64),(250,92),(200,130),(150,180),(110,240),(80,310),(60,390),(48,470),(45,550),(46,630),(50,700),(58,780),(72,850),(95,920),(125,980),(165,1030),(210,1067),(260,1090),(320,1100),(370,1104),(440,1104),(500,1098),(560,1078),(610,1045),(655,1000),(700,940),(735,870),(762,790),(776,720),(781,650),(775,580),(760,520),(746,490),(854,490),(851,430),(836,370),(813,310),(786,262),(751,210),(706,160),(661,120),(610,85),(560,62),(500,46),(440,42)]
hole = poly(a.shape, [((600 if x < 420 else 1600 - 1000) + x / .42, 350 + y / .42) for x, y in px], 9)
edge = np.zeros(a.shape[:2], np.uint8); cv2.rectangle(edge, (150, 160), (3040, 3250), 255, -1); edge = cv2.GaussianBlur(edge, (121, 121), 0)
save("inicial.webp", alpha(a, np.minimum(edge, 255 - hole))[60:3340, 50:3140], 560, 88)
save("orla.webp", rd("2001.79.b.jpg")[82:3280, 2058:2586], 240)
# Vitela: margen en blanco de un antifonario, sin el tono general para poder teñirla
v = cv2.resize(rd("1930.661.21.b.jpg")[420:1650, 420:850], (1000, 1300), interpolation=cv2.INTER_CUBIC).astype(np.float32)
v = v - cv2.GaussianBlur(v, (0, 0), 90) * .75; v += np.float32([196, 222, 236]) - v.mean((0, 1))
save("vitela.webp", np.clip(v, 0, 255).astype(np.uint8), 1000, 72)

# Frostgrave 2: dosel gótico con las jambas acortadas y el vano transparente
b = rd("1974.4.1.jpg")[300:3000, 500:1750]
k, m = 1410, 60; j = 2270 - 300 + 260  # corte en la jamba y reanudación sobre el zócalo
top, bot = b[:k + m].astype(np.float32), b[j - m:2630].astype(np.float32)
t = np.linspace(1, 0, 2 * m)[:, None, None]
b = np.vstack([top[:k - m], top[k - m:k + m] * t + bot[:2 * m] * (1 - t), bot[2 * m:]]).astype(np.uint8)
f = lambda l: [((x - 804) / .3, y / .3) for x, y in l]; H = b.shape[0]
body = poly(b.shape, f([(829,0),(829,107),(849,112),(846,200),(844,325),(844,400)]) + [((843 - 804) / .3, H), ((1151 - 804) / .3, H)] + f([(1151,400),(1151,325),(1146,200),(1146,112),(1165,107),(1165,0)]), 7)
lum = cv2.GaussianBlur(cv2.cvtColor(b, cv2.COLOR_BGR2GRAY), (7, 7), 0).astype(np.float32)
key = (np.clip((lum - 26) / 26, 0, 1) * 255).astype(np.uint8)
free = np.zeros(b.shape[:2], bool); free[:int(38 / .3)] = True; free[int(255 / .3):, int(106 / .3):int(280 / .3)] = True
al = np.where(free, np.minimum(body, key), body)
cool = np.clip(b.astype(np.float32) * np.float32([1.2, 1.06, .93]) * 1.08, 0, 255).astype(np.uint8)
save("dosel.webp", alpha(cool, al)[:, 80:1220], 460, 86)
g = rd("granite_tile_03.jpg"); h, w = g.shape[:2]; g = cv2.cvtColor(g[int(h * .03):int(h * .47), int(w * .025):int(w * .315)], cv2.COLOR_BGR2GRAY)
g = cv2.resize(g, (900, 1300), interpolation=cv2.INTER_CUBIC).astype(np.float32); g = (g - g.mean()) * .22 + cv2.resize(cv2.GaussianBlur(np.random.default_rng(3).normal(0, 60, (130, 90)).astype(np.float32), (0, 0), 9), (900, 1300), interpolation=cv2.INTER_CUBIC) * .9
save("pizarra.webp", np.clip(np.float32([44, 33, 23]) + g[..., None] * np.float32([1, .9, .8]), 0, 255).astype(np.uint8), 900, 70)

# Stargrave: anillos de Saturno sin planeta, pasados a oro, y los acantilados de Carina
s = rd("PIA14934.jpg"); y, x = np.mgrid[:s.shape[0], :s.shape[1]].astype(np.float32)
l = s.max(2).astype(np.float32) / 255; r = np.hypot(x - 960, y - 448)
ring = np.clip((l - .05) * 3.2, 0, 1) * np.clip((r - 352) / 6, 0, 1) * np.where(y > 450 + (290 - 40 * (x > 960)) * np.sqrt(np.clip(1 - ((x - 960) / 860) ** 2, 0, 1)), 0, 1)
stops = np.float32([[30, 28, 70], [52, 92, 214], [120, 190, 255], [214, 240, 255]]); p = np.clip(l * 1.25, 0, 1) * 3; i = np.minimum(p.astype(int), 2); q = (p - i)[..., None]
gold = stops[i] * (1 - q) + stops[i + 1] * q
save("anillos.webp", alpha(gold.astype(np.uint8), (ring * 255).astype(np.uint8))[108:788, 100:1820], 900, 86)
save("carina.webp", rd("carina_nebula.jpg")[60:860], 1400, 78)
