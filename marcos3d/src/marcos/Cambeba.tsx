import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../Cena";
import { aleatorio, caixaChanfrada, posicionar } from "../util/geometria";

const urlPecas = new URL("./pecas/cambeba.glb", import.meta.url).href;

/**
 * Centro Administrativo Governador Virgílio Távora (Cambeba) — Fortaleza/CE.
 * Arquitetura modernista/brutalista cearense (SEPLAG, Palácio da Justiça/TJCE, SEDUC, SEMACE,
 * Seinfra/SRH, MPCE, Centro de Convivência, Corregedoria, CDI) e escultura monumental da rotatória,
 * imersos na mata da ARIE do Cambeba e no vale do Riacho da Levada.
 * Massas arquitetônicas em Blender 4.3.2 (`blender/cambeba.py` → `pecas/cambeba.glb`) + paisagismo,
 * hidrografia (`fab.agua()`) e mobiliário em `InstancedMesh`. Metros, norte em −z.
 */
export const ALTURA_ETIQUETA = 11;

const Z_SOLO = 0.28;

/** Copa tropical orgânica composta (2 lóbulos facetados de maquete: apenas 40 triângulos/árvore!) */
function criarCopaMataOrganica() {
  const c1 = new THREE.IcosahedronGeometry(0.84, 0);
  c1.scale(1.06, 0.78, 1.0);
  const c2 = new THREE.IcosahedronGeometry(0.58, 0);
  c2.scale(1.0, 0.82, 0.95);
  c2.translate(0.42, -0.06, 0.24);
  const unida = mergeGeometries([c1, c2])!;
  c1.dispose();
  c2.dispose();
  unida.computeVertexNormals();
  return unida;
}

/** Coroa de palmeira/carnaúba cearense com 7 folhas arqueadas */
function criarCoroaCarnauba() {
  const folhas: THREE.BufferGeometry[] = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n;
    const f1 = new THREE.BoxGeometry(0.16, 0.045, 0.68);
    f1.rotateX(0.30);
    f1.translate(0, 0.08, 0.32);
    const f2 = new THREE.BoxGeometry(0.12, 0.035, 0.56);
    f2.rotateX(0.76);
    f2.translate(0, -0.09, 0.82);
    const par = mergeGeometries([f1, f2])!;
    par.rotateY(a);
    folhas.push(par);
    f1.dispose();
    f2.dispose();
  }
  const centro = new THREE.SphereGeometry(0.20, 6, 4);
  folhas.push(centro);
  const coroa = mergeGeometries(folhas)!;
  folhas.forEach((g) => g.dispose());
  coroa.computeVertexNormals();
  return coroa;
}

/** Veículo leve em escala (carroceria + cabine chanfradas) */
function criarGeometriaCarro() {
  const base = caixaChanfrada(0.54, 0.18, 1.08, 0.04);
  const cabine = caixaChanfrada(0.45, 0.15, 0.56, 0.04);
  cabine.translate(0, 0.15, -0.05);
  const carro = mergeGeometries([base, cabine])!;
  base.dispose();
  cabine.dispose();
  carro.computeVertexNormals();
  return carro;
}

/** Poste metálico viário com braço duplo */
function criarGeometriaPoste() {
  const haste = new THREE.CylinderGeometry(0.028, 0.04, 1.75, 6);
  haste.translate(0, 0.875, 0);
  const braco = new THREE.BoxGeometry(0.52, 0.038, 0.065);
  braco.translate(0, 1.73, 0);
  const poste = mergeGeometries([haste, braco])!;
  haste.dispose();
  braco.dispose();
  poste.computeVertexNormals();
  return poste;
}

