"""
Reconstrução 3D de alta fidelidade arquitetônica do Mosteiro de São Bento de Fortaleza (mosteiroSaoBento)
para Blender 4.3.2.

Baseado nos dados reais do OpenStreetMap (way/1097097919 torre 12.6m, way/1097099183 bloco 3 pav. 8.6m,
way/1097098506 conjunto/varandas/claustro 36.9×22.6m, way/771791791 Via Dom Beda) e foto documental
(pesquisa/mosteiroSaoBento/ref-1.jpg):
  - Fachada principal voltada para Leste (+X, rumo real ~2°), recebendo o pátio frontal da Via Dom Beda.
  - Reboco creme-manteiga quente (#fcf0ca) calibrado para compensar a HemisphereLight azulada, em contraste
    nítido com o reticulado de pilastras, frisos e molduras cinza-taupe (#7e7a70).
  - Torre sineira quadrada com 2 painéis verticais de cobogós vazados 3D, campanário com óculos circulares,
    cobertura piramidal clara com arestas cinza e cruz metálica fina.
  - Pórtico frontal em arcos plenos com óculos circulares acima dos arcos e escadaria de entrada.
  - Ala Norte (2 pavimentos altos com 4 colunas de janelas + fachada lateral longa) e bloco central (3 pav.)
    com cobertura detalhada (platibandas rebaixadas com rufos, laje com divisões/juntas, claraboias zenitais
    e casa de máquinas com beiral inclinado atrás da torre).
  - Longa varanda térrea colunada Sul coroada por balaustradas clássicas contínuas e mureta balaustrada.
  - Claustro interno arborizado com galeria coberta em L completa (colunas, peitoril, viga e alpendre),
    telhado cerâmico em L com espigão a 45° limpo (sem frontão solto) e UVs em metros orientados ao caimento.
  - Via Dom Beda como rampa curva contínua de malha única conectada (zero fendas, zero degraus).
  - Detalhes documentais de ref-1.jpg: catavento metálico apoiado no solo livre atrás da varanda Sul e
    monólito vertical no gramado direito, sobre colina verdejante em disco circular chanfrado (R = 33.1 m).

Coordenadas Blender: +X = Leste, +Y = Norte, +Z = Cima (base em Z >= 0.0, rMax <= 33.2 m).
Exportado em glTF 2.0 Y-up (+X = Leste, +Y = Cima, -Z = Norte) com UVs em metros (`TEXCOORD_0`)
para `src/marcos/pecas/mosteiroSaoBento.glb`.
"""

import json
import math
import os
import struct
import bpy
import bmesh
from mathutils import Matrix, Vector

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


# Paleta PBR autêntica extraída de ref-1.jpg (calibrada matematicamente para compensar o chão azul #3a42c8 da HemisphereLight)
MATS = {
    "creme": criar_material("Mat_Reboco_Creme_Manteiga", "#fae39e", 0.86, 0.0),
    "creme_claro": criar_material("Mat_Balaustrada_Marfim", "#fcf0c4", 0.82, 0.0),
    "taupe": criar_material("Mat_Pilastras_Cinza_Taupe", "#7c786e", 0.85, 0.0),
    "taupe_esc": criar_material("Mat_Moldura_Cinza_Escuro", "#5c5952", 0.88, 0.0),
    "laje_cob": criar_material("Mat_Cobertura_Laje_Cinza", "#aba69a", 0.90, 0.0),
    "rufo_met": criar_material("Mat_Cobertura_Rufo_Metal", "#6c7075", 0.52, 0.30),
    "janela": criar_material("Mat_Janela_Verde_Escuro", "#1d3029", 0.22, 0.18),
    "cobogo": criar_material("Mat_Torre_Cobogo_Claro", "#f8e8b6", 0.85, 0.0),
    "sombra": criar_material("Mat_Interior_Sombra", "#161513", 0.95, 0.0),
    "porta_branca": criar_material("Mat_Porta_Varanda_Branca", "#f4f1e8", 0.78, 0.0),
    "madeira": criar_material("Mat_Porta_Madeira_Escura", "#4d3626", 0.76, 0.0),
    "telha": criar_material("Mat_Telha_Claustro_Ceramica", "#b85d3b", 0.82, 0.0),
    "cumeeira": criar_material("Mat_Telha_Cumeeira_Ceramica", "#9d4b2d", 0.84, 0.0),
    "metal": criar_material("Mat_Cruz_Catavento_Metal", "#343a40", 0.40, 0.34),
    "grama": criar_material("Mat_Colina_Grama_Verde", "#668f45", 0.93, 0.0),
    "grama_clara": criar_material("Mat_Claustro_Jardim_Grama", "#769f52", 0.92, 0.0),
    "terra": criar_material("Mat_Patio_Terra_Batida", "#d6c098", 0.94, 0.0),
    "via": criar_material("Mat_Via_Dom_Beda_Calcamento", "#bfb096", 0.90, 0.0),
    "pedra": criar_material("Mat_Degraus_Piso_Pedra", "#c2bcb0", 0.88, 0.0),
    "borda": criar_material("Mat_Terreno_Borda", "#d2ccc0", 0.88, 0.0),
}

GRUPOS: dict[str, tuple[bpy.types.Material, bmesh.types.BMesh]] = {}


def obter_bm(nome: str, mat_key: str) -> bmesh.types.BMesh:
    if nome not in GRUPOS:
        bm = bmesh.new()
        bm.loops.layers.uv.verify()
        GRUPOS[nome] = (MATS[mat_key], bm)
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


def add_placa_telhado(
    bm: bmesh.types.BMesh,
    pts_top: list[tuple[float, float, float]],
    esp: float,
    eixo_u: tuple[float, float, float],
    eixo_v: tuple[float, float, float],
):
    """
    Constrói uma água de telhado espessada com UVs em metros perfeitamente alinhados:
    `eixo_u` = ao longo do beiral/cumeeira (fiadas horizontais),
    `eixo_v` = descendo o caimento (direção da água).
    """
    if len(pts_top) < 3:
        return
    # Garantir orientação para cima (+Z) no polígono superior
    v0 = Vector(pts_top[0])
    v1 = Vector(pts_top[1])
    v2 = Vector(pts_top[2])
    n_loc = (v1 - v0).cross(v2 - v0)
    pts = list(pts_top)
    if n_loc.z < 0:
        pts.reverse()

    uv_layer = bm.loops.layers.uv.verify()
    eu = Vector(eixo_u).normalized()
    ev = Vector(eixo_v).normalized()

    vt = [bm.verts.new(rot_local(x, y, z)) for (x, y, z) in pts]
    vb = [bm.verts.new(rot_local(x, y, z - esp)) for (x, y, z) in pts]

    def set_uv(face, coords_loc):
        for loop, p in zip(face.loops, coords_loc):
            vp = Vector(p)
            loop[uv_layer].uv = (vp.dot(eu), vp.dot(ev))

    try:
        ft = bm.faces.new(vt)
        set_uv(ft, pts)
    except ValueError:
        pass
    try:
        fb = bm.faces.new(list(reversed(vb)))
        set_uv(fb, [(x, y, z - esp) for (x, y, z) in reversed(pts)])
    except ValueError:
        pass
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        try:
            fs = bm.faces.new([vb[i], vb[j], vt[j], vt[i]])
            p_i = pts[i]
            p_j = pts[j]
            set_uv(fs, [(p_i[0], p_i[1], p_i[2] - esp), (p_j[0], p_j[1], p_j[2] - esp), p_j, p_i])
        except ValueError:
            pass


def add_parede_arco(
    bm: bmesh.types.BMesh,
    eixo: str,  # "X" (parede normal ±X, vão ao longo de Y) ou "Y" (parede normal ±Y, vão ao longo de X)
    c_min: float, c_max: float,
    s0: float, s1: float,
    z0: float, z1: float,
    vao_s0: float, vao_s1: float,
    z_imposta: float,
    n_arc: int = 12,
):
    """Constrói uma parede com arco pleno vazado real (sem booleanos frágeis)."""
    def box_oriented(a0, a1, b0, b1, za, zb):
        if eixo == "X":
            add_box(bm, a0, a1, b0, b1, za, zb)
        else:
            add_box(bm, b0, b1, a0, a1, za, zb)

    box_oriented(c_min, c_max, s0, vao_s0, z0, z_imposta)
    box_oriented(c_min, c_max, vao_s1, s1, z0, z_imposta)
    sc = 0.5 * (vao_s0 + vao_s1)
    r = 0.5 * (vao_s1 - vao_s0)
    box_oriented(c_min, c_max, s0, vao_s0, z_imposta, z1)
    box_oriented(c_min, c_max, vao_s1, s1, z_imposta, z1)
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
    eixo: str,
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
        if eixo == "Y":
            add_box(bm_bal, pos_fixa - 0.16, pos_fixa + 0.16, tp - 0.16, tp + 0.16, z_base + 0.10, z_top - 0.08)
        else:
            add_box(bm_bal, tp - 0.16, tp + 0.16, pos_fixa - 0.16, pos_fixa + 0.16, z_base + 0.10, z_top - 0.08)
        if i < n_vaos:
            t_next = t0 + (i + 1) * dt
            n_b = max(2, int((abs(dt) - 0.36) / passo_bal))
            for k in range(1, n_b + 1):
                tb = tp + (t_next - tp) * (k / (n_b + 1))
                bx, by = (pos_fixa, tb) if eixo == "Y" else (tb, pos_fixa)
                zm = z_base + 0.14 + 0.42 * (altura - 0.28)
                add_cilindro(bm_bal, bx, by, z_base + 0.14, zm, 0.055, 0.095, segs=6)
                add_cilindro(bm_bal, bx, by, zm, z_top - 0.14, 0.095, 0.052, segs=6)


