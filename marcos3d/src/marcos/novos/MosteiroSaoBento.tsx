import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../../Cena";
import { aleatorio, caixaChanfrada, posicionar, texturaManchada } from "../../util/geometria";

const urlPecas = new URL("../pecas/mosteiroSaoBento.glb", import.meta.url).href;

/**
 * Mosteiro de São Bento de Fortaleza (Paupina / São Bento; -3.8510433, -38.480721).
 * Fundado em 1993 por Dom Beda Pereira de Holanda (OSB). Arquitetura monástica serena em reboco
 * creme-manteiga quente (#fcf0ca) com pilastras e frisos cinza-taupe (#7e7a70), torre sineira com
 * cobogós vazados, óculos circulares e cobertura piramidal com cruz, pórtico em arcos plenos,
 * cobertura detalhada com platibandas/claraboias, longas varandas colunadas com balaustradas clássicas,
 * claustro completo com galeria coberta e telhado cerâmico texturizado, catavento metálico livre ao Sul
 * e Via Dom Beda contínua.
 */
export const ALTURA_ETIQUETA = 23.8;

const RUMO = (-2 * Math.PI) / 180;
const CA = Math.cos(RUMO), SA = Math.sin(RUMO);
const Z_PLATO = 1.05;

/** Pontos de referência da Via Dom Beda (em coordenadas Blender X, Y) para manter vegetação 100% livre da pista */
const VIA_EIXO_XY: [number, number][] = [
  [16.6, -27.4], [18.7, -23.4], [20.2, -18.8], [20.9, -13.8],
  [20.5, -8.4], [19.0, -3.0], [16.4, 2.2],
];

/** Converte coordenadas locais do mosteiro (x Leste, y Norte-Blender, z altura) para Three.js (x, y, z) */
function localParaMundo(lx: number, ly: number, h: number): [number, number, number] {
  const wx = lx * CA - ly * SA;
  const wy = lx * SA + ly * CA;
  return [wx, h, -wy];
}

/** Distância mínima de um ponto (wx, wz) no mundo Three.js até o eixo da Via Dom Beda */
function distanciaMinVia(wx: number, wz: number): number {
  const bx = wx;
  const by = -wz;
  let dMin = Infinity;
  for (let i = 0; i < VIA_EIXO_XY.length - 1; i++) {
    const [ax, ay] = VIA_EIXO_XY[i];
    const [cx, cy] = VIA_EIXO_XY[i + 1];
    const dx = cx - ax, dy = cy - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((bx - ax) * dx + (by - ay) * dy) / len2)) : 0;
    const d = Math.hypot(bx - (ax + t * dx), by - (ay + t * dy));
    if (d < dMin) dMin = d;
  }
  return dMin;
}

/** Textura procedural em canvas (256 px) de telha cerâmica capa-e-canal com variação orgânica */
function criarTexturaTelhaClaustro(): THREE.CanvasTexture {
  const tam = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = tam;
  const g = cv.getContext("2d")!;
  const rnd = aleatorio(412);

  g.fillStyle = "#b85c38";
  g.fillRect(0, 0, tam, tam);

  const cols = 12;
  const fiadas = 8;
  const cw = tam / cols;
  const fh = tam / fiadas;

  for (let f = 0; f < fiadas; f++) {
    const y0 = f * fh;
    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const v = (rnd() - 0.5) * 26;
      const r = Math.min(235, Math.max(135, Math.round(186 + v)));
      const gr = Math.min(130, Math.max(66, Math.round(92 + v * 0.55)));
      const b = Math.min(92, Math.max(40, Math.round(58 + v * 0.38)));
      // Corpo da telha
      g.fillStyle = `rgb(${r},${gr},${b})`;
      g.fillRect(x0, y0, cw, fh);
      // Canal escuro (calha entre capas)
      g.fillStyle = "rgba(42,18,10,0.34)";
      g.fillRect(x0, y0, cw * 0.24, fh);
      // Crise/highlight suave no lombo da capa
      g.fillStyle = "rgba(255,222,190,0.16)";
      g.fillRect(x0 + cw * 0.45, y0, cw * 0.28, fh * 0.85);
    }
    // Sombra horizontal da borda inferior de cada fiada de telhas
    g.fillStyle = "rgba(32,14,8,0.36)";
    g.fillRect(0, y0 + fh * 0.84, tam, fh * 0.16);
    g.fillStyle = "rgba(255,210,175,0.10)";
    g.fillRect(0, y0, tam, fh * 0.08);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.42, 0.48); // UV em metros -> fiadas legíveis no close e topo
  tex.anisotropy = 4;
  return tex;
}

