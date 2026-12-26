#!/usr/bin/env python3
"""
Prova de fidelidade da Duna da Baleia: dado contra modelo.  python3 prova.py  (numpy, scipy, PIL, matplotlib)
- prova-mapa.png: situação na relação 7492985, dado do recorte e vista de topo do modelo, na mesma orientação e escala;
- prova-perfis.png: perfis norte-sul, leste-oeste e perpendicular à crista.
Antes: preparar.py, blender/dunaDaBaleia.py e `npm run render -- --ids dunaDaBaleia --vistas topo`.
"""
import json
import math
import os
import struct

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.colors import LightSource
from PIL import Image
from scipy.ndimage import map_coordinates

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.join(AQUI, "..", "..")
d = np.load(os.path.join(AQUI, "dados.npz"))
osm = json.load(open(os.path.join(AQUI, "osm.json")))
lay = json.load(open(os.path.join(RAIZ, "blender", "saida", "dunaDaBaleia-layout.json")))
K, V, RR, ZB = (lay["escala"][k] for k in ("K", "V", "raioReal", "zBase"))
(CX, CY), MEIO, PASSO = d["centro"], float(d["meio"]), float(d["passo"])
TINTA, FRACA, AZUL, LARANJA, CINZA = "#191919", "#666666", "#257de0", "#f47230", "#9a9a9a"
plt.rcParams.update({"font.size": 10, "text.color": TINTA, "axes.edgecolor": "#cccccc", "axes.labelcolor": FRACA, "xtick.color": FRACA, "ytick.color": FRACA})


def grade(g, x, y):
    return map_coordinates(np.asarray(g, float), [(CY + MEIO - y) / PASSO, (x - CX + MEIO) / PASSO], order=1)