def catmull_rom_2d(pts: list[tuple[float, float]], subdiv_por_trecho: int = 5) -> list[tuple[float, float]]:
    """Interpola suavemente uma polilinha 2D via Catmull-Rom centrípeta/uniforme."""
    if len(pts) < 2:
        return list(pts)
    ext = [
        (2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]),
        *pts,
        (2 * pts[-1][0] - pts[-2][0], 2 * pts[-1][1] - pts[-2][1]),
    ]
    out: list[tuple[float, float]] = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        n_steps = subdiv_por_trecho
        for s in range(n_steps):
            t = s / n_steps
            t2 = t * t
            t3 = t2 * t
            x = 0.5 * (
                (2.0 * p1[0])
                + (-p0[0] + p2[0]) * t
                + (2.0 * p0[0] - 5.0 * p1[0] + 4.0 * p2[0] - p3[0]) * t2
                + (-p0[0] + 3.0 * p1[0] - 3.0 * p2[0] + p3[0]) * t3
            )
            y = 0.5 * (
                (2.0 * p1[1])
                + (-p0[1] + p2[1]) * t
                + (2.0 * p0[1] - 5.0 * p1[1] + 4.0 * p2[1] - p3[1]) * t2
                + (-p0[1] + 3.0 * p1[1] - 3.0 * p2[1] + p3[1]) * t3
            )
            out.append((x, y))
    out.append(pts[-1])
    return out


