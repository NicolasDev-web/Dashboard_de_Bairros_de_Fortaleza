import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../../Cena";
import { aleatorio, caixaChanfrada, posicionar } from "../../util/geometria";

const urlPecas = new URL("../pecas/igrejaFatima.glb", import.meta.url).href;

/**
 * Santuário / Igreja de Nossa Senhora de Fátima (Av. 13 de Maio, Bairro de Fátima; -3.7524955, -38.5266562).
 * Projeto modernista de Luciano Ribeiro Pamplona (1952–1955): fachada parabólica branca dupla,
 * vitral monumental de Nossa Senhora de Fátima em arco pleno, torre escalonada com terço em V e cruz branca,
 * planta em cruz latina (OSM way/1161529959, rumo 41° NE) com telhados cerâmicos e praça arborizada.
 */
export const ALTURA_ETIQUETA = 29.5;

// Referencial local idêntico ao blender/igrejaFatima.py (rumo 41° NE; Three.js: +x=Leste, +y=Cima, -z=Norte)
const RUMO = (41 * Math.PI) / 180;
const VX = Math.sin(RUMO), VZ = -Math.cos(RUMO); // +v aponta para NE (frente da fachada)
const UX = Math.cos(RUMO), UZ = Math.sin(RUMO);  // +u aponta para SE
const V_SHIFT = -4.2;
const Z_PRACA = 0.36;
const Y_ASFALTO = Z_PRACA + 0.03; // altura exata da superfície da Av. 13 de Maio (0.39 m)

/** Converte (u, v_local, altura y) para coordenadas Three.js (x, y, z) */
function localParaMundo(u: number, v: number, y: number): [number, number, number] {
  const vg = v + V_SHIFT;
  return [u * UX + vg * VX, y, u * UZ + vg * VZ];
}

/** Funde geometrias preservando normais suaves originais (converte para não-indexado sem achatar normais!) */
function fundirGeometrias(partes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = partes.map((g) => {
    if (!g.attributes.normal) g.computeVertexNormals();
    const ni = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(ni.attributes)) {
      if (k !== "position" && k !== "normal") ni.deleteAttribute(k);
    }
    g.dispose();
    return ni;
  });
  const merged = mergeGeometries(norm, false)!;
  norm.forEach((g) => g.dispose());
  return merged;
}