def malha():
    """Vértices e triângulos do relevo exportado pelo Blender, de volta a metros reais"""
    b = open(os.path.join(RAIZ, "blender", "saida", "dunaDaBaleia-pecas.glb"), "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j, base = json.loads(b[20:20 + n]), 28 + n
    def acc(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        t = {5126: "<f4", 5125: "<u4", 5123: "<u2"}[a["componentType"]]
        c = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        return np.frombuffer(b, t, a["count"] * c, base + v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, c)
    P, F, k = [], [], 0
    for no in j["nodes"]:
        if no.get("name") not in ("Duna_Areia", "Duna_Face_Avalanche", "Solo_Vegetado"):
            continue
        for p in j["meshes"][no["mesh"]]["primitives"]:
            v = acc(p["attributes"]["POSITION"])
            P.append(v); F.append(acc(p["indices"]).reshape(-1, 3).astype(int) + k); k += len(v)
    P, F = np.concatenate(P), np.concatenate(F)
    return np.column_stack([P[:, 0] / K + CX, -P[:, 2] / K + CY, (P[:, 1] - 0.25) / (K * V) + ZB]), F


P, F = malha()


def modelo(x, y):
    """Altura do modelo (triângulo a triângulo) nos pontos pedidos"""
    a, b, c = (P[F[:, k]] for k in range(3))
    den = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
    den = np.where(np.abs(den) < 1e-9, np.nan, den)
    out = []
    for px, py in zip(x, y):
        u = ((b[:, 1] - c[:, 1]) * (px - c[:, 0]) + (c[:, 0] - b[:, 0]) * (py - c[:, 1])) / den
        v = ((c[:, 1] - a[:, 1]) * (px - c[:, 0]) + (a[:, 0] - c[:, 0]) * (py - c[:, 1])) / den
        w = 1 - u - v
        k = np.where((u > -1e-6) & (v > -1e-6) & (w > -1e-6))[0]
        out.append(u[k[0]] * a[k[0], 2] + v[k[0]] * b[k[0], 2] + w[k[0]] * c[k[0], 2] if len(k) else np.nan)
    return np.array(out)


crista = np.array([[x / K + CX, -z / K + CY] for x, _, z in lay["crista"]])

# ——— a crista do modelo contra a crista vista no Sentinel-2 de 2026 (primeira queda de brilho rumo à pista)
lum = d["rgb"].astype(float).mean(0)
pista = np.array(osm["pista_leste"])
obs, desvio = [], []
for a, b in zip(pista, pista[1:]):
    comp = np.hypot(*(b - a))
    t = (b - a) / comp
    n = np.array([t[1], -t[0]])
    for s in np.arange(0, comp, 10):
        p = a + t * s
        dd = np.arange(18, 56, 1.0)
        x, y = p[0] + n[0] * dd, p[1] + n[1] * dd
        if not (1060 < p[1] < 1178):
            continue
        g = np.gradient(grade(lum, x, y))
        k = int(np.argmax(g[2:-2])) + 2
        q = np.array([x[k], y[k]])
        obs.append(q)
        e = (crista - p) @ n
        lado = np.abs((crista - p) @ t)
        desvio.append(e[np.argmin(lado)] - dd[k])
obs, desvio = np.array(obs), np.array(desvio)
print("crista modelo − Sentinel-2 (m): mediana %.1f; em módulo: mediana %.1f, 80%% até %.1f, maior %.1f, n=%d" % (np.median(desvio), np.median(np.abs(desvio)), np.percentile(np.abs(desvio), 80), np.abs(desvio).max(), len(desvio)))

T = crista[int(np.argmin(np.hypot(crista[:, 0] + 1060, crista[:, 1] - 1098)))]
lat, lng = -3.79457 + T[1] / 110574, -38.42942 + T[0] / (111320 * math.cos(math.radians(3.79457)))
print("topo recomendado: x=%.0f y=%.0f → lat %.5f, lng %.5f; cota no modelo %.1f m, CE-010 %.1f m" % (*T, lat, lng, modelo([T[0]], [T[1]])[0], float(d["cota_pista"])))

# ——— mapa
fig, ax = plt.subplots(1, 3, figsize=(18, 6.6), facecolor="white")
ls = LightSource(315, 40)
sit = d["situacao"].astype(float)
ax[0].imshow(ls.shade(sit, plt.cm.YlOrBr, vert_exag=3, dx=10, dy=10, vmin=-5, vmax=70, blend_mode="soft"), extent=[-1400, 1400, -1300, 1500])
for m in osm["areia"]:
    ax[0].plot(*np.array(m["pontos"]).T, color=TINTA, lw=1.4)
for k in ("pista_leste", "pista_oeste"):
    ax[0].plot(*np.array(osm[k]).T, color=AZUL, lw=1.4)
ax[0].add_patch(plt.Circle((CX, CY), RR, fill=False, ec=LARANJA, lw=3))
ax[0].plot(*T, "o", ms=8, color=LARANJA, mec="white", mew=1.5)
ax[0].plot(0, 0, "x", ms=8, color=TINTA)
ax[0].annotate("centro da caixa da relação\n(não é a duna visitada)", (0, 0), (-1330, -900), color=TINTA, fontsize=9, arrowprops=dict(arrowstyle="-", color=FRACA))
ax[0].annotate("recorte da miniatura\n(raio de 300 m)", (CX + 215, CY + 215), (-420, 1330), color=TINTA, fontsize=9, arrowprops=dict(arrowstyle="-", color=FRACA))
ax[0].set(xlim=(-1400, 1400), ylim=(-1300, 1500), title="Onde fica: relação OSM 7492985, \"Morro da Baleia\"\n(contorno preto) sobre o Copernicus GLO-30")

g = np.arange(-MEIO, MEIO + 0.1, PASSO)
ext = [CX - MEIO, CX + MEIO, CY - MEIO, CY + MEIO]
rgb = np.clip(np.moveaxis(d["rgb"].astype(float), 0, -1) / 255 / 0.55, 0, 1) ** 0.75
ax[1].imshow(rgb, extent=ext)
cs = ax[1].contour(CX + g, CY - g, d["z_copernicus"].astype(float), levels=range(5, 46, 5), colors=TINTA, linewidths=0.7, alpha=0.75)
ax[1].clabel(cs, fmt="%d m", fontsize=8)
for m in osm["areia"]:
    ax[1].plot(*np.array(m["pontos"]).T, color="#ec4647", lw=1.6)
for k in ("pista_leste", "pista_oeste"):
    ax[1].plot(*np.array(osm[k]).T, color=AZUL, lw=1.6)
ax[1].plot(*obs.T, "o", ms=5, color="white", mec=TINTA, mew=1)
ax[1].set_title("Dado: Sentinel-2 (ago–set 2026), curvas do Copernicus (2011–2015),\nareia do OSM (vermelho), CE-010 (azul), crista no satélite (círculos)")

topo = np.asarray(Image.open(os.path.join(RAIZ, "renders", "dunaDaBaleia", "tsx-topo.png")).convert("RGB"))
fundo = np.abs(topo.astype(int) - np.array([42, 49, 184])).sum(-1) > 40
xs, ys = np.where(fundo.any(0))[0], np.where(fundo.any(1))[0]
px, cx, cy = (xs[-1] - xs[0] + 1) / 68.0, (xs[0] + xs[-1] + 1) / 2, (ys[0] + ys[-1] + 1) / 2     # o pedestal tem 68 m
ax[2].imshow(topo, extent=[CX - cx / px / K, CX + (topo.shape[1] - cx) / px / K, CY - (topo.shape[0] - cy) / px / K, CY + cy / px / K])
for m in osm["areia"]:
    q = np.array(m["pontos"])
    q = np.concatenate([np.linspace(a, b, 20) for a, b in zip(q, q[1:])])
    q[np.hypot(q[:, 0] - CX, q[:, 1] - CY) > RR] = np.nan
    ax[2].plot(*q.T, color="#ec4647", lw=1.6)
ax[2].plot(*obs.T, "o", ms=5, color="white", mec=TINTA, mew=1)
ax[2].set_title("Modelo visto de cima (render), na mesma escala,\ncom o contorno do OSM e a crista do satélite por cima")
for a in ax[1:]:
    a.add_patch(plt.Circle((CX, CY), RR, fill=False, ec=LARANJA, lw=2.5))
    a.set(xlim=(CX - 330, CX + 330), ylim=(CY - 330, CY + 330))
for a in ax:
    a.set_xlabel("metros a leste da origem")
    a.title.set_fontsize(10.5)
    a.annotate("N", (0.955, 0.965), (0.955, 0.875), xycoords="axes fraction", textcoords="axes fraction", ha="center", fontsize=12, fontweight="bold", color=TINTA if a is ax[0] else "white", arrowprops=dict(arrowstyle="->", color=TINTA if a is ax[0] else "white", lw=2))
ax[0].set_ylabel("metros ao norte da origem")
fig.tight_layout()
fig.savefig(os.path.join(AQUI, "prova-mapa.png"), dpi=100)

# ——— perfis
fig, ax = plt.subplots(3, 1, figsize=(13, 12.5), facecolor="white")
t = np.array([math.sin(math.radians(56)), math.cos(math.radians(56))])
n = np.array([t[1], -t[0]])                       # da pista para dentro da duna
s = np.arange(-RR, RR + 1, 3.0)
linhas = [("Norte-sul, passando pela crista (x = %.0f m)" % T[0], np.full_like(s, T[0]), CY + s, CY + s, "metros ao norte da origem (sul à esquerda, norte à direita)"),
          ("Leste-oeste, passando pela crista (y = %.0f m)" % T[1], CX + s, np.full_like(s, T[1]), CX + s, "metros a leste da origem (oeste à esquerda, leste à direita)"),
          ("Perpendicular à face de avalanche (do mangue, a noroeste, para dentro da duna)", T[0] + n[0] * (s + 160), T[1] + n[1] * (s + 160), s + 160, "metros a partir da crista (negativo = lado da CE-010)")]
for a, (tit, x, y, eixo, rot) in zip(ax, linhas):
    r = np.hypot(x - CX, y - CY)
    ok = r < RR - 0.5
    m = modelo(x, y)
    h_mini = np.maximum((grade(d["z_hoje"], x, y) - ZB) * K * V, 0) + 0.25
    a.plot(eixo[ok], grade(d["z_terrarium"], x, y)[ok], color=CINZA, lw=1.3, ls=(0, (4, 2)), label="Terrarium z14 (mais antigo e ruidoso; só comparação)")
    a.plot(eixo[ok], grade(d["z_copernicus"], x, y)[ok], color=AZUL, lw=2, label="Copernicus GLO-30 (medido, 2011–2015, com copas)")
    a.plot(eixo[ok], m[ok], color=LARANJA, lw=2, label="Modelo, sem o exagero das alturas (posição de 2026)")
    borda = ok & (np.abs(m - ((h_mini - 0.25) / (K * V) + ZB)) > 2.0) & (r > RR * 0.68)
    for lado in (eixo[ok].min(), eixo[ok].max()):
        perto = eixo[borda][np.abs(eixo[borda] - lado) < 110] if borda.any() else []
        if len(perto):
            a.axvspan(min(lado, perto.min()), max(lado, perto.max()), color="#eeeeee", zorder=0)
            a.text(np.clip((min(lado, perto.min()) + max(lado, perto.max())) / 2, eixo[ok].min() + 24, eixo[ok].max() - 24), 46, "queda da borda\n(acabamento)", ha="center", va="top", fontsize=8, color=FRACA, clip_on=True)
    a.set(ylim=(-2, 47), xlim=(eixo[ok].min(), eixo[ok].max()), ylabel="altitude (m)", xlabel=rot)
    a.set_title(tit, loc="left", fontsize=11, fontweight="bold")
    a.grid(axis="y", color="#e6e6e6", lw=0.8)
    a.spines[["top", "right"]].set_visible(False)
ax[2].annotate("crista (Sentinel-2 e conta de 33°)", (0, modelo([T[0]], [T[1]])[0]), (15, 41), color=TINTA, fontsize=9, arrowprops=dict(arrowstyle="-", color=FRACA))
ax[2].annotate("CE-010", (-45, 5), (-75, 15), color=TINTA, fontsize=9, arrowprops=dict(arrowstyle="-", color=FRACA))
fig.legend(*ax[0].get_legend_handles_labels(), loc="upper left", bbox_to_anchor=(0.03, 0.995), ncol=3, frameon=False, fontsize=9)
fig.tight_layout(rect=(0, 0, 1, 0.965))
fig.savefig(os.path.join(AQUI, "prova-perfis.png"), dpi=100)
