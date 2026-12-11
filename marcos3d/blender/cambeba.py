"""
Construção 3D de alta fidelidade do Centro Administrativo Governador Virgílio Távora (cambeba)
em Blender 4.3.2.
Coordenadas em metros: +X = Leste, +Y = Norte, +Z = Cima (exportado com export_yup=True para Three.js).
Base assentada em Z = 0.0, todo o conteúdo estritamente dentro do raio <= 33.15 m.
Implantação fiel ao OpenStreetMap (X0 = -48.0, Y0 = +110.0, K = 0.074).
"""

import bpy
import bmesh
import json
import math
import os
import struct
from mathutils import Vector, Matrix

# 1. Limpar cena inicial
bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

RAIO_DISCO = 33.10
Z_SOLO = 0.28  # espessura do disco-terreno (base exatamente em Z = 0.0)


def criar_material(nome: str, hex_cor: str, roughness: float = 0.85, metallic: float = 0.0) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=nome)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    h = hex_cor.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))

    def srgb_to_lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    bsdf.inputs["Base Color"].default_value = (srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b), 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


# Paleta PBR modernista cearense (sem EnvMap -> metallic <= 0.38)
MATS = {
    "grama": criar_material("Mat_Terreno_Grama_ARIE", "#5f8541", 0.92, 0.0),
    "grama_clara": criar_material("Mat_Terreno_Gramado_Campus", "#73984f", 0.90, 0.0),
    "grama_mata": criar_material("Mat_Terreno_Subbosque", "#4c6e35", 0.94, 0.0),
    "borda": criar_material("Mat_Terreno_Borda_Disco", "#d4cec3", 0.88, 0.0),
    "margem_riacho": criar_material("Mat_Riacho_Margem", "#526f43", 0.92, 0.0),
    "asfalto": criar_material("Mat_Vias_Asfalto", "#454951", 0.88, 0.0),
    "meio_fio": criar_material("Mat_Vias_MeioFio", "#dedad0", 0.84, 0.0),
    "faixa_viaria": criar_material("Mat_Vias_Sinalizacao", "#ece8dc", 0.78, 0.0),
    "cariri": criar_material("Mat_Praca_Pedra_Cariri", "#e4dbc7", 0.84, 0.0),
    "piso_cinza": criar_material("Mat_Estacionamento_Piso", "#9c9f9f", 0.88, 0.0),
    "concreto_claro": criar_material("Mat_Concreto_Modernista_Claro", "#d3cec4", 0.82, 0.02),
    "concreto_medio": criar_material("Mat_Concreto_Aparente", "#bbb5aa", 0.85, 0.02),
    "brise_terracota": criar_material("Mat_Brise_Terracota_Bronze", "#8c5438", 0.68, 0.10),
    "brise_claro": criar_material("Mat_Brise_Concreto_Claro", "#dfd9ce", 0.78, 0.04),
    "alvenaria_mp": criar_material("Mat_Fachada_Branca_MPCE", "#e9e6df", 0.80, 0.02),
    "vidro": criar_material("Mat_Fachada_Vidro_Ardosia", "#243d4f", 0.20, 0.18),
    "teto_imper": criar_material("Mat_Cobertura_Laje", "#7e8280", 0.88, 0.02),
    "escultura_prata": criar_material("Mat_Escultura_Metal_Prata", "#dce2e8", 0.28, 0.38),
    "sombreamento": criar_material("Mat_Carport_Tela_Azul", "#345e8f", 0.65, 0.08),
    "metal_escuro": criar_material("Mat_Estrutura_Metalica", "#586069", 0.45, 0.30),
    "bandeira_verde": criar_material("Mat_Bandeira_Verde", "#2b8a44", 0.78, 0.0),
    "bandeira_azul": criar_material("Mat_Bandeira_Azul", "#2557a7", 0.78, 0.0),
}

GRUPOS: dict[str, tuple[bpy.types.Material, bmesh.types.BMesh]] = {}


def obter_bm(nome_obj: str, chave_mat: str) -> bmesh.types.BMesh:
    if nome_obj not in GRUPOS:
        GRUPOS[nome_obj] = (MATS[chave_mat], bmesh.new())
    return GRUPOS[nome_obj][1]


def clip_no_disco(x: float, y: float, r_max: float = RAIO_DISCO - 0.16) -> tuple[float, float]:
    r = math.hypot(x, y)
    if r > r_max and r > 1e-6:
        f = r_max / r
        return (x * f, y * f)
    return (x, y)


def poly_area2(pts: list[tuple[float, float]]) -> float:
    a = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        a += x1 * y2 - x2 * y1
    return a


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


def extrudar_planta(
    bm: bmesh.types.BMesh,
    pts: list[tuple[float, float]],
    z0: float,
    z1: float,
    chanfro: float = 0.0,
    fechar_base: bool = True,
    clip_raio: float | None = RAIO_DISCO - 0.14,
):
    pts_c = [clip_no_disco(x, y, clip_raio) if clip_raio else (x, y) for (x, y) in pts]
    pts_c = garantir_ccw(pts_c)
    if len(pts_c) < 3 or z1 <= z0 + 1e-5:
        return
    v_base = [bm.verts.new((x, y, z0)) for (x, y) in pts_c]
    v_topo = [bm.verts.new((x, y, z1)) for (x, y) in pts_c]
    n = len(pts_c)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v_base[i], v_base[j], v_topo[j], v_topo[i]))
    f_topo = bm.faces.new(v_topo)
    if fechar_base:
        bm.faces.new(list(reversed(v_base)))
    if chanfro > 0.002:
        arestas_topo = list(f_topo.edges)
        bmesh.ops.bevel(
            bm,
            geom=arestas_topo,
            offset=min(chanfro, (z1 - z0) * 0.35),
            segments=1,
            profile=0.5,
            affect="EDGES",
        )


def adicionar_caixa(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    z0: float,
    lx: float,
    ly: float,
    alt: float,
    ang_rad: float = 0.0,
    chanfro: float = 0.0,
):
    c, s = math.cos(ang_rad), math.sin(ang_rad)
    hx, hy = lx * 0.5, ly * 0.5
    cantos = [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)]
    pts = [(cx + x * c - y * s, cy + x * s + y * c) for (x, y) in cantos]
    extrudar_planta(bm, pts, z0, z0 + alt, chanfro=chanfro, fechar_base=True)


def adicionar_cilindro(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    z0: float,
    r_base: float,
    r_topo: float,
    alt: float,
    segs: int = 16,
    chanfro: float = 0.0,
):
    pts_b = []
    pts_t = []
    for i in range(segs):
        a = (i * 2.0 * math.pi) / segs
        ca, sa = math.cos(a), math.sin(a)
        pts_b.append(bm.verts.new((cx + r_base * ca, cy + r_base * sa, z0)))
        pts_t.append(bm.verts.new((cx + r_topo * ca, cy + r_topo * sa, z0 + alt)))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((pts_b[i], pts_b[j], pts_t[j], pts_t[i]))
    f_topo = bm.faces.new(pts_t)
    bm.faces.new(list(reversed(pts_b)))
    if chanfro > 0.002:
        bmesh.ops.bevel(
            bm,
            geom=list(f_topo.edges),
            offset=min(chanfro, alt * 0.35),
            segments=1,
            profile=0.5,
            affect="EDGES",
        )


