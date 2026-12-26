# -*- coding: utf-8 -*-
"""
Duna da Baleia (Duna do Pôr do Sol, Sabiaguaba) em miniatura: monta o relevo real, a CE-010 e o plantio.

Uso:  blender --background --python marcos3d/blender/dunaDaBaleia.py
Antes, uma vez (Python do sistema): python3 marcos3d/pesquisa/dunaDaBaleia/preparar.py <cache>  → dados.npz e osm.json

Saídas em marcos3d/blender/saida/ (o DunaDaBaleia.tsx carrega as duas):
    dunaDaBaleia-pecas.glb     areia, solo com mata, areia sobre a pista, as duas pistas, canteiro, passeio e faixas
    dunaDaBaleia-layout.json   copas, arbustos, pessoas, carros e postes (o .tsx instancia), em coordenadas do three

De onde vem cada coisa (detalhe em pesquisa/dunaDaBaleia/ficha.md):
- planta: OpenStreetMap (CE-010, contorno da relação 7492985) e Sentinel-2 de 2026 (areia, mata), 1 pixel = 10 m;
- relevo: Copernicus GLO-30 (~2013) levado 110 m para oés-noroeste, a posição de 2026, com a face de avalanche a 33°
  subindo da beira da CE-010; a crista sai dessa conta e foi conferida contra a crista visível no Sentinel-2.
Recorte: raio real de 300 m → 33,4 m. K = 0,1113 em x e z (único); as alturas levam V vezes K.
Referencial: x = leste, y = norte, z = cima (Blender); o three recebe (x, z, −y).
"""
import json
import math
import os
import random

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, "saida")
DADOS = os.path.join(AQUI, "..", "pesquisa", "dunaDaBaleia")
PREFIXO = "dunaDaBaleia"

RAIO = 33.4                 # borda do modelo (o pedestal tem 34 m)
RAIO_REAL = 300.0
K = RAIO / RAIO_REAL        # 0,1113: planta
V = 1.6                     # exagero das alturas sobre K
Z_BASE = 3.0                # cota real que pousa no pedestal
Y_BORDA = 0.12              # espessura da areia na borda do disco

d = np.load(os.path.join(DADOS, "dados.npz"))
osm = json.load(open(os.path.join(DADOS, "osm.json"), encoding="utf-8"))
CX, CY = d["centro"]
MEIO, PASSO = float(d["meio"]), float(d["passo"])
COTA = float(d["cota_pista"])
rnd = random.Random(2026)


# ——— leitura das grades em coordenadas da miniatura
def amostra(g, x, y):
    c = np.clip((np.asarray(x) / K + MEIO) / PASSO, 0, g.shape[1] - 1.001)
    r = np.clip((MEIO - np.asarray(y) / K) / PASSO, 0, g.shape[0] - 1.001)
    i, j = np.floor(c).astype(int), np.floor(r).astype(int)
    fc, fr = c - i, r - j
    return (g[j, i] * (1 - fc) + g[j, i + 1] * fc) * (1 - fr) + (g[j + 1, i] * (1 - fc) + g[j + 1, i + 1] * fc) * fr


Z = d["z_hoje"].astype(float)
NDVI = d["ndvi"].astype(float)
LUM = d["rgb"].astype(float).mean(0) if d["rgb"].shape[0] == 3 else d["rgb"].astype(float).mean(-1)
DUNA = d["duna"].astype(float)
AREIA = d["areia"]
LUM_AREIA = float(LUM[AREIA].mean())


LEITO = None                                           # marca o leito da CE-010 (definido depois das linhas)