/** Textura procedural em canvas (128 px) para laje impermeabilizada com juntas de dilatação sutis */
function criarTexturaLajeCobertura(): THREE.CanvasTexture {
  const tam = 128;
  const cv = document.createElement("canvas");
  cv.width = cv.height = tam;
  const g = cv.getContext("2d")!;
  const rnd = aleatorio(777);

  g.fillStyle = "#b5b0a4";
  g.fillRect(0, 0, tam, tam);

  // Variação sutil de manta/concreto sem parecer sujeira
  for (let i = 0; i < 180; i++) {
    const v = (rnd() - 0.5) * 0.09;
    g.fillStyle = v > 0 ? `rgba(255,252,244,${v})` : `rgba(40,38,34,${-v})`;
    g.fillRect(rnd() * tam, rnd() * tam, 4 + rnd() * 14, 4 + rnd() * 14);
  }

  // Juntas de dilatação sutis (grade 2x2 no módulo)
  g.strokeStyle = "rgba(65,62,56,0.28)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, tam * 0.5); g.lineTo(tam, tam * 0.5);
  g.moveTo(tam * 0.5, 0); g.lineTo(tam * 0.5, tam);
  g.stroke();

  g.strokeStyle = "rgba(255,255,250,0.12)";
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, tam * 0.5 + 2); g.lineTo(tam, tam * 0.5 + 2);
  g.moveTo(tam * 0.5 + 2, 0); g.lineTo(tam * 0.5 + 2, tam);
  g.stroke();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.28, 0.28); // placas de ~1.8 m na laje
  tex.anisotropy = 4;
  return tex;
}

/** Tronco de árvore com leve bifurcação superior orgânica */
function criarTroncoArvore() {
  const base = new THREE.CylinderGeometry(0.15, 0.25, 2.35, 6);
  base.translate(0, 1.175, 0);
  const galho1 = new THREE.CylinderGeometry(0.07, 0.12, 1.15, 5);
  galho1.rotateZ(0.46);
  galho1.translate(-0.28, 2.30, 0.08);
  const galho2 = new THREE.CylinderGeometry(0.06, 0.11, 1.05, 5);
  galho2.rotateZ(-0.42);
  galho2.rotateY(0.75);
  galho2.translate(0.24, 2.25, -0.14);
  const g = mergeGeometries([base, galho1, galho2])!;
  base.dispose();
  galho1.dispose();
  galho2.dispose();
  g.computeVertexNormals();
  return g;
}

/** Copa multi-lóbulo orgânica assimétrica de árvore tropical da colina do São Bento */
function criarCopaTropical() {
  const partes = [
    new THREE.IcosahedronGeometry(1.50, 1).scale(1.18, 0.72, 1.06).translate(0.0, 0.0, 0.0),
    new THREE.IcosahedronGeometry(1.18, 1).scale(1.06, 0.80, 0.98).translate(0.86, 0.34, 0.34),
    new THREE.IcosahedronGeometry(1.12, 1).scale(1.02, 0.78, 1.08).translate(-0.78, 0.24, -0.44),
    new THREE.IcosahedronGeometry(0.98, 1).scale(1.10, 0.86, 0.96).translate(-0.14, 0.84, 0.36),
  ];
  const g = mergeGeometries(partes)!;
  partes.forEach((p) => p.dispose());
  g.computeVertexNormals();
  return g;
}