def adicionar_anel(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    z0: float,
    z1: float,
    r_in: float,
    r_out: float,
    segs: int = 32,
):
    vb_in, vt_in, vb_out, vt_out = [], [], [], []
    for i in range(segs):
        a = (i * 2.0 * math.pi) / segs
        ca, sa = math.cos(a), math.sin(a)
        vb_in.append(bm.verts.new((cx + r_in * ca, cy + r_in * sa, z0)))
        vt_in.append(bm.verts.new((cx + r_in * ca, cy + r_in * sa, z1)))
        vb_out.append(bm.verts.new((cx + r_out * ca, cy + r_out * sa, z0)))
        vt_out.append(bm.verts.new((cx + r_out * ca, cy + r_out * sa, z1)))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((vb_out[i], vb_out[j], vt_out[j], vt_out[i]))
        bm.faces.new((vb_in[j], vb_in[i], vt_in[i], vt_in[j]))
        bm.faces.new((vt_in[i], vt_out[i], vt_out[j], vt_in[j]))
        bm.faces.new((vb_out[i], vb_in[i], vb_in[j], vb_out[j]))


def adicionar_barra_3d(bm: bmesh.types.BMesh, p0: Vector, p1: Vector, largura: float, espessura: float):
    """Cria uma barra prismática retangular conectando exatamente p0 a p1."""
    d = p1 - p0
    comp = d.length
    if comp < 1e-4:
        return
    eixo_z = d.normalized()
    ref = Vector((0.0, 0.0, 1.0)) if abs(eixo_z.z) < 0.92 else Vector((1.0, 0.0, 0.0))
    eixo_x = ref.cross(eixo_z).normalized()
    eixo_y = eixo_z.cross(eixo_x).normalized()
    hx, hy = largura * 0.5, espessura * 0.5
    off = [
        -eixo_x * hx - eixo_y * hy,
        eixo_x * hx - eixo_y * hy,
        eixo_x * hx + eixo_y * hy,
        -eixo_x * hx + eixo_y * hy,
    ]
    v0 = [bm.verts.new(p0 + o) for o in off]
    v1 = [bm.verts.new(p1 + o) for o in off]
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((v0[i], v0[j], v1[j], v1[i]))
    bm.faces.new(list(reversed(v0)))
    bm.faces.new(v1)


def adicionar_faixa_polilinha(
    bm: bmesh.types.BMesh,
    pts: list[tuple[float, float]],
    largura: float,
    z0: float,
    z1: float,
    clip_raio: float = RAIO_DISCO - 0.22,
):
    """Extruda uma faixa viária suave ao longo de uma polilinha com miters seguros."""
    if len(pts) < 2:
        return
    hw = largura * 0.5
    esq, dir_ = [], []
    n = len(pts)
    for i in range(n):
        p = pts[i]
        if i == 0:
            dx, dy = pts[1][0] - p[0], pts[1][1] - p[1]
            l = math.hypot(dx, dy) or 1.0
            nx, ny = -dy / l, dx / l
        elif i == n - 1:
            dx, dy = p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]
            l = math.hypot(dx, dy) or 1.0
            nx, ny = -dy / l, dx / l
        else:
            dx1, dy1 = p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]
            l1 = math.hypot(dx1, dy1) or 1.0
            dx2, dy2 = pts[i + 1][0] - p[0], pts[i + 1][1] - p[1]
            l2 = math.hypot(dx2, dy2) or 1.0
            n1x, n1y = -dy1 / l1, dx1 / l1
            n2x, n2y = -dy2 / l2, dx2 / l2
            bx, by = n1x + n2x, n1y + n2y
            bl = math.hypot(bx, by)
            if bl < 1e-4:
                nx, ny = n1x, n1y
            else:
                nx, ny = bx / bl, by / bl
                dot = max(0.55, nx * n1x + ny * n1y)
                nx /= dot
                ny /= dot
        esq.append(clip_no_disco(p[0] + nx * hw, p[1] + ny * hw, clip_raio))
        dir_.append(clip_no_disco(p[0] - nx * hw, p[1] - ny * hw, clip_raio))

    for i in range(n - 1):
        quad = [dir_[i], dir_[i + 1], esq[i + 1], esq[i]]
        if abs(poly_area2(quad)) < 1e-4:
            continue
        extrudar_planta(bm, quad, z0, z1, chanfro=0.0, fechar_base=True, clip_raio=clip_raio)


def rot_pt(cx: float, cy: float, lx: float, ly: float, ang: float) -> tuple[float, float]:
    c, s = math.cos(ang), math.sin(ang)
    return (cx + lx * c - ly * s, cy + lx * s + ly * c)


# ==============================================================================
# 2. DISCO CIRCULAR DE TERRENO DA ARIE DO CAMBEBA + RIACHO DA LEVADA
# ==============================================================================
def construir_terreno():
    # Anel/borda perimetral clara chanfrada (assentada exatamente em Z = 0.0)
    bm_borda = obter_bm("Terreno_Borda_Circular", "borda")
    adicionar_cilindro(bm_borda, 0.0, 0.0, 0.0, RAIO_DISCO, RAIO_DISCO - 0.08, Z_SOLO - 0.03, segs=64, chanfro=0.04)

    # Gramado principal ARIE do Cambeba cobrindo o disco
    bm_grama = obter_bm("Terreno_Disco_ARIE", "grama")
    adicionar_cilindro(bm_grama, 0.0, 0.0, 0.04, RAIO_DISCO - 0.24, RAIO_DISCO - 0.28, Z_SOLO - 0.04, segs=64, chanfro=0.02)

    # Clareiras/gramados aparados ao redor dos edifícios do campus (variação sutil de cor)
    bm_clara = obter_bm("Terreno_Gramado_Campus", "grama_clara")
    clareiras = [
        (11.0, -4.5, 11.5, 9.5, math.radians(23)),    # setor TJCE / SEPLAG
        (-13.5, -6.5, 10.5, 8.0, math.radians(23)),  # setor SEDUC / Seinfra / Convivência
        (-4.8, 9.8, 8.8, 6.2, math.radians(23)),     # setor SEMACE / MPCE
        (-17.6, 21.5, 5.4, 5.4, 0.0),                # entorno da rotatória
    ]
    for cx, cy, rx, ry, ang in clareiras:
        pts = []
        for i in range(24):
            a = (i * 2.0 * math.pi) / 24
            pts.append(rot_pt(cx, cy, rx * math.cos(a), ry * math.sin(a), ang))
        extrudar_planta(bm_clara, pts, Z_SOLO - 0.02, Z_SOLO + 0.015, clip_raio=RAIO_DISCO - 0.35)

    # Sub-bosque mais denso nas bordas sul/leste/oeste (ARIE preservada)
    bm_mata = obter_bm("Terreno_Subbosque_ARIE", "grama_mata")
    bosques = [
        (18.0, 14.5, 11.5, 7.5, -0.35),
        (-22.5, 6.0, 8.5, 10.5, 0.2),
        (-14.0, -22.5, 11.0, 7.0, 0.15),
        (22.5, -18.5, 9.5, 8.0, -0.25),
    ]
    for cx, cy, rx, ry, ang in bosques:
        pts = []
        for i in range(20):
            a = (i * 2.0 * math.pi) / 20
            pts.append(rot_pt(cx, cy, rx * math.cos(a), ry * math.sin(a), ang))
        extrudar_planta(bm_mata, pts, Z_SOLO - 0.02, Z_SOLO + 0.014, clip_raio=RAIO_DISCO - 0.35)

    # Margem orgânica do Riacho da Levada + Lagoa Sul (recebe fab.agua() no R3F em y = Z_SOLO + 0.05)
    bm_margem = obter_bm("Riacho_Levada_Margem", "margem_riacho")
    # Lagoa natural sul (entre SEDUC, Convivência e Praça da Justiça)
    lagoa_pts = [
        (-5.6, -15.5), (-4.2, -18.2), (-2.1, -18.8), (-0.4, -17.3),
        (0.2, -14.2), (-0.7, -11.2), (-2.1, -9.8), (-4.0, -10.5),
        (-5.5, -12.6),
    ]
    extrudar_planta(bm_margem, lagoa_pts, Z_SOLO - 0.02, Z_SOLO + 0.035)
    # Leito norte-sul do Riacho da Levada (seguindo way/781397010 e way/505838212)
    riacho_sul = [(-1.4, -31.8), (-2.0, -25.0), (-2.8, -21.0), (-2.6, -18.0)]
    riacho_meio = [(-2.0, -10.6), (-1.4, -7.8), (-0.4, -5.2), (0.8, -2.5), (1.7, 1.2), (3.4, 4.6), (5.5, 8.2), (8.2, 11.8), (11.6, 16.4)]
    adicionar_faixa_polilinha(bm_margem, riacho_sul, 1.65, Z_SOLO - 0.02, Z_SOLO + 0.032)
    adicionar_faixa_polilinha(bm_margem, riacho_meio, 1.45, Z_SOLO - 0.02, Z_SOLO + 0.032)