def suave(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def altura(x, y):
    """Altura da miniatura: relevo de 2026 com o exagero V, caindo suave até a borda do disco"""
    h = np.maximum((amostra(Z, x, y) - Z_BASE) * K * V, 0) + 0.25
    r = np.hypot(x, y)
    t = np.arctan2(y, x)
    larg = (1.3 + 1.45 * h) * (1 + 0.2 * np.sin(3 * t + 0.6) + 0.13 * np.sin(7 * t + 2.0))   # mais alto, queda mais longa; sem anel perfeito
    if LEITO is not None:                              # a pista sai reta pela borda, sem cair
        larg = np.where(LEITO(x, y), 0.02, larg)
    return Y_BORDA + np.maximum(h - Y_BORDA, 0) * suave((RAIO - r) / larg)


# ——— linhas da CE-010
def para_mini(linha):
    return [((x - CX) * K, (y - CY) * K) for x, y in linha]


def reamostrar(linha, passo):
    p = np.array(linha)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    t = np.arange(0, s[-1], passo)
    q = np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], 1)
    for _ in range(12):                                # amacia as quinas do traçado do OSM
        q[1:-1] = q[1:-1] * 0.5 + (q[:-2] + q[2:]) * 0.25
    return q


def normais(q):
    t = np.gradient(q, axis=0)
    t /= np.hypot(t[:, 0], t[:, 1])[:, None]
    return np.stack([t[:, 1], -t[:, 0]], 1)            # à direita de quem vai para o norte: lado da duna


LESTE = reamostrar(para_mini(osm["pista_leste"]), 0.5)
OESTE = reamostrar(para_mini(osm["pista_oeste"]), 0.5)
MEIA_PISTA = 0.53                                      # 9,5 m reais por pista: duas faixas e o acostamento com carros
no_disco = lambda q, folga=0.0: np.hypot(q[:, 0], q[:, 1]) < RAIO - folga


def dist_linha(x, y, q):
    return np.sqrt(((np.asarray(x)[..., None] - q[:, 0]) ** 2 + (np.asarray(y)[..., None] - q[:, 1]) ** 2).min(-1))


def leito(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float)
    forma = x.shape
    x, y = np.atleast_1d(x), np.atleast_1d(y)
    fora = np.hypot(x, y) > RAIO - 4.5
    m = np.zeros(x.shape, bool)
    if fora.any():
        m[fora] = np.minimum(dist_linha(x[fora], y[fora], LESTE), dist_linha(x[fora], y[fora], OESTE)) < 1.0
    return m.reshape(forma)


LEITO = leito


def crista():
    """Da beira da pista para dentro da duna, o primeiro ponto em que a face de 33° quebra (a crista)"""
    pts = []
    N = normais(LESTE)
    for p, n in zip(LESTE, N):
        t = np.arange(0.5, 6, 0.04)
        x, y = p[0] + n[0] * t, p[1] + n[1] * t
        if np.hypot(*p) > RAIO - 6 or amostra(DUNA, x[22], y[22]) < 0.5:
            continue
        z = amostra(Z, x, y)
        inc = np.gradient(z, 0.04 / K)
        dentro = np.where((inc < 0.33) & (z > COTA + 6))[0]
        if len(dentro) and t[dentro[0]] < 5.5:
            pts.append((x[dentro[0]], y[dentro[0]]))
    q = np.array(pts)
    for _ in range(6):
        q[1:-1] = q[1:-1] * 0.5 + (q[:-2] + q[2:]) * 0.25
    return q


CRISTA = crista()


# ——— materiais e malhas
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return np.array([v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c])


def material(nome, cor, rug):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*lin(cor), 1)
    b.inputs["Roughness"].default_value = rug
    b.inputs["Metallic"].default_value = 0
    return m


def objeto(nome, verts, faces, mat, normais_canto=None, cores=None, uv=None):
    me = bpy.data.meshes.new(nome)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    me.materials.append(mat)
    ob = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(ob)
    laco = np.empty(len(me.loops), int)
    me.loops.foreach_get("vertex_index", laco)
    if uv is not None:
        camada = me.uv_layers.new(name="UVMap")
        camada.data.foreach_set("uv", np.asarray(uv)[laco].astype("f4").ravel())
    if cores is not None:
        at = me.color_attributes.new("Cor", "FLOAT_COLOR", "POINT")
        at.data.foreach_set("color", np.concatenate([cores, np.ones((len(cores), 1))], 1).astype("f4").ravel())
        me.color_attributes.active_color = at
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    if normais_canto is not None:
        me.normals_split_custom_set([tuple(n) for n in normais_canto])
    return ob