/** Tronco esguio de palmeira com leve afilamento */
function criarTroncoPalmeira() {
  const s1 = new THREE.CylinderGeometry(0.14, 0.20, 2.0, 6).translate(0, 1.0, 0);
  const s2 = new THREE.CylinderGeometry(0.10, 0.14, 1.9, 6).translate(0.06, 2.9, 0.03);
  const g = mergeGeometries([s1, s2])!;
  s1.dispose();
  s2.dispose();
  g.computeVertexNormals();
  return g;
}

/** Coroa de palmeira tropical com 9 folhas arqueadas em 3 segmentos afilados (2 camadas) */
function criarCoroaPalmeira() {
  const folhas: THREE.BufferGeometry[] = [];

  const criarFronde = (comprimento: number, largura: number, inclinacaoBase: number) => {
    const segs: THREE.BufferGeometry[] = [];
    const l1 = comprimento * 0.36;
    const l2 = comprimento * 0.36;
    const l3 = comprimento * 0.30;

    // Segmento 1 (sobe arqueando)
    const p1 = new THREE.BoxGeometry(largura, 0.045, l1);
    p1.rotateX(-0.32 + inclinacaoBase);
    p1.translate(0, 0.18 - inclinacaoBase * 0.2, l1 * 0.48);
    segs.push(p1);

    // Segmento 2 (alcança o ápice do arco)
    const p2 = new THREE.BoxGeometry(largura * 0.82, 0.04, l2);
    p2.rotateX(0.24 + inclinacaoBase);
    p2.translate(0, 0.20 - inclinacaoBase * 0.42, l1 * 0.90 + l2 * 0.46);
    segs.push(p2);

    // Segmento 3 (ponta afilada caindo elegantemente)
    const p3 = new THREE.BoxGeometry(largura * 0.48, 0.03, l3);
    p3.rotateX(0.84 + inclinacaoBase * 0.7);
    p3.translate(0, -0.06 - inclinacaoBase * 0.65, l1 * 0.90 + l2 * 0.92 + l3 * 0.36);
    segs.push(p3);

    const fronde = mergeGeometries(segs)!;
    segs.forEach((s) => s.dispose());
    return fronde;
  };

  // Camada inferior/principal: 6 frondes grandes bem arqueadas
  for (let i = 0; i < 6; i++) {
    const f = criarFronde(2.35, 0.26, 0.08);
    f.rotateY((i * Math.PI * 2) / 6);
    folhas.push(f);
  }
  // Camada superior: 3 frondes jovens mais altas e erguidas
  for (let i = 0; i < 3; i++) {
    const f = criarFronde(1.65, 0.20, -0.26);
    f.rotateY((i * Math.PI * 2) / 3 + Math.PI / 6);
    f.translate(0, 0.14, 0);
    folhas.push(f);
  }
  const centro = new THREE.SphereGeometry(0.22, 6, 5);
  folhas.push(centro);

  const coroa = mergeGeometries(folhas)!;
  folhas.forEach((g) => g.dispose());
  coroa.computeVertexNormals();
  return coroa;
}

/** Cacho delicado de flores de bougainvillea (ref-1.jpg) */
function criarMoitaFloral() {
  const b1 = new THREE.IcosahedronGeometry(0.42, 1).scale(1.20, 0.78, 1.05);
  const b2 = new THREE.IcosahedronGeometry(0.32, 1).scale(1.0, 0.85, 1.15).translate(0.28, 0.22, -0.18);
  const b3 = new THREE.IcosahedronGeometry(0.28, 1).scale(1.1, 0.80, 1.0).translate(-0.24, 0.16, 0.22);
  const g = mergeGeometries([b1, b2, b3])!;
  b1.dispose();
  b2.dispose();
  b3.dispose();
  g.computeVertexNormals();
  return g;
}