# ==============================================================================
# 3. SISTEMA VIÁRIO REAL (OSM) + ROTATÓRIA MONUMENTAL + ESTACIONAMENTOS
# ==============================================================================
def construir_vias_e_pracas():
    bm_asf = obter_bm("Vias_Asfalto_Cambeba", "asfalto")
    bm_mf = obter_bm("Vias_MeioFio_Cambeba", "meio_fio")
    bm_fx = obter_bm("Vias_Faixas_Sinalizacao", "faixa_viaria")
    bm_car = obter_bm("Pracas_Esplanadas_Cariri", "cariri")
    bm_piso = obter_bm("Estacionamentos_Piso", "piso_cinza")

    z_mf = Z_SOLO + 0.036
    z_asf = Z_SOLO + 0.052
    z_fx = Z_SOLO + 0.060

    def suavizar_polilinha(pts: list[tuple[float, float]], passos: int = 3) -> list[tuple[float, float]]:
        """Subdivisão de Chaikin para curvas viárias suaves de maquete."""
        cur = list(pts)
        for _ in range(passos):
            if len(cur) < 3:
                break
            nxt = [cur[0]]
            for i in range(len(cur) - 1):
                p0, p1 = cur[i], cur[i + 1]
                nxt.append((0.75 * p0[0] + 0.25 * p1[0], 0.75 * p0[1] + 0.25 * p1[1]))
                nxt.append((0.25 * p0[0] + 0.75 * p1[0], 0.25 * p0[1] + 0.75 * p1[1]))
            nxt.append(cur[-1])
            cur = nxt
        return cur

    def traca_via(pts: list[tuple[float, float]], larg: float, com_faixa: bool = True, suav: int = 2):
        pts_s = suavizar_polilinha(pts, suav) if suav > 0 else pts
        # Meio-fio branco ligeiramente mais largo sob as bordas; asfalto grafite acima no miolo
        adicionar_faixa_polilinha(bm_mf, pts_s, larg + 0.42, Z_SOLO - 0.02, z_mf)
        adicionar_faixa_polilinha(bm_asf, pts_s, larg, Z_SOLO - 0.01, z_asf)
        if com_faixa:
            adicionar_faixa_polilinha(bm_fx, pts_s, 0.10, z_asf - 0.005, z_fx)

    # 1. Av. Ministro José Américo (borda norte, chegando à rotatória NW e seguindo para leste)
    av_oeste = [(-31.8, 13.0), (-26.8, 15.6), (-22.6, 17.8), (-19.8, 19.8)]
    av_leste = [(-14.6, 22.8), (-10.2, 23.8), (-3.5, 22.4), (4.5, 20.3), (13.5, 16.8), (22.8, 12.2), (31.8, 7.8)]
    traca_via(av_oeste, 2.15, True, 2)
    traca_via(av_leste, 2.15, True, 2)

    # 2. Rua General Afonso Albuquerque Lima — eixo principal saindo da rotatória NW em direção SE
    eixo_descida = [
        (-16.0, 18.4), (-14.5, 14.5), (-13.3, 10.2), (-12.0, 6.2),
        (-9.6, 2.8), (-6.2, -0.4), (-1.2, -4.6), (4.6, -9.2),
        (9.6, -13.6), (13.0, -18.5), (15.8, -22.2), (19.0, -21.4),
        (21.4, -18.2), (20.2, -15.6), (16.4, -16.2), (11.4, -13.5),
    ]
    traca_via(eixo_descida, 1.85, True, 2)

    # 3. Alça paralela de retorno / acesso norte ao MPCE e SEPLAG
    alca_mp = [
        (-13.3, 10.2), (-11.0, 10.8), (-8.5, 15.8), (-11.4, 20.6), (-14.8, 22.2),
    ]
    traca_via(alca_mp, 1.25, False, 2)

    # 4. Ramal Oeste (Av. Gen. Afonso Albuquerque Lima — entre Seinfra e SEDUC até estacionamento oeste)
    ramal_oeste = [(-6.2, -0.4), (-10.6, -3.2), (-15.4, -5.4), (-21.0, -7.8), (-25.2, -9.6)]
    traca_via(ramal_oeste, 1.35, False, 1)

    # 5. Ramal Leste (entre SEPLAG e TJCE seguindo para leste)
    ramal_leste = [(2.6, -7.6), (7.6, -5.6), (13.2, -3.4), (19.4, -0.9), (26.8, 2.2), (31.5, 4.2)]
    traca_via(ramal_leste, 1.35, False, 1)

    # 6. Ponte/pontilhão de concreto da via principal sobre o Riacho da Levada (perto de (-0.4, -5.2))
    bm_conc = obter_bm("Vias_Ponte_Riacho", "concreto_claro")
    ang_via = math.atan2(-4.2, 5.0)
    for lado in (-1.12, 1.12):
        px, py = rot_pt(-0.6, -5.1, 0.0, lado, ang_via)
        adicionar_caixa(bm_conc, px, py, Z_SOLO, 3.2, 0.22, 0.44, ang_rad=ang_via, chanfro=0.03)

    # 7. Rotatória Monumental (NW: centro = (-17.6, 21.5), fiel à ref-1.jpg!)
    rx, ry = -17.6, 21.5
    adicionar_anel(bm_mf, rx, ry, Z_SOLO - 0.02, z_mf, 2.22, 4.24, segs=40)
    adicionar_anel(bm_asf, rx, ry, Z_SOLO - 0.01, z_asf, 2.42, 4.02, segs=40)
    adicionar_anel(bm_fx, rx, ry, z_asf - 0.005, z_fx, 3.17, 3.27, segs=40)
    # Canteiro circular verde + passeio interno da rotatória
    bm_g_rot = obter_bm("Rotatoria_Canteiro_Grama", "grama_clara")
    adicionar_cilindro(bm_g_rot, rx, ry, Z_SOLO - 0.01, 2.34, 2.30, 0.14, segs=36, chanfro=0.03)
    adicionar_cilindro(bm_car, rx, ry, Z_SOLO + 0.10, 1.68, 1.64, 0.08, segs=32, chanfro=0.02)

    # 8. Praça da Justiça (entre TJCE, Corregedoria e CDI) + Esplanada do TJCE
    praca_justica = [
        (9.2, -10.4), (17.8, -6.7), (20.4, -12.6), (16.2, -15.3), (11.2, -13.1),
    ]
    extrudar_planta(bm_car, praca_justica, Z_SOLO - 0.01, Z_SOLO + 0.08, chanfro=0.02)

    # Esplanada central ligando SEPLAG, Centro de Convivência e MPCE
    esplanada_seplag = [
        (3.8, -3.5), (12.8, 0.3), (15.4, 2.4), (13.9, 4.2), (4.6, 0.3),
    ]
    extrudar_planta(bm_car, esplanada_seplag, Z_SOLO - 0.01, Z_SOLO + 0.07, chanfro=0.02)

    # Passeio do Centro de Convivência e ligação ao MPCE
    adicionar_caixa(bm_car, -5.6, -4.9, Z_SOLO - 0.01, 6.2, 5.0, 0.09, ang_rad=math.radians(31), chanfro=0.02)
    adicionar_caixa(bm_car, -2.8, 8.6, Z_SOLO - 0.01, 8.4, 6.8, 0.08, ang_rad=math.radians(23), chanfro=0.02)

    # Passarela de pedestres atravessando o Riacho da Levada ao sul da ponte viária
    adicionar_caixa(bm_car, -1.5, -8.6, Z_SOLO + 0.05, 2.8, 0.72, 0.10, ang_rad=math.radians(16), chanfro=0.02)

    # 9. Estacionamentos com pisos organizados + carports reais com PILARES apoiados no chão!
    # Estacionamento Oeste (SEDUC / Seinfra — way/514508539 + 4 carports reais!)
    adicionar_caixa(bm_piso, -15.4, -7.4, Z_SOLO - 0.01, 11.4, 4.2, 0.06, ang_rad=math.radians(23))
    # Estacionamento MPCE (lado leste/sul do MPCE)
    adicionar_caixa(bm_piso, 1.3, 8.8, Z_SOLO - 0.01, 4.4, 3.6, 0.06, ang_rad=math.radians(23))
    # Estacionamento SEPLAG (lado leste/norte)
    adicionar_caixa(bm_piso, 15.8, 1.0, Z_SOLO - 0.01, 7.2, 3.2, 0.06, ang_rad=math.radians(23))

    # Estruturas reais de sombreamento (carports com pilares metálicos apoiados no piso!)
    bm_metal = obter_bm("Estacionamentos_Estrutura_Pilares", "metal_escuro")
    bm_tela = obter_bm("Estacionamentos_Sombreamento_Azul", "sombreamento")

    def construir_carport(cx: float, cy: float, comp: float, larg: float, ang_deg: float):
        ang = math.radians(ang_deg)
        z_base = Z_SOLO + 0.05
        alt = 0.72
        # Pilares reais apoiados no piso ao longo da espinha central
        n_pil = max(3, int(round(comp / 1.35)) + 1)
        for i in range(n_pil):
            t = -0.45 + 0.90 * (i / (n_pil - 1))
            px, py = rot_pt(cx, cy, t * comp, 0.0, ang)
            adicionar_caixa(bm_metal, px, py, z_base, 0.09, 0.09, alt, ang_rad=ang)
            # Mão-francesa / travessa transversal
            adicionar_caixa(bm_metal, px, py, z_base + alt - 0.06, 0.07, larg * 0.88, 0.06, ang_rad=ang)
        # Longarina longitudinal
        adicionar_caixa(bm_metal, cx, cy, z_base + alt - 0.04, comp * 0.96, 0.08, 0.07, ang_rad=ang)
        # Tela de sombreamento chanfrada apoiada sobre a estrutura
        adicionar_caixa(bm_tela, cx, cy, z_base + alt + 0.01, comp, larg, 0.07, ang_rad=ang, chanfro=0.015)

    # 4 carports reais do estacionamento Seinfra/SEDUC (coordenadas OSM)
    construir_carport(-12.5, -6.6, 3.4, 0.68, 23.0)
    construir_carport(-12.9, -5.6, 3.4, 0.68, 23.0)
    construir_carport(-18.1, -9.0, 4.8, 0.68, 23.0)
    construir_carport(-18.5, -8.0, 4.8, 0.68, 23.0)
    # 2 carports no estacionamento do MPCE
    construir_carport(1.1, 9.5, 3.6, 0.68, 23.0)
    construir_carport(1.6, 8.3, 3.6, 0.68, 23.0)


