"""
Reconstrução 3D de alta fidelidade arquitetônica do Mosteiro de São Bento de Fortaleza (mosteiroSaoBento)
para Blender 4.3.2.

Baseado nos dados reais do OpenStreetMap (way/1097097919 torre 12.6m, way/1097099183 bloco 3 pav. 8.6m,
way/1097098506 conjunto/varandas/claustro 36.9×22.6m, way/771791791 Via Dom Beda) e foto documental
(pesquisa/mosteiroSaoBento/ref-1.jpg):
  - Fachada principal voltada para Leste (+X, rumo real ~2°), recebendo o pátio frontal da Via Dom Beda.
  - Reboco creme-manteiga (#f0e6c8) com reticulado limpo de pilastras, frisos e molduras cinza-taupe (#8d8a80).
  - Torre sineira quadrada com 2 painéis verticais de cobogós vazados 3D, campanário com óculos circulares,
    cobertura piramidal clara com arestas cinza e cruz metálica fina.
  - Pórtico frontal em arcos plenos com óculos circulares acima dos arcos e escadaria de entrada.
  - Ala Norte (2 pavimentos altos com 4 colunas de janelas + fachada lateral longa) e bloco central (3 pav.)
    + longa varanda térrea colunada Sul coroada por balaustradas clássicas contínuas e mureta balaustrada.
  - Claustro interno arborizado com arcadas e telhados cerâmicos internos.
  - Detalhes documentais de ref-1.jpg: catavento metálico atrás da balaustrada esquerda e monólito vertical
    no gramado direito, sobre colina verdejante em disco circular chanfrado (R = 33.1 m).

Coordenadas Blender: +X = Leste, +Y = Norte, +Z = Cima (base em Z >= 0.0, rMax <= 33.2 m).
Exportado em glTF 2.0 Y-up (+X = Leste, +Y = Cima, -Z = Norte) para `src/marcos/pecas/mosteiroSaoBento.glb`.
"""

import json
import math
import os
import struct
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

# 1. Limpar cena
bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

# 2. Constantes geométricas (rumo real ~2° -> fachada principal olhando para Leste +X)
RAIO_DISCO = 33.10
Z_BASE = 0.42
Z_PLATO = 1.05
RUMO_RAD = math.radians(-2.0)  # leve giro natural de 2° conforme way/1097098506
CA, SA = math.cos(RUMO_RAD), math.sin(RUMO_RAD)


def rot_local(x: float, y: float, z: float) -> Vector:
    """Aplica o leve giro geográfico de 2° do conjunto monástico em torno da origem."""
    return Vector((x * CA - y * SA, x * SA + y * CA, z))


