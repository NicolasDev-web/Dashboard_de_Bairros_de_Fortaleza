import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../../Cena";
import { aleatorio, caixaChanfrada, posicionar } from "../../util/geometria";

const urlPecas = new URL("../pecas/centroEventos.glb", import.meta.url).href;

/** Centro de Eventos do Ceará: dois pavilhões simétricos em chevron, brises de cobre sinuosos, vale técnico e túnel. */
export const ALTURA_ETIQUETA = 10;

/** Coroa de carnaúba/palmeira cearense com 7 folhas arqueadas irradiando do topo */
function criarCoroaCarnauba() {
  const folhas: THREE.BufferGeometry[] = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n;
    const f1 = new THREE.BoxGeometry(0.18, 0.05, 0.72);
    f1.rotateX(0.32);
    f1.translate(0, 0.08, 0.34);
    const f2 = new THREE.BoxGeometry(0.14, 0.04, 0.62);
    f2.rotateX(0.78);
    f2.translate(0, -0.10, 0.88);
    const par = mergeGeometries([f1, f2])!;
    par.rotateY(a);
    folhas.push(par);
    f1.dispose();
    f2.dispose();
  }
  const centro = new THREE.SphereGeometry(0.22, 6, 4);
  folhas.push(centro);
  const coroa = mergeGeometries(folhas)!;
  folhas.forEach((g) => g.dispose());
  coroa.computeVertexNormals();
  return coroa;
}

/** Carro em miniatura: carroceria + cabine chanfradas fundidas numa única geometria leve */
function criarGeometriaCarro() {
  const base = caixaChanfrada(0.76, 0.24, 1.52, 0.05);
  const cabine = caixaChanfrada(0.64, 0.20, 0.78, 0.05);
  cabine.translate(0, 0.20, -0.06);
  const carro = mergeGeometries([base, cabine])!;
  base.dispose();
  cabine.dispose();
  carro.computeVertexNormals();
  return carro;
}

/** Poste duplo de estacionamento e avenida */
function criarGeometriaPoste() {
  const haste = new THREE.CylinderGeometry(0.035, 0.05, 2.2, 6);
  haste.translate(0, 1.1, 0);
  const braco = new THREE.BoxGeometry(0.68, 0.045, 0.08);
  braco.translate(0, 2.18, 0);
  const poste = mergeGeometries([haste, braco])!;
  haste.dispose();
  braco.dispose();
  poste.computeVertexNormals();
  return poste;
}