# ==============================================================================
# 4. ESCULTURA MONUMENTAL DA ROTATÓRIA (FIEL À REF-1.JPG)
# ==============================================================================
def construir_escultura_rotatoria():
    """
    Reconstrução da icônica escultura vertical em zigue-zague/losangos metálicos prateados
    no centro da rotatória de entrada do Cambeba (pesquisa/cambeba/ref-1.jpg).
    """
    rx, ry = -17.6, 21.5
    z_base = Z_SOLO + 0.16

    bm_base = obter_bm("Escultura_Rotatoria_Base", "concreto_claro")
    bm_prata = obter_bm("Escultura_Rotatoria_Prata", "escultura_prata")

    # Mureta circular do espelho d'água da rotatória (água colocada no R3F em z_base + 0.12)
    adicionar_anel(bm_base, rx, ry, z_base - 0.02, z_base + 0.18, 1.18, 1.34, segs=32)
    # Pódio central escalonado em concreto claro
    adicionar_cilindro(bm_base, rx, ry, z_base - 0.02, 0.90, 0.86, 0.34, segs=24, chanfro=0.03)
    adicionar_caixa(bm_base, rx, ry, z_base + 0.30, 1.05, 1.05, 0.56, ang_rad=math.radians(23), chanfro=0.04)

    # Torre escultural prateada: 6 módulos losangulares/diamantes vazados empilhados em zigue-zague
    # Dois pares de fitas dobradas em planos cruzados (0° e 90°) com leve torção progressiva
    z0 = z_base + 0.84
    n_mod = 6
    h_mod = 1.24  # altura total = 0.84 + 6*1.24 = 8.28 m acima de z_base (~8.72 m do chão)
    w_base = 0.78

    for k in range(n_mod):
        za = z0 + k * h_mod
        zm = za + h_mod * 0.5
        zb = za + h_mod
        # Leve afilamento elegante no topo (como na foto)
        escala_w = 1.0 - 0.055 * k
        w = w_base * escala_w
        ang_base = math.radians(23 + k * 14)

        for plano in (0.0, math.pi * 0.5):
            ang = ang_base + plano
            ca, sa = math.cos(ang), math.sin(ang)
            p_inf = Vector((rx, ry, za))
            p_sup = Vector((rx, ry, zb))
            p_esq = Vector((rx + w * ca, ry + w * sa, zm))
            p_dir = Vector((rx - w * ca, ry - w * sa, zm))
            # 4 barras compondo o losango vazado com arestas bem marcadas
            esp_b = 0.19 if plano == 0.0 else 0.15
            larg_b = 0.16 if plano == 0.0 else 0.13
            adicionar_barra_3d(bm_prata, p_inf, p_esq, larg_b, esp_b)
            adicionar_barra_3d(bm_prata, p_esq, p_sup, larg_b, esp_b)
            adicionar_barra_3d(bm_prata, p_inf, p_dir, larg_b, esp_b)
            adicionar_barra_3d(bm_prata, p_dir, p_sup, larg_b, esp_b)

        # Nó de articulação estrutural entre os losangos
        adicionar_caixa(bm_prata, rx, ry, za - 0.07, 0.24, 0.24, 0.14, ang_rad=ang_base)

    # Coroamento em lança aberta no topo do 6º módulo
    z_top = z0 + n_mod * h_mod
    ang_top = math.radians(23 + n_mod * 14)
    ca, sa = math.cos(ang_top), math.sin(ang_top)
    adicionar_barra_3d(bm_prata, Vector((rx, ry, z_top)), Vector((rx + 0.36 * ca, ry + 0.36 * sa, z_top + 0.55)), 0.12, 0.12)
    adicionar_barra_3d(bm_prata, Vector((rx, ry, z_top)), Vector((rx - 0.36 * ca, ry - 0.36 * sa, z_top + 0.55)), 0.12, 0.12)


