"""
Reconstrução 3D de alta fidelidade arquitetônica do Santuário / Igreja de Nossa Senhora de Fátima (igrejaFatima)
para Blender 4.3.2 — Rodada 2 (refinamento estrutural, fachadas e recorte viário exato).

Baseado nos dados reais do OpenStreetMap (way/1161529959, way/1161528726, way/1161528727, way/1161528821)
e fotos documentais (pesquisa/igrejaFatima/ref-1.jpg, ref-2.jpg, ref-3.jpg).
"""

import json
import math
import os
import struct
import bpy
import bmesh
from mathutils import Matrix, Vector

# 1. Limpar cena completamente
bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

# 2. Constantes geométricas e orientação geográfica real (rumo 41° NE)
RAIO_DISCO = 33.10
Z_PRACA = 0.36
Z_ADRO = 1.44
RUMO_RAD = math.radians(41.0)
VX, VY = math.sin(RUMO_RAD), math.cos(RUMO_RAD)   # +v -> Nordeste (frente da fachada)
UX, UY = math.cos(RUMO_RAD), -math.sin(RUMO_RAD)  # +u -> Sudeste
V_SHIFT = -4.2


def para_mundo(u: float, v: float, z: float = 0.0) -> Vector:
    vg = v + V_SHIFT
    return Vector((u * UX + vg * VX, u * UY + vg * VY, z))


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


