import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../Cena";
import { caixaChanfrada, texturaManchada } from "../util/geometria";

/**
 * Miniatura da Lagoa de Messejana com a escultura orgânica "Banho de Iracema" (Alexandre Rodrigues, 2004,
 * modelada em Blender 4.3.2 em `pecas/messejana.glb`), guarda-corpo real do calçadão, píer com quiosque e a
 * Igreja Matriz de Nossa Senhora da Conceição com sua praça em losangos de pedra portuguesa e carnaúbas caiadas.
 * Metros, norte em −z, leste em +x. Altura máxima final ~15,6 m (altura recomendada da etiqueta: 18 m).
 */

type Pt = [number, number];

const urlPecas = new URL("./pecas/messejana.glb", import.meta.url).href;

// ——— Contorno da lagoa (OpenStreetMap relation/8000012) ———

const CONTORNO_PX: Pt[] = [
  [545, 122], [600, 125], [632, 140], [648, 162], [672, 166], [660, 195], [672, 225], [700, 245],
  [728, 252], [745, 282], [785, 315], [828, 338], [870, 368], [915, 368], [950, 395], [963, 430],
  [972, 490], [974, 550], [965, 600], [940, 617], [900, 632], [878, 662], [876, 697], [840, 720],
  [800, 752], [782, 800], [755, 826], [715, 835], [690, 875], [655, 915], [648, 955], [670, 985],
  [625, 1015], [595, 1050], [580, 1100], [562, 1150], [548, 1200], [505, 1245], [470, 1295], [448, 1335],
  [400, 1332], [345, 1305], [290, 1302], [255, 1322], [225, 1295], [175, 1270], [150, 1215], [135, 1160],
  [120, 1100], [100, 1025], [97, 960], [100, 890], [82, 850], [82, 800], [108, 745], [150, 678],
  [200, 560], [240, 488], [290, 438], [340, 390], [365, 345], [410, 275], [460, 213], [500, 173],
];

const GRADIL = [12, 45];
const ESCALA = 40 / 1213;
const px = ([x, y]: Pt): Pt => [(x - 528) * ESCALA - 4, (y - 728) * ESCALA];

function suavizar(p: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
  }
  return out;
}

function deslocar(p: Pt[], d: number): Pt[] {
  const n = p.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += p[i][0] * p[(i + 1) % n][1] - p[(i + 1) % n][0] * p[i][1];
  const s = area > 0 ? 1 : -1;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n];
    const b = p[i];
    const c = p[(i + 1) % n];
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
    const n1: Pt = [(s * (b[1] - a[1])) / l1, (-s * (b[0] - a[0])) / l1];
    const n2: Pt = [(s * (c[1] - b[1])) / l2, (-s * (c[0] - b[0])) / l2];
    const f = Math.min(d / (1 + n1[0] * n2[0] + n1[1] * n2[1]), d * 1.6);
    out.push([b[0] + (n1[0] + n2[0]) * f, b[1] + (n1[1] + n2[1]) * f]);
  }
  return out;
}

function dentro([x, y]: Pt, p: Pt[]) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}

function aleatorio(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const LAGOA = suavizar(CONTORNO_PX.map(px));
const BORDA_ESCURA = deslocar(LAGOA, 0.34);
const CALCADAO = deslocar(LAGOA, 1.65);
const ALTURA_CALCADAO = 0.35;
const NIVEL_AGUA = 0.21;

const forma = (p: Pt[]) => new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z)));

// ——— Posições (Iracema dentro da água aberta da lagoa, sem colidir com o calçadão!) ———

const IRACEMA: Pt = [4.9, -5.3];
const IGREJA: Pt = [8.2, 15.4];
const CRUZEIRO: Pt = [2.6, 15.4];
const NICHO_SANTA: Pt = [3.6, 11.1];
const PIER_X = -9.3;
const PRACA: Pt[] = [[0.4, 9.8], [19.6, 9.8], [19.6, 20.4], [-2.2, 20.4]];

/** Mata ciliar densa nas margens oeste e norte (preservando linha de visada limpa atrás da estátua de Iracema!) */
const MATA = (() => {
  const rnd = aleatorio(23);
  const out: { x: number; z: number; r: number; cor: number }[] = [];
  const fileiras: [number, number][] = [[3.5, 3], [6.7, 4], [9.7, 5]];
  for (const [d, passo] of fileiras) {
    const anel = deslocar(LAGOA, d);
    for (let i = 0; i < anel.length; i += passo) {
      const [x0, z0] = anel[i];
      if (!(x0 < -7.5 || z0 < -11.5)) continue;
      const x = x0 + (rnd() - 0.5) * 1.6;
      const z = z0 + (rnd() - 0.5) * 1.6;
      // Evita árvores logo atrás de Iracema a nordeste para valorizar o recorte da escultura de bronze
      if (x > 2.2 && z > -15.5) continue;
      if (Math.hypot(x, z) > 29.2 || dentro([x, z], CALCADAO)) continue;
      out.push({ x, z, r: 1.5 + rnd() * 0.85, cor: rnd() });
    }
  }
  return out;
})();

/** Carnaúbas/palmeiras no calçadão leste e na Praça da Matriz (as da praça têm base do caule caiada de branco!) */
const PALMEIRAS: { x: number; z: number; h: number; giro: number; caiada: boolean }[] = (() => {
  const anel = deslocar(LAGOA, 2.75);
  // Deixa aberta a janela visual diante da estátua de Iracema (entre os índices 15 e 20)
  const orla: Pt[] = [14, 21, 25, 29, 33, 36].map((i) => anel[i * 2]);
  const praca: Pt[] = [[1.1, 10.7], [5.1, 10.8], [4.6, 13.8], [0.6, 19.4], [19.0, 10.6], [19.0, 19.6]];
  const rnd = aleatorio(5);
  return [
    ...orla.map(([x, z]) => ({ x, z, h: 5.6 + rnd() * 1.4, giro: rnd() * Math.PI, caiada: false })),
    ...praca.map(([x, z]) => ({ x, z, h: 6.4 + rnd() * 1.5, giro: rnd() * Math.PI, caiada: true })),
  ];
})();

