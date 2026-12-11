import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../../Cena";
import { aleatorio, caixaChanfrada, posicionar } from "../../util/geometria";

const urlPecas = new URL("../pecas/mosteiroSaoBento.glb", import.meta.url).href;

/**
 * Mosteiro de São Bento de Fortaleza (Paupina / São Bento; -3.8510433, -38.480721).
 * Fundado em 1993 por Dom Beda Pereira de Holanda (OSB). Arquitetura monástica serena em reboco
 * creme-manteiga (#f0e6c8) com pilastras e frisos cinza-taupe (#8d8a80), torre sineira com cobogós
 * vazados, óculos circulares e cobertura piramidal com cruz, pórtico em arcos plenos, longas varandas
 * colunadas com balaustradas clássicas, claustro arborizado, catavento metálico e Via Dom Beda.
 */
export const ALTURA_ETIQUETA = 23.8;

const RUMO = (-2 * Math.PI) / 180;
const CA = Math.cos(RUMO), SA = Math.sin(RUMO);
const Z_PLATO = 1.05;

/** Converte coordenadas locais do mosteiro (x Leste, y Norte-Blender, z altura) para Three.js (x, y, z) */
function localParaMundo(lx: number, ly: number, h: number): [number, number, number] {
  const wx = lx * CA - ly * SA;
  const wy = lx * SA + ly * CA;
  return [wx, h, -wy];
}

/** Copa orgânica de árvore tropical da colina do São Bento */
function criarCopaTropical() {
  const c1 = new THREE.IcosahedronGeometry(1.75, 1).scale(1.12, 0.74, 1.05);
  const c2 = new THREE.IcosahedronGeometry(1.25, 1).scale(1.04, 0.80, 0.96);
  c2.translate(0.55, 0.62, 0.30);
  const g = mergeGeometries([c1, c2])!;
  c1.dispose();
  c2.dispose();
  g.computeVertexNormals();
  return g;
}

/** Coroa de palmeira tropical com 7 folhas arqueadas (ref-1.jpg junto à Ala Norte e ao catavento) */
function criarCoroaPalmeira() {
  const folhas: THREE.BufferGeometry[] = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n;
    const f1 = new THREE.BoxGeometry(0.22, 0.06, 0.95);
    f1.rotateX(0.30);
    f1.translate(0, 0.12, 0.45);
    const f2 = new THREE.BoxGeometry(0.16, 0.05, 0.85);
    f2.rotateX(0.76);
    f2.translate(0, -0.14, 1.15);
    const par = mergeGeometries([f1, f2])!;
    par.rotateY(a);
    folhas.push(par);
    f1.dispose();
    f2.dispose();
  }
  const centro = new THREE.SphereGeometry(0.26, 6, 4);
  folhas.push(centro);
  const coroa = mergeGeometries(folhas)!;
  folhas.forEach((g) => g.dispose());
  coroa.computeVertexNormals();
  return coroa;
}

/** Cacho delicado de flores de bougainvillea (ref-1.jpg) */
function criarMoitaFloral() {
  const b1 = new THREE.IcosahedronGeometry(0.42, 1).scale(1.20, 0.78, 1.05);
  const b2 = new THREE.IcosahedronGeometry(0.32, 1).scale(1.0, 0.85, 1.15);
  b2.translate(0.28, 0.22, -0.18);
  const b3 = new THREE.IcosahedronGeometry(0.28, 1).scale(1.1, 0.80, 1.0);
  b3.translate(-0.24, 0.16, 0.22);
  const g = mergeGeometries([b1, b2, b3])!;
  b1.dispose();
  b2.dispose();
  b3.dispose();
  g.computeVertexNormals();
  return g;
}

/** Carro utilitário compacto chanfrado (ref-1.jpg: 2 carros escuros no pátio de terra) */
function criarGeometriaCarro() {
  const base = caixaChanfrada(1.25, 0.42, 2.55, 0.08);
  const cabine = caixaChanfrada(1.08, 0.38, 1.42, 0.08);
  cabine.translate(0, 0.36, -0.12);
  const g = mergeGeometries([base, cabine])!;
  base.dispose();
  cabine.dispose();
  g.computeVertexNormals();
  return g;
}

/** Poste baixo de jardim / Via Dom Beda */
function criarGeometriaPoste() {
  const haste = new THREE.CylinderGeometry(0.05, 0.075, 2.9, 6);
  haste.translate(0, 1.45, 0);
  const globo = new THREE.SphereGeometry(0.20, 7, 5);
  globo.translate(0, 2.98, 0);
  const g = mergeGeometries([haste, globo])!;
  haste.dispose();
  globo.dispose();
  g.computeVertexNormals();
  return g;
}

