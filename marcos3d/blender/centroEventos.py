"""
Construção 3D de alta fidelidade do Centro de Eventos do Ceará (centroEventos) para Blender 4.3.2.
Coordenadas em metros: +X = Leste, +Y = Norte, +Z = Cima (exportado com export_yup=True para Three.js).
Base assentada em Z = 0.0, todo o conteúdo estritamente dentro do raio <= 33.2 m.
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector

# 1. Limpar cena inicial
bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

# Escala da miniatura a partir das coordenadas reais do OpenStreetMap (metros a partir de [-3.764532, -38.4804211])
K = 0.130
DX = 2.4   # leve deslocamento para leste, abrindo espaço a oeste para estacionamento, eixo de carnaúbas e Av. Washington Soares / Túnel
DY = 0.0
Z_SOLO = 0.42  # espessura do disco-terreno, permitindo rebaixar a trincheira real do túnel até Z = 0.06 (>= 0)
RAIO_DISCO = 33.10


def osm_xy(x_real: float, y_real: float) -> tuple[float, float]:
    return (x_real * K + DX, y_real * K + DY)


def criar_material(nome: str, hex_cor: str, roughness: float = 0.85, metallic: float = 0.0) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=nome)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    h = hex_cor.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    # Converter sRGB -> Linear aproximado do Blender
    def srgb_to_lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    bsdf.inputs["Base Color"].default_value = (srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b), 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


# Paleta PBR calibrada para iluminação do site (sem EnvMap: metallic <= 0.36)
MATS = {
    "grama": criar_material("Mat_Terreno_Grama", "#698f46", 0.92, 0.0),
    "borda": criar_material("Mat_Terreno_Borda", "#d2ccc0", 0.88, 0.0),
    "asfalto": criar_material("Mat_Vias_Asfalto", "#484c52", 0.88, 0.0),
    "concreto_est": criar_material("Mat_Estacionamento_Concreto", "#c3c4be", 0.86, 0.0),
    "cariri": criar_material("Mat_Passeio_Pedra_Cariri", "#e5dbc7", 0.84, 0.0),
    "eixo_terracota": criar_material("Mat_Passeio_Terracota", "#b85c4a", 0.82, 0.0),
    "concreto_tunel": criar_material("Mat_Tunel_Concreto", "#8c8982", 0.86, 0.0),
    "portal_escuro": criar_material("Mat_Tunel_Portal", "#151920", 0.92, 0.0),
    "faixa_viaria": criar_material("Mat_Sinalizacao_Viaria", "#ebe6d8", 0.78, 0.0),
    "empena": criar_material("Mat_Pavilhao_Empena_Terracota", "#6e4a3a", 0.80, 0.06),
    "empena_escura": criar_material("Mat_Pavilhao_Rasgo_Escuro", "#3d2820", 0.86, 0.05),
    "cobre": criar_material("Mat_Brise_Cobre_Falesia", "#9b6139", 0.44, 0.32),
    "cobre_claro": criar_material("Mat_Brise_Cobre_Luz", "#b6784b", 0.40, 0.30),
    "vidro": criar_material("Mat_Fachada_Vidro_Escuro", "#213748", 0.20, 0.18),
    "caixilho": criar_material("Mat_Caixilho_Bronze_Escuro", "#352924", 0.50, 0.24),
    "cobertura_clara": criar_material("Mat_Cobertura_Termoacustica", "#e3e6ea", 0.54, 0.16),
    "cobertura_media": criar_material("Mat_Cobertura_Calha", "#cbd1d8", 0.58, 0.18),
    "metal_tecnico": criar_material("Mat_Equipamento_Metalico", "#c2cad2", 0.36, 0.35),
}


# Coletores de geometria por grupo semântico (1 material por objeto -> malhas super limpas e nomeadas)
GRUPOS: dict[str, tuple[bpy.types.Material, bmesh.types.BMesh]] = {}


def obter_bm(nome_obj: str, chave_mat: str) -> bmesh.types.BMesh:
    if nome_obj not in GRUPOS:
        GRUPOS[nome_obj] = (MATS[chave_mat], bmesh.new())
    return GRUPOS[nome_obj][1]


def clip_no_disco(x: float, y: float, r_max: float = RAIO_DISCO - 0.18) -> tuple[float, float]:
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
    # Limpar pontos consecutivos duplicados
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
    clip_raio: float | None = RAIO_DISCO - 0.15,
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
    if chanfro > 0.001:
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


def adicionar_faixa_polilinha(
    bm: bmesh.types.BMesh,
    caminho: list[tuple[float, float]],
    largura: float,
    z0: float,
    z1: float,
    clip_raio: float = RAIO_DISCO - 0.22,
):
    """Cria uma faixa contínua ao longo de uma polilinha 2D, contida no disco."""
    if len(caminho) < 2:
        return
    esq = []
    dir_ = []
    meio = largura * 0.5
    n = len(caminho)
    for i, (x, y) in enumerate(caminho):
        if i == 0:
            dx, dy = caminho[1][0] - x, caminho[1][1] - y
        elif i == n - 1:
            dx, dy = x - caminho[i - 1][0], y - caminho[i - 1][1]
        else:
            dx1, dy1 = x - caminho[i - 1][0], y - caminho[i - 1][1]
            dx2, dy2 = caminho[i + 1][0] - x, caminho[i + 1][1] - y
            l1, l2 = max(1e-6, math.hypot(dx1, dy1)), max(1e-6, math.hypot(dx2, dy2))
            dx, dy = dx1 / l1 + dx2 / l2, dy1 / l1 + dy2 / l2
        comp = max(1e-6, math.hypot(dx, dy))
        nx, ny = -dy / comp, dx / comp
        esq.append(clip_no_disco(x + nx * meio, y + ny * meio, clip_raio))
        dir_.append(clip_no_disco(x - nx * meio, y - ny * meio, clip_raio))
    pts = esq + list(reversed(dir_))
    extrudar_planta(bm, pts, z0, z1, chanfro=0.0, fechar_base=False, clip_raio=clip_raio)


def adicionar_cilindro(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    z0: float,
    z1: float,
    r0: float,
    r1: float | None = None,
    seg: int = 20,
    chanfro_topo: float = 0.0,
):
    if r1 is None:
        r1 = r0
    vb = []
    vt = []
    for i in range(seg):
        a = (2.0 * math.pi * i) / seg
        ca, sa = math.cos(a), math.sin(a)
        vb.append(bm.verts.new((cx + r0 * ca, cy + r0 * sa, z0)))
        vt.append(bm.verts.new((cx + r1 * ca, cy + r1 * sa, z1)))
    for i in range(seg):
        j = (i + 1) % seg
        bm.faces.new((vb[i], vb[j], vt[j], vt[i]))
    f_topo = bm.faces.new(vt)
    bm.faces.new(list(reversed(vb)))
    if chanfro_topo > 0.001:
        bmesh.ops.bevel(bm, geom=list(f_topo.edges), offset=chanfro_topo, segments=1, affect="EDGES")


def poligono_recuado(pts: list[tuple[float, float]], recuo: float) -> list[tuple[float, float]]:
    pts = garantir_ccw(pts)
    n = len(pts)
    out = []
    for i in range(n):
        p_ant = pts[(i - 1) % n]
        p_cur = pts[i]
        p_prx = pts[(i + 1) % n]
        v1 = Vector((p_cur[0] - p_ant[0], p_cur[1] - p_ant[1]))
        v2 = Vector((p_prx[0] - p_cur[0], p_prx[1] - p_cur[1]))
        if v1.length < 1e-5 or v2.length < 1e-5:
            continue
        v1.normalize()
        v2.normalize()
        n1 = Vector((-v1.y, v1.x))
        n2 = Vector((-v2.y, v2.x))
        bis = n1 + n2
        if bis.length < 1e-4:
            desl = n1 * recuo
        else:
            bis.normalize()
            denom = max(0.35, bis.dot(n1))
            desl = bis * (recuo / denom)
        out.append((p_cur[0] + desl.x, p_cur[1] + desl.y))
    return out


# ==============================================================================
# 2. DISCO CIRCULAR DE TERRENO COM TRINCHEIRA REBAIXADA DO TÚNEL EDSON QUEIROZ
# ==============================================================================
bm_borda = obter_bm("Terreno_Disco_Borda", "borda")
bm_grama = obter_bm("Terreno_Disco_Gramado", "grama")

# Anel chanfrado externo de acabamento do disco (r = 32.65..33.10, z = 0..0.42)
SEG_DISCO = 72
anel_b0, anel_b1, anel_t0, anel_t1 = [], [], [], []
for i in range(SEG_DISCO):
    a = 2.0 * math.pi * i / SEG_DISCO
    ca, sa = math.cos(a), math.sin(a)
    anel_b0.append(bm_borda.verts.new((32.55 * ca, 32.55 * sa, 0.0)))
    anel_b1.append(bm_borda.verts.new((RAIO_DISCO * ca, RAIO_DISCO * sa, 0.0)))
    anel_t1.append(bm_borda.verts.new(((RAIO_DISCO - 0.16) * ca, (RAIO_DISCO - 0.16) * sa, Z_SOLO)))
    anel_t0.append(bm_borda.verts.new((32.55 * ca, 32.55 * sa, Z_SOLO)))
for i in range(SEG_DISCO):
    j = (i + 1) % SEG_DISCO
    bm_borda.faces.new((anel_b1[i], anel_b1[j], anel_t1[j], anel_t1[i]))
    bm_borda.faces.new((anel_t0[i], anel_t1[i], anel_t1[j], anel_t0[j]))
    bm_borda.faces.new((anel_b0[j], anel_b1[j], anel_b1[i], anel_b0[i]))

# Laje inferior estrutural sob todo o disco (z = 0.00..0.06) garantindo base sólida em z = 0
pts_disco_int = [(32.60 * math.cos(2 * math.pi * i / SEG_DISCO), 32.60 * math.sin(2 * math.pi * i / SEG_DISCO)) for i in range(SEG_DISCO)]
extrudar_planta(bm_borda, pts_disco_int, 0.0, 0.06, chanfro=0.0, fechar_base=True, clip_raio=None)

# Gramado principal (z = 0.06..0.42) com recorte limpo para a trincheira aberta do Túnel Deputado Edson Queiroz Filho a oeste!
# A trincheira fica em x in [-29.4, -26.8], y in [-10.8, +4.6] (dentro de r <= 31.3 m).
# Dividimos o disco de grama em 2 metades que contornam exatamente a boca da trincheira:
TX0, TX1 = -29.35, -26.85
TY0, TY1 = -11.0, 4.8

# Polígono principal do gramado a leste de TX1 (cobrindo x >= TX1) + calota norte (y >= TY1) + calota sul (y <= TY0)
arco_leste = []
for i in range(SEG_DISCO + 1):
    # De ângulo onde x = TX1 no norte até onde x = TX1 no sul, passando pelo leste (ang = 0)
    ang_lim = math.acos(TX1 / 32.58)  # ~2.54 rad (145.6°)
    a = ang_lim - (2.0 * ang_lim) * (i / SEG_DISCO)
    arco_leste.append((32.58 * math.cos(a), 32.58 * math.sin(a)))
extrudar_planta(bm_grama, arco_leste, 0.06, Z_SOLO, chanfro=0.0, fechar_base=False, clip_raio=None)

# Faixa oeste do disco além da trincheira (x <= TX0)
ang_w = math.acos(TX0 / 32.58)  # ~2.69 rad
arco_oeste = []
for i in range(25):
    a = (2 * math.pi - ang_w) - (2 * (math.pi - ang_w)) * (i / 24.0)
    arco_oeste.append((32.58 * math.cos(a), 32.58 * math.sin(a)))
extrudar_planta(bm_grama, arco_oeste, 0.06, Z_SOLO, chanfro=0.0, fechar_base=False, clip_raio=None)

# Tampões norte (y >= TY1, entre TX0 e TX1) e sul (y <= TY0, entre TX0 e TX1)
y_arco_n0 = math.sqrt(max(0.0, 32.58**2 - TX0**2))
y_arco_n1 = math.sqrt(max(0.0, 32.58**2 - TX1**2))
extrudar_planta(bm_grama, [(TX0, TY1), (TX1, TY1), (TX1, y_arco_n1), (TX0, y_arco_n0)], 0.06, Z_SOLO, fechar_base=False, clip_raio=None)
extrudar_planta(bm_grama, [(TX0, -y_arco_n0), (TX1, -y_arco_n1), (TX1, TY0), (TX0, TY0)], 0.06, Z_SOLO, fechar_base=False, clip_raio=None)

# ==============================================================================
# 3. TÚNEL DEPUTADO EDSON QUEIROZ FILHO (TRINCHEIRA REBAIXADA REAL) E VIAS
# ==============================================================================
bm_tunel = obter_bm("Tunel_Edson_Queiroz_Estrutura", "concreto_tunel")
bm_portal = obter_bm("Tunel_Edson_Queiroz_Portais", "portal_escuro")
bm_vias = obter_bm("Sistema_Viario_Asfalto", "asfalto")
bm_faixas = obter_bm("Sistema_Viario_Sinalizacao", "faixa_viaria")

# Muros laterais de contenção da trincheira do túnel (x = TX0 e x = TX1, y de TY0 a TY1)
extrudar_planta(bm_tunel, [(TX0 - 0.24, TY0 - 0.3), (TX0 + 0.05, TY0 - 0.3), (TX0 + 0.05, TY1 + 0.2), (TX0 - 0.24, TY1 + 0.2)], 0.06, Z_SOLO + 0.26)
extrudar_planta(bm_tunel, [(TX1 - 0.05, TY0 - 0.3), (TX1 + 0.24, TY0 - 0.3), (TX1 + 0.24, TY1 + 0.2), (TX1 - 0.05, TY1 + 0.2)], 0.06, Z_SOLO + 0.26)
# Viga superior de emboque sul do túnel (onde mergulha sob a curva da Av. Washington Soares / Rua Des. Manuel Sales)
extrudar_planta(bm_tunel, [(TX0 - 0.26, TY0 - 1.2), (TX1 + 0.26, TY0 - 1.2), (TX1 + 0.26, TY0 + 0.5), (TX0 - 0.26, TY0 + 0.5)], Z_SOLO - 0.08, Z_SOLO + 0.28)

# Rampa asfaltada inclinada dentro da trincheira (desce de Z_SOLO em TY1 até z = 0.07 em TY0 + 0.5)
v_r1 = bm_vias.verts.new((TX0 + 0.04, TY1, Z_SOLO + 0.01))
v_r2 = bm_vias.verts.new((TX1 - 0.04, TY1, Z_SOLO + 0.01))
v_r3 = bm_vias.verts.new((TX1 - 0.04, TY0 + 0.45, 0.07))
v_r4 = bm_vias.verts.new((TX0 + 0.04, TY0 + 0.45, 0.07))
bm_vias.faces.new((v_r4, v_r3, v_r2, v_r1))
# Piso plano do fundo junto à boca escura do túnel
extrudar_planta(bm_vias, [(TX0 + 0.04, TY0 - 0.3), (TX1 - 0.04, TY0 - 0.3), (TX1 - 0.04, TY0 + 0.48), (TX0 + 0.04, TY0 + 0.48)], 0.06, 0.075, fechar_base=False, clip_raio=None)

# Boca escura (portal subterrâneo) do Túnel Deputado Edson Queiroz Filho
vb1 = bm_portal.verts.new((TX0 + 0.12, TY0 + 0.46, 0.07))
vb2 = bm_portal.verts.new((TX1 - 0.12, TY0 + 0.46, 0.07))
vb3 = bm_portal.verts.new((TX1 - 0.12, TY0 + 0.46, Z_SOLO - 0.07))
vb4 = bm_portal.verts.new((TX0 + 0.12, TY0 + 0.46, Z_SOLO - 0.07))
bm_portal.faces.new((vb1, vb2, vb3, vb4))

# Avenida Washington Soares (pistas contínuas ladeando a trincheira aberta do Túnel Edson Queiroz a oeste)
adicionar_faixa_polilinha(bm_vias, [(-24.8, 19.2), (-25.3, 5.0), (-25.3, -11.5), (-24.0, -18.8)], 2.4, Z_SOLO, Z_SOLO + 0.035)
adicionar_faixa_polilinha(bm_vias, [(-27.8, 16.2), (-28.1, 4.75)], 2.45, Z_SOLO, Z_SOLO + 0.035)
adicionar_faixa_polilinha(bm_vias, [(-30.5, 9.5), (-30.6, -10.2), (-28.2, -14.8), (-24.2, -18.5)], 1.85, Z_SOLO, Z_SOLO + 0.035)
# Guarda-corpos metálicos protegendo as bordas da trincheira do túnel
bm_guarda = obter_bm("Tunel_Edson_Queiroz_Guarda_Corpos", "metal_tecnico")
adicionar_caixa(bm_guarda, TX0 - 0.12, (TY0 + TY1) * 0.5, Z_SOLO + 0.26, 0.08, TY1 - TY0 + 0.3, 0.16)
adicionar_caixa(bm_guarda, TX1 + 0.12, (TY0 + TY1) * 0.5, Z_SOLO + 0.26, 0.08, TY1 - TY0 + 0.3, 0.16)

# Rua Desembargador Manuel Sales Andrade (Sul, contornando o complexo) + saída sudeste do túnel
via_sul = [(-24.2, -18.5), (-18.0, -21.8), (-7.0, -23.0), (6.5, -22.6), (17.5, -21.4), (24.5, -17.5)]
adicionar_faixa_polilinha(bm_vias, via_sul, 3.4, Z_SOLO, Z_SOLO + 0.035)

# Rua Firmino Rocha Aguiar (Norte)
via_norte = [(-23.5, 19.2), (-12.0, 21.8), (2.0, 22.8), (15.5, 22.0), (23.2, 18.0)]
adicionar_faixa_polilinha(bm_vias, via_norte, 2.8, Z_SOLO, Z_SOLO + 0.035)

# Avenida Paisagística / Rua Gov. Manoel de Castro Filho (Leste) e grande Rotatória Sudeste (visível na foto!)
via_leste = [(23.2, 18.0), (26.4, 8.0), (27.4, -2.0), (26.2, -11.0), (24.5, -17.5)]
adicionar_faixa_polilinha(bm_vias, via_leste, 2.8, Z_SOLO, Z_SOLO + 0.035)

# Rotatória Sudeste (anel asfaltado + ilha verde central, fiel ao canto direito da foto aérea)
ROT_X, ROT_Y = 24.4, -12.6
adicionar_cilindro(bm_vias, ROT_X, ROT_Y, Z_SOLO, Z_SOLO + 0.04, 3.6, 3.6, seg=28)
adicionar_cilindro(bm_grama, ROT_X, ROT_Y, Z_SOLO, Z_SOLO + 0.08, 2.1, 2.05, seg=24)
adicionar_cilindro(bm_faixas, ROT_X, ROT_Y, Z_SOLO, Z_SOLO + 0.065, 2.22, 2.22, seg=24)

# ==============================================================================
# 4. ESTACIONAMENTOS ARTICULADOS, PASSEIOS EM PEDRA CARIRI E EIXO DE CARNAÚBAS
# ==============================================================================
bm_est = obter_bm("Estacionamentos_Piso_Concreto", "concreto_est")
bm_cariri = obter_bm("Esplanada_Pedra_Cariri", "cariri")
bm_eixo = obter_bm("Eixo_Central_Terracota", "eixo_terracota")

# Grande pátio de estacionamento Oeste (entre x = -23.6 e -14.2, y = -16.8 a +15.8)
pts_est_oeste = [
    (-23.4, -15.8), (-12.5, -17.8), (-14.2, -2.0), (-15.2, 15.2), (-23.2, 14.5), (-23.8, 0.0)
]
extrudar_planta(bm_est, pts_est_oeste, Z_SOLO, Z_SOLO + 0.025, fechar_base=False)

# Vias internas escuras de circulação do estacionamento Oeste
adicionar_faixa_polilinha(bm_vias, [(-23.0, -14.8), (-23.3, 0.0), (-22.8, 13.8)], 1.15, Z_SOLO, Z_SOLO + 0.032)
adicionar_faixa_polilinha(bm_vias, [(-15.6, -15.5), (-16.6, -2.0), (-17.2, 13.8)], 1.15, Z_SOLO, Z_SOLO + 0.032)

# Canteiros verdes divisórios das baias do estacionamento Oeste (5 fileiras ao sul e 4 ao norte do eixo central)
for yc in [-13.6, -11.0, -8.4, -5.8, 4.4, 7.2, 10.0, 12.6]:
    adicionar_caixa(bm_grama, -19.6, yc, Z_SOLO, 5.4, 0.58, 0.065, ang_rad=0.06, chanfro=0.02)

# Pátio de estacionamento Leste (simétrico, entre o Pavilhão Leste e a Av. Paisagística)
pts_est_leste = [
    (16.5, -15.2), (23.6, -7.8), (24.8, 5.5), (22.2, 15.6), (14.8, 16.6), (17.2, 0.0)
]
extrudar_planta(bm_est, pts_est_leste, Z_SOLO, Z_SOLO + 0.025, fechar_base=False)
for yc in [-6.5, -2.5, 5.2, 9.2, 13.0]:
    adicionar_caixa(bm_grama, 20.8, yc, Z_SOLO, 3.8, 0.55, 0.065, ang_rad=-0.08, chanfro=0.02)

# Calçadas geométricas anguladas em pedra cariri clara (sem auto-interseção, entre a Av. Washington Soares e o estacionamento)
pts_cariri_oeste = [
    (-24.0, -15.6), (-23.1, -14.6), (-23.6, -10.5), (-23.0, -6.5),
    (-23.7, -2.5), (-23.0, 2.5), (-23.6, 7.5), (-23.0, 12.2),
    (-23.8, 14.6), (-24.1, 7.0), (-24.15, -4.0)
]
extrudar_planta(bm_cariri, pts_cariri_oeste, Z_SOLO, Z_SOLO + 0.04, fechar_base=False)

pts_cariri_sul = [
    (-22.5, -17.2), (-14.0, -19.2), (-9.5, -18.2), (-3.0, -19.8),
    (5.0, -19.2), (14.5, -18.5), (19.5, -16.2), (17.0, -19.8),
    (5.0, -20.8), (-8.0, -21.0), (-18.0, -19.8)
]
extrudar_planta(bm_cariri, pts_cariri_sul, Z_SOLO, Z_SOLO + 0.04, fechar_base=False)

# Esplanada contínua em pedra cariri abraçando o embasamento dos pavilhões (calçadão perimetral)
pts_esplanada_base = [
    (-14.6, 17.0), (-16.2, 2.0), (-14.8, -12.0), (-10.2, -19.0),
    (1.2, -15.6), (17.8, -17.2), (19.8, -3.5), (18.4, 12.0),
    (14.6, 18.8), (2.2, 15.6)
]
extrudar_planta(bm_cariri, pts_esplanada_base, Z_SOLO, Z_SOLO + 0.055, chanfro=0.02, fechar_base=False)

# Eixo monumental diagonal de pedestres (ladeado por carnaúbas no .tsx) ligando Av. Washington Soares à entrada Oeste
pts_passeio_central = [(-24.4, -3.4), (-13.2, -0.4), (-13.5, 2.0), (-24.7, -1.0)]
extrudar_planta(bm_cariri, pts_passeio_central, Z_SOLO, Z_SOLO + 0.065, fechar_base=False)
pts_tapete_terracota = [(-24.2, -2.55), (-13.1, 0.42), (-13.25, 1.18), (-24.35, -1.80)]
extrudar_planta(bm_eixo, pts_tapete_terracota, Z_SOLO, Z_SOLO + 0.075, fechar_base=False)

# Faixas de travessia de pedestres na Av. Washington Soares e vias internas
for k in range(6):
    off = (k - 2.5) * 0.34
    adicionar_caixa(bm_faixas, -25.25, -2.1 + off, Z_SOLO + 0.032, 0.95, 0.16, 0.015, ang_rad=0.05)
for t in range(-14, 15, 3):
    adicionar_caixa(bm_faixas, -25.15, float(t), Z_SOLO + 0.032, 0.11, 1.1, 0.012, ang_rad=0.04)

# ==============================================================================
# 5. PAVILHÃO OESTE (way/1168115616) E PAVILHÃO LESTE (way/1168115880) EM CHEVRON
# ==============================================================================
# Polígonos reais do OSM (simplificados preservando todos os chanfros, ângulos chevron e reentrâncias de entrada)
OSM_PAV_OESTE = [
    (-22.02, 102.87), (-31.02, 103.74), (-29.75, 112.37), (-121.11, 126.05),
    (-123.64, 106.11), (-130.81, 96.69), (-134.68, 96.93),
    (-137.06, 62.28), (-137.66, 29.13),
    # Grande reentrância dupla de acesso principal Oeste:
    (-127.65, 29.26), (-127.10, 5.26), (-122.00, 5.50), (-120.39, -18.04),
    (-130.34, -18.96), (-126.74, -49.69), (-120.69, -85.56),
    (-116.02, -84.49), (-109.26, -113.89),
    # Reentrância de acesso Sul-Oeste:
    (-105.67, -113.01), (-101.73, -127.40), (-95.80, -125.82), (-91.60, -139.95),
    # Empena Sul inclinada e face interna do vale central:
    (-4.34, -113.69), (-13.71, -77.83), (-19.86, -47.07),
    (-24.25, -14.26), (-26.30, 17.55), (-26.31, 47.68), (-24.67, 78.75),
]

OSM_PAV_LESTE = [
    (25.32, -70.09), (22.44, -99.68), (20.76, -111.67), (121.03, -126.70),
    (123.69, -106.86), (130.91, -97.42), (134.63, -97.66),
    (137.22, -59.43), (137.69, -29.80),
    # Reentrância de acesso principal Leste:
    (127.60, -30.00), (126.76, -6.00), (121.91, -6.16), (120.32, 17.20),
    (130.40, 18.03), (127.03, 46.85), (120.69, 84.87),
    (115.92, 83.79), (109.18, 113.37),
    # Reentrância Norte-Leste:
    (105.53, 112.50), (101.66, 126.92), (95.84, 125.29), (91.66, 139.58),
    # Empena Norte inclinada e face interna do vale central:
    (4.25, 112.91), (10.95, 88.93), (18.18, 55.72),
    (23.53, 18.18), (26.05, -11.86), (26.50, -35.96),
]

OSM_BLOCO_CENTRAL = [
    (18.18, 55.72), (-25.36, 69.13), (-26.44, 35.28), (-25.79, 6.02),
    (-22.24, -31.55), (-18.17, -56.26), (25.32, -70.09),
    (26.50, -35.96), (25.06, 2.01), (22.24, 30.02),
]

OSM_BLOCO_NORTE = [
    (-22.02, 102.87), (-25.36, 69.13), (18.18, 55.72),
    (10.95, 88.93), (4.25, 112.91), (-8.69, 111.95), (-7.96, 104.18),
]

Z_BASE_EDIF = Z_SOLO + 0.04
H_PAV = 6.35         # topo da cornija dos pavilhões em Z ~ 6.81 m
Z_TOPO_PAV = Z_BASE_EDIF + H_PAV
Z_TOPO_CENTRAL = Z_BASE_EDIF + 4.35

pts_oeste = [osm_xy(x, y) for (x, y) in OSM_PAV_OESTE]
pts_leste = [osm_xy(x, y) for (x, y) in OSM_PAV_LESTE]
pts_central = [osm_xy(x, y) for (x, y) in OSM_BLOCO_CENTRAL]
pts_norte = [osm_xy(x, y) for (x, y) in OSM_BLOCO_NORTE]

bm_emp_o = obter_bm("Pavilhao_Oeste_Estrutura", "empena")
bm_vid_o = obter_bm("Pavilhao_Oeste_Pele_Vidro", "vidro")
bm_bri_o = obter_bm("Pavilhao_Oeste_Brises_Cobre", "cobre")
bm_bric_o = obter_bm("Pavilhao_Oeste_Brises_Aletas", "cobre_claro")
bm_cob_o = obter_bm("Pavilhao_Oeste_Cobertura", "cobertura_clara")

bm_emp_l = obter_bm("Pavilhao_Leste_Estrutura", "empena")
bm_vid_l = obter_bm("Pavilhao_Leste_Pele_Vidro", "vidro")
bm_bri_l = obter_bm("Pavilhao_Leste_Brises_Cobre", "cobre")
bm_bric_l = obter_bm("Pavilhao_Leste_Brises_Aletas", "cobre_claro")
bm_cob_l = obter_bm("Pavilhao_Leste_Cobertura", "cobertura_clara")

bm_calha = obter_bm("Pavilhoes_Cobertura_Calhas", "cobertura_media")
bm_caix = obter_bm("Pavilhoes_Caixilhos_Sheds", "caixilho")

bm_rasgo = obter_bm("Pavilhoes_Empenas_Rasgos", "empena_escura")

# 5.1 Volumes internos RECUADOS (+0.48 m para dentro do polígono CCW!) em pele de vidro escuro
pts_oeste_vidro = poligono_recuado(pts_oeste, +0.48)
pts_leste_vidro = poligono_recuado(pts_leste, +0.48)
extrudar_planta(bm_vid_o, pts_oeste_vidro, Z_BASE_EDIF, Z_TOPO_PAV - 0.22, chanfro=0.04)
extrudar_planta(bm_vid_l, pts_leste_vidro, Z_BASE_EDIF, Z_TOPO_PAV - 0.22, chanfro=0.04)

# 5.2 Volumes estruturais principais (empenas norte/sul e paredes internas do vale central em marrom-terracota)
def construir_corpo_e_cobertura(
    pts_osm: list[tuple[float, float]],
    bm_emp: bmesh.types.BMesh,
    bm_cob: bmesh.types.BMesh,
    sinal_lado: float,  # -1 para Oeste, +1 para Leste
):
    pts = [osm_xy(x, y) for (x, y) in pts_osm]
    # Platibanda superior perimetral em terracota/bronze contornando todo o pavilhão (+recuo = interno, -recuo = externo)
    pts_ext = poligono_recuado(pts, -0.05)
    pts_int = poligono_recuado(pts, +0.46)
    extrudar_planta(bm_emp, pts_ext, Z_TOPO_PAV - 0.36, Z_TOPO_PAV, chanfro=0.05)
    # Anel de rufo metálico claro coroando a borda da platibanda
    extrudar_planta(bm_cob, poligono_recuado(pts, -0.02), Z_TOPO_PAV, Z_TOPO_PAV + 0.09, chanfro=0.03)
    # Bacia interna da cobertura metálica rebaixada dentro da platibanda
    extrudar_planta(bm_calha, pts_int, Z_TOPO_PAV - 0.30, Z_TOPO_PAV + 0.02, chanfro=0.02)

    # Corpo fechado em concreto/painéis terracota nas empenas Norte, Sul e face interna do vale central!
    if sinal_lado < 0:
        bloco_interno = [
            osm_xy(-22.02, 102.87), osm_xy(-31.02, 103.74), osm_xy(-29.75, 112.37),
            osm_xy(-121.11, 126.05), osm_xy(-123.64, 106.11), osm_xy(-130.81, 96.69),
            osm_xy(-114.0, 93.0), osm_xy(-106.0, -108.0),
            osm_xy(-95.80, -125.82), osm_xy(-91.60, -139.95),
            osm_xy(-4.34, -113.69), osm_xy(-13.71, -77.83), osm_xy(-19.86, -47.07),
            osm_xy(-24.25, -14.26), osm_xy(-26.30, 17.55), osm_xy(-26.31, 47.68), osm_xy(-24.67, 78.75),
        ]
    else:
        bloco_interno = [
            osm_xy(25.32, -70.09), osm_xy(22.44, -99.68), osm_xy(20.76, -111.67),
            osm_xy(121.03, -126.70), osm_xy(123.69, -106.86), osm_xy(130.91, -97.42),
            osm_xy(114.0, -93.0), osm_xy(106.0, 108.0),
            osm_xy(95.84, 125.29), osm_xy(91.66, 139.58),
            osm_xy(4.25, 112.91), osm_xy(10.95, 88.93), osm_xy(18.18, 55.72),
            osm_xy(23.53, 18.18), osm_xy(26.05, -11.86), osm_xy(26.50, -35.96),
        ]
    extrudar_planta(bm_emp, bloco_interno, Z_BASE_EDIF, Z_TOPO_PAV - 0.20, chanfro=0.05)

    # Duas grandes naves metálicas termoacústicas claras na cobertura de cada pavilhão (contidas estritamente na platibanda!)
    s = sinal_lado
    if s < 0:
        nave_int = [osm_xy(-29.0, 99.0), osm_xy(-67.0, 107.0), osm_xy(-56.0, -116.0), osm_xy(-14.0, -106.0)]
        nave_ext = [osm_xy(-73.0, 108.0), osm_xy(-116.0, 115.0), osm_xy(-89.0, -124.0), osm_xy(-61.0, -117.0)]
    else:
        nave_int = [osm_xy(29.0, -99.0), osm_xy(67.0, -107.0), osm_xy(56.0, 116.0), osm_xy(14.0, 106.0)]
        nave_ext = [osm_xy(73.0, -108.0), osm_xy(116.0, -115.0), osm_xy(89.0, 124.0), osm_xy(61.0, 117.0)]

    extrudar_planta(bm_cob, nave_int, Z_TOPO_PAV - 0.02, Z_TOPO_PAV + 0.22, chanfro=0.04)
    extrudar_planta(bm_cob, nave_ext, Z_TOPO_PAV - 0.02, Z_TOPO_PAV + 0.12, chanfro=0.04)
    # Degrau escuro longitudinal marcando a espinha central do telhado (como na foto aérea!)
    p_esp0 = osm_xy(s * 69.0, 105.0 * (-s))
    p_esp1 = osm_xy(s * 58.0, -112.0 * (-s))
    adicionar_faixa_polilinha(bm_caix, [p_esp0, p_esp1], 0.45, Z_TOPO_PAV + 0.04, Z_TOPO_PAV + 0.26)

    # Fileira longitudinal ritmada de 10 sheds/lanternins técnicos retangulares sobre a espinha central!
    for k in range(10):
        t = k / 9.0
        sx = p_esp0[0] + (p_esp1[0] - p_esp0[0]) * t
        sy = p_esp0[1] + (p_esp1[1] - p_esp0[1]) * t
        ang_shed = math.atan2(p_esp1[1] - p_esp0[1], p_esp1[0] - p_esp0[0]) + math.pi * 0.5
        adicionar_caixa(bm_caix, sx, sy, Z_TOPO_PAV + 0.08, 1.38, 1.95, 0.44, ang_rad=ang_shed, chanfro=0.03)
        adicionar_caixa(bm_cob, sx, sy, Z_TOPO_PAV + 0.50, 1.56, 2.14, 0.12, ang_rad=ang_shed, chanfro=0.03)


construir_corpo_e_cobertura(OSM_PAV_OESTE, bm_emp_o, bm_cob_o, -1.0)
construir_corpo_e_cobertura(OSM_PAV_LESTE, bm_emp_l, bm_cob_l, +1.0)


# 5.3 Pilastras e rasgos verticais ritmados nas empenas Sul e Norte (visíveis à direita da foto aérea!)
def adicionar_pilastras_empena(bm_emp: bmesh.types.BMesh, bm_ras: bmesh.types.BMesh, p_ini: tuple[float, float], p_fim: tuple[float, float], n_rasgos: int = 9):
    x1, y1 = osm_xy(*p_ini)
    x2, y2 = osm_xy(*p_fim)
    dx, dy = x2 - x1, y2 - y1
    ang = math.atan2(dy, dx)
    comp = math.hypot(dx, dy)
    # Em polígono CCW (p_ini -> p_fim), a normal EXTERNA é (+dy/comp, -dx/comp)!
    nx, ny = dy / comp, -dx / comp
    for i in range(1, n_rasgos + 1):
        f = i / (n_rasgos + 1)
        px = x1 + dx * f
        py = y1 + dy * f
        adicionar_caixa(bm_ras, px + nx * 0.06, py + ny * 0.06, Z_BASE_EDIF + 0.35, 0.26, 0.14, H_PAV - 0.95, ang_rad=ang)
        adicionar_caixa(bm_emp, px + (dx / (n_rasgos + 1)) * 0.5 + nx * 0.09, py + (dy / (n_rasgos + 1)) * 0.5 + ny * 0.09, Z_BASE_EDIF, 0.36, 0.18, H_PAV - 0.32, ang_rad=ang, chanfro=0.02)


# Empenas Sul e Norte em sentido CCW (normal externa apontando para fora!)
adicionar_pilastras_empena(bm_emp_o, bm_rasgo, (-91.60, -139.95), (-4.34, -113.69), 9)
adicionar_pilastras_empena(bm_emp_l, bm_rasgo, (20.76, -111.67), (121.03, -126.70), 9)
adicionar_pilastras_empena(bm_emp_o, bm_rasgo, (-29.75, 112.37), (-121.11, 126.05), 8)
adicionar_pilastras_empena(bm_emp_l, bm_rasgo, (91.66, 139.58), (4.25, 112.91), 8)


# 5.4 CORTINA SINUOSA/ONDULADA DE BRISES DE ALUMÍNIO COR COBRE/FALÉSIA (Assinatura Arquitetônica do CEC!)
def construir_cortina_brises_ondulada(
    bm_cobre: bmesh.types.BMesh,
    bm_aletas: bmesh.types.BMesh,
    baias_osm: list[tuple[tuple[float, float], tuple[float, float], float]],
    z_base_brise: float,
    z_topo_brise: float,
    espessura: float = 0.16,
):
    """
    Constrói baias côncavas/sinuosas facetadas de brises cor cobre suspensas diante da pele de vidro recuada,
    com nervuras verticais iluminadas (cobre_claro) que capturam a luz direcional como na foto real.
    """
    for (p0_osm, p1_osm, flecha_m) in baias_osm:
        x0, y0 = osm_xy(*p0_osm)
        x1, y1 = osm_xy(*p1_osm)
        dx, dy = x1 - x0, y1 - y0
        comp = math.hypot(dx, dy)
        if comp < 0.2:
            continue
        ux, uy = dx / comp, dy / comp
        # Normal apontando para fora da fachada
        nx, ny = -uy, ux
        n_seg = max(5, int(round(comp / 0.72)))
        pts_frente = []
        for i in range(n_seg + 1):
            t = i / n_seg
            # Curva senoidal côncava/ondulada característica de cada pano da fachada do CEC
            arco = math.sin(math.pi * t) * flecha_m
            px = x0 + dx * t + nx * arco
            py = y0 + dy * t + ny * arco
            pts_frente.append((px, py))

        # Construir os painéis verticais facetados da cortina de brise
        for i in range(n_seg):
            ax, ay = pts_frente[i]
            bx, by = pts_frente[i + 1]
            # Variação sutil de altura na barra inferior dos brises (desenho orgânico da saia metálica)
            z_inf_a = z_base_brise + 0.18 * math.sin(math.pi * (i / n_seg))
            z_inf_b = z_base_brise + 0.18 * math.sin(math.pi * ((i + 1) / n_seg))
            ax_in, ay_in = ax - nx * espessura, ay - ny * espessura
            bx_in, by_in = bx - nx * espessura, by - ny * espessura

            vf0 = bm_cobre.verts.new((ax, ay, z_inf_a))
            vf1 = bm_cobre.verts.new((bx, by, z_inf_b))
            vf2 = bm_cobre.verts.new((bx, by, z_topo_brise))
            vf3 = bm_cobre.verts.new((ax, ay, z_topo_brise))

            vb0 = bm_cobre.verts.new((ax_in, ay_in, z_inf_a))
            vb1 = bm_cobre.verts.new((bx_in, by_in, z_inf_b))
            vb2 = bm_cobre.verts.new((bx_in, by_in, z_topo_brise))
            vb3 = bm_cobre.verts.new((ax_in, ay_in, z_topo_brise))

            bm_cobre.faces.new((vf0, vf1, vf2, vf3))       # face externa
            bm_cobre.faces.new((vb3, vb2, vb1, vb0))       # face interna
            bm_cobre.faces.new((vf3, vf2, vb2, vb3))       # topo
            bm_cobre.faces.new((vb0, vb1, vf1, vf0))       # fundo suspenso
            if i == 0:
                bm_cobre.faces.new((vb0, vf0, vf3, vb3))
            if i == n_seg - 1:
                bm_cobre.faces.new((vf1, vb1, vb2, vf2))

            # Nervura/montante vertical em cobre claro marcando cada junta dos painéis
            ang_p = math.atan2(by - ay, bx - ax)
            adicionar_caixa(
                bm_aletas,
                ax + nx * 0.05,
                ay + ny * 0.05,
                z_inf_a,
                0.08,
                0.18,
                z_topo_brise - z_inf_a,
                ang_rad=ang_p,
            )


# Baias onduladas CONTÍNUAS da Fachada Oeste (de Norte para Sul; normal externa aponta para -X Oeste, logo flecha POSITIVA curva côncava/convexa com fluidez!)
BAIAS_OESTE = [
    ((-130.8, 96.7), (-134.8, 96.9), +0.10),
    ((-134.8, 96.9), (-137.1, 63.0), -0.32),   # Onda Norte 1
    ((-137.1, 63.0), (-137.7, 29.2), -0.34),   # Onda Norte 2
    ((-137.7, 29.2), (-127.6, 26.5), +0.16),   # Dobra V da Entrada Principal Norte
    ((-127.6, 26.5), (-127.1, 5.5),  -0.24),   # Pano recuado sobre o Átrio Principal
    ((-127.1, 5.5),  (-122.0, 5.5),  +0.10),   # Dente central entre os dois átrios
    ((-122.0, 5.5),  (-120.4, -18.0), -0.24),  # Segundo pano do Átrio Central
    ((-120.4, -18.0), (-130.4, -19.0), +0.16), # Dobra V de retorno
    ((-130.4, -19.0), (-126.8, -51.0), -0.36), # Grande Onda Central-Sul 1
    ((-126.8, -51.0), (-120.7, -85.5), -0.36), # Grande Onda Sul 2
    ((-120.7, -85.5), (-116.0, -84.6), +0.10), # Dobra intermediária Sul
    ((-116.0, -84.6), (-109.3, -113.8), -0.32),# Onda Sul 3
    ((-109.3, -113.8), (-105.6, -113.1), +0.08),
    ((-105.6, -113.1), (-95.8, -126.0), -0.22),# Pórtico Entrada Sul-Oeste
]

# Baias onduladas simétricas CONTÍNUAS da Fachada Leste (de Sul para Norte)
BAIAS_LESTE = [
    ((130.9, -97.4), (134.6, -97.6), +0.10),
    ((134.6, -97.6), (137.2, -60.0), -0.32),
    ((137.2, -60.0), (137.7, -29.8), -0.34),
    ((137.7, -29.8), (127.6, -27.0), +0.16),
    ((127.6, -27.0), (126.8, -6.0),  -0.24),
    ((126.8, -6.0),  (121.9, -6.0),  +0.10),
    ((121.9, -6.0),  (120.3, 17.2),  -0.24),
    ((120.3, 17.2),  (130.4, 18.2),  +0.16),
    ((130.4, 18.2),  (127.0, 48.0),  -0.36),
    ((127.0, 48.0),  (120.7, 84.8),  -0.36),
    ((120.7, 84.8),  (115.9, 83.8),  +0.10),
    ((115.9, 83.8),  (109.2, 113.3), -0.32),
    ((109.2, 113.3), (105.5, 112.5), +0.08),
    ((105.5, 112.5), (95.8, 125.4),  -0.22),
]

construir_cortina_brises_ondulada(bm_bri_o, bm_bric_o, BAIAS_OESTE, Z_BASE_EDIF + 1.15, Z_TOPO_PAV - 0.04)
construir_cortina_brises_ondulada(bm_bri_l, bm_bric_l, BAIAS_LESTE, Z_BASE_EDIF + 1.15, Z_TOPO_PAV - 0.04)

# Escadarias, patamares e rampas monumentais nas reentrâncias de entrada (Oeste e Leste)
bm_esc = obter_bm("Acessos_Escadarias_Rampas", "cariri")
for (rx_osm, ry_osm, larg_y, prof_x, s_lado) in [
    (-131.5, 17.0, 2.6, 1.5, -1.0),
    (-125.5, -6.0, 2.8, 1.5, -1.0),
    (-103.5, -120.0, 2.0, 1.3, -1.0),
    (131.5, -17.0, 2.6, 1.5, +1.0),
    (125.5, 6.0, 2.8, 1.5, +1.0),
    (103.5, 119.0, 2.0, 1.3, +1.0),
]:
    cx, cy = osm_xy(rx_osm, ry_osm)
    for deg in range(3):
        f = 1.0 - deg * 0.25
        adicionar_caixa(bm_esc, cx - s_lado * deg * 0.22, cy, Z_SOLO + 0.05, prof_x * f, larg_y * (1.0 - deg * 0.08), 0.11 * (deg + 1), ang_rad=-0.08, chanfro=0.02)
    # Marquise escura de entrada sob a cortina de cobre
    adicionar_caixa(bm_caix, cx - s_lado * 0.15, cy, Z_BASE_EDIF + 1.02, prof_x * 0.85, larg_y * 0.95, 0.14, ang_rad=-0.08, chanfro=0.02)

# ==============================================================================
# 6. BLOCO CENTRAL DE INTERLIGAÇÃO (way/1168115951), TORRES DE RESFRIAMENTO E CAIXA-D'ÁGUA
# ==============================================================================
bm_cent = obter_bm("Bloco_Central_Interligacao", "empena")
bm_tec = obter_bm("Central_Torres_Resfriamento", "metal_tecnico")
bm_cx_agua = obter_bm("Caixa_Dagua_Metalica_Norte", "metal_tecnico")

# Corpo do Bloco Central no vale entre os dois pavilhões
extrudar_planta(bm_cent, pts_central, Z_BASE_EDIF, Z_TOPO_CENTRAL, chanfro=0.05)
extrudar_planta(bm_calha, poligono_recuado(pts_central, +0.35), Z_TOPO_CENTRAL, Z_TOPO_CENTRAL + 0.10, chanfro=0.02)

# Claraboias lineares envidraçadas no vale central ladeando a central de ar-condicionado
cx_val, cy_val = osm_xy(0.0, 0.0)
ANG_VALE = math.radians(-5.0)
adicionar_caixa(bm_vid_o, cx_val - 2.35, cy_val, Z_TOPO_CENTRAL + 0.08, 0.75, 11.8, 0.22, ang_rad=ANG_VALE, chanfro=0.03)
adicionar_caixa(bm_vid_l, cx_val + 2.35, cy_val, Z_TOPO_CENTRAL + 0.08, 0.75, 11.8, 0.22, ang_rad=ANG_VALE, chanfro=0.03)

# Bacia / cercamento técnico metálico das torres de resfriamento (bem no centro da foto aérea!)
adicionar_caixa(bm_caix, cx_val, cy_val + 0.2, Z_TOPO_CENTRAL + 0.08, 3.35, 12.2, 0.62, ang_rad=ANG_VALE, chanfro=0.04)

# Duas fileiras paralelas de 9 torres de resfriamento cilíndricas (18 unidades) com bocais de exaustão escuros
cv, sv = math.cos(ANG_VALE), math.sin(ANG_VALE)
for ix in (-0.82, 0.82):
    for iy in range(9):
        yl = (iy - 4.0) * 1.26 + 0.2
        tx = cx_val + ix * cv - yl * sv
        ty = cy_val + ix * sv + yl * cv
        adicionar_cilindro(bm_tec, tx, ty, Z_TOPO_CENTRAL + 0.15, Z_TOPO_CENTRAL + 1.18, 0.50, 0.48, seg=14, chanfro_topo=0.04)
        adicionar_cilindro(bm_caix, tx, ty, Z_TOPO_CENTRAL + 1.16, Z_TOPO_CENTRAL + 1.28, 0.34, 0.30, seg=12)

# Bloco técnico baixo ao Norte (way/1168115788) + icônica Caixa-d'Água Cilíndrica Metálica prateada!
extrudar_planta(bm_cent, pts_norte, Z_BASE_EDIF, Z_BASE_EDIF + 1.35, chanfro=0.04)
extrudar_planta(bm_calha, poligono_recuado(pts_norte, +0.25), Z_BASE_EDIF + 1.35, Z_BASE_EDIF + 1.44, chanfro=0.02)

wx, wy = osm_xy(-19.5, 96.0)  # posição exata da grande caixa-d'água cilíndrica metálica vista na foto aérea
adicionar_cilindro(bm_caix, wx, wy, Z_BASE_EDIF, Z_BASE_EDIF + 1.65, 1.32, 1.32, seg=20)
adicionar_cilindro(bm_cx_agua, wx, wy, Z_BASE_EDIF + 1.65, Z_BASE_EDIF + 6.32, 1.46, 1.46, seg=24, chanfro_topo=0.06)
adicionar_cilindro(bm_cob_o, wx, wy, Z_BASE_EDIF + 6.32, Z_BASE_EDIF + 6.46, 1.38, 0.20, seg=24)
# Costuras verticais metálicas no cilindro da caixa-d'água
for i in range(8):
    a = 2.0 * math.pi * i / 8.0
    adicionar_caixa(bm_cx_agua, wx + math.cos(a) * 1.47, wy + math.sin(a) * 1.47, Z_BASE_EDIF + 1.70, 0.08, 0.08, 4.55, ang_rad=a)


# ==============================================================================
# 7. CONVERTER BMESHES EM OBJETOS BLENDER LIMPOS, VALIDAR LIMITES E EXPORTAR GLB
# ==============================================================================
total_tris = 0
r_max_global = 0.0
z_min_global = 999.0
z_max_global = -999.0

for nome_obj, (mat, bm) in GRUPOS.items():
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)

    # Remover eventuais faces degeneradas de área quase nula
    faces_deg = [f for f in bm.faces if f.calc_area() < 1e-6]
    if faces_deg:
        bmesh.ops.delete(bm, geom=faces_deg, context="FACES")

    malha = bpy.data.meshes.new(f"Mesh_{nome_obj}")
    bm.to_mesh(malha)
    bm.free()

    malha.materials.append(mat)
    for poly in malha.polygons:
        poly.use_smooth = False

    obj = bpy.data.objects.new(nome_obj, malha)
    cena.collection.objects.link(obj)

    total_tris += len(malha.polygons)
    for v in malha.vertices:
        r_max_global = max(r_max_global, math.hypot(v.co.x, v.co.y))
        z_min_global = min(z_min_global, v.co.z)
        z_max_global = max(z_max_global, v.co.z)

print(
    f"[centroEventos.py] Objetos={len(GRUPOS)} | Materiais={len(bpy.data.materials)} | "
    f"Triangulos={total_tris} | rMax={r_max_global:.2f}m | zMin={z_min_global:.3f}m | zMax={z_max_global:.2f}m"
)
assert z_min_global >= -0.001, f"ERRO: vértice abaixo de Z=0 ({z_min_global})"
assert r_max_global <= 33.35, f"ERRO: raio excedeu 33.35m ({r_max_global})"

os.makedirs("src/marcos/pecas", exist_ok=True)
arq_saida = os.path.abspath("src/marcos/pecas/centroEventos.glb")


def exportar_glb_cena(caminho: str):
    """Exporta a cena do Blender 4.3 para GLB 2.0 binário (export_yup=True, export_apply=True), sem depender de numpy."""
    import json
    import struct

    try:
        import numpy  # noqa: F401
        bpy.ops.export_scene.gltf(
            filepath=caminho,
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_materials="EXPORT",
        )
        return
    except ModuleNotFoundError:
        pass

    dg = bpy.context.evaluated_depsgraph_get()
    mats_lista: list[bpy.types.Material] = []
    mat_idx_map: dict[str, int] = {}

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
        uv_layer = me.uv_layers.active.data if me.uv_layers.active else None

        # Agrupar triângulos por índice de material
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
            uv_list: list[tuple[float, float]] = []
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
                    if uv_layer is not None:
                        uv = uv_layer[loop_i].uv
                        u, v = float(uv.x), float(1.0 - uv.y)
                        chave = (round(px, 5), round(py, 5), round(pz, 5), round(nx, 4), round(ny, 4), round(nz, 4), round(u, 4), round(v, 4))
                    else:
                        u, v = 0.0, 0.0
                        chave = (round(px, 5), round(py, 5), round(pz, 5), round(nx, 4), round(ny, 4), round(nz, 4))

                    vi = v_map.get(chave)
                    if vi is None:
                        vi = len(pos_list)
                        v_map[chave] = vi
                        pos_list.append((px, py, pz))
                        nor_list.append((nx, ny, nz))
                        if uv_layer is not None:
                            uv_list.append((u, v))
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

            attrs = {"POSITION": acc_pos, "NORMAL": acc_nor}
            if uv_layer is not None and uv_list:
                uv_bytes = struct.pack(f"<{len(uv_list) * 2}f", *(c for uv in uv_list for c in uv))
                bv_uv = anexar_buffer(uv_bytes, 34962)
                acc_uv = len(gltf_accessors)
                gltf_accessors.append({
                    "bufferView": bv_uv, "componentType": 5126, "count": len(uv_list),
                    "type": "VEC2",
                })
                attrs["TEXCOORD_0"] = acc_uv

            bv_idx = anexar_buffer(idx_bytes, 34963)
            acc_idx = len(gltf_accessors)
            gltf_accessors.append({
                "bufferView": bv_idx, "componentType": 5125, "count": len(indices),
                "type": "SCALAR",
            })

            primitivas.append({
                "attributes": attrs,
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
        "scenes": [{"name": "Cena_Marco", "nodes": list(range(len(gltf_nodes)))}],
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


exportar_glb_cena(arq_saida)
print(f"[centroEventos.py] Exportado com sucesso: {arq_saida} ({os.path.getsize(arq_saida) // 1024} KB)")
