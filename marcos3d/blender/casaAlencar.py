"""
Reconstrução 3D de alta fidelidade histórica da Casa de José de Alencar (Sítio Alagadiço Novo / UFC).
Gera `src/marcos/pecas/casaAlencar.glb` a partir de dados reais do OpenStreetMap e fotografia documental:
  1. Casinha Natal de José de Alencar (1826, way/414829909): casa colonial rural cearense caiada de branco,
     sem alpendre frontal, vãos profundos recuados (porta central + 2 janelas simétricas alinhadas pelo topo,
     porta lateral leste), puxadinho/anexo nordeste com telhado de meia-água e 2 vãos abertos, calçada baixa
     de tijoleira e telhado de quatro águas com telhas coloniais capa-e-canal 3D, espigões e beiral ondulado.
  2. Ruínas do 1º Engenho a Vapor do Ceará (way/414830427): embasamento de pedra, paredes escalonadas e arcos
     plenos em tijolo maciço aparente e chaminé histórica de tijolo.
  3. Pavilhão Neocolonial Avarandado — Pinacoteca/Museu UFC (way/1161503531, arq. Liberal de Castro).
  4. Caminhos de tijoleira colonial, bancos, placa patrimonial e troncos ramificados de mangueiras seculares.

Coordenadas Blender: +X = Leste, +Y = Norte, +Z = Cima (base em Z >= 0.01, raio <= 32.8 m).
Exportado com export_yup=True para Three.js (+x = Leste, +y = Cima, -z = Norte).
"""

import math
import os
import random
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

# Limpa a cena completamente
bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene


# ——— Materiais PBR nomeados em português (sem metallic > 0.40 pois o site não usa HDRI) ———

def criar_material(nome: str, hex_cor: str, rugosidade: float = 0.85, metalico: float = 0.0):
    mat = bpy.data.materials.new(name=nome)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    h = hex_cor.lstrip("#")
    r, g, b = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    # Converte sRGB -> Linear para o Blender exportar o fator exato em glTF
    def srgb_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    bsdf.inputs["Base Color"].default_value = (srgb_lin(r), srgb_lin(g), srgb_lin(b), 1.0)
    bsdf.inputs["Roughness"].default_value = rugosidade
    bsdf.inputs["Metallic"].default_value = metalico
    return mat


MAT_CAL = criar_material("Mat_Cal_Branca", "#f4f1e8", 0.88)
MAT_CAL_PATINA = criar_material("Mat_Cal_Patina_Base", "#dfd8ca", 0.92)
MAT_TELHA_CLARA = criar_material("Mat_Telha_Colonial_Clara", "#d88456", 0.78)
MAT_TELHA_MEDIA = criar_material("Mat_Telha_Colonial_Media", "#bf673e", 0.82)
MAT_TELHA_ESCURA = criar_material("Mat_Telha_Colonial_Escura", "#9c4b2b", 0.85)
MAT_MADEIRA = criar_material("Mat_Madeira_Colonial", "#3c271b", 0.72)
MAT_SOMBRA = criar_material("Mat_Interior_Sombra", "#1a1411", 0.96)
MAT_TIJOLEIRA = criar_material("Mat_Tijoleira_Colonial", "#a85a3f", 0.87)
MAT_TIJOLO_RUINA = criar_material("Mat_Tijolo_Ruina_Engenho", "#97462e", 0.90)
MAT_TIJOLO_ESCURO = criar_material("Mat_Tijolo_Ruina_Escuro", "#783420", 0.92)
MAT_PEDRA = criar_material("Mat_Pedra_Fundacao", "#7c7368", 0.93)
MAT_BRONZE_PLACA = criar_material("Mat_Bronze_Placa", "#826646", 0.45, 0.34)
MAT_TRONCO = criar_material("Mat_Tronco_Mangueira", "#43362c", 0.92)


# ——— Utilitários de BMesh e objetos limpos ———

def novo_objeto_bmesh(nome: str, bm: bmesh.types.BMesh, mat, suave: bool = False, pai=None):
    # Limpa vértices duplicados e faces degeneradas para passar 100% no checar.mjs
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0015)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    degen = [f for f in bm.faces if f.calc_area() < 1e-5]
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
    if pai is not None:
        obj.parent = pai
    return obj


def add_caixa(bm: bmesh.types.BMesh, cx, cy, z0, lx, ly, alt, chanfro=0.0, rot_z=0.0):
    """Adiciona uma caixa centrada em (cx, cy), com base em z0 e altura alt."""
    m = Matrix.Translation((cx, cy, z0 + alt * 0.5)) @ Euler((0, 0, rot_z)).to_matrix().to_4x4()
    ret = bmesh.ops.create_cube(bm, size=1.0)
    verts = ret["verts"]
    for v in verts:
        v.co.x *= lx
        v.co.y *= ly
        v.co.z *= alt
    if chanfro > 0:
        arestas = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=arestas, offset=chanfro, segments=1, affect="EDGES")
        # Atualiza lista após bevel
        verts = [v for v in bm.verts if v.tag == False]  # apenas transforma os recém-criados se necessário
    # Para segurança com bevel, criamos num bmesh temporário e copiamos
    return verts


def caixa_bm(cx, cy, z0, lx, ly, alt, chanfro=0.0, rot_z=0.0) -> bmesh.types.BMesh:
    t = bmesh.new()
    bmesh.ops.create_cube(t, size=1.0)
    for v in t.verts:
        v.co.x *= lx
        v.co.y *= ly
        v.co.z *= alt
    if chanfro > 0:
        bmesh.ops.bevel(t, geom=list(t.edges), offset=min(chanfro, lx * 0.2, ly * 0.2, alt * 0.2), segments=1, affect="EDGES")
    m = Matrix.Translation((cx, cy, z0 + alt * 0.5)) @ Euler((0, 0, rot_z)).to_matrix().to_4x4()
    bmesh.ops.transform(t, matrix=m, verts=t.verts)
    return t


def mesclar_bm(destino: bmesh.types.BMesh, origem: bmesh.types.BMesh):
    me = bpy.data.meshes.new("_tmp")
    origem.to_mesh(me)
    origem.free()
    destino.from_mesh(me)
    bpy.data.meshes.remove(me)


def parede_com_vaos(bm_dest: bmesh.types.BMesh, comprimento: float, espessura: float, z0: float, z1: float,
                    vaos: list, matriz: Matrix):
    """
    Constrói uma parede espessa ao longo de X em [-comprimento/2, +comprimento/2], Y em [-espessura/2, +espessura/2],
    Z em [z0, z1], com recortes retangulares exatos [(x_min, x_max, vz0, vz1), ...] sem booleanas sujas!
    """
    xs = sorted(set([-comprimento * 0.5, comprimento * 0.5] + [x for v in vaos for x in (v[0], v[1])]))
    zs = sorted(set([z0, z1] + [z for v in vaos for z in (v[2], v[3])]))

    def dentro_vao(xm, zm):
        for xa, xb, za, zb in vaos:
            if xa < xm < xb and za < zm < zb:
                return True
        return False

    t = bmesh.new()
    for i in range(len(xs) - 1):
        xa, xb = xs[i], xs[i + 1]
        if xb - xa < 1e-4:
            continue
        for j in range(len(zs) - 1):
            za, zb = zs[j], zs[j + 1]
            if zb - za < 1e-4:
                continue
            if dentro_vao(0.5 * (xa + xb), 0.5 * (za + zb)):
                continue
            bloco = caixa_bm(0.5 * (xa + xb), 0.0, za, xb - xa, espessura, zb - za, chanfro=0.0)
            mesclar_bm(t, bloco)

    bmesh.ops.remove_doubles(t, verts=t.verts, dist=0.002)
    bmesh.ops.transform(t, matrix=matriz, verts=t.verts)
    mesclar_bm(bm_dest, t)


