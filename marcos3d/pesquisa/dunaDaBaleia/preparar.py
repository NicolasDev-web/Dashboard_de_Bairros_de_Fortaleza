#!/usr/bin/env python3
"""
Duna da Baleia (Sabiaguaba): junta os dados reais usados no modelo e grava `dados.npz` e `osm.json` nesta pasta.

Uso: python3 marcos3d/pesquisa/dunaDaBaleia/preparar.py <pasta-de-cache>     (numpy, PIL e scipy; ~2 min na primeira vez)

Fontes (todas abertas, sem chave):
- OpenStreetMap (Overpass): relação 7492985 "Morro da Baleia" (o campo de dunas inteiro), CE-010, mangue, matas.
- Copernicus GLO-30 (modelo de superfície, radar TanDEM-X de 2011 a 2015, ~30 m): o relevo do modelo.
- Terrarium z14 (elevation-tiles-prod): segunda fonte de relevo, só para comparar.
- Sentinel-2 L2A (10 m, bandas B02, B03, B04 e B08): posição atual da areia, da crista e da vegetação. Só números.

Referencial: metros a partir de LAT0/LNG0, x = leste, y = norte. As grades têm a linha 0 ao norte.
"""
import json
import math
import os
import struct
import sys
import urllib.parse
import urllib.request
import zlib

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, binary_opening, distance_transform_edt, gaussian_filter, label, map_coordinates

Image.MAX_IMAGE_PIXELS = None
AQUI = os.path.dirname(os.path.abspath(__file__))
CACHE = sys.argv[1] if len(sys.argv) > 1 else "/tmp/duna-da-baleia"
os.makedirs(CACHE, exist_ok=True)

LAT0, LNG0 = -3.79457, -38.42942          # centro da caixa da relação 7492985 (origem das coordenadas, não o marco)
MX, MY = 111320 * math.cos(math.radians(LAT0)), 110574.0
CENTRO = (-985.0, 1065.0)                 # centro do recorte da miniatura
MEIO, PASSO = 370.0, 2.5                  # meia largura e passo das grades
MIGRACAO = (110.0, 295.0)                 # avanço do relevo de ~2013 até 2026: metros e rumo (ver ficha.md)
ANGULO_REPOUSO = 33.0
# segunda frente de areia, vista no Sentinel-2 de 2026 (andou ~60 m para oeste desde 2018); o desnível de ~2,5 m é
# estimado pelo quanto a faixa escurece com o sol da passagem (rumo ~52°, altura ~57°)
FRENTE_2 = [(-850.0, 1062.0), (-857.0, 1040.0), (-868.0, 1015.0), (-881.0, 985.0), (-885.0, 955.0), (-884.0, 935.0)]
CENAS = {
    "2018": ["2018/8/S2B_24MWA_20180827_0_L2A", "2018/8/S2A_24MWA_20180822_0_L2A"],
    "2022": ["2022/8/S2A_24MWA_20220821_0_L2A", "2022/8/S2B_24MWA_20220816_0_L2A", "2022/8/S2B_24MWA_20220806_0_L2A"],
    "2026": ["2026/8/S2B_24MWA_20260825_0_L2A", "2026/9/S2B_24MWA_20260914_0_L2A", "2026/8/S2A_24MWA_20260802_0_L2A"],
}


def baixar(url, nome=None, dados=None, faixa=None):
    arq = nome and os.path.join(CACHE, nome)
    if arq and os.path.exists(arq):
        return open(arq, "rb").read()
    cab = {"User-Agent": "duna-ref/1.0", "Accept": "*/*"}
    if faixa:
        cab["Range"] = f"bytes={faixa[0]}-{faixa[1]}"
    r = urllib.request.urlopen(urllib.request.Request(url, dados, cab), timeout=120).read()
    if arq:
        open(arq, "wb").write(r)
    return r


def bilinear(a, c, r):
    return map_coordinates(a, [r, c], order=1, mode="nearest")


# ——— OpenStreetMap
CONSULTA = """[out:json][timeout:90];(relation(7492985);
way(-3.800,-38.452,-3.768,-38.418)[natural];relation(-3.800,-38.452,-3.768,-38.418)[natural];
way(-3.800,-38.452,-3.768,-38.418)[highway];way(1213169921););out meta geom;"""


