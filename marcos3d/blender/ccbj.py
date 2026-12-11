"""
Reconstrução 3D de alta fidelidade arquitetônica e urbanística do Centro Cultural Bom Jardim — CCBJ (Fortaleza – CE).
Gera `src/marcos/pecas/ccbj.glb` a partir da planta poligonal REAL do OpenStreetMap:
  - Terreno do complexo (way/713578535: 65.1 x 69.5 m, rumo 107°);
  - Grande Cobertura Metálica Alta poligonal de 26 vértices (way/1169892734: 58.9 x 57.5 m, height=16.8 m, rumo 95°)
    com abertura zenital central treliçada, pilares metálicos em "V", beiral facetado e friso colorido;
  - Volumes arquitetônicos independentes sob a cobertura:
      * Teatro Marcus Miranda (caixa cênica alta até 13.8 m em concreto aparente, azul-petróleo e brises);
      * Escola de Cultura e Artes (2 pavimentos, passarelas com guarda-corpos, painéis terracota-laranja e brises);
      * Biblioteca Cristina Poeta / Midiateca (vidros em fita escuros e ritmo de brises verticais ocre-amarelo);
      * Galeria de Artes & Recepção (volume frontal com painel preparado para mural artístico e marquise);
  - Praça Central Coberta com piso geométrico, palco permanente com grid cênico e arquibancada escalonada;
  - Praça Centro Cultural do Bom Jardim (way/770377708, parcialmente coberta por pergolado metálico leve);
  - Estação Bicicletar nº 192 (node/8511492842), estacionamento leste (way/770380870), anexo norte (way/1169892733)
    e trecho da Rua Três Corações ao sul com faixa de pedestres.

Coordenadas Blender: +X = Leste, +Y = Norte, +Z = Cima (base em Z >= 0.01, raio <= 32.8 m).
Exportado com conversão Y-up para Three.js (+x = Leste, +y = Cima, -z = Norte).
"""

import json
import math
import os
import struct
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene


# ——— Materiais PBR nomeados em português (metallic <= 0.36 pois o site não usa EnvMap HDRI) ———

def criar_material(nome: str, hex_cor: str, rugosidade: float = 0.85, metalico: float = 0.0, double_sided: bool = False):
    mat = bpy.data.materials.new(name=nome)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    h = hex_cor.lstrip("#")
    r, g, b = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]

    def srgb_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    bsdf.inputs["Base Color"].default_value = (srgb_lin(r), srgb_lin(g), srgb_lin(b), 1.0)
    bsdf.inputs["Roughness"].default_value = rugosidade
    bsdf.inputs["Metallic"].default_value = metalico
    mat["double_sided_export"] = double_sided
    return mat


MAT_CONCRETO = criar_material("Mat_Concreto_Aparente_CCBJ", "#d5cfc4", 0.86, 0.0)
MAT_BRANCO = criar_material("Mat_Alvenaria_Branca_CCBJ", "#ece7dd", 0.84, 0.0)
MAT_AZUL_TEATRO = criar_material("Mat_Teatro_Azul_Petroleo", "#2c6480", 0.72, 0.05)
MAT_TERRACOTA = criar_material("Mat_Fachada_Terracota_Laranja", "#d66238", 0.76, 0.0)
MAT_OCRE = criar_material("Mat_Brise_Ocre_Amarelo", "#e2a230", 0.68, 0.10)
MAT_VERMELHO = criar_material("Mat_Galeria_Vermelho_Barro", "#b8493c", 0.76, 0.0)
MAT_METAL_GRAFITE = criar_material("Mat_Estrutura_Metal_Grafite", "#3e464f", 0.48, 0.34)
MAT_COBERTURA = criar_material("Mat_Cobertura_Metalica_Clara", "#c9d0d6", 0.48, 0.30)
MAT_COBERTURA_NERV = criar_material("Mat_Cobertura_Friso_Claro", "#aeb7bf", 0.50, 0.30)
MAT_VIDRO = criar_material("Mat_Vidro_Escuro_Fita", "#233342", 0.16, 0.25)
MAT_PISO_ESPLANADA = criar_material("Mat_Piso_Esplanada_CCBJ", "#cdc7bc", 0.90, 0.0)
MAT_PISO_GEOM_1 = criar_material("Mat_Piso_Geometrico_Terracota", "#bf6848", 0.88, 0.0)
MAT_PISO_GEOM_2 = criar_material("Mat_Piso_Geometrico_Azul", "#3e6e85", 0.88, 0.0)
MAT_PALCO = criar_material("Mat_Palco_Cenario_Escuro", "#31363d", 0.78, 0.08)
MAT_ASFALTO = criar_material("Mat_Asfalto_Rua_Estacionamento", "#464a52", 0.92, 0.0)
MAT_FAIXA = criar_material("Mat_Sinalizacao_Branca", "#eeece6", 0.82, 0.0)
MAT_BICICLETAR = criar_material("Mat_Bicicletar_Laranja", "#e87024", 0.55, 0.15)
MAT_PERGOLADO = criar_material("Mat_Pergolado_Madeira_Metal", "#7d5840", 0.72, 0.08)


# ——— Dados REAIS do OpenStreetMap (transformados por K=0.68, offset=(+1.0, +2.8)) ———

K_OSM = 0.68
OFF_X = 1.0
OFF_Y = 2.8


def osm_xy(x_real: float, y_real: float):
    return (x_real * K_OSM + OFF_X, y_real * K_OSM + OFF_Y)


# Polígono REAL de 26 vértices da grande cobertura/edifício principal do CCBJ (way/1169892734)
OSM_COBERTURA_RAW = [
    (-23.09, -21.79), (-21.96, -24.71), (13.85, -27.83), (22.56, -15.51),
    (21.38, -12.80), (24.69, -7.80), (23.40, -5.24), (25.25, -2.56),
    (17.71, 13.63), (19.38, 16.06), (16.97, 21.68), (12.26, 22.05),
    (9.52, 24.98), (6.70, 25.23), (5.34, 27.92), (0.73, 28.33),
    (-2.00, 31.22), (-13.93, 32.26), (-27.60, 12.63), (-26.55, 9.87),
    (-31.76, 2.70), (-32.21, -2.47), (-34.00, -4.97), (-32.66, -7.72),
    (-34.56, -10.19), (-29.11, -21.26),
]
PTS_COBERTURA = [osm_xy(x, y) for (x, y) in OSM_COBERTURA_RAW]

# Terreno pavimentado geral do complexo CCBJ (way/713578535)
OSM_TERRENO_RAW = [
    (15.68, -40.47), (37.82, 11.63), (21.03, 23.74), (12.21, 27.89),
    (-18.45, 42.46), (-21.00, 34.96), (-36.84, -11.63), (-40.91, -23.39),
]
PTS_TERRENO = [osm_xy(x, y) for (x, y) in OSM_TERRENO_RAW]