// ——— Modelo Principal ———

export function Messejana({ fab }: { fab: Fabrica }) {
  const grama = useMemo(() => {
    const t = texturaManchada("#7ea455", 0.055, 4, 64);
    t.repeat.set(7, 7);
    return Object.assign(new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }), { name: "Mat_Grama_Margem" });
  }, []);
  useEffect(
    () => () => {
      grama.map?.dispose();
      grama.dispose();
    },
    [grama],
  );
  return (
    <group name="Lagoa_e_Centro_de_Messejana">
      <mesh name="Terreno_Gramado" rotation-x={-Math.PI / 2} position-y={0.02} receiveShadow material={grama}>
        <circleGeometry args={[32.4, 64]} />
      </mesh>
      <Lagoa fab={fab} />
      <Gradil fab={fab} />
      <Pier fab={fab} />
      <Iracema />
      <Praca fab={fab} />
      <group name="Igreja_Matriz_Messejana" position={[IGREJA[0], 0, IGREJA[1]]}>
        <Igreja fab={fab} />
      </group>
      <Mata fab={fab} />
      <Palmeiras fab={fab} />
    </group>
  );
}

/** Espelho d'água e calçadão em pedra portuguesa clara com faixa de bordadura escura (ref-2.jpg) */
function Lagoa({ fab }: { fab: Fabrica }) {
  const geo = useMemo(() => {
    const anel = forma(CALCADAO);
    anel.holes.push(new THREE.Path(LAGOA.map(([x, z]) => new THREE.Vector2(x, -z))));

    const borda = forma(BORDA_ESCURA);
    borda.holes.push(new THREE.Path(LAGOA.map(([x, z]) => new THREE.Vector2(x, -z))));

    return {
      calcadao: new THREE.ExtrudeGeometry(anel, { depth: ALTURA_CALCADAO, bevelEnabled: false }),
      bordadura: new THREE.ShapeGeometry(borda),
      agua: new THREE.ShapeGeometry(forma(LAGOA)),
    };
  }, []);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  return (
    <>
      <mesh name="Calcadao_Lagoa" geometry={geo.calcadao} rotation-x={-Math.PI / 2} position-y={0.02} castShadow receiveShadow material={fab.cor("#dfd7c5", 0.9)} />
      <mesh name="Calcadao_Bordadura_Pedra_Portuguesa" geometry={geo.bordadura} rotation-x={-Math.PI / 2} position-y={ALTURA_CALCADAO + 0.026} receiveShadow material={fab.cor("#484644", 0.88)} />
      <mesh name="Lagoa_Espelho_Agua" geometry={geo.agua} rotation-x={-Math.PI / 2} position-y={NIVEL_AGUA} receiveShadow material={fab.agua()} />
    </>
  );
}

/**
 * Guarda-corpo fiel às fotos ref-1.jpg e ref-2.jpg:
 * pilares de tijolinho aparente com chapéu saliente de concreto, corrimão tubular superior terracota,
 * barras horizontais e travessas geométricas da grade metálica amarelo-ocre e postes de iluminação.
 */