def fita(nome, q, n, a, b, dy, mat, folga=0.0, uv_passo=None, ondas=None):
    """Tira ao longo de uma linha, entre os afastamentos a e b (para a direita), pousada no relevo"""
    dentro = np.maximum(*(np.hypot(q[:, 0] + n[:, 0] * o, q[:, 1] + n[:, 1] * o) for o in (a, b))) < RAIO - 0.05 - folga
    verts, faces, uvs = [], [], []
    ant = None
    i0 = int(np.argmax(dentro))
    for i in np.where(dentro)[0]:
        bb = b if ondas is None else a + (b - a) * ondas[i]
        base = altura(q[i][0], q[i][1])                # as duas bordas na cota do eixo: a pista não torce
        k = len(verts)
        for o in (a, bb):
            verts.append((q[i][0] + n[i][0] * o, q[i][1] + n[i][1] * o, float(base) + dy))
            uvs.append((o / 80 + 0.5, (i - i0) * 0.5 / 80))
        if ant is not None and i == ant + 1:
            f = (k - 2, k - 1, k + 1, k)
            faces.append(f if (b > a) else f[::-1])
        ant = i
    ob = objeto(nome, verts, faces, mat, uv=np.array(uvs) if uv_passo else None)
    return ob


# ——— o relevo
def terreno(M_areia, M_face, M_solo):
    # pontos: malha hexagonal grossa, mais fina onde o relevo dobra; a crista entra como aresta
    fino = np.arange(-RAIO, RAIO + 0.01, 0.25)
    GX, GY = np.meshgrid(fino, fino)
    H = altura(GX, GY)
    lap = np.abs(np.gradient(np.gradient(H, 0.25, axis=0), 0.25, axis=0)) + np.abs(np.gradient(np.gradient(H, 0.25, axis=1), 0.25, axis=1))
    def curva(x, y):
        i, j = np.clip(((np.array([x, y]) + RAIO) / 0.25).astype(int), 2, len(fino) - 3)
        return lap[j - 2:j + 3, i - 2:i + 3].max()
    pontos = []
    dc = lambda x, y: np.hypot(CRISTA[:, 0] - x, CRISTA[:, 1] - y).min()
    for nivel, (passo, lim) in enumerate(((1.0, 0.0), (0.5, 0.42))):
        lin_y = 0
        y = -RAIO
        while y < RAIO:
            x = -RAIO + (passo / 2 if lin_y % 2 else 0)
            while x < RAIO:
                if math.hypot(x, y) < RAIO - passo * 0.55:
                    c = curva(x, y)
                    fina = c > 0.42
                    if (nivel == 1) == bool(fina) and dc(x, y) > passo * 0.45:
                        pontos.append((x, y))
                x += passo
            y += passo * 0.866
            lin_y += 1
    n_borda = 180
    borda = [(RAIO * math.cos(2 * math.pi * i / n_borda), RAIO * math.sin(2 * math.pi * i / n_borda)) for i in range(n_borda)]
    c = reamostrar(CRISTA, 0.35)
    todos = [Vector(p) for p in borda] + [Vector(p) for p in c] + [Vector(p) for p in pontos]
    arestas = [(n_borda + i, n_borda + i + 1) for i in range(len(c) - 1)]
    vs, _, fs, *_ = delaunay_2d_cdt(todos, arestas, [list(range(n_borda))], 1, 1e-5)
    P = np.array([(v.x, v.y) for v in vs])
    z = altura(P[:, 0], P[:, 1])
    fs = [tuple(f) for f in fs]
    F = np.array(fs)
    a = P[F[:, 1]] - P[F[:, 0]]
    b = P[F[:, 2]] - P[F[:, 0]]
    troca = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] < 0
    F[troca] = F[troca][:, ::-1]

    def normal(x, y, e=0.12):
        gx = (altura(x + e, y) - altura(x - e, y)) / (2 * e)
        gy = (altura(x, y + e) - altura(x, y - e)) / (2 * e)
        n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
        return n / np.linalg.norm(n, axis=-1, keepdims=True)

    r = np.hypot(P[:, 0], P[:, 1])
    dentro = np.minimum(1, (RAIO - 0.3) / np.maximum(r, 1e-6))
    NV = normal(P[:, 0] * dentro, P[:, 1] * dentro)
    # na crista, cada lado fica com a sua normal (aresta viva); no resto, uma normal por vértice
    cen = P[F].mean(1)
    NC = NV[F].copy()
    na_crista = np.array([dc(x, y) < 0.05 for x, y in P])
    for k in range(3):
        qual = na_crista[F[:, k]]
        q = P[F[:, k]][qual] * 0.45 + cen[qual] * 0.55
        NC[qual, k] = normal(q[:, 0], q[:, 1])

    # cor: areia do Sentinel-2 (só a variação relativa) e o verde pelo NDVI
    lum = np.clip(amostra(LUM, P[:, 0], P[:, 1]) / LUM_AREIA, 0.9, 1.08)
    nd = amostra(NDVI, P[:, 0], P[:, 1])
    areia, seco, verde, mangue = lin("#efd9ab"), lin("#c9b983"), lin("#6f8247"), lin("#4c6338")
    t1, t2 = suave((nd - 0.12) / 0.14)[:, None], suave((nd - 0.26) / 0.25)[:, None]
    cor = areia * (1 + (lum[:, None] - 1) * 0.9)
    cor = cor * (1 - t1) + seco * t1
    cor = cor * (1 - t2) + verde * t2
    lado = amostra(d["lado_mangue"].astype(float), P[:, 0], P[:, 1])[:, None]
    cor = cor * (1 - lado) + mangue * lado
    uv = P / (2 * RAIO) + 0.5                          # de 0 a 1 no disco: o meshopt só quantiza assim

    ruga = NV[F].mean(1)
    inclinada = np.hypot(ruga[:, 0], ruga[:, 1]) / ruga[:, 2] > 0.7
    lum_cr = np.exp(-(np.array([dc(x, y) for x, y in P]) / 0.35) ** 2)[:, None] * (1 - t1)
    cor = cor * (1 + 0.06 * lum_cr)
    # areia inclinada um tom mais fechado, como no Sentinel-2 (a face aparece ~12% mais escura que o alto)
    decl = np.hypot(NV[:, 0], NV[:, 1]) / NV[:, 2]
    decl = decl * suave((RAIO - 5 - r) / 4)            # a queda da borda é acabamento, não duna: fica sem o tom
    cor = cor * (1 - 0.1 * suave((decl - 0.45) / 0.45)[:, None] * (1 - t1))
    eh_areia = amostra(NDVI, cen[:, 0], cen[:, 1]) < 0.2
    eh_areia &= amostra(d["lado_mangue"].astype(float), cen[:, 0], cen[:, 1]) < 0.5
    # só a face que desce para a pista (do lado do vento é sempre a mesma areia ondulada)
    d_pista = dist_linha(cen[:, 0], cen[:, 1], LESTE)
    d_crista = np.array([np.hypot(CRISTA[:, 0] - x, CRISTA[:, 1] - y).min() for x, y in cen])
    face = eh_areia & inclinada & (d_pista < 5.2) & (d_crista < 5.0) & (np.hypot(cen[:, 0], cen[:, 1]) < RAIO - 7)
    ao_longo = LESTE[-1] - LESTE[len(LESTE) // 2]
    ao_longo = ao_longo / np.hypot(*ao_longo)
    uv_face = np.column_stack([P @ ao_longo / (2 * RAIO) + 0.5, z / (2 * RAIO)])
    for nome, sel, mat in (("Duna_Areia", eh_areia & ~face, M_areia), ("Duna_Face_Avalanche", face, M_face), ("Solo_Vegetado", ~eh_areia, M_solo)):
        usados, inv = np.unique(F[sel], return_inverse=True)
        objeto(nome, np.column_stack([P[usados], z[usados]]), [tuple(map(int, f)) for f in inv.reshape(-1, 3)], mat,
               NC[sel].reshape(-1, 3), cor[usados], (uv_face if mat is M_face else uv)[usados])
    # saia da borda: fecha a espessura até o pedestal
    v, f, cs = [], [], []
    ang = [2 * math.pi * i / n_borda for i in range(n_borda)]
    zb, cb = altura(np.array([p[0] for p in borda]), np.array([p[1] for p in borda])), []
    for i, t in enumerate(ang):
        x, y = borda[i]
        j = int(np.argmin(np.hypot(P[:, 0] - x, P[:, 1] - y)))
        v += [(x, y, float(zb[i])), (x + 0.06 * math.cos(t), y + 0.06 * math.sin(t), 0.0)]
        cs += [cor[j], cor[j] * 0.85]
    for i in range(n_borda):
        a0, b0 = 2 * i, 2 * ((i + 1) % n_borda)
        f.append((a0, a0 + 1, b0 + 1, b0))
    objeto("Borda_Areia", v, f, M_solo, cores=np.array(cs))
    print("terreno:", len(P), "vértices,", len(F), "triângulos; altura máxima", round(float(z.max()), 2))
    return H


# ——— a CE-010
def rodovia(M):
    nl, no = normais(LESTE), normais(OESTE)
    fita("Pista_Sul_Norte", LESTE, nl, -MEIA_PISTA, MEIA_PISTA, 0.05, M["piso"], uv_passo=1)
    fita("Pista_Norte_Sul", OESTE, no, -MEIA_PISTA, MEIA_PISTA, 0.05, M["piso"], uv_passo=1)
    fita("Passeio_Mangue", OESTE, no, -MEIA_PISTA - 0.3, -MEIA_PISTA, 0.075, M["passeio"])
    # canteiro central de capim: entre as duas pistas, ponto a ponto
    meio, meia = [], []
    for p in LESTE:
        k = int(np.argmin(np.hypot(*(OESTE - p).T)))
        meio.append((p + OESTE[k]) / 2)
        meia.append(max(0.0, np.hypot(*(OESTE[k] - p)) / 2 - MEIA_PISTA))
    meio, meia = np.array(meio), np.array(meia)
    n = normais(meio)
    verts, faces, ant = [], [], None
    for i in np.where(np.hypot(meio[:, 0], meio[:, 1]) + 0.12 < RAIO)[0]:
        if meia[i] < 0.06:
            ant = None
            continue
        base = float(altura(*meio[i]))
        k = len(verts)
        for o, dy in ((-meia[i], 0.05), (-meia[i] * 0.8, 0.11), (meia[i] * 0.8, 0.11), (meia[i], 0.05)):
            verts.append((meio[i][0] + n[i][0] * o, meio[i][1] + n[i][1] * o, base + dy))
        if ant == i - 1:
            for j in range(3):
                faces.append((k - 4 + j, k - 3 + j, k + 1 + j, k + j))
        ant = i
    objeto("Canteiro_Central", verts, faces, M["capim"])
    # faixas: bordas contínuas e o eixo tracejado de cada pista
    for nome, q, nn in (("Sul_Norte", LESTE, nl), ("Norte_Sul", OESTE, no)):
        fita(f"Faixa_Borda_A_{nome}", q, nn, -0.33, -0.29, 0.058, M["branca"])
        fita(f"Faixa_Borda_B_{nome}", q, nn, 0.29, 0.33, 0.058, M["branca"])
    for nome, q, nn in (("Sul_Norte", LESTE, nl), ("Norte_Sul", OESTE, no)):
        v, f = [], []
        for i in range(0, len(q) - 1, 2):
            if np.hypot(*q[i]) > RAIO - 0.8:
                continue
            k = len(v)
            for p, m in ((q[i], nn[i]), (q[i + 1] * 0.8 + q[i] * 0.2, nn[i])):
                for o in (-0.017, 0.017):
                    v.append((p[0] + m[0] * o, p[1] + m[1] * o, float(altura(*p)) + 0.058))
            f.append((k, k + 1, k + 3, k + 2))
        objeto(f"Faixa_Tracejada_{nome}", v, f, M["branca"])
    # areia que a duna joga sobre o acostamento (foto de 25/12/2024 e O POVO 2017–2025)
    na_duna = amostra(DUNA, LESTE[:, 0] + nl[:, 0] * 1.4, LESTE[:, 1] + nl[:, 1] * 1.4)
    for _ in range(4):
        na_duna[1:-1] = (na_duna[:-2] + na_duna[1:-1] * 2 + na_duna[2:]) / 4
    s = np.arange(len(LESTE))
    onda = na_duna * (0.62 + 0.22 * np.sin(s * 0.9) + 0.16 * np.sin(s * 2.3 + 1))
    q, nn = LESTE[na_duna > 0.08], nl[na_duna > 0.08]
    fita("Areia_Sobre_Pista", q, nn, 0.7, 0.1, 0.066, M["areia_lisa"], ondas=np.clip(onda[na_duna > 0.08], 0.12, 1.05))


# ——— plantio, gente, carros e postes
def layout():
    copas, arbustos = [], []
    def longe_da_pista(x, y, m):
        return min(dist_linha(x, y, LESTE), dist_linha(x, y, OESTE)) > m
    # copas: mata e mangue de hoje (NDVI alto), em malha com sorteio
    passo = 1.5
    y, l = -RAIO, 0
    while y < RAIO:
        x = -RAIO + (passo / 2 if l % 2 else 0)
        while x < RAIO:
            px, py = x + rnd.uniform(-0.42, 0.42), y + rnd.uniform(-0.42, 0.42)
            nd = float(amostra(NDVI, px, py))
            r = math.hypot(px, py)
            mangue = float(amostra(d["lado_mangue"].astype(float), px, py)) > 0.5
            if nd > 0.36 and r < RAIO - 1.1 and longe_da_pista(px, py, 1.6):
                e = rnd.uniform(0.8, 1.12) * min(1.0, 0.55 + (nd - 0.36) * 1.6)
                alt = rnd.uniform(0.8, 1.2) * (1.12 if mangue else 0.9) * min(1.0, 0.5 + (nd - 0.36) * 1.6)
                copas.append([px, py, float(altura(px, py)) - 0.12, e, alt, rnd.uniform(0, 6.28), 0 if mangue else 1])
            x += passo
        y += passo * 0.87
        l += 1
    # arbustos e moitas (murici, guajeru, salsa): bordas da mata e moitas no meio da areia
    for _ in range(9000):
        if len(arbustos) >= 330:
            break
        px, py = rnd.uniform(-RAIO, RAIO), rnd.uniform(-RAIO, RAIO)
        nd = float(amostra(NDVI, px, py))
        if math.hypot(px, py) > RAIO - 0.7 or not (0.17 < nd < 0.42) or not longe_da_pista(px, py, 0.95):
            continue
        if any(math.hypot(px - a[0], py - a[1]) < 0.62 for a in arbustos):
            continue
        e = rnd.uniform(0.3, 0.62) * (0.7 + nd)
        arbustos.append([px, py, float(altura(px, py)) - 0.05, e, e * rnd.uniform(0.5, 0.85), rnd.uniform(0, 6.28), rnd.randrange(3)])

    # gente: na crista vendo o pôr do sol, subindo pelo meio e pelas laterais, e ao lado dos carros
    pessoas = []
    c = reamostrar(CRISTA, 0.1)
    n = normais(c)
    oeste = math.radians(180 - 0)                       # olham para oeste (rumo do sol poente)
    i = 4
    while i < len(c) - 4:
        grupo = rnd.choice((1, 2, 2, 3, 4))
        for g in range(grupo):
            k = min(len(c) - 1, i + g * 3)
            o = rnd.uniform(0.12, 0.55)
            x, y = c[k] + n[k] * o
            pessoas.append([x, y, float(altura(x, y)), oeste + rnd.uniform(-0.5, 0.5), rnd.randrange(6), 1 if rnd.random() < 0.45 else 0])
        i += grupo * 3 + rnd.randrange(5, 17)
    for t in (0.18, 0.3, 0.47, 0.5, 0.66, 0.71, 0.86):
        k = int(t * (len(c) - 1))
        o = -rnd.uniform(0.5, 1.9)
        x, y = c[k] + n[k] * o
        pessoas.append([x, y, float(altura(x, y)), rnd.uniform(0, 6.28), rnd.randrange(6), 0])
    # carros parados dos dois lados da CE-010 (fotos de 25/12/2024) e alguns rodando
    carros = []
    nl, no = normais(LESTE), normais(OESTE)
    for q, nn, o, sentido in ((LESTE, nl, 0.43, 1), (OESTE, no, -0.43, -1)):
        s = 0.0
        qf, nf = q, nn
        while s < len(qf) - 2:
            i0 = int(s)
            f = s - i0
            p = qf[i0] * (1 - f) + qf[i0 + 1] * f
            tg = qf[i0 + 1] - qf[i0]
            perto = np.hypot(*(p - c[len(c) // 2])) < 19
            if np.hypot(*p) < RAIO - 1.4 and perto and rnd.random() < 0.8:
                x, y = p + nf[i0] * o
                carros.append([x, y, float(altura(*p)) + 0.05, math.atan2(tg[1], tg[0]) + (0 if sentido > 0 else math.pi), rnd.randrange(7)])
            s += rnd.uniform(1.9, 2.5)
        for s in rnd.sample(range(6, len(qf) - 6), 7):
            p, tg = qf[s], qf[s + 1] - qf[s]
            if np.hypot(*p) < RAIO - 1.6:
                x, y = p - nf[s] * 0.14 * sentido
                carros.append([x, y, float(altura(*p)) + 0.05, math.atan2(tg[1], tg[0]) + (0 if sentido > 0 else math.pi), rnd.randrange(7)])
    # postes do canteiro central, a cada ~40 m
    postes = []
    for s in range(3, len(LESTE), 9):
        p = LESTE[s]
        k = int(np.argmin(np.hypot(*(OESTE - p).T)))
        m = (p + OESTE[k]) / 2
        if np.hypot(*m) < RAIO - 1.0:
            tg = LESTE[min(s + 1, len(LESTE) - 1)] - LESTE[s - 1]
            postes.append([m[0], m[1], float(altura(*m)) + 0.08, math.atan2(tg[1], tg[0])])
    r3 = lambda v: round(float(v), 3)
    tres = lambda a: [r3(a[0]), r3(a[2]), r3(-a[1]), *[r3(v) for v in a[3:]]]
    return {"copas": [tres(a) for a in copas], "arbustos": [tres(a) for a in arbustos], "pessoas": [tres(a) for a in pessoas],
            "carros": [tres(a) for a in carros], "postes": [tres(a) for a in postes],
            "crista": [[r3(x), r3(altura(x, y)), r3(-y)] for x, y in CRISTA],
            "escala": {"K": round(K, 5), "V": V, "raioReal": RAIO_REAL, "centro": [float(CX), float(CY)], "zBase": Z_BASE}}


def principal():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M = {
        "areia": material("Mat_Areia", "#ffffff", 0.96), "face": material("Mat_Areia_Avalanche", "#ffffff", 0.94), "solo": material("Mat_Solo_Vegetado", "#ffffff", 0.98),
        "areia_lisa": material("Mat_Areia_Na_Pista", "#ead3a4", 0.96), "piso": material("Mat_Intertravado", "#a89f92", 0.9),
        "passeio": material("Mat_Passeio", "#c3bdb0", 0.9), "capim": material("Mat_Capim_Canteiro", "#7d9148", 0.97),
        "branca": material("Mat_Faixa_Branca", "#f1efe8", 0.8),
    }
    terreno(M["areia"], M["face"], M["solo"])
    rodovia(M)
    dados = layout()
    json.dump(dados, open(os.path.join(SAIDA, f"{PREFIXO}-layout.json"), "w", encoding="utf-8"), separators=(",", ":"))
    arq = os.path.join(SAIDA, f"{PREFIXO}-pecas.glb")
    bpy.ops.export_scene.gltf(filepath=arq, export_format="GLB", export_yup=True, export_apply=True, export_normals=True,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_materials="EXPORT",
                              export_extras=False, export_cameras=False, export_lights=False)
    c = CRISTA / K + np.array([CX, CY])
    zc = amostra(Z, CRISTA[:, 0], CRISTA[:, 1])
    print("crista (m reais):", [(round(float(a)), round(float(b)), round(float(e), 1)) for (a, b), e in list(zip(c, zc))[::5]])
    print({k: len(v) for k, v in dados.items() if isinstance(v, list)}, os.path.getsize(arq) // 1024, "KB")


principal()