MATS = {
    "branco": criar_material("Mat_Alvenaria_Branca", "#f1efe8", 0.84, 0.0),
    "branco_sombra": criar_material("Mat_Alvenaria_Friso_Claro", "#dedad0", 0.86, 0.0),
    "telha": criar_material("Mat_Telha_Ceramica", "#b25536", 0.80, 0.0),
    "telha_esc": criar_material("Mat_Telha_Cumeeira", "#954228", 0.84, 0.0),
    "pedra_escada": criar_material("Mat_Escadaria_Granito", "#8c8b86", 0.89, 0.0),
    "pedra_clara": criar_material("Mat_Adro_Pedra_Clara", "#b8b5ad", 0.87, 0.0),
    "praca_piso": criar_material("Mat_Praca_Pavimento", "#c5c1b8", 0.88, 0.0),
    "meio_fio": criar_material("Mat_MeioFio_Branco", "#eceae2", 0.86, 0.0),
    "grama": criar_material("Mat_Canteiro_Grama", "#5f8c42", 0.93, 0.0),
    "asfalto": criar_material("Mat_Avenida_Asfalto", "#474c52", 0.88, 0.0),
    "faixa": criar_material("Mat_Avenida_Sinalizacao", "#f0ece0", 0.78, 0.0),
    "borda_disco": criar_material("Mat_Terreno_Borda", "#d2ccc0", 0.88, 0.0),
    "vitral_escuro": criar_material("Mat_Vitral_Vidro_Azul", "#24354c", 0.20, 0.18),
    "vitral_ambar": criar_material("Mat_Vitral_Detalhe_Dourado", "#b88a3c", 0.26, 0.20),
    "portico_sombra": criar_material("Mat_Portico_Interior", "#1d1a19", 0.92, 0.0),
    "madeira_porta": criar_material("Mat_Porta_Madeira", "#4a3326", 0.76, 0.0),
    "metal_escuro": criar_material("Mat_Gradil_Terco_Metal", "#2c333f", 0.38, 0.32),
    "relogio_fundo": criar_material("Mat_Relogio_Mostrador", "#eae8e0", 0.72, 0.05),
    "abrigo_azul": criar_material("Mat_Parada_Onibus_Azul", "#2d608e", 0.45, 0.22),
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


def add_box_local(
    bm: bmesh.types.BMesh,
    u0: float, u1: float,
    v0: float, v1: float,
    z0: float, z1: float,
    chanfro: float = 0.0,
):
    if u1 < u0:
        u0, u1 = u1, u0
    if v1 < v0:
        v0, v1 = v1, v0
    if z1 < z0:
        z0, z1 = z1, z0
    du, dv, dz = u1 - u0, v1 - v0, z1 - z0
    if du < 1e-4 or dv < 1e-4 or dz < 1e-4:
        return
    c = min(chanfro, du * 0.25, dv * 0.25, dz * 0.25)
    bm_tmp = bmesh.new()
    bmesh.ops.create_cube(bm_tmp, size=1.0)
    bmesh.ops.scale(bm_tmp, vec=(du, dv, dz), verts=bm_tmp.verts)
    if c > 0.005:
        bmesh.ops.bevel(
            bm_tmp,
            geom=list(bm_tmp.edges),
            offset=c,
            segments=1,
            affect="EDGES",
            clamp_overlap=True,
        )
    uc, vc, zc = 0.5 * (u0 + u1), 0.5 * (v0 + v1), 0.5 * (z0 + z1)
    m_rot = Matrix((
        (UX, VX, 0.0, 0.0),
        (UY, VY, 0.0, 0.0),
        (0.0, 0.0, 1.0, 0.0),
        (0.0, 0.0, 0.0, 1.0),
    ))
    m_all = Matrix.Translation(para_mundo(uc, vc, zc)) @ m_rot
    bmesh.ops.transform(bm_tmp, matrix=m_all, verts=bm_tmp.verts)
    me_tmp = bpy.data.meshes.new("_tmp_box")
    bm_tmp.to_mesh(me_tmp)
    bm_tmp.free()
    bm.from_mesh(me_tmp)
    bpy.data.meshes.remove(me_tmp)


def add_prism_uv(bm: bmesh.types.BMesh, perfil_uz: list[tuple[float, float]], v0: float, v1: float):
    pts = garantir_ccw(perfil_uz)
    if len(pts) < 3 or abs(v1 - v0) < 1e-4:
        return
    if v1 < v0:
        v0, v1 = v1, v0
    vs0 = [bm.verts.new(para_mundo(u, v0, z)) for (u, z) in pts]
    vs1 = [bm.verts.new(para_mundo(u, v1, z)) for (u, z) in pts]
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


def add_prism_vz(bm: bmesh.types.BMesh, perfil_vz: list[tuple[float, float]], u0: float, u1: float):
    pts = garantir_ccw(perfil_vz)
    if len(pts) < 3 or abs(u1 - u0) < 1e-4:
        return
    if u1 < u0:
        u0, u1 = u1, u0
    vs0 = [bm.verts.new(para_mundo(u0, v, z)) for (v, z) in pts]
    vs1 = [bm.verts.new(para_mundo(u1, v, z)) for (v, z) in pts]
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


def add_janela_arco_u(
    bm_vit: bmesh.types.BMesh,
    bm_fr: bmesh.types.BMesh,
    u_face: float,
    s_norm: float,
    v_cen: float,
    z0: float,
    z1: float,
    larg: float,
    prof_m: float = 0.14,
    n_seg: int = 8,
    tem_caixilho: bool = True,
):
    """Cria vão em arco pleno (ou abatido) voltado para +/-u com moldura saliente, peitoril e vidro recuado."""
    r = larg * 0.5
    h_tot = z1 - z0
    ry = min(r, h_tot * 0.44)
    z_imp = z1 - ry
    u_in = u_face - s_norm * 0.02
    u_vidro = u_face + s_norm * 0.045
    u_caix = u_face + s_norm * 0.080
    u_mold = u_face + s_norm * prof_m
    u_peit = u_face + s_norm * (prof_m + 0.045)

    # 1. Pano de vidro em arco pleno (recuado dentro da moldura)
    pts_vid = [(v_cen - r, z0), (v_cen + r, z0)]
    for i in range(n_seg + 1):
        ang = math.pi * i / n_seg
        pts_vid.append((v_cen + r * math.cos(ang), z_imp + ry * math.sin(ang)))
    add_prism_vz(bm_vit, pts_vid, min(u_in, u_vidro), max(u_in, u_vidro))

    # 2. Moldura perimetral em alto-relevo (peitoril + ombreiras + arquivolta curva)
    esp_m = 0.11
    # Peitoril chanfrado
    add_box_local(
        bm_fr,
        min(u_in, u_peit), max(u_in, u_peit),
        v_cen - r - esp_m - 0.04, v_cen + r + esp_m + 0.04,
        z0 - 0.11, z0 + 0.02,
        chanfro=0.02,
    )
    # Ombreiras verticais
    if z_imp > z0 + 0.02:
        add_box_local(bm_fr, min(u_in, u_mold), max(u_in, u_mold), v_cen - r - esp_m, v_cen - r, z0, z_imp + 0.01)
        add_box_local(bm_fr, min(u_in, u_mold), max(u_in, u_mold), v_cen + r, v_cen + r + esp_m, z0, z_imp + 0.01)
    # Arquivolta em arco
    ro = r + esp_m
    ryo = ry + esp_m
    for i in range(n_seg):
        a0 = math.pi * i / n_seg
        a1 = math.pi * (i + 1) / n_seg
        quad = [
            (v_cen + r * math.cos(a0), z_imp + ry * math.sin(a0)),
            (v_cen + ro * math.cos(a0), z_imp + ryo * math.sin(a0)),
            (v_cen + ro * math.cos(a1), z_imp + ryo * math.sin(a1)),
            (v_cen + r * math.cos(a1), z_imp + ry * math.sin(a1)),
        ]
        add_prism_vz(bm_fr, quad, min(u_in, u_mold), max(u_in, u_mold))

    # 3. Caixilho sutil de vitral (imposta horizontal + montante central vertical)
    if tem_caixilho and h_tot >= 1.25:
        add_box_local(bm_fr, min(u_vidro, u_caix), max(u_vidro, u_caix), v_cen - r, v_cen + r, z_imp - 0.025, z_imp + 0.025)
        add_box_local(bm_fr, min(u_vidro, u_caix), max(u_vidro, u_caix), v_cen - 0.024, v_cen + 0.024, z0 + 0.01, z1 - 0.02)


def add_janela_arco_v(
    bm_vit: bmesh.types.BMesh,
    bm_fr: bmesh.types.BMesh,
    v_face: float,
    s_norm: float,
    u_cen: float,
    z0: float,
    z1: float,
    larg: float,
    prof_m: float = 0.14,
    n_seg: int = 8,
    tem_caixilho: bool = True,
):
    """Cria vão em arco pleno (ou abatido) voltado para +/-v com moldura saliente, peitoril e vidro recuado."""
    r = larg * 0.5
    h_tot = z1 - z0
    ry = min(r, h_tot * 0.44)
    z_imp = z1 - ry
    v_in = v_face - s_norm * 0.02
    v_vidro = v_face + s_norm * 0.045
    v_caix = v_face + s_norm * 0.080
    v_mold = v_face + s_norm * prof_m
    v_peit = v_face + s_norm * (prof_m + 0.045)

    # 1. Pano de vidro em arco pleno
    pts_vid = [(u_cen - r, z0), (u_cen + r, z0)]
    for i in range(n_seg + 1):
        ang = math.pi * i / n_seg
        pts_vid.append((u_cen + r * math.cos(ang), z_imp + ry * math.sin(ang)))
    add_prism_uv(bm_vit, pts_vid, min(v_in, v_vidro), max(v_in, v_vidro))

    # 2. Moldura perimetral em alto-relevo
    esp_m = 0.11
    add_box_local(
        bm_fr,
        u_cen - r - esp_m - 0.04, u_cen + r + esp_m + 0.04,
        min(v_in, v_peit), max(v_in, v_peit),
        z0 - 0.11, z0 + 0.02,
        chanfro=0.02,
    )
    if z_imp > z0 + 0.02:
        add_box_local(bm_fr, u_cen - r - esp_m, u_cen - r, min(v_in, v_mold), max(v_in, v_mold), z0, z_imp + 0.01)
        add_box_local(bm_fr, u_cen + r, u_cen + r + esp_m, min(v_in, v_mold), max(v_in, v_mold), z0, z_imp + 0.01)
    ro = r + esp_m
    ryo = ry + esp_m
    for i in range(n_seg):
        a0 = math.pi * i / n_seg
        a1 = math.pi * (i + 1) / n_seg
        quad = [
            (u_cen + r * math.cos(a0), z_imp + ry * math.sin(a0)),
            (u_cen + ro * math.cos(a0), z_imp + ryo * math.sin(a0)),
            (u_cen + ro * math.cos(a1), z_imp + ryo * math.sin(a1)),
            (u_cen + r * math.cos(a1), z_imp + ry * math.sin(a1)),
        ]
        add_prism_uv(bm_fr, quad, min(v_in, v_mold), max(v_in, v_mold))

    # 3. Caixilho sutil de vitral
    if tem_caixilho and h_tot >= 1.25:
        add_box_local(bm_fr, u_cen - r, u_cen + r, min(v_vidro, v_caix), max(v_vidro, v_caix), z_imp - 0.025, z_imp + 0.025)
        add_box_local(bm_fr, u_cen - 0.024, u_cen + 0.024, min(v_vidro, v_caix), max(v_vidro, v_caix), z0 + 0.01, z1 - 0.02)


def add_esfera_local(bm: bmesh.types.BMesh, u: float, v: float, z: float, raio: float, segs: int = 8):
    bm_tmp = bmesh.new()
    bmesh.ops.create_uvsphere(bm_tmp, u_segments=segs, v_segments=max(5, segs // 2 + 2), radius=raio)
    bmesh.ops.transform(bm_tmp, matrix=Matrix.Translation(para_mundo(u, v, z)), verts=bm_tmp.verts)
    me_tmp = bpy.data.meshes.new("_tmp_sph")
    bm_tmp.to_mesh(me_tmp)
    bm_tmp.free()
    bm.from_mesh(me_tmp)
    bpy.data.meshes.remove(me_tmp)


def clip_retangulo_disco(
    u_min: float, u_max: float,
    v_min: float, v_max: float,
    r_clip: float,
) -> list[tuple[float, float]]:
    """Intersecção exata de um retângulo alinhado aos eixos (u, vg) com o disco u² + vg² <= r_clip²."""
    # Recorta o polígono regular de 64 lados do disco contra os 4 semiplanos do retângulo (Sutherland-Hodgman exato!)
    poly = [
        (r_clip * math.cos(2 * math.pi * i / 64), r_clip * math.sin(2 * math.pi * i / 64))
        for i in range(64)
    ]

    def clip_edge(pts, inside_fn, intersect_fn):
        if not pts:
            return []
        out = []
        prev = pts[-1]
        prev_in = inside_fn(prev)
        for cur in pts:
            cur_in = inside_fn(cur)
            if cur_in:
                if not prev_in:
                    out.append(intersect_fn(prev, cur))
                out.append(cur)
            elif prev_in:
                out.append(intersect_fn(prev, cur))
            prev, prev_in = cur, cur_in
        return out

    poly = clip_edge(poly, lambda p: p[0] >= u_min, lambda a, b: (u_min, a[1] + (b[1] - a[1]) * (u_min - a[0]) / (b[0] - a[0])))
    poly = clip_edge(poly, lambda p: p[0] <= u_max, lambda a, b: (u_max, a[1] + (b[1] - a[1]) * (u_max - a[0]) / (b[0] - a[0])))
    poly = clip_edge(poly, lambda p: p[1] >= v_min, lambda a, b: (a[0] + (b[0] - a[0]) * (v_min - a[1]) / (b[1] - a[1]), v_min))
    poly = clip_edge(poly, lambda p: p[1] <= v_max, lambda a, b: (a[0] + (b[0] - a[0]) * (v_max - a[1]) / (b[1] - a[1]), v_max))
    return garantir_ccw(poly)


def add_faixa_disco(
    bm: bmesh.types.BMesh,
    v_glob_0: float, v_glob_1: float,
    u_min: float, u_max: float,
    z0: float, z1: float,
    r_clip: float = RAIO_DISCO - 0.18,
):
    pts_uv = clip_retangulo_disco(u_min, u_max, v_glob_0, v_glob_1, r_clip)
    if len(pts_uv) < 3:
        return
    vs0 = [bm.verts.new(Vector((u * UX + vg * VX, u * UY + vg * VY, z0))) for (u, vg) in pts_uv]
    vs1 = [bm.verts.new(Vector((u * UX + vg * VX, u * UY + vg * VY, z1))) for (u, vg) in pts_uv]
    n = len(pts_uv)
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


# ==============================================================================
# 3. TERRENO EM DISCO CIRCULAR CHANFRADO + PRAÇA + AV. 13 DE MAIO (CORTE EXATO)
# ==============================================================================

def construir_terreno():
    bm_borda = obter_bm("Terreno_Disco_Base", "borda_disco")
    n_disc = 72
    r_bot = RAIO_DISCO
    r_top = RAIO_DISCO - 0.14
    v_bot, v_top = [], []
    for i in range(n_disc):
        a = (2.0 * math.pi * i) / n_disc
        ca, sa = math.cos(a), math.sin(a)
        v_bot.append(bm_borda.verts.new((r_bot * ca, r_bot * sa, 0.0)))
        v_top.append(bm_borda.verts.new((r_top * ca, r_top * sa, Z_PRACA - 0.04)))
    bm_borda.faces.new(list(reversed(v_bot)))
    bm_borda.faces.new(v_top)
    for i in range(n_disc):
        j = (i + 1) % n_disc
        bm_borda.faces.new([v_bot[i], v_bot[j], v_top[j], v_top[i]])

    bm_praca = obter_bm("Praca_Pavimento_Principal", "praca_piso")
    vp0, vp1 = [], []
    for i in range(n_disc):
        a = (2.0 * math.pi * i) / n_disc
        ca, sa = math.cos(a), math.sin(a)
        vp0.append(bm_praca.verts.new(((r_top - 0.04) * ca, (r_top - 0.04) * sa, Z_PRACA - 0.05)))
        vp1.append(bm_praca.verts.new(((r_top - 0.04) * ca, (r_top - 0.04) * sa, Z_PRACA)))
    bm_praca.faces.new(vp1)
    for i in range(n_disc):
        j = (i + 1) % n_disc
        bm_praca.faces.new([vp0[i], vp0[j], vp1[j], vp1[i]])

    bm_grama = obter_bm("Praca_Canteiros_Verdes", "grama")
    bm_mf = obter_bm("Praca_MeiosFios_Brancos", "meio_fio")

    canteiros = [
        (-34.0, -12.6, -20.5, 19.6),  # Praça arborizada NW
        (12.6, 34.0, -20.5, 19.6),    # Praça arborizada SE
        (-34.0, 34.0, -34.0, -22.8),  # Fundo verde SW
    ]
    for (u0, u1, vg0, vg1) in canteiros:
        add_faixa_disco(bm_mf, vg0 - 0.22, vg1 + 0.22, u0 - 0.22, u1 + 0.22, Z_PRACA - 0.02, Z_PRACA + 0.11, RAIO_DISCO - 0.26)
        add_faixa_disco(bm_grama, vg0, vg1, u0, u1, Z_PRACA + 0.02, Z_PRACA + 0.15, RAIO_DISCO - 0.36)

    # Canteiros frontais simétricos flanqueando o estacionamento frontal (ref-1.jpg!)
    for sinal in (-1, 1):
        u_a, u_b = (10.4, 21.8) if sinal > 0 else (-21.8, -10.4)
        add_faixa_disco(bm_mf, 13.6, 19.8, u_a, u_b, Z_PRACA - 0.02, Z_PRACA + 0.12, RAIO_DISCO - 0.28)
        add_faixa_disco(bm_grama, 13.85, 19.55, u_a + 0.25, u_b - 0.25, Z_PRACA + 0.02, Z_PRACA + 0.16, RAIO_DISCO - 0.38)

    # Avenida 13 de Maio (bordas perfeitamente retas recortadas pelo disco!)
    bm_asf = obter_bm("Avenida_13_de_Maio_Asfalto", "asfalto")
    bm_fx = obter_bm("Avenida_13_de_Maio_Faixas", "faixa")
    add_faixa_disco(bm_mf, 21.8, 22.25, -34.0, 34.0, Z_PRACA - 0.02, Z_PRACA + 0.11, RAIO_DISCO - 0.22)
    add_faixa_disco(bm_asf, 22.25, 30.85, -34.0, 34.0, Z_PRACA - 0.04, Z_PRACA + 0.03, RAIO_DISCO - 0.20)
    add_faixa_disco(bm_mf, 30.85, 33.10, -34.0, 34.0, Z_PRACA - 0.02, Z_PRACA + 0.10, RAIO_DISCO - 0.20)

    # Faixas tracejadas de rolamento (linha divisória central em vg = 26.55) e faixa de pedestres
    for u_f in range(-18, 19, 4):
        if math.hypot(u_f, 26.55) < RAIO_DISCO - 2.2:
            add_box_local(bm_fx, u_f - 0.9, u_f + 0.9, 26.45 - V_SHIFT, 26.65 - V_SHIFT, Z_PRACA + 0.03, Z_PRACA + 0.06)
    for k in range(-3, 4):
        u_p = k * 0.85
        add_box_local(bm_fx, u_p - 0.24, u_p + 0.24, 22.8 - V_SHIFT, 25.5 - V_SHIFT, Z_PRACA + 0.03, Z_PRACA + 0.06)
        add_box_local(bm_fx, u_p - 0.24, u_p + 0.24, 27.5 - V_SHIFT, 30.2 - V_SHIFT, Z_PRACA + 0.03, Z_PRACA + 0.06)

    # Abrigo de parada de ônibus ("Santuário de Nossa Senhora de Fátima", node/990222735)
    bm_abr = obter_bm("Parada_Onibus_Abrigo", "abrigo_azul")
    bm_met = obter_bm("Gradis_e_Postes_Base", "metal_escuro")
    v_par = 21.0 - V_SHIFT
    add_box_local(bm_abr, 6.0, 10.0, v_par - 0.65, v_par + 0.65, Z_PRACA + 2.05, Z_PRACA + 2.22, chanfro=0.04)
    add_box_local(bm_abr, 6.1, 9.9, v_par - 0.55, v_par - 0.42, Z_PRACA + 0.55, Z_PRACA + 1.95)
    for up in (6.3, 9.7):
        add_box_local(bm_met, up - 0.06, up + 0.06, v_par - 0.50, v_par - 0.38, Z_PRACA, Z_PRACA + 2.08)

    # Embasamento do adro
    bm_adro = obter_bm("Adro_Embasamento_Pedra", "pedra_clara")
    add_box_local(bm_adro, -8.8, 8.8, -16.8, 11.4, Z_PRACA - 0.02, Z_ADRO, chanfro=0.06)
    add_box_local(bm_adro, -13.4, 13.4, -12.0, -2.8, Z_PRACA - 0.02, Z_ADRO, chanfro=0.06)

    # Ampla escadaria frontal de granito cinza (6 degraus largos como em ref-1.jpg!)
    bm_esc = obter_bm("Escadaria_Frontal_Granito", "pedra_escada")
    n_degraus = 6
    dz_d = (Z_ADRO - Z_PRACA) / n_degraus
    v_topo = 11.4
    prof_deg = 0.54
    for i in range(n_degraus):
        z_top = Z_ADRO - i * dz_d
        v_fr = v_topo + (i + 1) * prof_deg
        v_tr = v_topo + i * prof_deg - 0.08
        larg = 8.5 + i * 0.15
        add_box_local(bm_esc, -larg, larg, v_tr, v_fr, Z_PRACA - 0.02, z_top, chanfro=0.03)

    # Rampas laterais de acessibilidade e gradis metálicos
    for sinal in (-1, 1):
        u_in = sinal * 7.9
        u_out = sinal * 9.8
        perfil_rampa = [(10.6, Z_PRACA), (14.6, Z_PRACA), (14.6, Z_PRACA + 0.14), (10.6, Z_ADRO)]
        add_prism_vz(bm_esc, perfil_rampa, min(u_in, u_out), max(u_in, u_out))
        u_gr = sinal * 9.6
        add_box_local(bm_met, u_gr - 0.05, u_gr + 0.05, 10.6, 14.4, Z_ADRO + 0.55, Z_ADRO + 0.64)
        for v_p in (10.7, 11.9, 13.1, 14.3):
            z_b = Z_ADRO - (v_p - 10.6) / 3.9 * (Z_ADRO - Z_PRACA)
            add_box_local(bm_met, u_gr - 0.04, u_gr + 0.04, v_p - 0.04, v_p + 0.04, z_b, Z_ADRO + 0.62)


# ==============================================================================
# 4. FACHADA PARABÓLICA ICÔNICA + TORRE COM TERÇO E CRUZ (ref-1, ref-2, ref-3)
# ==============================================================================

def parabola_z(u: float, u_base: float, z_base: float, z_pico: float) -> float:
    t = u / u_base
    return z_pico - (z_pico - z_base) * (t * t)


def construir_fachada_parabolica():
    bm_br = obter_bm("Fachada_Parabolica_Branca", "branco")
    bm_fr = obter_bm("Fachada_Molduras_Sombra", "branco_sombra")
    bm_vit = obter_bm("Fachada_Vitrais_Base", "vitral_escuro")
    bm_amb = obter_bm("Fachada_Vitrais_Detalhes", "vitral_ambar")
    bm_int = obter_bm("Portico_Recesso_Sombra", "portico_sombra")
    bm_mad = obter_bm("Portico_Portas_Madeira", "madeira_porta")
    bm_met = obter_bm("Torre_Terco_e_Grades", "metal_escuro")

    v_nartex = 9.40    # parede de fundo do pórtico (recesso visível mesmo em vistas 3/4!)
    v_wall = 10.05     # plano dos vitrais (próximo aos pilares esguios para brilhar em 3/4!)
    v_arco_f = 11.15   # borda avançada da casca parabólica
    v_arco_b = 8.40    # engaste contínuo da casca parabólica na nave (sem buracos!)

    # 4.1 Recesso profundo e escuro do pórtico térreo (z = Z_ADRO .. 4.95) + 4 portas duplas de madeira
    add_box_local(bm_int, -6.2, 6.2, v_nartex - 0.15, v_nartex + 0.18, Z_ADRO, 5.15)
    # Teto escuro da galeria do pórtico
    add_box_local(bm_int, -6.1, 6.1, v_nartex, 10.90, 4.78, 4.96)
    # 4 portas duplas profundas de madeira escura no fundo do pórtico
    for uc in (-3.38, -1.08, 1.08, 3.38):
        add_box_local(bm_mad, uc - 0.78, uc + 0.78, v_nartex + 0.16, v_nartex + 0.34, Z_ADRO, 4.45, chanfro=0.03)
        add_box_local(bm_met, uc - 0.03, uc + 0.03, v_nartex + 0.33, v_nartex + 0.38, Z_ADRO, 4.45)

    # 4.2 Pilares estruturais brancos esguios do pórtico e fachada (alinhados com ref-1.jpg!)
    # - 2 pilares verticais principais (u = ±2.18) que sobem desde o chão até o ápice do vitral e sustentam a torre
    for s in (-1, 1):
        add_box_local(bm_br, s * 2.18 - 0.28, s * 2.18 + 0.28, 10.22, 10.98, Z_ADRO, 16.05, chanfro=0.04)
    # - 1 pilar central fino no pórtico e faixa de vitral inferior (u = 0, de Z_ADRO até z=7.45)
    add_box_local(bm_br, -0.18, 0.18, 10.28, 10.92, Z_ADRO, 7.45, chanfro=0.03)
    # - 2 pilares externos do pórtico (u = ±4.55)
    for s in (-1, 1):
        add_box_local(bm_br, s * 4.55 - 0.22, s * 4.55 + 0.22, 10.28, 10.92, Z_ADRO, 9.25, chanfro=0.03)
    # - 2 vigas horizontais brancas do pórtico (em z = 4.95 e z = 7.35)
    add_box_local(bm_br, -6.35, 6.35, 10.08, 11.00, 4.78, 5.18, chanfro=0.04)
    add_box_local(bm_br, -5.85, 5.85, 10.08, 11.04, 7.12, 7.56, chanfro=0.04)

    # Grades metálicas laterais nos vãos extremos externos do pórtico (ref-1.jpg)
    for s in (-1, 1):
        add_box_local(bm_met, s * 5.38 - 0.56, s * 5.38 + 0.56, 10.42, 10.52, Z_ADRO, 4.78)

    # 4.3 GRANDE ARCO PARABÓLICO EXTERNO (casca branca contínua ligada solidamente à nave!)
    n_arc = 28
    u_ext_base, z_ext_pico = 7.30, 16.55
    u_int_base, z_int_pico = 6.38, 15.62
    for i in range(n_arc):
        t0 = -1.0 + 2.0 * i / n_arc
        t1 = -1.0 + 2.0 * (i + 1) / n_arc
        ue0, ue1 = t0 * u_ext_base, t1 * u_ext_base
        ui0, ui1 = t0 * u_int_base, t1 * u_int_base
        ze0 = parabola_z(ue0, u_ext_base, Z_ADRO, z_ext_pico)
        ze1 = parabola_z(ue1, u_ext_base, Z_ADRO, z_ext_pico)
        zi0 = parabola_z(ui0, u_int_base, Z_ADRO, z_int_pico)
        zi1 = parabola_z(ui1, u_int_base, Z_ADRO, z_int_pico)
        add_prism_uv(bm_br, [(ue0, ze0), (ue1, ze1), (ui1, zi1), (ui0, zi0)], v_arco_b, v_arco_f)

    # Parede de fechamento branco atrás do arco parabólico entre a nave (v=8.40) e os vitrais (v=9.80)
    pts_timpano_traseiro = []
    for i in range(17):
        t = -1.0 + 2.0 * i / 16.0
        uu = t * u_int_base
        zz = parabola_z(uu, u_int_base, Z_ADRO, z_int_pico)
        pts_timpano_traseiro.append((uu, max(5.15, zz)))
    pts_timpano_traseiro.append((u_int_base * 0.9, 5.15))
    pts_timpano_traseiro.append((-u_int_base * 0.9, 5.15))
    add_prism_uv(bm_br, pts_timpano_traseiro, 8.40, v_wall - 0.25)

    # 4.4 SEGUNDO ARCO PARABÓLICO INTERNO (subdivide os vitrais laterais, bem marcado!)
    n_sub = 12
    for s in (-1, 1):
        for i in range(n_sub):
            a0 = i / n_sub
            a1 = (i + 1) / n_sub
            u_a = s * (5.95 - 3.80 * a0)
            u_b = s * (5.95 - 3.80 * a1)
            z_a = Z_ADRO + (12.80 - Z_ADRO) * (1.0 - (1.0 - a0) ** 1.85)
            z_b = Z_ADRO + (12.80 - Z_ADRO) * (1.0 - (1.0 - a1) ** 1.85)
            esp = 0.46
            quad_sub = [
                (u_a, z_a + esp * 0.5),
                (u_b, z_b + esp * 0.5),
                (u_b, z_b - esp * 0.5),
                (u_a, z_a - esp * 0.5),
            ]
            add_prism_uv(bm_br, quad_sub, v_wall + 0.08, v_arco_f - 0.14)

    # 4.5 VITRAIS DA FACHADA
    # Tímpano branco acima do semicírculo do vitral central até a base da torre
    n_semi = 14
    r_vit = 1.84
    z_cen = 13.40
    for i in range(n_semi):
        ang0 = math.pi * i / n_semi
        ang1 = math.pi * (i + 1) / n_semi
        u0, z0 = r_vit * math.cos(ang0), z_cen + r_vit * math.sin(ang0)
        u1, z1 = r_vit * math.cos(ang1), z_cen + r_vit * math.sin(ang1)
        add_prism_uv(bm_br, [(u0, z0), (u1, z1), (u1, 16.05), (u0, 16.05)], v_wall - 0.15, v_arco_f - 0.14)

    # Base de vidro azul-escuro do grande vitral central
    pts_vit_central = [(-r_vit, 7.55), (r_vit, 7.55)]
    for i in range(n_semi + 1):
        ang = math.pi * i / n_semi
        pts_vit_central.append((r_vit * math.cos(ang), z_cen + r_vit * math.sin(ang)))
    add_prism_uv(bm_vit, pts_vit_central, v_wall - 0.22, v_wall + 0.06)

    # Faixa horizontal de 4 vitrais sobre o pórtico (em v_wall, logo atrás dos pilares!)
    add_box_local(bm_vit, -5.8, 5.8, v_wall - 0.20, v_wall + 0.06, 5.18, 7.15)

    # Painéis laterais parabólicos de vitral (bem visíveis entre os dois arcos parabólicos!)
    for s in (-1, 1):
        pts_lat = [(s * 2.16, 7.52)]
        for i in range(12):
            t = i / 11.0
            uu = 5.65 - t * (5.65 - 2.16)
            zz = parabola_z(uu, u_int_base, Z_ADRO, z_int_pico) - 0.04
            pts_lat.append((s * uu, max(7.52, zz)))
        add_prism_uv(bm_vit, pts_lat, v_wall - 0.18, v_wall + 0.10)
        for z_tr in (9.1, 10.9, 12.8):
            u_max_tr = u_int_base * math.sqrt(max(0.0, (z_int_pico - z_tr) / (z_int_pico - Z_ADRO)))
            if u_max_tr > 2.4:
                add_box_local(bm_fr, min(s * 2.2, s * u_max_tr), max(s * 2.2, s * u_max_tr), v_wall + 0.06, v_wall + 0.16, z_tr - 0.05, z_tr + 0.05)
        add_box_local(bm_amb, min(s * 3.1, s * 3.6), max(s * 3.1, s * 3.6), v_wall + 0.08, v_wall + 0.13, 8.2, 10.4)

    # 4.6 ABAS LATERAIS CÔNCAVAS ("OMBROS/ASAS" DA FACHADA, curva limpa e integrada como ref-1.jpg e ref-3.jpg!)
    for s in (-1, 1):
        # Curva quadrática côncava do encontro no grande arco parabólico (u=±5.35, z=11.45) até a ponta externa (u=±8.85, z=9.05)
        n_aba = 10
        p0 = (5.35, 11.45)
        p_ctrl = (6.85, 9.55)  # ponto de controle abaixo da reta -> curva côncava elegante!
        p1 = (8.85, 9.05)
        curva_topo = []
        for i in range(n_aba + 1):
            t = i / n_aba
            om = 1.0 - t
            uu = om * om * p0[0] + 2.0 * om * t * p_ctrl[0] + t * t * p1[0]
            zz = om * om * p0[1] + 2.0 * om * t * p_ctrl[1] + t * t * p1[1]
            curva_topo.append((s * uu, zz))

        # Corpo branco da aba integrado à nave (v = 8.40 .. 9.48), sem telhadinho desconectado
        pts_aba = [(s * 6.30, Z_ADRO), (s * 8.10, Z_ADRO)]
        pts_aba.extend(reversed(curva_topo))
        add_prism_uv(bm_br, pts_aba, 8.40, 9.48)

        # Arremate/pingadeira fina em branco sombreado acompanhando exatamente a curva côncava (ref-1.jpg)
        esp_ar = 0.13
        for i in range(n_aba):
            u_a, z_a = curva_topo[i]
            u_b, z_b = curva_topo[i + 1]
            # Pequeno prolongamento suave na ponta externa
            if i == n_aba - 1:
                u_b = u_b + s * 0.10
                z_b = z_b + 0.03
            quad_ar = [
                (u_a, z_a - 0.02),
                (u_b, z_b - 0.02),
                (u_b, z_b + esp_ar),
                (u_a, z_a + esp_ar),
            ]
            add_prism_uv(bm_fr, quad_ar, 8.34, 9.56)

    # ==========================================================================
    # 4.7 TORRE CENTRAL BRANCA ESCALONADA (TOTALMENTE ENGASTADA NA NAVE!)
    # ==========================================================================
    v_t0, v_t1 = 7.15, 11.15  # profundidade 4.0 m
    # Base engastada da torre descendo de z=16.0 até z=10.50 (entra solidamente no telhado/nave sem buracos!)
    add_box_local(bm_br, -2.38, 2.38, v_t0, 9.55, 10.20, 16.05)

    # Corpo principal + coroamento escalonado da torre (idêntico a ref-1.jpg e ref-3.jpg!)
    perfil_torre = [
        (-2.38, 15.20),
        (2.38, 15.20),
        (2.38, 20.95),
        (1.50, 22.15),
        (1.30, 22.18),
        (0.42, 24.30),
        (-0.42, 24.30),
        (-1.30, 22.18),
        (-1.50, 22.15),
        (-2.38, 20.95),
    ]
    add_prism_uv(bm_br, perfil_torre, v_t0, v_t1)

    # Friso horizontal sutil na cintura da torre
    add_box_local(bm_fr, -2.44, 2.44, v_t0 - 0.04, v_t1 + 0.04, 15.85, 16.05)

    # 2 janelas verticais esguias em ARCO PLENO nas laterais NW e SE da torre (visíveis iluminadas em ref-2.jpg!)
    for s in (-1, 1):
        u_face = s * 2.38
        for v_j in (8.35, 9.85):
            add_janela_arco_u(bm_vit, bm_fr, u_face, s, v_j, 16.55, 19.85, larg=0.72, prof_m=0.14, n_seg=8, tem_caixilho=True)

    # Janela esguia em ARCO PLENO na face traseira da torre (coerente com as laterais!)
    add_janela_arco_v(bm_vit, bm_fr, v_t0, -1, 0.0, 16.85, 19.65, larg=0.90, prof_m=0.14, n_seg=8, tem_caixilho=True)

    # Relógio quadrado no frontão superior da torre
    bm_rel = obter_bm("Torre_Relogio_Mostrador", "relogio_fundo")
    add_box_local(bm_fr, -0.52, 0.52, v_t1 - 0.02, v_t1 + 0.10, 22.35, 23.35)
    add_box_local(bm_rel, -0.43, 0.43, v_t1 + 0.06, v_t1 + 0.13, 22.44, 23.26)
    add_box_local(bm_met, -0.04, 0.04, v_t1 + 0.12, v_t1 + 0.17, 22.84, 23.16)
    add_box_local(bm_met, -0.03, 0.28, v_t1 + 0.12, v_t1 + 0.17, 22.81, 22.88)

    # O ICÔNICO TERÇO MONUMENTAL EM V NA FACE FRONTAL DA TORRE
    v_terco = v_t1 + 0.08
    n_contas_lado = 13
    for s in (-1, 1):
        for i in range(n_contas_lado):
            t = i / (n_contas_lado - 1)
            uc = s * (1.18 * (1.0 - t))
            zc = 22.05 - t * (22.05 - 18.05)
            raio_c = 0.11 if (i % 5 == 0) else 0.075
            add_esfera_local(bm_met, uc, v_terco, zc, raio_c, segs=7)
    for i in range(1, 6):
        t = i / 6.0
        uc = -1.18 + t * 2.36
        zc = 22.05 - 0.22 * math.sin(t * math.pi)
        add_esfera_local(bm_met, uc, v_terco, zc, 0.070, segs=6)
    add_box_local(bm_met, -0.15, 0.15, v_terco - 0.05, v_terco + 0.08, 17.65, 17.98, chanfro=0.03)
    for zc in (17.35, 17.08, 16.82):
        add_esfera_local(bm_met, 0.0, v_terco, zc, 0.078, segs=6)
    add_box_local(bm_met, -0.06, 0.06, v_terco - 0.04, v_terco + 0.08, 16.05, 16.62)
    add_box_local(bm_met, -0.24, 0.24, v_terco - 0.04, v_terco + 0.08, 16.36, 16.48)

    # GRANDE CRUZ BRANCA COROANDO A TORRE
    v_cruz = 0.5 * (v_t0 + v_t1) + 0.85
    add_box_local(bm_br, -0.20, 0.20, v_cruz - 0.20, v_cruz + 0.20, 24.15, 27.35, chanfro=0.03)
    add_box_local(bm_br, -1.08, 1.08, v_cruz - 0.19, v_cruz + 0.19, 26.05, 26.43, chanfro=0.03)


# ==============================================================================
# 5. NAVE PRINCIPAL, TRANSEPTO EM CRUZ LATINA, TELHADOS CERÂMICOS E SACRISTIA
# ==============================================================================

def construir_nave_e_transepto():
    bm_br = obter_bm("Nave_e_Transepto_Alvenaria", "branco")
    bm_fr = obter_bm("Nave_Pilastras_e_Beirais", "branco_sombra")
    bm_tel = obter_bm("Telhados_Ceramica_Principal", "telha")
    bm_cum = obter_bm("Telhados_Cumeeiras_Ceramica", "telha_esc")
    bm_vit = obter_bm("Nave_Janelas_Vitrais", "vitral_escuro")
    bm_mad = obter_bm("Transepto_Portas_Laterais", "madeira_porta")

    # 5.1 Corpo da Nave Central (termina em v = 8.45 para deixar o pórtico livre e profundo!)
    add_box_local(bm_br, -5.6, 5.6, -16.2, 8.45, Z_ADRO, 9.05, chanfro=0.06)
    perfil_empena = [(-5.6, 9.0), (5.6, 9.0), (0.0, 12.65)]
    add_prism_uv(bm_br, perfil_empena, -16.2, 8.45)

    for s in (-1, 1):
        pts_agua = [(0.0, 12.88), (s * 6.25, 8.80), (s * 6.25, 8.54), (0.0, 12.60)]
        add_prism_uv(bm_tel, pts_agua, -16.65, 8.65)
    add_box_local(bm_cum, -0.24, 0.24, -16.70, 8.68, 12.78, 13.05, chanfro=0.05)

    # 5.2 Alas laterais baixas da Nave
    for s in (-1, 1):
        u_in, u_out = (5.5, 8.0) if s > 0 else (-8.0, -5.5)
        add_box_local(bm_br, u_in, u_out, -3.5, 8.45, Z_ADRO, 6.15, chanfro=0.05)
        pts_ala_tel = [(s * 5.5, 7.65), (s * 8.45, 5.95), (s * 8.45, 5.72), (s * 5.5, 7.42)]
        add_prism_uv(bm_tel, pts_ala_tel, -3.6, 8.50)
        for v_p in (-2.0, 0.5, 3.0, 5.5, 8.0):
            add_box_local(bm_fr, s * 8.0 - 0.12, s * 8.0 + 0.12, v_p - 0.22, v_p + 0.22, Z_ADRO, 6.05)
        for v_j in (-0.75, 1.75, 4.25, 6.75):
            add_janela_arco_u(bm_vit, bm_fr, s * 8.0, s, v_j, 3.05, 5.25, larg=1.06, prof_m=0.14, n_seg=8, tem_caixilho=True)
            add_janela_arco_u(bm_vit, bm_fr, s * 5.6, s, v_j, 7.82, 8.75, larg=0.96, prof_m=0.11, n_seg=6, tem_caixilho=False)

    # 5.3 TRANSEPTO SIMÉTRICO EM CRUZ LATINA
    add_box_local(bm_br, -12.6, 12.6, -11.6, -3.2, Z_ADRO, 9.00, chanfro=0.06)
    perfil_tr = [(-11.6, 8.95), (-3.2, 8.95), (-7.4, 12.45)]
    add_prism_vz(bm_br, perfil_tr, -12.6, 12.6)

    for sv in (-1, 1):
        v_beiral = -7.4 + sv * 4.75
        pts_tel_tr = [(-7.4, 12.72), (v_beiral, 8.75), (v_beiral, 8.50), (-7.4, 12.45)]
        add_prism_vz(bm_tel, pts_tel_tr, -13.10, 13.10)
    add_box_local(bm_cum, -13.12, 13.12, -7.62, -7.18, 12.62, 12.88, chanfro=0.05)

    for s in (-1, 1):
        u_f = s * 12.6
        for v_p in (-11.35, -9.15, -5.65, -3.45):
            add_box_local(bm_fr, u_f - 0.16, u_f + 0.16, v_p - 0.22, v_p + 0.22, Z_ADRO, 9.05)
        add_box_local(bm_mad, u_f - 0.12, u_f + 0.12, -8.55, -6.25, Z_ADRO, 4.35)
        add_box_local(bm_br, min(u_f, u_f + s * 1.1), max(u_f, u_f + s * 1.1), -9.0, -5.8, 4.45, 4.82, chanfro=0.04)
        for v_j, z_top, larg_j in ((-9.85, 8.35, 0.96), (-7.40, 9.85, 1.08), (-4.95, 8.35, 0.96)):
            add_janela_arco_u(bm_vit, bm_fr, u_f, s, v_j, 5.35, z_top, larg=larg_j, prof_m=0.15, n_seg=8, tem_caixilho=True)
        for idx in range(4):
            z_d = Z_ADRO - idx * ((Z_ADRO - Z_PRACA) / 4.0)
            u_d0 = u_f + s * (0.4 + idx * 0.42)
            u_d1 = u_f + s * (0.9 + idx * 0.42)
            add_box_local(obter_bm("Escadaria_Frontal_Granito", "pedra_escada"), min(u_d0, u_d1), max(u_d0, u_d1), -9.2, -5.6, Z_PRACA - 0.02, z_d)

    # 5.4 Capela-mor e Sacristia posterior (janelas em arco pleno com moldura e profundidade!)
    for u_j in (-2.4, 0.0, 2.4):
        add_janela_arco_v(bm_vit, bm_fr, -16.2, -1, u_j, 5.25, 8.55, larg=1.00, prof_m=0.15, n_seg=8, tem_caixilho=True)
    add_box_local(bm_br, -8.8, 8.8, -20.6, -15.6, Z_PRACA, 4.85, chanfro=0.06)
    add_box_local(bm_fr, -8.92, 8.92, -20.72, -15.52, 4.72, 5.05, chanfro=0.04)
    pts_sac_tel = [(-15.7, 5.75), (-20.9, 4.90), (-20.9, 4.68), (-15.7, 5.52)]
    add_prism_vz(bm_tel, pts_sac_tel, -9.05, 9.05)
    for u_s in (-6.8, -4.4, -2.0, 0.4, 2.8, 5.2, 7.2):
        add_janela_arco_v(bm_vit, bm_fr, -20.6, -1, u_s, 2.25, 3.95, larg=1.04, prof_m=0.13, n_seg=8, tem_caixilho=True)
    for s in (-1, 1):
        for v_s in (-19.2, -17.0):
            add_janela_arco_u(bm_vit, bm_fr, s * 8.8, s, v_s, 2.25, 3.95, larg=1.04, prof_m=0.13, n_seg=8, tem_caixilho=True)

    # 5.5 Volume vertical branco posterior refinado (caixa d'água/escada lateral visível em ref-1.jpg)
    # Corpo inferior estrutural com pilastras de canto
    add_box_local(bm_br, -8.70, -5.90, -14.70, -11.50, Z_ADRO, 11.45, chanfro=0.05)
    for uc in (-8.70, -5.90):
        for vc in (-14.70, -11.50):
            add_box_local(bm_fr, uc - 0.12, uc + 0.12, vc - 0.12, vc + 0.12, Z_ADRO, 11.50, chanfro=0.02)
    # Pequenas aberturas de ventilação na escada/torre técnica (z = 9.2 .. 10.6)
    add_box_local(bm_vit, -8.76, -8.64, -13.45, -12.75, 9.25, 10.65)
    add_box_local(bm_vit, -7.65, -6.95, -14.76, -14.64, 9.25, 10.65)
    # Reservatório superior ligeiramente ressaltado + frisos + platibanda perimetral recortada + tampa técnica
    add_box_local(bm_fr, -8.86, -5.74, -14.86, -11.34, 11.32, 11.56, chanfro=0.03)
    add_box_local(bm_br, -8.82, -5.78, -14.82, -11.38, 11.52, 14.32, chanfro=0.05)
    add_box_local(bm_fr, -8.88, -5.72, -14.88, -11.32, 12.82, 12.98, chanfro=0.02)
    add_box_local(bm_fr, -8.90, -5.70, -14.90, -11.30, 14.18, 14.42, chanfro=0.03)
    # Platibanda superior formando coroamento arquitetônico + tampa de inspeção central
    add_box_local(bm_br, -8.82, -8.56, -14.82, -11.38, 14.32, 14.72, chanfro=0.03)
    add_box_local(bm_br, -6.04, -5.78, -14.82, -11.38, 14.32, 14.72, chanfro=0.03)
    add_box_local(bm_br, -8.82, -5.78, -14.82, -14.56, 14.32, 14.72, chanfro=0.03)
    add_box_local(bm_br, -8.82, -5.78, -11.64, -11.38, 14.32, 14.62, chanfro=0.03)
    add_box_local(bm_fr, -7.85, -6.75, -13.65, -12.55, 14.32, 14.58, chanfro=0.03)


# ==============================================================================
# 6. EXECUTAR E EXPORTAR GLB
# ==============================================================================

construir_terreno()
construir_fachada_parabolica()
construir_nave_e_transepto()

def aplicar_uvs_metros(bm: bmesh.types.BMesh, modo: str):
    """Atribui UVs em metros alinhados ao eixo do edifício (modo='telhado' ou 'planar')."""
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        nu = n.x * UX + n.y * UY
        nv = n.x * VX + n.y * VY
        nz = n.z
        if modo == "telhado":
            if abs(nu) >= abs(nv):
                # Águas laterais (nave e alas): fiadas paralelas a v, caimento no plano (u, z)
                L = max(1e-5, math.hypot(nu, nz))
                if nu >= 0.0:
                    tu, tz = nz / L, -nu / L
                else:
                    tu, tz = -nz / L, nu / L
                for loop in face.loops:
                    co = loop.vert.co
                    u_loc = co.x * UX + co.y * UY
                    v_loc = (co.x * VX + co.y * VY) - V_SHIFT
                    loop[uv_layer].uv = (v_loc, u_loc * tu + co.z * tz)
            else:
                # Águas do transepto e sacristia: fiadas paralelas a u, caimento no plano (v, z)
                L = max(1e-5, math.hypot(nv, nz))
                if nv >= 0.0:
                    tv, tz = nz / L, -nv / L
                else:
                    tv, tz = -nz / L, nv / L
                for loop in face.loops:
                    co = loop.vert.co
                    u_loc = co.x * UX + co.y * UY
                    v_loc = (co.x * VX + co.y * VY) - V_SHIFT
                    loop[uv_layer].uv = (u_loc, v_loc * tv + co.z * tz)
        else:
            # Projeção planar em metros (gramado)
            for loop in face.loops:
                co = loop.vert.co
                u_loc = co.x * UX + co.y * UY
                vg = co.x * VX + co.y * VY
                loop[uv_layer].uv = (u_loc, vg)


for nome_obj, (mat, bm) in GRUPOS.items():
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0015)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    degen = [f for f in bm.faces if f.calc_area() < 1e-5]
    if degen:
        bmesh.ops.delete(bm, geom=degen, context="FACES")
    bm.normal_update()
    if nome_obj == "Telhados_Ceramica_Principal":
        aplicar_uvs_metros(bm, "telhado")
    elif nome_obj == "Praca_Canteiros_Verdes":
        aplicar_uvs_metros(bm, "planar")

    me = bpy.data.meshes.new(nome_obj)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    suave = nome_obj in {"Torre_Terco_e_Grades"}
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
        uv_layer = me.uv_layers.active.data if me.uv_layers.active else None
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
                    r_max = max(r_max, math.hypot(px, pz))
                    y_min = min(y_min, py)
                    y_max = max(y_max, py)
                    if uv_layer is not None:
                        uv = uv_layer[li].uv
                        tu, tv = float(uv.x), float(1.0 - uv.y)
                        chave = (round(px, 5), round(py, 5), round(pz, 5), round(nx, 4), round(ny, 4), round(nz, 4), round(tu, 4), round(tv, 4))
                    else:
                        tu, tv = 0.0, 0.0
                        chave = (round(px, 5), round(py, 5), round(pz, 5), round(nx, 4), round(ny, 4), round(nz, 4))
                    vi = v_map.get(chave)
                    if vi is None:
                        vi = len(pos_l)
                        v_map[chave] = vi
                        pos_l.append((px, py, pz))
                        nor_l.append((nx, ny, nz))
                        if uv_layer is not None:
                            uv_l.append((tu, tv))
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
            attrs = {"POSITION": acc_p, "NORMAL": acc_n}
            if uv_layer is not None and uv_l:
                bv_uv = anexar(struct.pack(f"<{len(uv_l) * 2}f", *(c for t in uv_l for c in t)), 34962)
                acc_uv = len(gltf_accessors)
                gltf_accessors.append({"bufferView": bv_uv, "componentType": 5126, "count": len(uv_l), "type": "VEC2"})
                attrs["TEXCOORD_0"] = acc_uv
            bv_i = anexar(struct.pack(f"<{len(idx_l)}I", *idx_l), 34963)
            acc_i = len(gltf_accessors)
            gltf_accessors.append({"bufferView": bv_i, "componentType": 5125, "count": len(idx_l), "type": "SCALAR"})
            prims.append({"attributes": attrs, "indices": acc_i, "material": gm, "mode": 4})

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
        "scenes": [{"name": "Cena_IgrejaFatima", "nodes": list(range(len(gltf_nodes)))}],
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

    print(f"[igrejaFatima.py] OK: {os.path.getsize(caminho)//1024} KB bruto, {total_tris} tris, {len(gltf_meshes)} malhas, {len(gltf_materials)} mats, rMax={r_max:.2f}m, y=[{y_min:.2f}, {y_max:.2f}]m")


os.makedirs("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas", exist_ok=True)
exportar_glb_cena("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas/igrejaFatima.glb")
