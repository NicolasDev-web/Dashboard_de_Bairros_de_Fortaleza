"""
Reconstrução 3D de alta fidelidade histórica e arquitetônica do Mercado da Aerolândia (Fortaleza – CE).
Gera `src/marcos/pecas/mercadoAerolandia.glb` a partir dos dados reais do OpenStreetMap e fotos documentais:
  - Pavilhão histórico em ferro fundido de 1897 (Guillot Pelletier, Orléans — irmão do Mercado dos Pinhões),
    way/546683529 (40.5 x 21.5 m, height=10.2 m, rumo=167°):
      * Nave central elevada com 9 tesouras treliçadas em arco abatido, cobertura ondulada arqueada e cumeeira linear;
      * Duas alas laterais mais baixas com marquise perimetral e mãos-francesas curvas;
      * 36 colunas cilíndricas em ferro verde-menta/verdigris com capitéis estilizados;
      * Duas faixas contínuas de clerestório com venezianas metálicas e friso em "X" de vitral âmbar e violeta;
      * Frontões triangulares centrais (Oeste e Leste) com crista/voluta rendilhada e lunetas semicirculares raiadas;
      * Empenas de topo (Norte e Sul) com lunetas semicirculares de vitral em raios de sol (âmbar/violeta);
      * Gradil perimetral com lanças sobre mureta baixa, portões ornamentais, boxes internos e luminárias pendentes.
  - Entorno real do OSM (dentro do disco R <= 32.8 m):
      * Calçadão/praça (way/1128460436), estacionamento oeste (way/869208598), anexo comercial nordeste
        (way/1109812743), quadra poliesportiva leste (way/556191871) e Travessa Vasconcelos ao sul (way/274801924).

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


MAT_FERRO_MENTA = criar_material("Mat_Ferro_Verde_Menta", "#699a89", 0.48, 0.28)
MAT_FERRO_CLARO = criar_material("Mat_Ferro_Frontao_Claro", "#82b4a3", 0.46, 0.26)
MAT_FERRO_ESCURO = criar_material("Mat_Ferro_Verde_Escuro", "#3f5f55", 0.54, 0.30)
MAT_TELHA_ZINCO = criar_material("Mat_Telha_Metalica_Zinco", "#bcc4cc", 0.50, 0.32)
MAT_TELHA_SOMBRA = criar_material("Mat_Telha_Nervura_Zinco", "#98a3ad", 0.54, 0.32)
MAT_VITRAL_AMBAR = criar_material("Mat_Vitral_Ambar", "#f2a622", 0.22, 0.05, double_sided=True)
MAT_VITRAL_VIOLETA = criar_material("Mat_Vitral_Violeta", "#a86ec2", 0.24, 0.05, double_sided=True)
MAT_PEDRA_MURETA = criar_material("Mat_Pedra_Mureta_Base", "#9e988d", 0.88, 0.0)
MAT_PISO_MERCADO = criar_material("Mat_Piso_Mercado_Cimento", "#b8b4ab", 0.84, 0.0)
MAT_BOX_METAL = criar_material("Mat_Box_Comercial_Metal", "#929699", 0.55, 0.28)
MAT_BOX_ESCURO = criar_material("Mat_Box_Interior_Sombra", "#3d4245", 0.88, 0.05)
MAT_LUMINARIA = criar_material("Mat_Luminaria_Cupula", "#d9b468", 0.45, 0.20)
MAT_CALCADA = criar_material("Mat_Calcada_Praca", "#d2ccc0", 0.90, 0.0)
MAT_ASFALTO = criar_material("Mat_Asfalto_Entorno", "#474b52", 0.92, 0.0)
MAT_FAIXA = criar_material("Mat_Faixa_Sinalizacao", "#eceae4", 0.82, 0.0)
MAT_QUADRA_PISO = criar_material("Mat_Quadra_Poliesportiva", "#3c6e85", 0.84, 0.0)
MAT_QUADRA_BORDA = criar_material("Mat_Quadra_Borda_Terra", "#b56a4c", 0.86, 0.0)
MAT_ANEXO_PAREDE = criar_material("Mat_Anexo_Alvenaria", "#e3dac8", 0.86, 0.0)
MAT_ANEXO_DETALHE = criar_material("Mat_Anexo_Detalhe_Verde", "#578073", 0.65, 0.15)


# ——— Transformação real do OSM (rumo 167° => rotação +12.65° CCW em Z) ———

ANG_MERCADO = math.radians(12.65)
COS_A = math.cos(ANG_MERCADO)
SIN_A = math.sin(ANG_MERCADO)
CENTRO_U = -2.2   # desloca levemente para oeste para abrigar quadra a leste e estacionamento a oeste
CENTRO_V = 0.8
M_LOCAL = Matrix.Translation((0.0, 0.0, 0.0)) @ Euler((0.0, 0.0, ANG_MERCADO)).to_matrix().to_4x4()


def para_mundo_xy(u: float, v: float):
    """Converte coordenadas locais (u=leste local, v=norte local) para mundo Blender (x, y)."""
    x = u * COS_A - v * SIN_A
    y = u * SIN_A + v * COS_A
    return x, y


def mat_local(u: float, v: float, z: float, rot_z_local: float = 0.0) -> Matrix:
    x, y = para_mundo_xy(u, v)
    return Matrix.Translation((x, y, z)) @ Euler((0.0, 0.0, ANG_MERCADO + rot_z_local)).to_matrix().to_4x4()


# ——— Utilitários de BMesh ———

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


def add_box_local(bm: bmesh.types.BMesh, u: float, v: float, z0: float, lu: float, lv: float, h: float,
                  chanfro: float = 0.0, rot_z_local: float = 0.0):
    t = bmesh.new()
    bmesh.ops.create_cube(t, size=1.0)
    for vert in t.verts:
        vert.co.x *= lu
        vert.co.y *= lv
        vert.co.z *= h
    if chanfro > 0:
        off = min(chanfro, lu * 0.22, lv * 0.22, h * 0.22)
        if off > 0.004:
            bmesh.ops.bevel(t, geom=list(t.edges), offset=off, segments=1, affect="EDGES")
    m = mat_local(u, v, z0 + h * 0.5, rot_z_local)
    bmesh.ops.transform(t, matrix=m, verts=t.verts)
    mesclar_bm(bm, t)


def add_cilindro_local(bm: bmesh.types.BMesh, u: float, v: float, z0: float, r1: float, r2: float, h: float, segs: int = 8):
    t = bmesh.new()
    bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
    m = mat_local(u, v, z0 + h * 0.5)
    bmesh.ops.transform(t, matrix=m, verts=t.verts)
    mesclar_bm(bm, t)


def add_barra_local(bm: bmesh.types.BMesh, p1: Vector, p2: Vector, esp: float, larg: float = None):
    """Cria uma barra prismática reta no sistema local (u, v, z) ligando p1 a p2."""
    if larg is None:
        larg = esp
    d = p2 - p1
    comp = d.length
    if comp < 1e-4:
        return
    t = bmesh.new()
    bmesh.ops.create_cube(t, size=1.0)
    for vert in t.verts:
        vert.co.x *= larg
        vert.co.y *= esp
        vert.co.z *= comp
    dir_n = d.normalized()
    quat = Vector((0, 0, 1)).rotation_difference(dir_n)
    mid = (p1 + p2) * 0.5
    m_loc = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
    bmesh.ops.transform(t, matrix=M_LOCAL @ m_loc, verts=t.verts)
    mesclar_bm(bm, t)


def clip_convexo_circulo(pts_w: list, raio: float, n_circ: int = 48) -> list:
    """Intersecção exata (Sutherland-Hodgman) de um polígono convexo com um polígono regular inscrito de raio `raio`."""
    poly = list(pts_w)
    # Corta pelo polígono regular de n_circ lados (sempre convexo!)
    for k in range(n_circ):
        a0 = 2.0 * math.pi * k / n_circ
        a1 = 2.0 * math.pi * (k + 1) / n_circ
        c0 = Vector((math.cos(a0) * raio, math.sin(a0) * raio))
        c1 = Vector((math.cos(a1) * raio, math.sin(a1) * raio))
        edge = c1 - c0
        # Normal apontando para dentro (esquerda de c0->c1)
        n_in = Vector((-edge.y, edge.x))

        def dentro(p):
            return (p - c0).dot(n_in) >= -1e-6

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
                    t = ds / (ds - de)
                    out.append(s.lerp(e, t))
            elif de >= -1e-6:
                t = ds / (ds - de)
                out.append(s.lerp(e, t))
                out.append(e)
        poly = out
    # Remove vértices quase duplicados
    limpo = []
    for p in poly:
        if not limpo or (p - limpo[-1]).length > 0.04:
            limpo.append(p)
    if len(limpo) > 2 and (limpo[0] - limpo[-1]).length < 0.04:
        limpo.pop()
    return limpo


def add_poligono_extrudado_local(bm: bmesh.types.BMesh, pts_uv: list, z0: float, h: float, raio_clip: float = 32.0):
    """Extruda um polígono convexo 2D em coordenadas locais (u, v) com recorte exato contra o disco de raio `raio_clip`."""
    pts_w = [Vector(para_mundo_xy(u, v)) for (u, v) in pts_uv]
    # Garante CCW antes do clip
    area = sum(pts_w[i].x * pts_w[(i + 1) % len(pts_w)].y - pts_w[(i + 1) % len(pts_w)].x * pts_w[i].y for i in range(len(pts_w)))
    if area < 0:
        pts_w.reverse()
    pts_clip = clip_convexo_circulo(pts_w, raio_clip, n_circ=36)
    if len(pts_clip) < 3:
        return
    t = bmesh.new()
    v_bot = [t.verts.new((p.x, p.y, z0)) for p in pts_clip]
    v_top = [t.verts.new((p.x, p.y, z0 + h)) for p in pts_clip]
    t.verts.ensure_lookup_table()
    m = len(pts_clip)
    t.faces.new(v_top)
    t.faces.new(list(reversed(v_bot)))
    for i in range(m):
        j = (i + 1) % m
        t.faces.new((v_bot[i], v_bot[j], v_top[j], v_top[i]))
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    mesclar_bm(bm, t)


# ——— Geometria da Nave Central, Alas, Tesouras, Clerestórios e Vitrais ———

U0 = CENTRO_U          # -2.2
V0 = CENTRO_V          # +0.8
L_PAV = 31.2           # comprimento total (8 vãos de 3.90 m)
NV = 8
DV = L_PAV / NV        # 3.90 m
V_LIST = [V0 - L_PAV * 0.5 + i * DV for i in range(NV + 1)]

MEIA_NAVE = 4.90       # nave central: 9.80 m
MEIA_ALA = 8.40        # largura total colunas externas: 16.80 m
MEIA_MARQ = 9.55       # projeção externa da marquise lateral
Z_PISO = 0.42
Z_MURETA = 1.12
Z_ALA_EXT = 4.55       # altura da viga externa da ala
Z_ALA_INT = 5.45       # altura da junção do telhado da ala com a nave central
Z_NAVE_BEIRAL = 7.75   # beiral da nave central
Z_NAVE_TOPO = 11.15    # cumeeira do telhado arqueado da nave central


def z_arco_nave(du: float, topo: float = Z_NAVE_TOPO, beiral: float = Z_NAVE_BEIRAL, meia_larg: float = MEIA_NAVE) -> float:
    """Perfil suavemente arqueado da cobertura / tesouras da nave central (fiel à ref-1.jpg)."""
    t = min(1.0, abs(du) / meia_larg)
    # Combinação suave de arco circular abatido + 2 águas sutis para leitura fiel à ref-1.jpg
    return beiral + (topo - beiral) * (1.0 - 0.72 * (t ** 1.75) - 0.28 * t)


def construir_luneta_vitral(bm_ambar, bm_violeta, bm_ferro, cx_u, cy_v, z_base, raio, esp_chapa, eixo_normal: str, n_gomos: int = 12):
    """
    Constrói a icônica luneta semicircular em raios de sol (ref-1, ref-2, ref-4):
      - Gomos radiais alternando amarelo-âmbar e violeta-lavanda;
      - Anel externo com faixa em "X" alternada;
      - Raios radiais de ferro e aro semicircular moldurado em 3D.
    eixo_normal: 'U' (fachadas Oeste/Leste, plano V-Z) ou 'V' (fachadas Norte/Sul, plano U-Z).
    """
    r_miolo = raio * 0.16
    r_anel = raio * 0.80
    r_ext = raio

    def pt(r_val, ang, offset_n=0.0):
        c = math.cos(ang) * r_val
        s = math.sin(ang) * r_val
        if eixo_normal == "U":
            return Vector((cx_u + offset_n, cy_v + c, z_base + s))
        else:
            return Vector((cx_u + c, cy_v + offset_n, z_base + s))

    # Gomos internos e borda externa alternados em âmbar e violeta
    for i in range(n_gomos):
        a0 = math.pi * i / n_gomos
        a1 = math.pi * (i + 1) / n_gomos
        bm_gomo = bm_ambar if (i % 2 == 0) else bm_violeta
        bm_anel = bm_violeta if (i % 2 == 0) else bm_ambar

        # Placa dupla fina (visível de dentro e de fora)
        for off in (-esp_chapa * 0.5, esp_chapa * 0.5):
            # Gomo principal
            t = bmesh.new()
            p0 = M_LOCAL @ pt(r_miolo, a0, off)
            p1 = M_LOCAL @ pt(r_anel, a0, off)
            p2 = M_LOCAL @ pt(r_anel, a1, off)
            p3 = M_LOCAL @ pt(r_miolo, a1, off)
            vs = [t.verts.new(p) for p in (p0, p1, p2, p3)]
            t.faces.new(vs if off > 0 else list(reversed(vs)))
            mesclar_bm(bm_gomo, t)

            # Segmento do anel externo
            t2 = bmesh.new()
            q0 = M_LOCAL @ pt(r_anel, a0, off)
            q1 = M_LOCAL @ pt(r_ext, a0, off)
            q2 = M_LOCAL @ pt(r_ext, a1, off)
            q3 = M_LOCAL @ pt(r_anel, a1, off)
            vs2 = [t2.verts.new(p) for p in (q0, q1, q2, q3)]
            t2.faces.new(vs2 if off > 0 else list(reversed(vs2)))
            mesclar_bm(bm_anel, t2)

        # Raio metálico radial + "X" rendilhado no anel externo
        add_barra_local(bm_ferro, pt(r_miolo, a0, 0.0), pt(r_ext, a0, 0.0), 0.065, 0.065)
        add_barra_local(bm_ferro, pt(r_anel, a0, 0.0), pt(r_ext, a1, 0.0), 0.045, 0.045)
        add_barra_local(bm_ferro, pt(r_ext, a0, 0.0), pt(r_anel, a1, 0.0), 0.045, 0.045)
        # Segmentos dos arcos interno, médio e externo
        add_barra_local(bm_ferro, pt(r_miolo, a0, 0.0), pt(r_miolo, a1, 0.0), 0.06, 0.06)
        add_barra_local(bm_ferro, pt(r_anel, a0, 0.0), pt(r_anel, a1, 0.0), 0.065, 0.065)
        add_barra_local(bm_ferro, pt(r_ext, a0, 0.0), pt(r_ext, a1, 0.0), 0.10, 0.10)

    # Último raio e barra horizontal base
    add_barra_local(bm_ferro, pt(r_miolo, math.pi, 0.0), pt(r_ext, math.pi, 0.0), 0.065, 0.065)
    add_barra_local(bm_ferro, pt(r_ext, 0.0, 0.0), pt(r_ext, math.pi, 0.0), 0.09, 0.09)


def construir_friso_vitral_x(bm_ambar, bm_violeta, bm_ferro, p_ini: Vector, p_fim: Vector, alt: float, n_mod: int, esp: float = 0.05):
    """Constrói a faixa contínua de quadradinhos em 'X' com vitrais alternados âmbar/violeta (ref-1, ref-4)."""
    d = p_fim - p_ini
    n_vec = Vector((-d.y, d.x, 0.0)).normalized()
    # Barras horizontais superior e inferior
    add_barra_local(bm_ferro, p_ini, p_fim, 0.065, 0.065)
    add_barra_local(bm_ferro, p_ini + Vector((0, 0, alt)), p_fim + Vector((0, 0, alt)), 0.065, 0.065)
    for i in range(n_mod):
        t0 = i / n_mod
        t1 = (i + 1) / n_mod
        a = p_ini.lerp(p_fim, t0)
        b = p_ini.lerp(p_fim, t1)
        a_top = a + Vector((0, 0, alt))
        b_top = b + Vector((0, 0, alt))
        bm_v = bm_ambar if (i % 2 == 0) else bm_violeta
        # Placa dupla de vitral
        for sinal in (-1.0, 1.0):
            off = n_vec * (esp * 0.5 * sinal)
            t = bmesh.new()
            vs = [t.verts.new(M_LOCAL @ p) for p in (a + off, b + off, b_top + off, a_top + off)]
            t.faces.new(vs if sinal > 0 else list(reversed(vs)))
            mesclar_bm(bm_v, t)
        # Montante vertical + diagonais em X
        add_barra_local(bm_ferro, a, a_top, 0.045, 0.045)
        add_barra_local(bm_ferro, a, b_top, 0.036, 0.036)
        add_barra_local(bm_ferro, b, a_top, 0.036, 0.036)
    add_barra_local(bm_ferro, p_fim, p_fim + Vector((0, 0, alt)), 0.045, 0.045)


# ——— Inicialização dos BMeshes agrupados por material/parte ———

bm_ferro_colunas = bmesh.new()
bm_ferro_tesouras = bmesh.new()
bm_ferro_gradil = bmesh.new()
bm_ferro_frontao = bmesh.new()
bm_ferro_venezianas = bmesh.new()
bm_telha_nave = bmesh.new()
bm_telha_nervuras = bmesh.new()
bm_vitral_ambar = bmesh.new()
bm_vitral_violeta = bmesh.new()
bm_mureta = bmesh.new()
bm_piso_mercado = bmesh.new()
bm_boxes = bmesh.new()
bm_boxes_escuro = bmesh.new()
bm_luminarias = bmesh.new()

bm_calcada = bmesh.new()
bm_asfalto = bmesh.new()
bm_faixas = bmesh.new()
bm_quadra_piso = bmesh.new()
bm_quadra_borda = bmesh.new()
bm_anexo_parede = bmesh.new()
bm_anexo_detalhe = bmesh.new()


# ——— 1. BASE, PISO INTERNO E MURETA PERIMETRAL DO MERCADO ———

add_box_local(bm_piso_mercado, U0, V0, 0.15, MEIA_ALA * 2 + 0.60, L_PAV + 0.60, Z_PISO - 0.15, chanfro=0.06)

# Degraus/rampas nas 4 entradas
add_box_local(bm_piso_mercado, U0 - MEIA_ALA - 0.55, V0, 0.15, 0.85, 7.6, 0.16, chanfro=0.03)
add_box_local(bm_piso_mercado, U0 + MEIA_ALA + 0.55, V0, 0.15, 0.85, 7.6, 0.16, chanfro=0.03)
add_box_local(bm_piso_mercado, U0, V0 - L_PAV * 0.5 - 0.55, 0.15, 5.2, 0.85, 0.16, chanfro=0.03)
add_box_local(bm_piso_mercado, U0, V0 + L_PAV * 0.5 + 0.55, 0.15, 5.2, 0.85, 0.16, chanfro=0.03)

# Mureta baixa de pedra ao redor do perímetro (interrompida nos 2 vãos centrais Oeste/Leste e no vão central Norte/Sul)
for i in range(NV):
    vm = 0.5 * (V_LIST[i] + V_LIST[i + 1])
    if i in (3, 4):  # portões principais Oeste e Leste (2 vãos centrais)
        continue
    add_box_local(bm_mureta, U0 - MEIA_ALA, vm, Z_PISO, 0.26, DV - 0.18, Z_MURETA - Z_PISO, chanfro=0.03)
    add_box_local(bm_mureta, U0 + MEIA_ALA, vm, Z_PISO, 0.26, DV - 0.18, Z_MURETA - Z_PISO, chanfro=0.03)

for sinal_v in (-1, 1):
    ve = V0 + sinal_v * L_PAV * 0.5
    # Trechos laterais das fachadas Norte e Sul (deixando o corredor central livre)
    add_box_local(bm_mureta, U0 - 5.45, ve, Z_PISO, 5.8, 0.26, Z_MURETA - Z_PISO, chanfro=0.03)
    add_box_local(bm_mureta, U0 + 5.45, ve, Z_PISO, 5.8, 0.26, Z_MURETA - Z_PISO, chanfro=0.03)


# ——— 2. COLUNAS DE FERRO FUNDIDO COM CAPITÉIS ESTILIZADOS (ref-3.jpg) ———

def add_coluna_ferro(u: float, v: float, z_bot: float, z_top: float, raio: float = 0.13):
    # Base moldurada
    add_box_local(bm_ferro_colunas, u, v, z_bot, raio * 3.1, raio * 3.1, 0.34)
    add_cilindro_local(bm_ferro_colunas, u, v, z_bot + 0.34, raio * 1.35, raio * 1.05, 0.22, segs=6)
    # Fuste cilíndrico
    h_fuste = z_top - z_bot - 1.05
    add_cilindro_local(bm_ferro_colunas, u, v, z_bot + 0.56, raio, raio * 0.94, h_fuste, segs=6)
    # Capitel coríntio estilizado escalonado
    z_cap = z_top - 0.49
    add_cilindro_local(bm_ferro_colunas, u, v, z_cap + 0.04, raio * 1.02, raio * 1.62, 0.32, segs=6)
    add_box_local(bm_ferro_colunas, u, v, z_cap + 0.36, raio * 3.2, raio * 3.2, 0.13)


for vi in V_LIST:
    # Fileiras da nave central (altas)
    add_coluna_ferro(U0 - MEIA_NAVE, vi, Z_PISO, Z_NAVE_BEIRAL, 0.145)
    add_coluna_ferro(U0 + MEIA_NAVE, vi, Z_PISO, Z_NAVE_BEIRAL, 0.145)
    # Fileiras das alas externas (baixas)
    add_coluna_ferro(U0 - MEIA_ALA, vi, Z_PISO, Z_ALA_EXT, 0.13)
    add_coluna_ferro(U0 + MEIA_ALA, vi, Z_PISO, Z_ALA_EXT, 0.13)

# Colunas intermediárias nas fachadas de topo Norte e Sul (emoldurando a entrada central)
for sinal_v in (-1, 1):
    ve = V0 + sinal_v * L_PAV * 0.5
    add_coluna_ferro(U0 - 2.45, ve, Z_PISO, Z_ALA_INT, 0.125)
    add_coluna_ferro(U0 + 2.45, ve, Z_PISO, Z_ALA_INT, 0.125)


# ——— 3. TESOURAS METÁLICAS EM ARCO ABATIDO, TERÇAS E MÃOS-FRANCESAS (ref-1, ref-4) ———

N_SEG_ARCO = 8
for vi in V_LIST:
    # Arco principal da nave central (banzo superior + banzo inferior + diagonais em zigue-zague)
    pts_sup = []
    pts_inf = []
    for k in range(N_SEG_ARCO + 1):
        du = -MEIA_NAVE + (2.0 * MEIA_NAVE) * (k / N_SEG_ARCO)
        zs = z_arco_nave(du, Z_NAVE_TOPO - 0.15, Z_NAVE_BEIRAL, MEIA_NAVE)
        zi = z_arco_nave(du, Z_NAVE_TOPO - 0.85, Z_NAVE_BEIRAL - 0.58, MEIA_NAVE)
        pts_sup.append(Vector((U0 + du, vi, zs)))
        pts_inf.append(Vector((U0 + du, vi, zi)))

    for k in range(N_SEG_ARCO):
        add_barra_local(bm_ferro_tesouras, pts_sup[k], pts_sup[k + 1], 0.11, 0.11)
        add_barra_local(bm_ferro_tesouras, pts_inf[k], pts_inf[k + 1], 0.09, 0.09)
        if k % 2 == 0:
            add_barra_local(bm_ferro_tesouras, pts_inf[k], pts_sup[k + 1], 0.06, 0.06)
        else:
            add_barra_local(bm_ferro_tesouras, pts_sup[k], pts_inf[k + 1], 0.06, 0.06)

    # Mãos-francesas curvas ligando colunas internas às tesouras
    for sinal_u in (-1, 1):
        u_col = U0 + sinal_u * MEIA_NAVE
        p_col = Vector((u_col, vi, Z_NAVE_BEIRAL - 1.55))
        p_mid = Vector((u_col - sinal_u * 0.55, vi, Z_NAVE_BEIRAL - 0.82))
        p_top = Vector((u_col - sinal_u * 1.35, vi, Z_NAVE_BEIRAL - 0.25))
        add_barra_local(bm_ferro_tesouras, p_col, p_mid, 0.075, 0.075)
        add_barra_local(bm_ferro_tesouras, p_mid, p_top, 0.075, 0.075)

        # Tesouras inclinadas das alas laterais + mão-francesa sob a marquise
        u_ext = U0 + sinal_u * MEIA_ALA
        u_mq = U0 + sinal_u * MEIA_MARQ
        add_barra_local(bm_ferro_tesouras, Vector((u_col, vi, Z_ALA_INT)), Vector((u_ext, vi, Z_ALA_EXT)), 0.10, 0.10)
        add_barra_local(bm_ferro_tesouras, Vector((u_col, vi, Z_ALA_INT - 0.55)), Vector((u_ext, vi, Z_ALA_EXT - 0.40)), 0.075, 0.075)
        add_barra_local(bm_ferro_tesouras, Vector((u_col, vi, Z_ALA_INT - 0.55)), Vector((0.5 * (u_col + u_ext), vi, 0.5 * (Z_ALA_INT + Z_ALA_EXT))), 0.055, 0.055)
        add_barra_local(bm_ferro_tesouras, Vector((u_ext, vi, Z_ALA_EXT)), Vector((u_mq, vi, Z_ALA_EXT - 0.30)), 0.085, 0.085)
        # Mão-francesa curva da marquise externa
        add_barra_local(bm_ferro_tesouras, Vector((u_ext, vi, Z_ALA_EXT - 1.15)), Vector((u_ext + sinal_u * 0.45, vi, Z_ALA_EXT - 0.55)), 0.065, 0.065)
        add_barra_local(bm_ferro_tesouras, Vector((u_ext + sinal_u * 0.45, vi, Z_ALA_EXT - 0.55)), Vector((u_mq - sinal_u * 0.10, vi, Z_ALA_EXT - 0.28)), 0.065, 0.065)

# Longarinas/terças horizontais ao longo de todo o comprimento + mãos-francesas longitudinais entre colunas
for sinal_u in (-1, 1):
    # Nave central
    add_barra_local(bm_ferro_tesouras, Vector((U0 + sinal_u * MEIA_NAVE, V_LIST[0], Z_NAVE_BEIRAL)),
                    Vector((U0 + sinal_u * MEIA_NAVE, V_LIST[-1], Z_NAVE_BEIRAL)), 0.13, 0.13)
    add_barra_local(bm_ferro_tesouras, Vector((U0 + sinal_u * MEIA_NAVE, V_LIST[0], Z_ALA_INT)),
                    Vector((U0 + sinal_u * MEIA_NAVE, V_LIST[-1], Z_ALA_INT)), 0.11, 0.11)
    # Alas externas e borda da marquise
    add_barra_local(bm_ferro_tesouras, Vector((U0 + sinal_u * MEIA_ALA, V_LIST[0], Z_ALA_EXT)),
                    Vector((U0 + sinal_u * MEIA_ALA, V_LIST[-1], Z_ALA_EXT)), 0.12, 0.12)
    add_barra_local(bm_ferro_tesouras, Vector((U0 + sinal_u * MEIA_MARQ, V_LIST[0] - 0.85, Z_ALA_EXT - 0.30)),
                    Vector((U0 + sinal_u * MEIA_MARQ, V_LIST[-1] + 0.85, Z_ALA_EXT - 0.30)), 0.09, 0.11)

    # Mãos-francesas longitudinais arqueadas em cada vão entre colunas (dá a silhueta rendilhada da ref-2 e ref-4!)
    for i in range(NV):
        va, vb = V_LIST[i], V_LIST[i + 1]
        for (uu, zz) in ((U0 + sinal_u * MEIA_NAVE, Z_ALA_INT), (U0 + sinal_u * MEIA_ALA, Z_ALA_EXT)):
            add_barra_local(bm_ferro_tesouras, Vector((uu, va, zz - 0.95)), Vector((uu, va + 0.45, zz - 0.38)), 0.055, 0.055)
            add_barra_local(bm_ferro_tesouras, Vector((uu, va + 0.45, zz - 0.38)), Vector((uu, va + 1.05, zz - 0.05)), 0.055, 0.055)
            add_barra_local(bm_ferro_tesouras, Vector((uu, vb, zz - 0.95)), Vector((uu, vb - 0.45, zz - 0.38)), 0.055, 0.055)
            add_barra_local(bm_ferro_tesouras, Vector((uu, vb - 0.45, zz - 0.38)), Vector((uu, vb - 1.05, zz - 0.05)), 0.055, 0.055)

# Cumeeira longitudinal central
add_barra_local(bm_ferro_tesouras, Vector((U0, V_LIST[0], Z_NAVE_TOPO - 0.12)), Vector((U0, V_LIST[-1], Z_NAVE_TOPO - 0.12)), 0.14, 0.14)


# ——— 4. CLERESTÓRIOS CONTÍNUOS (VENEZIANAS + FRISO DE VITRAL EM "X") ———

for sinal_u in (-1, 1):
    # 4a) Clerestório SUPERIOR da Nave Central (z = 5.48 a 7.72 m)
    uu_n = U0 + sinal_u * MEIA_NAVE
    # Faixa de venezianas metálicas horizontais (6 lâminas em relevo contínuo + painel recuado)
    add_box_local(bm_ferro_venezianas, uu_n, V0, Z_ALA_INT + 0.08, 0.08, L_PAV - 0.25, 1.48)
    for l_idx in range(6):
        zl = Z_ALA_INT + 0.18 + l_idx * 0.23
        add_box_local(bm_ferro_venezianas, uu_n + sinal_u * 0.055, V0, zl, 0.09, L_PAV - 0.28, 0.07)
    # Friso superior de vitrais em "X" âmbar/violeta (z = 7.05 a 7.66 m)
    construir_friso_vitral_x(
        bm_vitral_ambar, bm_vitral_violeta, bm_ferro_tesouras,
        Vector((uu_n, V_LIST[0], Z_ALA_INT + 1.58)),
        Vector((uu_n, V_LIST[-1], Z_ALA_INT + 1.58)),
        0.62, 24
    )

    # 4b) Clerestório INFERIOR acima da marquise externa (z = 4.62 a 5.58 m, ref-2.jpg!)
    # Interrompido apenas nos 2 vãos centrais onde sobe o grande frontão triangular com luneta!
    uu_e = U0 + sinal_u * MEIA_ALA
    for seg_a, seg_b, n_m in ((V_LIST[0], V_LIST[3], 9), (V_LIST[5], V_LIST[8], 9)):
        vm = 0.5 * (seg_a + seg_b)
        comp_s = seg_b - seg_a
        # Venezianas horizontais
        add_box_local(bm_ferro_venezianas, uu_e, vm, Z_ALA_EXT + 0.06, 0.09, comp_s - 0.12, 0.54)
        for l_idx in range(3):
            add_box_local(bm_ferro_venezianas, uu_e + sinal_u * 0.055, vm, Z_ALA_EXT + 0.13 + l_idx * 0.16, 0.08, comp_s - 0.16, 0.055)
        # Friso em "X" âmbar/violeta + cornija superior
        construir_friso_vitral_x(
            bm_vitral_ambar, bm_vitral_violeta, bm_ferro_frontao,
            Vector((uu_e, seg_a, Z_ALA_EXT + 0.62)),
            Vector((uu_e, seg_b, Z_ALA_EXT + 0.62)),
            0.34, n_m
        )
        add_box_local(bm_ferro_frontao, uu_e + sinal_u * 0.04, vm, Z_ALA_EXT + 0.96, 0.18, comp_s + 0.06, 0.16, chanfro=0.02)


# ——— 5. FRONTÕES TRIANGULARES LATERAIS COM CRISTA E LUNETAS DE VITRAL (ref-2.jpg) ———

def construir_frontao_lateral(sinal_u: int):
    uu = U0 + sinal_u * (MEIA_ALA + 0.05)
    meia_w = DV  # 3.90 m (cobre os 2 vãos centrais, largura total 7.80 m)
    z0 = Z_ALA_EXT + 0.06  # 4.61 m
    z_ombro = z0 + 1.85    # 6.46 m
    z_pico = z0 + 3.55     # 8.16 m

    # Fundo em chapa verde-menta claro recortado em volta da luneta (lado esquerdo e direito da empena)
    r_lun = 2.65
    # Pilastras laterais do frontão com pequenos pináculos nos ombros
    for sv in (-1, 1):
        vp = V0 + sv * (meia_w - 0.18)
        add_box_local(bm_ferro_frontao, uu, vp, z0, 0.24, 0.36, z_ombro - z0 + 0.35, chanfro=0.03)
        add_cilindro_local(bm_ferro_frontao, uu, vp, z_ombro + 0.35, 0.14, 0.04, 0.42, segs=6)

    # Moldura triangular em relevo (empenas inclinadas duplas)
    p_esq = Vector((uu, V0 - meia_w, z_ombro))
    p_dir = Vector((uu, V0 + meia_w, z_ombro))
    p_top = Vector((uu, V0, z_pico))
    add_barra_local(bm_ferro_frontao, p_esq, p_top, 0.24, 0.26)
    add_barra_local(bm_ferro_frontao, p_dir, p_top, 0.24, 0.26)
    add_barra_local(bm_ferro_frontao, p_esq - Vector((0, 0, 0.24)), p_top - Vector((0, 0, 0.26)), 0.14, 0.16)
    add_barra_local(bm_ferro_frontao, p_dir - Vector((0, 0, 0.24)), p_top - Vector((0, 0, 0.26)), 0.14, 0.16)

    # Spandrels (preenchimento triangular entre o arco da luneta e as bordas inclinadas do frontão)
    n_sp = 10
    for k in range(n_sp):
        a0 = math.pi * k / n_sp
        a1 = math.pi * (k + 1) / n_sp
        c0, s0 = math.cos(a0), math.sin(a0)
        c1, s1 = math.cos(a1), math.sin(a1)
        v_a = V0 + c0 * r_lun
        v_b = V0 + c1 * r_lun
        z_a = z0 + 0.10 + s0 * r_lun
        z_b = z0 + 0.10 + s1 * r_lun
        # Topo do frontão na vertical de v_a e v_b
        zt_a = z_pico - (abs(v_a - V0) / meia_w) * (z_pico - z_ombro)
        zt_b = z_pico - (abs(v_b - V0) / meia_w) * (z_pico - z_ombro)
        for off in (-0.07, 0.07):
            t = bmesh.new()
            pts = [
                M_LOCAL @ Vector((uu + off, v_a, z_a)),
                M_LOCAL @ Vector((uu + off, v_b, z_b)),
                M_LOCAL @ Vector((uu + off, v_b, max(z_b + 0.05, zt_b))),
                M_LOCAL @ Vector((uu + off, v_a, max(z_a + 0.05, zt_a))),
            ]
            vs = [t.verts.new(p) for p in pts]
            t.faces.new(vs if off > 0 else list(reversed(vs)))
            mesclar_bm(bm_ferro_frontao, t)

    # Preenchimento lateral entre r_lun e meia_w
    for sv in (-1, 1):
        v_in = V0 + sv * r_lun
        v_out = V0 + sv * (meia_w - 0.15)
        add_box_local(bm_ferro_frontao, uu, 0.5 * (v_in + v_out), z0, 0.14, abs(v_out - v_in), z_ombro - z0)

    # Luneta semicircular de vitral em raios de sol no centro do frontão!
    construir_luneta_vitral(bm_vitral_ambar, bm_vitral_violeta, bm_ferro_frontao, uu, V0, z0 + 0.10, r_lun, 0.06, "U", n_gomos=10)

    # Crista/voluta rendilhada de ferro coroando o vértice do frontão (ref-2.jpg!)
    z_c = z_pico + 0.06
    for ang_deg in range(0, 180, 30):
        a0 = math.radians(ang_deg)
        a1 = math.radians(ang_deg + 30)
        p0 = Vector((uu, V0 + math.cos(a0) * 0.92, z_c + math.sin(a0) * 0.72))
        p1 = Vector((uu, V0 + math.cos(a1) * 0.92, z_c + math.sin(a1) * 0.72))
        add_barra_local(bm_ferro_frontao, p0, p1, 0.06, 0.06)
    # Volutas laterais da crista + florão central
    for sv in (-1, 1):
        add_barra_local(bm_ferro_frontao, Vector((uu, V0 + sv * 0.85, z_c - 0.15)), Vector((uu, V0 + sv * 1.45, z_c + 0.18)), 0.055, 0.055)
        add_barra_local(bm_ferro_frontao, Vector((uu, V0 + sv * 1.45, z_c + 0.18)), Vector((uu, V0 + sv * 1.12, z_c + 0.42)), 0.05, 0.05)
    add_barra_local(bm_ferro_frontao, Vector((uu, V0, z_c)), Vector((uu, V0, z_c + 0.98)), 0.06, 0.06)
    add_cilindro_local(bm_ferro_frontao, uu, V0, z_c + 0.85, 0.10, 0.02, 0.25, segs=6)


construir_frontao_lateral(-1)  # Fachada Oeste (BR-116 / Estacionamento)
construir_frontao_lateral(+1)  # Fachada Leste (Quadra / Praça)


# ——— 6. EMPENAS DE TOPO NORTE E SUL COM LUNETAS DE VITRAL (ref-1.jpg, ref-4.jpg) ———

def construir_empena_topo(sinal_v: int):
    vv = V0 + sinal_v * L_PAV * 0.5
    # Faixa de venezianas horizontais (z = 4.65 a 6.45 m) sobre a entrada aberta
    add_box_local(bm_ferro_venezianas, U0, vv, 4.68, MEIA_NAVE * 2 - 0.2, 0.10, 1.65)
    for l_idx in range(6):
        add_box_local(bm_ferro_venezianas, U0, vv + sinal_v * 0.06, 4.80 + l_idx * 0.25, MEIA_NAVE * 2 - 0.26, 0.08, 0.065)

    # Friso contínuo em "X" com vitrais âmbar/violeta atravessando toda a largura (z = 6.35 a 6.95 m, ref-4.jpg!)
    construir_friso_vitral_x(
        bm_vitral_ambar, bm_vitral_violeta, bm_ferro_tesouras,
        Vector((U0 - MEIA_NAVE, vv, 6.35)),
        Vector((U0 + MEIA_NAVE, vv, 6.35)),
        0.58, 12
    )

    # Grande luneta semicircular de vitral em raios de sol na empena da nave (z = 7.00 m, R = 2.60 m, ref-4.jpg!)
    r_lun = 2.55
    z_l0 = 7.02
    construir_luneta_vitral(bm_vitral_ambar, bm_vitral_violeta, bm_ferro_tesouras, U0, vv, z_l0, r_lun, 0.07, "V", n_gomos=10)

    # Chapa metálica verde-verdigris da empena preenchendo o arco acima e ao lado da luneta
    n_sp = 12
    for k in range(n_sp):
        a0 = math.pi * k / n_sp
        a1 = math.pi * (k + 1) / n_sp
        u_a = U0 + math.cos(a0) * r_lun
        u_b = U0 + math.cos(a1) * r_lun
        z_a = z_l0 + math.sin(a0) * r_lun
        z_b = z_l0 + math.sin(a1) * r_lun
        zt_a = z_arco_nave(u_a - U0)
        zt_b = z_arco_nave(u_b - U0)
        for off in (-0.06, 0.06):
            t = bmesh.new()
            pts = [
                M_LOCAL @ Vector((u_a, vv + off, z_a)),
                M_LOCAL @ Vector((u_b, vv + off, z_b)),
                M_LOCAL @ Vector((u_b, vv + off, max(z_b + 0.04, zt_b))),
                M_LOCAL @ Vector((u_a, vv + off, max(z_a + 0.04, zt_a))),
            ]
            vs = [t.verts.new(p) for p in pts]
            t.faces.new(vs if off > 0 else list(reversed(vs)))
            mesclar_bm(bm_ferro_colunas, t)

    # Laterais da empena entre r_lun e MEIA_NAVE
    for su in (-1, 1):
        u_in = U0 + su * r_lun
        u_out = U0 + su * MEIA_NAVE
        z_top_in = z_arco_nave(r_lun)
        z_top_out = z_arco_nave(MEIA_NAVE)
        for off in (-0.06, 0.06):
            t = bmesh.new()
            pts = [
                M_LOCAL @ Vector((u_in, vv + off, z_l0)),
                M_LOCAL @ Vector((u_out, vv + off, z_l0)),
                M_LOCAL @ Vector((u_out, vv + off, z_top_out)),
                M_LOCAL @ Vector((u_in, vv + off, z_top_in)),
            ]
            vs = [t.verts.new(p) for p in pts]
            t.faces.new(vs if (off * su) > 0 else list(reversed(vs)))
            mesclar_bm(bm_ferro_colunas, t)

    # Friso em "X" + pequenas lunetas nos topos das alas laterais
    for su in (-1, 1):
        u_a = U0 + su * MEIA_NAVE
        u_b = U0 + su * MEIA_ALA
        construir_friso_vitral_x(
            bm_vitral_ambar, bm_vitral_violeta, bm_ferro_tesouras,
            Vector((min(u_a, u_b), vv, Z_ALA_EXT - 0.02)),
            Vector((max(u_a, u_b), vv, Z_ALA_EXT - 0.02)),
            0.40, 6
        )

    # Moldura arqueada saliente na borda da empena de topo (contornando a cobertura)
    for k in range(10):
        du0 = -MEIA_NAVE + (2.0 * MEIA_NAVE) * (k / 10)
        du1 = -MEIA_NAVE + (2.0 * MEIA_NAVE) * ((k + 1) / 10)
        add_barra_local(
            bm_ferro_frontao,
            Vector((U0 + du0, vv + sinal_v * 0.09, z_arco_nave(du0))),
            Vector((U0 + du1, vv + sinal_v * 0.09, z_arco_nave(du1))),
            0.14, 0.14
        )

    # Mãos-francesas ornamentais na entrada central de topo (ref-4.jpg)
    for su in (-1, 1):
        u_c = U0 + su * 2.45
        add_barra_local(bm_ferro_tesouras, Vector((u_c, vv, 3.65)), Vector((u_c - su * 0.55, vv, 4.25)), 0.06, 0.06)
        add_barra_local(bm_ferro_tesouras, Vector((u_c - su * 0.55, vv, 4.25)), Vector((u_c - su * 1.25, vv, 4.66)), 0.06, 0.06)


construir_empena_topo(-1)  # Topo Sul
construir_empena_topo(+1)  # Topo Norte


# ——— 7. COBERTURA EM CHAPA METÁLICA ZINCADA ONDULADA + CUMEEIRA LINEAR ———

def add_placa_inclinada(bm, p00: Vector, p10: Vector, p11: Vector, p01: Vector, esp: float = 0.08):
    """Cria uma placa sólida de telhado com espessura `esp` no sistema local."""
    n = (p10 - p00).cross(p01 - p00).normalized()
    if n.z < 0:
        n = -n
    off = n * esp
    t = bmesh.new()
    b0 = [t.verts.new(M_LOCAL @ p) for p in (p00, p10, p11, p01)]
    b1 = [t.verts.new(M_LOCAL @ (p + off)) for p in (p00, p10, p11, p01)]
    t.faces.new(b1)
    t.faces.new(list(reversed(b0)))
    for i in range(4):
        j = (i + 1) % 4
        t.faces.new((b0[i], b0[j], b1[j], b1[i]))
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    mesclar_bm(bm, t)


# 7a) Telhado suavemente arqueado da Nave Central (com beiral longitudinal e transversal)
v_min_t = V_LIST[0] - 0.85
v_max_t = V_LIST[-1] + 0.85
meia_nave_t = MEIA_NAVE + 0.55
N_TELH = 8
for k in range(N_TELH):
    du0 = -meia_nave_t + (2.0 * meia_nave_t) * (k / N_TELH)
    du1 = -meia_nave_t + (2.0 * meia_nave_t) * ((k + 1) / N_TELH)
    z0 = z_arco_nave(du0, Z_NAVE_TOPO, Z_NAVE_BEIRAL - 0.14, meia_nave_t)
    z1 = z_arco_nave(du1, Z_NAVE_TOPO, Z_NAVE_BEIRAL - 0.14, meia_nave_t)
    add_placa_inclinada(
        bm_telha_nave,
        Vector((U0 + du0, v_min_t, z0)),
        Vector((U0 + du1, v_min_t, z1)),
        Vector((U0 + du1, v_max_t, z1)),
        Vector((U0 + du0, v_max_t, z0)),
        esp=0.09
    )
    # Nervura/costura metálica saliente acompanhando o arco
    if k in (1, 3, 5, 7):
        du_m = 0.5 * (du0 + du1)
        z_m = z_arco_nave(du_m, Z_NAVE_TOPO, Z_NAVE_BEIRAL - 0.14, meia_nave_t) + 0.08
        add_barra_local(bm_telha_nervuras, Vector((U0 + du_m, v_min_t, z_m)), Vector((U0 + du_m, v_max_t, z_m)), 0.06, 0.07)

# Cumeeira/respiro linear elevado ao longo da nave central
add_box_local(bm_ferro_escur := bm_ferro_venezianas, U0, V0, Z_NAVE_TOPO + 0.04, 0.52, L_PAV + 1.1, 0.24)
add_box_local(bm_telha_nave, U0, V0, Z_NAVE_TOPO + 0.26, 0.92, L_PAV + 1.4, 0.12, chanfro=0.03)

# Nervuras transversais sobre o arco da nave (coincidindo com as 9 tesouras)
for vi in V_LIST:
    for k in range(N_TELH):
        du0 = -meia_nave_t + (2.0 * meia_nave_t) * (k / N_TELH)
        du1 = -meia_nave_t + (2.0 * meia_nave_t) * ((k + 1) / N_TELH)
        z0 = z_arco_nave(du0, Z_NAVE_TOPO, Z_NAVE_BEIRAL - 0.14, meia_nave_t) + 0.10
        z1 = z_arco_nave(du1, Z_NAVE_TOPO, Z_NAVE_BEIRAL - 0.14, meia_nave_t) + 0.10
        add_barra_local(bm_telha_nervuras, Vector((U0 + du0, vi, z0)), Vector((U0 + du1, vi, z1)), 0.07, 0.05)

# 7b) Telhados das Alas Laterais e Marquise Perimetral
for sinal_u in (-1, 1):
    u_in = U0 + sinal_u * MEIA_NAVE
    u_ex = U0 + sinal_u * MEIA_ALA
    u_mq = U0 + sinal_u * MEIA_MARQ
    # Telhado da ala (entre coluna interna e externa)
    add_placa_inclinada(
        bm_telha_nave,
        Vector((u_in, v_min_t, Z_ALA_INT + 0.02)),
        Vector((u_ex, v_min_t, Z_ALA_EXT + 0.02)),
        Vector((u_ex, v_max_t, Z_ALA_EXT + 0.02)),
        Vector((u_in, v_max_t, Z_ALA_INT + 0.02)),
        esp=0.08
    )
    # Marquise avançada além das colunas externas (ref-2.jpg!)
    add_placa_inclinada(
        bm_telha_nave,
        Vector((u_ex, v_min_t, Z_ALA_EXT + 0.02)),
        Vector((u_mq, v_min_t, Z_ALA_EXT - 0.30)),
        Vector((u_mq, v_max_t, Z_ALA_EXT - 0.30)),
        Vector((u_ex, v_max_t, Z_ALA_EXT + 0.02)),
        esp=0.07
    )
    # Nervuras nas alas coincindo com as tesouras
    for vi in V_LIST:
        add_barra_local(bm_telha_nervuras, Vector((u_in, vi, Z_ALA_INT + 0.11)), Vector((u_mq, vi, Z_ALA_EXT - 0.21)), 0.06, 0.05)

# Marquise de proteção nas pontas Norte e Sul
for sinal_v in (-1, 1):
    v_in = V0 + sinal_v * L_PAV * 0.5
    v_out = V0 + sinal_v * (L_PAV * 0.5 + 1.05)
    add_placa_inclinada(
        bm_telha_nave,
        Vector((U0 - MEIA_MARQ, v_in, Z_ALA_EXT + 0.02)),
        Vector((U0 + MEIA_MARQ, v_in, Z_ALA_EXT + 0.02)),
        Vector((U0 + MEIA_MARQ, v_out, Z_ALA_EXT - 0.28)),
        Vector((U0 - MEIA_MARQ, v_out, Z_ALA_EXT - 0.28)),
        esp=0.07
    )


# ——— 8. GRADIL PERIMETRAL EM FERRO COM LANÇAS E PORTÕES ORNAMENTAIS (ref-2, ref-3) ———

def add_painel_gradil(p_a: Vector, p_b: Vector, z_bot: float, z_top: float, espacamento: float = 0.36):
    comp = (p_b - p_a).length
    n_barras = max(2, int(round(comp / espacamento)))
    # 3 travessas horizontais
    for zt in (z_bot + 0.08, z_bot + (z_top - z_bot) * 0.52, z_top - 0.18):
        add_barra_local(bm_ferro_gradil, Vector((p_a.x, p_a.y, zt)), Vector((p_b.x, p_b.y, zt)), 0.045, 0.045)
    # Barras verticais com pontinha de lança acima da travessa superior
    for k in range(1, n_barras):
        t = k / n_barras
        px = p_a.x + (p_b.x - p_a.x) * t
        py = p_a.y + (p_b.y - p_a.y) * t
        add_barra_local(bm_ferro_gradil, Vector((px, py, z_bot)), Vector((px, py, z_top)), 0.036, 0.036)


# Gradil nas fachadas Oeste e Leste (todos os vãos exceto portões centrais)
for i in range(NV):
    va, vb = V_LIST[i] + 0.16, V_LIST[i + 1] - 0.16
    if i in (3, 4):
        # Folhas do portão principal abertas para fora/dentro em ângulo convidativo (ref-2.jpg!)
        for su in (-1, 1):
            uu = U0 + su * MEIA_ALA
            if i == 3:
                # Folha esquerda do portão aberta para dentro
                add_painel_gradil(Vector((uu, va, Z_PISO + 0.05)), Vector((uu - su * 1.45, va + 1.05, Z_PISO + 0.05)), Z_PISO + 0.05, 3.05, 0.56)
            else:
                # Folha direita do portão aberta para dentro
                add_painel_gradil(Vector((uu, vb, Z_PISO + 0.05)), Vector((uu - su * 1.45, vb - 1.05, Z_PISO + 0.05)), Z_PISO + 0.05, 3.05, 0.56)
        continue
    for su in (-1, 1):
        uu = U0 + su * MEIA_ALA
        add_painel_gradil(Vector((uu, va, Z_MURETA)), Vector((uu, vb, Z_MURETA)), Z_MURETA, 3.10, 0.65)

# Gradil nos topos Norte e Sul (alas laterais, deixando corredor central aberto)
for sv in (-1, 1):
    ve = V0 + sv * L_PAV * 0.5
    add_painel_gradil(Vector((U0 - MEIA_ALA + 0.16, ve, Z_MURETA)), Vector((U0 - 2.60, ve, Z_MURETA)), Z_MURETA, 3.10, 0.65)
    add_painel_gradil(Vector((U0 + 2.60, ve, Z_MURETA)), Vector((U0 + MEIA_ALA - 0.16, ve, Z_MURETA)), Z_MURETA, 3.10, 0.65)


# ——— 9. INTERIOR VISÍVEL: BOXES COMERCIAIS GRADEADOS E LUMINÁRIAS PENDENTES (ref-1.jpg) ———

# Duas fileiras de boxes comerciais ao longo da nave (6 de cada lado, interrompidos no eixo central de circulação)
for su in (-1, 1):
    u_box = U0 + su * 3.15
    for idx_v in (0, 1, 2, 5, 6, 7):
        vm = 0.5 * (V_LIST[idx_v] + V_LIST[idx_v + 1])
        # Corpo metálico do box + interior sombreado na frente
        add_box_local(bm_boxes, u_box, vm, Z_PISO, 2.50, 3.35, 2.65, chanfro=0.04)
        add_box_local(bm_boxes_escuro, u_box - su * 1.24, vm, Z_PISO + 0.12, 0.08, 2.55, 2.25)
        # Moldura superior do box
        add_box_local(bm_ferro_colunas, u_box, vm, Z_PISO + 2.65, 2.62, 3.45, 0.12, chanfro=0.02)

# 7 luminárias pendentes em cúpula ao longo do eixo central da nave (ref-1.jpg!)
for i in range(1, NV):
    vi = V_LIST[i]
    add_barra_local(bm_ferro_tesouras, Vector((U0, vi, Z_NAVE_TOPO - 0.25)), Vector((U0, vi, 8.15)), 0.035, 0.035)
    add_cilindro_local(bm_luminarias, U0, vi, 7.85, 0.36, 0.12, 0.30, segs=8)


# ——— 10. ENTORNO REAL DO OSM (CALÇADÃO, ESTACIONAMENTO, ANEXO, QUADRA E TRAVESSA) ———

# 10a) Calçadão / Praça pavimentada central (way/1128460436) — levemente elevado sobre o asfalto (meio-fio limpo!)
add_poligono_extrudado_local(
    bm_calcada,
    [(-12.2, -19.2), (31.2, -19.2), (31.2, 21.0), (-12.2, 21.0)],
    0.15, 0.10, raio_clip=31.9
)

# 10b) Estacionamento Público Oeste (way/869208598)
add_poligono_extrudado_local(
    bm_asfalto,
    [(-32.0, -19.2), (-12.2, -19.2), (-12.2, 16.5), (-32.0, 16.5)],
    0.15, 0.06, raio_clip=31.9
)
# Faixas brancas de vagas no estacionamento oeste
for kv in range(-14, 14, 3):
    x1, y1 = para_mundo_xy(-14.2, kv)
    x2, y2 = para_mundo_xy(-18.8, kv)
    if math.hypot(x1, y1) < 30.8 and math.hypot(x2, y2) < 30.8:
        add_box_local(bm_faixas, -16.5, kv, 0.21, 4.4, 0.14, 0.02)
    x3, y3 = para_mundo_xy(-23.2, kv)
    x4, y4 = para_mundo_xy(-27.6, kv)
    if math.hypot(x3, y3) < 30.8 and math.hypot(x4, y4) < 30.8:
        add_box_local(bm_faixas, -25.4, kv, 0.21, 4.2, 0.14, 0.02)

# 10c) Travessa Vasconcelos ao Sul (way/274801924) + Faixa de Pedestres (way/1128460435)
add_poligono_extrudado_local(
    bm_asfalto,
    [(-32.0, -24.8), (32.0, -24.8), (32.0, -19.2), (-32.0, -19.2)],
    0.15, 0.06, raio_clip=31.9
)
# Faixa de pedestres ligando o mercado/praça ao sul
for kf in range(-3, 4):
    add_box_local(bm_faixas, 6.5 + kf * 0.72, -22.0, 0.21, 0.38, 4.1, 0.02)
# Linha tracejada central da rua
for kr in range(-18, 22, 5):
    xr, yr = para_mundo_xy(kr, -22.0)
    if math.hypot(xr, yr) < 29.8 and abs(kr - 6.5) > 3.5:
        add_box_local(bm_faixas, kr, -22.0, 0.21, 2.2, 0.15, 0.02)

# 10d) Anexo Comercial Térreo Nordeste (way/1109812743: 12.3 x 3.8 m, h=3.1 m -> miniatura 8.4 x 2.8 x 2.7 m)
u_anx, v_anx = 10.6, 13.8
add_box_local(bm_anexo_parede, u_anx, v_anx, 0.25, 2.8, 8.2, 2.75, chanfro=0.06)
add_box_local(bm_anexo_detalhe, u_anx, v_anx, 2.98, 2.96, 8.36, 0.26, chanfro=0.03)  # platibanda
add_box_local(bm_anexo_detalhe, u_anx - 1.75, v_anx, 2.28, 0.85, 8.0, 0.14, chanfro=0.02)  # marquise/toldo
for dv_p in (-2.4, 0.0, 2.4):
    add_box_local(bm_boxes_escuro, u_anx - 1.40, v_anx + dv_p, 0.27, 0.10, 1.75, 1.95)

# 10e) Quadra Poliesportiva Leste (way/556191871: basquete / futsal iluminada)
u_q, v_q = 20.6, 0.8
lq_u, lq_v = 13.0, 22.8
# Borda externa terracota + piso esportivo azul-petróleo
add_poligono_extrudado_local(
    bm_quadra_borda,
    [(u_q - lq_u * 0.5 - 1.1, v_q - lq_v * 0.5 - 1.1),
     (u_q + lq_u * 0.5 + 1.1, v_q - lq_v * 0.5 - 1.1),
     (u_q + lq_u * 0.5 + 1.1, v_q + lq_v * 0.5 + 1.1),
     (u_q - lq_u * 0.5 - 1.1, v_q + lq_v * 0.5 + 1.1)],
    0.25, 0.05, raio_clip=31.4
)
add_poligono_extrudado_local(
    bm_quadra_piso,
    [(u_q - lq_u * 0.5, v_q - lq_v * 0.5),
     (u_q + lq_u * 0.5, v_q - lq_v * 0.5),
     (u_q + lq_u * 0.5, v_q + lq_v * 0.5),
     (u_q - lq_u * 0.5, v_q + lq_v * 0.5)],
    0.30, 0.04, raio_clip=31.0
)
# Linhas brancas da quadra (perímetro, meio de campo, círculo central e áreas de gol)
z_lin = 0.34
add_box_local(bm_faixas, u_q, v_q - lq_v * 0.5 + 0.1, z_lin, lq_u, 0.16, 0.02)
add_box_local(bm_faixas, u_q, v_q + lq_v * 0.5 - 0.1, z_lin, lq_u, 0.16, 0.02)
add_box_local(bm_faixas, u_q - lq_u * 0.5 + 0.1, v_q, z_lin, 0.16, lq_v, 0.02)
add_box_local(bm_faixas, u_q + lq_u * 0.5 - 0.1, v_q, z_lin, 0.16, lq_v, 0.02)
add_box_local(bm_faixas, u_q, v_q, z_lin, lq_u, 0.16, 0.02)
# Círculo central octogonal de linhas brancas
for k in range(12):
    a0 = 2.0 * math.pi * k / 12
    a1 = 2.0 * math.pi * (k + 1) / 12
    add_barra_local(
        bm_faixas,
        Vector((u_q + math.cos(a0) * 2.1, v_q + math.sin(a0) * 2.1, z_lin + 0.01)),
        Vector((u_q + math.cos(a1) * 2.1, v_q + math.sin(a1) * 2.1, z_lin + 0.01)),
        0.12, 0.03
    )
# Traves de futsal e tabelas de basquete nos dois fundos da quadra
for sv in (-1, 1):
    vg = v_q + sv * (lq_v * 0.5 - 0.15)
    # Trave futsal
    add_barra_local(bm_faixas, Vector((u_q - 1.35, vg, 0.34)), Vector((u_q - 1.35, vg, 2.05)), 0.09, 0.09)
    add_barra_local(bm_faixas, Vector((u_q + 1.35, vg, 0.34)), Vector((u_q + 1.35, vg, 2.05)), 0.09, 0.09)
    add_barra_local(bm_faixas, Vector((u_q - 1.35, vg, 2.05)), Vector((u_q + 1.35, vg, 2.05)), 0.09, 0.09)
    # Poste + tabela de basquete atrás da trave
    vb = vg + sv * 0.55
    add_barra_local(bm_ferro_tesouras, Vector((u_q, vb, 0.34)), Vector((u_q, vb, 3.15)), 0.12, 0.12)
    add_barra_local(bm_ferro_tesouras, Vector((u_q, vb, 3.05)), Vector((u_q, vg, 3.05)), 0.10, 0.10)
    add_box_local(bm_faixas, u_q, vg, 2.75, 1.35, 0.10, 0.85, chanfro=0.02)

# Mureta baixa + postes de alambrado na borda da quadra
add_box_local(bm_mureta, u_q - lq_u * 0.5 - 0.95, v_q, 0.30, 0.20, lq_v + 1.8, 0.55, chanfro=0.02)
for sv_p in (-9.5, -3.2, 3.2, 9.5):
    # Postes refletores da quadra (lit=yes no OSM!)
    for su_p in (-lq_u * 0.5 - 0.95, lq_u * 0.5 + 0.85):
        xp, yp = para_mundo_xy(u_q + su_p, v_q + sv_p)
        if math.hypot(xp, yp) < 31.2:
            add_cilindro_local(bm_ferro_tesouras, u_q + su_p, v_q + sv_p, 0.30, 0.09, 0.06, 5.4, segs=6)
            add_box_local(bm_faixas, u_q + su_p, v_q + sv_p, 5.62, 0.42, 0.22, 0.20, chanfro=0.02)

# Bancos de praça + canteiros circulares de pedra no calçadão entre o mercado e a quadra
for vb in (-10.5, -5.5, 5.5):
    add_box_local(bm_mureta, 9.8, vb, 0.25, 0.58, 1.90, 0.44, chanfro=0.04)
for uc, vc in ((10.6, -16.6), (23.8, -15.8)):
    add_cilindro_local(bm_mureta, uc, vc, 0.25, 1.25, 1.25, 0.28, segs=12)


# ——— Criação dos Objetos Nomeados na Cena ———

novo_objeto_bmesh("Mercado_Piso_Embasamento", bm_piso_mercado, MAT_PISO_MERCADO)
novo_objeto_bmesh("Mercado_Mureta_Perimetral", bm_mureta, MAT_PEDRA_MURETA)
novo_objeto_bmesh("Mercado_Colunas_Ferro_Fundido", bm_ferro_colunas, MAT_FERRO_MENTA, suave=True)
novo_objeto_bmesh("Mercado_Tesouras_Trelicas_Arco", bm_ferro_tesouras, MAT_FERRO_MENTA)
novo_objeto_bmesh("Mercado_Frontoes_Ornamentados", bm_ferro_frontao, MAT_FERRO_CLARO)
novo_objeto_bmesh("Mercado_Clerestorio_Venezianas", bm_ferro_venezianas, MAT_FERRO_ESCURO)
novo_objeto_bmesh("Mercado_Gradil_Portoes_Ferro", bm_ferro_gradil, MAT_FERRO_MENTA)
novo_objeto_bmesh("Mercado_Cobertura_Chapa_Zinco", bm_telha_nave, MAT_TELHA_ZINCO)
novo_objeto_bmesh("Mercado_Cobertura_Nervuras", bm_telha_nervuras, MAT_TELHA_SOMBRA)
novo_objeto_bmesh("Mercado_Vitrais_Ambar", bm_vitral_ambar, MAT_VITRAL_AMBAR)
novo_objeto_bmesh("Mercado_Vitrais_Violeta", bm_vitral_violeta, MAT_VITRAL_VIOLETA)
novo_objeto_bmesh("Mercado_Boxes_Comerciais", bm_boxes, MAT_BOX_METAL)
novo_objeto_bmesh("Mercado_Boxes_Interior", bm_boxes_escuro, MAT_BOX_ESCURO)
novo_objeto_bmesh("Mercado_Luminarias_Pendentes", bm_luminarias, MAT_LUMINARIA, suave=True)

novo_objeto_bmesh("Entorno_Calcadao_Praca", bm_calcada, MAT_CALCADA)
novo_objeto_bmesh("Entorno_Asfalto_Estacionamento_Rua", bm_asfalto, MAT_ASFALTO)
novo_objeto_bmesh("Entorno_Faixas_Linhas_Quadra", bm_faixas, MAT_FAIXA)
novo_objeto_bmesh("Entorno_Quadra_Piso", bm_quadra_piso, MAT_QUADRA_PISO)
novo_objeto_bmesh("Entorno_Quadra_Borda", bm_quadra_borda, MAT_QUADRA_BORDA)
novo_objeto_bmesh("Entorno_Anexo_Comercial_Parede", bm_anexo_parede, MAT_ANEXO_PAREDE)
novo_objeto_bmesh("Entorno_Anexo_Comercial_Detalhes", bm_anexo_detalhe, MAT_ANEXO_DETALHE)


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
        "scenes": [{"name": "Cena_MercadoAerolandia", "nodes": list(range(len(gltf_nodes)))}],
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

    print(f"[mercadoAerolandia.py] OK: {os.path.getsize(caminho)//1024} KB bruto, {total_tris} tris, {len(gltf_meshes)} malhas, {len(gltf_materials)} mats, rMax={r_max:.2f}m, y=[{y_min:.2f}, {y_max:.2f}]m")


os.makedirs("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas", exist_ok=True)
exportar_glb_cena("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas/mercadoAerolandia.glb")