# Praça Centro Cultural do Bom Jardim (way/770377708 — "Praça parcialmente coberta")
OSM_PRACA_SUL_RAW = [
    (2.99, -24.57), (17.68, -28.91), (13.84, -39.81), (-0.67, -35.07),
]
PTS_PRACA_SUL = [osm_xy(x, y) for (x, y) in OSM_PRACA_SUL_RAW]

# Estacionamento privado leste (way/770380870)
OSM_ESTAC_RAW = [
    (21.24, 20.64), (32.86, 13.24), (24.66, -9.10), (17.51, -5.69), (21.08, 2.00), (14.38, 5.85),
]
PTS_ESTAC = [osm_xy(x, y) for (x, y) in OSM_ESTAC_RAW]

# Anexo / guarita norte (way/1169892733)
OSM_ANEXO_N_RAW = [
    (-15.12, 31.90), (-14.48, 33.33), (-11.86, 32.16), (-10.95, 34.18), (-15.88, 36.38), (-17.43, 32.93),
]
PTS_ANEXO_N = [osm_xy(x, y) for (x, y) in OSM_ANEXO_N_RAW]

# Estação Bicicletar nº 192 (node/8511492842)
PT_BICICLETAR = osm_xy(-9.25, -31.45)

# Rumo principal dos blocos internos (frente sul de way/1169892734: rumo 95° => -5° em relação a +X)
ANG_EDIF = math.radians(-5.0)
ANG_RUA = math.radians(-16.8)


# ——— Utilitários de BMesh e Curvas 2D com Furo ———

def mesclar_bm(destino: bmesh.types.BMesh, origem: bmesh.types.BMesh):
    me = bpy.data.meshes.new("_tmp")
    origem.to_mesh(me)
    origem.free()
    destino.from_mesh(me)
    bpy.data.meshes.remove(me)


def novo_objeto_bmesh(nome: str, bm: bmesh.types.BMesh, mat, suave: bool = False):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    degen = [f for f in bm.faces if f.calc_area() < 1e-6]
    if degen:
        bmesh.ops.delete(bm, geom=degen, context="FACES")
    bm.normal_update()

    malha = bpy.data.meshes.new(nome)
    bm.to_mesh(malha)
    bm.free()

    for poly in malha.polygons:
        poly.use_smooth = suave
    malha.materials.append(mat)

    obj = bpy.data.objects.new(nome, malha)
    cena.collection.objects.link(obj)
    return obj