def criar_material(nome: str, hex_cor: str, roughness: float = 0.85, metallic: float = 0.0) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=nome)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    h = hex_cor.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))

    def srgb_lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    bsdf.inputs["Base Color"].default_value = (srgb_lin(r), srgb_lin(g), srgb_lin(b), 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = min(metallic, 0.40)
    return mat


# Paleta PBR autêntica extraída de ref-1.jpg (calibrada para luz azulada do site, sem EnvMap)
MATS = {
    "creme": criar_material("Mat_Reboco_Creme_Manteiga", "#f8ecc8", 0.84, 0.0),
    "creme_claro": criar_material("Mat_Balaustrada_Marfim", "#fbf5e4", 0.82, 0.0),
    "taupe": criar_material("Mat_Pilastras_Cinza_Taupe", "#858177", 0.84, 0.0),
    "taupe_esc": criar_material("Mat_Moldura_Cinza_Escuro", "#68655e", 0.88, 0.0),
    "janela": criar_material("Mat_Janela_Verde_Escuro", "#1e3029", 0.24, 0.16),
    "cobogo": criar_material("Mat_Torre_Cobogo_Claro", "#f4ead0", 0.85, 0.0),
    "sombra": criar_material("Mat_Interior_Sombra", "#161513", 0.95, 0.0),
    "porta_branca": criar_material("Mat_Porta_Varanda_Branca", "#f0eee6", 0.78, 0.0),
    "madeira": criar_material("Mat_Porta_Madeira_Escura", "#4d3626", 0.76, 0.0),
    "telha": criar_material("Mat_Telha_Claustro_Ceramica", "#b56140", 0.82, 0.0),
    "metal": criar_material("Mat_Cruz_Catavento_Metal", "#343a40", 0.40, 0.34),
    "grama": criar_material("Mat_Colina_Grama_Verde", "#668f45", 0.93, 0.0),
    "grama_clara": criar_material("Mat_Claustro_Jardim_Grama", "#769f52", 0.92, 0.0),
    "terra": criar_material("Mat_Patio_Terra_Batida", "#cfb994", 0.94, 0.0),
    "via": criar_material("Mat_Via_Dom_Beda_Calcamento", "#b5a68e", 0.90, 0.0),
    "pedra": criar_material("Mat_Degraus_Piso_Pedra", "#bcb6a8", 0.88, 0.0),
    "borda": criar_material("Mat_Terreno_Borda", "#d2ccc0", 0.88, 0.0),
}

GRUPOS: dict[str, tuple[bpy.types.Material, bmesh.types.BMesh]] = {}


def obter_bm(nome: str, mat_key: str) -> bmesh.types.BMesh:
    if nome not in GRUPOS:
        GRUPOS[nome] = (MATS[mat_key], bmesh.new())
    return GRUPOS[nome][1]


def poly_area2(pts: list[tuple[float, float]]) -> float:
    s = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        s += x1 * y2 - x2 * y1
    return s


def garantir_ccw(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    limpos = []
    for p in pts:
        if not limpos or math.hypot(p[0] - limpos[-1][0], p[1] - limpos[-1][1]) > 1e-4:
            limpos.append(p)
    if len(limpos) > 1 and math.hypot(limpos[0][0] - limpos[-1][0], limpos[0][1] - limpos[-1][1]) <= 1e-4:
        limpos.pop()
    if poly_area2(limpos) < 0:
        limpos.reverse()
    return limpos


def add_box(
    bm: bmesh.types.BMesh,
    x0: float, x1: float,
    y0: float, y1: float,
    z0: float, z1: float,
    chanfro: float = 0.0,
):
    if x1 < x0:
        x0, x1 = x1, x0
    if y1 < y0:
        y0, y1 = y1, y0
    if z1 < z0:
        z0, z1 = z1, z0
    dx, dy, dz = x1 - x0, y1 - y0, z1 - z0
    if dx < 1e-4 or dy < 1e-4 or dz < 1e-4:
        return
    c = min(chanfro, dx * 0.25, dy * 0.25, dz * 0.25)
    bm_tmp = bmesh.new()
    bmesh.ops.create_cube(bm_tmp, size=1.0)
    bmesh.ops.scale(bm_tmp, vec=(dx, dy, dz), verts=bm_tmp.verts)
    if c > 0.005:
        bmesh.ops.bevel(bm_tmp, geom=list(bm_tmp.edges), offset=c, segments=1, affect="EDGES", clamp_overlap=True)
    xc, yc, zc = 0.5 * (x0 + x1), 0.5 * (y0 + y1), 0.5 * (z0 + z1)
    m = Matrix.Translation(rot_local(xc, yc, zc)) @ Matrix.Rotation(RUMO_RAD, 4, "Z")
    bmesh.ops.transform(bm_tmp, matrix=m, verts=bm_tmp.verts)
    me_tmp = bpy.data.meshes.new("_tmp_b")
    bm_tmp.to_mesh(me_tmp)
    bm_tmp.free()
    bm.from_mesh(me_tmp)
    bpy.data.meshes.remove(me_tmp)


def add_cilindro(
    bm: bmesh.types.BMesh,
    x: float, y: float, z0: float, z1: float,
    r0: float, r1: float, segs: int = 10,
):
    h = z1 - z0
    if h < 1e-4:
        return
    bm_tmp = bmesh.new()
    bmesh.ops.create_cone(bm_tmp, cap_ends=True, cap_tris=False, segments=segs, radius1=r0, radius2=r1, depth=h)
    bmesh.ops.transform(bm_tmp, matrix=Matrix.Translation(rot_local(x, y, 0.5 * (z0 + z1))), verts=bm_tmp.verts)
    me_tmp = bpy.data.meshes.new("_tmp_c")
    bm_tmp.to_mesh(me_tmp)
    bm_tmp.free()
    bm.from_mesh(me_tmp)
    bpy.data.meshes.remove(me_tmp)


def add_cilindro_eixo(
    bm: bmesh.types.BMesh,
    p0: tuple[float, float, float],
    p1: tuple[float, float, float],
    raio: float,
    segs: int = 10,
):
    v0 = rot_local(*p0)
    v1 = rot_local(*p1)
    dv = v1 - v0
    h = dv.length
    if h < 1e-4:
        return
    bm_tmp = bmesh.new()
    bmesh.ops.create_cone(bm_tmp, cap_ends=True, cap_tris=False, segments=segs, radius1=raio, radius2=raio, depth=h)
    q = Vector((0, 0, 1)).rotation_difference(dv.normalized())
    m = Matrix.Translation(0.5 * (v0 + v1)) @ q.to_matrix().to_4x4()
    bmesh.ops.transform(bm_tmp, matrix=m, verts=bm_tmp.verts)
    me_tmp = bpy.data.meshes.new("_tmp_ce")
    bm_tmp.to_mesh(me_tmp)
    bm_tmp.free()
    bm.from_mesh(me_tmp)
    bpy.data.meshes.remove(me_tmp)


def add_prism_xz(bm: bmesh.types.BMesh, perfil_xz: list[tuple[float, float]], y0: float, y1: float):
    pts = garantir_ccw(perfil_xz)
    if len(pts) < 3 or abs(y1 - y0) < 1e-4:
        return
    if y1 < y0:
        y0, y1 = y1, y0
    vs0 = [bm.verts.new(rot_local(x, y0, z)) for (x, z) in pts]
    vs1 = [bm.verts.new(rot_local(x, y1, z)) for (x, z) in pts]
    n = len(pts)
    try:
        bm.faces.new(vs0)
        bm.faces.new(list(reversed(vs1)))
    except ValueError:
        pass
    for i in range(n):
        j = (i + 1) % n
        try:
            bm.faces.new([vs0[j], vs0[i], vs1[i], vs1[j]])
        except ValueError:
            pass


def add_prism_yz(bm: bmesh.types.BMesh, perfil_yz: list[tuple[float, float]], x0: float, x1: float):
    pts = garantir_ccw(perfil_yz)
    if len(pts) < 3 or abs(x1 - x0) < 1e-4:
        return
    if x1 < x0:
        x0, x1 = x1, x0
    vs0 = [bm.verts.new(rot_local(x0, y, z)) for (y, z) in pts]
    vs1 = [bm.verts.new(rot_local(x1, y, z)) for (y, z) in pts]
    n = len(pts)
    try:
        bm.faces.new(list(reversed(vs0)))
        bm.faces.new(vs1)
    except ValueError:
        pass
    for i in range(n):
        j = (i + 1) % n
        try:
            bm.faces.new([vs0[i], vs0[j], vs1[j], vs1[i]])
        except ValueError:
            pass


def add_parede_arco(
    bm: bmesh.types.BMesh,
    eixo: str,  # "X" (parede normal ±X, vão ao longo de Y) ou "Y" (parede normal ±Y, vão ao longo de X)
    c_min: float, c_max: float,  # espessura da parede
    s0: float, s1: float,        # limites totais ao longo da parede
    z0: float, z1: float,        # base e topo da parede
    vao_s0: float, vao_s1: float,  # abertura do arco
    z_imposta: float,            # altura onde começa o semicírculo do arco
    n_arc: int = 12,
):
    """Constrói uma parede com arco pleno vazado real (sem booleanos frágeis)."""
    # Dois pilares laterais de z0 até z_imposta
    def box_oriented(a0, a1, b0, b1, za, zb):
        if eixo == "X":
            add_box(bm, a0, a1, b0, b1, za, zb)
        else:
            add_box(bm, b0, b1, a0, a1, za, zb)

    box_oriented(c_min, c_max, s0, vao_s0, z0, z_imposta)
    box_oriented(c_min, c_max, vao_s1, s1, z0, z_imposta)

    # Tímpano acima do semicírculo subdividido em fatias limpas
    sc = 0.5 * (vao_s0 + vao_s1)
    r = 0.5 * (vao_s1 - vao_s0)
    # Faixas laterais de z_imposta até z1
    box_oriented(c_min, c_max, s0, vao_s0, z_imposta, z1)
    box_oriented(c_min, c_max, vao_s1, s1, z_imposta, z1)
    # Fatias curvas acima do arco
    for i in range(n_arc):
        a0 = math.pi * (1.0 - i / n_arc)
        a1 = math.pi * (1.0 - (i + 1) / n_arc)
        sa = sc + r * math.cos(a0)
        za = z_imposta + r * math.sin(a0)
        sb = sc + r * math.cos(a1)
        zb = z_imposta + r * math.sin(a1)
        perfil = [(sa, za), (sb, zb), (sb, z1), (sa, z1)]
        if eixo == "X":
            add_prism_yz(bm, perfil, c_min, c_max)
        else:
            add_prism_xz(bm, perfil, c_min, c_max)


def add_balaustrada(
    bm_bal: bmesh.types.BMesh,
    bm_fr: bmesh.types.BMesh,
    eixo: str,  # "Y" (corre ao longo de Y em x fixo) ou "X" (corre ao longo de X em y fixo)
    pos_fixa: float,
    t0: float, t1: float,
    z_base: float,
    altura: float = 0.96,
    passo_pilar: float = 3.2,
    passo_bal: float = 0.44,
):
    """Constrói balaustrada clássica com rodapé e corrimão cinza-taupe, pilares e balaústres claros."""
    z_top = z_base + altura
    esp = 0.24
    # Rodapé inferior e corrimão superior em cinza-taupe (como em ref-1.jpg!)
    if eixo == "Y":
        add_box(bm_fr, pos_fixa - esp * 0.5, pos_fixa + esp * 0.5, t0, t1, z_base, z_base + 0.14)
        add_box(bm_fr, pos_fixa - esp * 0.58, pos_fixa + esp * 0.58, t0, t1, z_top - 0.14, z_top, chanfro=0.02)
    else:
        add_box(bm_fr, t0, t1, pos_fixa - esp * 0.5, pos_fixa + esp * 0.5, z_base, z_base + 0.14)
        add_box(bm_fr, t0, t1, pos_fixa - esp * 0.58, pos_fixa + esp * 0.58, z_top - 0.14, z_top, chanfro=0.02)

    comp = abs(t1 - t0)
    n_vaos = max(1, int(round(comp / passo_pilar)))
    dt = (t1 - t0) / n_vaos
    for i in range(n_vaos + 1):
        tp = t0 + i * dt
        # Pilar quadrado de seção
        if eixo == "Y":
            add_box(bm_bal, pos_fixa - 0.16, pos_fixa + 0.16, tp - 0.16, tp + 0.16, z_base + 0.10, z_top - 0.08)
        else:
            add_box(bm_bal, tp - 0.16, tp + 0.16, pos_fixa - 0.16, pos_fixa + 0.16, z_base + 0.10, z_top - 0.08)
        if i < n_vaos:
            t_next = t0 + (i + 1) * dt
            # Balaústres torneados (2 troncos de cone invertidos formando bojo clássico!)
            n_b = max(2, int((abs(dt) - 0.36) / passo_bal))
            for k in range(1, n_b + 1):
                tb = tp + (t_next - tp) * (k / (n_b + 1))
                bx, by = (pos_fixa, tb) if eixo == "Y" else (tb, pos_fixa)
                zm = z_base + 0.14 + 0.42 * (altura - 0.28)
                add_cilindro(bm_bal, bx, by, z_base + 0.14, zm, 0.055, 0.095, segs=6)
                add_cilindro(bm_bal, bx, by, zm, z_top - 0.14, 0.095, 0.052, segs=6)


# ==============================================================================
# 3. TERRENO ELEVADO DA COLINA DO SÃO BENTO + VIA DOM BEDA + PÁTIO FRONTAL
# ==============================================================================

def construir_terreno():
    # 3.1 Disco circular chanfrado base (z = 0.0 .. Z_BASE)
    bm_borda = obter_bm("Terreno_Disco_Base", "borda")
    n_disc = 72
    r_bot = RAIO_DISCO
    r_top = RAIO_DISCO - 0.14
    vb, vt = [], []
    for i in range(n_disc):
        a = 2.0 * math.pi * i / n_disc
        ca, sa = math.cos(a), math.sin(a)
        vb.append(bm_borda.verts.new((r_bot * ca, r_bot * sa, 0.0)))
        vt.append(bm_borda.verts.new((r_top * ca, r_top * sa, Z_BASE - 0.04)))
    bm_borda.faces.new(list(reversed(vb)))
    bm_borda.faces.new(vt)
    for i in range(n_disc):
        j = (i + 1) % n_disc
        bm_borda.faces.new([vb[i], vb[j], vt[j], vt[i]])

    # 3.2 Colina verdejante em 2 anéis orgânicos suaves (subindo de Z_BASE até Z_PLATO = 1.05 m!)
    bm_gr = obter_bm("Colina_Sao_Bento_Grama", "grama")
    # Anel inferior (cobre todo o disco)
    r1 = r_top - 0.04
    r2 = 27.6
    r3 = 23.2
    ring0, ring1, ring2, ring3 = [], [], [], []
    for i in range(n_disc):
        a = 2.0 * math.pi * i / n_disc
        ca, sa = math.cos(a), math.sin(a)
        # Leve ondulação natural na borda do platô (suavizando a colina!)
        ond = 1.0 + 0.04 * math.sin(3 * a + 0.5) + 0.03 * math.cos(2 * a - 0.8)
        ring0.append(bm_gr.verts.new((r1 * ca, r1 * sa, Z_BASE - 0.05)))
        ring1.append(bm_gr.verts.new((r1 * ca, r1 * sa, Z_BASE)))
        ring2.append(bm_gr.verts.new((min(r1 - 1.2, r2 * ond) * ca, min(r1 - 1.2, r2 * ond) * sa, 0.78)))
        ring3.append(bm_gr.verts.new((min(r1 - 4.0, r3 * ond) * ca, min(r1 - 4.0, r3 * ond) * sa, Z_PLATO)))

    bm_gr.faces.new(ring3)
    for i in range(n_disc):
        j = (i + 1) % n_disc
        bm_gr.faces.new([ring0[i], ring0[j], ring1[j], ring1[i]])
        bm_gr.faces.new([ring1[i], ring1[j], ring2[j], ring2[i]])
        bm_gr.faces.new([ring2[i], ring2[j], ring3[j], ring3[i]])

    # 3.3 Pátio frontal Leste de terra clara batida (exatamente como em ref-1.jpg!) + Via Dom Beda
    bm_terra = obter_bm("Patio_Chegada_Terra_Clara", "terra")
    # Polígono orgânico do pátio frontal à frente do pórtico e varanda Norte (x ∈ [6.2, 20.8], y ∈ [-9.5, 19.8])
    pts_patio = [
        (6.0, -14.5), (12.2, -13.5), (17.5, -8.5), (20.4, 2.0),
        (19.6, 12.8), (14.2, 18.8), (6.0, 19.6),
    ]
    vs_p0 = [bm_terra.verts.new(rot_local(x, y, Z_PLATO - 0.08)) for (x, y) in pts_patio]
    vs_p1 = [bm_terra.verts.new(rot_local(x, y, Z_PLATO + 0.04)) for (x, y) in pts_patio]
    bm_terra.faces.new(vs_p1)
    for i in range(len(pts_patio)):
        j = (i + 1) % len(pts_patio)
        bm_terra.faces.new([vs_p0[i], vs_p0[j], vs_p1[j], vs_p1[i]])

    # Via Dom Beda Pereira de Holanda (way/771791791): rampa contínua claramente acima da colina!
    def z_colina_exata(qx: float, qy: float) -> float:
        r = math.hypot(qx, qy)
        a = math.atan2(qy, qx)
        ond = 1.0 + 0.04 * math.sin(3 * a + 0.5) + 0.03 * math.cos(2 * a - 0.8)
        r_plato = min(r1 - 4.0, r3 * ond)
        r_mid = min(r1 - 1.2, r2 * ond)
        if r <= r_plato:
            return Z_PLATO
        if r <= r_mid:
            t = (r - r_plato) / max(0.1, r_mid - r_plato)
            return Z_PLATO * (1.0 - t) + 0.78 * t
        t = min(1.0, (r - r_mid) / max(0.1, r1 - r_mid))
        return 0.78 * (1.0 - t) + Z_BASE * t

    bm_via = obter_bm("Via_Dom_Beda_Acesso", "via")
    trilha_xy = [
        (16.8, -28.0), (18.6, -24.0), (19.9, -19.8), (20.6, -15.4),
        (20.6, -10.8), (19.8, -6.2), (18.4, -1.5), (16.2, 3.2),
    ]
    larg_v = 2.75
    for i in range(len(trilha_xy) - 1):
        p0, p1 = trilha_xy[i], trilha_xy[i + 1]
        dx, dy = p1[0] - p0[0], p1[1] - p0[1]
        ln = math.hypot(dx, dy)
        nx, ny = -dy / ln * larg_v, dx / ln * larg_v
        pts_q = [
            (p0[0] - nx, p0[1] - ny),
            (p0[0] + nx, p0[1] + ny),
            (p1[0] + nx, p1[1] + ny),
            (p1[0] - nx, p1[1] - ny),
        ]
        quad_top, quad_bot = [], []
        for (qx, qy) in pts_q:
            rr = math.hypot(qx, qy)
            if rr > RAIO_DISCO - 0.30:
                f = (RAIO_DISCO - 0.30) / rr
                qx, qy = qx * f, qy * f
            qz = z_colina_exata(qx, qy) + 0.08
            quad_top.append(bm_via.verts.new((qx, qy, qz)))
            quad_bot.append(bm_via.verts.new((qx, qy, qz - 0.24)))
        try:
            # Garantir normal apontando para cima (+Z) na pista da Via Dom Beda
            if poly_area2([(v.co.x, v.co.y) for v in quad_top]) < 0:
                quad_top.reverse()
                quad_bot.reverse()
            bm_via.faces.new(quad_top)
            for k in range(4):
                kn = (k + 1) % 4
                bm_via.faces.new([quad_bot[k], quad_bot[kn], quad_top[kn], quad_top[k]])
        except ValueError:
            pass


# ==============================================================================
# 4. TORRE SINEIRA + PÓRTICO EM ARCOS PLENOS (PROTAGONISTAS DE ref-1.jpg)
# ==============================================================================

def construir_torre_e_portico():
    bm_cr = obter_bm("Torre_e_Portico_Creme", "creme")
    bm_cl = obter_bm("Torre_Piramide_e_Detalhes", "creme_claro")
    bm_tp = obter_bm("Torre_e_Portico_Frisos_Taupe", "taupe")
    bm_cob = obter_bm("Torre_Cobogos_Vazados", "cobogo")
    bm_som = obter_bm("Torre_e_Portico_Sombra", "sombra")
    bm_mad = obter_bm("Portico_Porta_Entrada", "madeira")
    bm_ped = obter_bm("Portico_Escadaria_Pedra", "pedra")
    bm_met = obter_bm("Torre_Cruz_e_Catavento_Metal", "metal")

    # 4.1 TORRE SINEIRA QUADRADA (x ∈ [2.2, 5.8], y ∈ [3.2, 6.8], altura até 16.0 + pirâmide 18.7 + cruz 21.8)
    tx0, tx1 = 2.2, 5.8
    ty0, ty1 = 3.2, 6.8
    z_camp = 13.05  # base do andar dos sinos/óculos
    z_beir = 15.85  # topo das paredes da torre sob a pirâmide

    # Corpo principal da torre (creme-manteiga)
    add_box(bm_cr, tx0, tx1, ty0, ty1, Z_PLATO, z_beir, chanfro=0.05)

    # 4 pilastras verticais de canto cinza-taupe subindo toda a torre (marca visual de ref-1.jpg!)
    for sx in (tx0, tx1):
        for sy in (ty0, ty1):
            add_box(bm_tp, sx - 0.16, sx + 0.16, sy - 0.16, sy + 0.16, Z_PLATO, z_beir + 0.08)

    # Cintas horizontais cinza-taupe envolvendo a torre (alinhadas com varanda, 2º pav., 3º pav. e campanário!)
    for zc in (5.35, 9.25, z_camp, z_beir - 0.12):
        add_box(bm_tp, tx0 - 0.14, tx1 + 0.14, ty0 - 0.14, ty1 + 0.14, zc - 0.14, zc + 0.14)

    # DOIS PAINÉIS VERTICAIS SOBREPOSTOS DE COBOGÓS VAZADOS NA FACE LESTE (x = tx1) (ref-1.jpg!)
    # Moldura em 4 barras perimetrais (deixando o miolo 100% aberto sobre fundo preto-carvão + grade 3D creme!)
    for (zb, zt, n_lin) in ((5.75, 8.95, 7), (9.65, 12.65, 9)):
        y_a, y_b = ty0 + 0.56, ty1 - 0.56
        # 4 barras perimetrais da moldura cinza-taupe (NUNCA tampa o miolo!)
        add_box(bm_tp, tx1 - 0.04, tx1 + 0.16, y_a - 0.14, y_a, zb - 0.14, zt + 0.14)
        add_box(bm_tp, tx1 - 0.04, tx1 + 0.16, y_b, y_b + 0.14, zb - 0.14, zt + 0.14)
        add_box(bm_tp, tx1 - 0.04, tx1 + 0.16, y_a - 0.14, y_b + 0.14, zb - 0.14, zb)
        add_box(bm_tp, tx1 - 0.04, tx1 + 0.16, y_a - 0.14, y_b + 0.14, zt, zt + 0.14)
        # Fundo preto-carvão recuado dando contraste dramático nos furos dos cobogós!
        add_box(bm_som, tx1 - 0.02, tx1 + 0.04, y_a, y_b, zb, zt)
        # Grade 3D real de cobogós vazados claros (4 colunas × n_lin fileiras!)
        n_col = 4
        for ic in range(n_col + 1):
            yy = y_a + (y_b - y_a) * (ic / n_col)
            add_box(bm_cob, tx1 + 0.04, tx1 + 0.18, yy - 0.052, yy + 0.052, zb, zt)
        for il in range(n_lin + 1):
            zz = zb + (zt - zb) * (il / n_lin)
            add_box(bm_cob, tx1 + 0.04, tx1 + 0.18, y_a, y_b, zz - 0.050, zz + 0.050)

    # ÓCULOS CIRCULARES (JANELAS REDONDAS DO CAMPANÁRIO, z_c = 14.55) NAS 4 FACES DA TORRE (ref-1.jpg!)
    z_oc = 14.55
    xc_t, yc_t = 0.5 * (tx0 + tx1), 0.5 * (ty0 + ty1)
    # Óculo Leste e Oeste (cilindro escuro + anel moldurado cinza-taupe)
    for sx in (tx1, tx0):
        s_dir = 1.0 if sx == tx1 else -1.0
        add_cilindro_eixo(bm_tp, (sx - 0.06 * s_dir, yc_t, z_oc), (sx + 0.14 * s_dir, yc_t, z_oc), 0.72, segs=16)
        add_cilindro_eixo(bm_som, (sx - 0.02 * s_dir, yc_t, z_oc), (sx + 0.18 * s_dir, yc_t, z_oc), 0.54, segs=16)
    # Óculo Norte e Sul
    for sy in (ty1, ty0):
        s_dir = 1.0 if sy == ty1 else -1.0
        add_cilindro_eixo(bm_tp, (xc_t, sy - 0.06 * s_dir, z_oc), (xc_t, sy + 0.14 * s_dir, z_oc), 0.72, segs=16)
        add_cilindro_eixo(bm_som, (xc_t, sy - 0.02 * s_dir, z_oc), (xc_t, sy + 0.18 * s_dir, z_oc), 0.54, segs=16)

    # COBERTURA PIRAMIDAL CLARA DA TORRE COM ARESTAS CINZA-TAUPE (z = 15.85 .. 18.65, ref-1.jpg!)
    v_apice = bm_cl.verts.new(rot_local(xc_t, yc_t, 18.65))
    c_base = [
        bm_cl.verts.new(rot_local(tx0 - 0.10, ty0 - 0.10, z_beir)),
        bm_cl.verts.new(rot_local(tx1 + 0.10, ty0 - 0.10, z_beir)),
        bm_cl.verts.new(rot_local(tx1 + 0.10, ty1 + 0.10, z_beir)),
        bm_cl.verts.new(rot_local(tx0 - 0.10, ty1 + 0.10, z_beir)),
    ]
    for i in range(4):
        bm_cl.faces.new([c_base[i], c_base[(i + 1) % 4], v_apice])
    bm_cl.faces.new(list(reversed(c_base)))

    # 4 espigões/arestas cinza-taupe marcando a pirâmide (detalhe lindo de ref-1.jpg!)
    for (bx, by) in ((tx0 - 0.08, ty0 - 0.08), (tx1 + 0.08, ty0 - 0.08), (tx1 + 0.08, ty1 + 0.08), (tx0 - 0.08, ty1 + 0.08)):
        add_cilindro_eixo(bm_tp, (bx, by, z_beir), (xc_t, yc_t, 18.65), 0.075, segs=6)

    # CRUZ METÁLICA FINA NO ÁPICE DA TORRE (z = 18.60 .. 21.85)
    add_cilindro_eixo(bm_met, (xc_t, yc_t, 18.55), (xc_t, yc_t, 21.85), 0.075, segs=8)
    add_cilindro_eixo(bm_met, (xc_t, yc_t - 0.88, 20.85), (xc_t, yc_t + 0.88, 20.85), 0.068, segs=8)

    # 4.2 PÓRTICO DE ENTRADA EM ARCOS PLENOS NA BASE DA TORRE (x ∈ [5.8, 9.0], y ∈ [3.1, 6.9], z = Z_PLATO .. 5.85)
    px0, px1 = 5.75, 9.05
    py0, py1 = 3.10, 6.90
    zp_top = 5.85
    # Piso elevado do pórtico + 3 degraus de pedra na frente Leste e lado Sul (ref-1.jpg!)
    add_box(bm_ped, px0 - 0.2, px1 + 0.2, py0 - 0.2, py1 + 0.2, Z_PLATO - 0.05, Z_PLATO + 0.42)
    for idg in range(3):
        zd = Z_PLATO + 0.42 - idg * 0.13
        add_box(bm_ped, px1 + 0.15 + idg * 0.34, px1 + 0.52 + idg * 0.34, py0 + 0.1, py1 - 0.1, Z_PLATO - 0.05, zd)

    # Parede frontal Leste do pórtico com grande arco pleno aberto
    add_parede_arco(bm_cr, "X", px1 - 0.34, px1, py0, py1, Z_PLATO + 0.40, zp_top, py0 + 0.72, py1 - 0.72, 3.45, n_arc=12)
    # Paredes laterais Norte e Sul do pórtico com arcos plenos abertos
    add_parede_arco(bm_cr, "Y", py1 - 0.34, py1, px0, px1, Z_PLATO + 0.40, zp_top, px0 + 0.65, px1 - 0.65, 3.35, n_arc=10)
    add_parede_arco(bm_cr, "Y", py0, py0 + 0.34, px0, px1, Z_PLATO + 0.40, zp_top, px0 + 0.65, px1 - 0.65, 3.35, n_arc=10)
    # Cobertura plana + friso cinza fino do pórtico
    add_box(bm_cr, px0, px1, py0, py1, zp_top - 0.35, zp_top)
    add_box(bm_tp, px0 - 0.08, px1 + 0.08, py0 - 0.08, py1 + 0.08, zp_top - 0.06, zp_top + 0.10)

    # Interior sombreado do pórtico + porta principal de madeira escura na parede da torre
    add_box(bm_som, tx1 - 0.08, tx1 + 0.12, py0 + 0.55, py1 - 0.55, Z_PLATO + 0.40, 4.40)
    add_box(bm_mad, tx1 + 0.05, tx1 + 0.24, py0 + 0.85, py1 - 0.85, Z_PLATO + 0.40, 3.85, chanfro=0.03)

    # Óculos circulares emoldurados acima do arco frontal e do arco Norte do pórtico (detalhe icônico de ref-1.jpg!)
    add_cilindro_eixo(bm_tp, (px1 - 0.04, yc_t, 5.18), (px1 + 0.10, yc_t, 5.18), 0.42, segs=14)
    add_cilindro_eixo(bm_som, (px1 - 0.02, yc_t, 5.18), (px1 + 0.13, yc_t, 5.18), 0.28, segs=14)
    add_cilindro_eixo(bm_tp, (0.5 * (px0 + px1), py1 - 0.04, 5.18), (0.5 * (px0 + px1), py1 + 0.10, 5.18), 0.42, segs=14)
    add_cilindro_eixo(bm_som, (0.5 * (px0 + px1), py1 - 0.02, 5.18), (0.5 * (px0 + px1), py1 + 0.13, 5.18), 0.28, segs=14)


# ==============================================================================
# 5. ALAS MONÁSTICAS, VARANDAS COLUNADAS COM BALAUSTRADAS E CLAUSTRO INTERNO
# ==============================================================================

def construir_alas_e_claustro():
    bm_cr = obter_bm("Alas_Monasticas_Creme", "creme")
    bm_cl = obter_bm("Varandas_Colunas_e_Balaustres", "creme_claro")
    bm_tp = obter_bm("Alas_Pilastras_e_Frisos_Taupe", "taupe")
    bm_tpe = obter_bm("Alas_Molduras_Escuras", "taupe_esc")
    bm_jan = obter_bm("Alas_Janelas_Verde_Escuro", "janela")
    bm_som = obter_bm("Varandas_Fundo_Sombra", "sombra")
    bm_pbr = obter_bm("Varanda_Portas_Brancas", "porta_branca")
    bm_tel = obter_bm("Claustro_Telhados_Ceramica", "telha")
    bm_jrd = obter_bm("Claustro_Jardim_Interno", "grama_clara")
    bm_ped = obter_bm("Claustro_Caminhos_Pedra", "pedra")
    bm_met = obter_bm("Torre_Cruz_e_Catavento_Metal", "metal")

    # --------------------------------------------------------------------------
    # 5.1 ALA NORTE — À DIREITA DA TORRE EM ref-1.jpg (2 pavimentos altos + varanda balaustrada)
    # x ∈ [-12.6, +4.4], y ∈ [6.8, +18.2], z = Z_PLATO .. 10.15
    # --------------------------------------------------------------------------
    nx0, nx1 = -12.6, 4.4
    ny0, ny1 = 6.8, 18.2
    zn_top = 10.15
    add_box(bm_cr, nx0, nx1, ny0, ny1, Z_PLATO, zn_top, chanfro=0.05)
    # Platibanda e moldura periférica cinza-taupe no topo da Ala Norte
    add_box(bm_tp, nx0 - 0.12, nx1 + 0.12, ny0 - 0.12, ny1 + 0.12, zn_top - 0.34, zn_top + 0.14)
    # Pilastras de canto cinza-taupe
    for sx in (nx0, nx1):
        for sy in (ny0, ny1):
            add_box(bm_tp, sx - 0.16, sx + 0.16, sy - 0.16, sy + 0.16, Z_PLATO, zn_top + 0.14)

    # Fachada frontal Leste (x = nx1) da Ala Norte: 4 eixos verticais de janelas em 2 níveis entre pares de pilastras cinza!
    eixos_y_norte = [8.2, 10.8, 13.8, 16.4]
    for ye in eixos_y_norte:
        # Moldura vertical cinza ligando as duas janelas (idêntica a ref-1.jpg!)
        add_box(bm_tp, nx1 - 0.04, nx1 + 0.12, ye - 0.78, ye - 0.62, 4.45, 9.15)
        add_box(bm_tp, nx1 - 0.04, nx1 + 0.12, ye + 0.62, ye + 0.78, 4.45, 9.15)
        add_box(bm_tp, nx1 - 0.04, nx1 + 0.12, ye - 0.78, ye + 0.78, 8.95, 9.15)
        add_box(bm_tp, nx1 - 0.04, nx1 + 0.12, ye - 0.78, ye + 0.78, 6.80, 7.00)
        # Janela superior (z = 7.0 .. 8.95) e janela inferior/sacada (z = 4.65 .. 6.45)
        add_box(bm_jan, nx1 - 0.06, nx1 + 0.07, ye - 0.62, ye + 0.62, 7.00, 8.95)
        add_box(bm_jan, nx1 - 0.06, nx1 + 0.07, ye - 0.62, ye + 0.62, 4.65, 6.45)
        # Vãos escuros no térreo sob a varanda (onde ficam os fiéis em ref-1.jpg)
        add_box(bm_som, nx1 - 0.08, nx1 + 0.06, ye - 0.65, ye + 0.65, Z_PLATO, 3.85)

    # Fachada lateral Norte (y = ny1, comprida em ref-1.jpg!): 7 colunas de janelas ritmadas em 2 níveis!
    for i in range(7):
        xe = -11.0 + i * 2.28
        add_box(bm_tp, xe - 0.62, xe - 0.48, ny1 - 0.04, ny1 + 0.12, 2.2, 9.10)
        add_box(bm_tp, xe + 0.48, xe + 0.62, ny1 - 0.04, ny1 + 0.12, 2.2, 9.10)
        add_box(bm_tp, xe - 0.62, xe + 0.62, ny1 - 0.04, ny1 + 0.12, 8.92, 9.10)
        add_box(bm_tp, xe - 0.62, xe + 0.62, ny1 - 0.04, ny1 + 0.12, 5.55, 5.72)
        add_box(bm_jan, xe - 0.48, xe + 0.48, ny1 - 0.06, ny1 + 0.07, 6.85, 8.90)
        add_box(bm_jan, xe - 0.48, xe + 0.48, ny1 - 0.06, ny1 + 0.07, 2.55, 4.55)

    # Fachada traseira Oeste (x = nx0) da Ala Norte (janelas ritmadas para não ter parede cega!)
    for ye in (8.8, 11.4, 14.0, 16.4):
        add_box(bm_jan, nx0 - 0.07, nx0 + 0.06, ye - 0.55, ye + 0.55, 6.85, 8.75)
        add_box(bm_jan, nx0 - 0.07, nx0 + 0.06, ye - 0.55, ye + 0.55, 2.65, 4.55)

    # Cobertura plana limpa atrás da platibanda da Ala Norte (100% fiel à silhueta retilínea de ref-1.jpg!)
    add_box(bm_tpe, nx0 + 0.35, nx1 - 0.35, ny0 + 0.35, ny1 - 0.35, zn_top - 0.15, zn_top + 0.02)

    # VARANDA COLUNADA TÉRREA DA ALA NORTE (x ∈ [4.4, 7.6], y ∈ [6.8, 18.2], z = Z_PLATO .. 4.45 + balaustrada até 5.45)
    vx_n = 7.45
    add_box(bm_ped, nx1, vx_n + 0.15, ny0, ny1, Z_PLATO - 0.04, Z_PLATO + 0.18)
    # Laje da varanda com testeira cinza-taupe
    add_box(bm_tp, nx1, vx_n + 0.18, ny0, ny1 + 0.14, 4.18, 4.56)
    # 4 colunas cilíndricas claras sustentando a varanda Norte
    for yc in (8.6, 12.2, 15.2, 17.85):
        add_cilindro(bm_cl, vx_n - 0.12, yc, Z_PLATO + 0.16, 4.22, 0.22, 0.20, segs=10)
    # Balaustrada clássica na frente Leste e na ponta Norte da varanda (ref-1.jpg!)
    add_balaustrada(bm_cl, bm_tp, "Y", vx_n, ny0 + 0.15, ny1 - 0.10, 4.56, altura=0.96, passo_pilar=3.6, passo_bal=0.45)
    add_balaustrada(bm_cl, bm_tp, "X", ny1 - 0.08, nx1 + 0.15, vx_n, 4.56, altura=0.96, passo_pilar=2.8, passo_bal=0.45)

    # --------------------------------------------------------------------------
    # 5.2 BLOCO CENTRAL DE 3 PAVIMENTOS ATRÁS/À ESQUERDA DA TORRE (way/1097099183!)
    # x ∈ [-7.4, +2.6], y ∈ [-2.8, +6.8], z = Z_PLATO .. 12.45
    # --------------------------------------------------------------------------
    bx0, bx1 = -7.4, 2.6
    by0, by1 = -2.8, 6.8
    zb_top = 12.45
    add_box(bm_cr, bx0, bx1, by0, by1, Z_PLATO, zb_top, chanfro=0.05)
    add_box(bm_tp, bx0 - 0.12, bx1 + 0.12, by0 - 0.12, by1 + 0.12, zb_top - 0.30, zb_top + 0.12)
    # Pilastras de canto cinza-taupe
    for sx in (bx0, bx1):
        for sy in (by0, by1):
            add_box(bm_tp, sx - 0.15, sx + 0.15, sy - 0.15, sy + 0.15, Z_PLATO, zb_top + 0.12)
    # Janelas na face frontal Leste (x = bx1, à esquerda da torre em ref-1.jpg: 2 colunas nos 3 andares + janelão superior!)
    for ye in (-1.4, 1.3):
        for z_niv in (6.2, 8.6, 10.65):
            h_j = 1.45 if z_niv < 10.0 else 1.25
            add_box(bm_tp, bx1 - 0.04, bx1 + 0.10, ye - 0.72, ye + 0.72, z_niv - 0.10, z_niv + h_j + 0.10)
            add_box(bm_jan, bx1 - 0.06, bx1 + 0.12, ye - 0.62, ye + 0.62, z_niv, z_niv + h_j)
    # Janelas nas faces Sul e Oeste do bloco de 3 pavimentos
    for xe in (-5.6, -3.0, -0.4):
        for z_niv in (6.2, 8.6, 10.65):
            add_box(bm_jan, xe - 0.55, xe + 0.55, by0 - 0.08, by0 + 0.06, z_niv, z_niv + 1.35)
    for ye in (-1.2, 1.4, 4.2):
        for z_niv in (6.2, 8.6, 10.65):
            add_box(bm_jan, bx0 - 0.08, bx0 + 0.06, ye - 0.55, ye + 0.55, z_niv, z_niv + 1.35)
    # Pequeno volume técnico / caixa de escada no terraço atrás da torre (visível em ref-1.jpg!)
    add_box(bm_cr, -2.5, 2.2, 3.2, 6.8, zb_top, zb_top + 1.55)
    add_box(bm_tp, -2.58, 2.28, 3.12, 6.88, zb_top + 1.45, zb_top + 1.65)

    # --------------------------------------------------------------------------
    # 5.3 LONGA VARANDA COLUNADA SUL COM BALAUSTRADA CONTÍNUA (ref-1.jpg à esquerda!)
    # x ∈ [2.5, 6.4], y ∈ [-15.8, +3.2], z = Z_PLATO .. 4.45 + balaustrada até 5.45
    # --------------------------------------------------------------------------
    vx_s = 6.25
    ys0, ys1 = -15.8, 3.2
    add_box(bm_ped, 2.4, vx_s + 0.15, ys0, ys1, Z_PLATO - 0.04, Z_PLATO + 0.18)
    # Laje da varanda Sul com testeira cinza-taupe
    add_box(bm_tp, 2.4, vx_s + 0.18, ys0 - 0.14, ys1, 4.18, 4.56)
    # Parede recuada sob a varanda Sul com portas brancas quadriculadas (ref-1.jpg!)
    add_box(bm_cr, 1.8, 2.6, ys0, ys1, Z_PLATO, 4.30)
    for yp in (-13.5, -10.2, -6.9, -3.6, -0.3):
        add_box(bm_pbr, 2.55, 2.72, yp - 0.85, yp + 0.85, Z_PLATO + 0.18, 3.45)
        add_box(bm_jan, 2.66, 2.75, yp - 0.68, yp + 0.68, Z_PLATO + 0.35, 3.25)
        # Grade branca quadriculada da porta (como em ref-1.jpg!)
        add_box(bm_pbr, 2.72, 2.78, yp - 0.05, yp + 0.05, Z_PLATO + 0.35, 3.25)
        add_box(bm_pbr, 2.72, 2.78, yp - 0.68, yp + 0.68, 1.95, 2.05)

    # 7 colunas cilíndricas claras ao longo da longa varanda Sul
    for i in range(7):
        yc = ys0 + 0.55 + i * ((ys1 - ys0 - 1.2) / 6.0)
        add_cilindro(bm_cl, vx_s - 0.12, yc, Z_PLATO + 0.16, 4.22, 0.22, 0.20, segs=10)

    # Longa balaustrada clássica contínua coroando a varanda Sul (frente Leste + lateral Sul!)
    add_balaustrada(bm_cl, bm_tp, "Y", vx_s, ys0 + 0.10, ys1 - 0.10, 4.56, altura=0.96, passo_pilar=3.15, passo_bal=0.44)
    add_balaustrada(bm_cl, bm_tp, "X", ys0 + 0.10, -14.8, vx_s, 4.56, altura=0.96, passo_pilar=3.2, passo_bal=0.45)

    # Mureta baixa balaustrada no jardim à frente da ala Sul (visível no 1º plano esquerdo de ref-1.jpg!)
    xm_b = 7.65
    add_balaustrada(bm_cl, bm_tpe, "Y", xm_b, ys0 + 1.5, 2.1, Z_PLATO, altura=1.18, passo_pilar=4.0, passo_bal=0.46)
    # 2 pilares de passagem com capitéis planos na mureta baixa (exatamente como em ref-1.jpg!)
    for ym_p in (-4.8, -1.6):
        add_box(bm_cl, xm_b - 0.28, xm_b + 0.28, ym_p - 0.28, ym_p + 0.28, Z_PLATO, Z_PLATO + 1.48)
        add_box(bm_tp, xm_b - 0.36, xm_b + 0.36, ym_p - 0.36, ym_p + 0.36, Z_PLATO + 1.45, Z_PLATO + 1.60)

    # --------------------------------------------------------------------------
    # 5.4 CLAUSTRO INTERNO ARBORIZADO E ALAS MONÁSTICAS SUL/OESTE (way/1097098506!)
    # Alas em U fechando o claustro de x ∈ [-16.6, +2.4], y ∈ [-15.8, +6.8]
    # --------------------------------------------------------------------------
    z_ala = 5.40
    # Ala Sul do claustro (y ∈ [-15.8, -11.4], x ∈ [-16.6, +2.5])
    add_box(bm_cr, -16.6, 2.5, -15.8, -11.4, Z_PLATO, z_ala, chanfro=0.05)
    add_box(bm_tp, -16.70, 2.55, -15.90, -11.30, z_ala - 0.24, z_ala + 0.10)
    # Telhado cerâmico de duas águas na Ala Sul
    add_prism_yz(bm_tel, [(-16.0, z_ala + 0.05), (-11.2, z_ala + 0.05), (-13.6, z_ala + 1.35)], -16.7, 2.2)

    # Ala Oeste do claustro (x ∈ [-16.6, -12.0], y ∈ [-15.8, +6.8])
    add_box(bm_cr, -16.6, -12.0, -15.8, 6.8, Z_PLATO, z_ala, chanfro=0.05)
    add_box(bm_tp, -16.70, -11.90, -15.90, 6.90, z_ala - 0.24, z_ala + 0.10)
    add_prism_xz(bm_tel, [(-16.8, z_ala + 0.05), (-11.8, z_ala + 0.05), (-14.3, z_ala + 1.35)], -15.8, 6.8)

    # Janelas nas fachadas externas Sul e Oeste das alas do claustro
    for xe in (-14.6, -11.6, -8.6, -5.6, -2.6, 0.4):
        add_box(bm_tp, xe - 0.58, xe + 0.58, -15.90, -15.74, 2.55, 4.25)
        add_box(bm_jan, xe - 0.48, xe + 0.48, -15.92, -15.74, 2.65, 4.15)
    for ye in (-13.6, -10.4, -7.2, -4.0, -0.8, 2.4, 5.2):
        add_box(bm_tp, -16.70, -16.54, ye - 0.58, ye + 0.58, 2.55, 4.25)
        add_box(bm_jan, -16.72, -16.54, ye - 0.48, ye + 0.48, 2.65, 4.15)

    # Pátio interno do Claustro (x ∈ [-12.0, +2.0], y ∈ [-11.4, -2.8] e corredor [-12.0, -7.4] × [-2.8, +6.8])
    # Gramado interno sereno + caminhos de pedra em cruz + pequena cruz/fonte central
    add_box(bm_jrd, -11.9, 1.9, -11.3, -2.8, Z_PLATO - 0.04, Z_PLATO + 0.08)
    add_box(bm_ped, -5.6, -4.4, -11.3, -2.8, Z_PLATO - 0.02, Z_PLATO + 0.12)
    add_box(bm_ped, -11.9, 1.9, -7.6, -6.4, Z_PLATO - 0.02, Z_PLATO + 0.12)
    # Galerias internas do claustro (colunas ao redor do pátio interno)
    for xe in (-10.2, -7.6, -5.0, -2.4, 0.2):
        add_cilindro(bm_cl, xe, -10.6, Z_PLATO + 0.08, 4.4, 0.16, 0.15, segs=8)
    for ye in (-9.6, -7.0, -4.4):
        add_cilindro(bm_cl, -11.2, ye, Z_PLATO + 0.08, 4.4, 0.16, 0.15, segs=8)
    # Pequena cruz/marco de pedra no centro do jardim do claustro
    add_box(bm_ped, -5.45, -4.55, -7.45, -6.55, Z_PLATO + 0.10, Z_PLATO + 0.65, chanfro=0.04)
    add_box(bm_tp, -5.12, -4.88, -7.12, -6.88, Z_PLATO + 0.65, Z_PLATO + 2.35)
    add_box(bm_tp, -5.12, -4.88, -7.55, -6.45, Z_PLATO + 1.72, Z_PLATO + 1.94)

    # --------------------------------------------------------------------------
    # 5.5 DETALHES DOCUMENTAIS EXCLUSIVOS DE ref-1.jpg
    # --------------------------------------------------------------------------
    # 1) CATAVENTO METÁLICO atrás da balaustrada da ala esquerda (Sul)!
    cx_w, cy_w = 1.6, -6.6
    # Torre treliçada delgada de 4 pernas
    for (dx, dy) in ((-0.35, -0.35), (0.35, -0.35), (0.35, 0.35), (-0.35, 0.35)):
        add_cilindro_eixo(bm_met, (cx_w + dx, cy_w + dy, 4.30), (cx_w + dx * 0.25, cy_w + dy * 0.25, 8.20), 0.045, segs=6)
    # Eixo horizontal + leme + roda com 10 pás radiais (exatamente como em ref-1.jpg!)
    add_cilindro_eixo(bm_met, (cx_w - 0.85, cy_w, 8.25), (cx_w + 0.45, cy_w, 8.25), 0.05, segs=6)
    add_box(bm_met, cx_w - 1.25, cx_w - 0.65, cy_w - 0.03, cy_w + 0.03, 7.95, 8.55)
    for k in range(10):
        ang = 2.0 * math.pi * k / 10.0
        add_cilindro_eixo(
            bm_met,
            (cx_w + 0.42, cy_w, 8.25),
            (cx_w + 0.42, cy_w + 0.82 * math.cos(ang), 8.25 + 0.82 * math.sin(ang)),
            0.038,
            segs=5,
        )

    # 2) MONÓLITO / MARCO VERTICAL DE CONCRETO no gramado à direita da Ala Norte (extremo direito de ref-1.jpg!)
    add_box(bm_tp, 9.5, 10.15, 18.8, 19.85, Z_PLATO - 0.05, Z_PLATO + 7.45, chanfro=0.04)
    add_box(bm_tpe, 9.25, 10.40, 18.55, 20.10, Z_PLATO - 0.05, Z_PLATO + 0.42)


# ==============================================================================
# 6. EXECUTAR E EXPORTAR GLB LIMPO (glTF 2.0 Y-UP)
# ==============================================================================

construir_terreno()
construir_torre_e_portico()
construir_alas_e_claustro()

for nome_obj, (mat, bm) in GRUPOS.items():
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0015)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    degen = [f for f in bm.faces if f.calc_area() < 1e-5]
    if degen:
        bmesh.ops.delete(bm, geom=degen, context="FACES")
    bm.normal_update()

    me = bpy.data.meshes.new(nome_obj)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    suave = nome_obj in {"Varandas_Colunas_e_Balaustres", "Colina_Sao_Bento_Grama"}
    for poly in me.polygons:
        poly.use_smooth = suave
    obj = bpy.data.objects.new(nome_obj, me)
    cena.collection.objects.link(obj)


def exportar_glb_cena(caminho: str):
    dg = bpy.context.evaluated_depsgraph_get()
    mats_lista: list[bpy.types.Material] = []
    mats_idx: dict[str, int] = {}

    def reg_mat(m):
        chave = m.name if m else "Mat_Padrao"
        if chave not in mats_idx:
            mats_idx[chave] = len(mats_lista)
            mats_lista.append(m)
        return mats_idx[chave]

    gltf_meshes, gltf_nodes, gltf_accessors, gltf_views, gltf_materials = [], [], [], [], []
    bin_partes: list[bytes] = []
    bin_len = 0
    total_tris = 0
    r_max, y_min, y_max = 0.0, 1e9, -1e9

    def anexar(dados: bytes, target: int | None) -> int:
        nonlocal bin_len
        pad = (4 - (len(dados) % 4)) % 4
        if pad:
            dados += b"\x00" * pad
        idx = len(gltf_views)
        v = {"buffer": 0, "byteOffset": bin_len, "byteLength": len(dados)}
        if target is not None:
            v["target"] = target
        gltf_views.append(v)
        bin_partes.append(dados)
        bin_len += len(dados)
        return idx

    for obj in cena.objects:
        if obj.type != "MESH":
            continue
        oe = obj.evaluated_get(dg)
        me = oe.to_mesh()
        if not me or len(me.polygons) == 0:
            oe.to_mesh_clear()
            continue
        me.calc_loop_triangles()
        mw = obj.matrix_world
        nmat = mw.to_3x3().inverted_safe().transposed()

        por_mat: dict[int, list] = {}
        for tri in me.loop_triangles:
            por_mat.setdefault(tri.material_index, []).append(tri)

        prims = []
        for s_idx, tris in por_mat.items():
            m_bl = me.materials[s_idx] if s_idx < len(me.materials) else None
            gm = reg_mat(m_bl)
            v_map: dict[tuple, int] = {}
            pos_l, nor_l, idx_l = [], [], []

            for tri in tris:
                total_tris += 1
                for li in tri.loops:
                    v_bl = mw @ me.vertices[me.loops[li].vertex_index].co
                    n_bl = (nmat @ me.corner_normals[li].vector).normalized()
                    if n_bl.length < 0.5:
                        n_bl = Vector((0.0, 0.0, 1.0))
                    px, py, pz = float(v_bl.x), float(v_bl.z), float(-v_bl.y)
                    nx, ny, nz = float(n_bl.x), float(n_bl.z), float(-n_bl.y)
                    r_max = max(r_max, math.hypot(px, pz))
                    y_min = min(y_min, py)
                    y_max = max(y_max, py)
                    chave = (round(px, 5), round(py, 5), round(pz, 5), round(nx, 4), round(ny, 4), round(nz, 4))
                    vi = v_map.get(chave)
                    if vi is None:
                        vi = len(pos_l)
                        v_map[chave] = vi
                        pos_l.append((px, py, pz))
                        nor_l.append((nx, ny, nz))
                    idx_l.append(vi)

            if not idx_l:
                continue

            min_p = [min(p[k] for p in pos_l) for k in range(3)]
            max_p = [max(p[k] for p in pos_l) for k in range(3)]
            bv_p = anexar(struct.pack(f"<{len(pos_l) * 3}f", *(c for p in pos_l for c in p)), 34962)
            acc_p = len(gltf_accessors)
            gltf_accessors.append({"bufferView": bv_p, "componentType": 5126, "count": len(pos_l), "type": "VEC3", "min": min_p, "max": max_p})
            bv_n = anexar(struct.pack(f"<{len(nor_l) * 3}f", *(c for n in nor_l for c in n)), 34962)
            acc_n = len(gltf_accessors)
            gltf_accessors.append({"bufferView": bv_n, "componentType": 5126, "count": len(nor_l), "type": "VEC3"})
            bv_i = anexar(struct.pack(f"<{len(idx_l)}I", *idx_l), 34963)
            acc_i = len(gltf_accessors)
            gltf_accessors.append({"bufferView": bv_i, "componentType": 5125, "count": len(idx_l), "type": "SCALAR"})
            prims.append({"attributes": {"POSITION": acc_p, "NORMAL": acc_n}, "indices": acc_i, "material": gm, "mode": 4})

        oe.to_mesh_clear()
        if prims:
            mi = len(gltf_meshes)
            gltf_meshes.append({"name": obj.data.name, "primitives": prims})
            gltf_nodes.append({"name": obj.name, "mesh": mi})

    for m in mats_lista:
        cor, rough, metal = [0.8, 0.8, 0.8, 1.0], 0.85, 0.0
        if m and m.use_nodes:
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                c = bsdf.inputs["Base Color"].default_value
                cor = [round(float(c[0]), 5), round(float(c[1]), 5), round(float(c[2]), 5), 1.0]
                rough = round(float(bsdf.inputs["Roughness"].default_value), 4)
                metal = round(float(bsdf.inputs["Metallic"].default_value), 4)
        gltf_materials.append({
            "name": m.name if m else "Mat_Padrao",
            "pbrMetallicRoughness": {"baseColorFactor": cor, "metallicFactor": metal, "roughnessFactor": rough},
            "doubleSided": False,
        })

    gltf_json = {
        "asset": {"version": "2.0", "generator": "Blender-4.3-Mastercraft"},
        "scene": 0,
        "scenes": [{"name": "Cena_MosteiroSaoBento", "nodes": list(range(len(gltf_nodes)))}],
        "nodes": gltf_nodes,
        "meshes": gltf_meshes,
        "materials": gltf_materials,
        "accessors": gltf_accessors,
        "bufferViews": gltf_views,
        "buffers": [{"byteLength": bin_len}],
    }
    jb = json.dumps(gltf_json, separators=(",", ":")).encode("utf-8")
    if len(jb) % 4:
        jb += b" " * (4 - (len(jb) % 4))
    bb = b"".join(bin_partes)
    with open(caminho, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(bb)))
        f.write(struct.pack("<II", len(jb), 0x4E4F534A))
        f.write(jb)
        f.write(struct.pack("<II", len(bb), 0x004E4942))
        f.write(bb)

    print(f"[mosteiroSaoBento.py] OK: {os.path.getsize(caminho)//1024} KB bruto, {total_tris} tris, {len(gltf_meshes)} malhas, {len(gltf_materials)} mats, rMax={r_max:.2f}m, y=[{y_min:.2f}, {y_max:.2f}]m")


os.makedirs("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas", exist_ok=True)
exportar_glb_cena("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas/mosteiroSaoBento.glb")