/** Altura aproximada do terreno da colina em função do raio radial */
function alturaColina(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r <= 22.8) return Z_PLATO;
  if (r <= 27.4) return Z_PLATO - ((r - 22.8) / 4.6) * (Z_PLATO - 0.78);
  return Math.max(0.42, 0.78 - ((r - 27.4) / 5.4) * (0.78 - 0.42));
}

export function MosteiroSaoBento({ fab }: { fab: Fabrica }) {
  const gltf = useLoader(GLTFLoader, urlPecas);

  const pecas = useMemo(() => {
    const clone = gltf.scene.clone(true);
    let idx = 1;
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        if (!m.name) m.name = `MosteiroSaoBento_Peca_${idx++}`;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat, k) => {
          if (mat && !mat.name) mat.name = `Mat_Mosteiro_${k + 1}`;
        });
      }
    });
    return clone;
  }, [gltf]);

  const geo = useMemo(
    () => ({
      troncoArvore: new THREE.CylinderGeometry(0.14, 0.22, 2.2, 6).translate(0, 1.1, 0),
      copaArvore: criarCopaTropical(),
      troncoPalma: new THREE.CylinderGeometry(0.11, 0.17, 3.6, 6).translate(0, 1.8, 0),
      coroaPalma: criarCoroaPalmeira(),
      bougainvillea: criarMoitaFloral(),
      vasoPlanta: new THREE.CylinderGeometry(0.32, 0.22, 0.62, 7).translate(0, 0.31, 0),
      folhaVaso: new THREE.ConeGeometry(0.55, 1.15, 7).translate(0, 1.05, 0),
      carro: criarGeometriaCarro(),
      poste: criarGeometriaPoste(),
    }),
    [],
  );

  const matCarro = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.30, metalness: 0.24 });
    m.name = "Mat_Carros_Visitantes";
    return m;
  }, []);

  const matPoste = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#4c5156", roughness: 0.46, metalness: 0.28 });
    m.name = "Mat_Postes_Via_Dom_Beda";
    return m;
  }, []);

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      matCarro.dispose();
      matPoste.dispose();
    },
    [geo, matCarro, matPoste],
  );

  const dados = useMemo(() => {
    const rnd = aleatorio(1993);

    // 1. Mata e árvores tropicais verdejantes envolvendo a colina do Mosteiro (Oeste, Norte, Sul e encostas)
    const candArv: [number, number, number][] = [
      // Encosta e jardim Oeste (atrás do claustro)
      [-21.2, -16.2, 1.18], [-24.8, -10.5, 1.24], [-22.4, -3.5, 1.15],
      [-25.5, 4.2, 1.26], [-21.5, 10.8, 1.14], [-23.2, 17.5, 1.20],
      // Encosta Norte (atrás da Ala Norte e próximo ao monólito)
      [-15.8, 23.4, 1.22], [-8.5, 24.8, 1.15], [-0.5, 25.2, 1.24],
      [6.8, 24.4, 1.16], [14.5, 22.8, 1.12],
      // Encosta Sul (flanqueando a longa varanda Sul e a chegada da Via Dom Beda)
      [-15.5, -22.2, 1.16], [-8.2, -24.5, 1.24], [-0.4, -25.2, 1.18],
      [7.8, -23.5, 1.20], [12.4, -19.2, 1.08],
      // Borda Nordeste e Sudeste (abrindo o cone visual em frente à fachada Leste!)
      [21.5, 19.2, 1.14], [25.2, 13.8, 1.12], [24.8, -14.8, 1.08], [22.8, -20.4, 1.05],
      // 4 árvores menores ornamentais nos 4 cantos do jardim interno do claustro!
      [-9.2, -9.2, 0.56], [-1.2, -9.2, 0.54], [-9.2, -4.6, 0.54], [-1.2, -4.6, 0.56],
    ];
    const arvores: [number, number, number, number, number][] = [];
    for (const [lx, ly, esc] of candArv) {
      const [wx, , wz] = localParaMundo(lx, ly, 0);
      if (Math.hypot(wx, wz) <= 30.8) {
        const ySolo = alturaColina(wx, wz) - 0.05;
        arvores.push([wx, ySolo, wz, esc, rnd() * Math.PI * 2]);
      }
    }

    // 2. Palmeiras tropicais (junto à lateral direita da Ala Norte como em ref-1.jpg, atrás da ala Sul e perto da via)
    const palmas: [number, number, number, number, number][] = [];
    for (const [lx, ly, esc] of [
      [8.2, 19.2, 0.92],   // palmeira à direita da Ala Norte (visível em ref-1.jpg!)
      [-0.5, -17.8, 1.05], // atrás da varanda Sul
      [13.4, -14.6, 1.02], // junto à chegada da Via Dom Beda
      [21.6, 15.8, 1.04],
      [-18.8, 15.6, 1.04],
    ] as const) {
      const [wx, , wz] = localParaMundo(lx, ly, 0);
      palmas.push([wx, alturaColina(wx, wz) - 0.04, wz, esc, rnd() * Math.PI * 2]);
    }

    // 3. Bougainvilleas rosa-magenta vivo junto à mureta balaustrada esquerda (ref-1.jpg!)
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

    // 4. Vasos com dracenas/palmeirinhas flanqueando o pórtico, mureta esquerda e varanda superior direita (ref-1.jpg!)
    const vasos: [number, number, number, number, number][] = [];
    for (const [lx, ly, hOff] of [
      [9.35, 3.05, 0.04], [9.35, 6.95, 0.04], [8.15, 17.8, 0.04],
      [7.85, -1.6, 0.04], [7.85, -4.8, 0.04],
      [6.55, 9.2, 3.55], [6.55, 14.8, 3.55], // folhagens verdes em vasos na varanda superior direita (ref-1.jpg!)
    ] as const) {
      const [wx, , wz] = localParaMundo(lx, ly, 0);
      vasos.push([wx, Z_PLATO + hOff, wz, 0.95, rnd() * Math.PI * 2]);
    }

    // 5. Dois carros escuros estacionados no pátio de terra frontal (homenagem direta a ref-1.jpg!)
    const carros: [number, number, number, number, number][] = [];
    for (const [lx, ly, giro] of [
      [11.4, 9.2, 0.18],                 // SUV preto em frente à varanda direita (ref-1.jpg!)
      [13.8, 17.4, -Math.PI / 2 + 0.12], // hatch preto à direita da Ala Norte (ref-1.jpg!)
    ] as const) {
      const [wx, , wz] = localParaMundo(lx, ly, 0);
      carros.push([wx, Z_PLATO + 0.24, wz, 1.0, giro]);
    }

    // 6. Postes discretos ao longo da borda da Via Dom Beda (fora do eixo de manobra!)
    const postes: [number, number, number, number, number][] = [];
    for (const [lx, ly] of [
      [15.8, -22.5], [16.8, -14.8], [16.2, -7.2], [18.8, 8.8], [16.5, 17.5],
    ] as const) {
      const [wx, , wz] = localParaMundo(lx, ly, 0);
      postes.push([wx, alturaColina(wx, wz) - 0.02, wz, 1.0, 0]);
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
  const refCarros = useRef<THREE.InstancedMesh>(null);
  const refPostes = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const tonsCopa = ["#3f7230", "#4f833b", "#326227", "#5c9145"];
    const tonsPalma = ["#4d7d34", "#3e6e29", "#5c8c3f"];
    const tonsBoug = ["#c92c63", "#db3e76", "#b22254"];
    const tonsCarro = ["#23272e", "#2d323a"];

    posicionar(refTrArv.current!, dados.arvores);
    posicionar(
      refCoArv.current!,
      dados.arvores.map(([x, y, z, e, g]) => [x, y + 2.55 * e, z, e, g]),
      tonsCopa,
    );
    posicionar(refTrPal.current!, dados.palmas);
    posicionar(
      refCoPal.current!,
      dados.palmas.map(([x, y, z, e, g]) => [x, y + 3.55 * e, z, e, g]),
      tonsPalma,
    );
    posicionar(refBoug.current!, dados.bougs, tonsBoug);
    posicionar(refVaso.current!, dados.vasos);
    posicionar(refFolhaVaso.current!, dados.vasos);
    posicionar(refCarros.current!, dados.carros, tonsCarro);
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
        name="Patio_Carros_Visitantes"
        ref={refCarros}
        args={[geo.carro, matCarro, dados.carros.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Via_Dom_Beda_Postes"
        ref={refPostes}
        args={[geo.poste, matPoste, dados.postes.length]}
        castShadow
      />
    </group>
  );
}
