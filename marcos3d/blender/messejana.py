"""
Escultura Monumental Orgânica "Banho de Iracema" (Alexandre Rodrigues, 2004 — Lagoa de Messejana).
Gera `src/marcos/pecas/messejana.glb` em Blender 4.3.2:
  - Corpo feminino indígena construído por perfis anatômicos contínuos em curvas suaves (quadril, cintura,
    tórax, busto, pescoço, cabeça com feições serenas, coxas, joelhos, panturrilhas e pés dobrados para o
    lado direito/sul, braço direito apoiado na coxa e braço esquerdo erguido sustentando a cuia), fundidos em
    malha única contínua via Voxel Remesh + Suavização Laplaciana (zero aparência de cápsulas/bolas!).
  - Cuia côncava oca real (meia-cabaça oval inclinada na mão esquerda, nunca uma esfera).
  - Cabelos longos volumosos escorrendo pelas costas até a rocha + flor/adorno lateral na têmpora esquerda.
  - Traje indígena (top e tanga) esculpido em baixo-relevo de bronze patinado.
  - Penedo natural estratificado em granito rosado-acinzentado com base úmida e espuma suave na linha d'água.

Coordenadas locais Blender: +X = Leste (frente), -Y = Sul (direita dela), +Y = Norte (esquerda dela), +Z = Cima.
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


# ——— Materiais PBR calibrados para a iluminação sem HDRI do tour (DirectionalLight vinda de Noroeste) ———

def criar_material(nome: str, hex_cor: str, rugosidade: float = 0.5, metalico: float = 0.0):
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
    return mat


# Pátina verde-bronze luminosa para ler com volume também no lado voltado ao calçadão leste (+X)
MAT_BRONZE_CORPO = criar_material("Mat_Iracema_Bronze_Patina", "#5e9476", rugosidade=0.44, metalico=0.18)
MAT_BRONZE_RELEVO = criar_material("Mat_Iracema_Bronze_Traje", "#4e8064", rugosidade=0.48, metalico=0.20)
MAT_BRONZE_CABELO = criar_material("Mat_Iracema_Bronze_Cabelo", "#385e49", rugosidade=0.50, metalico=0.16)
MAT_BRONZE_CUIA = criar_material("Mat_Iracema_Bronze_Cuia", "#788565", rugosidade=0.42, metalico=0.24)
MAT_ROCHA_GRANITO = criar_material("Mat_Iracema_Rocha_Granito", "#94817a", rugosidade=0.84, metalico=0.0)
MAT_ESPUMA_AGUA = criar_material("Mat_Iracema_Espuma_Agua", "#d4f2fc", rugosidade=0.20, metalico=0.0)


# ——— Utilitários de modelagem orgânica por perfis interpolados (Catmull-Rom) ———

def catmull_rom_ponto(p0: Vector, p1: Vector, p2: Vector, p3: Vector, t: float) -> Vector:
    t2 = t * t
    t3 = t2 * t
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    )


def catmull_rom_escalar(a0: float, a1: float, a2: float, a3: float, t: float) -> float:
    t2 = t * t
    t3 = t2 * t
    return 0.5 * ((2.0 * a1) + (-a0 + a2) * t + (2.0 * a0 - 5.0 * a1 + 4.0 * a2 - a3) * t2 + (-a0 + 3.0 * a1 - 3.0 * a2 + a3) * t3)


def tubo_anatomico(bm: bmesh.types.BMesh, secoes: list, subdiv_entre: int = 4, lados: int = 16, ref_up=Vector((0, 0, 1))):
    """
    Gera um membro/tronco anatômico fechado e perfeitamente contínuo a partir de seções-chave
    [(Vector(x,y,z), rx, ry), ...] interpoladas por spline Catmull-Rom suave.
    """
    pts_ext = [secoes[0]] + list(secoes) + [secoes[-1]]
    amostras = []
    n_seg = len(secoes) - 1
    for i in range(n_seg):
        s0, s1, s2, s3 = pts_ext[i], pts_ext[i + 1], pts_ext[i + 2], pts_ext[i + 3]
        passos = subdiv_entre if i < n_seg - 1 else subdiv_entre + 1
        for k in range(passos):
            t = k / subdiv_entre
            p = catmull_rom_ponto(s0[0], s1[0], s2[0], s3[0], t)
            rx = max(0.015, catmull_rom_escalar(s0[1], s1[1], s2[1], s3[1], t))
            ry = max(0.015, catmull_rom_escalar(s0[2], s1[2], s2[2], s3[2], t))
            amostras.append((p, rx, ry))

    aneis = []
    u_ant = None
    for i, (pt, rx, ry) in enumerate(amostras):
        if i == 0:
            tg = (amostras[1][0] - pt).normalized()
        elif i == len(amostras) - 1:
            tg = (pt - amostras[i - 1][0]).normalized()
        else:
            tg = (amostras[i + 1][0] - amostras[i - 1][0]).normalized()

        if u_ant is None:
            ref = ref_up if abs(tg.dot(ref_up)) < 0.92 else Vector((1, 0, 0))
            u = tg.cross(ref).normalized()
        else:
            # Transporte paralelo mínimo para evitar torção brusca do membro!
            u = (u_ant - tg * u_ant.dot(tg)).normalized()
        u_ant = u
        v = tg.cross(u).normalized()

        anel = []
        for k in range(lados):
            ang = (k / lados) * math.tau
            anel.append(bm.verts.new(pt + u * (math.cos(ang) * rx) + v * (math.sin(ang) * ry)))
        aneis.append(anel)

    for i in range(len(aneis) - 1):
        for k in range(lados):
            k2 = (k + 1) % lados
            bm.faces.new((aneis[i][k], aneis[i][k2], aneis[i + 1][k2], aneis[i + 1][k]))

    # Tampas arredondadas nos polos para fusão limpa no Voxel Remesh
    c_ini = bm.verts.new(amostras[0][0] - (amostras[1][0] - amostras[0][0]).normalized() * (0.35 * amostras[0][1]))
    c_fim = bm.verts.new(amostras[-1][0] + (amostras[-1][0] - amostras[-2][0]).normalized() * (0.35 * amostras[-1][1]))
    for k in range(lados):
        k2 = (k + 1) % lados
        bm.faces.new((c_ini, aneis[0][k2], aneis[0][k]))
        bm.faces.new((c_fim, aneis[-1][k], aneis[-1][k2]))


def elipsoide_bm(bm: bmesh.types.BMesh, centro: tuple, raios: tuple, rot_graus: tuple = (0, 0, 0), subdiv: int = 2):
    t = bmesh.new()
    bmesh.ops.create_icosphere(t, subdivisions=subdiv, radius=1.0)
    for v in t.verts:
        v.co.x *= raios[0]
        v.co.y *= raios[1]
        v.co.z *= raios[2]
    m = Matrix.Translation(centro) @ Euler(tuple(math.radians(a) for a in rot_graus)).to_matrix().to_4x4()
    bmesh.ops.transform(t, matrix=m, verts=t.verts)
    me = bpy.data.meshes.new("_el")
    t.to_mesh(me)
    t.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def finalizar_malha(obj, mat, suave: bool = True, decimar_ratio: float | None = None):
    bpy.context.view_layer.objects.active = obj
    if decimar_ratio is not None and len(obj.data.polygons) > 500:
        md = obj.modifiers.new(name="Decimar", type="DECIMATE")
        md.ratio = decimar_ratio
        bpy.ops.object.modifier_apply(modifier=md.name)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for v in bm.verts:
        if v.co.z < 0.02:
            v.co.z = 0.02
    degen = [f for f in bm.faces if f.calc_area() < 1e-5]
    if degen:
        bmesh.ops.delete(bm, geom=degen, context="FACES")
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()

    for poly in obj.data.polygons:
        poly.use_smooth = suave
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    obj.data.name = obj.name


# ==============================================================================
# 1. PENEDO NATURAL ESTRATIFICADO EM GRANITO ROSADO + ESPUMA RENTE À ROCHA
# ==============================================================================

bm_rocha_base = bmesh.new()
# Composição de volumes rochosos naturais largos na base (fiel às fotos ref-1..4.jpg)
elipsoide_bm(bm_rocha_base, (0.05, -0.05, 0.85), (2.15, 1.82, 0.96), (0, 4, 8), subdiv=3)
elipsoide_bm(bm_rocha_base, (-0.50, 0.12, 1.48), (1.52, 1.34, 0.92), (4, -10, 14), subdiv=3)
elipsoide_bm(bm_rocha_base, (-0.88, 0.25, 2.02), (1.02, 0.96, 0.82), (0, -16, 22), subdiv=2)  # encosto natural oeste
elipsoide_bm(bm_rocha_base, (0.72, -0.42, 1.32), (1.36, 1.16, 0.82), (-8, 14, -16), subdiv=3)  # patamar das pernas a sudeste
elipsoide_bm(bm_rocha_base, (1.28, 0.22, 0.78), (1.06, 0.94, 0.68), (6, 14, 10), subdiv=2)

me_rocha = bpy.data.meshes.new("Iracema_Rocha_Granito")
bm_rocha_base.to_mesh(me_rocha)
bm_rocha_base.free()
obj_rocha = bpy.data.objects.new("Iracema_Rocha_Granito", me_rocha)
cena.collection.objects.link(obj_rocha)

# Funde os blocos rochosos num penedo único contínuo via Voxel Remesh
bpy.context.view_layer.objects.active = obj_rocha
mr_rem = obj_rocha.modifiers.new(name="Remesh_Rocha", type="REMESH")
mr_rem.mode = "VOXEL"
mr_rem.voxel_size = 0.085
bpy.ops.object.modifier_apply(modifier=mr_rem.name)

mr_sm = obj_rocha.modifiers.new(name="Suavizar_Rocha", type="SMOOTH")
mr_sm.factor = 0.45
mr_sm.iterations = 4
bpy.ops.object.modifier_apply(modifier=mr_sm.name)

# Esculpe estratos horizontais e fendas naturais de granito erodido + achata o fundo submerso
for v in obj_rocha.data.vertices:
    x, y, z = v.co.x, v.co.y, v.co.z
    estrato = 0.065 * math.sin(z * 5.6 + x * 1.5) + 0.045 * math.cos(x * 2.5 - y * 2.4)
    fenda = -0.055 * math.exp(-((z - 1.15) ** 2) / 0.03) - 0.045 * math.exp(-((z - 0.65) ** 2) / 0.025)
    peso = min(1.0, max(0.0, (z - 0.06) / 0.35))
    r_xy = math.hypot(x, y) or 1.0
    v.co.x += (x / r_xy) * (estrato + fenda) * peso
    v.co.y += (y / r_xy) * (estrato + fenda) * peso
    if z < 0.08:
        v.co.z = 0.03
    # Berço anatômico suave onde Iracema senta
    d_assento = math.hypot(x + 0.08, y + 0.02)
    if z > 1.80 and d_assento < 0.70 and x > -0.48:
        v.co.z = min(v.co.z, 1.98 - 0.12 * (x + 0.08) + 0.14 * (d_assento / 0.70))

# Extrai o contorno real do penedo exatamente na linha d'água (Z ~ 0.17, pois 0.21 / 1.30 = 0.162) para a espuma!
N_ESP = 36
raios_agua = [1.95] * N_ESP
for v in obj_rocha.data.vertices:
    if 0.11 <= v.co.z <= 0.26:
        ang = math.atan2(v.co.y, v.co.x) % math.tau
        b_idx = int((ang / math.tau) * N_ESP) % N_ESP
        raios_agua[b_idx] = max(raios_agua[b_idx] if raios_agua[b_idx] != 1.95 else 0.5, math.hypot(v.co.x, v.co.y))
# Suaviza os raios medidos ao redor da linha d'água
raios_suaves = [
    (raios_agua[(i - 1) % N_ESP] + 2.0 * raios_agua[i] + raios_agua[(i + 1) % N_ESP]) * 0.25
    for i in range(N_ESP)
]

finalizar_malha(obj_rocha, MAT_ROCHA_GRANITO, suave=True, decimar_ratio=0.30)

# Anel de espuma alva/turquesa colado à linha d'água real da rocha (normais +Z para cima, nunca escuro!)
bm_espuma = bmesh.new()
Z_ESP = 0.172  # em Messejana.tsx com scale=1.30 fica em y = 0.223 (1,3 cm acima de NIVEL_AGUA = 0.21!)
for i in range(N_ESP):
    i2 = (i + 1) % N_ESP
    a0, a1 = (i / N_ESP) * math.tau, (i2 / N_ESP) * math.tau
    r0, r1 = raios_suaves[i], raios_suaves[i2]
    # Ordem anti-horária (r_in -> r_out em a0 -> a1?): (r_out(a0), r_out(a1), r_in(a1), r_in(a0)) -> normal +Z!
    for d_in, d_out, z_off in [(-0.04, 0.15, 0.0), (0.26, 0.33, -0.003)]:
        v0 = bm_espuma.verts.new((math.cos(a0) * (r0 + d_out), math.sin(a0) * (r0 + d_out), Z_ESP + z_off))
        v1 = bm_espuma.verts.new((math.cos(a1) * (r1 + d_out), math.sin(a1) * (r1 + d_out), Z_ESP + z_off))
        v2 = bm_espuma.verts.new((math.cos(a1) * (r1 + d_in), math.sin(a1) * (r1 + d_in), Z_ESP + z_off))
        v3 = bm_espuma.verts.new((math.cos(a0) * (r0 + d_in), math.sin(a0) * (r0 + d_in), Z_ESP + z_off))
        f = bm_espuma.faces.new((v0, v1, v2, v3))
        if f.normal.z < 0:
            f.normal_flip()

me_esp = bpy.data.meshes.new("Iracema_Espuma_Banho")
bm_espuma.to_mesh(me_esp)
bm_espuma.free()
obj_esp = bpy.data.objects.new("Iracema_Espuma_Banho", me_esp)
cena.collection.objects.link(obj_esp)
finalizar_malha(obj_esp, MAT_ESPUMA_AGUA, suave=False)


# ==============================================================================
# 2. ESCULTURA ANATÔMICA CONTÍNUA DE IRACEMA (Perfis Suaves + Voxel Remesh + Smooth)
# ==============================================================================

bm_anat = bmesh.new()

# 2.1 Tronco Feminino Contínuo: Pelve/Quadril -> Cintura Marcada -> Caixa Torácica -> Pescoço (ref_up = +X Frente!)
# Com tg ~ +Z (subindo), ref_up=(1,0,0) faz: u = (+Z) x (+X) = +Y (largura lateral!), v = (+Z) x (+Y) = -X (profundidade AP!)
tubo_anatomico(
    bm_anat,
    [
        (Vector((-0.12, -0.02, 2.02)), 0.44, 0.34),  # base dos glúteos/quadril assentada na rocha
        (Vector((-0.11, -0.01, 2.28)), 0.47, 0.36),  # quadril largo feminino
        (Vector((-0.07, 0.00, 2.66)), 0.35, 0.27),   # abdômen inferior
        (Vector((-0.04, 0.01, 2.98)), 0.30, 0.235),  # cintura fina natural
        (Vector((-0.01, 0.01, 3.38)), 0.37, 0.28),   # costelas / tórax médio
        (Vector((-0.01, 0.01, 3.74)), 0.43, 0.27),   # tórax superior / ombros
        (Vector((0.01, 0.01, 3.94)), 0.165, 0.155),  # base do pescoço
        (Vector((0.06, 0.02, 4.28)), 0.145, 0.14),   # topo do pescoço
    ],
    subdiv_entre=5,
    lados=20,
    ref_up=Vector((1, 0, 0)),
)

# Busto feminino esculpido integrado ao tórax
elipsoide_bm(bm_anat, (0.21, -0.175, 3.48), (0.21, 0.185, 0.185), (0, 12, -10), subdiv=2)
elipsoide_bm(bm_anat, (0.21, 0.190, 3.50), (0.21, 0.185, 0.185), (0, 12, 10), subdiv=2)

# Ombros / deltoides arredondados (esquerdo +Y ligeiramente elevado pelo gesto do braço erguido)
elipsoide_bm(bm_anat, (-0.02, -0.41, 3.74), (0.19, 0.20, 0.18), (0, 0, 0), subdiv=2)
elipsoide_bm(bm_anat, (0.00, 0.42, 3.83), (0.19, 0.20, 0.19), (0, 0, 0), subdiv=2)

# Cabeça e Feições Serenas olhando ~20° para o alto em direção à cuia (ref-1.jpg, ref-3.jpg)
elipsoide_bm(bm_anat, (0.10, 0.02, 4.56), (0.31, 0.255, 0.34), (0, -20, 4), subdiv=3)
elipsoide_bm(bm_anat, (0.28, 0.025, 4.44), (0.14, 0.125, 0.13), (0, -16, 4), subdiv=2)  # mandíbula/queixo
elipsoide_bm(bm_anat, (0.38, 0.028, 4.58), (0.085, 0.048, 0.065), (0, -22, 4), subdiv=2)  # nariz delicado
elipsoide_bm(bm_anat, (0.35, 0.026, 4.49), (0.06, 0.07, 0.04), (0, -18, 4), subdiv=1)    # lábios

# 2.2 Perna Direita Dobrada para o Sul (-Y): coxa encorpada -> joelho -> panturrilha recolhida -> pé (ref-1, ref-3)
tubo_anatomico(
    bm_anat,
    [
        (Vector((-0.06, -0.21, 2.15)), 0.27, 0.26),  # raiz da coxa direita no quadril
        (Vector((0.44, -0.46, 2.08)), 0.24, 0.23),   # meio da coxa direita
        (Vector((0.92, -0.68, 2.00)), 0.185, 0.18),  # joelho direito dobrado
        (Vector((0.64, -0.78, 1.74)), 0.175, 0.165), # barriga da panturrilha direita
        (Vector((0.28, -0.84, 1.48)), 0.115, 0.11),  # tornozelo direito
        (Vector((0.10, -0.80, 1.38)), 0.095, 0.075), # pé direito apoiado na rocha
    ],
    subdiv_entre=5,
    lados=16,
)

# 2.3 Perna Esquerda Dobrada junto por cima/frente da Direita, com pé arqueado descendo na rocha (ref-3.jpg!)
tubo_anatomico(
    bm_anat,
    [
        (Vector((-0.05, 0.19, 2.22)), 0.275, 0.26),  # raiz da coxa esquerda
        (Vector((0.55, -0.02, 2.18)), 0.245, 0.23),  # meio da coxa esquerda cruzando suavemente
        (Vector((1.12, -0.22, 2.12)), 0.185, 0.18),  # joelho esquerdo mais à frente (+X)
        (Vector((0.88, -0.56, 1.80)), 0.175, 0.165), # panturrilha esquerda
        (Vector((0.60, -0.85, 1.46)), 0.115, 0.108), # tornozelo esquerdo
        (Vector((0.58, -0.90, 1.14)), 0.095, 0.068), # pé esquerdo esticado acompanhando a rocha!
    ],
    subdiv_entre=5,
    lados=16,
)

# 2.4 Braço Direito (Sul, -Y): desce com naturalidade apoiando a mão sobre a coxa direita (ref-1, ref-2, ref-3)
tubo_anatomico(
    bm_anat,
    [
        (Vector((-0.02, -0.43, 3.72)), 0.155, 0.15),  # ombro direito
        (Vector((-0.02, -0.58, 3.36)), 0.138, 0.132), # braço direito
        (Vector((-0.01, -0.64, 3.02)), 0.122, 0.118), # cotovelo direito levemente fletido
        (Vector((0.18, -0.60, 2.66)), 0.112, 0.105),  # antebraço direito
        (Vector((0.36, -0.55, 2.34)), 0.088, 0.082),  # punho direito
        (Vector((0.48, -0.54, 2.22)), 0.105, 0.062),  # mão direita pousada sobre a coxa
    ],
    subdiv_entre=5,
    lados=14,
)

# 2.5 Braço Esquerdo (Norte, +Y): erguido alto à frente e acima da cabeça segurando a cuia! (ref-1..4)
tubo_anatomico(
    bm_anat,
    [
        (Vector((0.01, 0.43, 3.84)), 0.155, 0.15),   # ombro esquerdo elevado
        (Vector((0.22, 0.53, 4.22)), 0.138, 0.132),  # braço esquerdo subindo à frente
        (Vector((0.42, 0.58, 4.58)), 0.122, 0.118),  # cotovelo esquerdo
        (Vector((0.54, 0.52, 5.02)), 0.112, 0.105),  # antebraço esquerdo erguido
        (Vector((0.63, 0.45, 5.44)), 0.088, 0.084),  # punho esquerdo
        (Vector((0.65, 0.43, 5.58)), 0.125, 0.085),  # mão esquerda em concha sob a cuia
    ],
    subdiv_entre=5,
    lados=14,
)

me_corpo = bpy.data.meshes.new("Iracema_Corpo_Bronze")
bm_anat.to_mesh(me_corpo)
bm_anat.free()
obj_corpo = bpy.data.objects.new("Iracema_Corpo_Bronze", me_corpo)
cena.collection.objects.link(obj_corpo)

# FUSÃO ORGÂNICA CONTÍNUA: Voxel Remesh (0.036 m) + Suavização Escultórica -> pele de bronze contínua perfeita!
bpy.context.view_layer.objects.active = obj_corpo
m_rem = obj_corpo.modifiers.new(name="Fundo_Anatomico_Continuo", type="REMESH")
m_rem.mode = "VOXEL"
m_rem.voxel_size = 0.036
bpy.ops.object.modifier_apply(modifier=m_rem.name)

m_sm = obj_corpo.modifiers.new(name="Polimento_Escultorico", type="SMOOTH")
m_sm.factor = 0.52
m_sm.iterations = 8
bpy.ops.object.modifier_apply(modifier=m_sm.name)

finalizar_malha(obj_corpo, MAT_BRONZE_CORPO, suave=True, decimar_ratio=0.16)


# ==============================================================================
# 3. CUIA CÔNCAVA OCA REAL (Meia-Cabaça Inclinada para o Banho — NUNCA uma bola!)
# ==============================================================================

bm_cuia = bmesh.new()
N_U, N_V = 22, 7
RX_C, RY_C, RZ_C = 0.42, 0.31, 0.25
ESP_C = 0.055

aneis_ext, aneis_int = [], []
for iv in range(N_V + 1):
    phi = (iv / N_V) * (math.pi * 0.50)
    sp, cp = math.sin(phi), math.cos(phi)
    a_e, a_i = [], []
    for iu in range(N_U):
        th = (iu / N_U) * math.tau
        ct, st = math.cos(th), math.sin(th)
        a_e.append(bm_cuia.verts.new((RX_C * sp * ct, RY_C * sp * st, -RZ_C * cp)))
        a_i.append(bm_cuia.verts.new(((RX_C - ESP_C) * sp * ct, (RY_C - ESP_C) * sp * st, -(RZ_C - ESP_C) * cp)))
    aneis_ext.append(a_e)
    aneis_int.append(a_i)

for iv in range(N_V):
    for iu in range(N_U):
        iu2 = (iu + 1) % N_U
        if iv > 0:
            bm_cuia.faces.new((aneis_ext[iv][iu], aneis_ext[iv + 1][iu], aneis_ext[iv + 1][iu2], aneis_ext[iv][iu2]))
            bm_cuia.faces.new((aneis_int[iv][iu2], aneis_int[iv + 1][iu2], aneis_int[iv + 1][iu], aneis_int[iv][iu]))
        else:
            bm_cuia.faces.new((aneis_ext[0][0], aneis_ext[1][iu], aneis_ext[1][iu2]))
            bm_cuia.faces.new((aneis_int[0][0], aneis_int[1][iu2], aneis_int[1][iu]))

for iu in range(N_U):
    iu2 = (iu + 1) % N_U
    bm_cuia.faces.new((aneis_ext[N_V][iu], aneis_int[N_V][iu], aneis_int[N_V][iu2], aneis_ext[N_V][iu2]))

# Boca côncava voltada para baixo-oeste-leste para ser vista claramente oca tanto de perfil quanto de 3/4!
mat_cuia = (
    Matrix.Translation((0.63, 0.42, 5.70))
    @ Euler((math.radians(32), math.radians(-118), math.radians(-18))).to_matrix().to_4x4()
)
bmesh.ops.transform(bm_cuia, matrix=mat_cuia, verts=bm_cuia.verts)

me_cuia = bpy.data.meshes.new("Iracema_Cuia_Concava")
bm_cuia.to_mesh(me_cuia)
bm_cuia.free()
obj_cuia = bpy.data.objects.new("Iracema_Cuia_Concava", me_cuia)
cena.collection.objects.link(obj_cuia)
finalizar_malha(obj_cuia, MAT_BRONZE_CUIA, suave=True)


# ==============================================================================
# 4. CABELOS LONGOS VOLUMOSOS, FLOR LATERAL E TRAJE INDÍGENA EM RELEVO DE BRONZE
# ==============================================================================

bm_cabelo = bmesh.new()

# Calota craniana e franja emoldurando a testa
t_cap = bmesh.new()
bmesh.ops.create_icosphere(t_cap, subdivisions=2, radius=1.0)
for v in t_cap.verts:
    if v.co.x > 0.30 and v.co.z < 0.36:
        v.co.x = 0.18
    v.co.x *= 0.35
    v.co.y *= 0.285
    v.co.z *= 0.365
bmesh.ops.transform(
    t_cap,
    matrix=Matrix.Translation((0.05, 0.02, 4.60)) @ Euler((0, math.radians(-20), 0)).to_matrix().to_4x4(),
    verts=t_cap.verts,
)
me_c0 = bpy.data.meshes.new("_c0")
t_cap.to_mesh(me_c0)
t_cap.free()
bm_cabelo.from_mesh(me_c0)
bpy.data.meshes.remove(me_c0)

# Manto contínuo de cabelos longos escorrendo pelas costas até tocar a rocha (ref-3.jpg!)
for ang_deg in (-50, -34, -18, -5, 5, 18, 34, 50):
    ang = math.radians(ang_deg)
    sy, cx = math.sin(ang), -math.cos(ang)
    tubo_anatomico(
        bm_cabelo,
        [
            (Vector((0.04 + cx * 0.24, 0.02 + sy * 0.25, 4.66)), 0.14, 0.095),
            (Vector((-0.14 + cx * 0.22, 0.02 + sy * 0.32, 4.18)), 0.17, 0.115),
            (Vector((-0.25 + cx * 0.19, 0.01 + sy * 0.38, 3.60)), 0.19, 0.115),
            (Vector((-0.33 + cx * 0.17, 0.00 + sy * 0.35, 3.00)), 0.17, 0.105),
            (Vector((-0.42 + cx * 0.15, -0.01 + sy * 0.30, 2.38)), 0.12, 0.075),
        ],
        subdiv_entre=3,
        lados=8,
    )

me_cab = bpy.data.meshes.new("Iracema_Cabelo_Longo")
bm_cabelo.to_mesh(me_cab)
bm_cabelo.free()
obj_cab = bpy.data.objects.new("Iracema_Cabelo_Longo", me_cab)
cena.collection.objects.link(obj_cab)

# Funde as mechas num manto escultural único com sulcos suaves de madeixas
bpy.context.view_layer.objects.active = obj_cab
mc_rem = obj_cab.modifiers.new(name="Fundo_Cabelo", type="REMESH")
mc_rem.mode = "VOXEL"
mc_rem.voxel_size = 0.045
bpy.ops.object.modifier_apply(modifier=mc_rem.name)
mc_sm = obj_cab.modifiers.new(name="Suavizar_Cabelo", type="SMOOTH")
mc_sm.factor = 0.45
mc_sm.iterations = 4
bpy.ops.object.modifier_apply(modifier=mc_sm.name)
finalizar_malha(obj_cab, MAT_BRONZE_CABELO, suave=True, decimar_ratio=0.24)


# 4.2 Traje indígena (top e tanga em relevo sutil de bronze patinado) + Flor lateral junto à orelha esquerda!
bm_traje = bmesh.new()

# Flor lateral de 5 pétalas na têmpora/orelha esquerda (+Y), silhueta característica em ref-1.jpg e ref-2.jpg
centro_flor = Vector((0.15, 0.31, 4.46))
for p_i in range(5):
    ang_p = (p_i / 5) * math.tau
    elipsoide_bm(
        bm_traje,
        tuple(centro_flor + Vector((math.cos(ang_p) * 0.085, 0.04, math.sin(ang_p) * 0.085))),
        (0.055, 0.095, 0.145),
        (28, math.degrees(ang_p), -18),
        subdiv=1,
    )

# Top indígena em baixo-relevo de bronze acompanhando o busto
N_F = 24
top_b, top_t = [], []
for i in range(N_F):
    a = (i / N_F) * math.tau
    ca, sa = math.cos(a), math.sin(a)
    sal = 0.12 * max(0.0, ca) * (0.55 + 0.45 * min(1.4, sa * sa * 2.4))
    rx, ry = 0.29 + sal, 0.39
    ond = -0.045 * math.cos(a * 2) if ca > 0.2 else 0.0
    top_b.append(bm_traje.verts.new((-0.01 + rx * ca, 0.01 + ry * sa, 3.39 + ond)))
    top_t.append(bm_traje.verts.new((-0.01 + (rx - 0.01) * ca, 0.01 + (ry - 0.01) * sa, 3.56 + ond)))
for i in range(N_F):
    i2 = (i + 1) % N_F
    bm_traje.faces.new((top_b[i], top_b[i2], top_t[i2], top_t[i]))

# Tanga indígena esculpida no quadril com recorte frontal em V
tg_b, tg_t = [], []
for i in range(N_F):
    a = (i / N_F) * math.tau
    ca, sa = math.cos(a), math.sin(a)
    rx, ry = 0.375, 0.48
    queda = -0.13 * max(0.0, ca) ** 2
    tg_b.append(bm_traje.verts.new((-0.11 + rx * ca, -0.01 + ry * sa, 2.20 + queda)))
    tg_t.append(bm_traje.verts.new((-0.10 + (rx - 0.025) * ca, -0.01 + (ry - 0.025) * sa, 2.42 + queda * 0.35)))
for i in range(N_F):
    i2 = (i + 1) % N_F
    bm_traje.faces.new((tg_b[i], tg_b[i2], tg_t[i2], tg_t[i]))

me_tr = bpy.data.meshes.new("Iracema_Traje_Flor_Bronze")
bm_traje.to_mesh(me_tr)
bm_traje.free()
obj_tr = bpy.data.objects.new("Iracema_Traje_Flor_Bronze", me_tr)
cena.collection.objects.link(obj_tr)
finalizar_malha(obj_tr, MAT_BRONZE_RELEVO, suave=True)


# ——— Exportador GLB 2.0 direto (independente de numpy, converte Z-up -> glTF Y-up) ———

def exportar_glb_cena(caminho: str):
    dg = bpy.context.evaluated_depsgraph_get()
    mats_lista, mat_idx_map = [], {}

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
        if obj.type != "MESH":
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
                pts_tri, nrs_tri = [], []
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
                if math.hypot(uy * vz - uz * vy, math.hypot(uz * vx - ux * vz, ux * vy - uy * vx)) < 1e-6:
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
        cor, rough, metal = [0.5, 0.5, 0.5, 1.0], 0.5, 0.0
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
            "doubleSided": nome_m in {"Mat_Iracema_Bronze_Cuia", "Mat_Iracema_Bronze_Traje"},
        })

    gltf_json = {
        "asset": {"version": "2.0", "generator": "Blender-4.3-Mastercraft-Iracema"},
        "scene": 0,
        "scenes": [{"name": "Cena_Banho_Iracema", "nodes": list(range(len(gltf_nodes)))}],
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

    print(f"[messejana.py] OK: {os.path.getsize(caminho)//1024} KB bruto, {total_tris} tris, {len(gltf_meshes)} malhas, {len(gltf_materials)} mats, rMax={r_max:.2f}m, y=[{y_min:.2f}, {y_max:.2f}]m")


os.makedirs("/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas", exist_ok=True)
caminho_glb = "/home/usuario/GitHub/Dashboard_de_Bairros_de_Fortaleza/marcos3d/src/marcos/pecas/messejana.glb"
exportar_glb_cena(caminho_glb)
