import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../../Cena";
import { aleatorio, texturaManchada } from "../../util/geometria";

/**
 * Centro Cultural Bom Jardim — CCBJ (Rua Três Corações, 400 — Fortaleza/CE, way/713578535 / way/1169892734):
 *   - Grande cobertura metálica poligonal (26 vértices reais do OSM) com abertura zenital treliçada e pilares em "V";
 *   - Volumes independentes articulados: Teatro Marcus Miranda (caixa cênica alta azul-petróleo), Escola de Cultura e
 *     Artes (2 pavimentos com passarelas e painéis terracota), Biblioteca Cristina Poeta (brises ocre-amarelo) e
 *     Galeria de Artes com mural artístico comunitário e totem institucional;
 *   - Praça Central Coberta com piso geométrico, palco permanente com grid cênico e arquibancada escalonada;
 *   - Praça Frontal parcialmente coberta (way/770377708), estação Bicicletar nº 192 (node/8511492842), estacionamento
 *     leste com carros (way/770380870), Rua Três Corações ao sul e arborização tropical frondosa.
 */
export const ALTURA_ETIQUETA = 16;

const urlPecas = new URL("../pecas/ccbj.glb", import.meta.url).href;

const ANG_EDIF = THREE.MathUtils.degToRad(-5.0);
const ANG_RUA = THREE.MathUtils.degToRad(-16.8);

/** Converte ponto no plano Blender (x=leste, y=norte) para Three.js (x=leste, z=sul=-y) */
function blParaThree(xBl: number, yBl: number): [number, number] {
  return [xBl, -yBl];
}

/** Rotaciona offset (dx, dy) no plano Blender em torno de (cx, cy) */
function ptRotBl(cx: number, cy: number, dx: number, dy: number, ang: number): [number, number] {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}

/** Árvores tropicais frondosas no entorno do complexo e praça [xBl, yBl, escala] — todas fora do asfalto! */
const ARVORES_BL: [number, number, number][] = [
  [-25.5, 13.5, 1.18],
  [-21.2, 20.5, 1.22],
  [-15.0, 25.5, 1.15],
  [2.8, 27.2, 1.18],
  [12.5, 24.8, 1.16],
  [21.8, 19.5, 1.12],
  [26.8, 8.2, 1.14],
  [25.6, -5.5, 1.10],
  [21.5, -16.5, 1.08],
  [15.8, -22.2, 1.02],
  [-14.2, -27.2, 0.98],
  [-24.2, -12.8, 1.06],
  [-27.5, -3.5, 1.12],
];

/** Palmeiras cearenses pontuando a praça frontal e jardins laterais [xBl, yBl, altura, giro] */
const PALMEIRAS_BL: [number, number, number, number][] = [
  [14.2, -15.2, 7.6, 1.5],
  [-19.2, -14.6, 7.4, 0.4],
  [-22.8, 6.2, 8.2, 2.3],
  [18.8, 22.8, 7.9, 0.9],
];

const FOLHAS_POR_PALMEIRA = 14;

/** Carros estacionados no estacionamento privado leste (way/770380870) */
const CARROS_ESTAC: [number, number, number, string][] = [
  [-1.5, 0.0, 0, "#dcdedf"],
  [-0.5, 0.0, Math.PI, "#345978"],
  [0.5, 0.0, 0, "#c84b3e"],
  [1.5, 0.0, 0, "#4a5159"],
  [2.5, 0.0, Math.PI, "#d8a23c"],
];

/** Postes modernos de iluminação pública na esplanada, praça sul e entrada [xBl, yBl] */
const POSTES_BL: [number, number][] = [
  [-14.5, -15.8],
  [-2.5, -15.2],
  [10.2, -15.5],
  [13.5, -22.5],
  [0.2, -21.2],
  [16.5, -5.5],
  [21.2, 12.0],
  [-19.5, -13.5],
];