def criar_placa_com_furo_obj(nome: str, pts_ext: list, pts_furo: list, z0: float, esp: float, mat):
    """Cria uma malha poligonal sólida com furo central exato usando curva 2D do Blender convertida em mesh."""
    curva = bpy.data.curves.new(name=nome + "_curva", type="CURVE")
    curva.dimensions = "2D"
    curva.fill_mode = "BOTH"
    curva.extrude = esp * 0.5
    curva.resolution_u = 1

    def add_spline(pts):
        sp = curva.splines.new("POLY")
        sp.points.add(len(pts) - 1)
        for i, (x, y) in enumerate(pts):
            sp.points[i].co = (x, y, 0.0, 1.0)
        sp.use_cyclic_u = True

    add_spline(pts_ext)
    if pts_furo:
        add_spline(pts_furo)

    obj_c = bpy.data.objects.new(nome + "_tmp", curva)
    cena.collection.objects.link(obj_c)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj_c.evaluated_get(dg)
    me_tmp = eval_obj.to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me_tmp)
    eval_obj.to_mesh_clear()
    bpy.data.objects.remove(obj_c, do_unlink=True)
    bpy.data.curves.remove(curva)

    bmesh.ops.transform(bm, matrix=Matrix.Translation((0.0, 0.0, z0 + esp * 0.5)), verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return novo_objeto_bmesh(nome, bm, mat)


def criar_poligono_2d_extrudado(bm: bmesh.types.BMesh, pts_xy: list, z0: float, h: float):
    """Extruda um polígono arbitrário (mesmo côncavo!) usando curva 2D limpa do Blender."""
    curva = bpy.data.curves.new(name="_poly2d", type="CURVE")
    curva.dimensions = "2D"
    curva.fill_mode = "BOTH"
    curva.extrude = h * 0.5
    curva.resolution_u = 1
    sp = curva.splines.new("POLY")
    sp.points.add(len(pts_xy) - 1)
    for i, (x, y) in enumerate(pts_xy):
        sp.points[i].co = (x, y, 0.0, 1.0)
    sp.use_cyclic_u = True

    obj_c = bpy.data.objects.new("_poly2d_obj", curva)
    cena.collection.objects.link(obj_c)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj_c.evaluated_get(dg)
    me_tmp = eval_obj.to_mesh()
    t = bmesh.new()
    t.from_mesh(me_tmp)
    eval_obj.to_mesh_clear()
    bpy.data.objects.remove(obj_c, do_unlink=True)
    bpy.data.curves.remove(curva)

    bmesh.ops.transform(t, matrix=Matrix.Translation((0.0, 0.0, z0 + h * 0.5)), verts=t.verts)
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    mesclar_bm(bm, t)


def clip_convexo_circulo(pts_w: list, raio: float, n_circ: int = 40) -> list:
    poly = [Vector((p[0], p[1])) for p in pts_w]
    area = sum(poly[i].x * poly[(i + 1) % len(poly)].y - poly[(i + 1) % len(poly)].x * poly[i].y for i in range(len(poly)))
    if area < 0:
        poly.reverse()
    for k in range(n_circ):
        a0 = 2.0 * math.pi * k / n_circ
        a1 = 2.0 * math.pi * (k + 1) / n_circ
        c0 = Vector((math.cos(a0) * raio, math.sin(a0) * raio))
        c1 = Vector((math.cos(a1) * raio, math.sin(a1) * raio))
        edge = c1 - c0
        n_in = Vector((-edge.y, edge.x))
        out = []
        if not poly:
            return []
        for i in range(len(poly)):
            s = poly[i]
            e = poly[(i + 1) % len(poly)]
            ds = (s - c0).dot(n_in)
            de = (e - c0).dot(n_in)
            if ds >= -1e-6:
                if de >= -1e-6:
                    out.append(e)
                else:
                    out.append(s.lerp(e, ds / (ds - de)))
            elif de >= -1e-6:
                out.append(s.lerp(e, ds / (ds - de)))
                out.append(e)
        poly = out
    limpo = []
    for p in poly:
        if not limpo or math.hypot(p.x - limpo[-1][0], p.y - limpo[-1][1]) > 0.05:
            limpo.append((p.x, p.y))
    if len(limpo) > 2 and math.hypot(limpo[0][0] - limpo[-1][0], limpo[0][1] - limpo[-1][1]) < 0.05:
        limpo.pop()
    return limpo


def add_box(bm: bmesh.types.BMesh, cx: float, cy: float, z0: float, lx: float, ly: float, h: float,
            rot_z: float = 0.0, chanfro: float = 0.0):
    t = bmesh.new()
    bmesh.ops.create_cube(t, size=1.0)
    for v in t.verts:
        v.co.x *= lx
        v.co.y *= ly
        v.co.z *= h
    if chanfro > 0:
        off = min(chanfro, lx * 0.22, ly * 0.22, h * 0.22)
        if off > 0.005:
            bmesh.ops.bevel(t, geom=list(t.edges), offset=off, segments=1, affect="EDGES")
    m = Matrix.Translation((cx, cy, z0 + h * 0.5)) @ Euler((0, 0, rot_z)).to_matrix().to_4x4()
    bmesh.ops.transform(t, matrix=m, verts=t.verts)
    mesclar_bm(bm, t)


def add_cilindro(bm: bmesh.types.BMesh, cx: float, cy: float, z0: float, r1: float, r2: float, h: float, segs: int = 8):
    t = bmesh.new()
    bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
    m = Matrix.Translation((cx, cy, z0 + h * 0.5))
    bmesh.ops.transform(t, matrix=m, verts=t.verts)
    mesclar_bm(bm, t)


def add_barra(bm: bmesh.types.BMesh, p1: Vector, p2: Vector, esp: float, larg: float = None):
    if larg is None:
        larg = esp
    d = p2 - p1
    comp = d.length
    if comp < 1e-4:
        return
    t = bmesh.new()
    bmesh.ops.create_cube(t, size=1.0)
    for v in t.verts:
        v.co.x *= larg
        v.co.y *= esp
        v.co.z *= comp
    quat = Vector((0, 0, 1)).rotation_difference(d.normalized())
    m = Matrix.Translation((p1 + p2) * 0.5) @ quat.to_matrix().to_4x4()
    bmesh.ops.transform(t, matrix=m, verts=t.verts)
    mesclar_bm(bm, t)


def pt_rot(cx: float, cy: float, dx: float, dy: float, ang: float):
    c, s = math.cos(ang), math.sin(ang)
    return (cx + dx * c - dy * s, cy + dx * s + dy * c)


# ——— Inicialização dos BMeshes ———

bm_concreto = bmesh.new()
bm_branco = bmesh.new()
bm_azul_teatro = bmesh.new()
bm_terracota = bmesh.new()
bm_ocre = bmesh.new()
bm_vermelho = bmesh.new()
bm_metal = bmesh.new()
bm_cobertura_det = bmesh.new()
bm_vidro = bmesh.new()
bm_esplanada = bmesh.new()
bm_piso_g1 = bmesh.new()
bm_piso_g2 = bmesh.new()
bm_palco = bmesh.new()
bm_asfalto = bmesh.new()
bm_faixa = bmesh.new()
bm_bicicletar = bmesh.new()
bm_pergolado = bmesh.new()


# ——— 1. PISOS URBANOS REAIS DO OSM (ESPLANADA, PRAÇA SUL, ESTACIONAMENTO, RUA TRÊS CORAÇÕES) ———

# 1a) Grande esplanada pavimentada do terreno CCBJ (way/713578535 recortado ao disco R = 31.8 m)
pts_terr_clip = clip_convexo_circulo(PTS_TERRENO, 31.8, n_circ=40)
criar_poligono_2d_extrudado(bm_esplanada, pts_terr_clip, 0.145, 0.12)

# 1b) Faixa da Rua Três Corações ao Sul (rumo 107° => -16.8°, passando em frente à entrada e Bicicletar)
c_r, s_r = math.cos(ANG_RUA), math.sin(ANG_RUA)
rua_cx, rua_cy = -5.5, -24.2
pts_rua_raw = [
    pt_rot(rua_cx, rua_cy, -36.0, -3.2, ANG_RUA),
    pt_rot(rua_cx, rua_cy, 36.0, -3.2, ANG_RUA),
    pt_rot(rua_cx, rua_cy, 36.0, 2.8, ANG_RUA),
    pt_rot(rua_cx, rua_cy, -36.0, 2.8, ANG_RUA),
]
pts_rua_clip = clip_convexo_circulo(pts_rua_raw, 31.9, n_circ=40)
criar_poligono_2d_extrudado(bm_asfalto, pts_rua_clip, 0.145, 0.065)

# Faixa de pedestres ligando a Rua Três Corações à entrada principal do CCBJ + tracejado da rua
for kf in range(-3, 4):
    fx, fy = pt_rot(rua_cx, rua_cy, 1.8 + kf * 0.72, -0.2, ANG_RUA)
    if math.hypot(fx, fy) < 30.2:
        add_box(bm_faixa, fx, fy, 0.21, 0.36, 4.2, 0.02, ANG_RUA)
for kr in range(-22, 26, 5):
    if abs(kr - 1.8) < 3.6:
        continue
    rx, ry = pt_rot(rua_cx, rua_cy, kr, -0.2, ANG_RUA)
    if math.hypot(rx, ry) < 29.8:
        add_box(bm_faixa, rx, ry, 0.21, 2.2, 0.15, 0.02, ANG_RUA)

# 1c) Estacionamento Leste (way/770380870 — polígono exato do OSM)
criar_poligono_2d_extrudado(bm_asfalto, PTS_ESTAC, 0.265, 0.04)
# Vagas demarcadas no estacionamento leste (rumo 20° => inclinado 110° CCW em relação a +X, afastadas dos pilares)
ang_est = math.radians(110.0)
for kv in range(-2, 4):
    vx, vy = pt_rot(19.6, 7.6, kv * 3.1, 0.0, ang_est)
    if math.hypot(vx, vy) < 29.8:
        add_box(bm_faixa, vx, vy, 0.305, 0.14, 4.0, 0.02, ang_est)

# 1d) Praça Frontal "Praça Centro Cultural do Bom Jardim" (way/770377708 — parcialmente coberta!)
criar_poligono_2d_extrudado(bm_esplanada, PTS_PRACA_SUL, 0.265, 0.08)
# Tapete geométrico colorido na praça frontal + bancos + cobertura parcial em pergolado leve
pc_x = sum(p[0] for p in PTS_PRACA_SUL) / len(PTS_PRACA_SUL)
pc_y = sum(p[1] for p in PTS_PRACA_SUL) / len(PTS_PRACA_SUL)
add_box(bm_piso_g1, pc_x - 1.4, pc_y + 0.3, 0.345, 4.6, 5.2, 0.03, ANG_RUA)
add_box(bm_piso_g2, pc_x + 2.6, pc_y - 0.9, 0.345, 3.4, 4.6, 0.03, ANG_RUA)

# Pergolado / cobertura parcial leve da praça sul (fiel à descrição OSM!)
px_c, py_c = pt_rot(pc_x, pc_y, -1.3, 0.5, ANG_RUA)
for dx_p in (-2.5, 2.5):
    for dy_p in (-2.1, 2.1):
        px, py = pt_rot(px_c, py_c, dx_p, dy_p, ANG_RUA)
        add_cilindro(bm_metal, px, py, 0.345, 0.11, 0.10, 3.65, segs=6)
# Moldura superior + ripas metálicas/madeira do pergolado
for dy_v in (-2.1, 2.1):
    pa = Vector((*pt_rot(px_c, py_c, -2.7, dy_v, ANG_RUA), 4.00))
    pb = Vector((*pt_rot(px_c, py_c, 2.7, dy_v, ANG_RUA), 4.00))
    add_barra(bm_metal, pa, pb, 0.14, 0.16)
for ir in range(-4, 5):
    pa = Vector((*pt_rot(px_c, py_c, ir * 0.62, -2.35, ANG_RUA), 4.10))
    pb = Vector((*pt_rot(px_c, py_c, ir * 0.62, 2.35, ANG_RUA), 4.10))
    add_barra(bm_pergolado, pa, pb, 0.08, 0.12)
# Bancos comunitários na praça sul
for dx_b, dy_b in ((2.4, -1.8), (2.4, 1.4), (-1.4, -1.2)):
    bx, by = pt_rot(pc_x, pc_y, dx_b, dy_b, ANG_RUA)
    add_box(bm_concreto, bx, by, 0.35, 1.85, 0.56, 0.44, ANG_RUA, chanfro=0.04)


# ——— 2. GRANDE COBERTURA METÁLICA POLIGONAL REAL (way/1169892734) COM ABERTURA ZENITAL E SHEDS ———

Z_COB = 8.85
ESP_COB = 0.52

# Abertura zenital central generosa (pátio iluminado sobre o Teatro de Arena e Palco Central!)
ARENA_CX, ARENA_CY = -1.4, 0.4
FURO_ZENITAL = [
    pt_rot(ARENA_CX, ARENA_CY, -6.8, -6.2, ANG_EDIF),
    pt_rot(ARENA_CX, ARENA_CY, 6.8, -6.2, ANG_EDIF),
    pt_rot(ARENA_CX, ARENA_CY, 6.8, 5.8, ANG_EDIF),
    pt_rot(ARENA_CX, ARENA_CY, -6.8, 5.8, ANG_EDIF),
]

# Placa principal da cobertura metálica com o contorno exato de 26 vértices do OSM + furo zenital!
criar_placa_com_furo_obj("CCBJ_Grande_Cobertura_Metalica", PTS_COBERTURA, FURO_ZENITAL, Z_COB, ESP_COB, MAT_COBERTURA)

# Testeiras / vigas metálicas grafite + platibanda superior + friso laranja-terracota nos 26 lados do OSM
n_cob = len(PTS_COBERTURA)
for i in range(n_cob):
    a = PTS_COBERTURA[i]
    b = PTS_COBERTURA[(i + 1) % n_cob]
    # Viga de borda grafite e platibanda alta
    add_barra(bm_metal, Vector((a[0], a[1], Z_COB + 0.08)), Vector((b[0], b[1], Z_COB + 0.08)), 0.24, 0.44)
    add_barra(bm_metal, Vector((a[0], a[1], Z_COB + ESP_COB + 0.12)), Vector((b[0], b[1], Z_COB + ESP_COB + 0.12)), 0.22, 0.28)
    # Friso de identidade terracota sob a testeira (destaca a silhueta poligonal única do CCBJ!)
    add_barra(bm_terracota, Vector((a[0], a[1], Z_COB - 0.14)), Vector((b[0], b[1], Z_COB - 0.14)), 0.18, 0.16)

# Moldura da claraboia central + 4 vigas treliçadas elegantes cruzando o vão zenital
for i in range(4):
    a = FURO_ZENITAL[i]
    b = FURO_ZENITAL[(i + 1) % 4]
    add_barra(bm_metal, Vector((a[0], a[1], Z_COB + 0.30)), Vector((b[0], b[1], Z_COB + 0.30)), 0.26, 0.56)

for ky in (-3.9, -1.3, 1.3, 3.9):
    p_esq = Vector((*pt_rot(ARENA_CX, ARENA_CY, -6.8, ky, ANG_EDIF), Z_COB + 0.34))
    p_dir = Vector((*pt_rot(ARENA_CX, ARENA_CY, 6.8, ky, ANG_EDIF), Z_COB + 0.34))
    p_esq_b = p_esq - Vector((0, 0, 0.48))
    p_dir_b = p_dir - Vector((0, 0, 0.48))
    add_barra(bm_metal, p_esq, p_dir, 0.09, 0.09)
    add_barra(bm_metal, p_esq_b, p_dir_b, 0.08, 0.08)
    for m in range(6):
        t0 = m / 6.0
        t1 = (m + 1) / 6.0
        q0 = p_esq_b.lerp(p_dir_b, t0) if m % 2 == 0 else p_esq.lerp(p_dir, t0)
        q1 = p_esq.lerp(p_dir, t1) if m % 2 == 0 else p_esq_b.lerp(p_dir_b, t1)
        add_barra(bm_metal, q0, q1, 0.055, 0.055)


def ponto_no_poligono(x: float, y: float, poly: list) -> bool:
    dentro = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi):
            dentro = not dentro
        j = i
    return dentro