/** Cria o painel em arco pleno do grande vitral central (u ∈ [-1.80, 1.80], y ∈ [7.58, 15.20]) com UVs [0,1] */
function criarGeometriaVitralCentral(): THREE.BufferGeometry {
  const r = 1.80;
  const hRet = 5.82;
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(r, 0);
  shape.lineTo(r, hRet);
  shape.absarc(0, hRet, r, 0, Math.PI, false);
  shape.lineTo(-r, 0);

  const g = new THREE.ShapeGeometry(shape, 16);
  const pos = g.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  const hTot = hRet + r;
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = (pos.getX(i) + r) / (2 * r);
    uvs[i * 2 + 1] = pos.getY(i) / hTot;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/** Textura 1/4: Grande Vitral de Nossa Senhora de Fátima (128×256 px, inspirado em ref-1 e ref-2) */
function texturaVitralFatima(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 256;
  const g = cv.getContext("2d")!;

  const bg = g.createRadialGradient(64, 72, 8, 64, 110, 128);
  bg.addColorStop(0, "#5074aa");
  bg.addColorStop(0.35, "#254070");
  bg.addColorStop(1, "#14223a");
  g.fillStyle = bg;
  g.fillRect(0, 0, 128, 256);

  // Raios radiantes estilizados ao redor da auréola (ref-2.jpg)
  g.save();
  g.translate(64, 68);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a - 0.08) * 62, Math.sin(a - 0.08) * 62);
    g.lineTo(Math.cos(a + 0.08) * 62, Math.sin(a + 0.08) * 62);
    g.closePath();
    g.fillStyle = i % 3 === 0 ? "rgba(226,184,82,0.52)" : i % 3 === 1 ? "rgba(194,70,58,0.44)" : "rgba(82,152,198,0.44)";
    g.fill();
  }
  g.restore();

  // Auréola dourada
  g.beginPath();
  g.arc(64, 66, 22, 0, Math.PI * 2);
  g.fillStyle = "rgba(232,192,88,0.58)";
  g.fill();

  // Silhueta luminosa do manto de Nossa Senhora de Fátima
  g.beginPath();
  g.moveTo(64, 52);
  g.quadraticCurveTo(42, 76, 36, 152);
  g.lineTo(92, 152);
  g.quadraticCurveTo(86, 76, 64, 52);
  g.closePath();
  const manto = g.createLinearGradient(36, 52, 92, 165);
  manto.addColorStop(0, "#dfd0a4");
  manto.addColorStop(0.5, "#a6c0dc");
  manto.addColorStop(1, "#6282a8");
  g.fillStyle = manto;
  g.fill();

  // Túnica central clara + rosto
  g.fillStyle = "#ece0b8";
  g.beginPath();
  g.ellipse(64, 66, 8, 10, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(54, 78);
  g.lineTo(74, 78);
  g.lineTo(78, 152);
  g.lineTo(50, 152);
  g.closePath();
  g.fillStyle = "#e0d2a8";
  g.fill();

  // Base com cenas dos pastorinhos em tons quentes
  g.fillStyle = "#2d483c";
  g.fillRect(0, 165, 128, 91);
  const coresBase = ["#ac4a3a", "#d09e48", "#427698", "#7a523c"];
  for (let i = 0; i < 4; i++) {
    g.fillStyle = coresBase[i];
    g.fillRect(10 + i * 28, 176, 22, 64);
  }

  // Grade escura de chumbos
  g.strokeStyle = "rgba(18,22,28,0.72)";
  g.lineWidth = 2;
  for (let y = 24; y < 256; y += 26) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(128, y);
    g.stroke();
  }
  for (let x = 22; x < 128; x += 21) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 256);
    g.stroke();
  }

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Textura 2/4: Faixa horizontal de 4 vitrais coloridos sobre o pórtico (128×64 px, realce fiel a ref-2) */
function texturaFaixaVitrais(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 64;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#1c2d46";
  g.fillRect(0, 0, 128, 64);

  // 4 painéis principais sobre os 4 vãos do pórtico + 2 pontas externas
  const paineis = [
    { x0: 10, w: 26, fundo: "#29547c", cena: "#c64638", halo: "#e2b44c" },
    { x0: 38, w: 24, fundo: "#305f48", cena: "#d6a044", halo: "#e8ca6e" },
    { x0: 66, w: 24, fundo: "#2a4c78", cena: "#d8b454", halo: "#f0d47e" },
    { x0: 92, w: 26, fundo: "#3c4b76", cena: "#bd4a3c", halo: "#dca848" },
  ];
  for (const p of paineis) {
    const gr = g.createLinearGradient(p.x0, 0, p.x0, 64);
    gr.addColorStop(0, p.fundo);
    gr.addColorStop(0.5, "#223b5a");
    gr.addColorStop(1, "#2a4636");
    g.fillStyle = gr;
    g.fillRect(p.x0, 4, p.w, 56);

    // Brilho dourado superior do painel
    const cx = p.x0 + p.w * 0.5;
    g.fillStyle = p.halo;
    g.globalAlpha = 0.72;
    g.beginPath();
    g.arc(cx, 18, 7, 0, Math.PI * 2);
    g.fill();

    // Silhueta sacra colorida (manto/figura em vitral)
    g.fillStyle = p.cena;
    g.globalAlpha = 0.85;
    g.beginPath();
    g.moveTo(cx, 16);
    g.lineTo(cx - 7, 54);
    g.lineTo(cx + 7, 54);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
  }

  // Pontas laterais em azul-âmbar
  g.fillStyle = "#34648c";
  g.fillRect(2, 6, 7, 52);
  g.fillRect(119, 6, 7, 52);
  g.fillStyle = "#c89640";
  g.fillRect(3, 18, 5, 24);
  g.fillRect(120, 18, 5, 24);

  // Grade escura de chumbos de vitral
  g.strokeStyle = "rgba(16,20,28,0.82)";
  g.lineWidth = 1.8;
  for (let x = 0; x <= 128; x += 12) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 64);
    g.stroke();
  }
  for (let y = 16; y < 64; y += 16) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(128, y);
    g.stroke();
  }

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Textura 3/4: Telhas cerâmicas coloniais capa-e-canal (256×256 px, RepeatWrapping, UV em metros) */
function texturaTelhasCeramica(): THREE.CanvasTexture {
  const tam = 256;
  const cv = document.createElement("canvas");
  cv.width = tam;
  cv.height = tam;
  const g = cv.getContext("2d")!;
  const rnd = aleatorio(1952);

  // Base terracota fiel à ficha (#b25536)
  g.fillStyle = "#b25536";
  g.fillRect(0, 0, tam, tam);

  const cols = 16; // 16 canais por bloco de ~2.3 m (~14 cm/canal em escala maquete legível)
  const rows = 8;  // 8 fiadas horizontais
  const cw = tam / cols;
  const rh = tam / rows;

  const tons = ["#a64c2f", "#b25536", "#bc5e3d", "#9d462b", "#b85a3a", "#ad5032"];
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      // Variação sutil de queima por telha individual
      g.fillStyle = tons[Math.floor(rnd() * tons.length)];
      g.fillRect(x0, y0, cw, rh);

      // Perfil cilíndrico capa-e-canal (luz à esquerda da capa, sombra no canal)
      const grad = g.createLinearGradient(x0, y0, x0 + cw, y0);
      grad.addColorStop(0.0, "rgba(255,220,190,0.14)");
      grad.addColorStop(0.38, "rgba(255,255,255,0.06)");
      grad.addColorStop(0.70, "rgba(0,0,0,0.14)");
      grad.addColorStop(1.0, "rgba(0,0,0,0.24)");
      g.fillStyle = grad;
      g.fillRect(x0, y0, cw, rh);
    }
    // Sombra horizontal da borda inferior de cada fiada de telhas
    g.fillStyle = "rgba(42,16,8,0.28)";
    g.fillRect(0, y0 + rh - 4, tam, 4);
    g.fillStyle = "rgba(255,220,195,0.09)";
    g.fillRect(0, y0, tam, 2);
  }

  // Micro-variação suave de pátina cerâmica (sem sujeira excessiva)
  for (let i = 0; i < 160; i++) {
    const v = (rnd() - 0.5) * 0.10;
    g.fillStyle = v > 0 ? `rgba(255,230,205,${v})` : `rgba(38,14,6,${-v})`;
    g.fillRect(rnd() * tam, rnd() * tam, 4 + rnd() * 14, 3 + rnd() * 10);
  }

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.42, 0.42); // UV em metros -> ~2.4 m por repetição (leitura nítida sem moiré)
  t.anisotropy = 4;
  return t;
}

