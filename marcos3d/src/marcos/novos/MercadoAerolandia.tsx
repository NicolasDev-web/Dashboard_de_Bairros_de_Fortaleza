import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../../Cena";
import { aleatorio, texturaManchada } from "../../util/geometria";

/**
 * Mercado da Aerolândia (Rodovia BR-116, nº 5823 — Fortaleza/CE, way/546683529):
 *   - Pavilhão histórico em ferro fundido de 1897 (Guillot Pelletier, Orléans), irmão do Mercado dos Pinhões;
 *   - Estrutura verde-menta/verdigris com nave central arqueada, 9 tesouras treliçadas, alas laterais com marquise,
 *     clerestórios com venezianas e friso em "X" de vitral âmbar/violeta, frontões triangulares com crista rendilhada
 *     e lunetas semicirculares em raios de sol, gradil perimetral com lanças, boxes internos e luminárias pendentes;
 *   - Entorno real do OSM: calçadão, estacionamento oeste com carros, anexo comercial nordeste, quadra poliesportiva
 *     leste iluminada, Travessa Vasconcelos ao sul e arborização tropical da praça.
 */
export const ALTURA_ETIQUETA = 14;

const urlPecas = new URL("../pecas/mercadoAerolandia.glb", import.meta.url).href;

const ANG_RAD = THREE.MathUtils.degToRad(12.65);
const COS_A = Math.cos(ANG_RAD);
const SIN_A = Math.sin(ANG_RAD);

/** Converte coordenadas locais do mercado (u=leste local, v=norte local) para Three.js (x=leste, z=sul=-y_bl) */
function localParaThree(u: number, v: number): [number, number] {
  const x = u * COS_A - v * SIN_A;
  const yBl = u * SIN_A + v * COS_A;
  return [x, -yBl];
}

/** Árvores da praça e bordas (u, v, escala) — canteiros no calçadão e praça norte (way/767885952) */
const ARVORES_LOCAL: [number, number, number][] = [
  [-11.8, 22.8, 1.18],
  [-5.2, 24.5, 1.24],
  [2.4, 24.8, 1.12],
  [9.2, 23.6, 1.05],
  [16.5, 21.8, 1.15],
  [-19.5, 20.4, 1.12],
  [10.6, -16.6, 1.02],
  [23.8, -15.8, 1.00],
  [-13.0, -27.2, 1.02],
  [1.5, -28.0, 1.06],
  [13.8, -26.4, 0.98],
];

/** Palmeiras esbeltas pontuando a praça e a borda do estacionamento [u, v, altura, giro] */
const PALMEIRAS_LOCAL: [number, number, number, number][] = [
  [-21.8, 18.0, 7.6, 0.5],
  [21.6, 17.8, 7.2, 1.8],
  [-17.5, -25.6, 7.0, 2.4],
];

const FOLHAS_POR_PALMEIRA = 14;

/** Carros estacionados nas vagas do estacionamento oeste (way/869208598): [u, v, rotLocalExtra, cor] */
const CARROS_LOCAL: [number, number, number, string][] = [
  [-16.4, -12.5, 0, "#d9dce0"],
  [-16.4, -6.5, Math.PI, "#3c5472"],
  [-16.4, -3.5, 0, "#b8433b"],
  [-16.4, 2.5, 0, "#e2dfd7"],
  [-16.4, 8.5, Math.PI, "#4c5258"],
  [-25.2, -9.5, Math.PI, "#c4943a"],
  [-25.2, -0.5, 0, "#d4d7dc"],
  [-25.2, 5.5, 0, "#38685c"],
  [-25.2, 11.5, Math.PI, "#66717d"],
];

/** Postes de iluminação pública ao longo do calçadão e estacionamento (u, v) */
const POSTES_LOCAL: [number, number][] = [
  [-12.6, -15.5],
  [-12.6, -4.0],
  [-12.6, 7.5],
  [-12.6, 17.5],
  [9.6, -15.0],
  [9.6, -2.5],
  [9.6, 8.2],
  [-1.5, 19.6],
  [-1.5, -18.2],
];