# ==============================================================================
# 1. PROTAGONISTA: CASINHA NATAL DE JOSÉ DE ALENCAR (1826 — way/414829909)
# ==============================================================================

grp_casinha = bpy.data.objects.new("Casinha_Jose_Alencar_1826", None)
cena.collection.objects.link(grp_casinha)
# Posição levemente à frente-oeste e orientação fiel ao rumo OSM = 6°
grp_casinha.location = (-1.6, -1.0, 0.0)
grp_casinha.rotation_euler = (0.0, 0.0, math.radians(-6.0))

Z_CHAO = 0.14  # topo do disco de terreno gramado
Z_CALCADA = 0.28  # topo da calçada de tijoleira perimetral
W_CASA = 13.6
D_CASA = 13.8
ESP_PAREDE = 0.56
Z_BEIRAL = 4.72  # altura das paredes brancas = 4.44 m (proporção ~3.06:1 fiel à foto)

# 1.1 Calçada perimetral de tijoleira avermelhada (corpo principal + puxadinho nordeste)
bm_calc = bmesh.new()
mesclar_bm(bm_calc, caixa_bm(0.0, 0.0, Z_CHAO - 0.02, W_CASA + 2.1, D_CASA + 2.1, Z_CALCADA - (Z_CHAO - 0.02), chanfro=0.04))
# Extensão da calçada sob o puxadinho nordeste (X de +6.8 a +10.7, Y de +0.5 a +6.9)
mesclar_bm(bm_calc, caixa_bm(8.75, 3.7, Z_CHAO - 0.02, 4.9, 8.3, Z_CALCADA - (Z_CHAO - 0.02), chanfro=0.04))
# Soleiras levemente destacadas nas portas sul e leste
mesclar_bm(bm_calc, caixa_bm(0.0, -D_CASA * 0.5 - 0.55, Z_CALCADA - 0.01, 2.5, 1.15, 0.05, chanfro=0.02))
mesclar_bm(bm_calc, caixa_bm(W_CASA * 0.5 + 0.55, -2.35, Z_CALCADA - 0.01, 1.15, 1.75, 0.05, chanfro=0.02))
novo_objeto_bmesh("Casinha_Calcada_Tijoleira", bm_calc, MAT_TIJOLEIRA, pai=grp_casinha)

# 1.2 Paredes caiadas de branco com vãos profundos reais (porta central + 2 janelas alinhadas pelo topo!)
bm_paredes = bmesh.new()
Z_TOPO_VAOS = 3.64  # na foto real, o topo das duas janelas alinha exatamente com a verga da porta central!

# Parede Sul (Fachada Principal, Y = -D_CASA/2 + ESP/2): porta central (2.06 x 3.36 m) + 2 janelas (1.56 x 1.70 m)
vaos_sul = [
    (-4.93, -3.37, 1.94, Z_TOPO_VAOS),  # janela esquerda
    (-1.03, 1.03, Z_CALCADA, Z_TOPO_VAOS),  # porta central
    (3.37, 4.93, 1.94, Z_TOPO_VAOS),  # janela direita
]
parede_com_vaos(
    bm_paredes, W_CASA, ESP_PAREDE, Z_CALCADA, Z_BEIRAL, vaos_sul,
    Matrix.Translation((0.0, -D_CASA * 0.5 + ESP_PAREDE * 0.5, 0.0))
)

# Parede Norte (Fundos, Y = +D_CASA/2 - ESP/2): porta traseira + 2 janelas coloniais
vaos_norte = [
    (-4.7, -3.2, 1.94, Z_TOPO_VAOS),
    (-0.95, 0.95, Z_CALCADA, Z_TOPO_VAOS),
]
parede_com_vaos(
    bm_paredes, W_CASA, ESP_PAREDE, Z_CALCADA, Z_BEIRAL, vaos_norte,
    Matrix.Translation((0.0, D_CASA * 0.5 - ESP_PAREDE * 0.5, 0.0))
)

# Parede Leste (Direita na foto, X = +W_CASA/2 - ESP/2): porta lateral estreita na metade frontal (Y = -2.35)
# No sistema local da parede rotacionada +90° em Z, +X_local aponta para +Y_mundo!
vaos_leste = [
    (-3.03, -1.67, Z_CALCADA, Z_TOPO_VAOS),
]
parede_com_vaos(
    bm_paredes, D_CASA - 2 * ESP_PAREDE, ESP_PAREDE, Z_CALCADA, Z_BEIRAL, vaos_leste,
    Matrix.Translation((W_CASA * 0.5 - ESP_PAREDE * 0.5, 0.0, 0.0)) @ Euler((0, 0, math.pi * 0.5)).to_matrix().to_4x4()
)

# Parede Oeste (Esquerda, X = -W_CASA/2 + ESP/2): duas janelas coloniais simétricas
vaos_oeste = [
    (-4.2, -2.65, 1.94, Z_TOPO_VAOS),
    (2.65, 4.2, 1.94, Z_TOPO_VAOS),
]
parede_com_vaos(
    bm_paredes, D_CASA - 2 * ESP_PAREDE, ESP_PAREDE, Z_CALCADA, Z_BEIRAL, vaos_oeste,
    Matrix.Translation((-W_CASA * 0.5 + ESP_PAREDE * 0.5, 0.0, 0.0)) @ Euler((0, 0, math.pi * 0.5)).to_matrix().to_4x4()
)

# 1.3 Puxadinho / Anexo Nordeste (mapeado em way/414829909, visível à direita-fundo na foto real!)
# Adossado à parede leste entre X = +6.75 e +10.55, Y = +0.55 e +6.85, com meia-parede e 2 vãos abertos!
AX0, AX1 = W_CASA * 0.5 - 0.05, 10.55
AY0, AY1 = 0.55, D_CASA * 0.5 - 0.05
AZ_ALTO = 3.82  # encosta sob o beiral leste da casa
AZ_BAIXO = 2.66  # beiral externo leste do puxadinho

# Parede Leste do puxadinho com 2 vãos retangulares abertos separados por pilar central (exatamente como na foto!)
vaos_anexo_leste = [
    (-2.55, -0.30, 1.48, 2.38),
    (0.30, 2.55, 1.48, 2.38),
]
parede_com_vaos(
    bm_paredes, AY1 - AY0, 0.36, Z_CALCADA, AZ_BAIXO, vaos_anexo_leste,
    Matrix.Translation((AX1 - 0.18, 0.5 * (AY0 + AY1), 0.0)) @ Euler((0, 0, math.pi * 0.5)).to_matrix().to_4x4()
)

# Paredes Sul e Norte do puxadinho (trapezoidais acompanhando a queda da meia-água!)
for y_lado in (AY0 + 0.18, AY1 - 0.18):
    t_oit = bmesh.new()
    e2 = 0.18
    v0 = t_oit.verts.new((AX0, y_lado - e2, Z_CALCADA))
    v1 = t_oit.verts.new((AX1, y_lado - e2, Z_CALCADA))
    v2 = t_oit.verts.new((AX1, y_lado - e2, AZ_BAIXO))
    v3 = t_oit.verts.new((AX0, y_lado - e2, AZ_ALTO))
    v4 = t_oit.verts.new((AX0, y_lado + e2, Z_CALCADA))
    v5 = t_oit.verts.new((AX1, y_lado + e2, Z_CALCADA))
    v6 = t_oit.verts.new((AX1, y_lado + e2, AZ_BAIXO))
    v7 = t_oit.verts.new((AX0, y_lado + e2, AZ_ALTO))
    t_oit.faces.new((v0, v1, v2, v3))
    t_oit.faces.new((v7, v6, v5, v4))
    t_oit.faces.new((v0, v4, v5, v1))
    t_oit.faces.new((v1, v5, v6, v2))
    t_oit.faces.new((v2, v6, v7, v3))
    t_oit.faces.new((v3, v7, v4, v0))
    mesclar_bm(bm_paredes, t_oit)