# Nervuras/telhas metálicas ritmadas em toda a cobertura (dando textura arquitetônica real de telha zipada!)
z_nerv = Z_COB + ESP_COB + 0.05
for ny_loc in range(-15, 23, 2):
    # Amostra segmentos dentro de PTS_COBERTURA e fora de FURO_ZENITAL
    em_seg = False
    p_ini = None
    for nx_loc in range(-22, 20):
        px, py = pt_rot(0.0, 0.0, float(nx_loc), float(ny_loc), ANG_EDIF)
        ok = ponto_no_poligono(px, py, PTS_COBERTURA) and (not ponto_no_poligono(px, py, FURO_ZENITAL))
        if ok and not em_seg:
            p_ini = Vector((px, py, z_nerv))
            em_seg = True
        elif not ok and em_seg:
            px_prev, py_prev = pt_rot(0.0, 0.0, float(nx_loc - 1), float(ny_loc), ANG_EDIF)
            p_fim = Vector((px_prev, py_prev, z_nerv))
            if (p_fim - p_ini).length > 1.8:
                add_barra(bm_cobertura_det, p_ini, p_fim, 0.09, 0.14)
            em_seg = False
    if em_seg:
        px_prev, py_prev = pt_rot(0.0, 0.0, 19.0, float(ny_loc), ANG_EDIF)
        p_fim = Vector((px_prev, py_prev, z_nerv))
        if (p_fim - p_ini).length > 1.8:
            add_barra(bm_cobertura_det, p_ini, p_fim, 0.09, 0.14)