def osm():
    d = json.loads(baixar("https://overpass-api.de/api/interpreter", "osm-duna.json", urllib.parse.urlencode({"data": CONSULTA}).encode()))
    p = lambda g: [[round((q["lon"] - LNG0) * MX, 1), round((q["lat"] - LAT0) * MY, 1)] for q in g if q]
    por_id = {(e["type"], e["id"]): e for e in d["elements"]}
    via = lambda i: p(por_id[("way", i)]["geometry"])
    # duas pistas da CE-010 no recorte, na ordem sul → norte
    leste = via(1237841557) + via(601661627)[1:]
    oeste = (via(1237841554) + via(1237841555)[1:] + via(1237841556)[1:] + via(423121528)[1:])[::-1]
    saida = {"base": d["osm3s"]["timestamp_osm_base"], "pista_leste": leste, "pista_oeste": oeste,
             "areia": [{"papel": m["role"], "pontos": p(m["geometry"])} for m in por_id[("relation", 7492985)]["members"] if "geometry" in m],
             "complexo": via(1213169921), "outros": []}
    for e in d["elements"]:
        n = e.get("tags", {}).get("natural")
        if n in ("wood", "wetland", "water", "scrub", "beach", "coastline"):
            for g in ([e["geometry"]] if e["type"] == "way" else [m["geometry"] for m in e["members"] if "geometry" in m]):
                saida["outros"].append({"id": e["id"], "natural": n, "pontos": p(g)})
    return saida


# ——— relevo
def copernicus(X, Y):
    nome = "Copernicus_DSM_COG_10_S04_00_W039_00_DEM"
    baixar(f"https://copernicus-dem-30m.s3.amazonaws.com/{nome}/{nome}.tif", "cop.tif")
    a = np.asarray(Image.open(os.path.join(CACHE, "cop.tif")).crop((1900, 2700, 2200, 3000)))
    lon, lat = LNG0 + X / MX, LAT0 + Y / MY
    # georreferência do próprio arquivo: canto do primeiro pixel em −39°, −3° (PixelIsArea), centro a meio pixel
    c, r = (lon + 39) * 3600 - 0.5 - 1900, (-3 - lat) * 3600 - 0.5 - 2700
    return map_coordinates(a, [r, c], order=3), bilinear(a, c, r)


def terrarium(X, Y, z=14):
    n = 2 ** z
    x0 = int((LNG0 + 180) / 360 * n) - 1
    y0 = int((1 - math.asinh(math.tan(math.radians(LAT0))) / math.pi) / 2 * n) - 1
    m = np.zeros((768, 768))
    for i in range(3):
        for j in range(3):
            nome = f"t{z}_{x0 + i}_{y0 + j}.png"
            baixar(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x0 + i}/{y0 + j}.png", nome)
            a = np.asarray(Image.open(os.path.join(CACHE, nome)).convert("RGB")).astype(float)
            m[j * 256:j * 256 + 256, i * 256:i * 256 + 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    c = ((LNG0 + X / MX + 180) / 360 * n - x0) * 256 - 0.5
    r = ((1 - np.arcsinh(np.tan(np.radians(LAT0 + Y / MY))) / math.pi) / 2 * n - y0) * 256 - 0.5
    return bilinear(m, c, r)


# ——— Sentinel-2: leitor mínimo de COG (só os blocos da janela)
def utm24s(lat, lon):
    a, f = 6378137.0, 1 / 298.257223563
    e2 = f * (2 - f)
    ep, k0, p = e2 / (1 - e2), 0.9996, np.radians(lat)
    N, T, C = a / np.sqrt(1 - e2 * np.sin(p) ** 2), np.tan(p) ** 2, ep * np.cos(p) ** 2
    A = np.radians(lon + 39) * np.cos(p)
    M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32) * np.sin(2 * p) + 15 * e2 ** 2 / 256 * np.sin(4 * p))
    return 500000 + k0 * N * (A + (1 - T + C) * A ** 3 / 6), 1e7 + k0 * (M + N * np.tan(p) * (A ** 2 / 2 + (5 - T + 9 * C) * A ** 4 / 24))