novo_objeto_bmesh("Casinha_Paredes_Caiadas", bm_paredes, MAT_CAL, pai=grp_casinha)

# Faixa sutil de pátina de cal na base das paredes (fiel às manchas suaves junto à calçada na foto!)
bm_patina = bmesh.new()
ALT_PAT = 0.42
# Sul (interrompida na porta central)
mesclar_bm(bm_patina, caixa_bm(-3.93, -D_CASA * 0.5 + 0.02, Z_CALCADA, 5.74, 0.06, ALT_PAT))
mesclar_bm(bm_patina, caixa_bm(3.93, -D_CASA * 0.5 + 0.02, Z_CALCADA, 5.74, 0.06, ALT_PAT))
# Leste (interrompida na porta lateral)
mesclar_bm(bm_patina, caixa_bm(W_CASA * 0.5 - 0.02, -4.95, Z_CALCADA, 0.06, 3.80, ALT_PAT))
mesclar_bm(bm_patina, caixa_bm(W_CASA * 0.5 - 0.02, -0.55, Z_CALCADA, 0.06, 2.20, ALT_PAT))
# Oeste
mesclar_bm(bm_patina, caixa_bm(-W_CASA * 0.5 + 0.02, 0.0, Z_CALCADA, 0.06, D_CASA - 0.1, ALT_PAT))
novo_objeto_bmesh("Casinha_Rodape_Patina", bm_patina, MAT_CAL_PATINA, pai=grp_casinha)

# 1.4 Interior sombreado e Esquadrias de Madeira Escura (portas abertas para dentro e postigos recuados!)
bm_sombra = bmesh.new()
# Caixa interna escura recuada para dar profundidade real aos vãos abertos das portas e do puxadinho
mesclar_bm(bm_sombra, caixa_bm(0.0, 0.0, Z_CALCADA, W_CASA - 1.3, D_CASA - 1.3, 3.8))
mesclar_bm(bm_sombra, caixa_bm(0.5 * (AX0 + AX1), 0.5 * (AY0 + AY1), Z_CALCADA, (AX1 - AX0) - 0.5, (AY1 - AY0) - 0.5, 2.3))
novo_objeto_bmesh("Casinha_Interior_Sombra", bm_sombra, MAT_SOMBRA, pai=grp_casinha)

bm_mad = bmesh.new()
# Porta central Sul: verga embutida + duas folhas de madeira escura abertas para dentro (~72°), como na foto!
mesclar_bm(bm_mad, caixa_bm(0.0, -D_CASA * 0.5 + ESP_PAREDE * 0.5, Z_TOPO_VAOS - 0.06, 2.12, ESP_PAREDE + 0.02, 0.08))
mesclar_bm(bm_mad, caixa_bm(-0.88, -D_CASA * 0.5 + 0.52, Z_CALCADA + 0.02, 0.96, 0.08, 3.26, rot_z=math.radians(74)))
mesclar_bm(bm_mad, caixa_bm(0.88, -D_CASA * 0.5 + 0.52, Z_CALCADA + 0.02, 0.96, 0.08, 3.26, rot_z=math.radians(-74)))

# Janelas frontais Sul (recuadas 0.34 m na parede espessa, com duas folhas escuras e batente central)
for jx in (-4.15, 4.15):
    jy = -D_CASA * 0.5 + 0.36
    mesclar_bm(bm_mad, caixa_bm(jx, jy, 1.94, 1.56, 0.08, 1.70))
    # Divisão vertical sutil entre os dois postigos
    mesclar_bm(bm_mad, caixa_bm(jx, jy - 0.05, 1.94, 0.07, 0.06, 1.70))
    # Peitoril interno discreto
    mesclar_bm(bm_mad, caixa_bm(jx, -D_CASA * 0.5 + 0.24, 1.92, 1.56, 0.32, 0.05))

# Porta lateral Leste (folha aberta para dentro) e porta Norte + janelas Oeste/Norte
mesclar_bm(bm_mad, caixa_bm(W_CASA * 0.5 - 0.50, -2.92, Z_CALCADA + 0.02, 0.85, 0.08, 3.26, rot_z=math.radians(16)))
mesclar_bm(bm_mad, caixa_bm(0.0, D_CASA * 0.5 - 0.34, Z_CALCADA + 0.02, 1.90, 0.10, 3.30))
mesclar_bm(bm_mad, caixa_bm(-3.95, D_CASA * 0.5 - 0.34, 1.94, 1.50, 0.10, 1.70))
for wy in (-3.42, 3.42):
    mesclar_bm(bm_mad, caixa_bm(-W_CASA * 0.5 + 0.34, wy, 1.94, 0.10, 1.55, 1.70))

novo_objeto_bmesh("Casinha_Portas_Janelas_Madeira", bm_mad, MAT_MADEIRA, pai=grp_casinha)


# 1.5 TELHADO COLONIAL DE QUATRO ÁGUAS COM TELHAS CAPA-E-CANAL 3D REAIS E BEIRAL ONDULADO!
BEIRAL = 0.82
RX = W_CASA * 0.5 + BEIRAL  # 7.62 m
RY = D_CASA * 0.5 + BEIRAL  # 7.72 m
Z_EAVE = 4.62  # linha da bica do beiral
Z_CUME = 8.78  # altura generosa do telhado colonial (~4.16 m de flecha, igual à proporção da foto!)
CUME_MEIA_Y = 0.35  # cumeeira curta central ao longo de Y (porque RY é ligeiramente maior que RX)

# Forro inferior escuro sob o beiral + leito superior em cerâmica terracota (canais entre as capas!)
bm_forro = bmesh.new()
p_sw_b = bm_forro.verts.new((-RX + 0.06, -RY + 0.06, Z_EAVE - 0.05))
p_se_b = bm_forro.verts.new((RX - 0.06, -RY + 0.06, Z_EAVE - 0.05))
p_ne_b = bm_forro.verts.new((RX - 0.06, RY - 0.06, Z_EAVE - 0.05))
p_nw_b = bm_forro.verts.new((-RX + 0.06, RY - 0.06, Z_EAVE - 0.05))
p_cs_b = bm_forro.verts.new((0.0, -CUME_MEIA_Y, Z_CUME - 0.10))
p_cn_b = bm_forro.verts.new((0.0, CUME_MEIA_Y, Z_CUME - 0.10))
bm_forro.faces.new((p_se_b, p_sw_b, p_cs_b))
bm_forro.faces.new((p_ne_b, p_se_b, p_cs_b, p_cn_b))
bm_forro.faces.new((p_nw_b, p_ne_b, p_cn_b))
bm_forro.faces.new((p_sw_b, p_nw_b, p_cn_b, p_cs_b))