# 2 Lanternins / Sheds de ventilação natural elevados sobre as alas Norte e Leste da cobertura!
for (sx, sy, slx, sly, sh) in (
    (0.5, 13.6, 15.2, 4.2, 1.35),   # Shed sobre a Escola de Cultura e Artes (Norte)
    (9.6, 1.4, 4.0, 10.4, 1.15),    # Shed sobre a Biblioteca Cristina Poeta (Leste)
):
    add_box(bm_metal, sx, sy, Z_COB + ESP_COB, slx, sly, sh * 0.62, ANG_EDIF)
    add_box(bm_vidro, sx, sy, Z_COB + ESP_COB + 0.18, slx + 0.08, sly + 0.08, sh * 0.38, ANG_EDIF)
    add_box(bm_cobertura_det, sx, sy, Z_COB + ESP_COB + sh * 0.62, slx + 0.95, sly + 0.95, 0.24, ANG_EDIF, chanfro=0.04)
    # Friso colorido de identidade nos sheds
    add_box(bm_terracota, sx, sy, Z_COB + ESP_COB + sh * 0.62 - 0.10, slx + 0.65, sly + 0.65, 0.12, ANG_EDIF)

# Módulo discreto de painéis solares na ala sudoeste/sul-leste da cobertura (equipamento público sustentável)
for ks in range(-2, 3):
    px_s, py_s = pt_rot(2.5, -10.8, ks * 2.4, 0.0, ANG_EDIF)
    add_box(bm_vidro, px_s, py_s, Z_COB + ESP_COB + 0.12, 2.0, 2.6, 0.14, ANG_EDIF)
    add_box(bm_metal, px_s, py_s, Z_COB + ESP_COB + 0.02, 1.8, 2.4, 0.10, ANG_EDIF)

# Pilares metálicos esbeltos em "V" / duplos sustentando o perímetro da grande cobertura (deixando o térreo permeável!)
INDICES_PILARES = [0, 1, 2, 3, 5, 7, 8, 10, 12, 14, 16, 17, 18, 20, 22, 24, 25]
for idx in INDICES_PILARES:
    px, py = PTS_COBERTURA[idx]
    # Recua 0.85 m em direção ao centro da arena para o pilar ficar bem sob a cobertura
    v_in = Vector((ARENA_CX - px, ARENA_CY - py)).normalized()
    bx = px + v_in.x * 0.85
    by = py + v_in.y * 0.85
    # Base de concreto + pilar metálico + braço em V até a borda
    add_box(bm_concreto, bx, by, 0.265, 0.65, 0.65, 0.35, ANG_EDIF, chanfro=0.04)
    add_cilindro(bm_metal, bx, by, 0.60, 0.16, 0.14, Z_COB - 0.60, segs=6)
    add_barra(bm_metal, Vector((bx, by, Z_COB - 1.85)), Vector((px + v_in.x * 0.15, py + v_in.y * 0.15, Z_COB)), 0.11, 0.11)

# 4 pilares internos nos cantos da abertura zenital
for (fx, fy) in FURO_ZENITAL:
    add_box(bm_concreto, fx, fy, 0.265, 0.72, 0.72, 0.38, ANG_EDIF, chanfro=0.04)
    add_cilindro(bm_metal, fx, fy, 0.64, 0.18, 0.16, Z_COB - 0.60, segs=8)


# ——— 3. VOLUMES ARQUITETÔNICOS INDEPENDENTES SOB A GRANDE COBERTURA ———

# 3a) TEATRO MARCUS MIRANDA (Quadrante Oeste / Noroeste — volume mais alto com caixa cênica até 13.8 m!)
tx, ty = -12.6, 5.4
# Embassamento / Foyer e plateia do teatro (z = 0.265 a 8.40 m)
add_box(bm_concreto, tx, ty, 0.265, 10.6, 11.4, 8.15, ANG_EDIF, chanfro=0.14)
# Painel arquitetônico azul-petróleo envolvendo o volume do teatro
add_box(bm_azul_teatro, tx + 0.35, ty, 0.85, 10.2, 10.6, 6.95, ANG_EDIF, chanfro=0.10)
# CAIXA CÊNICA ELEVADA (sobe acima da grande cobertura até z = 13.8 m, fiel a height=16.8 m do OSM!)
add_box(bm_concreto, tx - 0.8, ty + 0.6, 8.40, 7.8, 7.6, 5.15, ANG_EDIF, chanfro=0.16)
add_box(bm_azul_teatro, tx - 0.8, ty + 0.6, 9.60, 8.05, 7.85, 2.85, ANG_EDIF, chanfro=0.08)
# Aletas/brises arquitetônicos verticais na caixa cênica (quebram o volume prismático com sofisticação!)
for ka in range(-3, 4):
    ax_c, ay_c = pt_rot(tx - 0.8, ty + 0.6, ka * 1.05, -4.02, ANG_EDIF)
    add_box(bm_branco, ax_c, ay_c, 9.65, 0.14, 0.34, 2.75, ANG_EDIF)
    ax_c2, ay_c2 = pt_rot(tx - 0.8, ty + 0.6, 4.10, ka * 1.02, ANG_EDIF)
    add_box(bm_branco, ax_c2, ay_c2, 9.65, 0.34, 0.14, 2.75, ANG_EDIF)
# Friso terracota + platibanda metálica grafite coroando a caixa cênica
add_box(bm_terracota, tx - 0.8, ty + 0.6, 12.65, 8.12, 7.92, 0.32, ANG_EDIF, chanfro=0.03)
add_box(bm_metal, tx - 0.8, ty + 0.6, 13.55, 8.05, 7.85, 0.38, ANG_EDIF, chanfro=0.04)
# Brises metálicos verticais claros na fachada leste do teatro (voltada para a praça central)
for kb in range(-4, 5):
    bx, by = pt_rot(tx, ty, 5.55, kb * 1.05, ANG_EDIF)
    add_box(bm_branco, bx, by, 3.60, 0.42, 0.12, 4.20, ANG_EDIF)
# Janelas em fita e acesso térreo envidraçado do Teatro
vx_t, vy_t = pt_rot(tx, ty, 5.45, 0.0, ANG_EDIF)
add_box(bm_vidro, vx_t, vy_t, 0.35, 0.22, 6.8, 2.95, ANG_EDIF)
# Marquise do foyer do Teatro
mx_t, my_t = pt_rot(tx, ty, 6.25, 0.0, ANG_EDIF)
add_box(bm_metal, mx_t, my_t, 3.35, 1.75, 7.6, 0.22, ANG_EDIF, chanfro=0.03)

# 3b) ESCOLA DE CULTURA E ARTES (Quadrante Norte / Nordeste — 2 pavimentos com passarelas e terracota!)
ex, ey = -0.2, 13.8
add_box(bm_branco, ex, ey, 0.265, 15.8, 7.2, 6.75, ANG_EDIF, chanfro=0.12)
# Painéis terracota-laranja setorizando as salas e estúdios
for dx_p in (-4.8, 4.8):
    px, py = pt_rot(ex, ey, dx_p, -3.55, ANG_EDIF)
    add_box(bm_terracota, px, py, 0.35, 4.8, 0.34, 6.45, ANG_EDIF, chanfro=0.04)