function Gradil({ fab }: { fab: Fabrica }) {
  const dados = useMemo(() => {
    const borda = deslocar(LAGOA, 0.32).slice(GRADIL[0] * 2, GRADIL[1] * 2 + 1);
    const curvaCorrimao = new THREE.CatmullRomCurve3(borda.map(([x, z]) => new THREE.Vector3(x, ALTURA_CALCADAO + 0.98, z)));
    const curvaBarraSup = new THREE.CatmullRomCurve3(borda.map(([x, z]) => new THREE.Vector3(x, ALTURA_CALCADAO + 0.78, z)));
    const curvaBarraInf = new THREE.CatmullRomCurve3(borda.map(([x, z]) => new THREE.Vector3(x, ALTURA_CALCADAO + 0.22, z)));
    const n = Math.round(curvaCorrimao.getLength() / 2.35);
    const pilares = curvaCorrimao.getSpacedPoints(n);

    // Montantes/quadros amarelos intermediários entre cada par de pilares de tijolinho
    const quadros: { x: number; z: number; ry: number; larg: number }[] = [];
    for (let i = 0; i < pilares.length - 1; i++) {
      const a = pilares[i];
      const b = pilares[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.6) {
        quadros.push({
          x: (a.x + b.x) * 0.5,
          z: (a.z + b.z) * 0.5,
          ry: Math.atan2(dx, dz),
          larg: Math.max(0.4, dist - 0.36),
        });
      }
    }

    const fora = deslocar(LAGOA, 1.3).slice(GRADIL[0] * 2, GRADIL[1] * 2 + 1);
    const curvaPostes = new THREE.CatmullRomCurve3(fora.map(([x, z]) => new THREE.Vector3(x, ALTURA_CALCADAO, z)));

    return {
      corrimao: new THREE.TubeGeometry(curvaCorrimao, n * 4, 0.068, 6, false),
      barraSup: new THREE.TubeGeometry(curvaBarraSup, n * 3, 0.036, 5, false),
      barraInf: new THREE.TubeGeometry(curvaBarraInf, n * 3, 0.036, 5, false),
      pilares,
      quadros,
      postes: curvaPostes.getSpacedPoints(Math.round(curvaPostes.getLength() / 10)),
      geoPilar: caixaChanfrada(0.32, 0.96, 0.32, 0.03),
      geoChapeu: caixaChanfrada(0.42, 0.09, 0.42, 0.02),
      geoLosango: new THREE.TorusGeometry(0.24, 0.032, 4, 4),
      geoPoste: new THREE.CylinderGeometry(0.05, 0.07, 2.8, 6).translate(0, 1.4, 0),
      geoLuminaria: new THREE.SphereGeometry(0.2, 8, 6).translate(0, 2.9, 0),
    };
  }, []);

  useEffect(
    () => () => {
      dados.corrimao.dispose();
      dados.barraSup.dispose();
      dados.barraInf.dispose();
      dados.geoPilar.dispose();
      dados.geoChapeu.dispose();
      dados.geoLosango.dispose();
      dados.geoPoste.dispose();
      dados.geoLuminaria.dispose();
    },
    [dados],
  );

  const refPilar = useRef<THREE.InstancedMesh>(null);
  const refChapeu = useRef<THREE.InstancedMesh>(null);
  const refLosangos = useRef<THREE.InstancedMesh>(null);
  const refPostes = useRef<THREE.InstancedMesh>(null);
  const refLuz = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    for (let i = 0; i < dados.pilares.length; i++) {
      const p = dados.pilares[i];
      o.position.set(p.x, ALTURA_CALCADAO + 0.02, p.z);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      refPilar.current!.setMatrixAt(i, o.matrix);

      o.position.set(p.x, ALTURA_CALCADAO + 0.98, p.z);
      o.updateMatrix();
      refChapeu.current!.setMatrixAt(i, o.matrix);
    }
    refPilar.current!.instanceMatrix.needsUpdate = true;
    refChapeu.current!.instanceMatrix.needsUpdate = true;
    refPilar.current!.computeBoundingSphere();
    refChapeu.current!.computeBoundingSphere();

    for (let i = 0; i < dados.quadros.length; i++) {
      const q = dados.quadros[i];
      o.position.set(q.x, ALTURA_CALCADAO + 0.50, q.z);
      o.rotation.set(0, q.ry + Math.PI * 0.5, 0);
      o.scale.set(1.3, 1.0, 1.0);
      o.updateMatrix();
      refLosangos.current!.setMatrixAt(i, o.matrix);
    }
    refLosangos.current!.instanceMatrix.needsUpdate = true;
    refLosangos.current!.computeBoundingSphere();

    for (let i = 0; i < dados.postes.length; i++) {
      o.position.copy(dados.postes[i]);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      refPostes.current!.setMatrixAt(i, o.matrix);
      refLuz.current!.setMatrixAt(i, o.matrix);
    }
    refPostes.current!.instanceMatrix.needsUpdate = true;
    refLuz.current!.instanceMatrix.needsUpdate = true;
    refPostes.current!.computeBoundingSphere();
    refLuz.current!.computeBoundingSphere();
  }, [dados]);

  const amareloGrade = fab.cor("#dfa63c", 0.5);
  return (
    <>
      <mesh name="Gradil_Corrimao_Terracota" geometry={dados.corrimao} castShadow material={fab.cor("#b84d30", 0.55)} />
      <mesh name="Gradil_Barra_Amarela_Superior" geometry={dados.barraSup} castShadow material={amareloGrade} />
      <mesh name="Gradil_Barra_Amarela_Inferior" geometry={dados.barraInf} material={amareloGrade} />
      <instancedMesh name="Gradil_Losangos_Amarelos" ref={refLosangos} args={[dados.geoLosango, amareloGrade, dados.quadros.length]} />
      <instancedMesh name="Gradil_Pilares_Tijolo" ref={refPilar} args={[dados.geoPilar, fab.cor("#a44a32", 0.86), dados.pilares.length]} castShadow receiveShadow />
      <instancedMesh name="Gradil_Chapeus_Concreto" ref={refChapeu} args={[dados.geoChapeu, fab.cor("#bcb7ae", 0.88), dados.pilares.length]} castShadow />
      <instancedMesh name="Calcadao_Postes" ref={refPostes} args={[dados.geoPoste, fab.cor("#2c3136", 0.5), dados.postes.length]} castShadow />
      <instancedMesh name="Calcadao_Luminarias" ref={refLuz} args={[dados.geoLuminaria, fab.cor("#f6f1e2", 0.4), dados.postes.length]} />
    </>
  );
}

/** Píer sobre estacas na margem sul (way/1110150054), com guarda-corpo e quiosque coberto de telha cerâmica */
function Pier({ fab }: { fab: Fabrica }) {
  const madeira = fab.cor("#8a684c", 0.82);
  const madeiraEscura = fab.cor("#4a3022", 0.72);
  const geo = useMemo(() => {
    const telhado = new THREE.ConeGeometry(2.35, 1.25, 8);
    telhado.computeVertexNormals();
    return {
      passarela: caixaChanfrada(1.4, 0.16, 5.1, 0.04),
      deck: caixaChanfrada(3.4, 0.16, 3.4, 0.05),
      corrimaoPassarela: caixaChanfrada(0.08, 0.55, 4.9, 0.02),
      telhado,
    };
  }, []);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  return (
    <group name="Pier_Madeira" position-x={PIER_X}>
      <mesh name="Pier_Passarela" geometry={geo.passarela} position={[0, 0.42, 17.4]} castShadow receiveShadow material={madeira} />
      {[-0.64, 0.64].map((x, i) => (
        <mesh key={i} name={`Pier_Guarda_Corpo_${i ? "Leste" : "Oeste"}`} geometry={geo.corrimaoPassarela} position={[x, 0.56, 17.4]} castShadow material={madeiraEscura} />
      ))}
      <mesh name="Pier_Deck" geometry={geo.deck} position={[0, 0.42, 13.5]} castShadow receiveShadow material={madeira} />
      {[-1, 1].flatMap((a) =>
        [-1, 1].map((b) => (
          <mesh key={`${a}${b}`} name={`Pier_Esteio_${a < 0 ? "O" : "L"}${b < 0 ? "N" : "S"}`} position={[a * 1.35, 1.48, 13.5 + b * 1.35]} castShadow material={madeiraEscura}>
            <cylinderGeometry args={[0.08, 0.09, 2.35, 6]} />
          </mesh>
        )),
      )}
      <mesh name="Pier_Quiosque_Telhado" geometry={geo.telhado} position={[0, 3.18, 13.5]} castShadow material={fab.cor("#a44a32", 0.86)} />
    </group>
  );
}

// ——— Escultura Monumental "Banho de Iracema" (carregada de pecas/messejana.glb — Blender 4.3.2) ———