AX_T0, AX_T1 = AX0 - 0.10, AX1 + 0.44
AY_T0, AY_T1 = AY0 - 0.38, AY1 + 0.38
AZ_T0, AZ_T1 = AZ_ALTO + 0.08, AZ_BAIXO - 0.06
a_b0 = bm_forro.verts.new((AX_T0, AY_T0, AZ_T0 - 0.07))
a_b1 = bm_forro.verts.new((AX_T1, AY_T0, AZ_T1 - 0.07))
a_b2 = bm_forro.verts.new((AX_T1, AY_T1, AZ_T1 - 0.07))
a_b3 = bm_forro.verts.new((AX_T0, AY_T1, AZ_T0 - 0.07))
bm_forro.faces.new((a_b3, a_b2, a_b1, a_b0))
novo_objeto_bmesh("Casinha_Telhado_Forro_Madeira", bm_forro, MAT_MADEIRA, pai=grp_casinha)

# Leito cerâmico superior (telhas-canal em terracota, eliminando listras escuras entre as capas!)
bm_canais = bmesh.new()
c_sw_b = bm_canais.verts.new((-RX + 0.05, -RY + 0.05, Z_EAVE - 0.04))
c_se_b = bm_canais.verts.new((RX - 0.05, -RY + 0.05, Z_EAVE - 0.04))
c_ne_b = bm_canais.verts.new((RX - 0.05, RY - 0.05, Z_EAVE - 0.04))
c_nw_b = bm_canais.verts.new((-RX + 0.05, RY - 0.05, Z_EAVE - 0.04))
p_sw_t = bm_canais.verts.new((-RX + 0.04, -RY + 0.04, Z_EAVE + 0.03))
p_se_t = bm_canais.verts.new((RX - 0.04, -RY + 0.04, Z_EAVE + 0.03))
p_ne_t = bm_canais.verts.new((RX - 0.04, RY - 0.04, Z_EAVE + 0.03))
p_nw_t = bm_canais.verts.new((-RX + 0.04, RY - 0.04, Z_EAVE + 0.03))
p_cs_t = bm_canais.verts.new((0.0, -CUME_MEIA_Y, Z_CUME - 0.01))
p_cn_t = bm_canais.verts.new((0.0, CUME_MEIA_Y, Z_CUME - 0.01))
bm_canais.faces.new((p_sw_t, p_se_t, p_cs_t))
bm_canais.faces.new((p_se_t, p_ne_t, p_cn_t, p_cs_t))
bm_canais.faces.new((p_ne_t, p_nw_t, p_cn_t))
bm_canais.faces.new((p_nw_t, p_sw_t, p_cs_t, p_cn_t))
for a0, a1, b1, b0 in [
    (c_sw_b, c_se_b, p_se_t, p_sw_t),
    (c_se_b, c_ne_b, p_ne_t, p_se_t),
    (c_ne_b, c_nw_b, p_nw_t, p_ne_t),
    (c_nw_b, c_sw_b, p_sw_t, c_nw_b),
]:
    if len({a0, a1, b1, b0}) == 4:
        bm_canais.faces.new((a0, a1, b1, b0))
bm_canais.faces.new((c_nw_b, c_sw_b, p_sw_t, p_nw_t))

ca_b0 = bm_canais.verts.new((AX_T0, AY_T0, AZ_T0 - 0.06))
ca_b1 = bm_canais.verts.new((AX_T1, AY_T0, AZ_T1 - 0.06))
ca_b2 = bm_canais.verts.new((AX_T1, AY_T1, AZ_T1 - 0.06))
ca_b3 = bm_canais.verts.new((AX_T0, AY_T1, AZ_T0 - 0.06))
a_t0 = bm_canais.verts.new((AX_T0, AY_T0, AZ_T0))
a_t1 = bm_canais.verts.new((AX_T1, AY_T0, AZ_T1))
a_t2 = bm_canais.verts.new((AX_T1, AY_T1, AZ_T1))
a_t3 = bm_canais.verts.new((AX_T0, AY_T1, AZ_T0))
bm_canais.faces.new((a_t0, a_t1, a_t2, a_t3))
for u0, u1, w1, w0 in [(ca_b0, ca_b1, a_t1, a_t0), (ca_b1, ca_b2, a_t2, a_t1), (ca_b2, ca_b3, a_t3, a_t2)]:
    bm_canais.faces.new((u0, u1, w1, w0))

novo_objeto_bmesh("Casinha_Telhas_Canais_Base", bm_canais, MAT_TELHA_ESCURA, pai=grp_casinha)

# Geração procedural das fiadas 3D de telhas capa-e-canal em 3 tons mesclados de terracota colonial!
bms_telha = [bmesh.new(), bmesh.new(), bmesh.new()]
rng = random.Random(1826)


def adicionar_telha_capa(bm: bmesh.types.BMesh, p_ini: Vector, p_fim: Vector, dir_lat: Vector, normal_agua: Vector,
                         largura: float = 0.24, alt_arco: float = 0.11):
    """
    Cria uma telha-capa tridimensional arqueada (seção de 4 pontos formando meia-cana curva)
    de p_ini (topo da telha) até p_fim (boca inferior sobreposta da telha, levemente mais larga/alta).
    """
    perfil = [(-0.5, 0.0), (-0.24, 0.88), (0.24, 0.88), (0.5, 0.0)]
    anéis = []
    for k, (p, escala_boca, elev_boca) in enumerate([(p_ini, 0.88, 0.01), (p_fim, 1.05, 0.035)]):
        anel = []
        for u, h in perfil:
            pt = p + dir_lat * (u * largura * escala_boca) + normal_agua * (elev_boca + h * alt_arco * escala_boca)
            anel.append(bm.verts.new(pt))
        anéis.append(anel)
    for j in range(len(perfil) - 1):
        bm.faces.new((anéis[0][j], anéis[1][j], anéis[1][j + 1], anéis[0][j + 1]))
    # Fecha a boca inferior frontal da telha para dar espessura cerâmica real vista do beiral e no close!
    b0, b1, b2, b3 = anéis[1]
    bm.faces.new((b0, b3, b2, b1))


def cobrir_agua_telhas(p_esq_b: Vector, p_dir_b: Vector, p_topo_esq: Vector, p_topo_dir: Vector,
                       passo_u: float = 0.43, n_fiadas: int = 8):
    """Preenche uma água trapezoidal/triangular com fiadas escalonadas de telhas-capa 3D."""
    eixo_b = p_dir_b - p_esq_b
    comp_b = eixo_b.length
    dir_lat = eixo_b.normalized()
    centro_b = 0.5 * (p_esq_b + p_dir_b)
    centro_t = 0.5 * (p_topo_esq + p_topo_dir)
    eixo_subida = centro_t - centro_b
    normal_agua = dir_lat.cross(eixo_subida).normalized()
    if normal_agua.z < 0:
        normal_agua = -normal_agua

    n_col = int(comp_b / passo_u)
    offset0 = 0.5 * (comp_b - (n_col - 1) * passo_u)

    for c in range(n_col):
        u_b = offset0 + c * passo_u - 0.5 * comp_b  # coordenada lateral a partir do centro
        for f in range(n_fiadas):
            t0 = f / n_fiadas
            t1 = (f + 1) / n_fiadas
            # Limite lateral máximo do trapézio na altura t1 (para não passar dos espigões)
            meia_larg_t0 = 0.5 * ((1.0 - t0) * comp_b + t0 * (p_topo_dir - p_topo_esq).length)
            meia_larg_t1 = 0.5 * ((1.0 - t1) * comp_b + t1 * (p_topo_dir - p_topo_esq).length)
            if abs(u_b) > meia_larg_t0 - 0.14:
                continue
            if abs(u_b) > meia_larg_t1 - 0.04:
                # Corta suavemente a telha ao encostar no espigão diagonal
                if meia_larg_t0 - meia_larg_t1 > 1e-4:
                    t1_clip = t0 + (t1 - t0) * max(0.25, (meia_larg_t0 - abs(u_b) - 0.04) / (meia_larg_t0 - meia_larg_t1))
                    t1 = min(t1, t1_clip)
                else:
                    continue
            # Na primeira fiada (f == 0, beiral), projeta 0.10 m para fora criando a bica ondulada!
            t0_ef = -0.022 if f == 0 else t0
            p_fim = centro_b + dir_lat * u_b + eixo_subida * t0_ef
            p_ini = centro_b + dir_lat * u_b + eixo_subida * (t1 + 0.015)
            # Escolhe o tom de terracota mesclado (como telhas coloniais artesanais antigas!)
            idx_cor = rng.choices([0, 1, 2], weights=[0.42, 0.38, 0.20])[0]
            adicionar_telha_capa(bms_telha[idx_cor], p_ini, p_fim, dir_lat, normal_agua, largura=0.25, alt_arco=0.115)