# Janelas em fita dos dois pavimentos (térreo e superior, incluindo lateral leste visível!)
for z_j in (1.25, 4.45):
    jx, jy = pt_rot(ex, ey, 0.0, -3.62, ANG_EDIF)
    add_box(bm_vidro, jx, jy, z_j, 14.2, 0.18, 1.65, ANG_EDIF)
    jx2, jy2 = pt_rot(ex, ey, 0.0, 3.62, ANG_EDIF)
    add_box(bm_vidro, jx2, jy2, z_j, 13.6, 0.18, 1.55, ANG_EDIF)
    jx3, jy3 = pt_rot(ex, ey, 7.92, 0.0, ANG_EDIF)
    add_box(bm_vidro, jx3, jy3, z_j, 0.18, 5.2, 1.55, ANG_EDIF)
# Painel vertical terracota na lateral leste da Escola
px_el, py_el = pt_rot(ex, ey, 7.95, 2.35, ANG_EDIF)
add_box(bm_terracota, px_el, py_el, 0.35, 0.24, 1.8, 6.45, ANG_EDIF, chanfro=0.03)
# Varanda / passarela corrida no 2º pavimento voltada para a praça central + guarda-corpo metálico
vx_e, vy_e = pt_rot(ex, ey, 0.0, -4.45, ANG_EDIF)
add_box(bm_concreto, vx_e, vy_e, 3.40, 15.6, 1.75, 0.24, ANG_EDIF, chanfro=0.03)
gx_e, gy_e = pt_rot(ex, ey, 0.0, -5.25, ANG_EDIF)
add_box(bm_metal, gx_e, gy_e, 4.55, 15.6, 0.10, 0.10, ANG_EDIF)
add_box(bm_metal, gx_e, gy_e, 4.05, 15.6, 0.08, 0.08, ANG_EDIF)
for kp in range(-3, 4):
    px, py = pt_rot(ex, ey, kp * 2.4, -5.25, ANG_EDIF)
    add_cilindro(bm_metal, px, py, 0.265, 0.10, 0.10, 4.35, segs=6)
# Platibanda superior da Escola
add_box(bm_metal, ex, ey, 7.00, 16.0, 7.4, 0.26, ANG_EDIF, chanfro=0.03)

# 3c) BIBLIOTECA CRISTINA POETA / MIDIATECA (Quadrante Leste / Sudeste — vidros escuros + brises ocre!)
bx_l, by_l = 9.4, 1.8
add_box(bm_branco, bx_l, by_l, 0.265, 7.4, 10.6, 5.85, ANG_EDIF, chanfro=0.12)
# Faixa superior em destaque ocre-amarelo + janelas amplas de vidro escuro
add_box(bm_ocre, bx_l, by_l, 5.35, 7.65, 10.85, 0.85, ANG_EDIF, chanfro=0.05)
# Vidraça dupla (oeste para a praça central, leste para o estacionamento) + vitrine na face sul voltada à Praça!
for su_b in (-1, 1):
    vx, vy = pt_rot(bx_l, by_l, su_b * 3.72, 0.0, ANG_EDIF)
    add_box(bm_vidro, vx, vy, 0.95, 0.18, 9.0, 3.95, ANG_EDIF)
    # Brises verticais ocre-amarelo ritmados filtrando o sol tropical
    for kb in range(-4, 5):
        brx, bry = pt_rot(bx_l, by_l, su_b * 3.95, kb * 1.05, ANG_EDIF)
        add_box(bm_ocre, brx, bry, 0.90, 0.36, 0.11, 4.45, ANG_EDIF)
# Face sul da Biblioteca (antes cega na vista frontal!): janelão em fita + 4 brises ocre verticais!
vxs, vys = pt_rot(bx_l, by_l, 0.0, -5.32, ANG_EDIF)
add_box(bm_vidro, vxs, vys, 1.15, 5.4, 0.18, 3.65, ANG_EDIF)
for kb in (-2, -1, 0, 1, 2):
    brx, bry = pt_rot(bx_l, by_l, kb * 1.15, -5.52, ANG_EDIF)
    add_box(bm_ocre, brx, bry, 1.05, 0.12, 0.34, 4.25, ANG_EDIF)

# 3d) GALERIA DE ARTES & RECEPÇÃO (Quadrante Sudoeste / Frente Sul — mural comunitário + entrada!)
gx_s, gy_s = -10.8, -8.4
add_box(bm_concreto, gx_s, gy_s, 0.265, 10.4, 5.8, 5.05, ANG_EDIF, chanfro=0.12)
# Painel arquitetônico vermelho-barro na lateral oeste e testeira
add_box(bm_vermelho, gx_s - 0.15, gy_s, 4.65, 10.65, 6.05, 0.72, ANG_EDIF, chanfro=0.05)
# Vitrine envidraçada voltada para o pátio central
vx_g, vy_g = pt_rot(gx_s, gy_s, 0.0, 2.92, ANG_EDIF)
add_box(bm_vidro, vx_g, vy_g, 0.75, 8.2, 0.18, 3.35, ANG_EDIF)
# Marquise acolhedora voltada para o acesso frontal sul (Rua Três Corações)
mx_g, my_g = pt_rot(gx_s, gy_s, 0.0, -3.75, ANG_EDIF)
add_box(bm_metal, mx_g, my_g, 3.55, 9.6, 1.85, 0.20, ANG_EDIF, chanfro=0.03)
for dx_m in (-4.2, 0.0, 4.2):
    pmx, pmy = pt_rot(gx_s, gy_s, dx_m, -4.45, ANG_EDIF)
    add_cilindro(bm_metal, pmx, pmy, 0.265, 0.09, 0.09, 3.30, segs=6)


# ——— 4. PRAÇA CENTRAL COBERTA: PISO GEOMÉTRICO, PALCO PERMANENTE E ARQUIBANCADA DE ARENA ———

# Piso gráfico geométrico central sob a abertura zenital
add_box(bm_piso_g1, ARENA_CX - 2.6, ARENA_CY - 0.6, 0.265, 4.8, 8.6, 0.03, ANG_EDIF)
add_box(bm_piso_g2, ARENA_CX + 2.8, ARENA_CY + 0.4, 0.265, 4.4, 7.6, 0.03, ANG_EDIF)