function Iracema() {
  const gltf = useLoader(GLTFLoader, urlPecas);
  const escultura = useMemo(() => {
    const c = gltf.scene.clone(true);
    let idx = 0;
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      if (!m.name) m.name = `Estatua_Iracema_Peca_${idx++}`;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mt, k) => {
        if (mt && !mt.name) mt.name = `Mat_Estatua_Iracema_${k}`;
      });
    });
    return c;
  }, [gltf]);

  return (
    <group name="Monumento_Banho_de_Iracema" position={[IRACEMA[0], 0, IRACEMA[1]]} scale={1.30}>
      <primitive object={escultura} />
    </group>
  );
}

// ——— Praça da Matriz em Xadrez/Losangos de Pedra Portuguesa e Igreja Matriz (ref-5.jpg) ———

function desenharPisoPraca() {
  const cv = document.createElement("canvas");
  const T = 256;
  cv.width = cv.height = T;
  const g = cv.getContext("2d")!;

  // Fundo em pedra portuguesa creme-clara
  g.fillStyle = "#e6dfcb";
  g.fillRect(0, 0, T, T);

  // Losango central em pedra portuguesa marrom-avermelhada (forma o xadrez diagonal de ref-5.jpg!)
  g.fillStyle = "#7c5b51";
  g.beginPath();
  g.moveTo(T / 2, 4);
  g.lineTo(T - 4, T / 2);
  g.lineTo(T / 2, T - 4);
  g.lineTo(4, T / 2);
  g.closePath();
  g.fill();

  // Granulado sutil das tesselas de pedra portuguesa
  const r = aleatorio(1707);
  for (let i = 0; i < 420; i++) {
    const x = r() * T;
    const y = r() * T;
    const claro = r() > 0.5;
    g.fillStyle = claro ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
    g.fillRect(x, y, 3 + r() * 4, 3 + r() * 4);
  }
  return cv;
}

function Praca({ fab }: { fab: Fabrica }) {
  const { geo, matPiso, geoBaseC, geoPedC, geoNicho } = useMemo(() => {
    const g = new THREE.ShapeGeometry(forma(PRACA));
    // UV em metros para repetir os losangos de pedra portuguesa proporcionalmente (~3,2 m por módulo)
    const pos = g.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) / 3.1;
      uv[i * 2 + 1] = pos.getY(i) / 3.1;
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));

    const tex = new THREE.CanvasTexture(desenharPisoPraca());
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    const mp = Object.assign(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.90 }), { name: "Mat_Piso_Praca_Portuguesa" });

    return {
      geo: g,
      matPiso: mp,
      geoBaseC: caixaChanfrada(1.7, 0.55, 1.7, 0.06),
      geoPedC: caixaChanfrada(0.95, 0.85, 0.95, 0.05),
      geoNicho: caixaChanfrada(0.85, 1.15, 0.85, 0.04),
    };
  }, []);

  useEffect(
    () => () => {
      geo.dispose();
      geoBaseC.dispose();
      geoPedC.dispose();
      geoNicho.dispose();
      matPiso.map?.dispose();
      matPiso.dispose();
    },
    [geo, geoBaseC, geoPedC, geoNicho, matPiso],
  );

  const branco = fab.cor("#f4f1ea", 0.88);
  const ferro = fab.cor("#2c3136", 0.5);
  const basalto = fab.cor("#484644", 0.88);

  return (
    <group name="Praca_da_Matriz">
      {/* Bordadura externa em pedra portuguesa escura + tapete central em losangos (ref-5.jpg) */}
      <mesh name="Praca_Bordadura_Escura" geometry={geo} rotation-x={-Math.PI / 2} position-y={0.045} receiveShadow material={basalto} />
      <mesh name="Praca_Piso_Losangos" geometry={geo} rotation-x={-Math.PI / 2} position={[0.15, 0.056, 0]} scale={[0.96, 0.94, 1]} receiveShadow material={matPiso} />

      {/* Cruzeiro histórico diante da fachada oeste */}
      <group name="Cruzeiro_Matriz" position={[CRUZEIRO[0], 0, CRUZEIRO[1]]}>
        <mesh name="Cruzeiro_Base" geometry={geoBaseC} position-y={0.05} castShadow receiveShadow material={branco} />
        <mesh name="Cruzeiro_Pedestal" geometry={geoPedC} position-y={0.58} castShadow material={branco} />
        <mesh name="Cruzeiro_Haste" position-y={2.85} castShadow material={ferro}>
          <boxGeometry args={[0.16, 3.0, 0.16]} />
        </mesh>
        <mesh name="Cruzeiro_Braco" position-y={3.65} castShadow material={ferro}>
          <boxGeometry args={[0.16, 0.16, 1.5]} />
        </mesh>
      </group>

      {/* Oratório/imagem branca de N. Sra. da Conceição no lado norte da praça (visível à esquerda em ref-5.jpg!) */}
      <group name="Oratorio_Praca" position={[NICHO_SANTA[0], 0, NICHO_SANTA[1]]}>
        <mesh name="Oratorio_Pedestal" geometry={geoNicho} position-y={0.05} castShadow receiveShadow material={branco} />
        <mesh name="Oratorio_Nicho_Escuro" position={[0, 1.68, 0]} castShadow material={basalto}>
          <boxGeometry args={[0.58, 0.96, 0.66]} />
        </mesh>
        <mesh name="Oratorio_Imagem_Santa" position={[-0.08, 1.62, 0]} material={branco}>
          <cylinderGeometry args={[0.10, 0.17, 0.62, 8]} />
        </mesh>
      </group>
    </group>
  );
}

function desenharRelogio() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#f7f7f2";
  g.beginPath();
  g.arc(64, 64, 62, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#2b2b2b";
  g.lineWidth = 5;
  g.stroke();
  g.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(64 + Math.sin(a) * 46, 64 - Math.cos(a) * 46);
    g.lineTo(64 + Math.sin(a) * 54, 64 - Math.cos(a) * 54);
    g.stroke();
  }
  g.lineCap = "round";
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(64, 64);
  g.lineTo(64 + 26, 64 - 10);
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(64, 64);
  g.lineTo(64 - 4, 64 - 44);
  g.stroke();
  return cv;
}