# ==============================================================================
# 5. FÁBRICA DE EDIFÍCIOS MODERNISTAS / BRUTALISTAS CEARENSES
# ==============================================================================
def construir_bloco_modernista(
    nome_prefixo: str,
    cx: float,
    cy: float,
    comp: float,
    larg: float,
    ang_deg: float,
    n_pav: int,
    h_pilotis: float = 0.78,
    h_pav: float = 0.56,
    mat_estrutura: str = "concreto_claro",
    mat_brise: str = "brise_terracota",
    com_brises: bool = True,
    espacamento_brise: float = 0.52,
    com_pilotis: bool = True,
    n_patios: int = 0,
    nucleos_escada: list[tuple[float, float, float, float]] | None = None,
    z_base_extra: float = 0.0,
    com_claraboia: bool = False,
):
    """
    Constrói um edifício modernista cearense completo:
    - Esplanada/embasamento claro;
    - Térreo recuado sobre pilotis aparentes;
    - Lajes horizontais salientes de concreto aparente a cada pavimento;
    - Pele de vidro azul-ardósia recuada;
    - Brises verticais 3D nas fachadas longas + empenas estruturadas;
    - Cobertura articulada com platibanda chanfrada, laje técnica, casa de máquinas e pátios/claraboia.
    """
    ang = math.radians(ang_deg)
    z0 = Z_SOLO + 0.04 + z_base_extra

    bm_est = obter_bm(f"{nome_prefixo}_Estrutura", mat_estrutura)
    bm_vid = obter_bm(f"{nome_prefixo}_Vidro", "vidro")
    bm_bri = obter_bm(f"{nome_prefixo}_Brises", mat_brise)
    bm_teto = obter_bm("Edificios_Coberturas_Laje", "teto_imper")
    bm_med = obter_bm("Edificios_Nucleos_Concreto", "concreto_medio")

    # 1. Embasamento / calçada de apoio assentada no chão
    h_base = 0.14
    adicionar_caixa(bm_est, cx, cy, z0 - 0.06, comp + 0.55, larg + 0.55, h_base + 0.06, ang_rad=ang, chanfro=0.025)
    z_terreo = z0 + h_base

    # 2. Térreo recuado + Pilotis aparentes perimetrais
    if com_pilotis:
        rec_x = min(0.75, comp * 0.12)
        rec_y = min(0.62, larg * 0.18)
        # Núcleo térreo recuado (hall envidraçado + núcleo central)
        adicionar_caixa(bm_vid, cx, cy, z_terreo, comp - 2 * rec_x, larg - 2 * rec_y, h_pilotis, ang_rad=ang)
        adicionar_caixa(bm_med, cx, cy, z_terreo, (comp - 2 * rec_x) * 0.48, (larg - 2 * rec_y) * 0.65, h_pilotis, ang_rad=ang)

        # Fileiras perimetrais de pilares/pilotis claros sob a projeção do 1º pavimento
        n_col_x = max(3, int(round(comp / 1.45)) + 1)
        n_col_y = max(2, int(round(larg / 1.55)) + 1)
        px_lim = comp * 0.5 - 0.24
        py_lim = larg * 0.5 - 0.24
        for ix in range(n_col_x):
            lx = -px_lim + (2 * px_lim) * (ix / (n_col_x - 1))
            for ly in (-py_lim, py_lim):
                wx, wy = rot_pt(cx, cy, lx, ly, ang)
                adicionar_caixa(bm_est, wx, wy, z_terreo - 0.02, 0.22, 0.22, h_pilotis + 0.05, ang_rad=ang)
        for iy in range(1, n_col_y - 1):
            ly = -py_lim + (2 * py_lim) * (iy / (n_col_y - 1))
            for lx in (-px_lim, px_lim):
                wx, wy = rot_pt(cx, cy, lx, ly, ang)
                adicionar_caixa(bm_est, wx, wy, z_terreo - 0.02, 0.22, 0.22, h_pilotis + 0.05, ang_rad=ang)
        z_corpo = z_terreo + h_pilotis
    else:
        z_corpo = z_terreo

    # 3. Corpo de pavimentos-tipo: pele de vidro recuada + lajes salientes + brises verticais 3D
    n_sup = max(1, n_pav - (1 if com_pilotis else 0))
    h_corpo = n_sup * h_pav
    recuo_vidro = 0.24

    # Pele de vidro contínua recuada
    adicionar_caixa(bm_vid, cx, cy, z_corpo, comp - 2 * recuo_vidro, larg - 2 * recuo_vidro, h_corpo, ang_rad=ang)

    # Lajes horizontais salientes / beirais de concreto aparente claro marcando CADA pavimento
    esp_laje = 0.14
    for p in range(n_sup + 1):
        zl = z_corpo + p * h_pav - (esp_laje * 0.5 if p > 0 else 0.0)
        sal = 0.12 if p == 0 or p == n_sup else 0.06
        adicionar_caixa(
            bm_est,
            cx,
            cy,
            zl,
            comp + sal * 2,
            larg + sal * 2,
            esp_laje if p < n_sup else esp_laje + 0.04,
            ang_rad=ang,
            chanfro=0.02,
        )

    # Pilastras de canto e empenas estruturadas nas extremidades (E/O)
    for sx in (-1.0, 1.0):
        # Empena lateral vazada por pilar central + dois pilares de canto
        for sy in (-1.0, 0.0, 1.0):
            wx, wy = rot_pt(cx, cy, sx * (comp * 0.5 - 0.14), sy * (larg * 0.5 - 0.22), ang)
            adicionar_caixa(bm_est, wx, wy, z_corpo, 0.28, 0.42 if sy == 0.0 else 0.30, h_corpo, ang_rad=ang)

    # Brises-soleil verticais 3D nas duas fachadas principais (Norte/Sul)
    if com_brises:
        comprimento_util = comp - 0.85
        n_br = max(4, int(round(comprimento_util / espacamento_brise)))
        for i in range(n_br):
            lx = -comprimento_util * 0.5 + comprimento_util * (i / max(1, n_br - 1))
            for sy in (-1.0, 1.0):
                ly = sy * (larg * 0.5 - 0.11)
                wx, wy = rot_pt(cx, cy, lx, ly, ang)
                adicionar_caixa(bm_bri, wx, wy, z_corpo + 0.10, 0.095, 0.24, h_corpo - 0.16, ang_rad=ang)

    # Núcleos verticais de escada/elevador salientes nas fachadas (fiéis aos recortes OSM!)
    z_topo_corpo = z_corpo + h_corpo
    if nucleos_escada:
        for (nlx, nly, ncomp, nlarg) in nucleos_escada:
            wx, wy = rot_pt(cx, cy, nlx, nly, ang)
            adicionar_caixa(bm_med, wx, wy, z_terreo - 0.04, ncomp, nlarg, (z_topo_corpo - z_terreo) + 0.42, ang_rad=ang, chanfro=0.03)
            # Rasgo vertical fino de iluminação na torre de escada
            adicionar_caixa(bm_vid, wx, wy, z_corpo + 0.2, ncomp * 0.32, nlarg + 0.04, h_corpo - 0.3, ang_rad=ang)

    # 4. Cobertura articulada: platibanda chanfrada + laje impermeabilizada + pátios/casa de máquinas
    z_laje_teto = z_topo_corpo + 0.14
    h_plati = 0.28
    esp_plati = 0.26
    # 4 bordas de platibanda formando caixa aberta no topo
    for sy in (-1.0, 1.0):
        wx, wy = rot_pt(cx, cy, 0.0, sy * (larg * 0.5 - esp_plati * 0.5 + 0.06), ang)
        adicionar_caixa(bm_est, wx, wy, z_laje_teto - 0.04, comp + 0.16, esp_plati, h_plati, ang_rad=ang, chanfro=0.025)
    for sx in (-1.0, 1.0):
        wx, wy = rot_pt(cx, cy, sx * (comp * 0.5 - esp_plati * 0.5 + 0.06), 0.0, ang)
        adicionar_caixa(bm_est, wx, wy, z_laje_teto - 0.04, esp_plati, larg - esp_plati * 1.6, h_plati, ang_rad=ang, chanfro=0.025)

    # Laje impermeabilizada interna da cobertura
    adicionar_caixa(bm_teto, cx, cy, z_laje_teto - 0.06, comp - 0.36, larg - 0.36, 0.14, ang_rad=ang)

    # Pátios internos (poços de iluminação reais do OSM em SEDUC, Seinfra, SEMACE)
    if n_patios > 0:
        for ip in range(n_patios):
            lx = (ip - (n_patios - 1) * 0.5) * (comp * 0.32)
            wx, wy = rot_pt(cx, cy, lx, 0.0, ang)
            pw = min(1.35, comp * 0.18)
            pl = min(1.55, larg * 0.44)
            # Moldura clara em volta do poço de luz + vidro escuro interno
            adicionar_caixa(bm_est, wx, wy, z_laje_teto + 0.06, pw + 0.26, pl + 0.26, 0.18, ang_rad=ang, chanfro=0.02)
            adicionar_caixa(bm_vid, wx, wy, z_laje_teto + 0.08, pw, pl, 0.18, ang_rad=ang)

    # Claraboia central (TJCE e Centro de Convivência)
    if com_claraboia:
        adicionar_caixa(bm_est, cx, cy, z_laje_teto + 0.06, comp * 0.36, larg * 0.38, 0.22, ang_rad=ang, chanfro=0.03)
        adicionar_caixa(bm_vid, cx, cy, z_laje_teto + 0.22, comp * 0.32, larg * 0.34, 0.18, ang_rad=ang, chanfro=0.05)

    # Casa de máquinas / caixa d'água técnica na cobertura
    cm_x = comp * 0.26 if (n_patios == 0 and not com_claraboia) else -comp * 0.34
    wx, wy = rot_pt(cx, cy, cm_x, larg * 0.14, ang)
    adicionar_caixa(bm_med, wx, wy, z_laje_teto + 0.04, min(1.6, comp * 0.22), min(1.1, larg * 0.28), 0.42, ang_rad=ang, chanfro=0.03)