# ==============================================================================
# 3. TERRENO ELEVADO DA COLINA DO SÃO BENTO + VIA DOM BEDA CONTÍNUA + PÁTIO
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

    # 3.2 Colina verdejante em 2 anéis orgânicos suaves (subindo de Z_BASE até Z_PLATO = 1.05 m)
    bm_gr = obter_bm("Colina_Sao_Bento_Grama", "grama")
    r1 = r_top - 0.04
    r2 = 27.6
    r3 = 23.2
    ring0, ring1, ring2, ring3 = [], [], [], []
    for i in range(n_disc):
        a = 2.0 * math.pi * i / n_disc
        ca, sa = math.cos(a), math.sin(a)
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

    # 3.3 Pátio frontal Leste de terra clara batida (ref-1.jpg)
    bm_terra = obter_bm("Patio_Chegada_Terra_Clara", "terra")
    pts_patio_raw = [
        (6.0, -14.8), (11.5, -14.0), (16.4, -10.5), (19.6, -4.0),
        (20.6, 3.2), (19.6, 12.6), (14.4, 18.8), (6.0, 19.6),
    ]
    pts_patio = garantir_ccw(pts_patio_raw)
    vs_p0 = [bm_terra.verts.new(rot_local(x, y, Z_PLATO - 0.08)) for (x, y) in pts_patio]
    vs_p1 = [bm_terra.verts.new(rot_local(x, y, Z_PLATO + 0.04)) for (x, y) in pts_patio]
    bm_terra.faces.new(vs_p1)
    for i in range(len(pts_patio)):
        j = (i + 1) % len(pts_patio)
        bm_terra.faces.new([vs_p0[i], vs_p0[j], vs_p1[j], vs_p1[i]])

    # 3.4 Via Dom Beda Pereira de Holanda (way/771791791): faixa curva CONTÍNUA de malha única conectada!
    # Vértices compartilhados entre quads consecutivos -> ZERO fendas, ZERO degraus, ZERO z-fighting!
    bm_via = obter_bm("Via_Dom_Beda_Acesso", "via")
    bm_guia = obter_bm("Via_Dom_Beda_Guias", "pedra")
    uv_via = bm_via.loops.layers.uv.verify()

    controle_xy = [
        (16.6, -27.4),
        (18.7, -23.4),
        (20.2, -18.8),
        (20.9, -13.8),
        (20.5, -8.4),
        (19.0, -3.0),
        (16.4, 2.2),
    ]
    trilha = catmull_rom_2d(controle_xy, subdiv_por_trecho=5)
    r_lim = RAIO_DISCO - 0.28

    # Gerar perfis transversais contínuos (borda esquerda e direita com vértices compartilhados)
    top_l, top_r, bot_l, bot_r = [], [], [], []
    dist_acum = 0.0
    dists = [0.0]
    for i in range(1, len(trilha)):
        dist_acum += math.hypot(trilha[i][0] - trilha[i - 1][0], trilha[i][1] - trilha[i - 1][1])
        dists.append(dist_acum)
    comp_total = max(dist_acum, 1e-4)

    n_pts = len(trilha)
    # Listas de coordenadas para construir também as guias laterais contínuas
    pts_esq_xyz: list[tuple[float, float, float]] = []
    pts_dir_xyz: list[tuple[float, float, float]] = []

    for i, (px, py) in enumerate(trilha):
        if i == 0:
            tx, ty = trilha[1][0] - px, trilha[1][1] - py
        elif i == n_pts - 1:
            tx, ty = px - trilha[-2][0], py - trilha[-2][1]
        else:
            tx, ty = trilha[i + 1][0] - trilha[i - 1][0], trilha[i + 1][1] - trilha[i - 1][1]
        ln = max(math.hypot(tx, ty), 1e-6)
        tx, ty = tx / ln, ty / ln
        # Normal apontando para a esquerda (lado interno Oeste da curva)
        nx, ny = -ty, tx

        frac = dists[i] / comp_total
        # Largura suave de 2.45 m (meia-largura) na subida alargando em leque suave para 3.25 m no pátio
        meia_larg = 2.45 + 0.80 * (frac ** 3)

        lx, ly = px + nx * meia_larg, py + ny * meia_larg
        rx, ry = px - nx * meia_larg, py - ny * meia_larg

        # Recorte limpo ao arco do disco (mantendo raio <= r_lim sem gerar sobreposição)
        for is_right in (False, True):
            qx, qy = (rx, ry) if is_right else (lx, ly)
            rr = math.hypot(qx, qy)
            if rr > r_lim:
                f = r_lim / rr
                qx, qy = qx * f, qy * f
            if is_right:
                rx, ry = qx, qy
            else:
                lx, ly = qx, qy

        # Altura acompanhando suavemente a colina (com abaulamento transversal sutil +0.025 m no eixo
        # e transição limpa para o nível do pátio Z_PLATO + 0.055 no trecho final)
        zl = z_colina_exata(lx, ly)
        zr = z_colina_exata(rx, ry)
        zc = z_colina_exata(px, py)
        # Nivelamento transversal suave para evitar inclinação excessiva na encosta
        z_media = 0.5 * (zl + zr)
        z_base_l = 0.65 * max(zl, z_media) + 0.35 * zc
        z_base_r = 0.65 * max(zr, z_media) + 0.35 * zc

        # Offset sobre o solo: +0.07 na encosta, +0.058 no pátio (acima do pátio em +0.04, sem z-fighting)
        # e rampa suave de encaixe nos 2 últimos passos para entrar limpo no pátio
        off = 0.072 * (1.0 - frac) + 0.058 * frac
        if i == n_pts - 1:
            off = 0.044  # funde-se quase rente ao pátio sem degrau duro

        zl_top = z_base_l + off
        zr_top = z_base_r + off
        pts_esq_xyz.append((lx, ly, zl_top))
        pts_dir_xyz.append((rx, ry, zr_top))

        top_l.append(bm_via.verts.new((lx, ly, zl_top)))
        top_r.append(bm_via.verts.new((rx, ry, zr_top)))
        bot_l.append(bm_via.verts.new((lx, ly, min(zl, zl_top) - 0.22)))
        bot_r.append(bm_via.verts.new((rx, ry, min(zr, zr_top) - 0.22)))

    # Conectar faixa contínua de quads (topo + saias laterais esquerda/direita + tampas)
    for i in range(n_pts - 1):
        d0, d1 = dists[i], dists[i + 1]
        # Verificar sentido anti-horário (+Z) do quad da pista
        p_a = (top_l[i].co.x, top_l[i].co.y)
        p_b = (top_r[i].co.x, top_r[i].co.y)
        p_c = (top_r[i + 1].co.x, top_r[i + 1].co.y)
        p_d = (top_l[i + 1].co.x, top_l[i + 1].co.y)
        if poly_area2([p_a, p_b, p_c, p_d]) > 0:
            ft = bm_via.faces.new([top_l[i], top_r[i], top_r[i + 1], top_l[i + 1]])
            uvs = [(0.0, d0), (5.0, d0), (5.0, d1), (0.0, d1)]
        else:
            ft = bm_via.faces.new([top_r[i], top_l[i], top_l[i + 1], top_r[i + 1]])
            uvs = [(5.0, d0), (0.0, d0), (0.0, d1), (5.0, d1)]
        for loop, uv in zip(ft.loops, uvs):
            loop[uv_via].uv = uv

        # Saia esquerda (normal para fora = lado esquerdo)
        try:
            bm_via.faces.new([bot_l[i], top_l[i], top_l[i + 1], bot_l[i + 1]])
        except ValueError:
            pass
        # Saia direita (normal para fora = lado direito)
        try:
            bm_via.faces.new([top_r[i], bot_r[i], bot_r[i + 1], top_r[i + 1]])
        except ValueError:
            pass

    # Tampas das pontas da pista
    try:
        bm_via.faces.new([bot_r[0], top_r[0], top_l[0], bot_l[0]])
        bm_via.faces.new([bot_l[-1], top_l[-1], top_r[-1], bot_r[-1]])
    except ValueError:
        pass

    # Guias / meios-fios contínuos discretos acompanhando a subida da Via Dom Beda (até entrar no pátio)
    n_guia = int(n_pts * 0.78)
    for lado_pts, sinal in ((pts_esq_xyz[:n_guia], 1.0), (pts_dir_xyz[:n_guia], -1.0)):
        g_in_t, g_out_t, g_in_b, g_out_b = [], [], [], []
        for i, (gx, gy, gz) in enumerate(lado_pts):
            if i == 0:
                tx, ty = lado_pts[1][0] - gx, lado_pts[1][1] - gy
            elif i == len(lado_pts) - 1:
                tx, ty = gx - lado_pts[-2][0], gy - lado_pts[-2][1]
            else:
                tx, ty = lado_pts[i + 1][0] - lado_pts[i - 1][0], lado_pts[i + 1][1] - lado_pts[i - 1][1]
            ln = max(math.hypot(tx, ty), 1e-6)
            nx, ny = (-ty / ln) * sinal, (tx / ln) * sinal
            ox, oy = gx + nx * 0.24, gy + ny * 0.24
            rr = math.hypot(ox, oy)
            if rr > r_lim:
                f = r_lim / rr
                ox, oy = ox * f, oy * f
            g_in_t.append(bm_guia.verts.new((gx, gy, gz + 0.05)))
            g_out_t.append(bm_guia.verts.new((ox, oy, gz + 0.05)))
            g_in_b.append(bm_guia.verts.new((gx, gy, gz - 0.16)))
            g_out_b.append(bm_guia.verts.new((ox, oy, gz - 0.16)))
        for i in range(len(lado_pts) - 1):
            quad = [g_in_t[i], g_out_t[i], g_out_t[i + 1], g_in_t[i + 1]]
            if poly_area2([(v.co.x, v.co.y) for v in quad]) < 0:
                quad.reverse()
            try:
                bm_guia.faces.new(quad)
                bm_guia.faces.new([g_out_b[i], g_out_t[i], g_out_t[i + 1], g_out_b[i + 1]])
                bm_guia.faces.new([g_in_t[i], g_in_b[i], g_in_b[i + 1], g_in_t[i + 1]])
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

    # 4.1 TORRE SINEIRA QUADRADA (x ∈ [2.2, 5.8], y ∈ [3.2, 6.8], altura até 15.85 + pirâmide 18.65 + cruz 21.85)
    tx0, tx1 = 2.2, 5.8
    ty0, ty1 = 3.2, 6.8
    z_camp = 13.05
    z_beir = 15.85

    add_box(bm_cr, tx0, tx1, ty0, ty1, Z_PLATO, z_beir, chanfro=0.05)

    for sx in (tx0, tx1):
        for sy in (ty0, ty1):
            add_box(bm_tp, sx - 0.16, sx + 0.16, sy - 0.16, sy + 0.16, Z_PLATO, z_beir + 0.08)

    for zc in (5.35, 9.25, z_camp, z_beir - 0.12):
        add_box(bm_tp, tx0 - 0.14, tx1 + 0.14, ty0 - 0.14, ty1 + 0.14, zc - 0.14, zc + 0.14)

    # DOIS PAINÉIS VERTICAIS SOBREPOSTOS DE COBOGÓS VAZADOS NA FACE LESTE (x = tx1)
    for (zb, zt, n_lin) in ((5.75, 8.95, 7), (9.65, 12.65, 9)):
        y_a, y_b = ty0 + 0.56, ty1 - 0.56
        add_box(bm_tp, tx1 - 0.04, tx1 + 0.16, y_a - 0.14, y_a, zb - 0.14, zt + 0.14)
        add_box(bm_tp, tx1 - 0.04, tx1 + 0.16, y_b, y_b + 0.14, zb - 0.14, zt + 0.14)
        add_box(bm_tp, tx1 - 0.04, tx1 + 0.16, y_a - 0.14, y_b + 0.14, zb - 0.14, zb)
        add_box(bm_tp, tx1 - 0.04, tx1 + 0.16, y_a - 0.14, y_b + 0.14, zt, zt + 0.14)
        add_box(bm_som, tx1 - 0.02, tx1 + 0.04, y_a, y_b, zb, zt)
        n_col = 4
        for ic in range(n_col + 1):
            yy = y_a + (y_b - y_a) * (ic / n_col)
            add_box(bm_cob, tx1 + 0.04, tx1 + 0.18, yy - 0.052, yy + 0.052, zb, zt)
        for il in range(n_lin + 1):
            zz = zb + (zt - zb) * (il / n_lin)
            add_box(bm_cob, tx1 + 0.04, tx1 + 0.18, y_a, y_b, zz - 0.050, zz + 0.050)

    # ÓCULOS CIRCULARES DO CAMPANÁRIO (z_c = 14.55) NAS 4 FACES DA TORRE
    z_oc = 14.55
    xc_t, yc_t = 0.5 * (tx0 + tx1), 0.5 * (ty0 + ty1)
    for sx in (tx1, tx0):
        s_dir = 1.0 if sx == tx1 else -1.0
        add_cilindro_eixo(bm_tp, (sx - 0.06 * s_dir, yc_t, z_oc), (sx + 0.14 * s_dir, yc_t, z_oc), 0.72, segs=16)
        add_cilindro_eixo(bm_som, (sx - 0.02 * s_dir, yc_t, z_oc), (sx + 0.18 * s_dir, yc_t, z_oc), 0.54, segs=16)
    for sy in (ty1, ty0):
        s_dir = 1.0 if sy == ty1 else -1.0
        add_cilindro_eixo(bm_tp, (xc_t, sy - 0.06 * s_dir, z_oc), (xc_t, sy + 0.14 * s_dir, z_oc), 0.72, segs=16)
        add_cilindro_eixo(bm_som, (xc_t, sy - 0.02 * s_dir, z_oc), (xc_t, sy + 0.18 * s_dir, z_oc), 0.54, segs=16)

    # COBERTURA PIRAMIDAL CLARA DA TORRE COM ARESTAS CINZA-TAUPE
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

    for (bx, by) in ((tx0 - 0.08, ty0 - 0.08), (tx1 + 0.08, ty0 - 0.08), (tx1 + 0.08, ty1 + 0.08), (tx0 - 0.08, ty1 + 0.08)):
        add_cilindro_eixo(bm_tp, (bx, by, z_beir), (xc_t, yc_t, 18.65), 0.075, segs=6)

    # CRUZ METÁLICA FINA NO ÁPICE DA TORRE
    add_cilindro_eixo(bm_met, (xc_t, yc_t, 18.55), (xc_t, yc_t, 21.85), 0.075, segs=8)
    add_cilindro_eixo(bm_met, (xc_t, yc_t - 0.88, 20.85), (xc_t, yc_t + 0.88, 20.85), 0.068, segs=8)

    # 4.2 PÓRTICO DE ENTRADA EM ARCOS PLENOS NA BASE DA TORRE
    px0, px1 = 5.75, 9.05
    py0, py1 = 3.10, 6.90
    zp_top = 5.85
    add_box(bm_ped, px0 - 0.2, px1 + 0.2, py0 - 0.2, py1 + 0.2, Z_PLATO - 0.05, Z_PLATO + 0.42)
    for idg in range(3):
        zd = Z_PLATO + 0.42 - idg * 0.13
        add_box(bm_ped, px1 + 0.15 + idg * 0.34, px1 + 0.52 + idg * 0.34, py0 + 0.1, py1 - 0.1, Z_PLATO - 0.05, zd)

    add_parede_arco(bm_cr, "X", px1 - 0.34, px1, py0, py1, Z_PLATO + 0.40, zp_top, py0 + 0.72, py1 - 0.72, 3.45, n_arc=12)
    add_parede_arco(bm_cr, "Y", py1 - 0.34, py1, px0, px1, Z_PLATO + 0.40, zp_top, px0 + 0.65, px1 - 0.65, 3.35, n_arc=10)
    add_parede_arco(bm_cr, "Y", py0, py0 + 0.34, px0, px1, Z_PLATO + 0.40, zp_top, px0 + 0.65, px1 - 0.65, 3.35, n_arc=10)
    add_box(bm_cr, px0, px1, py0, py1, zp_top - 0.35, zp_top)
    add_box(bm_tp, px0 - 0.08, px1 + 0.08, py0 - 0.08, py1 + 0.08, zp_top - 0.06, zp_top + 0.10)

    add_box(bm_som, tx1 - 0.08, tx1 + 0.12, py0 + 0.55, py1 - 0.55, Z_PLATO + 0.40, 4.40)
    add_box(bm_mad, tx1 + 0.05, tx1 + 0.24, py0 + 0.85, py1 - 0.85, Z_PLATO + 0.40, 3.85, chanfro=0.03)

    add_cilindro_eixo(bm_tp, (px1 - 0.04, yc_t, 5.18), (px1 + 0.10, yc_t, 5.18), 0.42, segs=14)
    add_cilindro_eixo(bm_som, (px1 - 0.02, yc_t, 5.18), (px1 + 0.13, yc_t, 5.18), 0.28, segs=14)
    add_cilindro_eixo(bm_tp, (0.5 * (px0 + px1), py1 - 0.04, 5.18), (0.5 * (px0 + px1), py1 + 0.10, 5.18), 0.42, segs=14)
    add_cilindro_eixo(bm_som, (0.5 * (px0 + px1), py1 - 0.02, 5.18), (0.5 * (px0 + px1), py1 + 0.13, 5.18), 0.28, segs=14)