/** Textura do letreiro/totem verde institucional nos acessos do Centro de Eventos (128×256 px) */
function texturaTotemAcesso() {
  const cv = document.createElement("canvas");
  cv.width = 64;
  cv.height = 128;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#2b7a4b";
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = "#e9a93a";
  g.fillRect(8, 12, 48, 8);
  g.fillStyle = "#f4f6f2";
  g.fillRect(10, 28, 44, 5);
  g.fillRect(14, 38, 36, 4);
  g.fillStyle = "#1d5835";
  g.fillRect(0, 102, 64, 26);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function CentroEventos({ fab }: { fab: Fabrica }) {
  const gltf = useLoader(GLTFLoader, urlPecas);

  const pecas = useMemo(() => {
    const clone = gltf.scene.clone(true);
    let idx = 1;
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        if (!m.name) m.name = m.parent?.name ? `${m.parent.name}_Malha_${idx++}` : `CentroEventos_Malha_${idx++}`;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat, k) => {
          if (mat && !mat.name) mat.name = `Mat_CentroEventos_${k + 1}`;
        });
      }
    });
    return clone;
  }, [gltf]);

  const geo = useMemo(
    () => ({
      troncoCarnauba: new THREE.CylinderGeometry(0.06, 0.09, 2.35, 6).translate(0, 1.175, 0),
      coroaCarnauba: criarCoroaCarnauba(),
      troncoArvore: new THREE.CylinderGeometry(0.09, 0.13, 0.9, 6).translate(0, 0.45, 0),
      copaArvore: new THREE.IcosahedronGeometry(0.88, 1).scale(1, 0.78, 1),
      carro: criarGeometriaCarro(),
      poste: criarGeometriaPoste(),
      totem: caixaChanfrada(0.28, 1.05, 0.12, 0.02),
    }),
    [],
  );

  const matTotem = useMemo(() => {
    const tex = texturaTotemAcesso();
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.05 });
    m.name = "Mat_Totem_Verde_CEC";
    return m;
  }, []);

  const matPoste = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#b8c0c8", roughness: 0.42, metalness: 0.34 });
    m.name = "Mat_Postes_Metalicos";
    return m;
  }, []);

  const matCarro = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.32, metalness: 0.22 });
    m.name = "Mat_Carros_Pintura";
    return m;
  }, []);

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      matTotem.map?.dispose();
      matTotem.dispose();
      matPoste.dispose();
      matCarro.dispose();
    },
    [geo, matTotem, matPoste, matCarro],
  );

  // Listas determinísticas de paisagismo, iluminação, sinalização e veículos
  const dados = useMemo(() => {
    const rnd = aleatorio(2012);

    // 1. Dupla alameda de carnaúbas no eixo diagonal Oeste + junto aos acessos Leste
    const carnaubas: [number, number, number, number, number][] = [];
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const x = -23.6 + t * 9.4;
      const zCentro = 2.15 - t * 2.85;
      carnaubas.push([x, 0.47, zCentro + 0.88, 0.92 + (i % 3) * 0.08, i * 0.9]);
      carnaubas.push([x - 0.15, 0.47, zCentro - 0.88, 0.95 + ((i + 1) % 3) * 0.07, i * 1.3 + 0.5]);
    }
    // Carnaúbas nos jardins de acesso Leste e na rotatória Sudeste
    for (const [x, z, e] of [
      [18.8, 2.2, 1.0], [18.9, -1.2, 0.95], [24.4, 12.6, 1.12], [23.7, 13.1, 0.96], [25.0, 12.1, 1.02],
    ] as const) {
      carnaubas.push([x, 0.46, z, e, rnd() * Math.PI * 2]);
    }

    // 2. Árvores frondosas ao longo da Av. Washington Soares, Rua Des. Manuel Sales e borda leste (Parque do Cocó)
    const arvores: [number, number, number, number, number][] = [];
    const candidatosArvores: [number, number, number][] = [
      // Av. Washington Soares e canteiros Oeste
      [-26.2, -14.5, 1.05], [-26.3, -10.5, 0.95], [-26.3, -6.8, 1.12],
      [-26.0, 13.2, 1.10], [-25.6, 16.5, 0.95], [-29.8, -11.5, 0.92],
      [-30.1, -6.5, 1.04], [-29.9, 11.8, 0.98],
      // Canteiro Sul
      [-19.5, 22.8, 1.08], [-12.5, 24.4, 1.15], [-4.5, 24.8, 0.96],
      [4.5, 24.6, 1.12], [13.0, 23.8, 1.02], [19.8, 21.6, 0.95],
      // Borda Nordeste / Leste (transição para a mata do Parque do Cocó)
      [25.6, -15.5, 1.22], [27.4, -11.2, 1.15], [28.6, -6.5, 1.28],
      [29.2, -1.8, 1.18], [28.8, 3.2, 1.24], [28.2, 7.6, 1.08],
      [20.5, -20.8, 1.10], [12.5, -24.2, 1.16], [3.5, -25.0, 1.05],
      [-6.5, -24.5, 1.02], [-15.5, -22.5, 1.08],
    ];
    for (const [x, z, esc] of candidatosArvores) {
      if (Math.hypot(x, z) <= 31.4) {
        arvores.push([x, 0.42, z, esc, rnd() * Math.PI * 2]);
      }
    }

    // 3. Postes duplos de iluminação nos canteiros do estacionamento Oeste, Leste e avenidas
    const postes: [number, number, number, number, number][] = [];
    for (const z of [-12.6, -10.0, -7.2, -4.4, 5.8, 8.4, 11.0, 13.6]) {
      postes.push([-21.3, 0.46, z, 1, 0]);
      postes.push([-17.8, 0.46, z, 1, 0]);
    }
    for (const z of [-13.0, -9.2, -5.2, 2.5, 6.5]) {
      postes.push([20.8, 0.46, z, 1, 0]);
    }
    for (const z of [-12.0, -4.0, 4.0, 12.0]) {
      postes.push([-26.3, 0.43, z, 1.05, Math.PI / 2]);
    }

    // 4. Totens verdes institucionais nos acessos recuados (fiéis à foto aérea!)
    const totens: [number, number, number, number, number][] = [
      [-14.3, 0.98, -3.1, 1, Math.PI / 2],
      [-13.6, 0.98, -0.5, 1, Math.PI / 2],
      [-13.5, 0.98, 2.1, 1, Math.PI / 2],
      [-11.3, 0.98, 14.8, 1, Math.PI / 2],
      [19.1, 0.98, 3.1, 1, -Math.PI / 2],
      [18.4, 0.98, -1.6, 1, -Math.PI / 2],
    ];

    // 5. Carros estacionados em grupos próximos às entradas + tráfego na Av. Washington Soares e rampa do túnel
    const carros: [number, number, number, number, number][] = [
      // Baias do estacionamento Oeste perto do eixo central (como na foto!)
      [-18.2, 0.45, 4.8, 1, 0.05], [-19.1, 0.45, 4.8, 1, 0.05], [-20.0, 0.45, 4.8, 1, 0.05], [-20.9, 0.45, 4.8, 1, 0.05],
      [-18.5, 0.45, 7.3, 1, 0.05], [-19.4, 0.45, 7.3, 1, 0.05], [-20.3, 0.45, 7.3, 1, 0.05],
      [-18.4, 0.45, -3.3, 1, 0.05], [-19.3, 0.45, -3.3, 1, 0.05], [-20.2, 0.45, -3.3, 1, 0.05],
      [-18.8, 0.45, -6.0, 1, 0.05], [-19.7, 0.45, -6.0, 1, 0.05],
      // Av. Washington Soares e descida do Túnel Deputado Edson Queiroz Filho
      [-25.2, 0.46, -8.5, 1, 0.03], [-25.3, 0.46, 3.2, 1, 0.03], [-25.1, 0.46, 11.4, 1, -0.05],
      [-28.1, 0.34, -1.2, 1, 0.0],  // carro descendo a rampa aberta do túnel!
      [-11.5, 0.46, 22.8, 1, Math.PI / 2 - 0.08], [4.2, 0.46, 22.7, 1, Math.PI / 2 + 0.06],
      // Estacionamento Leste
      [19.8, 0.45, 1.4, 1, -0.08], [20.7, 0.45, 1.4, 1, -0.08], [20.2, 0.45, -3.8, 1, -0.08],
    ];

    return { carnaubas, arvores, postes, totens, carros };
  }, []);

  const refTrCarnauba = useRef<THREE.InstancedMesh>(null);
  const refCoCarnauba = useRef<THREE.InstancedMesh>(null);
  const refTrArvore = useRef<THREE.InstancedMesh>(null);
  const refCoArvore = useRef<THREE.InstancedMesh>(null);
  const refPostes = useRef<THREE.InstancedMesh>(null);
  const refTotens = useRef<THREE.InstancedMesh>(null);
  const refCarros = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const tonsPalma = ["#4d7c32", "#3f6d29", "#5c8c3d"];
    const tonsCopa = ["#3c6e2f", "#4b7d38", "#2f5d27", "#588b42"];
    const tonsCarro = ["#eef0f2", "#262b33", "#aeb5bc", "#8e2d28", "#2c4869", "#d8d1c3"];

    posicionar(refTrCarnauba.current!, dados.carnaubas);
    posicionar(
      refCoCarnauba.current!,
      dados.carnaubas.map(([x, y, z, e, g]) => [x, y + 2.32 * e, z, e, g]),
      tonsPalma,
    );

    posicionar(refTrArvore.current!, dados.arvores);
    posicionar(
      refCoArvore.current!,
      dados.arvores.map(([x, y, z, e, g]) => [x, y + 1.02 * e, z, e, g]),
      tonsCopa,
    );

    posicionar(refPostes.current!, dados.postes);
    posicionar(refTotens.current!, dados.totens);
    posicionar(refCarros.current!, dados.carros, tonsCarro);
  }, [dados]);

  return (
    <group name="Centro_de_Eventos_do_Ceara">
      <primitive object={pecas} />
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
      <instancedMesh
        name="Paisagismo_Arvores_Troncos"
        ref={refTrArvore}
        args={[geo.troncoArvore, fab.cor("#68523e", 0.92), dados.arvores.length]}
        castShadow
      />
      <instancedMesh
        name="Paisagismo_Arvores_Copas"
        ref={refCoArvore}
        args={[geo.copaArvore, fab.cor("#ffffff", 0.88), dados.arvores.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Estacionamento_Postes_Luz"
        ref={refPostes}
        args={[geo.poste, matPoste, dados.postes.length]}
        castShadow
      />
      <instancedMesh
        name="Acessos_Totens_Sinalizacao"
        ref={refTotens}
        args={[geo.totem, matTotem, dados.totens.length]}
        castShadow
      />
      <instancedMesh
        name="Estacionamento_Veiculos"
        ref={refCarros}
        args={[geo.carro, matCarro, dados.carros.length]}
        castShadow
        receiveShadow
      />
    </group>
  );
}