# ==============================================================================
# 6. CONSTRUÇÃO DOS 9 EDIFÍCIOS DO CENTRO ADMINISTRATIVO (POSIÇÕES OSM)
# ==============================================================================
def construir_edificios():
    # --------------------------------------------------------------------------
    # A. PALÁCIO DA JUSTIÇA — TJCE (Protagonista Sudeste, way/1230696970)
    # Centro real (13.38, -6.97), 125.2 x 55.4 m -> 9.6 x 4.2 m, rumo 67° (ang = 23°), 6 pav.
    # --------------------------------------------------------------------------
    tj_x, tj_y, tj_ang = 13.38, -6.97, 23.0
    construir_bloco_modernista(
        "TJCE",
        tj_x, tj_y,
        comp=9.65, larg=4.25, ang_deg=tj_ang,
        n_pav=6, h_pilotis=0.92, h_pav=0.58,
        mat_estrutura="concreto_claro",
        mat_brise="brise_claro",
        com_brises=True, espacamento_brise=0.46,
        com_pilotis=True,
        nucleos_escada=[(-0.5, 2.25, 1.35, 0.65)],  # saliência real norte do OSM
        z_base_extra=0.14,
        com_claraboia=True,
    )

    # Pórtico solene + escadaria frontal + espelho d'água voltados para a Praça da Justiça (face Sul)
    bm_tj_est = obter_bm("TJCE_Portico_Esplanada", "concreto_claro")
    bm_tj_car = obter_bm("TJCE_Escadaria_Cariri", "cariri")
    bm_tj_met = obter_bm("TJCE_Mastros", "escultura_prata")
    bm_bv = obter_bm("TJCE_Bandeiras_Verde", "bandeira_verde")
    bm_ba = obter_bm("TJCE_Bandeiras_Azul", "bandeira_azul")

    ang_tj = math.radians(tj_ang)
    # Grande marquise / pórtico de entrada voltado ao Sul (para o espelho d'água)
    px, py = rot_pt(tj_x, tj_y, 0.0, -2.55, ang_tj)
    adicionar_caixa(bm_tj_est, px, py, Z_SOLO + 1.15, 3.2, 1.15, 0.22, ang_rad=ang_tj, chanfro=0.03)
    for sx in (-1.35, 1.35):
        cxp, cyp = rot_pt(tj_x, tj_y, sx, -2.95, ang_tj)
        adicionar_caixa(bm_tj_est, cxp, cyp, Z_SOLO + 0.10, 0.24, 0.24, 1.08, ang_rad=ang_tj)

    # Escadaria de 3 degraus descendo da esplanada do TJCE até a Praça da Justiça
    for d in range(3):
        ex, ey = rot_pt(tj_x, tj_y, 0.0, -2.65 - d * 0.28, ang_tj)
        adicionar_caixa(bm_tj_car, ex, ey, Z_SOLO + 0.06, 5.2 + d * 0.4, 0.34, 0.22 - d * 0.055, ang_rad=ang_tj)

    # Espelho d'água frontal do Palácio da Justiça (mureta retangular clara + passarela central)
    # A lâmina d'água real fab.agua() entra no R3F exatamente nessa moldura!
    ex_ag, ey_ag = rot_pt(tj_x, tj_y, 0.0, -3.72, ang_tj)
    larg_esp, prof_esp = 7.4, 1.38
    z_esp = Z_SOLO + 0.06
    for sy in (-1.0, 1.0):
        mx, my = rot_pt(ex_ag, ey_ag, 0.0, sy * (prof_esp * 0.5), ang_tj)
        adicionar_caixa(bm_tj_est, mx, my, z_esp, larg_esp + 0.24, 0.20, 0.22, ang_rad=ang_tj, chanfro=0.02)
    for sx in (-1.0, 1.0):
        mx, my = rot_pt(ex_ag, ey_ag, sx * (larg_esp * 0.5), 0.0, ang_tj)
        adicionar_caixa(bm_tj_est, mx, my, z_esp, 0.20, prof_esp + 0.20, 0.22, ang_rad=ang_tj, chanfro=0.02)
    # Passarela cerimonial atravessando o espelho d'água
    adicionar_caixa(bm_tj_car, ex_ag, ey_ag, z_esp + 0.14, 1.55, prof_esp + 0.36, 0.11, ang_rad=ang_tj, chanfro=0.02)

    # 3 Mastros metálicos com bandeiras na Praça da Justiça (ao lado oeste do espelho d'água, sem obstruir!)
    for im, off_x in enumerate((-4.35, -3.95, -3.55)):
        mx, my = rot_pt(ex_ag, ey_ag, off_x, -0.55, ang_tj)
        adicionar_cilindro(bm_tj_met, mx, my, Z_SOLO + 0.06, 0.04, 0.025, 2.75 if im == 1 else 2.45, segs=6)
        bx, by = rot_pt(mx, my, 0.26, 0.0, ang_tj)
        bm_b = bm_bv if im != 2 else bm_ba
        adicionar_caixa(bm_b, bx, by, Z_SOLO + (2.48 if im == 1 else 2.20), 0.48, 0.04, 0.28, ang_rad=ang_tj)

    # --------------------------------------------------------------------------
    # B. SEPLAG / CIDADES / IPECE / CGE (way/349220651 + 4 blocos escalonados + 3 núcleos!)
    # Conjunto icônico em Z escalonado de 3, 4, 5 e 6 pavimentos, rumo 67° (ang = 23°)
    # --------------------------------------------------------------------------
    # Bloco A (Oeste-Sul, 4 pav, way/1106709846)
    construir_bloco_modernista(
        "SEPLAG", 5.98, -3.50, comp=2.45, larg=1.82, ang_deg=23.0,
        n_pav=4, h_pilotis=0.72, h_pav=0.54,
        mat_estrutura="concreto_claro", mat_brise="brise_terracota",
        com_brises=True, espacamento_brise=0.48, com_pilotis=True,
    )
    # Bloco B (Central-Sul, 6 pav — bloco mais alto da SEPLAG, way/1106709847)
    construir_bloco_modernista(
        "SEPLAG", 9.09, -2.23, comp=3.85, larg=1.85, ang_deg=23.0,
        n_pav=6, h_pilotis=0.72, h_pav=0.54,
        mat_estrutura="concreto_claro", mat_brise="brise_terracota",
        com_brises=True, espacamento_brise=0.46, com_pilotis=True,
    )
    # Bloco C (Central-Norte, 4 pav, way/1106709848)
    construir_bloco_modernista(
        "SEPLAG", 8.96, 0.11, comp=5.35, larg=1.82, ang_deg=23.0,
        n_pav=4, h_pilotis=0.72, h_pav=0.54,
        mat_estrutura="concreto_claro", mat_brise="brise_terracota",
        com_brises=True, espacamento_brise=0.48, com_pilotis=True,
    )
    # Bloco D (Nordeste, 3 pav, way/1106709849)
    construir_bloco_modernista(
        "SEPLAG", 12.71, 1.68, comp=3.00, larg=1.80, ang_deg=23.0,
        n_pav=3, h_pilotis=0.72, h_pav=0.54,
        mat_estrutura="concreto_claro", mat_brise="brise_terracota",
        com_brises=True, espacamento_brise=0.50, com_pilotis=True,
    )
    # Núcleos verticais e passarelas de interligação da SEPLAG (way/1106709843, 1106709845, 1106709855)
    bm_sep_n = obter_bm("SEPLAG_Nucleos_Ligacao", "concreto_medio")
    bm_sep_v = obter_bm("SEPLAG_Passarelas_Vidro", "vidro")
    for (nx, ny, nc, nl, nh) in [
        (7.20, -3.02, 0.56, 1.78, 3.45),   # N1 entre A e B (5 pav)
        (8.66, -1.18, 2.35, 0.68, 3.25),   # N2 ponte entre B e C (5 pav)
        (10.98, -1.44, 0.56, 1.75, 2.90),  # N3 núcleo leste do Bloco B (4 pav)
        (6.36, -0.96, 0.55, 1.75, 2.35),   # N4 núcleo oeste do Bloco C (3 pav)
    ]:
        adicionar_caixa(bm_sep_n, nx, ny, Z_SOLO, nc, nl, nh, ang_rad=math.radians(23.0), chanfro=0.03)
        adicionar_caixa(bm_sep_v, nx, ny, Z_SOLO + 0.72, nc * 0.72, nl + 0.05, nh - 1.05, ang_rad=math.radians(23.0))

    # --------------------------------------------------------------------------
    # C. SEDUC — Secretaria da Educação (rel/14735281 — mais alto: 8 pav, 24 m, 2 pátios!)
    # --------------------------------------------------------------------------
    construir_bloco_modernista(
        "SEDUC", -15.85, -12.05, comp=7.80, larg=3.85, ang_deg=23.0,
        n_pav=8, h_pilotis=0.80, h_pav=0.56,
        mat_estrutura="concreto_claro", mat_brise="brise_terracota",
        com_brises=True, espacamento_brise=0.46, com_pilotis=True,
        n_patios=2,
        nucleos_escada=[
            (-1.2, 2.02, 1.15, 0.55),
            (1.6, -2.02, 1.15, 0.55),
            (-1.8, -2.02, 1.15, 0.55),
        ],
    )

    # --------------------------------------------------------------------------
    # D. SEMACE — Superintendência Estadual do Meio Ambiente (rel/16816071 — 7 pav, 20.7 m)
    # --------------------------------------------------------------------------
    construir_bloco_modernista(
        "SEMACE", -7.98, 12.28, comp=6.05, larg=2.92, ang_deg=23.0,
        n_pav=7, h_pilotis=0.76, h_pav=0.54,
        mat_estrutura="concreto_claro", mat_brise="brise_terracota",
        com_brises=True, espacamento_brise=0.46, com_pilotis=True,
        n_patios=1,
        nucleos_escada=[
            (-3.12, 0.0, 0.45, 0.92),
            (3.12, 0.0, 0.45, 0.92),
            (0.65, -1.55, 0.90, 0.42),
        ],
    )

    # --------------------------------------------------------------------------
    # E. SEINFRA / SRH (rel/16815904 — 6 pav, 18.1 m, 2 pátios internos!)
    # --------------------------------------------------------------------------
    construir_bloco_modernista(
        "Seinfra_SRH", -13.78, -2.18, comp=6.25, larg=2.76, ang_deg=23.0,
        n_pav=6, h_pilotis=0.76, h_pav=0.54,
        mat_estrutura="concreto_claro", mat_brise="brise_terracota",
        com_brises=True, espacamento_brise=0.46, com_pilotis=True,
        n_patios=2,
        nucleos_escada=[
            (0.0, 1.48, 1.05, 0.46),
            (1.9, -1.48, 0.95, 0.46),
            (-0.4, -1.48, 0.95, 0.46),
        ],
    )

    # --------------------------------------------------------------------------
    # F. MINISTÉRIO PÚBLICO DO ESTADO DO CEARÁ — MPCE (way/1230698988 — 3 pav, branco em L/T)
    # --------------------------------------------------------------------------
    # Corpo principal horizontal em alvenaria branca contemporânea + ala transversal norte
    construir_bloco_modernista(
        "MPCE", -3.42, 8.20, comp=6.75, larg=3.55, ang_deg=23.0,
        n_pav=3, h_pilotis=0.78, h_pav=0.68,
        mat_estrutura="alvenaria_mp", mat_brise="brise_claro",
        com_brises=True, espacamento_brise=0.65, com_pilotis=True,
    )
    construir_bloco_modernista(
        "MPCE", -0.82, 9.55, comp=2.55, larg=5.45, ang_deg=23.0,
        n_pav=3, h_pilotis=0.78, h_pav=0.68,
        mat_estrutura="alvenaria_mp", mat_brise="brise_claro",
        com_brises=False, com_pilotis=True,
    )
    # Marquise de acesso branca destacada na fachada sul do MPCE
    bm_mp_m = obter_bm("MPCE_Marquise_Acesso", "alvenaria_mp")
    mx, my = rot_pt(-2.5, 6.2, 0.0, 0.0, math.radians(23.0))
    adicionar_caixa(bm_mp_m, mx, my, Z_SOLO + 0.92, 2.2, 0.95, 0.16, ang_rad=math.radians(23.0), chanfro=0.02)

    # --------------------------------------------------------------------------
    # G. CENTRO DE CONVIVÊNCIA DO SERVIDOR PÚBLICO (way/505327108 — 2 pav, rumo 149° -> ang = 31°/121°)
    # --------------------------------------------------------------------------
    construir_bloco_modernista(
        "Centro_Convivencia", -5.25, -5.05, comp=4.65, larg=2.95, ang_deg=-59.0,
        n_pav=2, h_pilotis=0.82, h_pav=0.78,
        mat_estrutura="concreto_claro", mat_brise="brise_claro",
        com_brises=True, espacamento_brise=0.58, com_pilotis=True,
        com_claraboia=True,
    )

    # --------------------------------------------------------------------------
    # H. CORREGEDORIA GERAL DA JUSTIÇA (way/1230696978 — 3 pav, ao sul da Praça da Justiça)
    # --------------------------------------------------------------------------
    construir_bloco_modernista(
        "Corregedoria_Justica", 16.95, -14.20, comp=3.20, larg=1.88, ang_deg=23.0,
        n_pav=3, h_pilotis=0.68, h_pav=0.52,
        mat_estrutura="concreto_claro", mat_brise="brise_claro",
        com_brises=True, espacamento_brise=0.52, com_pilotis=True,
    )

    # --------------------------------------------------------------------------
    # I. CDI DO PODER JUDICIÁRIO (rel/14727887 — 4 pav, a leste da Praça da Justiça)
    # --------------------------------------------------------------------------
    construir_bloco_modernista(
        "CDI_Poder_Judiciario", 20.85, -10.05, comp=5.15, larg=2.35, ang_deg=-67.0,
        n_pav=4, h_pilotis=0.70, h_pav=0.52,
        mat_estrutura="concreto_claro", mat_brise="brise_claro",
        com_brises=True, espacamento_brise=0.52, com_pilotis=True,
    )