# Palco Permanente (6.2 x 3.8 m, z = 0.265 a 0.96 m) + Grid Metálico de Iluminação Cênica!
plx, ply = pt_rot(ARENA_CX, ARENA_CY, 0.0, 3.2, ANG_EDIF)
add_box(bm_palco, plx, ply, 0.265, 6.4, 3.8, 0.72, ANG_EDIF, chanfro=0.05)
# Escadinha lateral do palco
ex_p, ey_p = pt_rot(plx, ply, 3.55, 0.0, ANG_EDIF)
add_box(bm_concreto, ex_p, ey_p, 0.265, 0.75, 1.8, 0.38, ANG_EDIF)
# Painel cenográfico de fundo azul-petróleo
fx_p, fy_p = pt_rot(plx, ply, 0.0, 1.75, ANG_EDIF)
add_box(bm_azul_teatro, fx_p, fy_p, 0.98, 5.8, 0.26, 3.45, ANG_EDIF, chanfro=0.03)
# Pórtico / Truss metálico de iluminação cênica sobre o palco
for dx_tr in (-2.9, 2.9):
    for dy_tr in (-1.55, 1.55):
        tx_p, ty_p = pt_rot(plx, ply, dx_tr, dy_tr, ANG_EDIF)
        add_cilindro(bm_metal, tx_p, ty_p, 0.98, 0.08, 0.08, 4.20, segs=6)
p_tr1 = Vector((*pt_rot(plx, ply, -2.9, -1.55, ANG_EDIF), 5.15))
p_tr2 = Vector((*pt_rot(plx, ply, 2.9, -1.55, ANG_EDIF), 5.15))
p_tr3 = Vector((*pt_rot(plx, ply, 2.9, 1.55, ANG_EDIF), 5.15))
p_tr4 = Vector((*pt_rot(plx, ply, -2.9, 1.55, ANG_EDIF), 5.15))
add_barra(bm_metal, p_tr1, p_tr2, 0.14, 0.14)
add_barra(bm_metal, p_tr3, p_tr4, 0.14, 0.14)
add_barra(bm_metal, p_tr1, p_tr4, 0.12, 0.12)
add_barra(bm_metal, p_tr2, p_tr3, 0.12, 0.12)
# 5 refletores cênicos pendurados na barra frontal do grid
for dx_rf in (-2.0, -1.0, 0.0, 1.0, 2.0):
    rx_p, ry_p = pt_rot(plx, ply, dx_rf, -1.55, ANG_EDIF)
    add_box(bm_ocre, rx_p, ry_p, 4.86, 0.24, 0.30, 0.22, ANG_EDIF)

# Arquibancada Escalonada (Teatro de Arena — 5 degraus largos de concreto com assentos coloridos!)
for deg in range(5):
    larg_d = 9.4 + deg * 0.9
    dy_d = -1.6 - deg * 1.15
    h_d = 0.42 + deg * 0.42
    ax, ay = pt_rot(ARENA_CX, ARENA_CY, 0.0, dy_d, ANG_EDIF)
    add_box(bm_concreto, ax, ay, 0.265, larg_d, 1.10, h_d, ANG_EDIF, chanfro=0.04)
    # Faixa de assento colorida alternando terracota e ocre
    mat_ass = bm_terracota if deg % 2 == 0 else bm_ocre
    add_box(mat_ass, ax, ay, 0.265 + h_d, larg_d - 0.24, 0.55, 0.08, ANG_EDIF, chanfro=0.02)


# ——— 5. ESTAÇÃO BICICLETAR Nº 192 (node/8511492842) E ANEXO NORTE (way/1169892733) ———

# Estação Bicicletar em frente ao CCBJ
bx_bk, by_bk = PT_BICICLETAR
add_box(bm_concreto, bx_bk, by_bk, 0.265, 5.2, 1.6, 0.12, ANG_RUA, chanfro=0.03)
# Totem laranja-Bicicletar
tx_bk, ty_bk = pt_rot(bx_bk, by_bk, -2.1, 0.0, ANG_RUA)
add_box(bm_bicicletar, tx_bk, ty_bk, 0.38, 0.36, 0.52, 2.15, ANG_RUA, chanfro=0.04)
# 6 bicicletas estilizadas alinhadas nas docas
for kb in range(6):
    dx_b = -1.2 + kb * 0.72
    kx, ky = pt_rot(bx_bk, by_bk, dx_b, 0.0, ANG_RUA)
    add_box(bm_bicicletar, kx, ky, 0.68, 0.14, 1.05, 0.46, ANG_RUA, chanfro=0.02)
    add_box(bm_metal, kx, ky, 0.38, 0.10, 1.18, 0.32, ANG_RUA)

# Anexo / Guarita Norte (way/1169892733)
criar_poligono_2d_extrudado(bm_branco, PTS_ANEXO_N, 0.265, 2.35)
ax_n = sum(p[0] for p in PTS_ANEXO_N) / len(PTS_ANEXO_N)
ay_n = sum(p[1] for p in PTS_ANEXO_N) / len(PTS_ANEXO_N)
add_box(bm_metal, ax_n, ay_n, 2.60, 4.0, 3.0, 0.22, math.radians(-24.0), chanfro=0.03)


# ——— Criação dos Objetos Nomeados na Cena ———

novo_objeto_bmesh("CCBJ_Concreto_Volumes", bm_concreto, MAT_CONCRETO)
novo_objeto_bmesh("CCBJ_Alvenaria_Branca", bm_branco, MAT_BRANCO)
novo_objeto_bmesh("CCBJ_Teatro_Marcus_Miranda_Azul", bm_azul_teatro, MAT_AZUL_TEATRO)
novo_objeto_bmesh("CCBJ_Paineis_Terracota_Laranja", bm_terracota, MAT_TERRACOTA)
novo_objeto_bmesh("CCBJ_Brises_Assentos_Ocre", bm_ocre, MAT_OCRE)
novo_objeto_bmesh("CCBJ_Galeria_Vermelho_Barro", bm_vermelho, MAT_VERMELHO)
novo_objeto_bmesh("CCBJ_Estrutura_Metalica_Grafite", bm_metal, MAT_METAL_GRAFITE)
novo_objeto_bmesh("CCBJ_Cobertura_Nervuras", bm_cobertura_det, MAT_COBERTURA_NERV)
novo_objeto_bmesh("CCBJ_Vidros_Fachadas", bm_vidro, MAT_VIDRO)
novo_objeto_bmesh("CCBJ_Esplanada_Praca_Piso", bm_esplanada, MAT_PISO_ESPLANADA)
novo_objeto_bmesh("CCBJ_Piso_Geometrico_Terracota", bm_piso_g1, MAT_PISO_GEOM_1)
novo_objeto_bmesh("CCBJ_Piso_Geometrico_Azul", bm_piso_g2, MAT_PISO_GEOM_2)
novo_objeto_bmesh("CCBJ_Palco_Permanente", bm_palco, MAT_PALCO)
novo_objeto_bmesh("Entorno_Rua_Estacionamento_Asfalto", bm_asfalto, MAT_ASFALTO)
novo_objeto_bmesh("Entorno_Faixas_Sinalizacao", bm_faixa, MAT_FAIXA)
novo_objeto_bmesh("Entorno_Estacao_Bicicletar", bm_bicicletar, MAT_BICICLETAR)
novo_objeto_bmesh("Praca_Sul_Pergolado", bm_pergolado, MAT_PERGOLADO)


# ——— Exportador GLB Limpo (Y-up Three.js, filtro de triângulos degenerados, diagnóstico completo) ———