/** Disco circular chanfrado harmônico sobre o pedestal */
function criarDiscoTerreno(raio = 33.1, y0 = 0.005, y1 = 0.145) {
  const pts = [
    new THREE.Vector2(0, y0),
    new THREE.Vector2(raio, y0),
    new THREE.Vector2(raio, y1 - 0.04),
    new THREE.Vector2(raio - 0.16, y1),
    new THREE.Vector2(0, y1),
  ];
  const g = new THREE.LatheGeometry(pts, 48);
  const pos = g.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / 10 + 0.5;
    uv[i * 2 + 1] = pos.getZ(i) / 10 + 0.5;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Tufo orgânico suave para as copas tropicais */
function criarTufoCopa() {
  const bruto = new THREE.IcosahedronGeometry(1, 1);
  const g = mergeVertices(bruto, 1e-4);
  bruto.dispose();
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ond = 1 + 0.10 * Math.sin(v.x * 3.3 + v.y * 2.1) + 0.08 * Math.cos(v.z * 3.6 - v.x * 2.2);
    v.multiplyScalar(ond);
    v.y *= 0.80;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Folha palmada arqueada em "V" para palmeiras */
function criarFolhaPalmeira(comp = 1.95) {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = 5;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = 0.48 * t - 1.18 * t * t;
    const w = t < 0.2 ? 0.05 + t * 1.25 : 0.28 * (1 - t * 0.85) + 0.03;
    const z = comp * t;
    pos.push(-w, y - 0.05, z, 0, y, z, w, y - 0.05, z);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 3;
    const b = a + 3;
    idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Carroceria estilizada de carro */
function criarCorpoCarro() {
  const s = new THREE.Shape();
  s.moveTo(-1.48, 0.14);
  s.lineTo(1.48, 0.14);
  s.lineTo(1.54, 0.46);
  s.lineTo(1.34, 0.66);
  s.lineTo(-1.34, 0.66);
  s.lineTo(-1.54, 0.48);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.40, bevelEnabled: false });
  g.translate(0, 0, -0.70);
  g.computeVertexNormals();
  return g;
}

/** Cabine com para-brisas inclinados */
function criarCabineCarro() {
  const s = new THREE.Shape();
  s.moveTo(-0.84, 0.66);
  s.lineTo(0.80, 0.66);
  s.lineTo(0.54, 1.10);
  s.lineTo(-0.60, 1.10);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.20, bevelEnabled: false });
  g.translate(0, 0, -0.60);
  g.computeVertexNormals();
  return g;
}