/** Lâmina orgânica da Lagoa Sul + Riacho da Levada (coordenadas Blender x, y -> Shape x, y com rotação -PI/2 em X) */
function criarGeometriaLagoaRiacho() {
  const pecas: THREE.BufferGeometry[] = [];

  // Lagoa natural sul (no Three.js, Shape (x, y) rotacionado -PI/2 em X vai para (x, 0, -y) — coincide com Blender!)
  const lagoaPts: [number, number][] = [
    [-5.25, -15.3], [-4.0, -17.85], [-2.15, -18.4], [-0.65, -17.05],
    [-0.1, -14.2], [-0.95, -11.4], [-2.15, -10.15], [-3.85, -10.75], [-5.2, -12.7],
  ];
  const sLagoa = new THREE.Shape(lagoaPts.map(([x, y]) => new THREE.Vector2(x, y)));
  const gLagoa = new THREE.ShapeGeometry(sLagoa);
  gLagoa.rotateX(-Math.PI / 2);
  pecas.push(gLagoa);

  // Trechos do Riacho da Levada (sul e centro-norte)
  const montarFaixa = (pts: [number, number][], larg: number) => {
    const hw = larg * 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const g = new THREE.PlaneGeometry(len + 0.35, hw * 2);
      g.rotateX(-Math.PI / 2);
      g.rotateY(Math.atan2(dy, dx));
      g.translate((ax + bx) * 0.5, 0, -((ay + by) * 0.5));
      pecas.push(g);
    }
  };

  montarFaixa([[-1.45, -31.3], [-2.0, -25.0], [-2.75, -21.0], [-2.6, -18.0]], 1.15);
  montarFaixa([[-2.0, -10.5], [-1.4, -7.8], [-0.4, -5.2], [0.8, -2.5], [1.7, 1.2], [3.4, 4.6], [5.5, 8.2], [8.2, 11.8], [11.4, 16.1]], 0.96);

  const unido = mergeGeometries(pecas)!;
  pecas.forEach((g) => g.dispose());
  unido.computeVertexNormals();
  return unido;
}

/** Verifica se (bx, by) em coordenadas Blender está dentro de uma caixa orientada com margem */
function dentroCaixaRot(
  bx: number,
  by: number,
  cx: number,
  cy: number,
  comp: number,
  larg: number,
  angDeg: number,
  margem: number,
) {
  const a = -THREE.MathUtils.degToRad(angDeg);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const dx = bx - cx;
  const dy = by - cy;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) < comp * 0.5 + margem && Math.abs(ly) < larg * 0.5 + margem;
}

/** Distância mínima de (bx, by) a uma polilinha em coordenadas Blender */
function distPolilinha(bx: number, by: number, pts: [number, number][]) {
  let minD = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [px, py] = pts[i];
    const dx = px - ax;
    const dy = py - ay;
    const t = THREE.MathUtils.clamp(((bx - ax) * dx + (by - ay) * dy) / (dx * dx + dy * dy + 1e-6), 0, 1);
    const d = Math.hypot(bx - (ax + t * dx), by - (ay + t * dy));
    if (d < minD) minD = d;
  }
  return minD;
}