/** Disco circular chanfrado de terreno harmônico sobre o pedestal */
function criarDiscoTerreno(raio = 33.1, y0 = 0.005, y1 = 0.14) {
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

/** Tufo orgânico suave de copa tropical (normais suaves sem quinas facetadas) */
function criarTufoCopa() {
  const bruto = new THREE.IcosahedronGeometry(1, 1);
  const g = mergeVertices(bruto, 1e-4);
  bruto.dispose();
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ond = 1 + 0.11 * Math.sin(v.x * 3.1 + v.y * 2.2) + 0.08 * Math.cos(v.z * 3.7 - v.x * 2.1);
    v.multiplyScalar(ond);
    v.y *= 0.80;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Folha palmada arqueada em "V" para as palmeiras tropicais da praça */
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

/** Carroceria estilizada de carro (base chanfrada e perfil de capô/porta-malas) */
function criarCorpoCarro() {
  const s = new THREE.Shape();
  s.moveTo(-1.52, 0.14);
  s.lineTo(1.52, 0.14);
  s.lineTo(1.58, 0.46);
  s.lineTo(1.38, 0.68);
  s.lineTo(-1.38, 0.68);
  s.lineTo(-1.58, 0.48);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.44, bevelEnabled: false });
  g.translate(0, 0, -0.72);
  g.computeVertexNormals();
  return g;
}

/** Cabine com para-brisas inclinados para os carros do estacionamento */
function criarCabineCarro() {
  const s = new THREE.Shape();
  s.moveTo(-0.88, 0.68);
  s.lineTo(0.84, 0.68);
  s.lineTo(0.56, 1.12);
  s.lineTo(-0.62, 1.12);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.24, bevelEnabled: false });
  g.translate(0, 0, -0.62);
  g.computeVertexNormals();
  return g;
}