function criarPrisma() {
  const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g;
}

const ADRO = 0.62;
const NAVE = { de: 0.4, ate: 11.2, meia: 3.25, alto: 5.05 };
const FACHADA = { meia: 3.85, alto: 6.05, meiaCentro: 1.62, altoCentro: 7.25 };
const TORRE = { x: 0.9, lado: 2.62, de: ADRO + 6.05, ate: ADRO + 11.45 };

/**
 * Igreja Matriz de Nossa Senhora da Conceição de Messejana (way/245549417), com paleta histórica real
 * verificada em ref-5.jpg: panos caiados de branco-creme, pilastras, barrado, cunhais e cornijas em
 * ocre-pêssego colonial, portas de madeira escura, telhado cerâmico e torre sineira central com relógio.
 */
function Igreja({ fab }: { fab: Fabrica }) {
  const naveC = (NAVE.de + NAVE.ate) / 2;
  const naveL = NAVE.ate - NAVE.de;
  const tAlt = TORRE.ate - TORRE.de;

  const geo = useMemo(
    () => ({
      prisma: criarPrisma(),
      adro: caixaChanfrada(14.0, ADRO, 9.4, 0.08),
      degrau1: caixaChanfrada(1.0, 0.22, 3.4, 0.04),
      degrau2: caixaChanfrada(0.6, 0.42, 3.2, 0.04),
      nave: caixaChanfrada(naveL, NAVE.alto, NAVE.meia * 2, 0.08),
      fachada: caixaChanfrada(1.02, FACHADA.alto, FACHADA.meia * 2, 0.06),
      fachadaCentro: caixaChanfrada(1.22, FACHADA.altoCentro, FACHADA.meiaCentro * 2, 0.06),
      torre: caixaChanfrada(TORRE.lado, tAlt, TORRE.lado, 0.08),
      flecha: (() => {
        const g = new THREE.ConeGeometry(1.12, 1.55, 8);
        g.computeVertexNormals();
        return g;
      })(),
    }),
    [naveL, tAlt],
  );

  const relogio = useMemo(() => {
    const t = new THREE.CanvasTexture(desenharRelogio());
    t.colorSpace = THREE.SRGBColorSpace;
    return Object.assign(new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), { name: "Mat_Relogio_Torre" });
  }, []);

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      relogio.map?.dispose();
      relogio.dispose();
    },
    [geo, relogio],
  );

  // Paleta real de ref-5.jpg (consolidada para economizar materiais)
  const paredeBranca = fab.cor("#f4f1ea", 0.88);
  const ocrePilastra = fab.cor("#dfb288", 0.86);
  const ocreBarrado = fab.cor("#c79469", 0.88);
  const pedraAdro = fab.cor("#dfd7c5", 0.9);
  const telhaCeramica = fab.cor("#a44a32", 0.86);
  const madeiraPorta = "#4a3022";
  const escuro = fab.cor("#2c3136", 0.5);

  const y0 = ADRO;
  const frente = -0.51;
  const frenteCentro = -0.66;
  const tFace = TORRE.x - TORRE.lado / 2 - 0.06;

  return (
    <>
      {/* Adro elevado de pedra/concreto com escadaria central de dois lances (ref-5.jpg) */}
      <mesh name="Igreja_Adro" geometry={geo.adro} position={[4.8, 0, 0]} castShadow receiveShadow material={pedraAdro} />
      <mesh name="Igreja_Degrau_Inferior" geometry={geo.degrau1} position={[-2.65, 0, 0]} castShadow receiveShadow material={pedraAdro} />
      <mesh name="Igreja_Degrau_Superior" geometry={geo.degrau2} position={[-2.35, 0, 0]} castShadow receiveShadow material={pedraAdro} />

      {/* Nave branca com barrado e cornija ocre-pêssego + telhado colonial de duas águas em telha cerâmica */}
      <mesh name="Nave_Paredes" geometry={geo.nave} position={[naveC, y0, 0]} castShadow receiveShadow material={paredeBranca} />
      <mesh name="Nave_Barrado" position={[naveC, y0 + 0.52, 0]} receiveShadow material={ocreBarrado}>
        <boxGeometry args={[naveL + 0.08, 1.04, NAVE.meia * 2 + 0.08]} />
      </mesh>
      <mesh name="Nave_Cornija" position={[naveC, y0 + NAVE.alto - 0.1, 0]} castShadow material={ocrePilastra}>
        <boxGeometry args={[naveL + 0.22, 0.28, NAVE.meia * 2 + 0.28]} />
      </mesh>
      <mesh name="Nave_Telhado_Ceramico" geometry={geo.prisma} position={[naveC + 0.1, y0 + NAVE.alto + 0.04, 0]} rotation-y={Math.PI / 2} scale={[NAVE.meia * 2 + 0.65, 2.15, naveL + 0.45]} castShadow receiveShadow material={telhaCeramica} />
      <mesh name="Nave_Cumeeira" position={[naveC + 0.1, y0 + NAVE.alto + 2.18, 0]} castShadow material={ocreBarrado}>
        <boxGeometry args={[naveL + 0.5, 0.16, 0.26]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} name={`Nave_Cunhal_${s < 0 ? "Norte" : "Sul"}`} position={[NAVE.ate - 0.15, y0 + NAVE.alto / 2, s * (NAVE.meia - 0.04)]} castShadow material={ocrePilastra}>
          <boxGeometry args={[0.45, NAVE.alto, 0.45]} />
        </mesh>
      ))}
      <JanelasNave fab={fab} />

      {/* Fachada tripartida branca com pilastras, frisos e frontão em ocre-pêssego colonial (ref-5.jpg) */}
      <mesh name="Fachada_Corpo" geometry={geo.fachada} position={[0, y0, 0]} castShadow receiveShadow material={paredeBranca} />
      <mesh name="Fachada_Centro" geometry={geo.fachadaCentro} position={[-0.05, y0, 0]} castShadow receiveShadow material={paredeBranca} />
      <mesh name="Fachada_Barrado" position={[-0.02, y0 + 0.55, 0]} receiveShadow material={ocreBarrado}>
        <boxGeometry args={[1.18, 1.1, FACHADA.meia * 2 + 0.08]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh name={`Fachada_Pilastra_${s < 0 ? "Norte" : "Sul"}`} position={[frente - 0.04, y0 + FACHADA.alto / 2, s * (FACHADA.meia - 0.22)]} castShadow material={ocrePilastra}>
            <boxGeometry args={[0.2, FACHADA.alto, 0.5]} />
          </mesh>
          <mesh name={`Fachada_Pilastra_Centro_${s < 0 ? "Norte" : "Sul"}`} position={[frenteCentro - 0.06, y0 + FACHADA.altoCentro / 2, s * (FACHADA.meiaCentro - 0.2)]} castShadow material={ocrePilastra}>
            <boxGeometry args={[0.2, FACHADA.altoCentro, 0.46]} />
          </mesh>
        </group>
      ))}
      <mesh name="Fachada_Cornija" position={[-0.1, y0 + FACHADA.alto, 0]} castShadow material={ocrePilastra}>
        <boxGeometry args={[1.32, 0.28, FACHADA.meia * 2 + 0.32]} />
      </mesh>
      <mesh name="Fachada_Cornija_Centro" position={[-0.15, y0 + FACHADA.altoCentro, 0]} castShadow material={ocrePilastra}>
        <boxGeometry args={[1.52, 0.28, FACHADA.meiaCentro * 2 + 0.42]} />
      </mesh>
      <mesh name="Fachada_Friso" position={[frenteCentro - 0.05, y0 + 4.62, 0]} material={ocrePilastra}>
        <boxGeometry args={[0.16, 0.22, FACHADA.meiaCentro * 2]} />
      </mesh>
      <mesh name="Fachada_Frontao_Moldura" geometry={geo.prisma} position={[frenteCentro + 0.05, y0 + FACHADA.altoCentro + 0.14, 0]} rotation-y={Math.PI / 2} scale={[FACHADA.meiaCentro * 2 + 0.44, 0.96, 0.42]} castShadow material={ocrePilastra} />
      <mesh name="Fachada_Frontao_Timpano" geometry={geo.prisma} position={[frenteCentro + 0.01, y0 + FACHADA.altoCentro + 0.28, 0]} rotation-y={Math.PI / 2} scale={[FACHADA.meiaCentro * 2 - 0.38, 0.62, 0.42]} material={paredeBranca} />

      {/* 3 portas em arco de madeira escura e 3 óculos circulares (ref-5.jpg) */}
      <Porta fab={fab} nome="Porta_Central" x={frenteCentro} z={0} largura={1.12} altura={2.45} cor={madeiraPorta} />
      <Porta fab={fab} nome="Porta_Norte" x={frente} z={-2.68} largura={0.88} altura={2.05} cor={madeiraPorta} />
      <Porta fab={fab} nome="Porta_Sul" x={frente} z={2.68} largura={0.88} altura={2.05} cor={madeiraPorta} />
      <Oculo fab={fab} nome="Oculo_Central" x={frenteCentro} y={y0 + 3.92} z={0} r={0.48} />
      <Oculo fab={fab} nome="Oculo_Norte" x={frente} y={y0 + 3.62} z={-2.68} r={0.38} />
      <Oculo fab={fab} nome="Oculo_Sul" x={frente} y={y0 + 3.62} z={2.68} r={0.38} />

      {/* Torre sineira central: cunhais em ocre-pêssego e panos brancos com relógios */}
      <group name="Torre_Sineira" position={[TORRE.x, TORRE.de + tAlt / 2, 0]}>
        <mesh name="Torre_Cunhais_Ocre" geometry={geo.torre} position-y={-tAlt / 2} castShadow receiveShadow material={ocrePilastra} />
        <mesh name="Torre_Painel_Leste_Oeste" castShadow material={paredeBranca}>
          <boxGeometry args={[TORRE.lado + 0.08, tAlt - 0.28, TORRE.lado - 0.56]} />
        </mesh>
        <mesh name="Torre_Painel_Norte_Sul" castShadow material={paredeBranca}>
          <boxGeometry args={[TORRE.lado - 0.56, tAlt - 0.28, TORRE.lado + 0.08]} />
        </mesh>
      </group>
      <Arco fab={fab} nome="Torre_Nicho" x={tFace} y={TORRE.de + 1.45} largura={0.68} altura={1.15} cor="#2c3136" />
      {(
        [
          [tFace - 0.02, 0, -Math.PI / 2, "Oeste"],
          [TORRE.x, -TORRE.lado / 2 - 0.08, Math.PI, "Norte"],
          [TORRE.x, TORRE.lado / 2 + 0.08, 0, "Sul"],
        ] as const
      ).map(([x, z, ry, lado]) => (
        <group key={lado} position={[x, TORRE.ate - 1.75, z]} rotation-y={ry}>
          <mesh name={`Relogio_${lado}_Aro`} material={ocrePilastra}>
            <circleGeometry args={[0.68, 24]} />
          </mesh>
          <mesh name={`Relogio_${lado}_Mostrador`} position-z={0.01} material={relogio}>
            <circleGeometry args={[0.58, 24]} />
          </mesh>
        </group>
      ))}

      {/* Cornija da torre, tambor octogonal com sineiras escuras, flecha piramidal clara e cruz */}
      <mesh name="Torre_Cornija" position={[TORRE.x, TORRE.ate + 0.12, 0]} castShadow material={ocrePilastra}>
        <boxGeometry args={[TORRE.lado + 0.42, 0.26, TORRE.lado + 0.42]} />
      </mesh>
      <mesh name="Torre_Tambor_Octogonal" position={[TORRE.x, TORRE.ate + 0.58, 0]} rotation-y={Math.PI / 8} castShadow material={paredeBranca}>
        <cylinderGeometry args={[1.02, 1.08, 0.72, 8]} />
      </mesh>
      {[0, 1, 2, 3].map((k) => {
        const a = (k / 4) * Math.PI * 2;
        return (
          <mesh key={k} name={`Torre_Tambor_Sineira_${k}`} position={[TORRE.x + Math.cos(a) * 0.99, TORRE.ate + 0.56, Math.sin(a) * 0.99]} rotation-y={-a} material={escuro}>
            <boxGeometry args={[0.10, 0.42, 0.26]} />
          </mesh>
        );
      })}
      <mesh name="Torre_Tambor_Friso" position={[TORRE.x, TORRE.ate + 0.98, 0]} rotation-y={Math.PI / 8} castShadow material={ocrePilastra}>
        <cylinderGeometry args={[1.14, 1.14, 0.12, 8]} />
      </mesh>
      <mesh name="Torre_Flecha_Piramidal" geometry={geo.flecha} position={[TORRE.x, TORRE.ate + 1.80, 0]} rotation-y={Math.PI / 8} castShadow material={pedraAdro} />
      <mesh name="Torre_Cruz_Haste" position={[TORRE.x, TORRE.ate + 2.90, 0]} castShadow material={escuro}>
        <boxGeometry args={[0.08, 0.85, 0.08]} />
      </mesh>
      <mesh name="Torre_Cruz_Braco" position={[TORRE.x, TORRE.ate + 3.04, 0]} material={escuro}>
        <boxGeometry args={[0.08, 0.08, 0.54]} />
      </mesh>
    </>
  );
}