v_sw = Vector((-RX, -RY, Z_EAVE + 0.03))
v_se = Vector((RX, -RY, Z_EAVE + 0.03))
v_ne = Vector((RX, RY, Z_EAVE + 0.03))
v_nw = Vector((-RX, RY, Z_EAVE + 0.03))
v_cs = Vector((0.0, -CUME_MEIA_Y, Z_CUME))
v_cn = Vector((0.0, CUME_MEIA_Y, Z_CUME))

# 4 águas do telhado principal da Casinha Natal
cobrir_agua_telhas(v_sw, v_se, v_cs, v_cs, passo_u=0.43, n_fiadas=9)  # Água Sul (fachada principal)
cobrir_agua_telhas(v_se, v_ne, v_cs, v_cn, passo_u=0.43, n_fiadas=9)  # Água Leste
cobrir_agua_telhas(v_ne, v_nw, v_cn, v_cn, passo_u=0.43, n_fiadas=9)  # Água Norte
cobrir_agua_telhas(v_nw, v_sw, v_cn, v_cs, passo_u=0.43, n_fiadas=9)  # Água Oeste

# Água do puxadinho nordeste (meia-água caindo para Leste +X)
cobrir_agua_telhas(
    Vector((AX_T1, AY_T0 + 0.12, AZ_T1 + 0.01)),
    Vector((AX_T1, AY_T1 - 0.12, AZ_T1 + 0.01)),
    Vector((AX_T0, AY_T0 + 0.12, AZ_T0 + 0.01)),
    Vector((AX_T0, AY_T1 - 0.12, AZ_T0 + 0.01)),
    passo_u=0.43, n_fiadas=5,
)

# Espigões (4 arestas diagonais) e Cumeeira central com telhas-capa sobrepostas e embocamento de cal!
bm_emboc = bmesh.new()
for p_baixo, p_alto, n_esp in [
    (v_sw, v_cs, 14),
    (v_se, v_cs, 14),
    (v_ne, v_cn, 14),
    (v_nw, v_cn, 14),
    (v_cs, v_cn, 3),
]:
    eixo = p_alto - p_baixo
    dir_e = eixo.normalized()
    lat = Vector((-dir_e.y, dir_e.x, 0.0)).normalized()
    nrm = lat.cross(dir_e).normalized()
    if nrm.z < 0:
        nrm = -nrm
    # Cordão discreto de argamassa de cal sob os espigões (visível na foto real!)
    for s in range(n_esp):
        t0, t1 = s / n_esp, (s + 1) / n_esp
        pa = p_baixo.lerp(p_alto, t1)
        pb = p_baixo.lerp(p_alto, t0)
        adicionar_telha_capa(bms_telha[2 if s % 3 else 1], pa, pb, lat, nrm, largura=0.34, alt_arco=0.14)
        # Filete de argamassa branca sob a borda do espigão
        adicionar_telha_capa(bm_emboc, pa, pb, lat, nrm - Vector((0, 0, 0.04)), largura=0.38, alt_arco=0.05)

novo_objeto_bmesh("Casinha_Telhas_Claras", bms_telha[0], MAT_TELHA_CLARA, pai=grp_casinha)
novo_objeto_bmesh("Casinha_Telhas_Medias", bms_telha[1], MAT_TELHA_MEDIA, pai=grp_casinha)
novo_objeto_bmesh("Casinha_Telhas_Escuras", bms_telha[2], MAT_TELHA_ESCURA, pai=grp_casinha)
novo_objeto_bmesh("Casinha_Espigoes_Argamassa", bm_emboc, MAT_CAL_PATINA, pai=grp_casinha)


# ==============================================================================
# 2. RUÍNAS DO 1º ENGENHO A VAPOR DO CEARÁ (way/414830427 — tijolo maciço e pedra)
# ==============================================================================

grp_engenho = bpy.data.objects.new("Ruinas_Primeiro_Engenho_Vapor", None)
cena.collection.objects.link(grp_engenho)
grp_engenho.location = (16.4, 7.2, 0.0)
grp_engenho.rotation_euler = (0.0, 0.0, math.radians(-7.0))

# 2.1 Embasamento histórico de pedra argamassada
bm_pedra = bmesh.new()
mesclar_bm(bm_pedra, caixa_bm(0.0, 0.0, Z_CHAO - 0.02, 11.4, 7.0, 0.46, chanfro=0.08))
mesclar_bm(bm_pedra, caixa_bm(3.6, 2.1, Z_CHAO + 0.42, 3.0, 3.0, 0.24, chanfro=0.05))
novo_objeto_bmesh("Engenho_Embasamento_Pedra", bm_pedra, MAT_PEDRA, pai=grp_engenho)

# 2.2 Paredes escalonadas de tijolo maciço aparente com 3 arcos coloniais plenos e pilares
Z_BASE_RUINA = Z_CHAO + 0.42
bm_ruina = bmesh.new()
bm_ruina_esc = bmesh.new()