def banda(url, chave, X, Y):
    arq = os.path.join(CACHE, chave + ".npy")
    if os.path.exists(arq):
        return np.load(arq)
    E, N = utm24s(LAT0 + Y / MY, LNG0 + X / MX)
    c, r = (E - 499980) / 10 - 0.5, (9600040 - N) / 10 - 0.5
    c0, r0 = int(c.min()) - 2, int(r.min()) - 2
    w, h = int(c.max()) - c0 + 4, int(r.max()) - r0 + 4
    H = baixar(url, faixa=(0, 65535))
    ini = struct.unpack("<I", H[4:8])[0]
    t, tam = {}, {3: "H", 4: "I"}
    for i in range(struct.unpack("<H", H[ini:ini + 2])[0]):
        g, ty, ct, v = struct.unpack("<HHI4s", H[ini + 2 + 12 * i:ini + 14 + 12 * i])
        if ty in tam:
            z = struct.calcsize(tam[ty]) * ct
            t[g] = struct.unpack(f"<{ct}{tam[ty]}", v[:z] if z <= 4 else H[struct.unpack("<I", v)[0]:][:z])
    b, nx, sai = t[322][0], -(-t[256][0] // t[322][0]), np.zeros((h, w))
    for ty in range(r0 // b, (r0 + h - 1) // b + 1):
        for tx in range(c0 // b, (c0 + w - 1) // b + 1):
            k = ty * nx + tx
            a = np.frombuffer(zlib.decompress(baixar(url, faixa=(t[324][k], t[324][k] + t[325][k] - 1))), "<u2").reshape(b, b)
            if t.get(317, (1,))[0] == 2:
                a = np.cumsum(a, axis=1, dtype="u8").astype("u2")
            y0, x0 = ty * b - r0, tx * b - c0
            ys, xs = slice(max(0, y0), min(h, y0 + b)), slice(max(0, x0), min(w, x0 + b))
            sai[ys, xs] = a[ys.start - y0:ys.stop - y0, xs.start - x0:xs.stop - x0]
    v = map_coordinates(sai, [r - r0, c - c0], order=3) * 1e-4
    np.save(arq, v)
    return v


def sentinel(ano, X, Y):
    base = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/24/M/WA/"
    return np.median([[banda(f"{base}{c}/{k}.tif", f"{c.rsplit('/', 1)[1]}_{k}", X, Y) for k in ("B04", "B03", "B02", "B08")] for c in CENAS[ano]], axis=0)


def distancia_linha(X, Y, linha):
    """Distância (sem sinal) de cada ponto a uma polilinha"""
    d = np.full(X.shape, 1e9)
    for (x1, y1), (x2, y2) in zip(linha, linha[1:]):
        dx, dy = x2 - x1, y2 - y1
        t = np.clip(((X - x1) * dx + (Y - y1) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
        d = np.minimum(d, np.hypot(X - x1 - t * dx, Y - y1 - t * dy))
    return d


def main():
    g = np.arange(-MEIO, MEIO + 0.01, PASSO)
    X, Y = np.meshgrid(CENTRO[0] + g, CENTRO[1] - g)
    o = osm()
    # campo inteiro, grosso, para a figura de situação
    G = np.arange(-1400, 1401, 10.0)
    GX, GY = np.meshgrid(G, -G + 100)
    situacao = copernicus(GX, GY)[1]

    zc, zb = copernicus(X, Y)
    zt = terrarium(X, Y)
    s = {a: sentinel(a, X, Y) for a in CENAS}
    ndvi = {a: (v[3] - v[0]) / (v[3] + v[0]) for a, v in s.items()}

    # lado do mangue (a oeste da CE-010) e a CE-010
    dist_pista = np.minimum(distancia_linha(X, Y, o["pista_leste"]), distancia_linha(X, Y, o["pista_oeste"]))
    linha = np.array(o["pista_leste"])
    x_pista = np.interp(Y, linha[:, 1], linha[:, 0])          # a pista só cresce para o norte: serve como função de y
    lado = X < x_pista
    cota = float(np.median(zb[dist_pista < 6]))               # cota da CE-010, medida ao longo das duas pistas

    # vegetação de hoje (NDVI > 0,25), mata contínua (as moitas ilhadas não seguram o relevo) e a areia móvel ligada à duna
    verde = ndvi["2026"] > 0.25
    mata = gaussian_filter(verde.astype(float), 22 / PASSO) > 0.5
    livre = (ndvi["2026"] < 0.25) & ~lado & (dist_pista > 11)
    grupos, _ = label(binary_opening(livre | (~mata & verde & ~lado & (dist_pista > 11)), iterations=4))
    ij = int(round((CENTRO[1] + MEIO - 1050) / PASSO)), int(round((-950 - CENTRO[0] + MEIO) / PASSO))
    duna = binary_dilation(grupos == grupos[ij], iterations=3) & ~lado & (dist_pista > 6)
    areia = duna & (ndvi["2026"] < 0.13)

    # 1) o Copernicus é de superfície: tira as copas (estimativa: 4 m na mata, com borda suave)
    copa = gaussian_filter(verde.astype(float), 12 / PASSO) * 4.0
    fixo = gaussian_filter(zc, 13 / PASSO) - copa
    # 2) areia móvel: o relevo de ~2013 anda MIGRACAO metros até 2026
    dx, dy = MIGRACAO[0] * math.sin(math.radians(MIGRACAO[1])), MIGRACAO[0] * math.cos(math.radians(MIGRACAO[1]))
    movel = gaussian_filter(copernicus(X - dx, Y - dy)[0], 13 / PASSO)
    f2 = np.array(FRENTE_2)[::-1]
    e = X - np.interp(Y, f2[:, 1], f2[:, 0])                  # distância para leste da segunda frente
    ponta = np.clip((Y - 925) / 30, 0, 1) * np.clip((1072 - Y) / 30, 0, 1)
    movel += ponta * np.where(e > 0, 1.3 * np.exp(-e / 45), -1.2 * np.exp(e / 30)) * np.clip(np.abs(e) / 2, 0, 1)
    # 3) fora da duna vale o relevo parado; dentro, a areia não passa do ângulo de repouso a partir da borda
    pe = distance_transform_edt(duna) * PASSO
    i = distance_transform_edt(duna, return_distances=False, return_indices=True)
    base = gaussian_filter(fixo, 4)[i[0], i[1]]
    base[(dist_pista[i[0], i[1]] < 14)] = cota
    teto = gaussian_filter(base, 5) + math.tan(math.radians(ANGULO_REPOUSO)) * pe
    dentro = np.minimum(movel, teto)
    # onde a duna encosta na encosta com mata e o relevo parado já é mais alto, vale a transição suave entre os dois
    w = np.clip(pe / 40, 0, 1)
    dentro = np.where(fixo > movel, w * dentro + (1 - w) * np.minimum(fixo, teto), dentro)
    z = np.where(duna, dentro, fixo)
    # 4) lado do mangue e leito da CE-010: planos (o radar vê copas e carros)
    plano = np.clip(1 - (dist_pista - 12) / 25, 0, 1)
    z = np.where(duna, z, plano * cota + (1 - plano) * np.where(lado, np.minimum(z, cota), np.maximum(z, 2.0)))
    z = np.maximum(z, 1.5)
    print("cota da CE-010 (m, Copernicus):", round(cota, 1), "| maior altura no recorte:", round(float(z.max()), 1))

    np.savez_compressed(os.path.join(AQUI, "dados.npz"), centro=CENTRO, meio=MEIO, passo=PASSO, migracao=MIGRACAO, cota_pista=cota,
                        z_copernicus=zb.astype("f2"), z_terrarium=zt.astype("f2"), z_hoje=gaussian_filter(z, 0.7).astype("f2"), lado_mangue=lado,
                        ndvi=ndvi["2026"].astype("f2"), rgb=(np.clip(s["2026"][:3], 0, 1) * 255).astype("u1"), mata=mata, areia=areia, duna=duna,
                        rgb2018=(np.clip(s["2018"][:3], 0, 1) * 255).astype("u1"), rgb2022=(np.clip(s["2022"][:3], 0, 1) * 255).astype("u1"),
                        situacao=situacao.astype("f2"))
    json.dump(o, open(os.path.join(AQUI, "osm.json"), "w"), separators=(",", ":"))


main()