# ==============================================================================
# 7. EXECUTAR CONSTRUÇÃO, NORMALIZAR MALHAS E EXPORTAR GLB
# ==============================================================================
construir_terreno()
construir_vias_e_pracas()
construir_escultura_rotatoria()
construir_edificios()

total_tris = 0
for nome_obj, (mat, bm) in GRUPOS.items():
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    # Remover faces degeneradas antes de exportar
    degen = [f for f in bm.faces if f.calc_area() < 1e-6]
    if degen:
        bmesh.ops.delete(bm, geom=degen, context="FACES")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name=f"Malha_{nome_obj}")
    bm.to_mesh(mesh)
    bm.free()

    mesh.materials.append(mat)
    # Garantir cálculo limpo de triângulos
    mesh.calc_loop_triangles()
    total_tris += len(mesh.loop_triangles)

    obj = bpy.data.objects.new(name=nome_obj, object_data=mesh)
    cena.collection.objects.link(obj)

out_dir = "/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas"
os.makedirs(out_dir, exist_ok=True)
out_glb = os.path.join(out_dir, "cambeba.glb")

def exportar_glb_cena(caminho: str):
    dg = bpy.context.evaluated_depsgraph_get()
    mat_idx_map: dict[str, int] = {}
    mats_lista: list[bpy.types.Material | None] = []

    def registrar_mat(m: bpy.types.Material | None) -> int:
        nome = m.name if m else "Mat_Padrao"
        if nome in mat_idx_map:
            return mat_idx_map[nome]
        idx = len(mats_lista)
        mats_lista.append(m)
        mat_idx_map[nome] = idx
        return idx

    gltf_materials = []
    gltf_meshes = []
    gltf_nodes = []
    gltf_accessors = []
    gltf_views = []
    bin_partes: list[bytes] = []
    bin_len = 0

    def anexar_buffer(dados: bytes, target: int | None) -> int:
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

    for obj in cena.objects:
        if obj.type not in {"MESH", "CURVE", "SURFACE"}:
            continue
        obj_eval = obj.evaluated_get(dg)
        me = obj_eval.to_mesh()
        if not me or len(me.polygons) == 0:
            obj_eval.to_mesh_clear()
            continue
        me.calc_loop_triangles()
        mw = obj.matrix_world
        normal_mat = mw.to_3x3().inverted_safe().transposed()

        por_mat: dict[int, list] = {}
        for tri in me.loop_triangles:
            por_mat.setdefault(tri.material_index, []).append(tri)

        primitivas = []
        for slot_idx, tris in por_mat.items():
            mat_bl = me.materials[slot_idx] if slot_idx < len(me.materials) else None
            g_mat_idx = registrar_mat(mat_bl)

            v_map: dict[tuple, int] = {}
            pos_list: list[tuple[float, float, float]] = []
            nor_list: list[tuple[float, float, float]] = []
            indices: list[int] = []

            for tri in tris:
                for loop_i in tri.loops:
                    v_bl = mw @ me.vertices[me.loops[loop_i].vertex_index].co
                    n_bl = (normal_mat @ me.corner_normals[loop_i].vector).normalized()
                    if n_bl.length < 0.5:
                        n_bl = Vector((0.0, 0.0, 1.0))
                    # Conversão Z-up (+X=Leste, +Y=Norte, +Z=Cima) -> glTF Y-up (+X=Leste, +Y=Cima, -Z=Norte)
                    px, py, pz = float(v_bl.x), float(v_bl.z), float(-v_bl.y)
                    nx, ny, nz = float(n_bl.x), float(n_bl.z), float(-n_bl.y)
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

            min_p = [min(p[k] for p in pos_list) for k in range(3)]
            max_p = [max(p[k] for p in pos_list) for k in range(3)]

            pos_bytes = struct.pack(f"<{len(pos_list) * 3}f", *(c for p in pos_list for c in p))
            nor_bytes = struct.pack(f"<{len(nor_list) * 3}f", *(c for n in nor_list for c in n))
            idx_bytes = struct.pack(f"<{len(indices)}I", *indices)

            bv_pos = anexar_buffer(pos_bytes, 34962)
            acc_pos = len(gltf_accessors)
            gltf_accessors.append({
                "bufferView": bv_pos, "componentType": 5126, "count": len(pos_list),
                "type": "VEC3", "min": min_p, "max": max_p,
            })

            bv_nor = anexar_buffer(nor_bytes, 34962)
            acc_nor = len(gltf_accessors)
            gltf_accessors.append({
                "bufferView": bv_nor, "componentType": 5126, "count": len(nor_list),
                "type": "VEC3",
            })

            bv_idx = anexar_buffer(idx_bytes, 34963)
            acc_idx = len(gltf_accessors)
            gltf_accessors.append({
                "bufferView": bv_idx, "componentType": 5125, "count": len(indices),
                "type": "SCALAR",
            })

            primitivas.append({
                "attributes": {"POSITION": acc_pos, "NORMAL": acc_nor},
                "indices": acc_idx,
                "material": g_mat_idx,
                "mode": 4,
            })

        obj_eval.to_mesh_clear()
        if primitivas:
            m_idx = len(gltf_meshes)
            gltf_meshes.append({"name": obj.data.name if obj.data else obj.name, "primitives": primitivas})
            gltf_nodes.append({"name": obj.name, "mesh": m_idx})

    for m in mats_lista:
        cor = [0.8, 0.8, 0.8, 1.0]
        rough = 0.85
        metal = 0.0
        nome_m = m.name if m else "Mat_Padrao"
        if m and m.use_nodes:
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                c = bsdf.inputs["Base Color"].default_value
                cor = [round(float(c[0]), 5), round(float(c[1]), 5), round(float(c[2]), 5), 1.0]
                rough = round(float(bsdf.inputs["Roughness"].default_value), 4)
                metal = round(float(bsdf.inputs["Metallic"].default_value), 4)
        gltf_materials.append({
            "name": nome_m,
            "pbrMetallicRoughness": {
                "baseColorFactor": cor,
                "metallicFactor": metal,
                "roughnessFactor": rough,
            },
            "doubleSided": False,
        })

    gltf_json = {
        "asset": {"version": "2.0", "generator": "Blender-4.3-Mastercraft-GLB"},
        "scene": 0,
        "scenes": [{"name": "Cena_Cambeba", "nodes": list(range(len(gltf_nodes)))}],
        "nodes": gltf_nodes,
        "meshes": gltf_meshes,
        "materials": gltf_materials,
        "accessors": gltf_accessors,
        "bufferViews": gltf_views,
        "buffers": [{"byteLength": bin_len}],
    }

    json_bytes = json.dumps(gltf_json, separators=(",", ":")).encode("utf-8")
    json_pad = (4 - (len(json_bytes) % 4)) % 4
    if json_pad:
        json_bytes += b" " * json_pad

    bin_blob = b"".join(bin_partes)
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)

    with open(caminho, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_blob), 0x004E4942))
        f.write(bin_blob)


exportar_glb_cena(out_glb)
print(f"[OK] cambeba.glb exportado: {len(GRUPOS)} malhas, {len(bpy.data.materials)} materiais, {total_tris} tris ({os.path.getsize(out_glb) // 1024} KB) -> {out_glb}")
