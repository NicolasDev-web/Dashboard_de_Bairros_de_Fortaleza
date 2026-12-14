# -*- coding: utf-8 -*-
"""
Monumento a Iracema, Martim, Moacir e Japi (orla do Mucuripe, Av. Beira-Mar) em miniatura: gera as peças estáticas do
marco no Blender 4.3.2 e exporta para a oficina.

Uso (Blender 4.3.2):
    /usr/bin/blender --background --python marcos3d/blender/iracemaMartim.py              # modela, assa a oclusão e exporta
    /usr/bin/blender --background --python marcos3d/blender/iracemaMartim.py -- --sem-bake

Saídas em marcos3d/blender/saida/ (o IracemaMartim.tsx carrega as três):
    iracemaMartim-pecas.glb     chão (avenida, calçadão, canteiro, areia, mar), o pedestal, a jangada e as quatro figuras
                                esculpidas organicamente, postes, bancos, sebe orgânica e as jangadas da praia
    iracemaMartim-ao-chao.jpg   oclusão do chão assada de cima (UV planar: u = x/67 + 0,5; v = y/67 + 0,5)
    iracemaMartim-layout.json   coqueiros, pessoas e carros (o .tsx instancia), em coordenadas do three

Composição: norte real para cima (−z do three). De sul para norte: calçada sul com mureta e sebe orgânica contínua,
Av. Beira-Mar (com zebra), praça do calçadão com o canteiro de grama (OSM, eixo ~79°) e o monumento; depois a areia da
Praia do Mucuripe com jangadas e o mar.

A escultura (concreto armado pintado, José Corbiniano Lins, 1965): a partida da família sobre uma jangada de 6 paus
roliços. Iracema ergue-se em pé no centro como protagonista vertical mais alta (~5,5 m, ~3,5× os pedestres de 1,55 m),
com cabelos longos esvoaçantes em volume escultórico contínuo, segurando a lança indígena na mão esquerda e embalando o
bebê Moacir no braço direito; Martim Soares Moreno, mais baixo, ajoelha-se/inclina-se na popa empunhando o remo de
governo; o cão Japi senta-se em alerta na proa. Altura total com pedestal e lança: ~11,0 m.
Referencial: x = leste, y = norte, z = cima (Blender); o three recebe (x, z, −y).
"""
import json
import math
import os
import random
import struct
import sys

import bpy  # noqa: E402
import bmesh
from mathutils import Euler, Matrix, Vector

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, "saida")
PREFIXO = "iracemaMartim"
SEM_BAKE = "--sem-bake" in sys.argv
RAIO = 33.4          # borda útil do disco (o pedestal da oficina tem 34 m)
Z0 = 0.10            # topo do piso: tudo pousa aqui
LADO_AO = 67.0

# ——— avenida (OSM: Av. Beira-Mar, primary, eixo a ~84°, ~18 m ao sul da estátua)
AV_Y0 = -20.0
AV_INC = 0.085       # dy/dx (a avenida sobe um pouco para leste, como no OSM)
AV_MEIA = 4.4        # 2 faixas por sentido
X_ZEBRA = 12.0       # travessia de pedestres com zebra (OSM, a leste da estátua)


def av_y(x):
    return AV_Y0 + AV_INC * x


Y_PRAIA = 13.2       # fim do calçadão (degrau para a areia)
Y_MAR = 23.0         # linha d'água média
EIXO = 4.0           # graus a partir do leste: eixo do canteiro e da jangada
CANTEIRO_C = (0.0, -0.4)
CANTEIRO = (20.6, 9.2)
H_PED = 1.45         # pedestal de concreto (3 níveis com chanfro e friso)


# ———————————————————————————————————————————————— utilidades de plano

def circulo(n=96, r=RAIO):
    return [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def recortar_no_disco(poli, r=RAIO, n=96):
    """Sutherland–Hodgman de um polígono contra o disco (aproximado por um 96-gono convexo)"""
    c = circulo(n, r)
    saida = list(poli)
    for i in range(n):
        a, b = c[i], c[(i + 1) % n]
        entrada, saida = saida, []
        if not entrada:
            break
        dentro = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0
        for j in range(len(entrada)):
            p, q = entrada[j], entrada[(j + 1) % len(entrada)]
            dp, dq = dentro(p), dentro(q)
            if dp:
                saida.append(p)
            if dp != dq:
                ex, ey = q[0] - p[0], q[1] - p[1]
                fx, fy = b[0] - a[0], b[1] - a[1]
                den = ex * fy - ey * fx
                t = ((a[0] - p[0]) * fy - (a[1] - p[1]) * fx) / den
                saida.append((p[0] + t * ex, p[1] + t * ey))
    return saida


def area(poli):
    return 0.5 * sum(poli[i][0] * poli[(i + 1) % len(poli)][1] - poli[(i + 1) % len(poli)][0] * poli[i][1] for i in range(len(poli)))


def anti_horario(poli):
    return poli if area(poli) > 0 else poli[::-1]


def simplificar(poli, tol=0.25):
    out = []
    for p in poli:
        if out and math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) < tol:
            continue
        out.append(p)
    if len(out) > 3 and math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) < tol:
        out.pop()
    return out