/** Carro utilitário compacto detalhado: carroceria chanfrada + vidros/para-brisa + 4 rodas */
function criarGeometriasCarro() {
  // 1) Carroceria principal (elevada sobre o eixo das rodas em y = 0.18)
  const corpo = caixaChanfrada(1.32, 0.44, 2.70, 0.08).translate(0, 0.18, 0);
  const teto = caixaChanfrada(1.12, 0.40, 1.46, 0.07).translate(0, 0.58, -0.14);
  const carroceria = mergeGeometries([corpo, teto])!;
  corpo.dispose();
  teto.dispose();
  carroceria.computeVertexNormals();

  // 2) Vidros: para-brisa inclinado + vidro traseiro + faixas laterais de janela
  const parabrisa = new THREE.BoxGeometry(1.04, 0.34, 0.06);
  parabrisa.rotateX(-0.42);
  parabrisa.translate(0, 0.75, 0.56);
  const vidroTras = new THREE.BoxGeometry(1.02, 0.30, 0.06);
  vidroTras.rotateX(0.34);
  vidroTras.translate(0, 0.76, -0.84);
  const latEsq = new THREE.BoxGeometry(0.05, 0.26, 1.24).translate(-0.555, 0.76, -0.14);
  const latDir = new THREE.BoxGeometry(0.05, 0.26, 1.24).translate(0.555, 0.76, -0.14);
  const vidros = mergeGeometries([parabrisa, vidroTras, latEsq, latDir])!;
  parabrisa.dispose();
  vidroTras.dispose();
  latEsq.dispose();
  latDir.dispose();
  vidros.computeVertexNormals();

  // 3) Quatro rodas cilíndricas apoiadas exatamente em y = 0
  const rodasPartes: THREE.BufferGeometry[] = [];
  for (const sx of [-0.62, 0.62]) {
    for (const sz of [-0.82, 0.82]) {
      const r = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10);
      r.rotateZ(Math.PI / 2);
      r.translate(sx, 0.24, sz);
      rodasPartes.push(r);
    }
  }
  const rodas = mergeGeometries(rodasPartes)!;
  rodasPartes.forEach((p) => p.dispose());
  rodas.computeVertexNormals();

  return { carroceria, vidros, rodas };
}

/** Poste baixo de jardim / Via Dom Beda */
function criarGeometriaPoste() {
  const haste = new THREE.CylinderGeometry(0.05, 0.075, 2.9, 6).translate(0, 1.45, 0);
  const globo = new THREE.SphereGeometry(0.20, 7, 5).translate(0, 2.98, 0);
  const g = mergeGeometries([haste, globo])!;
  haste.dispose();
  globo.dispose();
  g.computeVertexNormals();
  return g;
}

/** Altura exata da colina do São Bento em função de (x, z) no mundo Three.js */
function alturaColina(x: number, z: number): number {
  const bx = x;
  const by = -z;
  const r = Math.hypot(bx, by);
  const a = Math.atan2(by, bx);
  const ond = 1.0 + 0.04 * Math.sin(3 * a + 0.5) + 0.03 * Math.cos(2 * a - 0.8);
  const r1 = 33.10 - 0.18;
  const rPlato = Math.min(r1 - 4.0, 23.2 * ond);
  const rMid = Math.min(r1 - 1.2, 27.6 * ond);
  if (r <= rPlato) return Z_PLATO;
  if (r <= rMid) {
    const t = (r - rPlato) / Math.max(0.1, rMid - rPlato);
    return Z_PLATO * (1 - t) + 0.78 * t;
  }
  const t = Math.min(1, (r - rMid) / Math.max(0.1, r1 - rMid));
  return 0.78 * (1 - t) + 0.42 * t;
}