/** Textura 4/4: Variação orgânica suave para o gramado dos canteiros (128×128 px, RepeatWrapping, UV em metros) */
function texturaGramadoSuave(): THREE.CanvasTexture {
  const tam = 128;
  const cv = document.createElement("canvas");
  cv.width = tam;
  cv.height = tam;
  const g = cv.getContext("2d")!;
  const rnd = aleatorio(1955);

  g.fillStyle = "#5f8c42";
  g.fillRect(0, 0, tam, tam);

  // Manchas radiais orgânicas suaves com wrap perfeito nas bordas (sem quadriculado!)
  for (let i = 0; i < 65; i++) {
    const cx = rnd() * tam;
    const cy = rnd() * tam;
    const raio = 10 + rnd() * 22;
    const claro = rnd() > 0.48;
    const cor = claro ? "rgba(130,176,82,0.16)" : "rgba(42,74,28,0.15)";
    for (const ox of [-tam, 0, tam]) {
      for (const oy of [-tam, 0, tam]) {
        const px = cx + ox, py = cy + oy;
        if (px + raio < 0 || px - raio > tam || py + raio < 0 || py - raio > tam) continue;
        const gr = g.createRadialGradient(px, py, 0, px, py, raio);
        gr.addColorStop(0, cor);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr;
        g.beginPath();
        g.arc(px, py, raio, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  // Micro-textura sutil de folhagem de grama
  for (let i = 0; i < 260; i++) {
    const x = rnd() * tam;
    const y = rnd() * tam;
    g.fillStyle = rnd() > 0.5 ? "rgba(155,198,96,0.12)" : "rgba(38,68,24,0.12)";
    g.fillRect(x, y, 2, 2);
  }

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.14, 0.14);
  t.anisotropy = 4;
  return t;
}

/** Cria uma copa orgânica multi-lóbulo com smooth shading real (esferas indexadas deformadas, leve e orgânica) */
function criarCopaMultiLobulo(
  lobulos: [number, number, number, number, number, number][],
  semente: number,
): THREE.BufferGeometry {
  const rnd = aleatorio(semente);
  const partes: THREE.BufferGeometry[] = [];
  for (const [dx, dy, dz, rx, ry, rz] of lobulos) {
    // SphereGeometry(1, 9, 7) é indexada (~108 tris/lóbulo) -> smooth shading limpo e baixo polycount!
    const g = new THREE.SphereGeometry(1.0, 9, 7);
    const pos = g.attributes.position;
    const f1 = 2.2 + rnd() * 0.6;
    const f2 = 2.4 + rnd() * 0.6;
    const p1 = rnd() * Math.PI * 2;
    const p2 = rnd() * Math.PI * 2;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const onda =
        1.0 +
        0.10 * Math.sin(vx * f1 + p1) * Math.cos(vz * f2 + p2) +
        0.06 * Math.sin(vy * 3.0 + vx * 1.8 + p2);
      pos.setXYZ(i, vx * rx * onda + dx, vy * ry * onda + dy, vz * rz * onda + dz);
    }
    // Recalcula normais suaves ENQUANTO indexada para suavidade orgânica real
    g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) {
      if (k !== "position" && k !== "normal") g.deleteAttribute(k);
    }
    partes.push(g);
  }
  const merged = mergeGeometries(partes, false)!;
  partes.forEach((g) => g.dispose());
  return merged;
}

/** Tronco superior marrom com pequena bifurcação orgânica em Y sobre a base caiada de branco */
function criarTroncoSuperior(): THREE.BufferGeometry {
  const principal = new THREE.CylinderGeometry(0.11, 0.16, 1.32, 7);
  principal.translate(0, 1.78, 0);
  const galhoA = new THREE.CylinderGeometry(0.055, 0.095, 0.92, 6);
  galhoA.rotateZ(0.48);
  galhoA.translate(-0.24, 2.38, 0.08);
  const galhoB = new THREE.CylinderGeometry(0.055, 0.095, 0.88, 6);
  galhoB.rotateZ(-0.44);
  galhoB.rotateY(1.1);
  galhoB.translate(0.22, 2.36, -0.10);
  return fundirGeometrias([principal, galhoA, galhoB]);
}

/** Carro compacto 3D: carroceria (base em y=0.13 para encaixar sobre as rodas tocando y=0) */
function criarCarroCarroceria(): THREE.BufferGeometry {
  const base = caixaChanfrada(1.12, 0.36, 2.26, 0.065);
  base.translate(0, 0.13, 0);
  const cabine = caixaChanfrada(0.95, 0.30, 1.10, 0.06);
  cabine.translate(0, 0.45, -0.10);
  return fundirGeometrias([base, cabine]);
}

/** Carro compacto 3D: 4 rodas cilíndricas tocando exatamente y = 0.00 */
function criarCarroRodas(): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  const r = 0.18;
  for (const sx of [-0.52, 0.52]) {
    for (const sz of [-0.66, 0.66]) {
      const roda = new THREE.CylinderGeometry(r, r, 0.14, 10);
      roda.rotateZ(Math.PI / 2);
      roda.translate(sx, r, sz);
      partes.push(roda);
    }
  }
  return fundirGeometrias(partes);
}