export function Cambeba({ fab }: { fab: Fabrica }) {
  const gltf = useLoader(GLTFLoader, urlPecas);

  const pecas = useMemo(() => {
    const clone = gltf.scene.clone(true);
    let idx = 1;
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        if (!m.name) m.name = m.parent?.name ? `${m.parent.name}_Malha_${idx++}` : `Cambeba_Malha_${idx++}`;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat, k) => {
          if (mat && !mat.name) mat.name = `Mat_Cambeba_${k + 1}`;
        });
      }
    });
    return clone;
  }, [gltf]);

  const geo = useMemo(
    () => ({
      lagoaRiacho: criarGeometriaLagoaRiacho(),
      espelhoTJCE: new THREE.PlaneGeometry(7.24, 1.22).rotateX(-Math.PI / 2),
      espelhoRotatoria: new THREE.RingGeometry(0.88, 1.20, 32).rotateX(-Math.PI / 2),
      troncoArvore: new THREE.CylinderGeometry(0.075, 0.11, 0.85, 6).translate(0, 0.425, 0),
      copaArvore: criarCopaMataOrganica(),
      troncoCarnauba: new THREE.CylinderGeometry(0.055, 0.085, 2.25, 6).translate(0, 1.125, 0),
      coroaCarnauba: criarCoroaCarnauba(),
      poste: criarGeometriaPoste(),
      carro: criarGeometriaCarro(),
    }),
    [],
  );

  const matPoste = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#b6bec7", roughness: 0.42, metalness: 0.34 });
    m.name = "Mat_Postes_Cambeba";
    return m;
  }, []);

  const matCarro = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.34, metalness: 0.22 });
    m.name = "Mat_Veiculos_Cambeba";
    return m;
  }, []);

  const matAgua = useMemo(() => {
    const m = fab.agua();
    m.name = "Mat_Agua_Espelhos_Cambeba";
    return m;
  }, [fab]);

  const matRiacho = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#2f7485", roughness: 0.16, metalness: 0.18 });
    m.name = "Mat_Agua_Riacho_Levada";
    return m;
  }, []);

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      matPoste.dispose();
      matCarro.dispose();
      matRiacho.dispose();
    },
    [geo, matPoste, matCarro, matRiacho],
  );

  // Distribuição determinística da mata da ARIE do Cambeba, palmeiras, postes e carros
  const dados = useMemo(() => {
    const rnd = aleatorio(1982);

    // Caixas de exclusão (em coordenadas Blender x, y) de todos os prédios, praças e estacionamentos
    const caixasLivres: [number, number, number, number, number, number][] = [
      [13.38, -6.97, 9.8, 4.4, 23, 1.55],      // TJCE
      [15.00, -10.80, 8.2, 4.8, 23, 1.15],     // Praça da Justiça + Espelho d'água
      [9.20, -1.00, 11.4, 4.8, 23, 1.35],      // SEPLAG
      [-15.85, -12.05, 8.0, 4.2, 23, 1.45],    // SEDUC
      [-7.98, 12.28, 6.4, 3.2, 23, 1.35],      // SEMACE
      [-13.78, -2.18, 6.6, 3.1, 23, 1.35],     // Seinfra/SRH
      [-2.60, 8.70, 8.2, 6.2, 23, 1.25],       // MPCE
      [-5.25, -5.05, 5.2, 3.4, -59, 1.35],     // Centro de Convivência
      [16.95, -14.20, 3.6, 2.2, 23, 1.15],     // Corregedoria
      [20.85, -10.05, 5.5, 2.7, -67, 1.25],    // CDI Poder Judiciário
      [-15.40, -7.40, 11.8, 4.5, 23, 0.90],    // Estacionamento Oeste + Carports
      [1.30, 8.80, 4.8, 4.0, 23, 0.85],        // Estacionamento MPCE
      [15.80, 1.00, 7.6, 3.5, 23, 0.85],       // Estacionamento SEPLAG
      [-1.50, -8.60, 3.2, 1.2, 16, 0.65],      // Passarela de pedestres sobre o riacho
    ];

    const vias: [number, number][][] = [
      [[-31.8, 13.0], [-26.8, 15.6], [-22.6, 17.8], [-19.8, 19.8]],
      [[-14.6, 22.8], [-10.2, 23.8], [-3.5, 22.4], [4.5, 20.3], [13.5, 16.8], [22.8, 12.2], [31.8, 7.8]],
      [[-16.0, 18.4], [-14.5, 14.5], [-13.3, 10.2], [-12.0, 6.2], [-9.6, 2.8], [-6.2, -0.4], [-1.2, -4.6], [4.6, -9.2], [9.6, -13.6], [13.4, -18.8], [15.6, -22.2], [18.4, -21.2], [20.6, -17.6], [19.6, -15.4], [16.4, -15.9], [11.6, -13.4]],
      [[-13.3, 10.2], [-11.0, 10.8], [-8.5, 15.8], [-11.4, 20.6], [-14.8, 22.2]],
      [[-6.2, -0.4], [-10.6, -3.2], [-15.4, -5.4], [-21.0, -7.8], [-25.2, -9.6]],
      [[2.6, -7.6], [7.6, -5.6], [13.2, -3.4], [19.4, -0.9], [26.8, 2.2], [31.5, 4.2]],
    ];

    const riacho: [number, number][][] = [
      [[-1.4, -31.8], [-2.0, -25.0], [-2.8, -21.0], [-2.6, -18.0]],
      [[-2.0, -10.6], [-1.4, -7.8], [-0.4, -5.2], [0.8, -2.5], [1.7, 1.2], [3.4, 4.6], [5.5, 8.2], [8.2, 11.8], [11.6, 16.4]],
    ];

    // 1. Mata densa da ARIE do Cambeba cobrindo as bordas e áreas verdes do disco
    const arvores: [number, number, number, number, number][] = [];
    for (let gx = -31.2; gx <= 31.2; gx += 2.15) {
      for (let gy = -31.2; gy <= 31.2; gy += 2.15) {
        const bx = gx + (rnd() - 0.5) * 1.35;
        const by = gy + (rnd() - 0.5) * 1.35;
        const r = Math.hypot(bx, by);
        if (r > 31.6) continue;
        // Rotatória monumental livre (r < 5.0m do centro (-17.6, 21.5))
        if (Math.hypot(bx - -17.6, by - 21.5) < 5.1) continue;
        // Lagoa Sul livre
        if (Math.hypot((bx - -2.7) / 3.4, (by - -14.3) / 5.1) < 1.05) continue;
        // Prédios e praças livres
        if (caixasLivres.some(([cx, cy, c, l, a, mg]) => dentroCaixaRot(bx, by, cx, cy, c, l, a, mg))) continue;
        // Vias e riacho livres
        if (vias.some((v) => distPolilinha(bx, by, v) < 1.95)) continue;
        if (riacho.some((v) => distPolilinha(bx, by, v) < 1.45)) continue;
        // Clareiras leves no miolo central, mata bem densa nas bordas da ARIE
        const prob = r > 18 ? 0.90 : 0.68;
        if (rnd() > prob) continue;
        const esc = (r > 21 ? 0.92 : 0.78) + rnd() * 0.48;
        arvores.push([bx, Z_SOLO - 0.01, -by, esc, rnd() * Math.PI * 2]);
      }
    }

    // 2. Palmeiras / carnaúbas paisagísticas na rotatória, avenida principal, Praça da Justiça e lagoa
    const carnaubasBlender: [number, number, number][] = [
      // Ao redor da rotatória monumental (ref-1.jpg)
      [-21.9, 23.6, 0.95], [-13.2, 24.4, 1.02], [-22.4, 19.6, 0.92], [-13.6, 17.6, 0.98],
      // Margem da Rua Gen. Afonso Albuquerque Lima
      [-11.8, 12.6, 0.92], [-10.8, 7.6, 0.98], [-8.4, 4.4, 0.94], [-4.4, 0.2, 1.0],
      [1.8, -5.6, 0.96], [5.8, -8.2, 1.02], [8.8, -11.4, 0.95],
      // Praça da Justiça e entorno do TJCE
      [10.8, -12.6, 1.06], [12.4, -14.2, 0.96], [18.5, -11.8, 1.02], [18.8, -8.4, 0.98],
      [9.4, -8.5, 1.04],
      // Margens da Lagoa Sul / Riacho da Levada
      [-6.0, -14.2, 1.04], [-5.2, -17.2, 0.96], [0.4, -16.6, 1.02], [0.8, -12.6, 0.94],
      // Entrada do MPCE e SEPLAG
      [-5.6, 4.2, 0.96], [3.6, -2.0, 0.98], [5.2, 2.2, 0.94], [14.8, 3.6, 1.0],
    ];
    const carnaubas: [number, number, number, number, number][] = carnaubasBlender
      .filter(([bx, by]) => Math.hypot(bx, by) <= 31.4)
      .map(([bx, by, esc], i) => [bx, Z_SOLO, -by, esc, i * 1.1]);

    // 3. Postes viários ao longo da rotatória, Av. Ministro José Américo e Rua Gen. Afonso Albuquerque Lima
    const postesBlender: [number, number, number][] = [
      // Rotatória
      [-17.6, 25.9, 0], [-17.6, 17.1, 0], [-22.0, 21.5, Math.PI / 2], [-13.2, 21.5, Math.PI / 2],
      // Av. Ministro José Américo
      [-26.5, 17.0, 0.4], [-9.2, 25.1, -0.2], [0.2, 22.8, -0.3], [9.4, 19.6, -0.4], [18.8, 15.4, -0.5],
      // Rua Gen. Afonso Albuquerque Lima
      [-15.2, 15.8, 0.25], [-13.8, 11.4, 0.35], [-11.5, 5.2, 0.65], [-7.4, 0.8, 0.85],
      [-2.6, -3.4, 0.72], [2.2, -7.2, 0.72], [7.2, -11.4, 0.72], [11.8, -16.4, 0.95],
      [16.8, -22.2, 0.1], [20.4, -16.4, -0.8],
      // Praça da Justiça e Ramal Leste
      [12.2, -11.6, 0.4], [15.4, -12.8, 0.4], [14.6, -2.4, 0.4], [21.6, 0.2, 0.4],
    ];
    const postes: [number, number, number, number, number][] = postesBlender
      .filter(([bx, by]) => Math.hypot(bx, by) <= 31.6)
      .map(([bx, by, g]) => [bx, Z_SOLO + 0.03, -by, 1, g]);

    // 4. Carros em escala estacionados nos carports reais e trafegando nas vias
    const ang23 = THREE.MathUtils.degToRad(23);
    const angPerp = ang23 + Math.PI / 2;
    const carrosBlender: [number, number, number][] = [
      // Sob carports do estacionamento Oeste (Seinfra/SEDUC)
      [-13.3, -6.9, angPerp], [-12.4, -6.5, angPerp], [-11.5, -6.1, angPerp],
      [-13.7, -5.9, angPerp], [-12.2, -5.3, angPerp],
      [-19.2, -9.4, angPerp], [-18.2, -9.0, angPerp], [-17.1, -8.5, angPerp],
      [-19.6, -8.5, angPerp], [-18.4, -8.0, angPerp], [-17.2, -7.5, angPerp],
      // Estacionamento MPCE
      [0.4, 9.2, angPerp], [1.4, 9.6, angPerp], [0.9, 8.0, angPerp], [2.1, 8.5, angPerp],
      // Estacionamento SEPLAG
      [14.4, 0.4, angPerp], [15.6, 0.9, angPerp], [16.9, 1.5, angPerp], [18.1, 2.0, angPerp],
      // Tráfego na Rua Gen. Afonso Albuquerque Lima e Av. Ministro José Américo
      [-24.2, 16.9, ang23 + 0.15], [-6.5, 23.2, -0.25], [8.6, 18.8, -0.45],
      [-13.8, 12.2, Math.PI * 0.42], [-8.0, 1.1, -0.78], [1.6, -6.8, -0.72],
      [14.2, -19.8, -0.95], [16.6, -2.0, ang23],
    ];
    const carros: [number, number, number, number, number][] = carrosBlender
      .filter(([bx, by]) => Math.hypot(bx, by) <= 31.6)
      .map(([bx, by, g]) => [bx, Z_SOLO + 0.06, -by, 1, g + Math.PI / 2]);

    return { arvores, carnaubas, postes, carros };
  }, []);

  const refTrArvore = useRef<THREE.InstancedMesh>(null);
  const refCoArvore = useRef<THREE.InstancedMesh>(null);
  const refTrCarnauba = useRef<THREE.InstancedMesh>(null);
  const refCoCarnauba = useRef<THREE.InstancedMesh>(null);
  const refPostes = useRef<THREE.InstancedMesh>(null);
  const refCarros = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const tonsMata = ["#2b5826", "#37692e", "#467c37", "#234b21", "#578b42"];
    const tonsPalma = ["#4d7c32", "#3f6d29", "#5c8c3d"];
    const tonsCarro = ["#eef0f2", "#262c35", "#aeb6be", "#8d2f2a", "#2b4a6e", "#dad3c4"];

    posicionar(refTrArvore.current!, dados.arvores);
    posicionar(
      refCoArvore.current!,
      dados.arvores.map(([x, y, z, e, g]) => [x, y + 0.94 * e, z, e, g]),
      tonsMata,
    );

    posicionar(refTrCarnauba.current!, dados.carnaubas);
    posicionar(
      refCoCarnauba.current!,
      dados.carnaubas.map(([x, y, z, e, g]) => [x, y + 2.22 * e, z, e, g]),
      tonsPalma,
    );

    posicionar(refPostes.current!, dados.postes);
    posicionar(refCarros.current!, dados.carros, tonsCarro);
  }, [dados]);

  // Posição exata do espelho d'água frontal do TJCE (conversão Blender -> Three.js)
  const angTJ = THREE.MathUtils.degToRad(23);
  const tjEspX = 13.38 - (-3.72) * Math.sin(angTJ);
  const tjEspYBl = -6.97 + (-3.72) * Math.cos(angTJ);

  return (
    <group name="Centro_Administrativo_do_Cambeba">
      <primitive object={pecas} />

      {/* Hidrografia real: Lagoa Sul + Riacho da Levada */}
      <mesh
        name="Agua_Lagoa_Riacho_Levada"
        geometry={geo.lagoaRiacho}
        position={[0, Z_SOLO + 0.042, 0]}
        material={matRiacho}
        receiveShadow
      />

      {/* Espelho d'água cerimonial frontal do Palácio da Justiça (TJCE) */}
      <mesh
        name="Agua_Espelho_Palacio_Justica"
        geometry={geo.espelhoTJCE}
        position={[tjEspX, Z_SOLO + 0.21, -tjEspYBl]}
        rotation-y={angTJ}
        material={matAgua}
        receiveShadow
      />

      {/* Espelho d'água circular da Rotatória Monumental */}
      <mesh
        name="Agua_Espelho_Rotatoria"
        geometry={geo.espelhoRotatoria}
        position={[-17.6, Z_SOLO + 0.29, -21.5]}
        material={matAgua}
        receiveShadow
      />

      {/* Mata densa da ARIE do Cambeba */}
      <instancedMesh
        name="ARIE_Mata_Troncos"
        ref={refTrArvore}
        args={[geo.troncoArvore, fab.cor("#68503c", 0.92), dados.arvores.length]}
        castShadow
      />
      <instancedMesh
        name="ARIE_Mata_Copas"
        ref={refCoArvore}
        args={[geo.copaArvore, fab.cor("#ffffff", 0.88), dados.arvores.length]}
        castShadow
        receiveShadow
      />

      {/* Palmeiras e carnaúbas ao longo das avenidas e praças */}
      <instancedMesh
        name="Paisagismo_Carnaubas_Troncos"
        ref={refTrCarnauba}
        args={[geo.troncoCarnauba, fab.cor("#7a6550", 0.9), dados.carnaubas.length]}
        castShadow
      />
      <instancedMesh
        name="Paisagismo_Carnaubas_Coroas"
        ref={refCoCarnauba}
        args={[geo.coroaCarnauba, fab.cor("#ffffff", 0.85), dados.carnaubas.length]}
        castShadow
        receiveShadow
      />

      {/* Postes viários e veículos em escala */}
      <instancedMesh
        name="Vias_Postes_Iluminacao"
        ref={refPostes}
        args={[geo.poste, matPoste, dados.postes.length]}
        castShadow
      />
      <instancedMesh
        name="Campus_Veiculos"
        ref={refCarros}
        args={[geo.carro, matCarro, dados.carros.length]}
        castShadow
        receiveShadow
      />
    </group>
  );
}