function formaArco(r: number, yb: number, yc: number) {
  const s = new THREE.Shape();
  s.moveTo(-r, yb);
  s.lineTo(r, yb);
  s.lineTo(r, yc);
  s.absarc(0, yc, r, 0, Math.PI, false);
  s.lineTo(-r, yb);
  return s;
}

function Arco({ fab, nome, x, y, largura, altura, cor }: { fab: Fabrica; nome: string; x: number; y: number; largura: number; altura: number; cor: string }) {
  const r = largura / 2;
  const geo = useMemo(
    () => ({
      moldura: new THREE.ShapeGeometry(formaArco(r + 0.12, -altura / 2 - 0.05, altura / 2 - r), 8),
      vao: new THREE.ShapeGeometry(formaArco(r, -altura / 2, altura / 2 - r), 8),
    }),
    [r, altura],
  );
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  const rug = cor === "#4a3022" ? 0.72 : 0.5;
  return (
    <group name={nome} position={[x, y, 0]} rotation-y={-Math.PI / 2}>
      <mesh name={`${nome}_Moldura`} geometry={geo.moldura} material={fab.cor("#dfb288", 0.86)} />
      <mesh name={`${nome}_Vao`} geometry={geo.vao} position-z={0.01} material={fab.cor(cor, rug)} />
    </group>
  );
}