# ==============================================================================
# 5. ALAS MONÁSTICAS, COBERTURA DETALHADA, VARANDAS E CLAUSTRO COMPLETO
# ==============================================================================

def add_janela_moldurada_x(bm_tp, bm_jan, x_face: float, dir_out: float, yc: float, z0: float, z1: float, meia_larg: float = 0.55):
    """Janela quadrada com moldura perimetral cinza-taupe, peitoril e travessa central."""
    xa = x_face - 0.04 * dir_out
    xb = x_face + 0.11 * dir_out
    # 4 barras perimetrais + peitoril ligeiramente mais saliente
    add_box(bm_tp, xa, xb, yc - meia_larg - 0.12, yc - meia_larg, z0 - 0.12, z1 + 0.12)
    add_box(bm_tp, xa, xb, yc + meia_larg, yc + meia_larg + 0.12, z0 - 0.12, z1 + 0.12)
    add_box(bm_tp, xa, xb, yc - meia_larg - 0.12, yc + meia_larg + 0.12, z1, z1 + 0.12)
    add_box(bm_tp, xa, x_face + 0.15 * dir_out, yc - meia_larg - 0.14, yc + meia_larg + 0.14, z0 - 0.13, z0)
    # Vidro/esquadria escura recuada dentro da moldura
    add_box(bm_jan, x_face - 0.06 * dir_out, x_face + 0.05 * dir_out, yc - meia_larg, yc + meia_larg, z0, z1)


def add_janela_moldurada_y(bm_tp, bm_jan, y_face: float, dir_out: float, xc: float, z0: float, z1: float, meia_larg: float = 0.55):
    """Janela quadrada com moldura perimetral cinza-taupe e peitoril em parede normal ±Y."""
    ya = y_face - 0.04 * dir_out
    yb = y_face + 0.11 * dir_out
    add_box(bm_tp, xc - meia_larg - 0.12, xc - meia_larg, ya, yb, z0 - 0.12, z1 + 0.12)
    add_box(bm_tp, xc + meia_larg, xc + meia_larg + 0.12, ya, yb, z0 - 0.12, z1 + 0.12)
    add_box(bm_tp, xc - meia_larg - 0.12, xc + meia_larg + 0.12, ya, yb, z1, z1 + 0.12)
    add_box(bm_tp, xc - meia_larg - 0.14, xc + meia_larg + 0.14, ya, y_face + 0.15 * dir_out, z0 - 0.13, z0)
    add_box(bm_jan, xc - meia_larg, xc + meia_larg, y_face - 0.06 * dir_out, y_face + 0.05 * dir_out, z0, z1)


def add_claraboia(bm_cr, bm_rufo, bm_jan, x0: float, x1: float, y0: float, y1: float, z_laje: float):
    """Claraboia zenital baixa de duas águas contida sob a linha da platibanda (não altera a silhueta frontal)."""
    z_m = z_laje + 0.15
    z_cum = z_m + 0.27
    yc = 0.5 * (y0 + y1)
    # Base em mureta impermeabilizada + rufo
    add_box(bm_cr, x0, x1, y0, y1, z_laje - 0.04, z_m)
    add_box(bm_rufo, x0 - 0.08, x1 + 0.08, y0 - 0.08, y1 + 0.08, z_m - 0.04, z_m + 0.05)
    # Duas águas de vidro escuro
    add_prism_yz(bm_jan, [(y0 + 0.05, z_m + 0.03), (y1 - 0.05, z_m + 0.03), (yc, z_cum)], x0 + 0.08, x1 - 0.08)
    # Cumeeira e 4 montantes metálicos dando ritmo
    add_box(bm_rufo, x0 + 0.04, x1 - 0.04, yc - 0.06, yc + 0.06, z_cum - 0.03, z_cum + 0.05)
    for k in range(4):
        xm = x0 + 0.10 + k * ((x1 - x0 - 0.20) / 3.0)
        add_prism_yz(bm_rufo, [(y0 + 0.02, z_m + 0.03), (y1 - 0.02, z_m + 0.03), (yc, z_cum + 0.03)], xm - 0.045, xm + 0.045)