def adicionar_parede_arcos_ruina(bm_parede, bm_det, y_pos: float):
    """Parede principal da ruína do engenho com 3 arcos plenos de tijolo e topo escalonado."""
    # Pilares entre os 3 arcos (centros dos arcos em X = -3.2, -0.4, +2.4; raio = 0.85 m)
    pilares_x = [(-5.1, -4.05, 2.65), (-2.35, -1.25, 3.55), (0.45, 1.55, 3.35), (3.25, 4.45, 2.85)]
    for xa, xb, alt in pilares_x:
        mesclar_bm(bm_parede, caixa_bm(0.5 * (xa + xb), y_pos, Z_BASE_RUINA, xb - xa, 0.58, alt, chanfro=0.03))
        # Dentes de tijolos quebrados escalonados no topo da ruína
        n_deg = 3
        for d in range(n_deg):
            lx = (xb - xa) * (0.72 - d * 0.2)
            mesclar_bm(bm_parede, caixa_bm(0.5 * (xa + xb) + (d - 1) * 0.1, y_pos, Z_BASE_RUINA + alt + d * 0.14, lx, 0.54, 0.15))

    # Vergas arqueadas de tijolo sobre os 3 vãos (arcos plenos de 10 aduelas trapezoidais!)
    for idx_a, (cx_a, alt_sobre) in enumerate([(-3.20, 0.65), (-0.40, 0.85), (2.40, 0.55)]):
        r_int = 0.85
        r_ext = 1.38 + (0.12 if idx_a == 1 else 0.0)
        z_imp = Z_BASE_RUINA + 1.85
        # Impostas salientes
        for sx in (-1, 1):
            mesclar_bm(bm_det, caixa_bm(cx_a + sx * (r_int + 0.22), y_pos, z_imp - 0.12, 0.50, 0.66, 0.12))
        n_ad = 10
        for k in range(n_ad):
            a0 = math.pi * k / n_ad
            a1 = math.pi * (k + 1) / n_ad
            t = bmesh.new()
            pts = [
                (cx_a + math.cos(a0) * r_int, z_imp + math.sin(a0) * r_int),
                (cx_a + math.cos(a0) * r_ext, z_imp + math.sin(a0) * r_ext + alt_sobre * math.sin(a0) * 0.35),
                (cx_a + math.cos(a1) * r_ext, z_imp + math.sin(a1) * r_ext + alt_sobre * math.sin(a1) * 0.35),
                (cx_a + math.cos(a1) * r_int, z_imp + math.sin(a1) * r_int),
            ]
            vs_f = [t.verts.new((px, y_pos - 0.29, pz)) for px, pz in pts]
            vs_b = [t.verts.new((px, y_pos + 0.29, pz)) for px, pz in pts]
            t.faces.new(vs_f)
            t.faces.new(tuple(reversed(vs_b)))
            for m_i in range(4):
                m_j = (m_i + 1) % 4
                t.faces.new((vs_f[m_i], vs_f[m_j], vs_b[m_j], vs_b[m_i]))
            mesclar_bm(bm_parede, t)

            # Anel de arquivolta saliente em tijolo escuro
            t2 = bmesh.new()
            r_a1 = r_int + 0.22
            pts2 = [
                (cx_a + math.cos(a0) * (r_int - 0.01), z_imp + math.sin(a0) * (r_int - 0.01)),
                (cx_a + math.cos(a0) * r_a1, z_imp + math.sin(a0) * r_a1),
                (cx_a + math.cos(a1) * r_a1, z_imp + math.sin(a1) * r_a1),
                (cx_a + math.cos(a1) * (r_int - 0.01), z_imp + math.sin(a1) * (r_int - 0.01)),
            ]
            wf = [t2.verts.new((px, y_pos - 0.33, pz)) for px, pz in pts2]
            wb = [t2.verts.new((px, y_pos + 0.33, pz)) for px, pz in pts2]
            t2.faces.new(wf)
            t2.faces.new(tuple(reversed(wb)))
            for m_i in range(4):
                m_j = (m_i + 1) % 4
                t2.faces.new((wf[m_i], wf[m_j], wb[m_j], wb[m_i]))
            mesclar_bm(bm_det, t2)


adicionar_parede_arcos_ruina(bm_ruina, bm_ruina_esc, -1.9)

# Muretas transversais e ruínas internas das moendas/caldeira do engenho
mesclar_bm(bm_ruina, caixa_bm(-4.8, 0.4, Z_BASE_RUINA, 0.56, 4.4, 1.75, chanfro=0.03))
mesclar_bm(bm_ruina, caixa_bm(-4.8, 1.4, Z_BASE_RUINA + 1.75, 0.54, 2.1, 0.45, chanfro=0.02))
mesclar_bm(bm_ruina, caixa_bm(-1.8, 0.9, Z_BASE_RUINA, 0.52, 3.2, 1.15, chanfro=0.03))
mesclar_bm(bm_ruina, caixa_bm(0.2, 2.5, Z_BASE_RUINA, 5.4, 0.55, 1.45, chanfro=0.03))
# Base circular de tijolo do antigo tacho de cobre de cozimento da garapa!
t_tacho = bmesh.new()
bmesh.ops.create_cone(t_tacho, cap_ends=True, cap_tris=True, segments=14, radius1=1.05, radius2=1.0, depth=0.68)
bmesh.ops.transform(t_tacho, matrix=Matrix.Translation((-0.2, 0.7, Z_BASE_RUINA + 0.34)), verts=t_tacho.verts)
mesclar_bm(bm_ruina_esc, t_tacho)

# 2.3 Chaminé Histórica de Tijolo Aparente do 1º Engenho a Vapor (X = +3.6, Y = +2.1)
CX_CH, CY_CH = 3.6, 2.1
Z_CH0 = Z_CHAO + 0.64
# Base quadrada da fornalha com boca arqueada escura
mesclar_bm(bm_ruina, caixa_bm(CX_CH, CY_CH, Z_CH0, 2.15, 2.15, 2.15, chanfro=0.05))
mesclar_bm(bm_ruina_esc, caixa_bm(CX_CH, CY_CH, Z_CH0 + 2.15, 2.32, 2.32, 0.22, chanfro=0.03))
mesclar_bm(bm_ruina_esc, caixa_bm(CX_CH, CY_CH - 1.04, Z_CH0 + 0.05, 0.85, 0.16, 1.15))

# Fuste octogonal troncocônico de tijolo subindo até Z = 8.35 m com anéis frisados no topo
t_fuste = bmesh.new()
bmesh.ops.create_cone(t_fuste, cap_ends=True, cap_tris=True, segments=8, radius1=0.88, radius2=0.58, depth=5.55)
bmesh.ops.transform(t_fuste, matrix=Matrix.Translation((CX_CH, CY_CH, Z_CH0 + 2.37 + 2.775)), verts=t_fuste.verts)
mesclar_bm(bm_ruina, t_fuste)

for z_anel, r_anel, h_anel in [(Z_CH0 + 6.4, 0.70, 0.16), (Z_CH0 + 7.75, 0.69, 0.24)]:
    t_an = bmesh.new()
    bmesh.ops.create_cone(t_an, cap_ends=True, cap_tris=True, segments=8, radius1=r_anel, radius2=r_anel * 1.03, depth=h_anel)
    bmesh.ops.transform(t_an, matrix=Matrix.Translation((CX_CH, CY_CH, z_anel)), verts=t_an.verts)
    mesclar_bm(bm_ruina_esc, t_an)

# Boca interna escura no topo da chaminé
t_boca = bmesh.new()
bmesh.ops.create_cone(t_boca, cap_ends=True, cap_tris=True, segments=8, radius1=0.42, radius2=0.42, depth=0.14)
bmesh.ops.transform(t_boca, matrix=Matrix.Translation((CX_CH, CY_CH, Z_CH0 + 7.86)), verts=t_boca.verts)
mesclar_bm(bm_ruina_esc, t_boca)

novo_objeto_bmesh("Engenho_Paredes_Chamine_Tijolo", bm_ruina, MAT_TIJOLO_RUINA, pai=grp_engenho)
novo_objeto_bmesh("Engenho_Arquivoltas_Fornalha", bm_ruina_esc, MAT_TIJOLO_ESCURO, pai=grp_engenho)


# ==============================================================================
# 3. PAVILHÃO NEOCOLONIAL AVARANDADO UFC (way/1161503531 — Arq. Liberal de Castro)
# ==============================================================================

grp_ufc = bpy.data.objects.new("Pavilhao_Museu_UFC", None)
cena.collection.objects.link(grp_ufc)
# Quadrante Oeste-Noroeste, orientado com o alpendre colunado voltado para o pátio central e a Casinha!
grp_ufc.location = (-18.4, 8.2, 0.0)
grp_ufc.rotation_euler = (0.0, 0.0, math.radians(52.0))

PW, PD = 11.8, 6.4
PZ0 = Z_CHAO + 0.18

# Piso elevado de tijoleira do alpendre + corpo recuado branco + colunas quadradas do alpendre
bm_ufc_piso = caixa_bm(0.0, 0.0, Z_CHAO - 0.02, PW + 0.4, PD + 0.4, 0.22, chanfro=0.04)
novo_objeto_bmesh("Pavilhao_UFC_Base_Tijoleira", bm_ufc_piso, MAT_TIJOLEIRA, pai=grp_ufc)