function Porta({ fab, nome, x, z, largura, altura, cor }: { fab: Fabrica; nome: string; x: number; z: number; largura: number; altura: number; cor: string }) {
  return (
    <group position-z={z}>
      <Arco fab={fab} nome={nome} x={x - 0.01} y={ADRO + altura / 2 + 0.02} largura={largura} altura={altura} cor={cor} />
    </group>
  );
}

function Oculo({ fab, nome, x, y, z, r }: { fab: Fabrica; nome: string; x: number; y: number; z: number; r: number }) {
  return (
    <group name={nome} position={[x - 0.01, y, z]} rotation-y={-Math.PI / 2}>
      <mesh name={`${nome}_Moldura`} material={fab.cor("#dfb288", 0.86)}>
        <circleGeometry args={[r + 0.13, 20]} />
      </mesh>
      <mesh name={`${nome}_Vidro`} position-z={0.01} material={fab.cor("#2c3136", 0.5)}>
        <circleGeometry args={[r, 20]} />
      </mesh>
    </group>
  );
}

const JANELAS_X = [2.4, 4.6, 6.8, 9.0];

function JanelasNave({ fab }: { fab: Fabrica }) {
  const moldura = useRef<THREE.InstancedMesh>(null);
  const vao = useRef<THREE.InstancedMesh>(null);
  const n = JANELAS_X.length * 2;
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    let k = 0;
    for (const x of JANELAS_X) {
      for (const s of [-1, 1]) {
        o.position.set(x, ADRO + 2.8, s * (NAVE.meia + 0.02));
        o.updateMatrix();
        moldura.current!.setMatrixAt(k, o.matrix);
        o.position.set(x, ADRO + 2.8, s * (NAVE.meia + 0.06));
        o.updateMatrix();
        vao.current!.setMatrixAt(k, o.matrix);
        k++;
      }
    }
    moldura.current!.instanceMatrix.needsUpdate = true;
    vao.current!.instanceMatrix.needsUpdate = true;
    moldura.current!.computeBoundingSphere();
    vao.current!.computeBoundingSphere();
  }, []);
  return (
    <>
      <instancedMesh name="Nave_Janelas_Moldura" ref={moldura} args={[undefined, undefined, n]} material={fab.cor("#dfb288", 0.86)}>
        <boxGeometry args={[1, 2.3, 0.06]} />
      </instancedMesh>
      <instancedMesh name="Nave_Janelas_Vao" ref={vao} args={[undefined, undefined, n]} material={fab.cor("#2c3136", 0.5)}>
        <boxGeometry args={[0.6, 1.8, 0.06]} />
      </instancedMesh>
    </>
  );
}

// ——— Vegetação (Mata Ciliar Suave e Carnaúbas Caiadas na Praça) ———