def construir_alas_e_claustro():
    bm_cr = obter_bm("Alas_Monasticas_Creme", "creme")
    bm_cl = obter_bm("Varandas_Colunas_e_Balaustres", "creme_claro")
    bm_tp = obter_bm("Alas_Pilastras_e_Frisos_Taupe", "taupe")
    bm_tpe = obter_bm("Alas_Molduras_Escuras", "taupe_esc")
    bm_laje = obter_bm("Cobertura_Laje_Impermeabilizada", "laje_cob")
    bm_rufo = obter_bm("Cobertura_Rufos_e_Tecnicos", "rufo_met")
    bm_jan = obter_bm("Alas_Janelas_Verde_Escuro", "janela")
    bm_som = obter_bm("Varandas_Fundo_Sombra", "sombra")
    bm_pbr = obter_bm("Varanda_Portas_Brancas", "porta_branca")
    bm_tel = obter_bm("Claustro_Telhados_Ceramica", "telha")
    bm_cum = obter_bm("Claustro_Telhados_Cumeeiras", "cumeeira")
    bm_jrd = obter_bm("Claustro_Jardim_Interno", "grama_clara")
    bm_ped = obter_bm("Claustro_Caminhos_Pedra", "pedra")
    bm_met = obter_bm("Torre_Cruz_e_Catavento_Metal", "metal")

    # --------------------------------------------------------------------------
    # 5.1 ALA NORTE — À DIREITA DA TORRE EM ref-1.jpg (2 pavimentos altos + varanda)
    # x ∈ [-12.6, +4.4], y ∈ [6.8, +18.2], laje em 9.65, platibanda real até 10.22
    # --------------------------------------------------------------------------
    nx0, nx1 = -12.6, 4.4
    ny0, ny1 = 6.8, 18.2
    zn_laje = 9.65
    zn_top = 10.20
    esp_plat = 0.36

    # Volume principal até a cota da laje rebaixada
    add_box(bm_cr, nx0, nx1, ny0, ny1, Z_PLATO, zn_laje, chanfro=0.04)
    # Laje impermeabilizada rebaixada (material dedicado com textura procedural em canvas!)
    add_box(bm_laje, nx0 + esp_plat - 0.04, nx1 - esp_plat + 0.04, ny0 + esp_plat - 0.04, ny1 - esp_plat + 0.04, zn_laje - 0.10, zn_laje + 0.04)

    # Platibanda real de 4 lados envolvendo o poço da cobertura (sombra arquitetônica autêntica!)
    add_box(bm_cr, nx0, nx1, ny1 - esp_plat, ny1, zn_laje - 0.04, zn_top)
    add_box(bm_cr, nx0, nx1, ny0, ny0 + esp_plat, zn_laje - 0.04, zn_top)
    add_box(bm_cr, nx0, nx0 + esp_plat, ny0, ny1, zn_laje - 0.04, zn_top)
    add_box(bm_cr, nx1 - esp_plat, nx1, ny0, ny1, zn_laje - 0.04, zn_top)

    # Cornija/faixa cinza-taupe externa + rufo metálico/pingadeira coroando a platibanda
    add_box(bm_tp, nx0 - 0.12, nx1 + 0.12, ny1 - 0.06, ny1 + 0.12, zn_top - 0.36, zn_top + 0.04)
    add_box(bm_tp, nx0 - 0.12, nx1 + 0.12, ny0 - 0.12, ny0 + 0.06, zn_top - 0.36, zn_top + 0.04)
    add_box(bm_tp, nx0 - 0.12, nx0 + 0.06, ny0 - 0.12, ny1 + 0.12, zn_top - 0.36, zn_top + 0.04)
    add_box(bm_tp, nx1 - 0.06, nx1 + 0.12, ny0 - 0.12, ny1 + 0.12, zn_top - 0.36, zn_top + 0.04)
    # Rufos perimetrais sobre o topo da platibanda
    add_box(bm_rufo, nx0 - 0.14, nx1 + 0.14, ny1 - esp_plat - 0.06, ny1 + 0.14, zn_top + 0.02, zn_top + 0.14)
    add_box(bm_rufo, nx0 - 0.14, nx1 + 0.14, ny0 - 0.14, ny0 + esp_plat + 0.06, zn_top + 0.02, zn_top + 0.14)
    add_box(bm_rufo, nx0 - 0.14, nx0 + esp_plat + 0.06, ny0 - 0.14, ny1 + 0.14, zn_top + 0.02, zn_top + 0.14)
    add_box(bm_rufo, nx1 - esp_plat - 0.06, nx1 + 0.14, ny0 - 0.14, ny1 + 0.14, zn_top + 0.02, zn_top + 0.14)

    # Detalhes na cobertura rebaixada da Ala Norte:
    # Muretas divisórias de caimento/drenagem + calhas + 2 claraboias zenitais + exaustores discretos
    for x_j in (-6.8, -1.2):
        add_box(bm_tp, x_j - 0.12, x_j + 0.12, ny0 + esp_plat, ny1 - esp_plat, zn_laje, zn_laje + 0.16)
    add_claraboia(bm_cr, bm_rufo, bm_jan, -10.8, -7.6, 10.6, 14.4, zn_laje)
    add_claraboia(bm_cr, bm_rufo, bm_jan, -5.6, -2.2, 10.6, 14.4, zn_laje)
    # 2 pequenos respiros/exaustores técnicos discretos perto da borda Leste/Norte da laje
    for (rx, ry) in ((1.0, 15.6), (1.0, 12.6), (-10.8, 16.0)):
        add_box(bm_rufo, rx - 0.42, rx + 0.42, ry - 0.42, ry + 0.42, zn_laje, zn_laje + 0.36, chanfro=0.03)
        add_box(bm_tpe, rx - 0.48, rx + 0.48, ry - 0.48, ry + 0.48, zn_laje + 0.34, zn_laje + 0.44)

    # Pilastras de canto cinza-taupe da Ala Norte
    for sx in (nx0, nx1):
        for sy in (ny0, ny1):
            add_box(bm_tp, sx - 0.16, sx + 0.16, sy - 0.16, sy + 0.16, Z_PLATO, zn_top + 0.04)

    # Fachada frontal Leste (x = nx1) da Ala Norte: 4 eixos verticais de janelas (ref-1.jpg)
    eixos_y_norte = [8.2, 10.8, 13.8, 16.4]
    for ye in eixos_y_norte:
        add_box(bm_tp, nx1 - 0.04, nx1 + 0.12, ye - 0.78, ye - 0.62, 4.45, 9.15)
        add_box(bm_tp, nx1 - 0.04, nx1 + 0.12, ye + 0.62, ye + 0.78, 4.45, 9.15)
        add_box(bm_tp, nx1 - 0.04, nx1 + 0.12, ye - 0.78, ye + 0.78, 8.95, 9.15)
        add_box(bm_tp, nx1 - 0.04, nx1 + 0.12, ye - 0.78, ye + 0.78, 6.80, 7.00)
        add_box(bm_jan, nx1 - 0.06, nx1 + 0.07, ye - 0.62, ye + 0.62, 7.00, 8.95)
        add_box(bm_jan, nx1 - 0.06, nx1 + 0.07, ye - 0.62, ye + 0.62, 4.65, 6.45)
        add_box(bm_som, nx1 - 0.08, nx1 + 0.06, ye - 0.65, ye + 0.65, Z_PLATO, 3.85)

    # Fachada lateral Norte (y = ny1, comprida em ref-1.jpg): 7 colunas de janelas ritmadas
    for i in range(7):
        xe = -11.0 + i * 2.28
        add_box(bm_tp, xe - 0.62, xe - 0.48, ny1 - 0.04, ny1 + 0.12, 2.2, 9.10)
        add_box(bm_tp, xe + 0.48, xe + 0.62, ny1 - 0.04, ny1 + 0.12, 2.2, 9.10)
        add_box(bm_tp, xe - 0.62, xe + 0.62, ny1 - 0.04, ny1 + 0.12, 8.92, 9.10)
        add_box(bm_tp, xe - 0.62, xe + 0.62, ny1 - 0.04, ny1 + 0.12, 5.55, 5.72)
        add_box(bm_jan, xe - 0.48, xe + 0.48, ny1 - 0.06, ny1 + 0.07, 6.85, 8.90)
        add_box(bm_jan, xe - 0.48, xe + 0.48, ny1 - 0.06, ny1 + 0.07, 2.55, 4.55)

    # Fachada traseira Oeste (x = nx0) da Ala Norte: janelas com MOLDURAS cinza-taupe!
    for ye in (8.8, 11.4, 14.0, 16.4):
        add_janela_moldurada_x(bm_tp, bm_jan, nx0, -1.0, ye, 6.85, 8.75, meia_larg=0.52)
        add_janela_moldurada_x(bm_tp, bm_jan, nx0, -1.0, ye, 2.65, 4.55, meia_larg=0.52)

    # VARANDA COLUNADA TÉRREA DA ALA NORTE
    vx_n = 7.45
    add_box(bm_ped, nx1, vx_n + 0.15, ny0, ny1, Z_PLATO - 0.04, Z_PLATO + 0.18)
    add_box(bm_tp, nx1, vx_n + 0.18, ny0, ny1 + 0.14, 4.18, 4.56)
    # Piso claro impermeabilizado sobre a laje da varanda Norte
    add_box(bm_laje, nx1 + 0.04, vx_n - 0.04, ny0 + 0.04, ny1 - 0.04, 4.54, 4.60)
    for yc in (8.6, 12.2, 15.2, 17.85):
        add_cilindro(bm_cl, vx_n - 0.12, yc, Z_PLATO + 0.16, 4.22, 0.22, 0.20, segs=10)
    add_balaustrada(bm_cl, bm_tp, "Y", vx_n, ny0 + 0.15, ny1 - 0.10, 4.56, altura=0.96, passo_pilar=3.6, passo_bal=0.45)
    add_balaustrada(bm_cl, bm_tp, "X", ny1 - 0.08, nx1 + 0.15, vx_n, 4.56, altura=0.96, passo_pilar=2.8, passo_bal=0.45)

    # --------------------------------------------------------------------------
    # 5.2 BLOCO CENTRAL DE 3 PAVIMENTOS ATRÁS/À ESQUERDA DA TORRE (way/1097099183)
    # x ∈ [-7.4, +2.6], y ∈ [-2.8, +6.8], laje em 11.95, platibanda real até 12.48
    # --------------------------------------------------------------------------
    bx0, bx1 = -7.4, 2.6
    by0, by1 = -2.8, 6.8
    zb_laje = 11.95
    zb_top = 12.48

    add_box(bm_cr, bx0, bx1, by0, by1, Z_PLATO, zb_laje, chanfro=0.04)
    add_box(bm_laje, bx0 + esp_plat - 0.04, bx1 - esp_plat + 0.04, by0 + esp_plat - 0.04, by1 - esp_plat + 0.04, zb_laje - 0.10, zb_laje + 0.04)

    # Platibanda real de 4 lados no Bloco de 3 pavimentos
    add_box(bm_cr, bx0, bx1, by1 - esp_plat, by1, zb_laje - 0.04, zb_top)
    add_box(bm_cr, bx0, bx1, by0, by0 + esp_plat, zb_laje - 0.04, zb_top)
    add_box(bm_cr, bx0, bx0 + esp_plat, by0, by1, zb_laje - 0.04, zb_top)
    add_box(bm_cr, bx1 - esp_plat, bx1, by0, by1, zb_laje - 0.04, zb_top)

    # Frisos cinza-taupe + rufos metálicos na platibanda do bloco de 3 pavimentos
    add_box(bm_tp, bx0 - 0.12, bx1 + 0.12, by1 - 0.06, by1 + 0.12, zb_top - 0.34, zb_top + 0.04)
    add_box(bm_tp, bx0 - 0.12, bx1 + 0.12, by0 - 0.12, by0 + 0.06, zb_top - 0.34, zb_top + 0.04)
    add_box(bm_tp, bx0 - 0.12, bx0 + 0.06, by0 - 0.12, by1 + 0.12, zb_top - 0.34, zb_top + 0.04)
    add_box(bm_tp, bx1 - 0.06, bx1 + 0.12, by0 - 0.12, by1 + 0.12, zb_top - 0.34, zb_top + 0.04)
    add_box(bm_rufo, bx0 - 0.14, bx1 + 0.14, by1 - esp_plat - 0.06, by1 + 0.14, zb_top + 0.02, zb_top + 0.13)
    add_box(bm_rufo, bx0 - 0.14, bx1 + 0.14, by0 - 0.14, by0 + esp_plat + 0.06, zb_top + 0.02, zb_top + 0.13)
    add_box(bm_rufo, bx0 - 0.14, bx0 + esp_plat + 0.06, by0 - 0.14, by1 + 0.14, zb_top + 0.02, zb_top + 0.13)
    add_box(bm_rufo, bx1 - esp_plat - 0.06, bx1 + 0.14, by0 - 0.14, by1 + 0.14, zb_top + 0.02, zb_top + 0.13)

    # Pilastras de canto cinza-taupe + cinta horizontal discreta no Bloco de 3 pavimentos
    for sx in (bx0, bx1):
        for sy in (by0, by1):
            add_box(bm_tp, sx - 0.15, sx + 0.15, sy - 0.15, sy + 0.15, Z_PLATO, zb_top + 0.04)

    # Janelas na face frontal Leste (x = bx1, à esquerda da torre em ref-1.jpg)
    for ye in (-1.4, 1.3):
        for z_niv in (6.2, 8.6, 10.65):
            h_j = 1.45 if z_niv < 10.0 else 1.18
            add_janela_moldurada_x(bm_tp, bm_jan, bx1, 1.0, ye, z_niv, z_niv + h_j, meia_larg=0.60)

    # Janelas com MOLDURAS CINZA-TAUPE nas faces Sul (y = by0) e Oeste (x = bx0) do bloco de 3 pavimentos!
    for xe in (-5.6, -3.0, -0.4):
        for z_niv in (6.2, 8.6, 10.55):
            add_janela_moldurada_y(bm_tp, bm_jan, by0, -1.0, xe, z_niv, z_niv + 1.32, meia_larg=0.52)
    for ye in (-1.2, 1.4, 4.2):
        for z_niv in (6.2, 8.6, 10.55):
            add_janela_moldurada_x(bm_tp, bm_jan, bx0, -1.0, ye, z_niv, z_niv + 1.32, meia_larg=0.52)

    # Detalhes na cobertura do bloco de 3 pavimentos:
    # 1) Casa de máquinas / caixa d'água atrás da torre (visível em ref-1.jpg, com pequeno telhado inclinado!)
    cm_x0, cm_x1 = -2.6, 2.2
    cm_y0, cm_y1 = 3.0, 6.7
    z_cm = zb_laje + 2.05
    add_box(bm_cr, cm_x0, cm_x1, cm_y0, cm_y1, zb_laje, z_cm, chanfro=0.03)
    add_box(bm_tp, cm_x0 - 0.08, cm_x1 + 0.08, cm_y0 - 0.08, cm_y1 + 0.08, z_cm - 0.14, z_cm + 0.04)
    # Pequeno telhado escuro/cerâmico inclinado 1 água sobre a casa de máquinas (como em ref-1.jpg!)
    add_placa_telhado(
        bm_tel,
        [
            (cm_x0 - 0.22, cm_y0 - 0.22, z_cm + 0.02),
            (cm_x1 + 0.22, cm_y0 - 0.22, z_cm + 0.02),
            (cm_x1 + 0.22, cm_y1 + 0.20, z_cm + 0.58),
            (cm_x0 - 0.22, cm_y1 + 0.20, z_cm + 0.58),
        ],
        0.14,
        (1.0, 0.0, 0.0),
        (0.0, -1.0, 0.0),
    )
    # Portinhola de acesso à cobertura na face Sul da casa de máquinas
    add_box(bm_tpe, -1.1, -0.2, cm_y0 - 0.08, cm_y0 + 0.04, zb_laje + 0.04, zb_laje + 1.65)
    # 2) Claraboia zenital e reservatório/equipamento técnico recuado no bloco 3 pavimentos
    add_claraboia(bm_cr, bm_rufo, bm_jan, -6.2, -3.2, -1.4, 1.4, zb_laje)
    # 2 caixas/tanques técnicos cinza-claros sobre mureta baixa no canto NW do bloco 3 pavimentos
    add_box(bm_tp, -6.4, -3.5, 2.8, 5.6, zb_laje, zb_laje + 0.26)
    add_cilindro(bm_rufo, -5.6, 4.2, zb_laje + 0.24, zb_laje + 1.22, 0.68, 0.66, segs=12)
    add_cilindro(bm_rufo, -4.2, 4.2, zb_laje + 0.24, zb_laje + 1.22, 0.68, 0.66, segs=12)
    # Divisor de caimento na laje do bloco 3 pav.
    add_box(bm_tp, -2.85, -2.65, by0 + esp_plat, cm_y0, zb_laje, zb_laje + 0.14)

    # --------------------------------------------------------------------------
    # 5.3 LONGA VARANDA COLUNADA SUL COM BALAUSTRADA CONTÍNUA (ref-1.jpg à esquerda)
    # x ∈ [2.4, 6.25], y ∈ [-15.8, +3.2], z = Z_PLATO .. 4.56 + balaustrada até 5.52
    # --------------------------------------------------------------------------
    vx_s = 6.25
    ys0, ys1 = -15.8, 3.2
    add_box(bm_ped, 2.4, vx_s + 0.15, ys0, ys1, Z_PLATO - 0.04, Z_PLATO + 0.18)
    add_box(bm_tp, 2.4, vx_s + 0.18, ys0 - 0.14, ys1, 4.18, 4.56)
    # Piso claro impermeabilizado sobre a laje da longa varanda Sul (com textura em canvas!)
    add_box(bm_laje, 2.52, vx_s - 0.06, ys0 + 0.06, ys1 - 0.06, 4.54, 4.60)
    # Parede recuada sob a varanda Sul com portas brancas quadriculadas (ref-1.jpg)
    add_box(bm_cr, 1.8, 2.6, ys0, ys1, Z_PLATO, 4.30)
    for yp in (-13.5, -10.2, -6.9, -3.6, -0.3):
        add_box(bm_pbr, 2.55, 2.72, yp - 0.85, yp + 0.85, Z_PLATO + 0.18, 3.45)
        add_box(bm_jan, 2.66, 2.75, yp - 0.68, yp + 0.68, Z_PLATO + 0.35, 3.25)
        add_box(bm_pbr, 2.72, 2.78, yp - 0.05, yp + 0.05, Z_PLATO + 0.35, 3.25)
        add_box(bm_pbr, 2.72, 2.78, yp - 0.68, yp + 0.68, 1.95, 2.05)

    # 7 colunas cilíndricas claras ao longo da longa varanda Sul
    for i in range(7):
        yc = ys0 + 0.55 + i * ((ys1 - ys0 - 1.2) / 6.0)
        add_cilindro(bm_cl, vx_s - 0.12, yc, Z_PLATO + 0.16, 4.22, 0.22, 0.20, segs=10)

    # Longa balaustrada clássica contínua coroando a varanda Sul (frente Leste + lateral Sul)
    add_balaustrada(bm_cl, bm_tp, "Y", vx_s, ys0 + 0.10, ys1 - 0.10, 4.56, altura=0.96, passo_pilar=3.15, passo_bal=0.44)
    add_balaustrada(bm_cl, bm_tp, "X", ys0 + 0.10, 2.45, vx_s, 4.56, altura=0.96, passo_pilar=2.0, passo_bal=0.44)

    # Mureta baixa balaustrada no jardim à frente da ala Sul (1º plano esquerdo de ref-1.jpg)
    xm_b = 7.65
    add_balaustrada(bm_cl, bm_tpe, "Y", xm_b, ys0 + 1.5, 2.1, Z_PLATO, altura=1.18, passo_pilar=4.0, passo_bal=0.46)
    for ym_p in (-4.8, -1.6):
        add_box(bm_cl, xm_b - 0.28, xm_b + 0.28, ym_p - 0.28, ym_p + 0.28, Z_PLATO, Z_PLATO + 1.48)
        add_box(bm_tp, xm_b - 0.36, xm_b + 0.36, ym_p - 0.36, ym_p + 0.36, Z_PLATO + 1.45, Z_PLATO + 1.60)

    # --------------------------------------------------------------------------
    # 5.4 CLAUSTRO INTERNO COMPLETO (TELHADO EM L COM ESPIGÃO 45° + GALERIA COBERTA!)
    # Alas em L: Ala Sul x ∈ [-16.6, +2.4], y ∈ [-15.8, -11.4]
    #            Ala Oeste x ∈ [-16.6, -12.0], y ∈ [-15.8, +6.8]
    # --------------------------------------------------------------------------
    z_ala = 5.40
    # Corpos das alas do claustro (sem sobreposição duplicada na quina SW: 2 blocos limpos)
    add_box(bm_cr, -16.6, 2.4, -15.8, -11.4, Z_PLATO, z_ala, chanfro=0.04)
    add_box(bm_cr, -16.6, -12.0, -11.4, 6.8, Z_PLATO, z_ala, chanfro=0.04)
    # Cintas/cornijas cinza-taupe sob o beiral
    add_box(bm_tp, -16.70, 2.45, -15.90, -11.30, z_ala - 0.24, z_ala + 0.08)
    add_box(bm_tp, -16.70, -11.90, -11.30, 6.85, z_ala - 0.24, z_ala + 0.08)
    # Pilastras de canto externas da esquina SW e ponta SE
    for (px, py) in ((-16.6, -15.8), (-16.6, 6.8), (2.4, -15.8)):
        add_box(bm_tp, px - 0.14, px + 0.14, py - 0.14, py + 0.14, Z_PLATO, z_ala + 0.08)

    # TELHADO CERÂMICO EM L COM ESPIGÃO E RINCÃO PERFEITOS A 45° (ZERO FRONTÃO SOLTO!)
    # Ambas as alas têm largura de cobertura = 5.30 m (meia-largura = 2.65 m):
    # - Cumeeira Oeste: x = -14.30, y ∈ [-13.60, +6.80]
    # - Cumeeira Sul:   y = -13.60, x ∈ [-14.30, +2.45]
    # - Beiral externo Oeste: x = -16.95 ; Beiral interno Oeste: x = -11.65
    # - Beiral externo Sul:   y = -16.25 ; Beiral interno Sul:   y = -10.95
    x_ext, x_cum, x_int = -16.95, -14.30, -11.65
    y_ext, y_cum, y_int = -16.25, -13.60, -10.95
    x_leste = 2.45
    y_norte = 6.80
    z_beir_cl = z_ala + 0.06
    z_cum_cl = z_ala + 1.48

    # 1) Água externa Sul (cai para -Y)
    add_placa_telhado(
        bm_tel,
        [
            (x_ext, y_ext, z_beir_cl),
            (x_leste, y_ext, z_beir_cl),
            (x_leste, y_cum, z_cum_cl),
            (x_cum, y_cum, z_cum_cl),
        ],
        0.16,
        (1.0, 0.0, 0.0),
        (0.0, -1.0, 0.0),
    )
    # 2) Água interna Sul (cai para +Y, em direção ao claustro)
    add_placa_telhado(
        bm_tel,
        [
            (x_cum, y_cum, z_cum_cl),
            (x_leste, y_cum, z_cum_cl),
            (x_leste, y_int, z_beir_cl),
            (x_int, y_int, z_beir_cl),
        ],
        0.16,
        (1.0, 0.0, 0.0),
        (0.0, 1.0, 0.0),
    )
    # 3) Água externa Oeste (cai para -X)
    add_placa_telhado(
        bm_tel,
        [
            (x_ext, y_ext, z_beir_cl),
            (x_cum, y_cum, z_cum_cl),
            (x_cum, y_norte, z_cum_cl),
            (x_ext, y_norte, z_beir_cl),
        ],
        0.16,
        (0.0, 1.0, 0.0),
        (-1.0, 0.0, 0.0),
    )
    # 4) Água interna Oeste (cai para +X, em direção ao claustro)
    add_placa_telhado(
        bm_tel,
        [
            (x_cum, y_cum, z_cum_cl),
            (x_int, y_int, z_beir_cl),
            (x_int, y_norte, z_beir_cl),
            (x_cum, y_norte, z_cum_cl),
        ],
        0.16,
        (0.0, 1.0, 0.0),
        (1.0, 0.0, 0.0),
    )

    # Cumeeiras e espigão SW em telha cerâmica escura (acabamento real de maquete!)
    add_cilindro_eixo(bm_cum, (x_cum, y_cum, z_cum_cl + 0.04), (x_leste, y_cum, z_cum_cl + 0.04), 0.13, segs=6)
    add_cilindro_eixo(bm_cum, (x_cum, y_cum, z_cum_cl + 0.04), (x_cum, y_norte, z_cum_cl + 0.04), 0.13, segs=6)
    add_cilindro_eixo(bm_cum, (x_ext, y_ext, z_beir_cl + 0.03), (x_cum, y_cum, z_cum_cl + 0.04), 0.12, segs=6)

    # Oitão/tímpano fechado em reboco creme + arremate cinza na ponta Leste da Ala Sul (x = 2.40)
    add_prism_yz(
        bm_cr,
        [(-15.85, z_ala), (-11.35, z_ala), (y_cum, z_cum_cl - 0.08)],
        2.10, 2.42,
    )
    add_cilindro_eixo(bm_tp, (x_leste, y_ext, z_beir_cl), (x_leste, y_cum, z_cum_cl + 0.02), 0.09, segs=6)
    add_cilindro_eixo(bm_tp, (x_leste, y_int, z_beir_cl), (x_leste, y_cum, z_cum_cl + 0.02), 0.09, segs=6)

    # Janelas nas fachadas externas Sul e Oeste das alas do claustro (com moldura taupe!)
    for xe in (-14.6, -11.6, -8.6, -5.6, -2.6, 0.4):
        add_janela_moldurada_y(bm_tp, bm_jan, -15.80, -1.0, xe, 2.60, 4.15, meia_larg=0.48)
    for ye in (-13.6, -10.4, -7.2, -4.0, -0.8, 2.4, 5.2):
        add_janela_moldurada_x(bm_tp, bm_jan, -16.60, -1.0, ye, 2.60, 4.15, meia_larg=0.48)

    # GALERIA COBERTA COMPLETA DO CLAUSTRO (NENHUMA COLUNA SOLTA!)
    # Contorna o lado Sul (y ∈ [-11.4, -9.8]) e lado Oeste (x ∈ [-12.0, -10.4])
    x_gal = -10.40
    y_gal = -9.80
    z_col_top = 3.88
    z_vig_top = 4.18
    z_alp_par = 5.02

    # Piso elevado de pedra da galeria coberta
    add_box(bm_ped, -12.0, 2.0, -11.4, y_gal + 0.10, Z_PLATO - 0.03, Z_PLATO + 0.16)
    add_box(bm_ped, -12.0, x_gal + 0.10, -11.4, 6.8, Z_PLATO - 0.03, Z_PLATO + 0.16)

    # Peitoril/mureta baixa ligando as colunas (com aberturas nos caminhos em cruz em x ∈ [-5.3, -3.9] e y ∈ [-6.9, -5.7])
    for (xa, xb) in ((x_gal, -5.35), (-3.85, 1.85)):
        add_box(bm_cr, xa, xb, y_gal - 0.14, y_gal + 0.14, Z_PLATO + 0.14, Z_PLATO + 0.68)
        add_box(bm_tp, xa - 0.04, xb + 0.04, y_gal - 0.18, y_gal + 0.18, Z_PLATO + 0.66, Z_PLATO + 0.78)
    for (ya, yb) in ((y_gal, -6.95), (-5.65, 6.80)):
        add_box(bm_cr, x_gal - 0.14, x_gal + 0.14, ya, yb, Z_PLATO + 0.14, Z_PLATO + 0.68)
        add_box(bm_tp, x_gal - 0.18, x_gal + 0.18, ya - 0.04, yb + 0.04, Z_PLATO + 0.66, Z_PLATO + 0.78)

    # Colunas da galeria apoiadas firmemente no piso/peitoril e recebendo a viga superior!
    cols_sul_x = (-10.40, -7.85, -5.35, -3.85, -1.20, 1.45)
    for cx in cols_sul_x:
        add_box(bm_tp, cx - 0.20, cx + 0.20, y_gal - 0.20, y_gal + 0.20, Z_PLATO + 0.14, Z_PLATO + 0.78)
        add_cilindro(bm_cl, cx, y_gal, Z_PLATO + 0.76, z_col_top, 0.16, 0.15, segs=8)
        add_box(bm_tp, cx - 0.20, cx + 0.20, y_gal - 0.20, y_gal + 0.20, z_col_top - 0.06, z_col_top + 0.04)

    cols_oeste_y = (-6.95, -5.65, -2.80, 0.40, 3.60, 6.45)
    for cy in cols_oeste_y:
        add_box(bm_tp, x_gal - 0.20, x_gal + 0.20, cy - 0.20, cy + 0.20, Z_PLATO + 0.14, Z_PLATO + 0.78)
        add_cilindro(bm_cl, x_gal, cy, Z_PLATO + 0.76, z_col_top, 0.16, 0.15, segs=8)
        add_box(bm_tp, x_gal - 0.20, x_gal + 0.20, cy - 0.20, cy + 0.20, z_col_top - 0.06, z_col_top + 0.04)

    # Viga / arquitrave contínua cinza-taupe conectando 100% das colunas do claustro!
    add_box(bm_tp, x_gal - 0.22, 2.0, y_gal - 0.20, y_gal + 0.20, z_col_top, z_vig_top)
    add_box(bm_tp, x_gal - 0.20, x_gal + 0.20, y_gal - 0.22, 6.85, z_col_top, z_vig_top)

    # Telhado alpendre (1 água inclinada cerâmica) cobrindo toda a galeria em L com rincão a 45°!
    x_alp_in = x_gal + 0.34   # beiral projetado 0.34 m para dentro do jardim (-10.06)
    y_alp_in = y_gal + 0.34   # beiral projetado 0.34 m para dentro do jardim (-9.46)
    z_alp_b = z_vig_top - 0.04
    # Alpendre Sul (sai da parede y = -11.40 até beiral y_alp_in = -9.46)
    add_placa_telhado(
        bm_tel,
        [
            (-12.00, -11.40, z_alp_par),
            (1.90, -11.40, z_alp_par),
            (1.90, y_alp_in, z_alp_b),
            (x_alp_in, y_alp_in, z_alp_b),
        ],
        0.13,
        (1.0, 0.0, 0.0),
        (0.0, 1.0, 0.0),
    )
    # Alpendre Oeste (sai da parede x = -12.00 até beiral x_alp_in = -10.06)
    add_placa_telhado(
        bm_tel,
        [
            (-12.00, -11.40, z_alp_par),
            (x_alp_in, y_alp_in, z_alp_b),
            (x_alp_in, 6.80, z_alp_b),
            (-12.00, 6.80, z_alp_par),
        ],
        0.13,
        (0.0, 1.0, 0.0),
        (1.0, 0.0, 0.0),
    )

    # Pátio interno do Claustro (jardim gramado sereno + caminhos de pedra em cruz + cruz central)
    add_box(bm_jrd, x_gal, 1.9, y_gal, -2.8, Z_PLATO - 0.04, Z_PLATO + 0.08)
    add_box(bm_jrd, x_gal, -7.4, -2.8, 6.8, Z_PLATO - 0.04, Z_PLATO + 0.08)
    add_box(bm_ped, -5.25, -3.95, y_gal, -2.8, Z_PLATO - 0.02, Z_PLATO + 0.12)
    add_box(bm_ped, x_gal, 1.9, -6.90, -5.70, Z_PLATO - 0.02, Z_PLATO + 0.12)
    # Cruz/marco de pedra no centro do jardim do claustro
    add_box(bm_ped, -5.10, -4.10, -6.80, -5.80, Z_PLATO + 0.10, Z_PLATO + 0.65, chanfro=0.04)
    add_box(bm_tp, -4.72, -4.48, -6.42, -6.18, Z_PLATO + 0.65, Z_PLATO + 2.35)
    add_box(bm_tp, -4.72, -4.48, -6.85, -5.75, Z_PLATO + 1.72, Z_PLATO + 1.94)

    # --------------------------------------------------------------------------
    # 5.5 DETALHES DOCUMENTAIS EXCLUSIVOS DE ref-1.jpg
    # --------------------------------------------------------------------------
    # 1) CATAVENTO METÁLICO livre ao Sul atrás da longa varanda (apoiado no chão, ZERO clipping!)
    # Posição em (cx_w = -0.35, cy_w = -8.25): 5.45 m livre do bloco de 3 pav., 1.55 m livre da galeria Sul,
    # 2.15 m livre da parede da varanda Sul -> silhueta livre acima da balaustrada como em ref-1.jpg!
    cx_w, cy_w = -0.35, -8.25
    z_w_base = Z_PLATO + 0.36
    z_w_top = 8.45
    # Base/pedestal de concreto no jardim do claustro
    add_box(bm_ped, cx_w - 0.56, cx_w + 0.56, cy_w - 0.56, cy_w + 0.56, Z_PLATO - 0.02, z_w_base, chanfro=0.03)
    # Torre treliçada delgada de 4 pernas apoiadas no pedestal + travessas horizontais
    cantos = ((-0.42, -0.42), (0.42, -0.42), (0.42, 0.42), (-0.42, 0.42))
    for (dx, dy) in cantos:
        add_cilindro_eixo(bm_met, (cx_w + dx, cy_w + dy, z_w_base), (cx_w + dx * 0.24, cy_w + dy * 0.24, z_w_top), 0.042, segs=6)
    for frac_h in (0.28, 0.56, 0.80, 0.96):
        zh = z_w_base + (z_w_top - z_w_base) * frac_h
        esc = 1.0 - 0.76 * frac_h
        for i in range(4):
            c0 = cantos[i]
            c1 = cantos[(i + 1) % 4]
            add_cilindro_eixo(
                bm_met,
                (cx_w + c0[0] * esc, cy_w + c0[1] * esc, zh),
                (cx_w + c1[0] * esc, cy_w + c1[1] * esc, zh),
                0.026,
                segs=5,
            )
    # Eixo horizontal + leme trapezoidal (cauda) + roda de 12 pás radiais com 2 aros concêntricos (ref-1.jpg!)
    z_eixo = z_w_top + 0.08
    add_cilindro_eixo(bm_met, (cx_w - 1.15, cy_w, z_eixo), (cx_w + 0.52, cy_w, z_eixo), 0.048, segs=6)
    add_box(bm_met, cx_w - 1.48, cx_w - 0.78, cy_w - 0.025, cy_w + 0.025, z_eixo - 0.28, z_eixo + 0.34)
    x_roda = cx_w + 0.48
    n_pas = 12
    r_ext = 0.88
    r_mid = 0.46
    for k in range(n_pas):
        a0 = 2.0 * math.pi * k / n_pas
        a1 = 2.0 * math.pi * (k + 1) / n_pas
        add_cilindro_eixo(
            bm_met,
            (x_roda, cy_w, z_eixo),
            (x_roda, cy_w + r_ext * math.cos(a0), z_eixo + r_ext * math.sin(a0)),
            0.036,
            segs=5,
        )
        # Aro externo e anel intermediário
        add_cilindro_eixo(
            bm_met,
            (x_roda, cy_w + r_ext * math.cos(a0), z_eixo + r_ext * math.sin(a0)),
            (x_roda, cy_w + r_ext * math.cos(a1), z_eixo + r_ext * math.sin(a1)),
            0.024,
            segs=5,
        )
        add_cilindro_eixo(
            bm_met,
            (x_roda, cy_w + r_mid * math.cos(a0), z_eixo + r_mid * math.sin(a0)),
            (x_roda, cy_w + r_mid * math.cos(a1), z_eixo + r_mid * math.sin(a1)),
            0.020,
            segs=5,
        )

    # 2) MONÓLITO / MARCO VERTICAL DE CONCRETO no gramado à direita da Ala Norte (extremo direito de ref-1.jpg)
    add_box(bm_tp, 9.5, 10.15, 18.8, 19.85, Z_PLATO - 0.05, Z_PLATO + 7.45, chanfro=0.04)
    add_box(bm_tpe, 9.25, 10.40, 18.55, 20.10, Z_PLATO - 0.05, Z_PLATO + 0.42)