/** Carro compacto 3D: para-brisa frontal, vidro traseiro e janelas laterais */
function criarCarroVidros(): THREE.BufferGeometry {
  // Faixa de vidros laterais ligeiramente mais larga que a cabine (0.98 > 0.95)
  const laterais = caixaChanfrada(0.98, 0.20, 0.92, 0.015);
  laterais.translate(0, 0.48, -0.10);
  // Para-brisa frontal e vidro traseiro ligeiramente à frente/atrás da cabine
  const frenteTras = caixaChanfrada(0.84, 0.21, 1.13, 0.015);
  frenteTras.translate(0, 0.48, -0.10);
  return fundirGeometrias([laterais, frenteTras]);
}

/** Ônibus urbano de Fortaleza: 4 rodas 3D tocando exatamente y = 0.00 */
function criarOnibusRodas(): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  const r = 0.35;
  for (const sx of [-0.74, 0.74]) {
    for (const sz of [-1.62, 1.62]) {
      const roda = new THREE.CylinderGeometry(r, r, 0.24, 12);
      roda.rotateZ(Math.PI / 2);
      roda.translate(sx, r, sz);
      partes.push(roda);
    }
  }
  // Para-choques dianteiro e traseiro escuros
  const pcF = caixaChanfrada(1.70, 0.24, 0.18, 0.04);
  pcF.translate(0, 0.26, 2.66);
  const pcT = caixaChanfrada(1.70, 0.24, 0.18, 0.04);
  pcT.translate(0, 0.26, -2.66);
  partes.push(pcF, pcT);
  return fundirGeometrias(partes);
}

/** Ônibus urbano: calotas metálicas das 4 rodas */
function criarOnibusCalotas(): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  for (const sx of [-0.84, 0.84]) {
    for (const sz of [-1.62, 1.62]) {
      const cal = new THREE.CylinderGeometry(0.18, 0.18, 0.08, 10);
      cal.rotateZ(Math.PI / 2);
      cal.translate(sx, 0.35, sz);
      partes.push(cal);
    }
  }
  return fundirGeometrias(partes);
}

/** Ônibus urbano: vidros laterais, para-brisa frontal largo e vidro traseiro */
function criarOnibusVidros(): THREE.BufferGeometry {
  // Faixa de janelas laterais (saliente 2 cm para leitura nítida)
  const lat = caixaChanfrada(1.70, 0.68, 4.92, 0.02);
  lat.translate(0, 1.08, 0.06);
  // Para-brisa frontal + vidro traseiro
  const ft = caixaChanfrada(1.52, 0.78, 5.44, 0.02);
  ft.translate(0, 1.00, 0);
  return fundirGeometrias([lat, ft]);
}

/** Ônibus urbano: teto branco + condensador de ar-condicionado */
function criarOnibusTeto(): THREE.BufferGeometry {
  const teto = caixaChanfrada(1.62, 0.16, 5.28, 0.06);
  teto.translate(0, 1.94, 0);
  const ac = caixaChanfrada(0.96, 0.14, 1.55, 0.04);
  ac.translate(0, 2.08, -0.25);
  return fundirGeometrias([teto, ac]);
}

/** Poste clássico da Praça de Fátima (haste esguia + luminária cônica, ref-1.jpg) */
function criarGeometriaPoste(): THREE.BufferGeometry {
  const haste = new THREE.CylinderGeometry(0.055, 0.085, 3.4, 7);
  haste.translate(0, 1.7, 0);
  const cupula = new THREE.ConeGeometry(0.28, 0.34, 7);
  cupula.rotateX(Math.PI);
  cupula.translate(0, 3.45, 0);
  return fundirGeometrias([haste, cupula]);
}