/** Textura canvas procedural (256x64 px) para a placa patrimonial "MERCADO DA AEROLÂNDIA" */
function criarTexturaPlaca() {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 64;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#315248";
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = "#dfd2a6";
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, 246, 54);
  ctx.fillStyle = "#f2ead4";
  ctx.font = "bold 17px serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("MERCADO DA AEROLÂNDIA", 128, 28);
  ctx.font = "11px serif";
  ctx.fillStyle = "#d9c896";
  ctx.fillText("PATRIMÔNIO HISTÓRICO • 1897", 128, 47);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function MercadoAerolandia({ fab }: { fab: Fabrica }) {
  const gltf = useLoader(GLTFLoader, urlPecas);

  const pecas = useMemo(() => {
    const cena = gltf.scene.clone(true);
    let idx = 0;
    cena.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      if (!m.name) m.name = `Mercado_Aerolandia_Peca_${idx++}`;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mt, k) => {
        if (mt && !mt.name) mt.name = `Mat_Mercado_Aerolandia_${k}`;
      });
    });
    return cena;
  }, [gltf]);

  const recursos = useMemo(() => {
    const texGrama = texturaManchada("#729457", 0.06, 1897, 128);
    const matTerreno = Object.assign(
      new THREE.MeshStandardMaterial({ map: texGrama, roughness: 0.94, metalness: 0 }),
      { name: "Mat_Terreno_Praca_Aerolandia" },
    );

    const texPlaca = criarTexturaPlaca();
    const matPlaca = Object.assign(
      new THREE.MeshStandardMaterial({ map: texPlaca, roughness: 0.55, metalness: 0.15 }),
      { name: "Mat_Placa_Patrimonial_Mercado" },
    );

    const matCopa = Object.assign(
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.88, metalness: 0 }),
      { name: "Mat_Folhagem_Praca_Aerolandia" },
    );

    const matCarroCorpo = Object.assign(
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.42, metalness: 0.25 }),
      { name: "Mat_Carro_Estacionamento_Corpo" },
    );

    const matFolhaPalmeira = Object.assign(
      new THREE.MeshStandardMaterial({ color: "#588735", roughness: 0.82, metalness: 0, side: THREE.DoubleSide }),
      { name: "Mat_Folha_Palmeira_Aerolandia" },
    );

    return {
      geoTerreno: criarDiscoTerreno(33.1, 0.005, 0.14),
      geoTufo: criarTufoCopa(),
      geoFolha: criarFolhaPalmeira(),
      geoCarroCorpo: criarCorpoCarro(),
      geoCarroCabine: criarCabineCarro(),
      geoPlaca: new THREE.BoxGeometry(0.10, 0.64, 3.60),
      matTerreno,
      matPlaca,
      matCopa,
      matCarroCorpo,
      matFolhaPalmeira,
    };
  }, []);

  useEffect(
    () => () => {
      recursos.matTerreno.map?.dispose();
      recursos.matTerreno.dispose();
      recursos.matPlaca.map?.dispose();
      recursos.matPlaca.dispose();
      recursos.matCopa.dispose();
      recursos.matCarroCorpo.dispose();
      recursos.matFolhaPalmeira.dispose();
      recursos.geoTerreno.dispose();
      recursos.geoTufo.dispose();
      recursos.geoFolha.dispose();
      recursos.geoCarroCorpo.dispose();
      recursos.geoCarroCabine.dispose();
      recursos.geoPlaca.dispose();
    },
    [recursos],
  );

  const lobulosArvores = useMemo(() => {
    const rnd = aleatorio(1938);
    const offsets: [number, number, number, number, string][] = [
      [0.0, 0.0, 4.15, 1.85, "#3d7230"],
      [-1.05, 0.75, 3.65, 1.45, "#2f5d24"],
      [1.05, -0.65, 3.70, 1.50, "#498038"],
      [-0.55, -0.95, 3.55, 1.38, "#346629"],
      [0.65, 0.90, 3.60, 1.35, "#427734"],
    ];
    const lista: { x: number; y: number; z: number; rx: number; ry: number; rz: number; rot: number; cor: string }[] = [];
    ARVORES_LOCAL.forEach(([u, v, esc]) => {
      const [wx, wz] = localParaThree(u, v);
      for (const [ox, oz, oy, rBase, cor] of offsets) {
        const px = wx + ox * esc;
        const pz = wz + oz * esc;
        const r = rBase * esc * (0.92 + rnd() * 0.16);
        if (Math.hypot(px, pz) + r > 32.5) continue;
        lista.push({
          x: px,
          y: 0.18 + oy * esc,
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
    ARVORES_LOCAL.forEach(([u, v, esc], i) => {
      const [wx, wz] = localParaThree(u, v);
      const h = 3.2 * esc;
      o.position.set(wx, 0.22 + h * 0.5, wz);
      o.rotation.set(0, i * 0.9, 0);
      o.scale.set(esc, h, esc);
      o.updateMatrix();
      refTroncos.current!.setMatrixAt(i, o.matrix);
    });
    refTroncos.current!.instanceMatrix.needsUpdate = true;
    refTroncos.current!.computeBoundingSphere();

    // Tufos das copas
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

    // Palmeiras tropicais nas bordas
    PALMEIRAS_LOCAL.forEach(([u, v, h, giro], i) => {
      const [wx, wz] = localParaThree(u, v);
      o.position.set(wx, 0.14 + h * 0.5, wz);
      o.rotation.set(0, giro, 0);
      o.scale.set(1, h, 1);
      o.updateMatrix();
      refPalmeiraEstipes.current!.setMatrixAt(i, o.matrix);

      for (let f = 0; f < FOLHAS_POR_PALMEIRA; f++) {
        const camada = f % 3;
        const ang = giro + (f / FOLHAS_POR_PALMEIRA) * Math.PI * 2 + camada * 0.24;
        const incl = camada === 0 ? -0.68 : camada === 1 ? -0.22 : 0.24;
        o.position.set(wx, 0.14 + h - 0.10, wz);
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

    // Carros no estacionamento oeste (way/869208598)
    CARROS_LOCAL.forEach(([u, v, rotExtra, hex], i) => {
      const [wx, wz] = localParaThree(u, v);
      const yaw = ANG_RAD + rotExtra;
      o.position.set(wx, 0.21, wz);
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

    // Postes de iluminação do calçadão
    POSTES_LOCAL.forEach(([u, v], i) => {
      const [wx, wz] = localParaThree(u, v);
      o.position.set(wx, 0.25 + 2.2, wz);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      refPostesHaste.current!.setMatrixAt(i, o.matrix);

      o.position.set(wx, 0.25 + 4.48, wz);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      refPostesGlobo.current!.setMatrixAt(i, o.matrix);
    });
    refPostesHaste.current!.instanceMatrix.needsUpdate = true;
    refPostesHaste.current!.computeBoundingSphere();
    refPostesGlobo.current!.instanceMatrix.needsUpdate = true;
    refPostesGlobo.current!.computeBoundingSphere();
  }, [lobulosArvores]);

  const [placaOesteX, placaOesteZ] = localParaThree(-2.2 - 9.64, 0.8);
  const [placaLesteX, placaLesteZ] = localParaThree(-2.2 + 9.64, 0.8);

  return (
    <group name="Mercado_da_Aerolandia_Complexo">
      {/* Disco circular chanfrado harmônico sobre o pedestal */}
      <mesh name="Terreno_Disco_Aerolandia" geometry={recursos.geoTerreno} material={recursos.matTerreno} receiveShadow />

      {/* Pavilhão metálico de ferro fundido (1897) e entorno urbano esculpidos no Blender */}
      <primitive object={pecas} />

      {/* Placas patrimoniais na testeira das marquises principais (Oeste e Leste) */}
      <mesh
        name="Mercado_Placa_Fachada_Oeste"
        geometry={recursos.geoPlaca}
        material={recursos.matPlaca}
        position={[placaOesteX, 4.18, placaOesteZ]}
        rotation-y={ANG_RAD}
        castShadow
      />
      <mesh
        name="Mercado_Placa_Fachada_Leste"
        geometry={recursos.geoPlaca}
        material={recursos.matPlaca}
        position={[placaLesteX, 4.18, placaLesteZ]}
        rotation-y={ANG_RAD + Math.PI}
        castShadow
      />

      {/* Arborização tropical da praça e entorno */}
      <instancedMesh
        name="Praca_Arvores_Troncos"
        ref={refTroncos}
        args={[undefined, undefined, ARVORES_LOCAL.length]}
        castShadow
        material={fab.cor("#5c4a3a", 0.92)}
      >
        <cylinderGeometry args={[0.14, 0.24, 1, 7]} />
      </instancedMesh>
      <instancedMesh
        name="Praca_Arvores_Copas"
        ref={refCopas}
        args={[recursos.geoTufo, recursos.matCopa, lobulosArvores.length]}
        castShadow
        receiveShadow
      />

      {/* Palmeiras tropicais nas bordas */}
      <instancedMesh
        name="Praca_Palmeiras_Estipes"
        ref={refPalmeiraEstipes}
        args={[undefined, undefined, PALMEIRAS_LOCAL.length]}
        castShadow
        material={fab.cor("#76634e", 0.90)}
      >
        <cylinderGeometry args={[0.13, 0.21, 1, 7]} />
      </instancedMesh>
      <instancedMesh
        name="Praca_Palmeiras_Folhas"
        ref={refPalmeiraFolhas}
        args={[recursos.geoFolha, recursos.matFolhaPalmeira, PALMEIRAS_LOCAL.length * FOLHAS_POR_PALMEIRA]}
        castShadow
      />

      {/* Carros estacionados no estacionamento oeste */}
      <instancedMesh
        name="Estacionamento_Carros_Corpo"
        ref={refCarrosCorpo}
        args={[recursos.geoCarroCorpo, recursos.matCarroCorpo, CARROS_LOCAL.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Estacionamento_Carros_Cabine"
        ref={refCarrosCabine}
        args={[recursos.geoCarroCabine, fab.cor("#2a3540", 0.28, 0.25), CARROS_LOCAL.length]}
        castShadow
      />

      {/* Postes de iluminação do calçadão */}
      <instancedMesh
        name="Calcadao_Postes_Hastes"
        ref={refPostesHaste}
        args={[undefined, undefined, POSTES_LOCAL.length]}
        castShadow
        material={fab.cor("#435750", 0.55, 0.30)}
      >
        <cylinderGeometry args={[0.06, 0.10, 4.4, 6]} />
      </instancedMesh>
      <instancedMesh
        name="Calcadao_Postes_Luminarias"
        ref={refPostesGlobo}
        args={[undefined, undefined, POSTES_LOCAL.length]}
        material={fab.cor("#f5eed6", 0.35)}
      >
        <sphereGeometry args={[0.20, 8, 6]} />
      </instancedMesh>
    </group>
  );
}
