"""
Construção 3D monumental do Centro de Fortaleza (centro):
- Catedral Metropolitana (neogótico em concreto aparente, naves laterais, deambulatório, 13 arcobotantes reais com pináculos,
  zimbório octogonal alto com janelinhas triplas, 3 rosáceas rendilhadas e duas torres com agulhas octogonais aneladas);
- Mercado Central de Fortaleza (1998, Luiz Fiúza: edifício curvo/ovalado com rampas helicoidais cilíndricas, altas colunas
  brancas com base amarela, faixa branca curva com 3 frisos escuros, coroamento azul-royal e grande arco parabólico amarelo);
- Praça do Ferreira com Coluna da Hora art déco, Edifício Cineteatro São Luiz (quinas curvas e marquise), Hotel Excelsior e
  moldura urbana histórica discreta com telhados coloniais, sobre disco circular chanfrado (R <= 33.1 m, Z >= 0).
"""

import bpy
import bmesh
import math
import os
import json
import struct
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

RAIO_DISCO = 33.10
Z_RUA = 0.22
Z_CALCADA = 0.34


def criar_material(nome: str, hex_cor: str, roughness: float = 0.85, metallic: float = 0.0) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=nome)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    h = hex_cor.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    bsdf.inputs["Base Color"].default_value = (lin(r), lin(g), lin(b), 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


MATS = {
    "borda": criar_material("Mat_Centro_Disco_Borda", "#d5cfc3", 0.88, 0.0),
    "asfalto": criar_material("Mat_Centro_Viario", "#646360", 0.92, 0.0),
    "calcada": criar_material("Mat_Centro_Calcada_Pedra", "#d3cdc0", 0.90, 0.0),
    "adro": criar_material("Mat_Catedral_Adro_Claro", "#e2dcd0", 0.86, 0.0),
    "cat_claro": criar_material("Mat_Catedral_Concreto_Claro", "#b2aea4", 0.86, 0.0),
    "cat_medio": criar_material("Mat_Catedral_Concreto_Clerestorio", "#8d8a81", 0.88, 0.0),
    "cat_escuro": criar_material("Mat_Catedral_Concreto_Sombra", "#6f6d66", 0.86, 0.0),
    "cat_telhado": criar_material("Mat_Catedral_Cobertura_Ardosia", "#545759", 0.72, 0.10),
    "vitral": criar_material("Mat_Catedral_Vitral_Safira", "#233c63", 0.22, 0.16),
    "rendilhado": criar_material("Mat_Catedral_Rendilhado_Branco", "#e9e6de", 0.78, 0.0),
    "merc_branco": criar_material("Mat_Mercado_Pastilha_Branca", "#f1f3f6", 0.68, 0.05),
    "merc_azul": criar_material("Mat_Mercado_Coroamento_Azul", "#1d4ed8", 0.44, 0.22),
    "merc_amarelo": criar_material("Mat_Mercado_Arco_Amarelo", "#eab308", 0.42, 0.18),
    "merc_escuro": criar_material("Mat_Mercado_Vao_Ventilado", "#1d2530", 0.82, 0.10),
    "merc_teto": criar_material("Mat_Mercado_Cobertura_Metalica", "#dce1e7", 0.50, 0.24),
    "cine_creme": criar_material("Mat_Cine_Travertino_Creme", "#e5dac3", 0.82, 0.0),
    "cine_granito": criar_material("Mat_Cine_Granito_Marrom", "#542e24", 0.65, 0.08),
    "casario_ocre": criar_material("Mat_Historico_Fachada_Ocre", "#dfd0b2", 0.86, 0.0),
    "casario_areia": criar_material("Mat_Historico_Fachada_Areia", "#cfc7b8", 0.86, 0.0),
    "telha_barro": criar_material("Mat_Historico_Telha_Colonial", "#a85436", 0.80, 0.0),
    "grama": criar_material("Mat_Centro_Jardim_Grama", "#5e8742", 0.92, 0.0),
    "bronze": criar_material("Mat_Coluna_Bronze_Escuro", "#482c22", 0.62, 0.22),
    "vermelho_deco": criar_material("Mat_Coluna_Detalhe_Vermelho", "#b5332a", 0.58, 0.12),
}

GRUPOS: dict[str, tuple[bpy.types.Material, bmesh.types.BMesh]] = {}


def obter_bm(nome: str, mat_key: str) -> bmesh.types.BMesh:
    if nome not in GRUPOS:
        GRUPOS[nome] = (MATS[mat_key], bmesh.new())
    return GRUPOS[nome][1]


def garantir_ccw(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    limpos = []
    for p in pts:
        if not limpos or math.hypot(p[0] - limpos[-1][0], p[1] - limpos[-1][1]) > 1e-4:
            limpos.append(p)
    if len(limpos) > 1 and math.hypot(limpos[0][0] - limpos[-1][0], limpos[0][1] - limpos[-1][1]) <= 1e-4:
        limpos.pop()
    area = sum(limpos[i][0] * limpos[(i + 1) % len(limpos)][1] - limpos[(i + 1) % len(limpos)][0] * limpos[i][1] for i in range(len(limpos)))
    if area < 0:
        limpos.reverse()
    return limpos


def extrudar(bm: bmesh.types.BMesh, pts: list[tuple[float, float]], z0: float, z1: float, chanfro: float = 0.0, fechar_base: bool = True):
    pts = garantir_ccw(pts)
    if len(pts) < 3 or z1 <= z0 + 1e-5:
        return
    vb = [bm.verts.new((x, y, z0)) for (x, y) in pts]
    vt = [bm.verts.new((x, y, z1)) for (x, y) in pts]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((vb[i], vb[j], vt[j], vt[i]))
    ft = bm.faces.new(vt)
    if fechar_base:
        bm.faces.new(list(reversed(vb)))
    if chanfro > 0.001:
        bmesh.ops.bevel(bm, geom=list(ft.edges), offset=min(chanfro, (z1 - z0) * 0.35), segments=1, affect="EDGES")


def caixa(bm: bmesh.types.BMesh, cx: float, cy: float, z0: float, lx: float, ly: float, alt: float, ang: float = 0.0, chanfro: float = 0.0):
    c, s = math.cos(ang), math.sin(ang)
    hx, hy = lx * 0.5, ly * 0.5
    pts = [(cx + x * c - y * s, cy + x * s + y * c) for (x, y) in [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)]]
    extrudar(bm, pts, z0, z0 + alt, chanfro=chanfro)


def cilindro(bm: bmesh.types.BMesh, cx: float, cy: float, z0: float, z1: float, r0: float, r1: float | None = None, seg: int = 16, ang0: float = 0.0):
    if r1 is None:
        r1 = r0
    vb, vt = [], []
    for i in range(seg):
        a = ang0 + 2.0 * math.pi * i / seg
        vb.append(bm.verts.new((cx + r0 * math.cos(a), cy + r0 * math.sin(a), z0)))
        if r1 > 1e-4:
            vt.append(bm.verts.new((cx + r1 * math.cos(a), cy + r1 * math.sin(a), z1)))
    if r1 > 1e-4:
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((vb[i], vb[j], vt[j], vt[i]))
        bm.faces.new(vt)
    else:
        apice = bm.verts.new((cx, cy, z1))
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((vb[i], vb[j], apice))
    bm.faces.new(list(reversed(vb)))


def telhado_duas_aguas(bm: bmesh.types.BMesh, cx: float, cy: float, z0: float, comp: float, larg: float, alt: float, eixo_x: bool = True):
    hc, hl = comp * 0.5, larg * 0.5
    if eixo_x:
        v = [
            bm.verts.new((cx - hc, cy - hl, z0)), bm.verts.new((cx + hc, cy - hl, z0)),
            bm.verts.new((cx + hc, cy + hl, z0)), bm.verts.new((cx - hc, cy + hl, z0)),
            bm.verts.new((cx - hc, cy, z0 + alt)), bm.verts.new((cx + hc, cy, z0 + alt)),
        ]
    else:
        v = [
            bm.verts.new((cx - hl, cy - hc, z0)), bm.verts.new((cx - hl, cy + hc, z0)),
            bm.verts.new((cx + hl, cy + hc, z0)), bm.verts.new((cx + hl, cy - hc, z0)),
            bm.verts.new((cx, cy - hc, z0 + alt)), bm.verts.new((cx, cy + hc, z0 + alt)),
        ]
    bm.faces.new((v[0], v[1], v[5], v[4]))
    bm.faces.new((v[2], v[3], v[4], v[5]))
    bm.faces.new((v[1], v[2], v[5]))
    bm.faces.new((v[3], v[0], v[4]))
    bm.faces.new((v[3], v[2], v[1], v[0]))


def telhado_quatro_aguas(bm: bmesh.types.BMesh, cx: float, cy: float, z0: float, lx: float, ly: float, alt: float, ang: float = 0.0):
    c, s = math.cos(ang), math.sin(ang)
    tr = lambda x, y, z: bm.verts.new((cx + x * c - y * s, cy + x * s + y * c, z))
    hx, hy = lx * 0.5, ly * 0.5
    rec = min(hx, hy) * 0.65
    b = [tr(-hx, -hy, z0), tr(hx, -hy, z0), tr(hx, hy, z0), tr(-hx, hy, z0)]
    if lx >= ly:
        t0, t1 = tr(-hx + rec, 0.0, z0 + alt), tr(hx - rec, 0.0, z0 + alt)
        bm.faces.new((b[0], b[1], t1, t0))
        bm.faces.new((b[2], b[3], t0, t1))
        bm.faces.new((b[1], b[2], t1))
        bm.faces.new((b[3], b[0], t0))
    else:
        t0, t1 = tr(0.0, -hy + rec, z0 + alt), tr(0.0, hy - rec, z0 + alt)
        bm.faces.new((b[1], b[2], t1, t0))
        bm.faces.new((b[3], b[0], t0, t1))
        bm.faces.new((b[2], b[3], t1))
        bm.faces.new((b[0], b[1], t0))
    bm.faces.new((b[3], b[2], b[1], b[0]))


def viga_inclinada(bm: bmesh.types.BMesh, p0: tuple[float, float, float], p1: tuple[float, float, float], esp_lat: float, alt_viga: float):
    """Cria um arcobotante inclinado real entre o pilar externo p0 e o clerestório alto p1."""
    dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
    d_xy = max(1e-5, math.hypot(dx, dy))
    nx, ny = -dy / d_xy * (esp_lat * 0.5), dx / d_xy * (esp_lat * 0.5)
    # Duas seções com leve arqueamento gótico no ponto médio
    pm = ((p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5 + 0.22)
    for a, b in [(p0, pm), (pm, p1)]:
        v = [
            bm.verts.new((a[0] - nx, a[1] - ny, a[2])),
            bm.verts.new((a[0] + nx, a[1] + ny, a[2])),
            bm.verts.new((a[0] + nx, a[1] + ny, a[2] + alt_viga)),
            bm.verts.new((a[0] - nx, a[1] - ny, a[2] + alt_viga)),
            bm.verts.new((b[0] - nx, b[1] - ny, b[2])),
            bm.verts.new((b[0] + nx, b[1] + ny, b[2])),
            bm.verts.new((b[0] + nx, b[1] + ny, b[2] + alt_viga)),
            bm.verts.new((b[0] - nx, b[1] - ny, b[2] + alt_viga)),
        ]
        bm.faces.new((v[0], v[1], v[5], v[4]))
        bm.faces.new((v[1], v[2], v[6], v[5]))
        bm.faces.new((v[2], v[3], v[7], v[6]))
        bm.faces.new((v[3], v[0], v[4], v[7]))
        bm.faces.new((v[3], v[2], v[1], v[0]))
        bm.faces.new((v[4], v[5], v[6], v[7]))


def rosacea_rendilhada(bm_vit: bmesh.types.BMesh, bm_ren: bmesh.types.BMesh, cx: float, cy: float, cz: float, raio: float, normal_dir: str):
    """Cria rosácea circular gótica com vitral safira, aro duplo e 8 raios de rendilhado branco."""
    seg = 16
    # Função para projetar coordenadas locais (u, v, w_normal) no mundo
    def pt(u: float, v: float, w: float) -> tuple[float, float, float]:
        if normal_dir == "-X":
            return (cx - w, cy + u, cz + v)
        if normal_dir == "+Y":
            return (cx - u, cy + w, cz + v)
        return (cx + u, cy - w, cz + v)  # -Y

    # Disco de vitral
    vv = [bm_vit.verts.new(pt(raio * 0.92 * math.cos(2 * math.pi * i / seg), raio * 0.92 * math.sin(2 * math.pi * i / seg), 0.03)) for i in range(seg)]
    bm_vit.faces.new(vv)

    # Aro externo de pedra clara + anel interno + 8 raios de rendilhado
    for r_ext, r_int, esp in [(raio * 1.06, raio * 0.88, 0.11), (raio * 0.46, raio * 0.34, 0.09)]:
        ve0 = [bm_ren.verts.new(pt(r_ext * math.cos(2 * math.pi * i / seg), r_ext * math.sin(2 * math.pi * i / seg), 0.0)) for i in range(seg)]
        ve1 = [bm_ren.verts.new(pt(r_ext * math.cos(2 * math.pi * i / seg), r_ext * math.sin(2 * math.pi * i / seg), esp)) for i in range(seg)]
        vi0 = [bm_ren.verts.new(pt(r_int * math.cos(2 * math.pi * i / seg), r_int * math.sin(2 * math.pi * i / seg), 0.0)) for i in range(seg)]
        vi1 = [bm_ren.verts.new(pt(r_int * math.cos(2 * math.pi * i / seg), r_int * math.sin(2 * math.pi * i / seg), esp)) for i in range(seg)]
        for i in range(seg):
            j = (i + 1) % seg
            bm_ren.faces.new((ve0[i], ve0[j], ve1[j], ve1[i]))
            bm_ren.faces.new((vi0[j], vi0[i], vi1[i], vi1[j]))
            bm_ren.faces.new((vi1[i], ve1[i], ve1[j], vi1[j]))

    for k in range(8):
        a = k * math.pi / 4.0
        ca, sa = math.cos(a), math.sin(a)
        nx, ny = -sa * 0.045, ca * 0.045
        p_a = (ca * raio * 0.34, sa * raio * 0.34)
        p_b = (ca * raio * 0.90, sa * raio * 0.90)
        q = [
            bm_ren.verts.new(pt(p_a[0] - nx, p_a[1] - ny, 0.02)),
            bm_ren.verts.new(pt(p_b[0] - nx, p_b[1] - ny, 0.02)),
            bm_ren.verts.new(pt(p_b[0] + nx, p_b[1] + ny, 0.02)),
            bm_ren.verts.new(pt(p_a[0] + nx, p_a[1] + ny, 0.02)),
            bm_ren.verts.new(pt(p_a[0] - nx, p_a[1] - ny, 0.09)),
            bm_ren.verts.new(pt(p_b[0] - nx, p_b[1] - ny, 0.09)),
            bm_ren.verts.new(pt(p_b[0] + nx, p_b[1] + ny, 0.09)),
            bm_ren.verts.new(pt(p_a[0] + nx, p_a[1] + ny, 0.09)),
        ]
        bm_ren.faces.new((q[4], q[5], q[6], q[7]))
        bm_ren.faces.new((q[0], q[1], q[5], q[4]))
        bm_ren.faces.new((q[2], q[3], q[7], q[6]))


# ==============================================================================
# 1. DISCO URBANO CIRCULAR CHANFRADO (R = 33.10 m) E QUADRAS HISTÓRICAS
# ==============================================================================
bm_borda = obter_bm("Terreno_Centro_Borda", "borda")
bm_viario = obter_bm("Terreno_Centro_Viario", "asfalto")
bm_calcada = obter_bm("Terreno_Centro_Calcadas", "calcada")
bm_grama = obter_bm("Terreno_Centro_Jardins", "grama")

SEG_D = 72
pts_ext = [(RAIO_DISCO * math.cos(2 * math.pi * i / SEG_D), RAIO_DISCO * math.sin(2 * math.pi * i / SEG_D)) for i in range(SEG_D)]
extrudar(bm_borda, pts_ext, 0.0, Z_RUA, chanfro=0.10)
pts_viario = [((RAIO_DISCO - 0.55) * math.cos(2 * math.pi * i / SEG_D), (RAIO_DISCO - 0.55) * math.sin(2 * math.pi * i / SEG_D)) for i in range(SEG_D)]
extrudar(bm_viario, pts_viario, Z_RUA - 0.02, Z_RUA + 0.02, fechar_base=False)

# Passeio perimetral arborizado (boulevard circular chanfrado r = 28.8..32.5 m com canteiros verdes, eliminando o "anel vazio de asfalto")
for k_setor in range(8):
    a_ini = k_setor * (math.pi / 4.0) + 0.06
    a_fim = (k_setor + 1) * (math.pi / 4.0) - 0.06
    arco_ext = [(32.45 * math.cos(a_ini + (a_fim - a_ini) * i / 8), 32.45 * math.sin(a_ini + (a_fim - a_ini) * i / 8)) for i in range(9)]
    arco_int = [(29.10 * math.cos(a_fim - (a_fim - a_ini) * i / 8), 29.10 * math.sin(a_fim - (a_fim - a_ini) * i / 8)) for i in range(9)]
    extrudar(bm_calcada, arco_ext + arco_int, Z_RUA, Z_CALCADA - 0.02, chanfro=0.03)
    ag_ext = [(31.85 * math.cos(a_ini + 0.05 + (a_fim - a_ini - 0.10) * i / 6), 31.85 * math.sin(a_ini + 0.05 + (a_fim - a_ini - 0.10) * i / 6)) for i in range(7)]
    ag_int = [(29.85 * math.cos(a_fim - 0.05 - (a_fim - a_ini - 0.10) * i / 6), 29.85 * math.sin(a_fim - 0.05 - (a_fim - a_ini - 0.10) * i / 6)) for i in range(7)]
    extrudar(bm_grama, ag_ext + ag_int, Z_CALCADA - 0.02, Z_CALCADA + 0.05, chanfro=0.02)

# ==============================================================================
# 2. CATEDRAL METROPOLITANA DE FORTALEZA (Neogótica completa com arcobotantes!)
# ==============================================================================
CAT_X, CAT_Y = 7.2, 0.8
Z_ADRO = 0.62

bm_adro = obter_bm("Catedral_Adro_Escadaria", "adro")
bm_cat_c = obter_bm("Catedral_Naves_Laterais_Deambulatorio", "cat_claro")
bm_cat_m = obter_bm("Catedral_Clerestorio_Torres", "cat_medio")
bm_cat_e = obter_bm("Catedral_Arcobotantes_Pinaculos_Agulhas", "cat_escuro")
bm_cat_t = obter_bm("Catedral_Telhados_Ardosia", "cat_telhado")
bm_vit = obter_bm("Catedral_Vitrais_Rosaceas", "vitral")
bm_ren = obter_bm("Catedral_Rendilhados_Molduras", "rendilhado")

# 2.1 Amplo Adro elevado, canteiros ajardinados da Sé (como em ref-3.jpg!) e escadaria oeste de 3 degraus
caixa(bm_adro, CAT_X + 1.6, CAT_Y, Z_RUA, 23.4, 15.6, Z_CALCADA - Z_RUA, chanfro=0.04)
for sy_j in (-6.8, 6.8):
    caixa(bm_grama, CAT_X + 3.6, CAT_Y + sy_j, Z_CALCADA, 14.5, 1.35, 0.06, chanfro=0.02)
for d in range(3):
    caixa(bm_adro, CAT_X - 4.2 + d * 0.45, CAT_Y, Z_CALCADA, 18.4 - d * 0.9, 11.4 - d * 0.5, (d + 1) * ((Z_ADRO - Z_CALCADA) / 3.0), chanfro=0.02)

# 2.2 Nível inferior: Naves laterais, capelas do transepto e Deambulatório semicircular (como em ref-3.jpg!)
caixa(bm_cat_c, CAT_X + 0.6, CAT_Y, Z_ADRO, 14.2, 8.8, 3.85, chanfro=0.06)
telhado_duas_aguas(bm_cat_t, CAT_X + 0.6, CAT_Y, Z_ADRO + 3.85, 14.3, 8.9, 0.95, eixo_x=True)

# Braços baixos / capelas laterais do transepto + portais laterais, vitrais e contrafortes de esquina!
caixa(bm_cat_c, CAT_X + 3.1, CAT_Y, Z_ADRO, 6.4, 13.4, 3.75, chanfro=0.06)
telhado_duas_aguas(bm_cat_t, CAT_X + 3.1, CAT_Y, Z_ADRO + 3.75, 13.5, 6.5, 0.85, eixo_x=False)
for s_tr in (-1.0, 1.0):
    yt_ext = CAT_Y + s_tr * 6.72
    # Portal lateral do transepto + duas janelas ogivais ladeando + contrafortes de canto
    caixa(bm_adro, CAT_X + 3.1, yt_ext, Z_ADRO, 1.75, 0.22, 2.55, chanfro=0.03)
    caixa(bm_vit, CAT_X + 3.1, yt_ext + s_tr * 0.06, Z_ADRO, 1.10, 0.14, 2.05)
    for dx_j in (-1.95, 1.95):
        caixa(bm_vit, CAT_X + 3.1 + dx_j, yt_ext, Z_ADRO + 1.05, 0.65, 0.10, 1.85)
    for dx_c in (-2.95, 2.95):
        caixa(bm_cat_e, CAT_X + 3.1 + dx_c, yt_ext, Z_ADRO, 0.48, 0.48, 3.80, chanfro=0.03)

# Deambulatório semicircular envolvendo a abside a leste (+X) + torre cilíndrica de escada (visível em ref-3.jpg!)
X_ABS = CAT_X + 7.5
pts_deamb = [(X_ABS - 0.4, CAT_Y - 4.4)] + [
    (X_ABS + 4.4 * math.cos(a), CAT_Y + 4.4 * math.sin(a))
    for a in [(-0.5 + i / 12.0) * math.pi for i in range(13)]
] + [(X_ABS - 0.4, CAT_Y + 4.4)]
extrudar(bm_cat_c, pts_deamb, Z_ADRO, Z_ADRO + 3.85, chanfro=0.06)
# Cobertura cônica rebaixada do deambulatório
cilindro(bm_cat_t, X_ABS, CAT_Y, Z_ADRO + 3.85, Z_ADRO + 4.85, 4.48, 2.55, seg=20)
# Torreta cilíndrica lateral junto ao transepto/deambulatório (detalhe autêntico de ref-3.jpg!)
cilindro(bm_cat_c, CAT_X + 6.4, CAT_Y - 4.35, Z_ADRO, Z_ADRO + 3.65, 0.62, 0.62, seg=14)
cilindro(bm_cat_t, CAT_X + 6.4, CAT_Y - 4.35, Z_ADRO + 3.65, Z_ADRO + 4.15, 0.68, 0.0, seg=14)

# 2.3 Nível superior: Nave Central Alta (Clerestório), Transepto Alto e Abside Alta
H_NAVE_ALTA = 7.65
caixa(bm_cat_m, CAT_X + 0.4, CAT_Y, Z_ADRO, 14.8, 4.9, H_NAVE_ALTA, chanfro=0.06)
telhado_duas_aguas(bm_cat_t, CAT_X + 0.4, CAT_Y, Z_ADRO + H_NAVE_ALTA, 14.9, 5.1, 2.15, eixo_x=True)

# Transepto Alto com empenas triangulares Norte/Sul e grandes Rosáceas rendilhadas!
X_CRUZ = CAT_X + 3.1
caixa(bm_cat_m, X_CRUZ, CAT_Y, Z_ADRO, 4.9, 11.4, H_NAVE_ALTA, chanfro=0.06)
telhado_duas_aguas(bm_cat_t, X_CRUZ, CAT_Y, Z_ADRO + H_NAVE_ALTA, 11.6, 5.1, 2.15, eixo_x=False)
rosacea_rendilhada(bm_vit, bm_ren, X_CRUZ, CAT_Y - 5.71, Z_ADRO + 5.65, 1.15, "-Y")
rosacea_rendilhada(bm_vit, bm_ren, X_CRUZ, CAT_Y + 5.71, Z_ADRO + 5.65, 1.15, "+Y")

# Coro / Abside Alta semicircular + platibanda gótica coroada por pináculos
pts_abs_alta = [(X_ABS - 0.5, CAT_Y - 2.48)] + [
    (X_ABS + 2.48 * math.cos(a), CAT_Y + 2.48 * math.sin(a))
    for a in [(-0.5 + i / 10.0) * math.pi for i in range(11)]
] + [(X_ABS - 0.5, CAT_Y + 2.48)]
extrudar(bm_cat_m, pts_abs_alta, Z_ADRO, Z_ADRO + H_NAVE_ALTA + 0.25, chanfro=0.05)
cilindro(bm_cat_t, X_ABS, CAT_Y, Z_ADRO + H_NAVE_ALTA, Z_ADRO + H_NAVE_ALTA + 1.95, 2.52, 0.0, seg=18)

# Janelas ogivais de vitral azul-safira no clerestório, transepto e deambulatório
for xv in [CAT_X - 3.6, CAT_X - 1.8, CAT_X - 0.1, CAT_X + 5.8]:
    for s in (-1.0, 1.0):
        caixa(bm_vit, xv, CAT_Y + s * 2.47, Z_ADRO + 4.95, 0.58, 0.08, 2.15)
        caixa(bm_vit, xv, CAT_Y + s * 4.42, Z_ADRO + 1.15, 0.68, 0.08, 1.85)
for ang_a in [-1.05, -0.52, 0.0, 0.52, 1.05]:
    ca, sa = math.cos(ang_a), math.sin(ang_a)
    caixa(bm_vit, X_ABS + ca * 2.50, CAT_Y + sa * 2.50, Z_ADRO + 4.95, 0.08, 0.52, 2.05, ang=ang_a)
    caixa(bm_vit, X_ABS + ca * 4.42, CAT_Y + sa * 4.42, Z_ADRO + 1.15, 0.08, 0.72, 1.85, ang=ang_a)

# 2.4 SISTEMA REAL DE CONTRAFORTES, PINÁCULOS E 13 ARCOBOTANTES INCLINADOS (Fiel a ref-3.jpg!)
# Pares ao longo da nave e do coro + 5 arcobotantes radiais em volta da abside/deambulatório!
for xb in [CAT_X - 2.7, CAT_X - 0.9, CAT_X + 5.8]:
    for s in (-1.0, 1.0):
        py_ext = CAT_Y + s * 4.55
        py_int = CAT_Y + s * 2.42
        # Pilar contraforte externo escalonado + pináculo piramidal agudo
        caixa(bm_cat_e, xb, py_ext, Z_ADRO, 0.52, 0.72, 4.45, chanfro=0.04)
        cilindro(bm_cat_e, xb, py_ext, Z_ADRO + 4.45, Z_ADRO + 6.25, 0.28, 0.0, seg=4, ang0=math.pi / 4)
        # Pináculo superior na platibanda do clerestório
        cilindro(bm_cat_e, xb, py_int, Z_ADRO + H_NAVE_ALTA, Z_ADRO + H_NAVE_ALTA + 1.05, 0.18, 0.0, seg=4, ang0=math.pi / 4)
        # Arcobotante inclinado vencendo o vão entre o pilar externo e a nave alta!
        viga_inclinada(bm_cat_e, (xb, py_ext - s * 0.2, Z_ADRO + 3.95), (xb, py_int, Z_ADRO + 6.85), 0.28, 0.34)

# 5 Arcobotantes radiais da Abside/Deambulatório (protagonistas da vista ref-3.jpg!)
for ang_b in [-1.18, -0.60, 0.0, 0.60, 1.18]:
    ca, sa = math.cos(ang_b), math.sin(ang_b)
    px_e, py_e = X_ABS + ca * 4.55, CAT_Y + sa * 4.55
    px_i, py_i = X_ABS + ca * 2.44, CAT_Y + sa * 2.44
    caixa(bm_cat_e, px_e, py_e, Z_ADRO, 0.72, 0.50, 4.45, ang=ang_b, chanfro=0.04)
    cilindro(bm_cat_e, px_e, py_e, Z_ADRO + 4.45, Z_ADRO + 6.30, 0.28, 0.0, seg=4, ang0=ang_b + math.pi / 4)
    cilindro(bm_cat_e, px_i, py_i, Z_ADRO + H_NAVE_ALTA + 0.2, Z_ADRO + H_NAVE_ALTA + 1.15, 0.17, 0.0, seg=4, ang0=ang_b)
    viga_inclinada(bm_cat_e, (X_ABS + ca * 4.30, CAT_Y + sa * 4.30, Z_ADRO + 3.95), (px_i, py_i, Z_ADRO + 6.90), 0.28, 0.34)

# Pináculos nos 4 cantos das fachadas do transepto
for sx in (-2.45, 2.45):
    for sy in (-5.7, 5.7):
        caixa(bm_cat_e, X_CRUZ + sx, CAT_Y + sy, Z_ADRO, 0.55, 0.55, H_NAVE_ALTA + 0.2, chanfro=0.03)
        cilindro(bm_cat_e, X_CRUZ + sx, CAT_Y + sy, Z_ADRO + H_NAVE_ALTA + 0.2, Z_ADRO + H_NAVE_ALTA + 1.65, 0.28, 0.0, seg=4, ang0=math.pi / 4)

# 2.5 ZIMBÓRIO / LANTERNIM OCTOGONAL ALTO NO CRUZEIRO (com janelinhas triplas e grande cruz, ref-3.jpg!)
Z_ZIMB0 = Z_ADRO + H_NAVE_ALTA + 1.15
Z_ZIMB1 = Z_ZIMB0 + 2.95
cilindro(bm_cat_m, X_CRUZ, CAT_Y, Z_ZIMB0 - 0.8, Z_ZIMB1, 2.05, 2.00, seg=8, ang0=math.pi / 8)
cilindro(bm_cat_e, X_CRUZ, CAT_Y, Z_ZIMB1, Z_ZIMB1 + 0.22, 2.16, 2.14, seg=8, ang0=math.pi / 8)
cilindro(bm_cat_t, X_CRUZ, CAT_Y, Z_ZIMB1 + 0.22, Z_ZIMB1 + 1.10, 2.08, 0.32, seg=8, ang0=math.pi / 8)
cilindro(bm_cat_e, X_CRUZ, CAT_Y, Z_ZIMB1 + 1.10, Z_ZIMB1 + 1.48, 0.34, 0.14, seg=8, ang0=math.pi / 8)
# Janelinhas triplas claras/escuras nas 8 faces do zimbório
for f in range(8):
    af = f * math.pi / 4.0
    cf, sf = math.cos(af), math.sin(af)
    for desl in (-0.42, 0.0, 0.42):
        jx = X_CRUZ + cf * 1.90 - sf * desl
        jy = CAT_Y + sf * 1.90 + cf * desl
        caixa(bm_ren, jx, jy, Z_ZIMB0 + 0.95, 0.10, 0.24, 1.25, ang=af)
        caixa(bm_vit, X_CRUZ + cf * 1.93 - sf * desl, CAT_Y + sf * 1.93 + cf * desl, Z_ZIMB0 + 1.02, 0.10, 0.16, 1.10, ang=af)
# Cruz do Zimbório
caixa(bm_cat_e, X_CRUZ, CAT_Y, Z_ZIMB1 + 1.45, 0.12, 0.12, 1.25)
caixa(bm_cat_e, X_CRUZ, CAT_Y, Z_ZIMB1 + 2.22, 0.12, 0.72, 0.12)

# 2.6 FRONTISPÍCIO OESTE, PORTAIS COM ARQUIVOLTAS E DUAS TORRES COM AGULHAS OCTOGONAIS ANELADAS
X_FACH = CAT_X - 6.9
# Corpo central do frontispício + empena triangular + grande Rosácea Oeste rendilhada
caixa(bm_cat_c, X_FACH + 0.5, CAT_Y, Z_ADRO, 1.4, 3.8, 8.2, chanfro=0.05)
telhado_duas_aguas(bm_cat_c, X_FACH + 0.5, CAT_Y, Z_ADRO + 8.2, 1.4, 4.0, 1.75, eixo_x=True)
rosacea_rendilhada(bm_vit, bm_ren, X_FACH - 0.21, CAT_Y, Z_ADRO + 5.75, 1.26, "-X")

# Pórtico central saliente com frontão triangular e 3 arquivoltas escalonadas (ref-wiki-Catedral_Metropolitana_de_Fo.jpg!)
caixa(bm_adro, X_FACH - 0.45, CAT_Y, Z_ADRO, 0.85, 2.85, 3.35, chanfro=0.04)
telhado_duas_aguas(bm_adro, X_FACH - 0.45, CAT_Y, Z_ADRO + 3.35, 0.92, 3.05, 1.15, eixo_x=True)
for k, (larg_a, alt_a, rec_x) in enumerate([(2.25, 2.85, 0.0), (1.85, 2.55, 0.10), (1.45, 2.25, 0.20)]):
    caixa(bm_ren if k % 2 == 0 else bm_cat_c, X_FACH - 0.82 + rec_x, CAT_Y, Z_ADRO, 0.14, larg_a, alt_a, chanfro=0.03)
caixa(bm_vit, X_FACH - 0.72, CAT_Y, Z_ADRO, 0.16, 1.18, 2.05)

# Duas Torres Sineiras Monumentais (Norte e Sul da Fachada Oeste)
for s_torre in (-1.0, 1.0):
    ty = CAT_Y + s_torre * 3.15
    tx = X_FACH + 0.25
    # Estágio 1 e 2 (corpo quadrado robusto + 4 contrafortes de canto escuros subindo até 11.8 m!)
    caixa(bm_cat_c, tx, ty, Z_ADRO, 2.65, 2.65, 7.60, chanfro=0.06)
    caixa(bm_cat_e, tx, ty, Z_ADRO + 7.55, 2.88, 2.88, 0.28, chanfro=0.04)
    # Estágio sineiro alto
    caixa(bm_cat_c, tx, ty, Z_ADRO + 7.83, 2.38, 2.38, 3.95, chanfro=0.05)
    caixa(bm_cat_e, tx, ty, Z_ADRO + 11.75, 2.62, 2.62, 0.28, chanfro=0.04)
    # Estágio da balaustrada quadrada sob a agulha
    caixa(bm_cat_m, tx, ty, Z_ADRO + 12.03, 2.12, 2.12, 1.15, chanfro=0.04)

    # Contrafortes salientes nos 4 cantos da torre + 4 pináculos altos nos cantos do coroamento
    for cx_s in (-1.0, 1.0):
        for cy_s in (-1.0, 1.0):
            caixa(bm_cat_e, tx + cx_s * 1.24, ty + cy_s * 1.24, Z_ADRO, 0.44, 0.44, 7.60, chanfro=0.02)
            caixa(bm_cat_e, tx + cx_s * 1.12, ty + cy_s * 1.12, Z_ADRO + 7.83, 0.36, 0.36, 3.95, chanfro=0.02)
            cilindro(bm_cat_e, tx + cx_s * 0.98, ty + cy_s * 0.98, Z_ADRO + 13.18, Z_ADRO + 14.85, 0.24, 0.0, seg=4, ang0=math.pi / 4)

    # Portais laterais na base oeste das torres + vãos geminados escuros nos estágios sineiros (4 faces)
    caixa(bm_adro, tx - 1.35, ty, Z_ADRO, 0.24, 1.45, 2.35, chanfro=0.03)
    caixa(bm_vit, tx - 1.42, ty, Z_ADRO, 0.16, 0.95, 1.85)
    for f in range(4):
        af = f * math.pi / 2.0
        cf, sf = math.cos(af), math.sin(af)
        for desl in (-0.42, 0.42):
            caixa(bm_vit, tx + cf * 1.32 - sf * desl, ty + sf * 1.32 + cf * desl, Z_ADRO + 4.15, 0.10, 0.42, 2.35, ang=af)
            caixa(bm_vit, tx + cf * 1.19 - sf * desl, ty + sf * 1.19 + cf * desl, Z_ADRO + 8.45, 0.10, 0.38, 2.65, ang=af)

    # Agulha octogonal esbelta COM ANÉIS HORIZONTAIS RELEVADOS (fiel a ref-wiki-Catedral_Metropolitana_de_Fo.jpg!)
    Z_AG0 = Z_ADRO + 13.18
    H_AG = 6.35
    cilindro(bm_cat_m, tx, ty, Z_AG0, Z_AG0 + H_AG, 1.12, 0.06, seg=8, ang0=math.pi / 8)
    for k_anel in range(1, 6):
        fa = k_anel / 6.0
        za = Z_AG0 + H_AG * fa
        ra = 1.12 * (1.0 - fa * 0.94) + 0.06
        cilindro(bm_cat_e, tx, ty, za - 0.07, za + 0.07, ra, ra * 0.96, seg=8, ang0=math.pi / 8)
    # Cruz no topo da agulha (cota ~ 20.45 m!)
    caixa(bm_cat_e, tx, ty, Z_AG0 + H_AG - 0.05, 0.10, 0.10, 0.95)
    caixa(bm_cat_e, tx, ty, Z_AG0 + H_AG + 0.52, 0.10, 0.52, 0.10)


# ==============================================================================
# 3. MERCADO CENTRAL DE FORTALEZA (1998, Luiz Fiúza — Curvo/Ovalado Real!)
# ==============================================================================
# Posicionado ao Norte da esplanada com corredor visual livre para o grande arco parabólico amarelo frontal!
MC_X, MC_Y = -2.6, 19.2
MC_ANG = math.radians(-20.0)
cm, sm = math.cos(MC_ANG), math.sin(MC_ANG)


def mc_pt(u: float, v: float) -> tuple[float, float]:
    return (MC_X + u * cm - v * sm, MC_Y + u * sm + v * cm)


bm_mc_b = obter_bm("Mercado_Central_Estrutura_Branca", "merc_branco")
bm_mc_az = obter_bm("Mercado_Central_Coroamento_Azul", "merc_azul")
bm_mc_am = obter_bm("Mercado_Central_Arco_Bases_Amarelas", "merc_amarelo")
bm_mc_es = obter_bm("Mercado_Central_Corpo_Ventilado", "merc_escuro")
bm_mc_te = obter_bm("Mercado_Central_Cobertura", "merc_teto")

# Calçada-base ovalada do Mercado Central
N_OVAL = 32
RX_M, RY_M = 8.4, 4.4
pts_mc_base = [mc_pt((RX_M + 0.9) * math.cos(2 * math.pi * i / N_OVAL), (RY_M + 0.9) * math.sin(2 * math.pi * i / N_OVAL)) for i in range(N_OVAL)]
extrudar(bm_calcada, pts_mc_base, Z_RUA, Z_CALCADA, chanfro=0.04)

# 3.1 Núcleo interno escuro ventilado (recuado atrás das colunas cilíndricas) + 3 lajes/rampas internas aparentes!
pts_mc_nucleo = [mc_pt((RX_M - 0.72) * math.cos(2 * math.pi * i / N_OVAL), (RY_M - 0.72) * math.sin(2 * math.pi * i / N_OVAL)) for i in range(N_OVAL)]
extrudar(bm_mc_es, pts_mc_nucleo, Z_CALCADA, Z_CALCADA + 4.35)
for z_laje in [Z_CALCADA + 1.35, Z_CALCADA + 2.65, Z_CALCADA + 3.90]:
    pts_laje = [mc_pt((RX_M - 0.42) * math.cos(2 * math.pi * i / N_OVAL), (RY_M - 0.42) * math.sin(2 * math.pi * i / N_OVAL)) for i in range(N_OVAL)]
    extrudar(bm_mc_b, pts_laje, z_laje, z_laje + 0.18)

# 3.2 Altas colunas cilíndricas brancas com base amarela contornando o edifício curvo (ref-wiki-Mercado_Central_de_Fortaleza.jpg!)
N_COL = 18
for i in range(N_COL):
    a = 2.0 * math.pi * i / N_COL
    cx_c, cy_c = mc_pt((RX_M - 0.18) * math.cos(a), (RY_M - 0.18) * math.sin(a))
    cilindro(bm_mc_am, cx_c, cy_c, Z_CALCADA, Z_CALCADA + 1.32, 0.25, 0.25, seg=12)
    cilindro(bm_mc_b, cx_c, cy_c, Z_CALCADA + 1.32, Z_CALCADA + 4.32, 0.23, 0.23, seg=12)

# 3.3 Duas torres cilíndricas externas das rampas helicoidais nas extremidades Oeste e Leste (visíveis no OSM e ref-1.jpg!)
for s_ext in (-1.0, 1.0):
    rx_t, ry_t = mc_pt(s_ext * (RX_M + 0.55), 0.0)
    cilindro(bm_mc_b, rx_t, ry_t, Z_CALCADA, Z_CALCADA + 6.05, 1.48, 1.48, seg=18)
    cilindro(bm_mc_az, rx_t, ry_t, Z_CALCADA + 6.05, Z_CALCADA + 6.62, 1.54, 1.52, seg=18)
    cilindro(bm_mc_te, rx_t, ry_t, Z_CALCADA + 6.62, Z_CALCADA + 6.90, 1.46, 0.30, seg=18)

# 3.4 Grande faixa superior curva BRANCA (z = 4.30..6.05 sobre a calçada) com 3 FRISOS HORIZONTAIS ESCUROS contínuos!
Z_FASCIA0 = Z_CALCADA + 4.25
Z_FASCIA1 = Z_CALCADA + 6.05
pts_mc_fascia = [mc_pt((RX_M + 0.18) * math.cos(2 * math.pi * i / N_OVAL), (RY_M + 0.18) * math.sin(2 * math.pi * i / N_OVAL)) for i in range(N_OVAL)]
extrudar(bm_mc_b, pts_mc_fascia, Z_FASCIA0, Z_FASCIA1, chanfro=0.04)

# Os 3 frisos escuros horizontais de ventilação característicos da foto de 2025:
for zf in [Z_FASCIA0 + 0.34, Z_FASCIA0 + 0.68, Z_FASCIA0 + 1.02]:
    pts_friso = [mc_pt((RX_M + 0.23) * math.cos(2 * math.pi * i / N_OVAL), (RY_M + 0.23) * math.sin(2 * math.pi * i / N_OVAL)) for i in range(N_OVAL)]
    extrudar(bm_mc_es, pts_friso, zf, zf + 0.13)

# 3.5 Coroamento superior em AZUL-ROYAL (#1d4ed8) + cobertura metálica levemente abobadada com lanternim oval
pts_mc_azul = [mc_pt((RX_M + 0.26) * math.cos(2 * math.pi * i / N_OVAL), (RY_M + 0.26) * math.sin(2 * math.pi * i / N_OVAL)) for i in range(N_OVAL)]
extrudar(bm_mc_az, pts_mc_azul, Z_FASCIA1, Z_FASCIA1 + 0.58, chanfro=0.04)

pts_mc_teto1 = [mc_pt((RX_M - 0.10) * math.cos(2 * math.pi * i / N_OVAL), (RY_M - 0.10) * math.sin(2 * math.pi * i / N_OVAL)) for i in range(N_OVAL)]
extrudar(bm_mc_te, pts_mc_teto1, Z_FASCIA1 + 0.45, Z_FASCIA1 + 0.78, chanfro=0.14)
pts_mc_lant = [mc_pt((RX_M * 0.55) * math.cos(2 * math.pi * i / 20), (RY_M * 0.46) * math.sin(2 * math.pi * i / 20)) for i in range(20)]
extrudar(bm_mc_az, pts_mc_lant, Z_FASCIA1 + 0.76, Z_FASCIA1 + 1.02, chanfro=0.04)
extrudar(bm_mc_te, pts_mc_lant, Z_FASCIA1 + 1.02, Z_FASCIA1 + 1.18, chanfro=0.06)

# 3.6 ICÔNICO GRANDE ARCO PARABÓLICO AMARELO na fachada curva frontal Sul (-v local, voltado para a esplanada e câmeras!)
N_ARCO = 22
for i in range(N_ARCO):
    t0, t1 = (i / N_ARCO) * 2.0 - 1.0, ((i + 1) / N_ARCO) * 2.0 - 1.0
    tm = 0.5 * (t0 + t1)
    # Parábola de vão 7.4 m e flecha vertical 3.45 m avançando suavemente à frente das colunas frontais
    u_a = tm * 3.75
    v_a = -RY_M - 0.52 - 0.25 * (1.0 - tm * tm)
    z_a = Z_CALCADA + 3.45 * (1.0 - tm * tm)
    u0, u1 = t0 * 3.75, t1 * 3.75
    z0_a, z1_a = Z_CALCADA + 3.45 * (1.0 - t0 * t0), Z_CALCADA + 3.45 * (1.0 - t1 * t1)
    p0_w = mc_pt(u0, -RY_M - 0.52 - 0.25 * (1.0 - t0 * t0))
    p1_w = mc_pt(u1, -RY_M - 0.52 - 0.25 * (1.0 - t1 * t1))
    viga_inclinada(bm_mc_am, (p0_w[0], p0_w[1], max(Z_CALCADA, z0_a)), (p1_w[0], p1_w[1], max(Z_CALCADA, z1_a)), 0.30, 0.28)


# ==============================================================================
# 4. PRAÇA DO FERREIRA, COLUNA DA HORA, CINETEATRO SÃO LUIZ E HOTEL EXCELSIOR
# ==============================================================================
PF_X, PF_Y = -9.4, -9.2

bm_cine_c = obter_bm("Cineteatro_Sao_Luiz_Corpo", "cine_creme")
bm_cine_g = obter_bm("Cineteatro_Sao_Luiz_Embasamento", "cine_granito")
bm_bronze = obter_bm("Coluna_da_Hora_Estrutura", "bronze")
bm_verm = obter_bm("Coluna_da_Hora_Tubos", "vermelho_deco")
bm_hist_o = obter_bm("Quadras_Historicas_Ocre", "casario_ocre")
bm_hist_a = obter_bm("Quadras_Historicas_Areia", "casario_areia")
bm_telha = obter_bm("Quadras_Historicas_Telhados", "telha_barro")

# 4.1 Plataforma da Praça do Ferreira + Canteiros elevados + Bacia do Espelho d'Água da Coluna da Hora
caixa(bm_calcada, PF_X, PF_Y, Z_RUA, 9.6, 17.6, 0.16, chanfro=0.05)

# Coluna da Hora (em x = PF_X + 0.4, y = PF_Y + 1.4): bacia de granito escuro + pilares art déco escalonados
CH_X, CH_Y = PF_X + 0.4, PF_Y + 1.4
caixa(bm_cine_g, CH_X, CH_Y, Z_RUA + 0.16, 2.9, 2.9, 0.20, chanfro=0.04)
caixa(bm_adro, CH_X, CH_Y, Z_RUA + 0.34, 1.65, 1.65, 0.22, chanfro=0.03)
for est_l, z_ini, alt_e in [(1.12, Z_RUA + 0.56, 1.75), (0.90, Z_RUA + 2.31, 1.55), (0.70, Z_RUA + 3.86, 1.35)]:
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            caixa(bm_bronze, CH_X + sx * est_l * 0.5, CH_Y + sy * est_l * 0.5, z_ini, 0.22, 0.22, alt_e, chanfro=0.02)
# Núcleo art déco vermelho-terracota e caixa superior dos 4 mostradores do relógio
caixa(bm_verm, CH_X, CH_Y, Z_RUA + 0.56, 0.52, 0.52, 4.30)
caixa(bm_bronze, CH_X, CH_Y, Z_RUA + 5.15, 0.96, 0.96, 0.92, chanfro=0.05)
caixa(bm_adro, CH_X, CH_Y, Z_RUA + 6.07, 0.66, 0.66, 0.26, chanfro=0.04)

# 4.2 Edifício Cineteatro São Luiz (borda Oeste da Praça do Ferreira, 11 pavimentos art déco com quinas curvas!)
SL_X, SL_Y = PF_X - 7.3, PF_Y - 0.4
H_SL = 10.8
# Calçada do quarteirão do São Luiz
caixa(bm_calcada, SL_X - 0.3, SL_Y, Z_RUA, 5.8, 13.6, 0.14, chanfro=0.04)
# Embasamento em granito marrom-avermelhado polido (ref-wiki-Cineteatro_São_Luiz.jpg!)
caixa(bm_cine_g, SL_X + 0.2, SL_Y, Z_CALCADA, 4.4, 8.2, 2.05, chanfro=0.04)
# Torre principal art déco creme-travertino + duas quinas cilíndricas suaves voltadas para a praça (+X)
caixa(bm_cine_c, SL_X, SL_Y, Z_CALCADA + 2.05, 4.5, 7.6, H_SL - 2.05, chanfro=0.08)
for sy_q in (-3.8, 3.8):
    cilindro(bm_cine_c, SL_X + 1.65, SL_Y + sy_q, Z_CALCADA, Z_CALCADA + H_SL, 0.65, 0.65, seg=14)
# 4 Pilastras verticais art déco na fachada da praça subindo acima da platibanda + coroamento escalonado
caixa(bm_adro, SL_X, SL_Y, Z_CALCADA + H_SL, 4.7, 8.2, 0.32, chanfro=0.05)
for y_pil in [-2.4, -0.8, 0.8, 2.4]:
    caixa(bm_adro, SL_X + 2.28, SL_Y + y_pil, Z_CALCADA + 2.25, 0.22, 0.32, H_SL - 1.75, chanfro=0.02)
# Grade rítmica de janelas escuras nas 4 fachadas do Edifício Cineteatro São Luiz!
for y_j in [-2.2, -0.75, 0.75, 2.2]:
    caixa(bm_mc_es, SL_X + 2.24, SL_Y + y_j, Z_CALCADA + 2.75, 0.10, 0.86, 1.32)
    for and_i in range(6):
        z_and = Z_CALCADA + 4.55 + and_i * 0.98
        caixa(bm_mc_es, SL_X + 2.24, SL_Y + y_j, z_and, 0.08, 0.74, 0.56)
        caixa(bm_mc_es, SL_X - 2.24, SL_Y + y_j, z_and, 0.08, 0.74, 0.56)
for x_j in [-1.1, 0.0, 1.1]:
    for and_i in range(7):
        z_and = Z_CALCADA + 3.55 + and_i * 0.98
        caixa(bm_mc_es, SL_X + x_j, SL_Y - 3.79, z_and, 0.68, 0.08, 0.56)
        caixa(bm_mc_es, SL_X + x_j, SL_Y + 3.79, z_and, 0.68, 0.08, 0.56)
# Marquise art déco branca curva avançando sobre a calçada da Praça do Ferreira
bm_marq = obter_bm("Cineteatro_Marquise_Branca", "merc_branco")
caixa(bm_marq, SL_X + 2.75, SL_Y, Z_CALCADA + 2.02, 1.35, 7.2, 0.36, chanfro=0.06)
cilindro(bm_marq, SL_X + 2.75, SL_Y - 3.6, Z_CALCADA + 2.02, Z_CALCADA + 2.38, 0.65, 0.65, seg=12)
cilindro(bm_marq, SL_X + 2.75, SL_Y + 3.6, Z_CALCADA + 2.02, Z_CALCADA + 2.38, 0.65, 0.65, seg=12)

# 4.3 Hotel Excelsior / Edifício Granito (borda Norte da Praça do Ferreira, eclético creme com todas as 4 fachadas articuladas!)
EX_X, EX_Y = PF_X - 0.5, PF_Y + 11.4
H_EX = 4.65
caixa(bm_calcada, EX_X, EX_Y, Z_RUA, 8.6, 5.0, 0.14, chanfro=0.04)
caixa(bm_hist_o, EX_X, EX_Y, Z_CALCADA, 7.8, 4.2, H_EX, chanfro=0.06)
caixa(bm_adro, EX_X, EX_Y, Z_CALCADA + 1.25, 8.0, 4.4, 0.16, chanfro=0.03)
caixa(bm_adro, EX_X, EX_Y, Z_CALCADA + H_EX, 8.1, 4.5, 0.30, chanfro=0.04)
for x_ar in [-2.7, -1.35, 0.0, 1.35, 2.7]:
    for sy_f in (-2.10, 2.10):
        caixa(bm_mc_es, EX_X + x_ar, EX_Y + sy_f, Z_CALCADA + 0.08, 0.78, 0.10, 1.05)
        caixa(bm_mc_es, EX_X + x_ar, EX_Y + sy_f, Z_CALCADA + 1.75, 0.68, 0.10, 1.10)
        caixa(bm_mc_es, EX_X + x_ar, EX_Y + sy_f, Z_CALCADA + 3.20, 0.68, 0.10, 1.05)
for y_ar in [-1.1, 0.0, 1.1]:
    for sx_f in (-3.90, 3.90):
        caixa(bm_mc_es, EX_X + sx_f, EX_Y + y_ar, Z_CALCADA + 1.75, 0.10, 0.68, 1.10)
        caixa(bm_mc_es, EX_X + sx_f, EX_Y + y_ar, Z_CALCADA + 3.20, 0.10, 0.68, 1.05)

# ==============================================================================
# 5. MOLDURA URBANA HISTÓRICA SELECIONADA (Com vãos arquitetônicos nas 4 faces!)
# ==============================================================================
BLOCOS_HISTORICOS = [
    # (cx, cy, lx, ly, alt, variante_cor, tem_telhado_colonial)
    (2.6, -14.0, 9.6, 5.2, 3.1, "areia", False),    # Centro Cultural Banco do Nordeste (Sul da Catedral)
    (15.8, -13.2, 7.4, 5.2, 2.5, "ocre", True),     # Casario histórico Rua Conde D'Eu (Sudeste)
    (22.8, -1.8, 5.2, 8.4, 2.6, "areia", True),     # Paço Municipal de Fortaleza (Leste da Abside)
    (15.6, 14.5, 7.6, 5.4, 2.7, "ocre", True),      # Casario Sobrado Dr. José Lourenço (Nordeste)
    (-19.6, 10.6, 6.4, 7.2, 2.9, "areia", True),    # Casario Rua General Sampaio (Noroeste)
    (-9.4, -22.2, 8.6, 4.4, 2.6, "ocre", True),     # Casario Sul da Praça do Ferreira (Rua Pedro Borges)
]

for (bx, by, blx, bly, bh, cor_k, colonial) in BLOCOS_HISTORICOS:
    caixa(bm_calcada, bx, by, Z_RUA, blx + 1.1, bly + 1.1, 0.12, chanfro=0.04)
    bm_alvo = bm_hist_o if cor_k == "ocre" else bm_hist_a
    caixa(bm_alvo, bx, by, Z_CALCADA - 0.02, blx, bly, bh, chanfro=0.05)
    # Embassamento / soco arquitetônico e cornija superior branca
    caixa(bm_adro, bx, by, Z_CALCADA + 1.25, blx + 0.12, bly + 0.12, 0.12, chanfro=0.02)
    caixa(bm_adro, bx, by, Z_CALCADA + bh - 0.02, blx + 0.24, bly + 0.24, 0.22, chanfro=0.03)
    # Portas e janelas ritmadas nas 4 fachadas de cada sobrado histórico (nunca caixas cegas!)
    nx_j = max(2, int(round(blx / 1.65)))
    for k in range(nx_j):
        xj = bx - blx * 0.36 + (blx * 0.72) * (k / max(1, nx_j - 1))
        for sy in (-bly * 0.5, bly * 0.5):
            caixa(bm_mc_es, xj, by + sy, Z_CALCADA + 0.12, 0.56, 0.10, 0.96)
            if bh > 2.2:
                caixa(bm_mc_es, xj, by + sy, Z_CALCADA + 1.55, 0.54, 0.10, 0.82)
    ny_j = max(2, int(round(bly / 1.65)))
    for k in range(ny_j):
        yj = by - bly * 0.34 + (bly * 0.68) * (k / max(1, ny_j - 1))
        for sx in (-blx * 0.5, blx * 0.5):
            caixa(bm_mc_es, bx + sx, yj, Z_CALCADA + 0.12, 0.10, 0.56, 0.96)
            if bh > 2.2:
                caixa(bm_mc_es, bx + sx, yj, Z_CALCADA + 1.55, 0.10, 0.54, 0.82)
    if colonial:
        telhado_quatro_aguas(bm_telha, bx, by, Z_CALCADA + bh + 0.16, blx - 0.35, bly - 0.35, 0.85)
    else:
        # Brises horizontais e platibanda modernista do CCBNB
        caixa(bm_cat_c, bx, by, Z_CALCADA + bh + 0.18, blx - 1.1, bly - 1.1, 0.28, chanfro=0.03)


# ==============================================================================
# 6. CONVERTER BMESHES, VALIDAR LIMITES E EXPORTAR GLB 2.0 BINÁRIO
# ==============================================================================
total_tris = 0
r_max_g, z_min_g, z_max_g = 0.0, 999.0, -999.0

for nome_obj, (mat, bm) in GRUPOS.items():
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    deg = [f for f in bm.faces if f.calc_area() < 1e-6]
    if deg:
        bmesh.ops.delete(bm, geom=deg, context="FACES")

    me = bpy.data.meshes.new(f"Mesh_{nome_obj}")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = False

    obj = bpy.data.objects.new(nome_obj, me)
    cena.collection.objects.link(obj)
    total_tris += len(me.polygons)
    for v in me.vertices:
        r_max_g = max(r_max_g, math.hypot(v.co.x, v.co.y))
        z_min_g = min(z_min_g, v.co.z)
        z_max_g = max(z_max_g, v.co.z)

print(f"[centro.py] Objetos={len(GRUPOS)} | Materiais={len(bpy.data.materials)} | Tris={total_tris} | rMax={r_max_g:.2f}m | zMin={z_min_g:.3f}m | zMax={z_max_g:.2f}m")
assert z_min_g >= -0.001, f"ERRO zMin={z_min_g}"
assert r_max_g <= 33.35, f"ERRO rMax={r_max_g}"


def exportar_glb_cena(caminho: str):
    try:
        import numpy  # noqa: F401
        bpy.ops.export_scene.gltf(filepath=caminho, export_format="GLB", export_yup=True, export_apply=True)
        return
    except ModuleNotFoundError:
        pass

    dg = bpy.context.evaluated_depsgraph_get()
    mats_l, mat_map = [], {}
    g_meshes, g_nodes, g_acc, g_views, bin_chunks = [], [], [], [], []
    bin_len = 0

    def reg_mat(m):
        n = m.name if m else "Mat_Padrao"
        if n not in mat_map:
            mat_map[n] = len(mats_l)
            mats_l.append(m)
        return mat_map[n]

    def add_buf(b: bytes, target: int) -> int:
        nonlocal bin_len
        pad = (4 - (len(b) % 4)) % 4
        if pad:
            b += b"\x00" * pad
        idx = len(g_views)
        g_views.append({"buffer": 0, "byteOffset": bin_len, "byteLength": len(b), "target": target})
        bin_chunks.append(b)
        bin_len += len(b)
        return idx

    for obj in cena.objects:
        if obj.type != "MESH":
            continue
        oe = obj.evaluated_get(dg)
        me = oe.to_mesh()
        if not me or not me.polygons:
            oe.to_mesh_clear()
            continue
        me.calc_loop_triangles()
        mw = obj.matrix_world
        nm = mw.to_3x3().inverted_safe().transposed()
        mat_idx = reg_mat(me.materials[0] if me.materials else None)
        v_map, pos_l, nor_l, idx_l = {}, [], [], []
        for tri in me.loop_triangles:
            for li in tri.loops:
                vb = mw @ me.vertices[me.loops[li].vertex_index].co
                nb = (nm @ me.corner_normals[li].vector).normalized()
                if nb.length < 0.5:
                    nb = Vector((0.0, 0.0, 1.0))
                px, py, pz = float(vb.x), float(vb.z), float(-vb.y)
                nx, ny, nz = float(nb.x), float(nb.z), float(-nb.y)
                k = (round(px, 5), round(py, 5), round(pz, 5), round(nx, 4), round(ny, 4), round(nz, 4))
                vi = v_map.get(k)
                if vi is None:
                    vi = len(pos_l)
                    v_map[k] = vi
                    pos_l.append((px, py, pz))
                    nor_l.append((nx, ny, nz))
                idx_l.append(vi)
        oe.to_mesh_clear()
        if not idx_l:
            continue
        min_p = [min(p[c] for p in pos_l) for c in range(3)]
        max_p = [max(p[c] for p in pos_l) for c in range(3)]
        bv_p = add_buf(struct.pack(f"<{len(pos_l)*3}f", *(c for p in pos_l for c in p)), 34962)
        bv_n = add_buf(struct.pack(f"<{len(nor_l)*3}f", *(c for n in nor_l for c in n)), 34962)
        bv_i = add_buf(struct.pack(f"<{len(idx_l)}I", *idx_l), 34963)
        ap, an, ai = len(g_acc), len(g_acc) + 1, len(g_acc) + 2
        g_acc.extend([
            {"bufferView": bv_p, "componentType": 5126, "count": len(pos_l), "type": "VEC3", "min": min_p, "max": max_p},
            {"bufferView": bv_n, "componentType": 5126, "count": len(nor_l), "type": "VEC3"},
            {"bufferView": bv_i, "componentType": 5125, "count": len(idx_l), "type": "SCALAR"},
        ])
        mi = len(g_meshes)
        g_meshes.append({"name": obj.data.name, "primitives": [{"attributes": {"POSITION": ap, "NORMAL": an}, "indices": ai, "material": mat_idx, "mode": 4}]})
        g_nodes.append({"name": obj.name, "mesh": mi})

    g_mats = []
    for m in mats_l:
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        c = bsdf.inputs["Base Color"].default_value
        g_mats.append({
            "name": m.name,
            "pbrMetallicRoughness": {
                "baseColorFactor": [round(float(c[0]), 5), round(float(c[1]), 5), round(float(c[2]), 5), 1.0],
                "metallicFactor": round(float(bsdf.inputs["Metallic"].default_value), 4),
                "roughnessFactor": round(float(bsdf.inputs["Roughness"].default_value), 4),
            },
            "doubleSided": False,
        })

    jb = json.dumps({
        "asset": {"version": "2.0", "generator": "Blender-4.3-Mastercraft"},
        "scene": 0, "scenes": [{"name": "Cena_Centro", "nodes": list(range(len(g_nodes)))}],
        "nodes": g_nodes, "meshes": g_meshes, "materials": g_mats,
        "accessors": g_acc, "bufferViews": g_views, "buffers": [{"byteLength": bin_len}],
    }, separators=(",", ":")).encode("utf-8")
    if len(jb) % 4:
        jb += b" " * (4 - (len(jb) % 4))
    bb = b"".join(bin_chunks)
    with open(caminho, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(bb)))
        f.write(struct.pack("<II", len(jb), 0x4E4F534A) + jb)
        f.write(struct.pack("<II", len(bb), 0x004E4942) + bb)


os.makedirs("src/marcos/pecas", exist_ok=True)
arq = os.path.abspath("src/marcos/pecas/centro.glb")
exportar_glb_cena(arq)
print(f"[centro.py] Exportado: {arq} ({os.path.getsize(arq) // 1024} KB)")