bm_ufc_branco = bmesh.new()
# Corpo fechado recuado deixando varanda frontal (Sul local, Y negativo) de 1.55 m de largura
mesclar_bm(bm_ufc_branco, caixa_bm(0.0, 0.72, PZ0, PW - 1.2, PD - 1.85, 2.95, chanfro=0.03))
# 6 pilares quadrados esbeltos sustentando o beiral do alpendre frontal + viga-frechal
for px in (-5.3, -3.18, -1.06, 1.06, 3.18, 5.3):
    mesclar_bm(bm_ufc_branco, caixa_bm(px, -PD * 0.5 + 0.35, PZ0, 0.28, 0.28, 2.72, chanfro=0.02))
mesclar_bm(bm_ufc_branco, caixa_bm(0.0, -PD * 0.5 + 0.35, PZ0 + 2.70, PW - 0.3, 0.26, 0.22))
novo_objeto_bmesh("Pavilhao_UFC_Corpo_Colunas", bm_ufc_branco, MAT_CAL, pai=grp_ufc)

# Portas e janelas coloniais na fachada recuada sob o alpendre (face frontal da parede fica em Y = -1.555)
bm_ufc_mad = bmesh.new()
mesclar_bm(bm_ufc_mad, caixa_bm(0.0, -1.56, PZ0 + 0.02, 1.35, 0.14, 2.25))
for jx in (-3.6, -1.9, 1.9, 3.6):
    mesclar_bm(bm_ufc_mad, caixa_bm(jx, -1.56, PZ0 + 0.85, 1.05, 0.14, 1.35))
# Forro escuro do telhado do pavilhão
mesclar_bm(bm_ufc_mad, caixa_bm(0.0, 0.0, PZ0 + 2.88, PW + 0.7, PD + 0.7, 0.08))
novo_objeto_bmesh("Pavilhao_UFC_Esquadrias", bm_ufc_mad, MAT_MADEIRA, pai=grp_ufc)

# Telhado de quatro águas em telha cerâmica com espigões marcados
bm_ufc_telha = bmesh.new()
UX, UY = PW * 0.5 + 0.45, PD * 0.5 + 0.45
UZ0, UZ1 = PZ0 + 2.95, PZ0 + 4.95
UCX = UX - UY + 0.3
t_ut = bmesh.new()
u_sw = t_ut.verts.new((-UX, -UY, UZ0))
u_se = t_ut.verts.new((UX, -UY, UZ0))
u_ne = t_ut.verts.new((UX, UY, UZ0))
u_nw = t_ut.verts.new((-UX, UY, UZ0))
u_cw = t_ut.verts.new((-UCX, 0.0, UZ1))
u_ce = t_ut.verts.new((UCX, 0.0, UZ1))
t_ut.faces.new((u_sw, u_se, u_ce, u_cw))
t_ut.faces.new((u_se, u_ne, u_ce))
t_ut.faces.new((u_ne, u_nw, u_cw, u_ce))
t_ut.faces.new((u_nw, u_sw, u_cw))
mesclar_bm(bm_ufc_telha, t_ut)
novo_objeto_bmesh("Pavilhao_UFC_Telhado_Colonial", bm_ufc_telha, MAT_TELHA_MEDIA, pai=grp_ufc)

# Espigões e cumeeira em relevo no Pavilhão UFC
bm_ufc_esp = bmesh.new()
for pa, pb, n_s in [
    (Vector((-UX, -UY, UZ0)), Vector((-UCX, 0.0, UZ1)), 7),
    (Vector((UX, -UY, UZ0)), Vector((UCX, 0.0, UZ1)), 7),
    (Vector((UX, UY, UZ0)), Vector((UCX, 0.0, UZ1)), 7),
    (Vector((-UX, UY, UZ0)), Vector((-UCX, 0.0, UZ1)), 7),
    (Vector((-UCX, 0.0, UZ1)), Vector((UCX, 0.0, UZ1)), 10),
]:
    de = (pb - pa).normalized()
    lt = Vector((-de.y, de.x, 0.0)).normalized()
    nr = lt.cross(de).normalized()
    if nr.z < 0:
        nr = -nr
    for s in range(n_s):
        adicionar_telha_capa(bm_ufc_esp, pa.lerp(pb, (s + 1) / n_s), pa.lerp(pb, s / n_s), lt, nr, 0.28, 0.10)
novo_objeto_bmesh("Pavilhao_UFC_Espigoes", bm_ufc_esp, MAT_TELHA_ESCURA, pai=grp_ufc)


# ==============================================================================
# 4. CAMINHOS DE TIJOLEIRA, BANCOS DO SÍTIO, PLACA IPHAN E TRONCOS DE MANGUEIRAS
# ==============================================================================

# 4.1 Caminhos campestres curvos de tijoleira com meio-fio de pedra interligando os 3 núcleos
def fita_caminho(bm: bmesh.types.BMesh, pontos: list, largura: float, z_base: float, alt: float):
    verts_esq, verts_dir = [], []
    n = len(pontos)
    for i, (x, y) in enumerate(pontos):
        if i == 0:
            dx, dy = pontos[1][0] - x, pontos[1][1] - y
        elif i == n - 1:
            dx, dy = x - pontos[i - 1][0], y - pontos[i - 1][1]
        else:
            dx, dy = pontos[i + 1][0] - pontos[i - 1][0], pontos[i + 1][1] - pontos[i - 1][1]
        l = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / l, dx / l
        ml = largura * 0.5
        eb = bm.verts.new((x + nx * ml, y + ny * ml, z_base))
        db = bm.verts.new((x - nx * ml, y - ny * ml, z_base))
        et = bm.verts.new((x + nx * ml, y + ny * ml, z_base + alt))
        dt = bm.verts.new((x - nx * ml, y - ny * ml, z_base + alt))
        verts_esq.append((eb, et))
        verts_dir.append((db, dt))
    for i in range(n - 1):
        eb0, et0 = verts_esq[i]
        eb1, et1 = verts_esq[i + 1]
        db0, dt0 = verts_dir[i]
        db1, dt1 = verts_dir[i + 1]
        bm.faces.new((dt0, dt1, et1, et0))
        bm.faces.new((eb0, et0, et1, eb1))
        bm.faces.new((db1, dt1, dt0, db0))
    bm.faces.new((verts_dir[0][0], verts_dir[0][1], verts_esq[0][1], verts_esq[0][0]))
    bm.faces.new((verts_esq[-1][0], verts_esq[-1][1], verts_dir[-1][1], verts_dir[-1][0]))


bm_caminhos = bmesh.new()
# Caminho principal de chegada pelo Sul (+z no Three.js / -Y no Blender) até a calçada da Casinha Natal
fita_caminho(bm_caminhos, [(-2.2, -26.5), (-2.2, -20.5), (-2.1, -13.2), (-2.1, -8.5)], 2.35, Z_CHAO - 0.01, 0.07)
# Ramal Leste-Nordeste ligando a Casinha às Ruínas do 1º Engenho a Vapor
fita_caminho(bm_caminhos, [(-2.0, -13.2), (4.5, -10.8), (10.2, -5.8), (14.2, 0.5), (15.6, 3.8)], 1.75, Z_CHAO - 0.01, 0.07)
# Ramal Oeste-Noroeste ligando a Casinha ao Pavilhão Museu UFC
fita_caminho(bm_caminhos, [(-2.2, -13.2), (-8.2, -10.0), (-13.2, -3.5), (-15.6, 3.2)], 1.75, Z_CHAO - 0.01, 0.07)
# Rótula octogonal de tijoleira na bifurcação frontal para união perfeita dos 3 caminhos
t_rot = bmesh.new()
bmesh.ops.create_cone(t_rot, cap_ends=True, cap_tris=True, segments=12, radius1=2.25, radius2=2.25, depth=0.075)
bmesh.ops.transform(t_rot, matrix=Matrix.Translation((-2.1, -13.2, Z_CHAO + 0.03)), verts=t_rot.verts)
mesclar_bm(bm_caminhos, t_rot)
novo_objeto_bmesh("Sitio_Caminhos_Tijoleira", bm_caminhos, MAT_TIJOLEIRA)