# ==============================================================================
# 6. EXECUTAR E EXPORTAR GLB LIMPO (glTF 2.0 Y-UP COM UVs EM METROS TEXCOORD_0)
# ==============================================================================

construir_terreno()
construir_torre_e_portico()
construir_alas_e_claustro()

MALHAS_UV_CUSTOM = {"Claustro_Telhados_Ceramica", "Via_Dom_Beda_Acesso"}

for nome_obj, (mat, bm) in GRUPOS.items():
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0015)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    degen = [f for f in bm.faces if f.calc_area() < 1e-5]
    if degen:
        bmesh.ops.delete(bm, geom=degen, context="FACES")
    bm.normal_update()

    # Para malhas sem UV explícito, gerar box-projection em metros limpo
    if nome_obj not in MALHAS_UV_CUSTOM:
        uv_layer = bm.loops.layers.uv.verify()
        for f in bm.faces:
            fn = f.normal
            ax, ay, az = abs(fn.x), abs(fn.y), abs(fn.z)
            for lp in f.loops:
                co = lp.vert.co
                if az >= ax and az >= ay:
                    lp[uv_layer].uv = (co.x, co.y)
                elif ax >= ay:
                    lp[uv_layer].uv = (co.y, co.z)
                else:
                    lp[uv_layer].uv = (co.x, co.z)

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
        uv_data = me.uv_layers.active.data if me.uv_layers.active else None

        por_mat: dict[int, list] = {}
        for tri in me.loop_triangles:
            por_mat.setdefault(tri.material_index, []).append(tri)

        prims = []
        for s_idx, tris in por_mat.items():
            m_bl = me.materials[s_idx] if s_idx < len(me.materials) else None
            gm = reg_mat(m_bl)
            v_map: dict[tuple, int] = {}
            pos_l, nor_l, uv_l, idx_l = [], [], [], []

            for tri in tris:
                total_tris += 1
                for li in tri.loops:
                    v_bl = mw @ me.vertices[me.loops[li].vertex_index].co
                    n_bl = (nmat @ me.corner_normals[li].vector).normalized()
                    if n_bl.length < 0.5:
                        n_bl = Vector((0.0, 0.0, 1.0))
                    px, py, pz = float(v_bl.x), float(v_bl.z), float(-v_bl.y)
                    nx, ny, nz = float(n_bl.x), float(n_bl.z), float(-n_bl.y)
                    if uv_data is not None:
                        uv = uv_data[li].uv
                        u, v = float(uv.x), float(uv.y)
                    else:
                        u, v = px, pz
                    r_max = max(r_max, math.hypot(px, pz))
                    y_min = min(y_min, py)
                    y_max = max(y_max, py)
                    chave = (
                        round(px, 5), round(py, 5), round(pz, 5),
                        round(nx, 4), round(ny, 4), round(nz, 4),
                        round(u, 4), round(v, 4),
                    )
                    vi = v_map.get(chave)
                    if vi is None:
                        vi = len(pos_l)
                        v_map[chave] = vi
                        pos_l.append((px, py, pz))
                        nor_l.append((nx, ny, nz))
                        uv_l.append((u, v))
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
            bv_uv = anexar(struct.pack(f"<{len(uv_l) * 2}f", *(c for t in uv_l for c in t)), 34962)
            acc_uv = len(gltf_accessors)
            gltf_accessors.append({"bufferView": bv_uv, "componentType": 5126, "count": len(uv_l), "type": "VEC2"})
            bv_i = anexar(struct.pack(f"<{len(idx_l)}I", *idx_l), 34963)
            acc_i = len(gltf_accessors)
            gltf_accessors.append({"bufferView": bv_i, "componentType": 5125, "count": len(idx_l), "type": "SCALAR"})
            prims.append({
                "attributes": {"POSITION": acc_p, "NORMAL": acc_n, "TEXCOORD_0": acc_uv},
                "indices": acc_i,
                "material": gm,
                "mode": 4,
            })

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

    print(
        f"[mosteiroSaoBento.py] OK: {os.path.getsize(caminho)//1024} KB bruto, "
        f"{total_tris} tris, {len(gltf_meshes)} malhas, {len(gltf_materials)} mats, "
        f"rMax={r_max:.2f}m, y=[{y_min:.2f}, {y_max:.2f}]m"
    )


os.makedirs("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas", exist_ok=True)
exportar_glb_cena("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas/mosteiroSaoBento.glb")