def exportar_glb_cena(caminho: str):
    dg = bpy.context.evaluated_depsgraph_get()
    mats_lista = []
    mat_idx_map = {}

    def registrar_mat(m):
        nome = m.name if m else "Mat_Padrao"
        if nome in mat_idx_map:
            return mat_idx_map[nome]
        idx = len(mats_lista)
        mats_lista.append(m)
        mat_idx_map[nome] = idx
        return idx

    gltf_materials, gltf_meshes, gltf_nodes, gltf_accessors, gltf_views = [], [], [], [], []
    bin_partes = []
    bin_len = 0

    def anexar_buffer(dados: bytes, target):
        nonlocal bin_len
        pad = (4 - (len(dados) % 4)) % 4
        if pad:
            dados = dados + (b"\x00" * pad)
        idx = len(gltf_views)
        view = {"buffer": 0, "byteOffset": bin_len, "byteLength": len(dados)}
        if target is not None:
            view["target"] = target
        gltf_views.append(view)
        bin_partes.append(dados)
        bin_len += len(dados)
        return idx

    r_max, y_min, y_max, total_tris = 0.0, 1e9, -1e9, 0

    for obj in cena.objects:
        if obj.type not in {"MESH", "CURVE", "SURFACE", "META"}:
            continue
        obj_eval = obj.evaluated_get(dg)
        me = obj_eval.to_mesh()
        if not me or len(me.polygons) == 0:
            obj_eval.to_mesh_clear()
            continue
        me.calc_loop_triangles()
        mw = obj.matrix_world
        normal_mat = mw.to_3x3().inverted_safe().transposed()

        por_mat = {}
        for tri in me.loop_triangles:
            por_mat.setdefault(tri.material_index, []).append(tri)

        primitivas = []
        for slot_idx, tris in por_mat.items():
            mat_bl = me.materials[slot_idx] if slot_idx < len(me.materials) else None
            g_mat_idx = registrar_mat(mat_bl)
            v_map, pos_list, nor_list, indices = {}, [], [], []

            for tri in tris:
                pts_tri = []
                nrs_tri = []
                for loop_i in tri.loops:
                    v_bl = mw @ me.vertices[me.loops[loop_i].vertex_index].co
                    n_bl = (normal_mat @ me.corner_normals[loop_i].vector).normalized()
                    if n_bl.length < 0.5:
                        n_bl = Vector((0.0, 0.0, 1.0))
                    px, py, pz = float(v_bl.x), float(v_bl.z), float(-v_bl.y)
                    nx, ny, nz = float(n_bl.x), float(n_bl.z), float(-n_bl.y)
                    pts_tri.append((px, py, pz))
                    nrs_tri.append((nx, ny, nz))

                ux, uy, uz = pts_tri[1][0] - pts_tri[0][0], pts_tri[1][1] - pts_tri[0][1], pts_tri[1][2] - pts_tri[0][2]
                vx, vy, vz = pts_tri[2][0] - pts_tri[0][0], pts_tri[2][1] - pts_tri[0][1], pts_tri[2][2] - pts_tri[0][2]
                area2 = math.hypot(uy * vz - uz * vy, math.hypot(uz * vx - ux * vz, ux * vy - uy * vx))
                if area2 < 1e-6:
                    continue

                for (px, py, pz), (nx, ny, nz) in zip(pts_tri, nrs_tri):
                    r_max = max(r_max, math.hypot(px, pz))
                    y_min = min(y_min, py)
                    y_max = max(y_max, py)
                    chave = (round(px, 5), round(py, 5), round(pz, 5), round(nx, 4), round(ny, 4), round(nz, 4))
                    vi = v_map.get(chave)
                    if vi is None:
                        vi = len(pos_list)
                        v_map[chave] = vi
                        pos_list.append((px, py, pz))
                        nor_list.append((nx, ny, nz))
                    indices.append(vi)

            if not indices:
                continue
            total_tris += len(indices) // 3
            min_p = [min(p[k] for p in pos_list) for k in range(3)]
            max_p = [max(p[k] for p in pos_list) for k in range(3)]

            bv_pos = anexar_buffer(struct.pack(f"<{len(pos_list) * 3}f", *(c for p in pos_list for c in p)), 34962)
            acc_pos = len(gltf_accessors)
            gltf_accessors.append({"bufferView": bv_pos, "componentType": 5126, "count": len(pos_list), "type": "VEC3", "min": min_p, "max": max_p})

            bv_nor = anexar_buffer(struct.pack(f"<{len(nor_list) * 3}f", *(c for n in nor_list for c in n)), 34962)
            acc_nor = len(gltf_accessors)
            gltf_accessors.append({"bufferView": bv_nor, "componentType": 5126, "count": len(nor_list), "type": "VEC3"})

            bv_idx = anexar_buffer(struct.pack(f"<{len(indices)}I", *indices), 34963)
            acc_idx = len(gltf_accessors)
            gltf_accessors.append({"bufferView": bv_idx, "componentType": 5125, "count": len(indices), "type": "SCALAR"})

            primitivas.append({"attributes": {"POSITION": acc_pos, "NORMAL": acc_nor}, "indices": acc_idx, "material": g_mat_idx, "mode": 4})

        obj_eval.to_mesh_clear()
        if primitivas:
            m_idx = len(gltf_meshes)
            gltf_meshes.append({"name": obj.data.name if obj.data else obj.name, "primitives": primitivas})
            gltf_nodes.append({"name": obj.name, "mesh": m_idx})

    for m in mats_lista:
        cor, rough, metal = [0.8, 0.8, 0.8, 1.0], 0.85, 0.0
        nome_m = m.name if m else "Mat_Padrao"
        ds = bool(m.get("double_sided_export", False)) if m else False
        if m and m.use_nodes:
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                c = bsdf.inputs["Base Color"].default_value
                cor = [round(float(c[0]), 5), round(float(c[1]), 5), round(float(c[2]), 5), 1.0]
                rough = round(float(bsdf.inputs["Roughness"].default_value), 4)
                metal = round(float(bsdf.inputs["Metallic"].default_value), 4)
        gltf_materials.append({
            "name": nome_m,
            "pbrMetallicRoughness": {"baseColorFactor": cor, "metallicFactor": metal, "roughnessFactor": rough},
            "doubleSided": ds,
        })

    gltf_json = {
        "asset": {"version": "2.0", "generator": "Blender-4.3-Mastercraft"},
        "scene": 0,
        "scenes": [{"name": "Cena_CCBJ", "nodes": list(range(len(gltf_nodes)))}],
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

    print(f"[ccbj.py] OK: {os.path.getsize(caminho)//1024} KB bruto, {total_tris} tris, {len(gltf_meshes)} malhas, {len(gltf_materials)} mats, rMax={r_max:.2f}m, y=[{y_min:.2f}, {y_max:.2f}]m")


os.makedirs("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas", exist_ok=True)
exportar_glb_cena("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas/ccbj.glb")