/** Banco de praça simples (assento + encosto + 2 pés) */
function criarGeometriaBanco(): THREE.BufferGeometry {
  const assento = caixaChanfrada(1.45, 0.09, 0.44, 0.02);
  assento.translate(0, 0.38, 0);
  const encosto = caixaChanfrada(1.45, 0.32, 0.07, 0.02);
  encosto.translate(0, 0.56, -0.19);
  const peE = caixaChanfrada(0.09, 0.36, 0.38, 0.015);
  peE.translate(-0.56, 0.18, 0);
  const peD = caixaChanfrada(0.09, 0.36, 0.38, 0.015);
  peD.translate(0.56, 0.18, 0);
  return fundirGeometrias([assento, encosto, peE, peD]);
}

export function IgrejaFatima({ fab }: { fab: Fabrica }) {
  const gltf = useLoader(GLTFLoader, urlPecas);

  // Materiais com texturas procedurais (total = exatamente 4 texturas <= 256 px)
  const matTelha = useMemo(() => {
    const tex = texturaTelhasCeramica();
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.82,
      metalness: 0.0,
    });
    m.name = "Mat_Telha_Ceramica_Texturizada";
    return m;
  }, []);

  const matGrama = useMemo(() => {
    const tex = texturaGramadoSuave();
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.93,
      metalness: 0.0,
    });
    m.name = "Mat_Canteiro_Grama_Texturizada";
    return m;
  }, []);

  const matVitralCentral = useMemo(() => {
    const tex = texturaVitralFatima();
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.24,
      roughness: 0.24,
      metalness: 0.14,
    });
    m.name = "Mat_Vitral_Nossa_Senhora_Fatima";
    return m;
  }, []);

  const matFaixaVitral = useMemo(() => {
    const tex = texturaFaixaVitrais();
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.14,
    });
    m.name = "Mat_Vitral_Faixa_Portico";
    return m;
  }, []);

  const matPoste = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#3d444e", roughness: 0.44, metalness: 0.30 });
    m.name = "Mat_Postes_Praca_Fatima";
    return m;
  }, []);

  const matCarro = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.34, metalness: 0.22 });
    m.name = "Mat_Veiculos_Pintura";
    return m;
  }, []);

  const matPneu = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#1e2228", roughness: 0.90, metalness: 0.04 });
    m.name = "Mat_Veiculos_Pneus";
    return m;
  }, []);

  const matVidroVeiculo = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#1c2838", roughness: 0.16, metalness: 0.24 });
    m.name = "Mat_Veiculos_Vidros";
    return m;
  }, []);

  const matOnibusAzul = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#68a6c8", roughness: 0.36, metalness: 0.20 });
    m.name = "Mat_Onibus_Azul_Fortaleza";
    return m;
  }, []);

  const pecas = useMemo(() => {
    const clone = gltf.scene.clone(true);
    let idx = 1;
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        if (!m.name) m.name = `IgrejaFatima_Peca_${idx++}`;
        // Aplica texturas procedurais em canvas nos telhados e no gramado (UVs em metros do Blender)
        if (m.name === "Telhados_Ceramica_Principal") {
          m.material = matTelha;
        } else if (m.name === "Praca_Canteiros_Verdes") {
          m.material = matGrama;
        } else {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mat, k) => {
            if (mat && !mat.name) mat.name = `Mat_IgrejaFatima_${k + 1}`;
          });
        }
      }
    });
    return clone;
  }, [gltf, matTelha, matGrama]);

  const geo = useMemo(
    () => ({
      vitralCentral: criarGeometriaVitralCentral(),
      faixaVitral: new THREE.PlaneGeometry(10.8, 1.88),
      // Base do tronco caiada de branco (detalhe documental de ref-1.jpg!) + tronco superior bifurcado
      troncoCaiado: new THREE.CylinderGeometry(0.16, 0.21, 1.15, 7).translate(0, 0.575, 0),
      troncoSuperior: criarTroncoSuperior(),
      // 3 arquétipos orgânicos multi-lóbulo (substituindo icospheres detail=1 repetitivas!)
      copaA: criarCopaMultiLobulo(
        [
          [0.0, 0.0, 0.0, 1.38, 0.84, 1.28],
          [0.72, 0.36, 0.42, 0.96, 0.72, 0.92],
          [-0.68, 0.28, -0.35, 1.02, 0.74, 0.96],
          [0.12, 0.68, -0.45, 0.88, 0.68, 0.84],
        ],
        101,
      ),
      copaB: criarCopaMultiLobulo(
        [
          [0.0, 0.05, 0.0, 1.26, 0.96, 1.22],
          [-0.62, 0.42, 0.48, 0.92, 0.76, 0.88],
          [0.64, 0.22, -0.42, 0.94, 0.72, 0.90],
          [0.18, 0.78, 0.16, 0.84, 0.72, 0.82],
          [-0.25, -0.15, -0.58, 0.82, 0.62, 0.78],
        ],
        202,
      ),
      copaC: criarCopaMultiLobulo(
        [
          [0.0, 0.12, 0.0, 1.14, 1.06, 1.10],
          [0.54, 0.52, 0.26, 0.82, 0.78, 0.80],
          [-0.50, 0.36, -0.34, 0.86, 0.74, 0.82],
          [-0.08, 0.96, 0.14, 0.74, 0.68, 0.74],
        ],
        303,
      ),
      poste: criarGeometriaPoste(),
      banco: criarGeometriaBanco(),
      carroCarroceria: criarCarroCarroceria(),
      carroRodas: criarCarroRodas(),
      carroVidros: criarCarroVidros(),
      onibusCarroceria: caixaChanfrada(1.66, 1.72, 5.40, 0.10).translate(0, 0.28, 0),
      onibusTeto: criarOnibusTeto(),
      onibusFaixa: caixaChanfrada(1.69, 0.20, 5.42, 0.02).translate(0, 0.64, 0),
      onibusVidros: criarOnibusVidros(),
      onibusRodas: criarOnibusRodas(),
      onibusCalotas: criarOnibusCalotas(),
      onibusFarois: fundirGeometrias([
        caixaChanfrada(0.26, 0.14, 0.06, 0.01).translate(-0.54, 0.56, 2.71),
        caixaChanfrada(0.26, 0.14, 0.06, 0.01).translate(0.54, 0.56, 2.71),
      ]),
    }),
    [],
  );

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      matTelha.map?.dispose();
      matTelha.dispose();
      matGrama.map?.dispose();
      matGrama.dispose();
      matVitralCentral.map?.dispose();
      matVitralCentral.dispose();
      matFaixaVitral.map?.dispose();
      matFaixaVitral.dispose();
      matPoste.dispose();
      matCarro.dispose();
      matPneu.dispose();
      matVidroVeiculo.dispose();
      matOnibusAzul.dispose();
    },
    [
      geo,
      matTelha,
      matGrama,
      matVitralCentral,
      matFaixaVitral,
      matPoste,
      matCarro,
      matPneu,
      matVidroVeiculo,
      matOnibusAzul,
    ],
  );

  // Listas determinísticas de árvores (com folga real sem clipping!), postes, bancos e veículos
  const dados = useMemo(() => {
    const rnd = aleatorio(1955);

    // 1. Árvores frondosas dos canteiros laterais NW/SE, praça frontal e fundos (0% clipping!)
    // Edifício em (u, vg): nave/alas |u|<=8.5, transepto+escadas |u|<=14.8 em vg∈[-16.4,-7.0], sacristia |u|<=9.1 em vg∈[-25.1,-19.8]
    const candidatosArvores: [number, number, number, number][] = [
      // [u, vg, escala, tipoCopa (0=A, 1=B, 2=C)]
      // Canteiros frontais flanqueando o adro/estacionamento (ref-1.jpg)
      [13.8, 16.0, 1.06, 0], [17.8, 16.8, 1.12, 1], [20.6, 13.8, 0.94, 2],
      [-13.8, 16.0, 1.08, 1], [-17.8, 16.8, 1.02, 0], [-20.6, 13.8, 0.96, 2],
      // Praça arborizada lateral SE (afastadas do transepto e escada lateral!)
      [16.2, 9.2, 1.12, 1], [21.2, 6.2, 1.18, 0], [17.4, 1.8, 1.04, 2],
      [24.0, 0.2, 1.12, 0], [19.4, -5.2, 1.06, 1], [23.8, -8.8, 1.14, 0],
      [19.2, -13.8, 1.02, 2], [22.2, -16.8, 1.06, 1],
      // Praça arborizada lateral NW (afastadas do transepto e escada lateral!)
      [-16.2, 9.2, 1.10, 0], [-21.2, 6.2, 1.16, 1], [-17.4, 1.8, 1.04, 2],
      [-24.0, 0.2, 1.14, 1], [-19.4, -5.2, 1.06, 0], [-23.8, -8.8, 1.14, 2],
      [-19.2, -13.8, 1.02, 1], [-22.2, -16.8, 1.06, 0],
      // Cinturão verde nos fundos SW (folga > 1.7 m do beiral da sacristia em vg=-25.1 e |u|=9.1!)
      [-15.2, -23.8, 0.96, 1], [-5.4, -28.4, 0.90, 2], [5.2, -28.4, 0.92, 0], [15.0, -23.6, 0.98, 1],
    ];

    const arvores: [number, number, number, number, number][] = [];
    const copasA: [number, number, number, number, number][] = [];
    const copasB: [number, number, number, number, number][] = [];
    const copasC: [number, number, number, number, number][] = [];

    for (const [u, vg, esc, tipo] of candidatosArvores) {
      const [x, , z] = localParaMundo(u, vg - V_SHIFT, Z_PRACA + 0.14);
      if (Math.hypot(x, z) <= 30.2) {
        const giro = rnd() * Math.PI * 2;
        const yBase = Z_PRACA + 0.14;
        arvores.push([x, yBase, z, esc, giro]);
        const itemCopa: [number, number, number, number, number] = [x, yBase + 2.85 * esc, z, esc, giro];
        if (tipo === 0) copasA.push(itemCopa);
        else if (tipo === 1) copasB.push(itemCopa);
        else copasC.push(itemCopa);
      }
    }

    // 2. Postes clássicos da Praça de Fátima e da Av. 13 de Maio
    const postes: [number, number, number, number, number][] = [];
    const ptsPoste: [number, number][] = [
      [9.6, 14.5], [-9.6, 14.5],
      [11.0, 21.4], [-11.0, 21.4], [3.8, 21.4], [-3.8, 21.4],
      [15.0, 12.2], [-15.0, 12.2],
    ];
    for (const [u, vg] of ptsPoste) {
      const [x, , z] = localParaMundo(u, vg - V_SHIFT, Z_PRACA);
      if (Math.hypot(x, z) <= 31.2) {
        postes.push([x, Z_PRACA, z, 1, 0]);
      }
    }

    // 3. Bancos de praça voltados para o adro frontal
    const bancos: [number, number, number, number, number][] = [];
    const rotFrente = -RUMO;
    for (const [u, vg, giro] of [
      [10.8, 16.5, rotFrente + Math.PI / 2],
      [10.8, 18.8, rotFrente + Math.PI / 2],
      [-10.8, 16.5, rotFrente - Math.PI / 2],
      [-10.8, 18.8, rotFrente - Math.PI / 2],
    ] as const) {
      const [x, , z] = localParaMundo(u, vg - V_SHIFT, Z_PRACA);
      bancos.push([x, Z_PRACA, z, 1, giro]);
    }

    // 4. Carros no pátio frontal (ref-1.jpg, y = Z_PRACA) e na Av. 13 de Maio (y = Y_ASFALTO, longe da faixa e do ônibus!)
    const rotAv = Math.atan2(UX, UZ);
    const carros: [number, number, number, number, number][] = [];
    const ptsCarros: [number, number, number, number][] = [
      // [u, vg, yChao, giro]
      [5.4, 15.8, Z_PRACA, rotFrente + 0.12],
      [-6.8, 16.2, Z_PRACA, rotAv],
      // Fluxo na Av. 13 de Maio (fora da faixa u∈[-2.8,2.8] e sem colidir com o ônibus em u=8.4!)
      [-13.0, 24.4, Y_ASFALTO, rotAv],
      [-6.2, 24.4, Y_ASFALTO, rotAv],
      [15.6, 24.4, Y_ASFALTO, rotAv],
      [-8.5, 28.5, Y_ASFALTO, rotAv + Math.PI],
      [7.2, 28.5, Y_ASFALTO, rotAv + Math.PI],
    ];
    for (const [u, vg, yChao, giro] of ptsCarros) {
      const [x, , z] = localParaMundo(u, vg - V_SHIFT, yChao);
      if (Math.hypot(x, z) <= 30.8) {
        carros.push([x, yChao, z, 1, giro]);
      }
    }

    return { arvores, copasA, copasB, copasC, postes, bancos, carros, rotAv };
  }, []);

  const refTrCaiado = useRef<THREE.InstancedMesh>(null);
  const refTrSup = useRef<THREE.InstancedMesh>(null);
  const refCopaA = useRef<THREE.InstancedMesh>(null);
  const refCopaB = useRef<THREE.InstancedMesh>(null);
  const refCopaC = useRef<THREE.InstancedMesh>(null);
  const refPostes = useRef<THREE.InstancedMesh>(null);
  const refBancos = useRef<THREE.InstancedMesh>(null);
  const refCarroCorpo = useRef<THREE.InstancedMesh>(null);
  const refCarroRodas = useRef<THREE.InstancedMesh>(null);
  const refCarroVidros = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const tonsA = ["#3b6e2c", "#4b7f36", "#315f26", "#568a3f"];
    const tonsB = ["#457832", "#356429", "#52863c", "#3f722e"];
    const tonsC = ["#2f5d25", "#4c8038", "#3d6f2d"];
    const tonsCarro = ["#d4d8dc", "#9e2b26", "#2c3440", "#eceef0", "#3a5678", "#c8c2b6", "#58606a"];

    posicionar(refTrCaiado.current!, dados.arvores);
    posicionar(refTrSup.current!, dados.arvores);
    posicionar(refCopaA.current!, dados.copasA, tonsA);
    posicionar(refCopaB.current!, dados.copasB, tonsB);
    posicionar(refCopaC.current!, dados.copasC, tonsC);
    posicionar(refPostes.current!, dados.postes);
    posicionar(refBancos.current!, dados.bancos);
    posicionar(refCarroCorpo.current!, dados.carros, tonsCarro);
    posicionar(refCarroRodas.current!, dados.carros);
    posicionar(refCarroVidros.current!, dados.carros);
  }, [dados]);

  // Posição dos painéis de vitral (alinhados no plano v_wall=10.05 atrás dos pilares brancos)
  const posVitralCentral = useMemo(() => localParaMundo(0, 10.14, 7.58), []);
  const posFaixaVitral = useMemo(() => localParaMundo(0, 10.14, 6.16), []);

  // Ônibus azul-celeste fora da faixa de pedestres (u=8.4 -> u∈[5.7,11.1], em frente ao abrigo!) e apoiado em Y_ASFALTO!
  const posOnibus = useMemo(() => localParaMundo(8.4, 24.4 - V_SHIFT, Y_ASFALTO), []);

  // Rotação Y para a normal +Z do PlaneGeometry apontar exatamente para (VX, 0, VZ) (Nordeste)
  const rotFachadaY = Math.atan2(VX, VZ);

  return (
    <group name="Santuario_Igreja_de_Fatima">
      <primitive object={pecas} />

      {/* Grande Vitral Central de Nossa Senhora de Fátima (textura canvas procedural) */}
      <mesh
        name="Vitral_Monumental_Nossa_Senhora_Fatima"
        geometry={geo.vitralCentral}
        material={matVitralCentral}
        position={posVitralCentral}
        rotation={[0, rotFachadaY, 0]}
      />

      {/* Faixa de 4 vitrais sobre o pórtico térreo */}
      <mesh
        name="Vitral_Faixa_Horizontal_Portico"
        geometry={geo.faixaVitral}
        material={matFaixaVitral}
        position={posFaixaVitral}
        rotation={[0, rotFachadaY, 0]}
      />

      {/* Ônibus azul-celeste típico de Fortaleza apoiado no asfalto em frente à parada (fora da faixa!) */}
      <group name="Avenida_Onibus_Urbano" position={posOnibus} rotation={[0, dados.rotAv, 0]}>
        <mesh
          name="Onibus_Carroceria_Principal"
          geometry={geo.onibusCarroceria}
          material={matOnibusAzul}
          castShadow
          receiveShadow
        />
        <mesh
          name="Onibus_Teto_Branco"
          geometry={geo.onibusTeto}
          material={fab.cor("#eef2f4", 0.48)}
          castShadow
          receiveShadow
        />
        <mesh
          name="Onibus_Faixa_Vermelha"
          geometry={geo.onibusFaixa}
          material={fab.cor("#b84038", 0.42)}
          castShadow
        />
        <mesh
          name="Onibus_Vidros_e_Parabrisa"
          geometry={geo.onibusVidros}
          material={matVidroVeiculo}
        />
        <mesh
          name="Onibus_Rodas_e_Parachoques"
          geometry={geo.onibusRodas}
          material={matPneu}
          castShadow
        />
        <mesh
          name="Onibus_Calotas_Rodas"
          geometry={geo.onibusCalotas}
          material={fab.cor("#b2bac2", 0.45)}
        />
        <mesh
          name="Onibus_Farois_Dianteiros"
          geometry={geo.onibusFarois}
          material={fab.cor("#f2ecd4", 0.35)}
        />
      </group>

      {/* Paisagismo: árvores frondosas multi-lóbulo com base do tronco caiada de branco (ref-1.jpg) */}
      <instancedMesh
        name="Praca_Arvores_Troncos_Caiados"
        ref={refTrCaiado}
        args={[geo.troncoCaiado, fab.cor("#ece9e0", 0.90), dados.arvores.length]}
        castShadow
      />
      <instancedMesh
        name="Praca_Arvores_Troncos_Superiores"
        ref={refTrSup}
        args={[geo.troncoSuperior, fab.cor("#5e4a38", 0.92), dados.arvores.length]}
        castShadow
      />
      <instancedMesh
        name="Praca_Arvores_Copas_Largas"
        ref={refCopaA}
        args={[geo.copaA, fab.cor("#ffffff", 0.88), dados.copasA.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Praca_Arvores_Copas_Medias"
        ref={refCopaB}
        args={[geo.copaB, fab.cor("#ffffff", 0.88), dados.copasB.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Praca_Arvores_Copas_Altas"
        ref={refCopaC}
        args={[geo.copaC, fab.cor("#ffffff", 0.88), dados.copasC.length]}
        castShadow
        receiveShadow
      />

      {/* Postes, bancos e veículos com rodas e vidros */}
      <instancedMesh
        name="Praca_Postes_Iluminacao"
        ref={refPostes}
        args={[geo.poste, matPoste, dados.postes.length]}
        castShadow
      />
      <instancedMesh
        name="Praca_Bancos_Madeira"
        ref={refBancos}
        args={[geo.banco, fab.cor("#6b4c35", 0.84), dados.bancos.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Avenida_e_Adro_Veiculos_Carroceria"
        ref={refCarroCorpo}
        args={[geo.carroCarroceria, matCarro, dados.carros.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Avenida_e_Adro_Veiculos_Rodas"
        ref={refCarroRodas}
        args={[geo.carroRodas, matPneu, dados.carros.length]}
        castShadow
      />
      <instancedMesh
        name="Avenida_e_Adro_Veiculos_Vidros"
        ref={refCarroVidros}
        args={[geo.carroVidros, matVidroVeiculo, dados.carros.length]}
      />
    </group>
  );
}