def ponto_no_poligono(p, poli):
    x, y = p
    d = False
    j = len(poli) - 1
    for i in range(len(poli)):
        xi, yi = poli[i]
        xj, yj = poli[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            d = not d
        j = i
    return d


def dist_poligono(p, poli):
    if ponto_no_poligono(p, poli):
        return 0.0
    mm = 1e9
    for a, b in zip(poli, poli[1:] + poli[:1]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
        mm = min(mm, math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
    return mm


def ret(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def ret_girado(cx, cy, w, d, ang):
    """Retângulo w × d centrado em (cx, cy), girado `ang` graus"""
    c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    return [(cx + c * u - s * v, cy + s * u + c * v) for u, v in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))]


LIVRE_POLIS = []   # (polígono, folga): onde não nasce árvore nem gente


def reservar(poli, folga=0.5):
    LIVRE_POLIS.append((poli, folga))


# ———————————————————————————————————————————————— materiais

def srgb_lin(h):
    h = h.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out


MATS = {}


def mat(nome, cor, rug=0.85, metal=0.0):
    """Material PBR nomeado (Principled → glTF metallicRoughness)"""
    if nome in MATS:
        return MATS[nome]
    mm = bpy.data.materials.new(nome)
    if mm.node_tree is None:
        mm.use_nodes = True
    nos = mm.node_tree.nodes
    b = nos.get("Principled BSDF") or nos.new("ShaderNodeBsdfPrincipled")
    b.inputs["Base Color"].default_value = (*srgb_lin(cor), 1.0)
    b.inputs["Roughness"].default_value = rug
    b.inputs["Metallic"].default_value = metal
    MATS[nome] = mm
    return mm


COR_TINTA = "#f7ead4"           # tinta branco-gelo quente sobre concreto armado (obra de 1965)
COR_TINTA_JANGADA = "#e4d3b5"


def criar_materiais():
    M = {}
    M["piso"] = mat("Mat_Chao_Calcadao", "#ddd6c8", 0.9)
    M["faixa_calc"] = mat("Mat_Chao_Calcadao_Faixa", "#c9b9a2", 0.9)
    M["asfalto"] = mat("Mat_Chao_Asfalto", "#4b4f56", 0.95)
    M["calcada"] = mat("Mat_Chao_Calcada", "#cfcabf", 0.92)
    M["grama"] = mat("Mat_Chao_Grama", "#6fa046", 0.95)
    M["areia"] = mat("Mat_Chao_Areia", "#ecdcae", 0.95)
    M["molhada"] = mat("Mat_Chao_Areia_Molhada", "#cfbb8c", 0.7)
    M["mar"] = mat("Mat_Agua_Mar", "#2d8a84", 0.22)        # trocado por fab.agua() no .tsx
    M["espuma"] = mat("Mat_Espuma", "#f6f8f6", 0.6)
    M["faixa"] = mat("Mat_Faixa_Branca", "#f2f0e8", 0.7)
    M["meiofio"] = mat("Mat_Meio_Fio", "#e4e0d6", 0.85)
    M["pedestal"] = mat("Mat_Concreto_Pedestal", "#7c766c", 0.88)
    M["pedestal_claro"] = mat("Mat_Concreto_Friso", "#a8a195", 0.84)
    M["placa_bronze"] = mat("Mat_Placa_Bronze", "#6e5a3c", 0.45, 0.55)
    M["tinta"] = mat("Mat_Tinta_Escultura", COR_TINTA, 0.58)
    M["tinta_jangada"] = mat("Mat_Tinta_Jangada", COR_TINTA_JANGADA, 0.68)
    M["poste"] = mat("Mat_Metal_Poste", "#4a5056", 0.45, 0.4)
    M["globo"] = mat("Mat_Luminaria", "#fbfaf4", 0.3)
    M["banco"] = mat("Mat_Concreto_Banco", "#c8c3b8", 0.8)
    M["madeira"] = mat("Mat_Madeira_Jangada", "#9a7650", 0.8)
    M["madeira_esc"] = mat("Mat_Madeira_Escura", "#6b4f35", 0.8)
    M["vela"] = mat("Mat_Vela_Jangada", "#f4efe2", 0.85)
    M["mureta"] = mat("Mat_Mureta", "#e9e3d6", 0.85)
    M["arbusto"] = mat("Mat_Arbusto", "#4b7e37", 0.88)
    M["cobertura"] = mat("Mat_Cobertura_Quiosque", "#6f7a80", 0.6, 0.2)
    M["sol_a"] = mat("Mat_Guarda_Sol_Vermelho", "#d8443a", 0.75)
    M["sol_b"] = mat("Mat_Guarda_Sol_Amarelo", "#f2c230", 0.75)
    return M


# ———————————————————————————————————————————————— construtor de malhas

class Peca:
    """Acumula geometria num bmesh com vários materiais e vira um objeto só (uma malha por peça do marco)"""

    def __init__(self, nome):
        self.nome = nome
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.mats = []

    def mi(self, mm):
        if mm not in self.mats:
            self.mats.append(mm)
        return self.mats.index(mm)

    def poli(self, pts, mm, liso=False):
        vs = [self.bm.verts.new(p) for p in pts]
        f = self.bm.faces.new(vs)
        f.material_index = self.mi(mm)
        f.smooth = liso
        return f

    def juntar(self, bm2, mm, M=None, liso=None):
        """Copia um bmesh temporário; `mm` é um material ou uma lista indexada pelo material_index da face"""
        if M is not None:
            bm2.transform(M)
        mp = {v: self.bm.verts.new(v.co) for v in bm2.verts}
        for f in bm2.faces:
            try:
                nf = self.bm.faces.new([mp[v] for v in f.verts])
            except ValueError:
                continue
            m_ = mm[min(f.material_index, len(mm) - 1)] if isinstance(mm, (list, tuple)) else mm
            nf.material_index = self.mi(m_)
            nf.smooth = f.smooth if liso is None else liso
        bm2.free()

    def criar(self):
        me = bpy.data.meshes.new(self.nome)
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-4)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        for mm in self.mats:
            me.materials.append(mm)
        ob = bpy.data.objects.new(self.nome, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def bm_caixa(sx, sy, sz, chanfro=0.0):
    """Caixa com base em z = 0, centrada em x/y, com as arestas chanfradas"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, (v.co.z + 0.5) * sz))
    if chanfro > 0 and min(sx, sy, sz) >= 0.12:
        c = min(chanfro, sx / 4, sy / 4, sz / 4)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=c, offset_type="OFFSET", segments=1, profile=0.5, affect="EDGES", clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def bm_prisma(pts, z0, z1, chanfro=0.0, mat_lados=1):
    """Prisma vertical da planta `pts`; topo e fundo com material 0, lados com `mat_lados`"""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z0)) for x, y in anti_horario(pts)]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in r["geom"] if isinstance(e, bmesh.types.BMVert)]:
        v.co.z = z1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if chanfro > 0:
        borda = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
        bmesh.ops.bevel(bm, geom=borda, offset=chanfro, offset_type="OFFSET", segments=1, profile=0.5, affect="EDGES", clamp_overlap=True)
    for fc in bm.faces:
        fc.material_index = 0 if abs(fc.normal.z) > 0.5 else mat_lados
    return bm


def bm_cilindro(r, h, n=16, r2=None, tampa=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=tampa, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bmesh.ops.translate(bm, vec=Vector((0, 0, h / 2)), verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def bm_torno(perfil, n=16):
    """Superfície de revolução fechada de um perfil [(r, z), ...] em volta do eixo z"""
    bm = bmesh.new()
    aneis = []
    for i in range(n):
        a = 2 * math.pi * i / n
        ca, sa = math.cos(a), math.sin(a)
        aneis.append([bm.verts.new((r * ca, r * sa, z)) if r > 1e-6 else None for r, z in perfil])
    polos = {j: bm.verts.new((0, 0, z)) for j, (r, z) in enumerate(perfil) if r <= 1e-6}
    for i in range(n):
        A, B = aneis[i], aneis[(i + 1) % n]
        for j in range(len(perfil) - 1):
            a0v, a1v, b0v, b1v = A[j], A[j + 1], B[j], B[j + 1]
            if a0v is None and a1v is None:
                continue
            if a0v is None:
                bm.faces.new([polos[j], b1v, a1v])
            elif a1v is None:
                bm.faces.new([a0v, b0v, polos[j + 1]])
            else:
                bm.faces.new([a0v, b0v, b1v, a1v])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def bm_esfera(r, sub=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    return bm


def T(x, y, z=0.0, giro=0.0):
    """Matriz: gira em volta de z (graus) e leva para (x, y, z)"""
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(giro), 4, "Z")


def alinhar(a, b):
    """Matriz que leva o eixo z (de 0 a |b − a|) para o segmento a → b"""
    a, b = Vector(a), Vector(b)
    d = b - a
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return Matrix.Translation(a) @ q.to_matrix().to_4x4()


def barra(P, a, b, esp, mm):
    """Perfil quadrado de a até b"""
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    if L < 1e-4:
        return
    bm = bm_caixa(esp, esp, L)
    P.juntar(bm, mm, alinhar(a, b))


def membro(ra, rb, L, n=10):
    """Cápsula cônica ao longo de z, de 0 a L (usada em paus da jangada, tornos e velas enroladas)"""
    perfil = [(0.0, -ra * 0.72), (ra * 0.62, -ra * 0.56), (ra * 0.95, -ra * 0.2), (ra, 0.0),
              (rb, L), (rb * 0.95, L + rb * 0.2), (rb * 0.62, L + rb * 0.56), (0.0, L + rb * 0.72)]
    return bm_torno(perfil, n)


def osso(P, mm, a, b, ra, rb, n=10):
    """Cápsula cônica de a até b (pontos do mundo)"""
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    if L < 1e-4:
        return
    P.juntar(membro(ra, rb, L, n), mm, alinhar(a, b), liso=True)


# ———————————————————————————————————————————————— modelagem escultórica orgânica (loft + remesh + smooth + decimate)

def catmull_rom_amostrar(pts, sub=3):
    """Subdivide uma lista de tuplas (Vector, *dados) com interpolação Catmull-Rom suave"""
    n = len(pts)
    if n < 2 or sub <= 1:
        return list(pts)
    out = []
    for i in range(n - 1):
        p0 = pts[max(0, i - 1)]
        p1 = pts[i]
        p2 = pts[i + 1]
        p3 = pts[min(n - 1, i + 2)]
        passos = sub if i < n - 2 else sub + 1
        for s in range(passos):
            t = s / sub
            t2, t3 = t * t, t * t * t

            def cr(a, b, c, d):
                return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)

            pos = cr(p0[0], p1[0], p2[0], p3[0])
            resto = tuple(max(0.004, cr(p0[k], p1[k], p2[k], p3[k])) for k in range(1, len(p1)))
            out.append((pos, *resto))
    return out


class EscultorOrganico:
    """
    Construtor de escultura monumental orgânica: acumula lofts anatômicos contínuos (troncos assimétricos,
    membros curvados em spline, crânios/rostos, mechas de cabelo esvoaçante, anatomia canina), funde todas
    as junções com Voxel Remesh, suaviza preservando volume (Corrective Smooth) e reduz com Decimate para
    uma malha manifold contínua, leve e 100% lisa — aspecto real de concreto moldado (Corbiniano Lins, 1965).
    """

    def __init__(self, M_mundo=None):
        self.bm = bmesh.new()
        self.M = Matrix.Identity(4) if M_mundo is None else M_mundo

    def _copiar(self, bm2, M_local=None):
        M_tot = self.M if M_local is None else (self.M @ M_local)
        bm2.transform(M_tot)
        mp = {v: self.bm.verts.new(v.co) for v in bm2.verts}
        for f in bm2.faces:
            try:
                self.bm.faces.new([mp[v] for v in f.verts])
            except ValueError:
                continue
        bm2.free()

    def elipsoide(self, centro, raios, rot_deg=(0.0, 0.0, 0.0), sub=3, M_local=None):
        """Volume elipsoidal orgânico (crânio, bacia, caixa torácica, deltoide, maçã do rosto)"""
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        rx, ry, rz = raios
        rot = Euler(tuple(math.radians(a) for a in rot_deg), "XYZ").to_matrix().to_4x4()
        mat_e = Matrix.Translation(Vector(centro)) @ rot @ Matrix.Diagonal((rx, ry, rz, 1.0))
        if M_local is not None:
            mat_e = M_local @ mat_e
        self._copiar(bm, mat_e)

    def loft_assimetrico(self, secoes, n=20, fechar=True, M_local=None):
        """
        Superfície fechada a partir de seções [(cx, cy, cz, rx_frente, rx_tras, ry, inclina_y_deg), ...].
        Permite esculpir coluna em S, peito, costas, glúteos, rosto e pescoço num único volume contínuo.
        """
        bm = bmesh.new()
        aneis = []
        for cx, cy, cz, rxf, rxt, ry, inc in secoes:
            c = Vector((cx, cy, cz))
            rm = Matrix.Rotation(math.radians(inc), 3, "Y")
            anel = []
            for i in range(n):
                ang = 2 * math.pi * i / n
                ca, sa = math.cos(ang), math.sin(ang)
                rx = rxf if ca >= 0 else rxt
                p = c + rm @ Vector((rx * ca, ry * sa, 0.0))
                anel.append(bm.verts.new(p))
            aneis.append(anel)
        for j in range(len(aneis) - 1):
            A, B = aneis[j], aneis[j + 1]
            for i in range(n):
                i2 = (i + 1) % n
                bm.faces.new([A[i], A[i2], B[i2], B[i]])
        if fechar and len(aneis) >= 2:
            c0 = Vector((secoes[0][0], secoes[0][1], secoes[0][2])) - Vector((0, 0, min(secoes[0][3], secoes[0][5]) * 0.45))
            p0 = bm.verts.new(c0)
            for i in range(n):
                bm.faces.new([p0, aneis[0][(i + 1) % n], aneis[0][i]])
            s1 = secoes[-1]
            c1 = Vector((s1[0], s1[1], s1[2])) + Vector((0, 0, min(s1[3], s1[5]) * 0.45))
            p1 = bm.verts.new(c1)
            for i in range(n):
                bm.faces.new([aneis[-1][i], aneis[-1][(i + 1) % n], p1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._copiar(bm, M_local)

    def tubo(self, pts, n=14, sub=3, ref=Vector((1, 0, 0)), M_local=None):
        """
        Tubo orgânico contínuo ao longo de `pts = [(Vector, rx, ry), ...]` (suavizado por Catmull-Rom),
        com cúpulas hemisféricas nas extremidades. Ideal para pernas, braços, cabelos, pescoço e cauda.
        """
        am = catmull_rom_amostrar([(Vector(p), rx, ry) for p, rx, ry in pts], sub=sub)
        bm = bmesh.new()
        m = len(am)
        aneis = []
        t_ant = None
        u_ant = None
        for idx, (p, rx, ry) in enumerate(am):
            if idx == 0:
                tang = (am[1][0] - p).normalized()
            elif idx == m - 1:
                tang = (p - am[m - 2][0]).normalized()
            else:
                tang = (am[idx + 1][0] - am[idx - 1][0]).normalized()
            if tang.length < 1e-6:
                tang = Vector((0, 0, 1))
            if u_ant is None:
                cand = ref - tang * ref.dot(tang)
                if cand.length < 1e-4:
                    alt = Vector((0, 1, 0)) if abs(tang.y) < 0.8 else Vector((0, 0, 1))
                    cand = alt - tang * alt.dot(tang)
                u = cand.normalized()
            else:
                # transporte paralelo de quadro (evita torção brusca em curvas 3D)
                q = t_ant.rotation_difference(tang)
                u = (q @ u_ant)
                u = (u - tang * u.dot(tang)).normalized()
            v = tang.cross(u).normalized()
            t_ant, u_ant = tang, u
            anel = []
            for i in range(n):
                ang = 2 * math.pi * i / n
                ca, sa = math.cos(ang), math.sin(ang)
                anel.append(bm.verts.new(p + u * (rx * ca) + v * (ry * sa)))
            aneis.append((anel, p, tang, rx, ry, u, v))
        for j in range(m - 1):
            A, B = aneis[j][0], aneis[j + 1][0]
            for i in range(n):
                i2 = (i + 1) % n
                bm.faces.new([A[i], A[i2], B[i2], B[i]])
        # cúpula inicial arredondada
        A0, p0, t0, rx0, ry0, u0, v0 = aneis[0]
        r_m0 = 0.5 * (rx0 + ry0)
        mid0 = [bm.verts.new(p0 - t0 * (r_m0 * 0.52) + u0 * (rx0 * 0.65 * math.cos(2 * math.pi * i / n)) + v0 * (ry0 * 0.65 * math.sin(2 * math.pi * i / n))) for i in range(n)]
        polo0 = bm.verts.new(p0 - t0 * (r_m0 * 0.82))
        for i in range(n):
            i2 = (i + 1) % n
            bm.faces.new([mid0[i], mid0[i2], A0[i2], A0[i]])
            bm.faces.new([polo0, mid0[i2], mid0[i]])
        # cúpula final arredondada
        A1, p1, t1, rx1, ry1, u1, v1 = aneis[-1]
        r_m1 = 0.5 * (rx1 + ry1)
        mid1 = [bm.verts.new(p1 + t1 * (r_m1 * 0.52) + u1 * (rx1 * 0.65 * math.cos(2 * math.pi * i / n)) + v1 * (ry1 * 0.65 * math.sin(2 * math.pi * i / n))) for i in range(n)]
        polo1 = bm.verts.new(p1 + t1 * (r_m1 * 0.82))
        for i in range(n):
            i2 = (i + 1) % n
            bm.faces.new([A1[i], A1[i2], mid1[i2], mid1[i]])
            bm.faces.new([mid1[i], mid1[i2], polo1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._copiar(bm, M_local)

    def finalizar(self, nome, voxel_size=0.042, smooth_iters=6, smooth_factor=0.55, alvo_tris=2600):
        """Funde via Voxel Remesh + Corrective Smooth + Decimate e devolve o bmesh orgânico limpo"""
        me = bpy.data.meshes.new(f"Tmp_{nome}")
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(f"Tmp_{nome}", me)
        bpy.context.scene.collection.objects.link(ob)

        # 1. Voxel Remesh: funde todas as partes em uma única malha contínua sem costuras nem geometria interna
        m_rem = ob.modifiers.new("Remesh", "REMESH")
        m_rem.mode = "VOXEL"
        m_rem.voxel_size = voxel_size
        m_rem.adaptivity = 0.0
        m_rem.use_smooth_shade = True

        # 2. Corrective Smooth: suaviza junções preservando volume anatômico
        m_cor = ob.modifiers.new("CorrectiveSmooth", "CORRECTIVE_SMOOTH")
        m_cor.factor = smooth_factor
        m_cor.iterations = smooth_iters
        m_cor.smooth_type = "LENGTH_WEIGHTED"
        m_cor.use_only_smooth = True

        # 3. Smooth leve final: elimina qualquer micro-facetamento de voxel
        m_sm = ob.modifiers.new("Smooth", "SMOOTH")
        m_sm.factor = 0.35
        m_sm.iterations = 2

        # Avalia contagem antes do Decimate para atingir orçamento exato
        deps = bpy.context.evaluated_depsgraph_get()
        ev = ob.evaluated_get(deps)
        me_pre = ev.to_mesh()
        n_tris_pre = sum(len(p.vertices) - 2 for p in me_pre.polygons)
        ev.to_mesh_clear()

        if n_tris_pre > alvo_tris and n_tris_pre > 0:
            m_dec = ob.modifiers.new("Decimate", "DECIMATE")
            m_dec.decimate_type = "COLLAPSE"
            m_dec.ratio = max(0.02, min(1.0, alvo_tris / n_tris_pre))

        deps = bpy.context.evaluated_depsgraph_get()
        ev = ob.evaluated_get(deps)
        me_fin = ev.to_mesh()
        bm_out = bmesh.new()
        bm_out.from_mesh(me_fin)
        ev.to_mesh_clear()

        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.meshes.remove(me, do_unlink=True)

        bmesh.ops.remove_doubles(bm_out, verts=bm_out.verts, dist=1e-4)
        bmesh.ops.recalc_face_normals(bm_out, faces=bm_out.faces)
        for f in bm_out.faces:
            f.smooth = True
        return bm_out


def esculpir_iracema(M_ira, Hi):
    """Iracema em pé, com a haste apoiada junto à figura."""
    S = EscultorOrganico(M_ira)
    H = Hi

    # ——— 1. TRONCO FEMININO CONTÍNUO (com leve tanga/drapeado modernista no quadril, curva lombar e busto integrado)
    # (cx, cy, cz, rx_frente, rx_tras, ry, inclina_y_deg)
    tronco = [
        (0.00 * H,  0.00 * H, 0.455 * H, 0.056 * H, 0.068 * H, 0.088 * H,  2.0),  # base bacia / drapeado
        (0.005 * H, 0.00 * H, 0.495 * H, 0.068 * H, 0.090 * H, 0.104 * H,  1.0),  # quadril largo (drapeado suave)
        (0.008 * H, 0.00 * H, 0.545 * H, 0.064 * H, 0.082 * H, 0.094 * H, -1.0),  # topo quadril / ilíaco
        (0.012 * H, 0.00 * H, 0.605 * H, 0.054 * H, 0.052 * H, 0.070 * H, -2.0),  # cintura fina + curva lombar
        (0.018 * H, 0.00 * H, 0.665 * H, 0.066 * H, 0.058 * H, 0.082 * H, -1.0),  # costelas
        (0.020 * H, 0.00 * H, 0.720 * H, 0.082 * H, 0.066 * H, 0.096 * H,  0.0),  # tórax / peito integrado
        (0.014 * H, 0.00 * H, 0.775 * H, 0.066 * H, 0.064 * H, 0.106 * H,  1.0),  # clavícula / ombros
        (0.008 * H, 0.00 * H, 0.812 * H, 0.044 * H, 0.048 * H, 0.064 * H,  0.0),  # base do pescoço / trapézio
        (0.010 * H, 0.00 * H, 0.865 * H, 0.032 * H, 0.034 * H, 0.034 * H, -2.0),  # pescoço alongado
    ]
    S.loft_assimetrico(tronco, n=22)

    # Peito feminino sutil em formato de gota fundido ao tórax (NUNCA esferas soltas: inclinado e imerso no peito!)
    for lado in (-1, 1):
        S.elipsoide((0.056 * H, lado * 0.040 * H, 0.715 * H), (0.046 * H, 0.038 * H, 0.048 * H), rot_deg=(0, 22, lado * -12), sub=3)

    # Drapeado / tanga indígena fluida descendo suavemente pelo quadril
    drapeado = [
        (0.002 * H, 0.00 * H, 0.420 * H, 0.066 * H, 0.072 * H, 0.098 * H, 2.0),
        (0.005 * H, 0.00 * H, 0.470 * H, 0.074 * H, 0.094 * H, 0.110 * H, 1.0),
        (0.008 * H, 0.00 * H, 0.535 * H, 0.068 * H, 0.084 * H, 0.098 * H, 0.0),
    ]
    S.loft_assimetrico(drapeado, n=20)

    # ——— 2. CABEÇA ESCULPIDA (altiva, perfil indígena nítido, olhando ligeiramente para cima/horizonte)
    M_cab = Matrix.Translation((0.016 * H, 0.0, 0.922 * H)) @ Matrix.Rotation(math.radians(10.0), 4, "Z") @ Matrix.Rotation(math.radians(-6.0), 4, "Y")
    cabeca = [
        (0.008 * H, 0.0, -0.056 * H, 0.044 * H, 0.030 * H, 0.032 * H, 0.0),   # queixo delicado
        (0.010 * H, 0.0, -0.028 * H, 0.056 * H, 0.044 * H, 0.042 * H, 0.0),   # boca / maxilar
        (0.010 * H, 0.0,  0.002 * H, 0.064 * H, 0.056 * H, 0.048 * H, 0.0),   # maçãs do rosto / base nariz
        (0.004 * H, 0.0,  0.032 * H, 0.058 * H, 0.062 * H, 0.050 * H, 0.0),   # testa / arcos
        (-0.004 * H, 0.0, 0.058 * H, 0.044 * H, 0.054 * H, 0.042 * H, 0.0),   # alto do crânio
    ]
    S.loft_assimetrico(cabeca, n=20, M_local=M_cab)
    # Ponte nasal esculpida (perfil firme)
    S.tubo([
        (Vector((0.052 * H, 0.0, 0.020 * H)), 0.012 * H, 0.010 * H),
        (Vector((0.070 * H, 0.0, -0.004 * H)), 0.012 * H, 0.011 * H),
        (Vector((0.056 * H, 0.0, -0.016 * H)), 0.010 * H, 0.011 * H),
    ], n=10, sub=2, M_local=M_cab)

    # ——— 3. CABELOS LONGOS ESVOAÇANTES (volume escultórico contínuo descendo em ondas pelas costas, sem encostar em Martim!)
    # Calota capilar recuada para deixar o rosto e a testa perfeitamente nítidos
    S.elipsoide((-0.024 * H, 0.0, 0.018 * H), (0.054 * H, 0.054 * H, 0.058 * H), rot_deg=(0, -14, 0), sub=3, M_local=M_cab)
    # 5 mechas fluidas descendo pelas costas e flutuando suavemente ao vento do mar (curva em S graciosa)
    mechas = [
        # (offset_y_ini, offset_y_meio, offset_y_fim, dx_extra, z_fim, rx, ry)
        ( 0.000,  0.000,  0.000, -0.015, 0.425, 0.028, 0.046),  # massa central descendo até a cintura
        ( 0.028,  0.042,  0.040,  0.004, 0.465, 0.023, 0.034),  # mecha lateral esquerda
        (-0.028, -0.040, -0.038,  0.002, 0.485, 0.022, 0.032),  # mecha lateral direita
        ( 0.015,  0.022,  0.015, -0.032, 0.440, 0.020, 0.030),  # onda superior ao vento
        (-0.015, -0.020, -0.018, -0.028, 0.460, 0.019, 0.028),  # onda secundária
    ]
    for yi, ym, yf, dx, zf, rx, ry in mechas:
        pts_c = [
            (Vector((-0.026 * H, yi * H, 0.935 * H)), rx * 0.92 * H, ry * 0.95 * H),
            (Vector((-0.056 * H, yi * 1.05 * H, 0.855 * H)), rx * 1.08 * H, ry * 1.08 * H),
            (Vector(((-0.088 + dx * 0.4) * H, ym * H, 0.745 * H)), rx * 1.05 * H, ry * 1.12 * H),
            (Vector(((-0.112 + dx * 0.8) * H, ym * 1.05 * H, 0.620 * H)), rx * 0.90 * H, ry * 0.98 * H),
            (Vector(((-0.142 + dx * 1.1) * H, yf * H, (zf + 0.07) * H)), rx * 0.64 * H, ry * 0.74 * H),
            (Vector(((-0.165 + dx * 1.2) * H, yf * 1.05 * H, zf * H)), rx * 0.28 * H, ry * 0.36 * H),
        ]
        S.tubo(pts_c, n=12, sub=3)

    # ——— 4. PERNAS LONGAS E ELEGANTES (contrapposto clássico com pés firmes nos paus da jangada)
    # Perna esquerda (+y, firme de apoio)
    S.tubo([
        (Vector((-0.004 * H,  0.056 * H, 0.485 * H)), 0.064 * H, 0.060 * H),  # quadril
        (Vector(( 0.012 * H,  0.058 * H, 0.365 * H)), 0.056 * H, 0.052 * H),  # meio coxa
        (Vector(( 0.018 * H,  0.056 * H, 0.255 * H)), 0.042 * H, 0.040 * H),  # joelho
        (Vector(( 0.002 * H,  0.055 * H, 0.165 * H)), 0.044 * H, 0.039 * H),  # panturrilha
        (Vector(( 0.004 * H,  0.055 * H, 0.055 * H)), 0.028 * H, 0.027 * H),  # tornozelo
        (Vector(( 0.010 * H,  0.055 * H, 0.012 * H)), 0.032 * H, 0.028 * H),  # calcanhar
    ], n=14, sub=3)
    # Pé esquerdo apoiado na jangada
    S.tubo([
        (Vector((-0.012 * H, 0.055 * H, 0.016 * H)), 0.022 * H, 0.026 * H),
        (Vector(( 0.052 * H, 0.058 * H, 0.014 * H)), 0.020 * H, 0.030 * H),
        (Vector(( 0.098 * H, 0.060 * H, 0.010 * H)), 0.014 * H, 0.026 * H),
    ], n=10, sub=2, ref=Vector((0, 0, 1)))

    # Perna direita (-y, levemente adiantada em contrapposto)
    S.tubo([
        (Vector(( 0.004 * H, -0.056 * H, 0.485 * H)), 0.064 * H, 0.060 * H),  # quadril
        (Vector(( 0.042 * H, -0.060 * H, 0.370 * H)), 0.056 * H, 0.052 * H),  # coxa adiantada
        (Vector(( 0.072 * H, -0.058 * H, 0.255 * H)), 0.042 * H, 0.040 * H),  # joelho levemente flexionado
        (Vector(( 0.056 * H, -0.056 * H, 0.160 * H)), 0.044 * H, 0.039 * H),  # panturrilha
        (Vector(( 0.058 * H, -0.056 * H, 0.052 * H)), 0.028 * H, 0.027 * H),  # tornozelo
        (Vector(( 0.062 * H, -0.056 * H, 0.012 * H)), 0.032 * H, 0.028 * H),  # calcanhar
    ], n=14, sub=3)
    # Pé direito apoiado na jangada
    S.tubo([
        (Vector(( 0.042 * H, -0.056 * H, 0.016 * H)), 0.022 * H, 0.026 * H),
        (Vector(( 0.106 * H, -0.060 * H, 0.014 * H)), 0.020 * H, 0.030 * H),
        (Vector(( 0.150 * H, -0.062 * H, 0.010 * H)), 0.014 * H, 0.026 * H),
    ], n=10, sub=2, ref=Vector((0, 0, 1)))

    # ——— 5. BRAÇO ESQUERDO (+y, ERGUIDO SEGURANDO A LANÇA INDÍGENA)
    mao_lanca_loc = Vector((0.115 * H, 0.210 * H, 0.885 * H))
    S.elipsoide((0.012 * H, 0.098 * H, 0.772 * H), (0.040 * H, 0.042 * H, 0.042 * H), sub=2)  # deltoide suave
    S.tubo([
        (Vector((0.012 * H, 0.096 * H, 0.772 * H)), 0.036 * H, 0.036 * H),    # ombro
        (Vector((0.032 * H, 0.158 * H, 0.728 * H)), 0.031 * H, 0.030 * H),    # bíceps
        (Vector((0.062 * H, 0.195 * H, 0.722 * H)), 0.028 * H, 0.028 * H),    # cotovelo dobrado
        (Vector((0.092 * H, 0.205 * H, 0.805 * H)), 0.026 * H, 0.025 * H),    # antebraço subindo
        (mao_lanca_loc,                              0.025 * H, 0.026 * H),    # punho/mão envolvendo a lança
    ], n=12, sub=3)

    # Braço direito junto à cintura.
    S.tubo([
        (Vector((0.014 * H, -0.096 * H, 0.770 * H)), 0.036 * H, 0.036 * H),
        (Vector((0.036 * H, -0.142 * H, 0.670 * H)), 0.031 * H, 0.030 * H),
        (Vector((0.063 * H, -0.140 * H, 0.594 * H)), 0.028 * H, 0.028 * H),
        (Vector((0.080 * H, -0.100 * H, 0.533 * H)), 0.026 * H, 0.026 * H),
        (Vector((0.071 * H, -0.068 * H, 0.508 * H)), 0.024 * H, 0.025 * H),
    ], n=12, sub=3)

    bm_out = S.finalizar("Iracema", voxel_size=0.036, smooth_iters=6, smooth_factor=0.52, alvo_tris=2800)
    pe_lanca = M_ira @ Vector((mao_lanca_loc.x - 0.16 * H, mao_lanca_loc.y, -0.02))
    topo_lanca = M_ira @ Vector((mao_lanca_loc.x + 0.09 * H, mao_lanca_loc.y, 1.33 * H))
    return bm_out, pe_lanca, topo_lanca


def esculpir_moacir(M_moa, H):
    """Moacir sentado no cesto na jangada, entre as pernas de Martim."""
    S = EscultorOrganico()
    bebe_tronco = [
        (-0.004 * H, 0.0, -0.068 * H, 0.034 * H, 0.036 * H, 0.040 * H, 0.0),   # base assentada no cesto
        ( 0.004 * H, 0.0, -0.028 * H, 0.040 * H, 0.034 * H, 0.042 * H, 0.0),   # barriguinha de bebê
        ( 0.002 * H, 0.0,  0.022 * H, 0.038 * H, 0.034 * H, 0.042 * H, 0.0),   # peito
        ( 0.000 * H, 0.0,  0.056 * H, 0.025 * H, 0.025 * H, 0.028 * H, 0.0),   # pescocinho
    ]
    S.loft_assimetrico(bebe_tronco, n=16, M_local=M_moa)
    # Cabeça de Moacir
    S.elipsoide((0.012 * H, 0.0, 0.104 * H), (0.046 * H, 0.044 * H, 0.048 * H), rot_deg=(0, -6, 0), sub=3, M_local=M_moa)
    # Narizinho suave do bebê
    S.elipsoide((0.052 * H, 0.0, 0.100 * H), (0.012 * H, 0.010 * H, 0.012 * H), sub=2, M_local=M_moa)
    # Pernas dobradas dentro do cesto
    for lado in (-1, 1):
        S.tubo([
            (Vector(( 0.002 * H, lado * 0.026 * H, -0.055 * H)), 0.023 * H, 0.023 * H),
            (Vector(( 0.048 * H, lado * 0.034 * H, -0.072 * H)), 0.020 * H, 0.020 * H),
            (Vector(( 0.042 * H, lado * 0.030 * H, -0.122 * H)), 0.016 * H, 0.016 * H),
        ], n=10, sub=2, M_local=M_moa)
    # Braço esquerdo junto à borda
    S.tubo([
        (Vector(( 0.004 * H,  0.038 * H, 0.042 * H)), 0.017 * H, 0.017 * H),
        (Vector((-0.032 * H,  0.055 * H, 0.068 * H)), 0.015 * H, 0.015 * H),
        (Vector((-0.055 * H,  0.025 * H, 0.088 * H)), 0.014 * H, 0.014 * H),
    ], n=10, sub=2, M_local=M_moa)
    # Braço direito voltado para a borda
    S.tubo([
        (Vector(( 0.008 * H, -0.038 * H, 0.042 * H)), 0.017 * H, 0.017 * H),
        (Vector(( 0.048 * H, -0.052 * H, 0.040 * H)), 0.015 * H, 0.015 * H),
        (Vector(( 0.082 * H, -0.042 * H, 0.052 * H)), 0.014 * H, 0.014 * H),
    ], n=10, sub=2, M_local=M_moa)

    return S.finalizar("Moacir", voxel_size=0.025, smooth_iters=4, smooth_factor=0.48, alvo_tris=800)


def esculpir_martim(M_mart, Hm):
    """Martim sentado na jangada, com as pernas à frente em volta de Moacir."""
    rebaixo = 0.16 * Hm
    assento = M_mart @ T(0, 0, -rebaixo)
    S = EscultorOrganico(assento)
    H = Hm

    tronco = [
        (-0.08 * H, 0.0, 0.225 * H, 0.072 * H, 0.080 * H, 0.098 * H, 12.0),   # bacia / calção curto
        (-0.05 * H, 0.0, 0.285 * H, 0.076 * H, 0.078 * H, 0.096 * H, 14.0),   # quadril alto
        ( 0.00 * H, 0.0, 0.355 * H, 0.070 * H, 0.068 * H, 0.090 * H, 16.0),   # abdômen / lombar
        ( 0.05 * H, 0.0, 0.435 * H, 0.086 * H, 0.080 * H, 0.112 * H, 18.0),   # peitoral robusto
        ( 0.09 * H, 0.0, 0.505 * H, 0.080 * H, 0.082 * H, 0.128 * H, 16.0),   # ombros largos
        ( 0.10 * H, 0.0, 0.545 * H, 0.056 * H, 0.060 * H, 0.078 * H, 10.0),   # trapézio / base pescoço
        ( 0.12 * H, 0.0, 0.595 * H, 0.040 * H, 0.042 * H, 0.042 * H,  6.0),   # pescoço forte
    ]
    S.loft_assimetrico(tronco, n=22)

    # Peitoral e dorso masculino esculpidos
    for lado in (-1, 1):
        S.elipsoide((0.082 * H, lado * 0.052 * H, 0.460 * H), (0.046 * H, 0.052 * H, 0.048 * H), rot_deg=(0, 14, 0), sub=2)

    # ——— 2. CABEÇA MASCULINA (guerreiro português: queixo firme/barba estilizada, cabelo curto moldado, olhar erguido para Iracema)
    M_cab = Matrix.Translation((0.140 * H, 0.0, 0.652 * H)) @ Matrix.Rotation(math.radians(-6.0), 4, "Z") @ Matrix.Rotation(math.radians(-8.0), 4, "Y")
    cabeca = [
        (0.012 * H, 0.0, -0.062 * H, 0.048 * H, 0.036 * H, 0.038 * H, 0.0),   # queixo / barba curta
        (0.012 * H, 0.0, -0.032 * H, 0.060 * H, 0.050 * H, 0.048 * H, 0.0),   # mandíbula
        (0.010 * H, 0.0,  0.002 * H, 0.066 * H, 0.062 * H, 0.054 * H, 0.0),   # face / maçãs
        (0.004 * H, 0.0,  0.035 * H, 0.062 * H, 0.068 * H, 0.056 * H, 0.0),   # testa / sobrancelha
        (-0.006 * H, 0.0, 0.064 * H, 0.048 * H, 0.058 * H, 0.046 * H, 0.0),   # topo crânio
    ]
    S.loft_assimetrico(cabeca, n=20, M_local=M_cab)
    # Cabelo curto volumoso esculpido (coroa + nuca)
    S.elipsoide((-0.014 * H, 0.0, 0.026 * H), (0.064 * H, 0.060 * H, 0.062 * H), rot_deg=(0, -10, 0), sub=3, M_local=M_cab)
    # Nariz esculpido
    S.tubo([
        (Vector((0.054 * H, 0.0, 0.018 * H)), 0.014 * H, 0.012 * H),
        (Vector((0.072 * H, 0.0, -0.008 * H)), 0.014 * H, 0.013 * H),
        (Vector((0.058 * H, 0.0, -0.018 * H)), 0.012 * H, 0.013 * H),
    ], n=10, sub=2, M_local=M_cab)

    # Apoie as coxas e os pés na jangada, com um espaço central para o cesto.
    for lado in (-1, 1):
        S.tubo([
            (Vector((-0.075 * H, lado * 0.061 * H, rebaixo + 0.082 * H)), 0.070 * H, 0.067 * H),
            (Vector(( 0.025 * H, lado * 0.107 * H, rebaixo + 0.074 * H)), 0.062 * H, 0.058 * H),
            (Vector(( 0.158 * H, lado * 0.132 * H, rebaixo + 0.056 * H)), 0.048 * H, 0.047 * H),
            (Vector(( 0.254 * H, lado * 0.132 * H, rebaixo + 0.038 * H)), 0.042 * H, 0.040 * H),
            (Vector(( 0.350 * H, lado * 0.128 * H, rebaixo + 0.027 * H)), 0.030 * H, 0.029 * H),
            (Vector(( 0.398 * H, lado * 0.126 * H, rebaixo + 0.025 * H)), 0.020 * H, 0.029 * H),
        ], n=14, sub=3)

    mao_sup_loc = Vector((0.185 * H, -0.105 * H, 0.455 * H))
    mao_inf_loc = Vector((0.055 * H, -0.195 * H, 0.305 * H))

    S.elipsoide((0.085 * H,  0.118 * H, 0.502 * H), (0.048 * H, 0.048 * H, 0.048 * H), sub=2)
    S.tubo([
        (Vector((0.085 * H,  0.118 * H, 0.502 * H)), 0.042 * H, 0.042 * H),   # ombro esquerdo
        (Vector((0.145 * H,  0.112 * H, 0.435 * H)), 0.038 * H, 0.036 * H),   # bíceps
        (Vector((0.185 * H,  0.045 * H, 0.415 * H)), 0.034 * H, 0.034 * H),   # cotovelo
        (Vector((0.195 * H, -0.035 * H, 0.435 * H)), 0.032 * H, 0.030 * H),   # antebraço cruzando
        (mao_sup_loc,                                0.030 * H, 0.030 * H),   # mão superior no remo
    ], n=12, sub=3)

    S.elipsoide((0.085 * H, -0.118 * H, 0.502 * H), (0.048 * H, 0.048 * H, 0.048 * H), sub=2)
    S.tubo([
        (Vector((0.085 * H, -0.118 * H, 0.502 * H)), 0.042 * H, 0.042 * H),   # ombro direito
        (Vector((0.055 * H, -0.175 * H, 0.415 * H)), 0.038 * H, 0.036 * H),   # bíceps descendo
        (Vector((0.035 * H, -0.195 * H, 0.365 * H)), 0.034 * H, 0.034 * H),   # cotovelo
        (mao_inf_loc,                                0.030 * H, 0.030 * H),   # mão inferior no remo
    ], n=12, sub=3)

    bm_out = S.finalizar("Martim", voxel_size=0.042, smooth_iters=6, smooth_factor=0.55, alvo_tris=2500)
    return bm_out, assento @ mao_sup_loc, assento @ mao_inf_loc


def esculpir_japi(M_japi, Hj=1.78):
    """
    Cão Japi esculpido organicamente em postura SENTADA EM ALERTA na proa da jangada,
    focinho voltado para o mar/horizonte (silhueta canina contínua e musculosa, nunca cilindro sobre palitos).
    """
    S = EscultorOrganico(M_japi)
    s = Hj / 1.78  # escala unitária com Hj ≈ 1.78 m de altura sentado

    # ——— 1. CORPO CANINO CONTÍNUO (da garupa apoiada nos paus subindo até o peito alto e pescoço arqueado)
    S.tubo([
        (Vector((-0.44 * s, 0.0, 0.24 * s)), 0.22 * s, 0.23 * s),   # garupa apoiada na jangada
        (Vector((-0.24 * s, 0.0, 0.46 * s)), 0.25 * s, 0.24 * s),   # lombo
        (Vector(( 0.00 * s, 0.0, 0.72 * s)), 0.28 * s, 0.24 * s),   # costelas
        (Vector(( 0.22 * s, 0.0, 0.96 * s)), 0.30 * s, 0.25 * s),   # peito profundo e largo
        (Vector(( 0.34 * s, 0.0, 1.22 * s)), 0.20 * s, 0.17 * s),   # base do pescoço
        (Vector(( 0.42 * s, 0.0, 1.44 * s)), 0.16 * s, 0.14 * s),   # pescoço alto / nuca
    ], n=16, sub=3, ref=Vector((1, 0, 0)))

    # Peito saliente à frente (proa do tórax canino)
    S.elipsoide((0.30 * s, 0.0, 0.88 * s), (0.24 * s, 0.22 * s, 0.26 * s), rot_deg=(0, -25, 0), sub=3)

    # ——— 2. CABEÇA CANINA ESCULPIDA (crânio, focinho afinado com stop suave, mandíbula e orelhas alertas)
    S.elipsoide((0.48 * s, 0.0, 1.50 * s), (0.21 * s, 0.16 * s, 0.17 * s), rot_deg=(0, 8, 0), sub=3)
    # Focinho longo e elegante apontado para o horizonte
    S.tubo([
        (Vector((0.54 * s, 0.0, 1.48 * s)), 0.13 * s, 0.12 * s),
        (Vector((0.74 * s, 0.0, 1.44 * s)), 0.095 * s, 0.090 * s),
        (Vector((0.90 * s, 0.0, 1.41 * s)), 0.068 * s, 0.068 * s),
    ], n=12, sub=2, ref=Vector((0, 0, 1)))
    # Orelhas pontiagudas orgânicas em alerta
    for lado in (-1, 1):
        S.tubo([
            (Vector((0.40 * s, lado * 0.12 * s, 1.60 * s)), 0.062 * s, 0.042 * s),
            (Vector((0.38 * s, lado * 0.16 * s, 1.74 * s)), 0.042 * s, 0.028 * s),
            (Vector((0.40 * s, lado * 0.17 * s, 1.84 * s)), 0.018 * s, 0.016 * s),
        ], n=10, sub=2, ref=Vector((1, 0, 0)))

    # ——— 3. PATAS DIANTEIRAS (ombros musculosos descendo firmes até as patas apoiadas nos paus)
    for lado in (-1, 1):
        S.tubo([
            (Vector((0.28 * s, lado * 0.18 * s, 0.90 * s)), 0.115 * s, 0.095 * s),  # ombro
            (Vector((0.36 * s, lado * 0.17 * s, 0.56 * s)), 0.088 * s, 0.078 * s),  # antebraço
            (Vector((0.42 * s, lado * 0.16 * s, 0.16 * s)), 0.068 * s, 0.064 * s),  # canela
            (Vector((0.46 * s, lado * 0.16 * s, 0.04 * s)), 0.075 * s, 0.072 * s),  # pata dianteira
            (Vector((0.55 * s, lado * 0.16 * s, 0.03 * s)), 0.055 * s, 0.065 * s),  # dedos apoiados
        ], n=12, sub=3)

    # ——— 4. COXAS TRASEIRAS DOBRADAS (silhueta clássica de cão sentado)
    for lado in (-1, 1):
        S.elipsoide((-0.26 * s, lado * 0.20 * s, 0.34 * s), (0.24 * s, 0.13 * s, 0.22 * s), rot_deg=(0, 28, 0), sub=3)
        S.tubo([
            (Vector((-0.34 * s, lado * 0.20 * s, 0.24 * s)), 0.11 * s, 0.09 * s),   # jarrete dobrado
            (Vector((-0.14 * s, lado * 0.21 * s, 0.10 * s)), 0.075 * s, 0.070 * s), # metatarso no convés
            (Vector(( 0.04 * s, lado * 0.21 * s, 0.05 * s)), 0.070 * s, 0.070 * s), # pata traseira apoiada
        ], n=10, sub=2, ref=Vector((0, 0, 1)))

    # ——— 5. CAUDA ESCULPIDA CURVADA JUNTO À GARUPA SOBRE A JANGADA
    S.tubo([
        (Vector((-0.54 * s,  0.00 * s, 0.20 * s)), 0.085 * s, 0.085 * s),
        (Vector((-0.78 * s, -0.06 * s, 0.18 * s)), 0.068 * s, 0.068 * s),
        (Vector((-0.94 * s, -0.18 * s, 0.26 * s)), 0.052 * s, 0.052 * s),
        (Vector((-0.98 * s, -0.24 * s, 0.42 * s)), 0.036 * s, 0.036 * s),
    ], n=10, sub=3)

    return S.finalizar("Japi", voxel_size=0.034, smooth_iters=5, smooth_factor=0.52, alvo_tris=1400)


def escultura(M):
    """
    O conjunto de José Corbiniano Lins (1965): pedestal de concreto armado com 3 degraus/frisos, jangada de 6 paus
    roliços com folga generosa nas bordas do pedestal, e as 4 figuras esculpidas organicamente (Iracema protagonista
    vertical com a haste, Martim sentado, Moacir no cesto e Japi na jangada).
    """
    Ped = Peca("Pedestal_Escultura")
    Jan = Peca("Escultura_Jangada")
    Fig = Peca("Escultura_Figuras")
    cx, cy = 0.0, 0.0
    R = T(cx, cy, Z0, EIXO)

    # ——— 1. PEDESTAL DE CONCRETO (3 níveis com chanfro, folga confortável para a jangada e placa memorial na frente)
    Ped.juntar(bm_caixa(14.8, 6.6, 0.36, 0.07), M["pedestal_claro"], R)
    Ped.juntar(bm_caixa(13.5, 5.3, H_PED - 0.36 - 0.17, 0.12), M["pedestal"], R @ T(0, 0, 0.36))
    Ped.juntar(bm_caixa(14.0, 5.8, 0.17, 0.05), M["pedestal_claro"], R @ T(0, 0, H_PED - 0.17))
    # Placa memorial de bronze na face sul (voltada para o calçadão e as câmeras)
    Ped.juntar(bm_caixa(1.6, 0.08, 0.46, 0.02), M["placa_bronze"], R @ T(0.0, -2.66, 0.56))
    reservar(ret_girado(cx, cy, 14.8, 6.6, EIXO), 0.7)

    zt = H_PED

    # ——— 2. JANGADA DE 6 PAUS ROLIÇOS (piúba), centralizada com > 2,0 m de folga em ambas as extremidades do pedestal
    tinta_j = M["tinta_jangada"]
    rr = 0.24
    for v in (-1.25, -0.75, -0.25, 0.25, 0.75, 1.25):
        meio = abs(v) < 0.4
        u0 = -4.65 + (0.20 if abs(v) > 1.0 else 0.0)
        u1 = 2.65 if meio else (2.35 if abs(v) < 1.0 else 1.95)
        u2 = 4.85 if meio else (4.35 if abs(v) < 1.0 else 3.70)
        osso(Jan, tinta_j, R @ Vector((u0, v, zt + rr)), R @ Vector((u1, v, zt + rr)), rr, rr * 0.96, 10)
        osso(Jan, tinta_j, R @ Vector((u1, v, zt + rr)), R @ Vector((u2, v * 0.82, zt + rr + 0.58)), rr * 0.96, rr * 0.56, 10)
    zd = zt + 2 * rr - 0.04  # convés (topo dos paus: ~1.89 m acima de Z0)
    # Três travessas/tornos prendendo os seis paus
    for u in (-3.55, -0.75, 1.95):
        osso(Jan, tinta_j, R @ Vector((u, -1.52, zd - 0.04)), R @ Vector((u, 1.52, zd - 0.04)), 0.11, 0.11, 8)
    # Banco de vela na proa e banco do mestre na popa
    Jan.juntar(bm_caixa(0.46, 2.1, 0.36, 0.05), tinta_j, R @ T(1.95, 0.0, zd - 0.04))
    Jan.juntar(bm_caixa(0.58, 1.4, 0.26, 0.05), tinta_j, R @ T(-4.10, 0.0, zd - 0.04))

    # ——— 3. IRACEMA, em pé, protagonista mais alta
    Hi = 5.45
    Mi = R @ T(0.60, 0.12, zd - 0.04, -14.0)
    bm_ira, pe_lanca, topo_lanca = esculpir_iracema(Mi, Hi)
    Fig.juntar(bm_ira, M["tinta"], liso=True)

    # Lança indígena (haste longa + ponta foliácea esculpida, na peça da jangada para manter arestas nítidas)
    osso(Jan, M["tinta"], pe_lanca, topo_lanca, 0.062, 0.052, 10)
    ponta = bm_torno([(0.0, 0.0), (0.14, 0.18), (0.17, 0.42), (0.0, 1.12)], 8)
    ponta.transform(Matrix.Diagonal((0.42, 1.0, 1.0, 1.0)))
    Jan.juntar(ponta, M["tinta"], alinhar(topo_lanca, topo_lanca + (topo_lanca - pe_lanca)), liso=False)

    # ——— 4. MARTIM SOARES MORENO, sentado, com Moacir no cesto entre as pernas
    Hm = 5.35
    Mm = R @ T(-2.45, -0.04, zd - 0.04, 4.0)
    bm_mart, m_sup, m_inf = esculpir_martim(Mm, Hm)
    Fig.juntar(bm_mart, M["tinta"], liso=True)
    Mc = Mm @ T(0.74, 0.015)
    cesta = bm_torno([(0, 0), (0.34, 0), (0.44, 0.12), (0.48, 0.46),
                      (0.46, 0.49), (0.39, 0.49), (0.38, 0.43), (0.29, 0.12), (0, 0.12)], 16)
    Jan.juntar(cesta, M["tinta"], Mc, liso=True)
    bm_moacir = esculpir_moacir(Mc @ T(0, 0, 0.45, -12), Hi * 0.68)
    Fig.juntar(bm_moacir, M["tinta"], liso=True)


    # Remo de governo (passa exatamente pelas duas mãos de Martim até a pá apoiada junto à popa, dentro do pedestal!)
    d_remo = (m_inf - m_sup).normalized()
    topo_remo = m_sup - d_remo * 0.58
    # Calcula ponto onde a linha do remo chega perto da altura do topo do pedestal (zt + 0.18)
    z_alvo_pa = Z0 + zt + 0.18
    t_pa = (z_alvo_pa - m_sup.z) / d_remo.z if abs(d_remo.z) > 1e-4 else 3.2
    t_pa = max(2.2, min(4.2, t_pa))
    pa_remo = m_sup + d_remo * t_pa
    osso(Jan, M["tinta"], topo_remo, pa_remo - d_remo * 1.15, 0.068, 0.082, 10)
    blade = bm_torno([(0.0, -0.04), (0.38, 0.12), (0.42, 1.10), (0.18, 1.75), (0.082, 2.00)], 10)
    blade.transform(Matrix.Diagonal((0.18, 1.0, 1.0, 1.0)))
    q_pa = Vector((0, 0, 1)).rotation_difference(-d_remo)
    Jan.juntar(blade, M["tinta"], Matrix.Translation(pa_remo) @ q_pa.to_matrix().to_4x4(), liso=False)

    # ——— 5. CÃO JAPI (esculpido organicamente, sentado em alerta na proa da jangada)
    Mj = R @ T(3.20, -0.02, zd + 0.08, 2.0)
    bm_japi = esculpir_japi(Mj, Hj=1.78)
    Fig.juntar(bm_japi, M["tinta"], liso=True)

    objs = [Ped.criar(), Jan.criar(), Fig.criar()]
    z_topo = topo_lanca.z + 1.12
    return objs, z_topo


# ———————————————————————————————————————————————— chão: calçada, avenida, calçadão, canteiro, areia e mar

def faixa_av(y_fn, meia, x0=-40, x1=40, n=20):
    pts = []
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        pts.append((x, y_fn(x) - meia))
    for i in range(n, -1, -1):
        x = x0 + (x1 - x0) * i / n
        pts.append((x, y_fn(x) + meia))
    return pts


def linha_mar(x):
    """Linha d'água levemente ondulada"""
    return Y_MAR + 0.8 * math.sin(x * 0.15 + 0.4) + 0.35 * math.sin(x * 0.41)


def chao(M):
    """Disco de piso, a Av. Beira-Mar com faixas e a zebra, a praça do calçadão, o canteiro, a areia e o mar"""
    g = Peca("Chao_Base")
    g.juntar(bm_prisma(circulo(96, RAIO), 0.0, Z0, 0.03, mat_lados=1), [M["piso"], M["meiofio"]])
    g.criar()
    pisos = Peca("Chao_Pisos")

    def placa(poli, mm, z=0.012, lados=None):
        poli = simplificar(recortar_no_disco(poli, RAIO - 0.15), 0.06)
        if len(poli) >= 3:
            pisos.juntar(bm_prisma(poli, Z0 - 0.01, Z0 + z, 0.0, mat_lados=1), [mm, lados or mm])
        return poli

    # calçada do lado dos prédios (sul) e a avenida
    placa(faixa_av(lambda x: av_y(x) - AV_MEIA - 8, 8), M["calcada"], 0.14, M["meiofio"])
    placa(faixa_av(av_y, AV_MEIA), M["asfalto"], 0.006)
    # meio-fio do lado do calçadão
    placa(faixa_av(lambda x: av_y(x) + AV_MEIA + 0.15, 0.15), M["meiofio"], 0.15)
    # faixas tracejadas entre os sentidos
    for i in range(-20, 20):
        x0, x1 = i * 3.6, i * 3.6 + 2.0
        if x0 < X_ZEBRA + 2.5 and x1 > X_ZEBRA - 2.5:
            continue
        placa([(x0, av_y(x0) - 0.07), (x1, av_y(x1) - 0.07), (x1, av_y(x1) + 0.07), (x0, av_y(x0) + 0.07)], M["faixa"], 0.012)
    # zebra da travessia (OSM: crossing=uncontrolled, crossing:markings=zebra)
    for k in range(-5, 6):
        xa = X_ZEBRA + k * 0.85
        ya0, ya1 = av_y(xa) - AV_MEIA + 0.3, av_y(xa) + AV_MEIA - 0.3
        placa([(xa - 0.22, ya0), (xa + 0.22, ya0), (xa + 0.22, ya1), (xa - 0.22, ya1)], M["faixa"], 0.014)
    # faixas de piso mais escuro no calçadão
    placa(faixa_av(lambda x: 9.6 + 0.05 * x, 1.6), M["faixa_calc"], 0.016)
    placa(faixa_av(lambda x: av_y(x) + AV_MEIA + 1.6, 1.1), M["faixa_calc"], 0.016)
    # canteiro de grama em volta do monumento (OSM landuse=grass), com meio-fio
    can = ret_girado(*CANTEIRO_C, *CANTEIRO, EIXO)
    pisos.juntar(bm_prisma(can, Z0 - 0.01, Z0 + 0.16, 0.06, mat_lados=1), [M["meiofio"], M["meiofio"]])
    pisos.juntar(bm_prisma(ret_girado(*CANTEIRO_C, CANTEIRO[0] - 0.5, CANTEIRO[1] - 0.5, EIXO), Z0 + 0.1, Z0 + 0.19, 0.0, mat_lados=1), [M["grama"], M["grama"]])
    reservar(can, 0.5)
    # degrau do calçadão para a areia
    meia = math.sqrt(max(0.0, (RAIO - 0.3) ** 2 - Y_PRAIA ** 2))
    pisos.juntar(bm_caixa(2 * meia, 0.4, 0.3), M["mureta"], T(0, Y_PRAIA - 0.15, Z0 - 0.01))
    # areia (seca e molhada) e mar até a borda norte
    n = 40
    xs = [-36 + 72 * i / n for i in range(n + 1)]
    placa([(x, Y_PRAIA) for x in xs] + [(x, linha_mar(x) - 1.5) for x in reversed(xs)], M["areia"], 0.03)
    placa([(x, linha_mar(x) - 1.5) for x in xs] + [(x, linha_mar(x)) for x in reversed(xs)], M["molhada"], 0.026)
    placa([(x, linha_mar(x)) for x in xs] + [(x, 40) for x in reversed(xs)], M["mar"], 0.016)
    reservar(faixa_av(av_y, AV_MEIA + 0.4), 0.0)
    reservar([(x, Y_PRAIA - 0.4) for x in xs] + [(x, 40) for x in reversed(xs)], 0.0)
    pisos.criar()


def sebe_organica_continua(ys, x_ini, x_fim, z_base):
    """Cerca-viva orgânica contínua e ondulada ao longo da mureta sul (substitui cubos soltos)"""
    bm = bmesh.new()
    n_passos = 28
    n_perfil = 10
    # Perfil transversal arredondado (meio-arco abaulado com base firme)
    # (u_lateral_norm, v_altura_norm)
    perfil_base = [
        (-0.50, 0.00), (-0.54, 0.25), (-0.48, 0.62), (-0.30, 0.90), (-0.10, 1.00),
        ( 0.10, 1.00), ( 0.30, 0.90), ( 0.48, 0.62), ( 0.54, 0.25), ( 0.50, 0.00),
    ]
    ang = math.atan(AV_INC)
    nx, ny = -math.sin(ang), math.cos(ang)  # normal à mureta (aponta para o norte)
    aneis = []
    for i in range(n_passos + 1):
        t = i / n_passos
        x = x_ini + (x_fim - x_ini) * t
        y = ys(x) - 0.82
        # Suave arredondamento nas pontas inicial e final da sebe
        ponta = math.sin(math.pi * min(1.0, max(0.0, t))) ** 0.28
        ond_h = 0.78 + 0.11 * math.sin(x * 0.75) + 0.06 * math.cos(x * 1.65 + 0.8)
        ond_w = 1.08 + 0.12 * math.sin(x * 0.95 + 1.1) + 0.05 * math.cos(x * 2.1)
        h = ond_h * (0.35 + 0.65 * ponta)
        w = ond_w * (0.45 + 0.55 * ponta)
        anel = []
        for u, v in perfil_base:
            px = x + nx * (u * w)
            py = y + ny * (u * w)
            pz = z_base + v * h
            anel.append(bm.verts.new((px, py, pz)))
        aneis.append(anel)
    for i in range(n_passos):
        A, B = aneis[i], aneis[i + 1]
        for j in range(n_perfil):
            j2 = (j + 1) % n_perfil
            bm.faces.new([A[j], B[j], B[j2], A[j2]])
    # Tampas nas extremidades
    bm.faces.new(list(reversed(aneis[0])))
    bm.faces.new(aneis[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    return bm


def orla(M):
    """Espuma da arrebentação, postes e bancos do calçadão, mureta e sebe orgânica sul, quiosque e jangadas da praia"""
    P = Peca("Orla_Calcadao")
    for k, (dy, larg) in enumerate(((0.05, 0.45), (2.3, 0.35), (4.8, 0.3))):
        pts_a, pts_b = [], []
        for i in range(61):
            x = -34 + 68 * i / 60
            y = linha_mar(x) + dy + 0.3 * math.sin(x * 0.5 + k * 2.1)
            w = larg * (0.55 + 0.45 * abs(math.sin(x * 0.23 + k)))
            if math.hypot(x, y + w) > RAIO - 0.4:
                continue
            pts_a.append((x, y, Z0 + 0.035))
            pts_b.append((x, y + w, Z0 + 0.035))
        for i in range(len(pts_a) - 1):
            if abs(pts_a[i + 1][0] - pts_a[i][0]) > 1.5 or math.sin(pts_a[i][0] * 0.37 + k * 1.3) < -0.55:
                continue
            P.poli([pts_a[i], pts_a[i + 1], pts_b[i + 1], pts_b[i]], M["espuma"])

    postes = [(x, 11.9) for x in (-26.0, -13.0, 13.0, 26.0)] + [(x, av_y(x) + AV_MEIA + 0.8) for x in (-22.0, -7.0, 7.0, 22.0)]
    for x, y in postes:
        if math.hypot(x, y) > RAIO - 1.0:
            continue
        P.juntar(bm_cilindro(0.16, 0.45, 8, r2=0.12), M["poste"], T(x, y, Z0))
        P.juntar(bm_cilindro(0.07, 5.2, 8, r2=0.05), M["poste"], T(x, y, Z0 + 0.45))
        P.juntar(bm_cilindro(0.2, 0.12, 8, r2=0.12), M["poste"], T(x, y, Z0 + 5.6))
        P.juntar(bm_torno([(0.0, 0.0), (0.18, 0.05), (0.26, 0.3), (0.2, 0.55), (0.0, 0.62)], 10), M["globo"], T(x, y, Z0 + 5.65), liso=True)
        reservar(ret(x - 0.3, y - 0.3, x + 0.3, y + 0.3), 0.3)

    # bancos de concreto virados para o monumento, dos dois lados do canteiro
    cx, cy = CANTEIRO_C
    for u, v, giro in ((-6.8, -6.5, 0), (0.0, -6.5, 0), (6.8, -6.5, 0), (-6.8, 6.2, 180), (6.8, 6.2, 180)):
        c, s = math.cos(math.radians(EIXO)), math.sin(math.radians(EIXO))
        x, y = cx + c * u - s * v, cy + s * u + c * v
        P.juntar(bm_caixa(2.4, 0.6, 0.46, 0.05), M["banco"], T(x, y, Z0, EIXO + giro))
        reservar(ret(x - 1.3, y - 0.5, x + 1.3, y + 0.5), 0.3)

    # calçada sul: mureta baixa contínua e sebe orgânica suave (sem cubos soltos!)
    ys = lambda x: av_y(x) - AV_MEIA - 4.6
    xs_validos = [x * 0.5 for x in range(-60, 61) if math.hypot(x * 0.5, ys(x * 0.5) - 0.9) <= RAIO - 2.3]
    if len(xs_validos) >= 2:
        x_ini, x_fim = xs_validos[0], xs_validos[-1]
        xm = 0.5 * (x_ini + x_fim)
        comp = math.hypot(x_fim - x_ini, ys(x_fim) - ys(x_ini))
        ang = math.degrees(math.atan(AV_INC))
        P.juntar(bm_caixa(comp, 0.34, 0.68, 0.04), M["mureta"], T(xm, ys(xm), Z0 + 0.13, ang))
        P.juntar(sebe_organica_continua(ys, x_ini, x_fim, Z0 + 0.12), M["arbusto"], liso=True)
    reservar(faixa_av(lambda x: ys(x) - 2.5, 2.8), 0.0)

    # quiosque do calçadão (OSM: "Thomas Bar") e mesas/guarda-sóis bem afastados do canteiro e do pedestal
    qx, qy = -14.2, 9.8
    P.juntar(bm_caixa(3.4, 2.8, 2.6, 0.08), M["mureta"], T(qx, qy, Z0))
    P.juntar(bm_caixa(3.6, 0.5, 1.1, 0.05), M["madeira_esc"], T(qx, qy - 1.55, Z0))          # balcão
    P.juntar(bm_caixa(4.6, 4.0, 0.22, 0.06), M["cobertura"], T(qx, qy - 0.2, Z0 + 2.75))
    for dx in (-2.0, 2.0):
        for dy in (-2.05, 1.65):
            P.juntar(bm_cilindro(0.07, 2.75, 6), M["poste"], T(qx + dx, qy + dy, Z0))
    reservar(ret(qx - 2.4, qy - 2.4, qx + 2.4, qy + 2.0), 0.3)

    # Guarda-sóis com folga ampla do canteiro (borda norte do canteiro em y ≈ 4.2, borda oeste em x ≈ -10.3)
    for k, (mx_, my_) in enumerate(((-18.2, 8.2), (-10.2, 9.2), (-17.2, 5.4), (-11.8, 6.2))):
        P.juntar(bm_cilindro(0.45, 0.75, 10), M["banco"], T(mx_, my_, Z0))
        P.juntar(bm_cilindro(0.04, 2.3, 6), M["poste"], T(mx_, my_, Z0 + 0.75))
        P.juntar(bm_cilindro(1.28, 0.48, 10, r2=0.06), M["sol_a" if k % 2 == 0 else "sol_b"], T(mx_, my_, Z0 + 2.45))
        reservar(ret(mx_ - 1.1, my_ - 1.1, mx_ + 1.1, my_ + 1.1), 0.2)

    # jangadas da praia e uma no mar de vela aberta
    for x, y, giro, vela in ((-21.0, 17.0, 78.0, True), (-12.5, 18.6, 96.0, False), (16.0, 17.6, 84.0, True),
                             (24.0, 15.6, 100.0, False), (4.5, 28.0, 30.0, True)):
        R_ = T(x, y, Z0 + (0.0 if y < 22 else -0.12), giro)
        casco = [(-2.9, -0.8), (1.9, -0.8), (3.0, 0.0), (1.9, 0.8), (-2.9, 0.8)]
        P.juntar(bm_prisma(casco, 0.04, 0.42, 0.0, mat_lados=1), [M["madeira"], M["madeira_esc"]], R_)
        P.juntar(bm_caixa(0.7, 1.5, 0.35), M["madeira"], R_ @ T(-1.3, 0, 0.42))
        P.juntar(bm_caixa(0.45, 1.65, 0.12), M["madeira_esc"], R_ @ T(0.9, 0, 0.42))
        if vela:
            barra(P, R_ @ Vector((0.9, 0, 0.42)), R_ @ Vector((0.9, 0, 6.6)), 0.13, M["madeira"])
            barra(P, R_ @ Vector((0.9, 0, 1.3)), R_ @ Vector((-2.5, 0, 1.55)), 0.1, M["madeira"])
            vel = [R_ @ Vector((0.94, 0.0, 1.35)), R_ @ Vector((0.94, 0.0, 6.4)), R_ @ Vector((-2.45, 0.0, 1.6))]
            P.poli([tuple(v) for v in vel], M["vela"])
            atras = (R_ @ Vector((0, 0.04, 0))) - (R_ @ Vector((0, 0, 0)))
            P.poli([tuple(v + atras) for v in reversed(vel)], M["vela"])
        else:
            barra(P, R_ @ Vector((2.0, 0.35, 0.85)), R_ @ Vector((-2.6, 0.35, 0.85)), 0.13, M["madeira"])
            P.juntar(membro(0.22, 0.18, 3.6, 8), M["vela"], alinhar(R_ @ Vector((1.6, 0.35, 1.0)), R_ @ Vector((-2.2, 0.35, 1.0))), liso=True)
        reservar(ret(x - 3.2, y - 2.2, x + 3.2, y + 2.2), 0.2)
    return P.criar()


# ———————————————————————————————————————————————— coqueiros, gente e carros (layout para o .tsx)

def layout():
    rnd = random.Random(1965)   # ano da inauguração

    def livre(x, y, r):
        if math.hypot(x, y) > RAIO - 0.5 - r * 0.8:
            return False
        for poli, folga in LIVRE_POLIS:
            if dist_poligono((x, y), poli) < folga + r * 0.5:
                return False
        return True

    coqueiros = []   # calçadão (fileira junto da areia) e canto da praça
    for x, y in ((-21.5, 10.6), (19.5, 10.6), (-16.0, -8.6), (16.5, -7.4),
                 (-22.0, -10.5), (22.5, -9.0), (-25.0, 11.4), (24.0, 11.0)):
        if livre(x, y, 0.3) and math.hypot(x, y) + 3.8 < RAIO:   # a coroa (folhas de 3 m) também fica no disco
            coqueiros.append((x, y, rnd.uniform(6.6, 8.4), rnd.uniform(0, 360), rnd.uniform(0.05, 0.17)))
    pessoas = []
    zonas_p = [((0.0, 2.0), (22.0, 10.0), 26), ((0.0, 17.5), (24.0, 3.5), 9), ((0.0, av_y(0) - AV_MEIA - 1.6), (20.0, 0.9), 5)]
    for (cx, cy), (ax, ay), n in zonas_p:
        k = tent = 0
        while k < n and tent < 900:
            tent += 1
            x, y = cx + rnd.uniform(-ax, ax), cy + rnd.uniform(-ay, ay)
            if math.hypot(x, y) > RAIO - 1:
                continue
            na_praia = y > Y_PRAIA
            if na_praia:
                if y > linha_mar(x) - 0.4:
                    continue
                if any(dist_poligono((x, y), poli) < 0.2 for poli, folga in LIVRE_POLIS if folga == 0.2):
                    continue
            elif any(dist_poligono((x, y), poli) < 0.25 for poli, _ in LIVRE_POLIS):
                continue
            if any(math.hypot(x - p[0], y - p[1]) < 0.8 for p in pessoas):
                continue
            pessoas.append((x, y, rnd.uniform(0, 360), rnd.randrange(6)))
            k += 1
    carros = []
    ang = math.degrees(math.atan(AV_INC))
    for x, faixa, k in ((-21.0, -3.0, 0), (-9.0, -1.0, 3), (3.5, -3.0, 2), (-15.0, 1.0, 5), (20.0, 3.0, 1), (25.0, -1.0, 4)):
        y = av_y(x) + faixa
        if math.hypot(x, y) < RAIO - 2.2 and abs(x - X_ZEBRA) > 3.5:
            carros.append((x, y, ang + (180.0 if faixa > 0 else 0.0), k))
    return coqueiros, pessoas, carros


def proxies(coqueiros, carros):
    """Volumes provisórios dos coqueiros e carros: só fazem sombra na oclusão assada e depois são apagados"""
    P = Peca("Proxy_Vegetacao")
    mm = mat("Mat_Proxy", "#808080")
    for x, y, h, g, inc in coqueiros:
        P.juntar(bm_cilindro(0.14, h, 6), mm, T(x, y, Z0))
        bm = bm_esfera(1.0, 1)
        bm.transform(Matrix.Diagonal((2.2, 2.2, 0.6, 1)))
        P.juntar(bm, mm, T(x, y, Z0 + h))
    for x, y, g, k in carros:
        P.juntar(bm_caixa(3.6, 1.6, 1.3), mm, T(x, y, Z0, g))
    return P.criar()


# ———————————————————————————————————————————————— oclusão assada

def assar(objs_vertice, objs_chao, proxy):
    """Oclusão de ambiente no Cycles (CPU): nas cores de vértice das peças (faixa 0,62–1) e numa imagem 256 do chão"""
    cena = bpy.context.scene
    cena.render.engine = "CYCLES"
    cena.cycles.device = "CPU"
    cena.cycles.samples = 96
    if cena.world is None:
        cena.world = bpy.data.worlds.new("Mundo")
    cena.world.light_settings.distance = 2.2
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objs_vertice:
        me = ob.data
        at = me.color_attributes.new("AO", "BYTE_COLOR", "CORNER")
        me.color_attributes.active_color = at
        try:
            me.color_attributes.render_color_index = me.color_attributes.find("AO")
        except AttributeError:
            pass
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs_vertice[0]
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS", use_clear=True)
    for ob in objs_vertice:
        at = ob.data.color_attributes["AO"]
        for d in at.data:
            a = d.color[0]
            k = 0.62 + 0.38 * (a ** 0.85)
            d.color = (k, k, k, 1.0)
    for ob in objs_chao:
        ob.hide_render = True
    bm = bm_cilindro(RAIO, 0.0001, 96, tampa=True)
    for f in list(bm.faces):
        if f.normal.z < 0.5:
            bm.faces.remove(f)
    me = bpy.data.meshes.new("Proxy_Chao_AO")
    bm.to_mesh(me)
    bm.free()
    uv = me.uv_layers.new(name="UVMap")
    for lp in me.loops:
        co = me.vertices[lp.vertex_index].co
        uv.data[lp.index].uv = (co.x / LADO_AO + 0.5, co.y / LADO_AO + 0.5)
    placa = bpy.data.objects.new("Proxy_Chao_AO", me)
    placa.location.z = Z0 + 0.05
    cena.collection.objects.link(placa)
    img = bpy.data.images.new("Tex_AO_Chao", 256, 256, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "Non-Color"
    mm = bpy.data.materials.new("Mat_Proxy_AO")
    if mm.node_tree is None:
        mm.use_nodes = True
    no = mm.node_tree.nodes.new("ShaderNodeTexImage")
    no.image = img
    mm.node_tree.nodes.active = no
    me.materials.append(mm)
    bpy.ops.object.select_all(action="DESELECT")
    placa.select_set(True)
    bpy.context.view_layer.objects.active = placa
    bpy.ops.object.bake(type="AO", target="IMAGE_TEXTURES", margin=4, use_clear=True)
    img.filepath_raw = os.path.join(SAIDA, f"{PREFIXO}-ao-chao.jpg")
    img.file_format = "JPEG"
    img.save(filepath=img.filepath_raw, quality=88)
    for ob in objs_chao:
        ob.hide_render = False
    bpy.data.objects.remove(placa)
    bpy.data.objects.remove(proxy)


# ———————————————————————————————————————————————— exportador GLB 2.0 (fallback sem numpy para Blender 4.3.2)

def exportar_glb_puro(arq):
    """Exporta a cena Blender para GLB 2.0 (Y-up, normais por loop, UV, COLOR_0 AO, PBR) sem depender de numpy"""
    bin_data = bytearray()
    buffer_views = []
    accessors = []
    materials = []
    mat_idx = {}

    def add_bv(raw, target=None):
        while len(bin_data) % 4 != 0:
            bin_data.append(0)
        off = len(bin_data)
        bin_data.extend(raw)
        bv = {"buffer": 0, "byteOffset": off, "byteLength": len(raw)}
        if target is not None:
            bv["target"] = target
        idx = len(buffer_views)
        buffer_views.append(bv)
        return idx

    def add_acc(bv_idx, comp_type, count, acc_type, vmin=None, vmax=None, normalized=False):
        acc = {"bufferView": bv_idx, "componentType": comp_type, "count": count, "type": acc_type}
        if normalized:
            acc["normalized"] = True
        if vmin is not None:
            acc["min"] = vmin
        if vmax is not None:
            acc["max"] = vmax
        idx = len(accessors)
        accessors.append(acc)
        return idx

    def get_mat(mm):
        if mm is None:
            return None
        if mm.name in mat_idx:
            return mat_idx[mm.name]
        cor = [0.8, 0.8, 0.8, 1.0]
        rug = 0.85
        met = 0.0
        if mm.use_nodes and mm.node_tree:
            bsdf = next((n for n in mm.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf:
                c = bsdf.inputs["Base Color"].default_value
                cor = [float(c[0]), float(c[1]), float(c[2]), float(c[3])]
                rug = float(bsdf.inputs["Roughness"].default_value)
                met = float(bsdf.inputs["Metallic"].default_value)
        idx = len(materials)
        materials.append({
            "name": mm.name,
            "pbrMetallicRoughness": {
                "baseColorFactor": cor,
                "roughnessFactor": rug,
                "metallicFactor": met,
            },
        })
        mat_idx[mm.name] = idx
        return idx

    meshes = []
    nodes = []
    deps = bpy.context.evaluated_depsgraph_get()

    for ob in bpy.context.scene.objects:
        if ob.type != "MESH":
            continue
        ev = ob.evaluated_get(deps)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        mw = ob.matrix_world
        mn = mw.to_3x3().inverted_safe().transposed()
        uv_layer = me.uv_layers.active
        col_attr = me.color_attributes.active_color if me.color_attributes else None
        if col_attr is not None and col_attr.name != "AO":
            col_attr = me.color_attributes.get("AO")
        corner_normals = me.corner_normals

        por_mat = {}
        for tri in me.loop_triangles:
            mi = tri.material_index
            por_mat.setdefault(mi, []).append(tri)

        prims = []
        for mi, tris in sorted(por_mat.items()):
            mm = me.materials[mi] if mi < len(me.materials) else None
            g_mat = get_mat(mm)
            vert_map = {}
            pos_list = []
            norm_list = []
            uv_list = []
            col_list = []
            indices = []
            tem_uv = uv_layer is not None
            tem_col = col_attr is not None

            for tri in tris:
                for loop_idx in tri.loops:
                    lp = me.loops[loop_idx]
                    vco = mw @ me.vertices[lp.vertex_index].co
                    px, py, pz = vco.x, vco.z, -vco.y
                    nv = (mn @ corner_normals[loop_idx].vector).normalized()
                    nx, ny, nz = nv.x, nv.z, -nv.y
                    if tem_uv:
                        uv = uv_layer.data[loop_idx].uv
                        u, v = float(uv[0]), 1.0 - float(uv[1])
                    else:
                        u, v = 0.0, 0.0
                    if tem_col:
                        c = col_attr.data[loop_idx].color
                        r8 = max(0, min(255, int(round(c[0] * 255))))
                        g8 = max(0, min(255, int(round(c[1] * 255))))
                        b8 = max(0, min(255, int(round(c[2] * 255))))
                        a8 = max(0, min(255, int(round(c[3] * 255))))
                    else:
                        r8 = g8 = b8 = a8 = 255
                    chave = (
                        round(px, 5), round(py, 5), round(pz, 5),
                        round(nx, 4), round(ny, 4), round(nz, 4),
                        round(u, 5) if tem_uv else 0, round(v, 5) if tem_uv else 0,
                        (r8, g8, b8, a8) if tem_col else None,
                    )
                    idx = vert_map.get(chave)
                    if idx is None:
                        idx = len(pos_list) // 3
                        vert_map[chave] = idx
                        pos_list.extend((px, py, pz))
                        norm_list.extend((nx, ny, nz))
                        if tem_uv:
                            uv_list.extend((u, v))
                        if tem_col:
                            col_list.extend((r8, g8, b8, a8))
                    indices.append(idx)

            n_verts = len(pos_list) // 3
            if n_verts == 0 or not indices:
                continue

            xs = pos_list[0::3]
            ys = pos_list[1::3]
            zs = pos_list[2::3]
            bv_pos = add_bv(struct.pack(f"<{len(pos_list)}f", *pos_list), 34962)
            acc_pos = add_acc(bv_pos, 5126, n_verts, "VEC3", [min(xs), min(ys), min(zs)], [max(xs), max(ys), max(zs)])

            bv_nrm = add_bv(struct.pack(f"<{len(norm_list)}f", *norm_list), 34962)
            acc_nrm = add_acc(bv_nrm, 5126, n_verts, "VEC3")

            attrs = {"POSITION": acc_pos, "NORMAL": acc_nrm}
            if tem_uv:
                bv_uv = add_bv(struct.pack(f"<{len(uv_list)}f", *uv_list), 34962)
                attrs["TEXCOORD_0"] = add_acc(bv_uv, 5126, n_verts, "VEC2")
            if tem_col:
                bv_col = add_bv(bytes(col_list), 34962)
                attrs["COLOR_0"] = add_acc(bv_col, 5121, n_verts, "VEC4", normalized=True)

            if n_verts <= 65535:
                bv_idx = add_bv(struct.pack(f"<{len(indices)}H", *indices), 34963)
                acc_idx = add_acc(bv_idx, 5123, len(indices), "SCALAR")
            else:
                bv_idx = add_bv(struct.pack(f"<{len(indices)}I", *indices), 34963)
                acc_idx = add_acc(bv_idx, 5125, len(indices), "SCALAR")

            prim = {"attributes": attrs, "indices": acc_idx}
            if g_mat is not None:
                prim["material"] = g_mat
            prims.append(prim)

        ev.to_mesh_clear()
        if prims:
            m_idx = len(meshes)
            meshes.append({"name": ob.name, "primitives": prims})
            nodes.append({"name": ob.name, "mesh": m_idx})

    while len(bin_data) % 4 != 0:
        bin_data.append(0)

    gltf = {
        "asset": {"version": "2.0", "generator": "iracemaMartim.py (Blender 4.3.2 pure GLB)"},
        "scene": 0,
        "scenes": [{"name": "Scene", "nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_data)}],
    }
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_data)
    with open(arq, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_data), 0x004E4942))
        f.write(bin_data)


# ———————————————————————————————————————————————— principal

def principal():
    os.makedirs(SAIDA, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M = criar_materiais()
    chao(M)
    esc, z_topo = escultura(M)
    obs = esc + [orla(M)]
    coqueiros, pessoas, carros = layout()
    print(f"coqueiros {len(coqueiros)}, pessoas {len(pessoas)}, carros {len(carros)}; topo da lança {z_topo:.2f} m")
    prox = proxies(coqueiros, carros)
    chao_objs = [bpy.data.objects[n] for n in ("Chao_Base", "Chao_Pisos")]
    for ob in chao_objs:
        me = ob.data
        uv = me.uv_layers.active or me.uv_layers.new(name="UVMap")
        for lp in me.loops:
            co = me.vertices[lp.vertex_index].co
            uv.data[lp.index].uv = (co.x / LADO_AO + 0.5, co.y / LADO_AO + 0.5)
    if not SEM_BAKE:
        assar(obs, chao_objs, prox)
    else:
        bpy.data.objects.remove(prox)
        for ob in obs:
            at = ob.data.color_attributes.new("AO", "BYTE_COLOR", "CORNER")
            for d in at.data:
                d.color = (1.0, 1.0, 1.0, 1.0)
    for ob in bpy.context.scene.objects:
        if ob.type != "MESH":
            continue
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        if ob.name == "Escultura_Figuras":
            bpy.ops.object.shade_smooth()
        else:
            ang = 52 if ob.name == "Escultura_Jangada" else 34
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(ang), keep_sharp_edges=True)
    for nome in list(bpy.data.materials.keys()):
        if nome.startswith("Mat_Proxy"):
            bpy.data.materials.remove(bpy.data.materials[nome])
    for ob in obs:
        ob.data.color_attributes.active_color = ob.data.color_attributes["AO"]
    arq = os.path.join(SAIDA, f"{PREFIXO}-pecas.glb")
    try:
        bpy.ops.export_scene.gltf(filepath=arq, export_format="GLB", export_yup=True, export_apply=True, export_normals=True,
                                  export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_materials="EXPORT",
                                  export_image_format="AUTO", export_extras=False, export_cameras=False, export_lights=False)
    except (RuntimeError, ModuleNotFoundError):
        exportar_glb_puro(arq)
    tres = lambda x, y: (round(x, 3), round(-y, 3))
    dados = {
        # coqueiro: x, z, altura, giro da coroa (rad), inclinação (rad), rumo da inclinação (rad)
        "coqueiros": [[*tres(x, y), round(h, 3), round(math.radians(g), 3), round(inc, 3), round(math.radians(g * 1.7), 3)] for x, y, h, g, inc in coqueiros],
        "pessoas": [[tres(x, y)[0], round(Z0 + (0.03 if y > Y_PRAIA else (0.14 if y < av_y(x) - AV_MEIA else 0.0)), 3), tres(x, y)[1], round(math.radians(g), 3), k] for x, y, g, k in pessoas],
        "carros": [[*tres(x, y), round(math.radians(g), 3), k] for x, y, g, k in carros],
        "chao": {"lado": LADO_AO, "z0": Z0},
        "alturas": {"topo": round(z_topo, 2)},
    }
    with open(os.path.join(SAIDA, f"{PREFIXO}-layout.json"), "w", encoding="utf-8") as fh:
        json.dump(dados, fh, ensure_ascii=False, separators=(",", ":"))
    tri = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == "MESH")
    print(f"exportado {arq}: {os.path.getsize(arq) // 1024} KB, ~{tri} triângulos, {len(bpy.data.materials)} materiais")


principal()