# 4.2 Bancos coloniais do jardim (apoios de alvenaria branca e assento de pranchão de madeira) + Placa IPHAN
bm_bancos_cal = bmesh.new()
bm_bancos_mad = bmesh.new()
for bx, by, ang in [(-5.4, -17.5, 92.0), (1.4, -19.5, -88.0), (10.2, -2.5, -42.0), (-10.8, -4.8, 48.0)]:
    a = math.radians(ang)
    dx, dy = math.cos(a) * 0.72, math.sin(a) * 0.72
    for s in (-1, 1):
        mesclar_bm(bm_bancos_cal, caixa_bm(bx + s * dx, by + s * dy, Z_CHAO, 0.24, 0.46, 0.42, rot_z=a))
    mesclar_bm(bm_bancos_mad, caixa_bm(bx, by, Z_CHAO + 0.40, 1.85, 0.50, 0.08, chanfro=0.02, rot_z=a))

# Pedestal baixo de alvenaria para a placa histórica do IPHAN/UFC (ao lado do caminho principal, sem tapar a casa)
mesclar_bm(bm_bancos_cal, caixa_bm(1.6, -11.8, Z_CHAO, 0.95, 0.48, 0.78, chanfro=0.03, rot_z=math.radians(-18)))
novo_objeto_bmesh("Sitio_Bancos_Pedestal_Cal", bm_bancos_cal, MAT_CAL)
novo_objeto_bmesh("Sitio_Bancos_Assentos_Madeira", bm_bancos_mad, MAT_MADEIRA)

bm_placa = caixa_bm(1.6, -11.84, Z_CHAO + 0.76, 0.82, 0.36, 0.08, chanfro=0.02, rot_z=math.radians(-18))
novo_objeto_bmesh("Sitio_Placa_Tombamento_IPHAN", bm_placa, MAT_BRONZE_PLACA)


# 4.3 Troncos Orgânicos Ramificados das Mangueiras Seculares (7 árvores posicionadas sem tapar a fachada Sul!)
# As coordenadas das pontas dos galhos coincidem com as copas frondosas em InstancedMesh no CasaAlencar.tsx!
MANGUEIRAS = [
    # (x, y_blender, escala, rot_graus)
    (12.8, -10.2, 1.06, 18.0),   # Mangueira à direita-frente na foto (afastada para revelar 100% do puxadinho e das ruínas!)
    (-9.2, 13.2, 1.25, 45.0),    # Mangueira secular imensa atrás-esquerda da Casinha (fundo denso da foto!)
    (1.8, 14.5, 1.30, -25.0),    # Mangueira secular central atrás da Casinha Natal (emoldura o telhado!)
    (11.8, 17.2, 1.15, 70.0),    # Mangueira atrás entre a Casinha e o Engenho
    (-21.5, -5.2, 1.12, 110.0),  # Mangueira lateral oeste
    (-13.5, 19.8, 1.08, -60.0),  # Mangueira fundo noroeste
    (23.5, -3.8, 1.05, 145.0),   # Mangueira lateral leste-sudeste
]


def adicionar_ramo_tronco(bm: bmesh.types.BMesh, pontos_r: list, lados: int = 7):
    """Cria um tronco/galho orgânico contínuo passando por [(Vector, raio), ...]."""
    aneis = []
    for i, (pt, r) in enumerate(pontos_r):
        if i == 0:
            tg = (pontos_r[1][0] - pt).normalized()
        elif i == len(pontos_r) - 1:
            tg = (pt - pontos_r[i - 1][0]).normalized()
        else:
            tg = (pontos_r[i + 1][0] - pontos_r[i - 1][0]).normalized()
        ref = Vector((1, 0, 0)) if abs(tg.x) < 0.85 else Vector((0, 1, 0))
        u = tg.cross(ref).normalized()
        v = tg.cross(u).normalized()
        anel = []
        for k in range(lados):
            ang = (k / lados) * math.tau
            anel.append(bm.verts.new(pt + (u * math.cos(ang) + v * math.sin(ang)) * r))
        aneis.append(anel)
    for i in range(len(aneis) - 1):
        for k in range(lados):
            k2 = (k + 1) % lados
            bm.faces.new((aneis[i][k], aneis[i][k2], aneis[i + 1][k2], aneis[i + 1][k]))
    bm.faces.new(tuple(reversed(aneis[0])))
    bm.faces.new(tuple(aneis[-1]))


bm_troncos = bmesh.new()
for mx, my, esc, rot_g in MANGUEIRAS:
    rot = Euler((0, 0, math.radians(rot_g))).to_matrix()
    base = Vector((mx, my, Z_CHAO - 0.03))
    # Tronco principal robusto com sapata radicular na base e leve sinuosidade natural
    p0 = base
    p1 = base + rot @ Vector((0.08 * esc, -0.05 * esc, 1.6 * esc))
    p2 = base + rot @ Vector((0.16 * esc, 0.06 * esc, 3.6 * esc))
    adicionar_ramo_tronco(bm_troncos, [(p0, 0.68 * esc), (p1, 0.48 * esc), (p2, 0.42 * esc)], lados=8)

    # 3 pernadas/galhos primários que se abrem sustentando a grande copa da mangueira
    for gx, gy, gz in [(-1.7, 0.9, 5.7), (1.6, 0.8, 5.9), (0.1, -1.6, 5.6)]:
        pm = p2 + rot @ Vector((gx * 0.45 * esc, gy * 0.45 * esc, (gz - 3.6) * 0.55 * esc))
        pf = base + rot @ Vector((gx * esc, gy * esc, gz * esc))
        adicionar_ramo_tronco(bm_troncos, [(p2 - Vector((0, 0, 0.25 * esc)), 0.30 * esc), (pm, 0.22 * esc), (pf, 0.14 * esc)], lados=6)

novo_objeto_bmesh("Sitio_Mangueiras_Troncos", bm_troncos, MAT_TRONCO, suave=True)


# ——— Exportador GLB 2.0 direto (independente de numpy, converte Z-up -> glTF Y-up) ———

import json
import struct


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

                # Filtra qualquer triângulo degenerado antes de gravar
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
            "doubleSided": False,
        })

    gltf_json = {
        "asset": {"version": "2.0", "generator": "Blender-4.3-Mastercraft"},
        "scene": 0,
        "scenes": [{"name": "Cena_CasaAlencar", "nodes": list(range(len(gltf_nodes)))}],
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

    print(f"[casaAlencar.py] OK: {os.path.getsize(caminho)//1024} KB bruto, {total_tris} tris, {len(gltf_meshes)} malhas, {len(gltf_materials)} mats, rMax={r_max:.2f}m, y=[{y_min:.2f}, {y_max:.2f}]m")


os.makedirs("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas", exist_ok=True)
caminho_glb = "/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas/casaAlencar.glb"
exportar_glb_cena(caminho_glb)