export function MosteiroSaoBento({ fab }: { fab: Fabrica }) {
  const gltf = useLoader(GLTFLoader, urlPecas);

  // Texturas procedurais em canvas (3 texturas <= 256 px, UV em metros, RepeatWrapping)
  const texturas = useMemo(() => {
    const telha = criarTexturaTelhaClaustro();
    const laje = criarTexturaLajeCobertura();
    const terra = texturaManchada("#d8c29a", 0.07, 1993, 128);
    terra.repeat.set(0.18, 0.18);
    return { telha, laje, terra };
  }, []);

  const pecas = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const cacheMats = new Map<string, THREE.MeshStandardMaterial>();
    let idx = 1;
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      if (!m.name) m.name = `MosteiroSaoBento_Peca_${idx++}`;

      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const novos = mats.map((mat, k) => {
        if (!mat) return mat;
        const nomeMat = mat.name || `Mat_Mosteiro_${k + 1}`;
        const existente = cacheMats.get(nomeMat);
        if (existente) return existente;

        const std = mat.clone() as THREE.MeshStandardMaterial;
        std.name = nomeMat;

        // 1) Calibração quente do reboco creme-manteiga e marfim compensando o chão azul (#3a42c8) da HemisphereLight
        if (nomeMat === "Mat_Reboco_Creme_Manteiga") {
          std.color.set("#fae39e");
          std.roughness = 0.86;
          std.emissive.set("#6b501e");
          std.emissiveIntensity = 0.20;
        } else if (nomeMat === "Mat_Balaustrada_Marfim" || nomeMat === "Mat_Torre_Cobogo_Claro") {
          std.color.set("#fcf0c4");
          std.roughness = 0.83;
          std.emissive.set("#5c4a20");
          std.emissiveIntensity = 0.14;
        } else if (nomeMat === "Mat_Pilastras_Cinza_Taupe") {
          std.color.set("#7c786e");
          std.roughness = 0.85;
        } else if (nomeMat === "Mat_Telha_Claustro_Ceramica") {
          std.color.set("#ffffff");
          std.map = texturas.telha;
          std.roughness = 0.82;
          std.needsUpdate = true;
        } else if (nomeMat === "Mat_Cobertura_Laje_Cinza") {
          std.color.set("#ffffff");
          std.map = texturas.laje;
          std.roughness = 0.90;
          std.needsUpdate = true;
        } else if (nomeMat === "Mat_Patio_Terra_Batida" || nomeMat === "Mat_Via_Dom_Beda_Calcamento") {
          std.color.set(nomeMat === "Mat_Via_Dom_Beda_Calcamento" ? "#ece0c6" : "#ffffff");
          std.map = texturas.terra;
          std.roughness = 0.92;
          std.needsUpdate = true;
        }
        cacheMats.set(nomeMat, std);
        return std;
      });
      m.material = Array.isArray(m.material) ? novos : novos[0];
    });
    return clone;
  }, [gltf, texturas]);

  const geo = useMemo(() => {
    const carro = criarGeometriasCarro();
    return {
      troncoArvore: criarTroncoArvore(),
      copaArvore: criarCopaTropical(),
      troncoPalma: criarTroncoPalmeira(),
      coroaPalma: criarCoroaPalmeira(),
      bougainvillea: criarMoitaFloral(),
      vasoPlanta: new THREE.CylinderGeometry(0.32, 0.22, 0.62, 7).translate(0, 0.31, 0),
      folhaVaso: new THREE.ConeGeometry(0.55, 1.15, 7).translate(0, 1.05, 0),
      carroCorpo: carro.carroceria,
      carroVidros: carro.vidros,
      carroRodas: carro.rodas,
      poste: criarGeometriaPoste(),
    };
  }, []);

  const matsExtras = useMemo(() => {
    const carroCorpo = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.28, metalness: 0.30 });
    carroCorpo.name = "Mat_Carros_Carroceria";
    const carroVidro = new THREE.MeshStandardMaterial({ color: "#3d667a", roughness: 0.10, metalness: 0.35 });
    carroVidro.name = "Mat_Carros_Vidros";
    const carroRoda = new THREE.MeshStandardMaterial({ color: "#1d1f22", roughness: 0.88, metalness: 0.08 });
    carroRoda.name = "Mat_Carros_Rodas";
    const poste = new THREE.MeshStandardMaterial({ color: "#4c5156", roughness: 0.46, metalness: 0.28 });
    poste.name = "Mat_Postes_Via_Dom_Beda";
    return { carroCorpo, carroVidro, carroRoda, poste };
  }, []);

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      Object.values(matsExtras).forEach((m) => m.dispose());
      Object.values(texturas).forEach((t) => t.dispose());
      pecas.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.material) {
          const list = Array.isArray(m.material) ? m.material : [m.material];
          const vistos = new Set<THREE.Material>();
          list.forEach((mt) => {
            if (!vistos.has(mt)) {
              vistos.add(mt);
              mt.dispose();
            }
          });
        }
      });
    },
    [geo, matsExtras, texturas, pecas],
  );

  const dados = useMemo(() => {
    const rnd = aleatorio(1993);

    // 1. Bosques e maciços orgânicos (quebrando o anel artificial da borda + distância segura >= 4.4 m da Via Dom Beda!)
    const candArv: [number, number, number][] = [
      // Bosque denso Oeste (atrás do claustro e Ala Norte, misturando alturas)
      [-20.8, -14.8, 1.32], [-25.4, -12.6, 0.94], [-22.6, -7.8, 1.16],
      [-26.8, -3.2, 1.24], [-20.4, -0.6, 0.86], [-24.5, 4.8, 1.34],
      [-19.8, 8.6, 0.92], [-25.2, 11.4, 1.14], [-20.8, 16.2, 1.22],
      // Maciço Norte (atrás da Ala Norte e junto ao monólito)
      [-14.2, 22.8, 1.28], [-9.4, 21.4, 0.88], [-4.8, 25.4, 1.22],
      [2.8, 22.4, 1.08], [7.6, 25.2, 1.26], [13.8, 22.6, 0.96],
      // Bosque Sudoeste / Sul (atrás da Ala Sul do claustro)
      [-17.2, -20.6, 1.26], [-11.8, -23.4, 0.92], [-6.4, -20.2, 1.18],
      [-0.8, -24.8, 1.28], [5.8, -21.2, 1.06], [10.4, -24.6, 0.90],
      // Grupos discretos no quadrante NE e SE (100% FORA do leito da Via Dom Beda e sem tapar a fachada Leste!)
      [21.8, 19.2, 1.16], [25.6, 15.0, 0.86], [23.4, 11.2, 0.80],
      [26.4, -7.2, 0.96], [10.8, -19.8, 0.88],
      // 3 árvores ornamentais baixas nos 3 canteiros livres do claustro (quadrante SE fica livre para o catavento!)
      [-7.4, -4.3, 0.48], [-1.6, -4.3, 0.48], [-7.4, -8.1, 0.46],
    ];
    const arvores: [number, number, number, number, number][] = [];
    for (const [lx, ly, esc] of candArv) {
      const [wx, , wz] = localParaMundo(lx, ly, 0);
      if (Math.hypot(wx, wz) <= 30.2 && distanciaMinVia(wx, wz) >= 4.4) {
        const ySolo = alturaColina(wx, wz) - 0.06;
        arvores.push([wx, ySolo, wz, esc, rnd() * Math.PI * 2]);
      }
    }

    // 2. Palmeiras tropicais elegantes (ref-1.jpg junto à Ala Norte e jardins)
    const palmas: [number, number, number, number, number][] = [];
    for (const [lx, ly, esc] of [
      [8.2, 19.2, 0.96],   // palmeira à direita da Ala Norte (ref-1.jpg)
      [-1.8, -17.8, 1.08], // atrás da Ala Sul
      [13.4, -16.6, 1.02], // margem interna livre ao lado da Via Dom Beda
      [21.6, 15.2, 1.04],
      [-18.8, 13.8, 1.06],
    ] as const) {
      const [wx, , wz] = localParaMundo(lx, ly, 0);
      if (distanciaMinVia(wx, wz) >= 4.2) {
        palmas.push([wx, alturaColina(wx, wz) - 0.05, wz, esc, rnd() * Math.PI * 2]);
      }
    }

    // 3. Bougainvilleas rosa-magenta vivo junto à mureta balaustrada esquerda (ref-1.jpg)
    const bougs: [number, number, number, number, number][] = [];
    for (const [lx, ly, hOff, esc] of [
      [8.35, -3.2, 0.85, 1.05],
      [8.45, -7.2, 0.85, 0.98],
      [8.35, -11.4, 0.85, 1.10],
      [8.05, 1.6, 0.82, 0.85],
    ] as const) {
      const [wx, , wz] = localParaMundo(lx, ly, 0);
      bougs.push([wx, Z_PLATO + hOff, wz, esc, rnd() * Math.PI * 2]);
    }

    // 4. Vasos com dracenas/palmeirinhas flanqueando o pórtico, mureta esquerda e varanda superior direita
    const vasos: [number, number, number, number, number][] = [];
    for (const [lx, ly, hOff] of [
      [9.35, 3.05, 0.04], [9.35, 6.95, 0.04], [8.15, 17.8, 0.04],
      [7.85, -1.6, 0.04], [7.85, -4.8, 0.04],
      [6.55, 9.2, 3.55], [6.55, 14.8, 3.55],
    ] as const) {
      const [wx, , wz] = localParaMundo(lx, ly, 0);
      vasos.push([wx, Z_PLATO + hOff, wz, 0.95, rnd() * Math.PI * 2]);
    }

    // 5. Dois carros escuros estacionados no pátio de terra frontal (apoiados com rodas em Z_PLATO + 0.04)
    const carros: [number, number, number, number, number][] = [];
    for (const [lx, ly, giro] of [
      [11.4, 9.2, 0.18],                 // SUV escuro em frente à varanda direita (ref-1.jpg)
      [13.8, 17.0, -Math.PI / 2 + 0.12], // hatch escuro à direita da Ala Norte (ref-1.jpg)
    ] as const) {
      const [wx, , wz] = localParaMundo(lx, ly, 0);
      carros.push([wx, Z_PLATO + 0.04, wz, 1.0, giro]);
    }

    // 6. Postes discretos ao longo da borda interna da Via Dom Beda (fora da pista!)
    const postes: [number, number, number, number, number][] = [];
    for (const [lx, ly] of [
      [14.2, -22.2], [16.4, -15.4], [16.8, -8.2], [18.6, 8.8], [16.2, 17.2],
    ] as const) {
      const [wx, , wz] = localParaMundo(lx, ly, 0);
      if (distanciaMinVia(wx, wz) >= 3.1) {
        postes.push([wx, alturaColina(wx, wz) - 0.02, wz, 1.0, 0]);
      }
    }

    return { arvores, palmas, bougs, vasos, carros, postes };
  }, []);

  const refTrArv = useRef<THREE.InstancedMesh>(null);
  const refCoArv = useRef<THREE.InstancedMesh>(null);
  const refTrPal = useRef<THREE.InstancedMesh>(null);
  const refCoPal = useRef<THREE.InstancedMesh>(null);
  const refBoug = useRef<THREE.InstancedMesh>(null);
  const refVaso = useRef<THREE.InstancedMesh>(null);
  const refFolhaVaso = useRef<THREE.InstancedMesh>(null);
  const refCarrosCorpo = useRef<THREE.InstancedMesh>(null);
  const refCarrosVidros = useRef<THREE.InstancedMesh>(null);
  const refCarrosRodas = useRef<THREE.InstancedMesh>(null);
  const refPostes = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const tonsCopa = ["#3f7230", "#4f833b", "#326227", "#5c9145", "#467a34"];
    const tonsPalma = ["#4d7d34", "#3e6e29", "#5c8c3f"];
    const tonsBoug = ["#c92c63", "#db3e76", "#b22254"];
    const tonsCarro = ["#343c48", "#444d59"];

    posicionar(refTrArv.current!, dados.arvores);
    posicionar(
      refCoArv.current!,
      dados.arvores.map(([x, y, z, e, g]) => [x, y + 2.65 * e, z, e, g]),
      tonsCopa,
    );
    posicionar(refTrPal.current!, dados.palmas);
    posicionar(
      refCoPal.current!,
      dados.palmas.map(([x, y, z, e, g]) => [x, y + 3.82 * e, z, e, g]),
      tonsPalma,
    );
    posicionar(refBoug.current!, dados.bougs, tonsBoug);
    posicionar(refVaso.current!, dados.vasos);
    posicionar(refFolhaVaso.current!, dados.vasos);
    posicionar(refCarrosCorpo.current!, dados.carros, tonsCarro);
    posicionar(refCarrosVidros.current!, dados.carros);
    posicionar(refCarrosRodas.current!, dados.carros);
    posicionar(refPostes.current!, dados.postes);
  }, [dados]);

  return (
    <group name="Mosteiro_de_Sao_Bento_Fortaleza">
      <primitive object={pecas} />

      <instancedMesh
        name="Colina_Arvores_Troncos"
        ref={refTrArv}
        args={[geo.troncoArvore, fab.cor("#5c4836", 0.92), dados.arvores.length]}
        castShadow
      />
      <instancedMesh
        name="Colina_Arvores_Copas"
        ref={refCoArv}
        args={[geo.copaArvore, fab.cor("#ffffff", 0.88), dados.arvores.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Jardim_Palmeiras_Troncos"
        ref={refTrPal}
        args={[geo.troncoPalma, fab.cor("#78634e", 0.90), dados.palmas.length]}
        castShadow
      />
      <instancedMesh
        name="Jardim_Palmeiras_Coroas"
        ref={refCoPal}
        args={[geo.coroaPalma, fab.cor("#ffffff", 0.85), dados.palmas.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Entrada_Bougainvilleas_Flores"
        ref={refBoug}
        args={[geo.bougainvillea, fab.cor("#ffffff", 0.84), dados.bougs.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Portico_Vasos_Ornamentais"
        ref={refVaso}
        args={[geo.vasoPlanta, fab.cor("#8f8a7e", 0.86), dados.vasos.length]}
        castShadow
      />
      <instancedMesh
        name="Portico_Vasos_Folhagem"
        ref={refFolhaVaso}
        args={[geo.folhaVaso, fab.cor("#3b6e2f", 0.86), dados.vasos.length]}
        castShadow
      />
      <instancedMesh
        name="Patio_Carros_Carroceria"
        ref={refCarrosCorpo}
        args={[geo.carroCorpo, matsExtras.carroCorpo, dados.carros.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Patio_Carros_Vidros"
        ref={refCarrosVidros}
        args={[geo.carroVidros, matsExtras.carroVidro, dados.carros.length]}
        castShadow
      />
      <instancedMesh
        name="Patio_Carros_Rodas"
        ref={refCarrosRodas}
        args={[geo.carroRodas, matsExtras.carroRoda, dados.carros.length]}
        castShadow
      />
      <instancedMesh
        name="Via_Dom_Beda_Postes"
        ref={refPostes}
        args={[geo.poste, matsExtras.poste, dados.postes.length]}
        castShadow
      />
    </group>
  );
}