/** Textura canvas procedural (256x128 px) do Mural Artístico Comunitário na fachada frontal da Galeria */
function criarTexturaMural() {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext("2d")!;
  // Fundo vibrante quente do Grande Bom Jardim
  ctx.fillStyle = "#264e66";
  ctx.fillRect(0, 0, 256, 128);
  // Faixas diagonais dinâmicas de grafite/arte urbana
  ctx.fillStyle = "#e8702e";
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(110, 0);
  ctx.lineTo(175, 0);
  ctx.lineTo(72, 128);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#f0b432";
  ctx.beginPath();
  ctx.moveTo(155, 128);
  ctx.lineTo(235, 0);
  ctx.lineTo(256, 0);
  ctx.lineTo(256, 128);
  ctx.closePath();
  ctx.fill();

  // Sol estilizado nordestino + ondas musicais/culturais
  ctx.fillStyle = "#f5d45e";
  ctx.beginPath();
  ctx.arc(62, 54, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#c94038";
  ctx.beginPath();
  ctx.arc(170, 74, 34, 0, Math.PI * 2);
  ctx.fill();

  // Grafismos geométricos brancos e turquesa
  ctx.strokeStyle = "#f4efe2";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(12, 102);
  ctx.quadraticCurveTo(85, 62, 148, 96);
  ctx.quadraticCurveTo(205, 122, 248, 52);
  ctx.stroke();

  ctx.fillStyle = "#48a69a";
  ctx.fillRect(102, 24, 36, 36);
  ctx.fillStyle = "#f4efe2";
  ctx.beginPath();
  ctx.arc(120, 42, 11, 0, Math.PI * 2);
  ctx.fill();

  // Faixa de moldura discreta
  ctx.strokeStyle = "#ebe5d8";
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, 251, 123);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Textura canvas procedural (256x64 px) do Letreiro Institucional "CCBJ" */
function criarTexturaLetreiro() {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 64;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#26333d";
  ctx.fillRect(0, 0, 256, 64);
  // Barras coloridas da identidade cultural do CCBJ
  ctx.fillStyle = "#e8702e";
  ctx.fillRect(0, 0, 14, 64);
  ctx.fillStyle = "#f0b432";
  ctx.fillRect(14, 0, 8, 64);
  ctx.fillStyle = "#3a8fa3";
  ctx.fillRect(22, 0, 6, 64);

  ctx.fillStyle = "#f7f3ea";
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("CCBJ", 42, 25);
  ctx.font = "bold 11px sans-serif";
  ctx.fillStyle = "#f0b432";
  ctx.fillText("CENTRO CULTURAL BOM JARDIM", 42, 47);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function CentroCulturalBomJardim({ fab }: { fab: Fabrica }) {
  const gltf = useLoader(GLTFLoader, urlPecas);

  const pecas = useMemo(() => {
    const cena = gltf.scene.clone(true);
    let idx = 0;
    cena.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      if (!m.name) m.name = `CCBJ_Peca_${idx++}`;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mt, k) => {
        if (mt && !mt.name) mt.name = `Mat_CCBJ_${k}`;
      });
    });
    return cena;
  }, [gltf]);

  const recursos = useMemo(() => {
    const texGrama = texturaManchada("#6e9252", 0.06, 2006, 128);
    const matTerreno = Object.assign(
      new THREE.MeshStandardMaterial({ map: texGrama, roughness: 0.94, metalness: 0 }),
      { name: "Mat_Terreno_CCBJ_Gramado" },
    );

    const texMural = criarTexturaMural();
    const matMural = Object.assign(
      new THREE.MeshStandardMaterial({ map: texMural, roughness: 0.78, metalness: 0 }),
      { name: "Mat_Mural_Artistico_Bom_Jardim" },
    );

    const texLetreiro = criarTexturaLetreiro();
    const matLetreiro = Object.assign(
      new THREE.MeshStandardMaterial({ map: texLetreiro, roughness: 0.48, metalness: 0.15 }),
      { name: "Mat_Letreiro_Institucional_CCBJ" },
    );

    const matCopa = Object.assign(
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.88, metalness: 0 }),
      { name: "Mat_Folhagem_Arvores_CCBJ" },
    );

    const matFolhaPalmeira = Object.assign(
      new THREE.MeshStandardMaterial({ color: "#588735", roughness: 0.82, metalness: 0, side: THREE.DoubleSide }),
      { name: "Mat_Folha_Palmeira_CCBJ" },
    );

    const matCarroCorpo = Object.assign(
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.42, metalness: 0.25 }),
      { name: "Mat_Carro_Estacionamento_CCBJ" },
    );

    return {
      geoTerreno: criarDiscoTerreno(33.1, 0.005, 0.145),
      geoTufo: criarTufoCopa(),
      geoFolha: criarFolhaPalmeira(),
      geoCarroCorpo: criarCorpoCarro(),
      geoCarroCabine: criarCabineCarro(),
      geoMural: new THREE.BoxGeometry(8.2, 3.1, 0.14),
      geoLetreiro: new THREE.BoxGeometry(6.8, 1.35, 0.18),
      geoTotem: new THREE.BoxGeometry(2.6, 0.95, 0.28),
      matTerreno,
      matMural,
      matLetreiro,
      matCopa,
      matFolhaPalmeira,
      matCarroCorpo,
    };
  }, []);

  useEffect(
    () => () => {
      recursos.matTerreno.map?.dispose();
      recursos.matTerreno.dispose();
      recursos.matMural.map?.dispose();
      recursos.matMural.dispose();
      recursos.matLetreiro.map?.dispose();
      recursos.matLetreiro.dispose();
      recursos.matCopa.dispose();
      recursos.matFolhaPalmeira.dispose();
      recursos.matCarroCorpo.dispose();
      recursos.geoTerreno.dispose();
      recursos.geoTufo.dispose();
      recursos.geoFolha.dispose();
      recursos.geoCarroCorpo.dispose();
      recursos.geoCarroCabine.dispose();
      recursos.geoMural.dispose();
      recursos.geoLetreiro.dispose();
      recursos.geoTotem.dispose();
    },
    [recursos],
  );

  const lobulosArvores = useMemo(() => {
    const rnd = aleatorio(2006);
    const offsets: [number, number, number, number, string][] = [
      [0.0, 0.0, 4.10, 1.80, "#3d7230"],
      [-1.02, 0.72, 3.60, 1.42, "#2f5d24"],
      [1.02, -0.64, 3.65, 1.46, "#498038"],
      [-0.52, -0.92, 3.50, 1.34, "#346629"],
      [0.62, 0.88, 3.55, 1.32, "#427734"],
    ];
    const lista: { x: number; y: number; z: number; rx: number; ry: number; rz: number; rot: number; cor: string }[] = [];
    ARVORES_BL.forEach(([xBl, yBl, esc]) => {
      const [wx, wz] = blParaThree(xBl, yBl);
      for (const [ox, oz, oy, rBase, cor] of offsets) {
        const px = wx + ox * esc;
        const pz = wz + oz * esc;
        const r = rBase * esc * (0.92 + rnd() * 0.16);
        if (Math.hypot(px, pz) + r > 32.4) continue;
        lista.push({
          x: px,
          y: 0.16 + oy * esc,
          z: pz,
          rx: r,
          ry: r * 0.85,
          rz: r,
          rot: rnd() * Math.PI * 2,
          cor,
        });
      }
    });
    return lista;
  }, []);

  const refTroncos = useRef<THREE.InstancedMesh>(null);
  const refCopas = useRef<THREE.InstancedMesh>(null);
  const refPalmeiraEstipes = useRef<THREE.InstancedMesh>(null);
  const refPalmeiraFolhas = useRef<THREE.InstancedMesh>(null);
  const refCarrosCorpo = useRef<THREE.InstancedMesh>(null);
  const refCarrosCabine = useRef<THREE.InstancedMesh>(null);
  const refPostesHaste = useRef<THREE.InstancedMesh>(null);
  const refPostesGlobo = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const cor = new THREE.Color();

    // Troncos das árvores
    ARVORES_BL.forEach(([xBl, yBl, esc], i) => {
      const [wx, wz] = blParaThree(xBl, yBl);
      const h = 3.1 * esc;
      o.position.set(wx, 0.16 + h * 0.5, wz);
      o.rotation.set(0, i * 0.8, 0);
      o.scale.set(esc, h, esc);
      o.updateMatrix();
      refTroncos.current!.setMatrixAt(i, o.matrix);
    });
    refTroncos.current!.instanceMatrix.needsUpdate = true;
    refTroncos.current!.computeBoundingSphere();

    // Copas das árvores
    lobulosArvores.forEach((l, i) => {
      o.position.set(l.x, l.y, l.z);
      o.rotation.set(0, l.rot, 0);
      o.scale.set(l.rx, l.ry, l.rz);
      o.updateMatrix();
      refCopas.current!.setMatrixAt(i, o.matrix);
      refCopas.current!.setColorAt(i, cor.set(l.cor));
    });
    refCopas.current!.instanceMatrix.needsUpdate = true;
    if (refCopas.current!.instanceColor) refCopas.current!.instanceColor.needsUpdate = true;
    refCopas.current!.computeBoundingSphere();

    // Palmeiras tropicais
    PALMEIRAS_BL.forEach(([xBl, yBl, h, giro], i) => {
      const [wx, wz] = blParaThree(xBl, yBl);
      o.position.set(wx, 0.24 + h * 0.5, wz);
      o.rotation.set(0, giro, 0);
      o.scale.set(1, h, 1);
      o.updateMatrix();
      refPalmeiraEstipes.current!.setMatrixAt(i, o.matrix);

      for (let f = 0; f < FOLHAS_POR_PALMEIRA; f++) {
        const camada = f % 3;
        const ang = giro + (f / FOLHAS_POR_PALMEIRA) * Math.PI * 2 + camada * 0.24;
        const incl = camada === 0 ? -0.68 : camada === 1 ? -0.22 : 0.24;
        o.position.set(wx, 0.24 + h - 0.10, wz);
        o.rotation.set(incl, ang, 0, "YXZ");
        o.scale.setScalar(camada === 0 ? 0.82 : 0.96);
        o.updateMatrix();
        refPalmeiraFolhas.current!.setMatrixAt(i * FOLHAS_POR_PALMEIRA + f, o.matrix);
      }
    });
    refPalmeiraEstipes.current!.instanceMatrix.needsUpdate = true;
    refPalmeiraEstipes.current!.computeBoundingSphere();
    refPalmeiraFolhas.current!.instanceMatrix.needsUpdate = true;
    refPalmeiraFolhas.current!.computeBoundingSphere();

    // Carros no estacionamento leste (alinhados ao rumo 20° / 110°, afastados dos pilares)
    const angEst = THREE.MathUtils.degToRad(110.0);
    CARROS_ESTAC.forEach(([slot, offsetLat, rotExtra, hex], i) => {
      const [xBl, yBl] = ptRotBl(19.6, 7.6, slot * 3.1, offsetLat, angEst);
      const [wx, wz] = blParaThree(xBl, yBl);
      const yaw = angEst - Math.PI * 0.5 + rotExtra;
      o.position.set(wx, 0.305, wz);
      o.rotation.set(0, yaw, 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      refCarrosCorpo.current!.setMatrixAt(i, o.matrix);
      refCarrosCorpo.current!.setColorAt(i, cor.set(hex));
      refCarrosCabine.current!.setMatrixAt(i, o.matrix);
    });
    refCarrosCorpo.current!.instanceMatrix.needsUpdate = true;
    if (refCarrosCorpo.current!.instanceColor) refCarrosCorpo.current!.instanceColor.needsUpdate = true;
    refCarrosCorpo.current!.computeBoundingSphere();
    refCarrosCabine.current!.instanceMatrix.needsUpdate = true;
    refCarrosCabine.current!.computeBoundingSphere();

    // Postes de iluminação modernos
    POSTES_BL.forEach(([xBl, yBl], i) => {
      const [wx, wz] = blParaThree(xBl, yBl);
      o.position.set(wx, 0.26 + 2.25, wz);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      refPostesHaste.current!.setMatrixAt(i, o.matrix);

      o.position.set(wx, 0.26 + 4.58, wz);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      refPostesGlobo.current!.setMatrixAt(i, o.matrix);
    });
    refPostesHaste.current!.instanceMatrix.needsUpdate = true;
    refPostesHaste.current!.computeBoundingSphere();
    refPostesGlobo.current!.instanceMatrix.needsUpdate = true;
    refPostesGlobo.current!.computeBoundingSphere();
  }, [lobulosArvores]);

  // Posição do Mural Artístico na fachada frontal sul da Galeria de Artes (-10.8, -8.4, profundidade 5.8)
  const [muralBlX, muralBlY] = ptRotBl(-10.8, -8.4, 0.0, -2.96, ANG_EDIF);
  const [muralX, muralZ] = blParaThree(muralBlX, muralBlY);

  // Letreiro institucional "CCBJ" colado exatamente na testeira frontal sul da Grande Cobertura
  const [letX, letZ] = blParaThree(-1.8, -15.16);

  // Totem institucional "CCBJ" na entrada junto à Praça Sul e Rua Três Corações
  const [totX, totZ] = blParaThree(0.4, -18.2);

  return (
    <group name="Centro_Cultural_Bom_Jardim_Complexo">
      {/* Disco circular chanfrado harmônico sobre o pedestal */}
      <mesh name="Terreno_Disco_CCBJ" geometry={recursos.geoTerreno} material={recursos.matTerreno} receiveShadow />

      {/* Grande cobertura poligonal do OSM, blocos culturais, arena e entorno esculpidos no Blender */}
      <primitive object={pecas} />

      {/* Mural artístico colorido comunitário na fachada frontal da Galeria de Artes */}
      <mesh
        name="CCBJ_Mural_Artistico_Fachada"
        geometry={recursos.geoMural}
        material={recursos.matMural}
        position={[muralX, 2.15, muralZ]}
        rotation-y={ANG_EDIF}
        castShadow
      />

      {/* Letreiro institucional "CCBJ" na testeira frontal sul da grande cobertura */}
      <mesh
        name="CCBJ_Letreiro_Cobertura_Sul"
        geometry={recursos.geoLetreiro}
        material={recursos.matLetreiro}
        position={[letX, 9.15, letZ]}
        rotation-y={ANG_EDIF}
        castShadow
      />

      {/* Totem institucional de boas-vindas na Praça Frontal */}
      <group name="CCBJ_Totem_Entrada_Praca" position={[totX, 0.26, totZ]} rotation-y={ANG_RUA}>
        <mesh name="CCBJ_Totem_Base" position={[0, 1.35, 0]} castShadow material={fab.cor("#3a424a", 0.55, 0.30)}>
          <boxGeometry args={[2.75, 2.70, 0.22]} />
        </mesh>
        <mesh name="CCBJ_Totem_Placa" geometry={recursos.geoTotem} material={recursos.matLetreiro} position={[0, 2.05, 0]} castShadow />
      </group>

      {/* Arborização tropical frondosa do complexo */}
      <instancedMesh
        name="CCBJ_Arvores_Troncos"
        ref={refTroncos}
        args={[undefined, undefined, ARVORES_BL.length]}
        castShadow
        material={fab.cor("#5c4a3a", 0.92)}
      >
        <cylinderGeometry args={[0.14, 0.24, 1, 7]} />
      </instancedMesh>
      <instancedMesh
        name="CCBJ_Arvores_Copas"
        ref={refCopas}
        args={[recursos.geoTufo, recursos.matCopa, lobulosArvores.length]}
        castShadow
        receiveShadow
      />

      {/* Palmeiras tropicais */}
      <instancedMesh
        name="CCBJ_Palmeiras_Estipes"
        ref={refPalmeiraEstipes}
        args={[undefined, undefined, PALMEIRAS_BL.length]}
        castShadow
        material={fab.cor("#76634e", 0.90)}
      >
        <cylinderGeometry args={[0.13, 0.21, 1, 7]} />
      </instancedMesh>
      <instancedMesh
        name="CCBJ_Palmeiras_Folhas"
        ref={refPalmeiraFolhas}
        args={[recursos.geoFolha, recursos.matFolhaPalmeira, PALMEIRAS_BL.length * FOLHAS_POR_PALMEIRA]}
        castShadow
      />

      {/* Carros estacionados no estacionamento privado leste */}
      <instancedMesh
        name="CCBJ_Estacionamento_Carros_Corpo"
        ref={refCarrosCorpo}
        args={[recursos.geoCarroCorpo, recursos.matCarroCorpo, CARROS_ESTAC.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="CCBJ_Estacionamento_Carros_Cabine"
        ref={refCarrosCabine}
        args={[recursos.geoCarroCabine, fab.cor("#2a3540", 0.28, 0.25), CARROS_ESTAC.length]}
        castShadow
      />

      {/* Postes de iluminação da esplanada e praça */}
      <instancedMesh
        name="CCBJ_Postes_Hastes"
        ref={refPostesHaste}
        args={[undefined, undefined, POSTES_BL.length]}
        castShadow
        material={fab.cor("#3e464f", 0.52, 0.30)}
      >
        <cylinderGeometry args={[0.06, 0.10, 4.5, 6]} />
      </instancedMesh>
      <instancedMesh
        name="CCBJ_Postes_Luminarias"
        ref={refPostesGlobo}
        args={[undefined, undefined, POSTES_BL.length]}
        material={fab.cor("#f5eed6", 0.35)}
      >
        <sphereGeometry args={[0.20, 8, 6]} />
      </instancedMesh>
    </group>
  );
}