function Mata({ fab }: { fab: Fabrica }) {
  const copa = useRef<THREE.InstancedMesh>(null);
  const tronco = useRef<THREE.InstancedMesh>(null);
  const geoCopa = useMemo(() => {
    const b = new THREE.IcosahedronGeometry(1, 2);
    const g = mergeVertices(b, 1e-4);
    b.dispose();
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const ond = 1 + 0.09 * Math.sin(v.x * 3.5 + v.y * 2.3) + 0.07 * Math.cos(v.z * 3.8 - v.x * 2.1);
      v.multiplyScalar(ond);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geoCopa.dispose(), [geoCopa]);

  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const cor = new THREE.Color();
    for (let i = 0; i < MATA.length; i++) {
      const a = MATA[i];
      o.position.set(a.x, 1.4 * a.r + 0.6, a.z);
      o.scale.set(a.r, a.r * 0.84, a.r);
      o.rotation.set(0, a.cor * 6, 0);
      o.updateMatrix();
      copa.current!.setMatrixAt(i, o.matrix);
      copa.current!.setColorAt(i, cor.set(a.cor < 0.45 ? "#2e5a29" : a.cor < 0.78 ? "#477537" : "#5b8942"));
      o.position.set(a.x, 0.8, a.z);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      tronco.current!.setMatrixAt(i, o.matrix);
    }
    copa.current!.instanceMatrix.needsUpdate = true;
    if (copa.current!.instanceColor) copa.current!.instanceColor.needsUpdate = true;
    tronco.current!.instanceMatrix.needsUpdate = true;
    copa.current!.computeBoundingSphere();
    tronco.current!.computeBoundingSphere();
  }, []);

  return (
    <>
      <instancedMesh name="Mata_Copas" ref={copa} args={[geoCopa, undefined, MATA.length]} castShadow receiveShadow>
        <meshStandardMaterial name="Mat_Mata_Copas" roughness={0.88} />
      </instancedMesh>
      <instancedMesh name="Mata_Troncos" ref={tronco} args={[undefined, undefined, MATA.length]} castShadow material={fab.cor("#8a684c", 0.82)}>
        <cylinderGeometry args={[0.18, 0.26, 1.6, 6]} />
      </instancedMesh>
    </>
  );
}

const FOLHAS = 14;

function geometriaFolha(comp = 2.45) {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = 6;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = 0.55 * t - 1.42 * t * t;
    const w = t < 0.16 ? 0.06 + t * 1.55 : 0.31 * (1 - t * 0.88) + 0.03;
    const z = comp * t;
    pos.push(-w, y - 0.07, z, 0, y, z, w, y - 0.07, z);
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

function Palmeiras({ fab }: { fab: Fabrica }) {
  const caule = useRef<THREE.InstancedMesh>(null);
  const caiada = useRef<THREE.InstancedMesh>(null);
  const folha = useRef<THREE.InstancedMesh>(null);
  const cocos = useRef<THREE.InstancedMesh>(null);
  const palmeirasCaiadas = useMemo(() => PALMEIRAS.filter((p) => p.caiada), []);

  const mats = useMemo(() => {
    const folhas = Object.assign(new THREE.MeshStandardMaterial({ color: "#65963c", roughness: 0.8, side: THREE.DoubleSide }), { name: "Mat_Folha_Palmeira" });
    return { folhas, geo: geometriaFolha() };
  }, []);

  useEffect(
    () => () => {
      mats.folhas.dispose();
      mats.geo.dispose();
    },
    [mats],
  );

  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const cor = new THREE.Color();
    let idxCaiada = 0;

    for (let i = 0; i < PALMEIRAS.length; i++) {
      const p = PALMEIRAS[i];
      o.position.set(p.x, p.h / 2, p.z);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, p.h, 1);
      o.updateMatrix();
      caule.current!.setMatrixAt(i, o.matrix);

      if (p.caiada) {
        // Base do caule caiada de branco (até ~1,9 m de altura), característica marcante de ref-5.jpg!
        o.position.set(p.x, 0.98, p.z);
        o.scale.set(1, 1.85, 1);
        o.updateMatrix();
        caiada.current!.setMatrixAt(idxCaiada++, o.matrix);
      }

      o.position.set(p.x, p.h - 0.25, p.z);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      cocos.current!.setMatrixAt(i, o.matrix);

      for (let f = 0; f < FOLHAS; f++) {
        const camada = f % 3;
        const ang = p.giro + (f / FOLHAS) * Math.PI * 2 + camada * 0.18;
        const incl = camada === 0 ? -0.52 : camada === 1 ? -0.18 : 0.16;
        o.rotation.set(incl, ang, 0, "YXZ");
        o.position.set(p.x, p.h - 0.1, p.z);
        o.scale.setScalar(camada === 0 ? 0.82 : 0.98);
        o.updateMatrix();
        folha.current!.setMatrixAt(i * FOLHAS + f, o.matrix);
        folha.current!.setColorAt(i * FOLHAS + f, cor.set(f % 3 ? "#ffffff" : "#d9e6c4"));
      }
    }

    caule.current!.instanceMatrix.needsUpdate = true;
    caiada.current!.instanceMatrix.needsUpdate = true;
    folha.current!.instanceMatrix.needsUpdate = true;
    cocos.current!.instanceMatrix.needsUpdate = true;
    if (folha.current!.instanceColor) folha.current!.instanceColor.needsUpdate = true;
    caule.current!.computeBoundingSphere();
    caiada.current!.computeBoundingSphere();
    folha.current!.computeBoundingSphere();
    cocos.current!.computeBoundingSphere();
  }, [palmeirasCaiadas]);

  return (
    <>
      <instancedMesh name="Palmeiras_Estipes" ref={caule} args={[undefined, undefined, PALMEIRAS.length]} castShadow material={fab.cor("#8a684c", 0.82)}>
        <cylinderGeometry args={[0.14, 0.22, 1, 7]} />
      </instancedMesh>
      <instancedMesh name="Palmeiras_Bases_Caiadas" ref={caiada} args={[undefined, undefined, palmeirasCaiadas.length]} castShadow material={fab.cor("#f4f1ea", 0.88)}>
        <cylinderGeometry args={[0.20, 0.245, 1, 8]} />
      </instancedMesh>
      <instancedMesh name="Palmeiras_Cachos" ref={cocos} args={[undefined, undefined, PALMEIRAS.length]} castShadow material={fab.cor("#4a3022", 0.72)}>
        <icosahedronGeometry args={[0.30, 0]} />
      </instancedMesh>
      <instancedMesh name="Palmeiras_Folhas" ref={folha} args={[mats.geo, mats.folhas, PALMEIRAS.length * FOLHAS]} castShadow />
    </>
  );
}
