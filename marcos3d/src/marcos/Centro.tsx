import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../Cena";
import { aleatorio, caixaChanfrada, posicionar } from "../util/geometria";

const urlPecas = new URL("./pecas/centro.glb", import.meta.url).href;

/** Orientação real da malha viária do Centro Histórico de Fortaleza (~18° NNE / 108° ESE) */
const GIRO_MALHA = -THREE.MathUtils.degToRad(18);

/** Coroa de palmeira imperial com 8 folhas arqueadas em duas seções */
function criarCoroaPalmeiraImperial() {
  const partes: THREE.BufferGeometry[] = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n;
    const f1 = new THREE.BoxGeometry(0.20, 0.05, 0.85);
    f1.rotateX(0.28);
    f1.translate(0, 0.10, 0.40);
    const f2 = new THREE.BoxGeometry(0.15, 0.04, 0.72);
    f2.rotateX(0.76);
    f2.translate(0, -0.10, 1.02);
    const folha = mergeGeometries([f1, f2])!;
    folha.rotateY(a);
    partes.push(folha);
    f1.dispose();
    f2.dispose();
  }
  const nucleo = new THREE.SphereGeometry(0.24, 6, 4);
  partes.push(nucleo);
  const coroa = mergeGeometries(partes)!;
  partes.forEach((g) => g.dispose());
  coroa.computeVertexNormals();
  return coroa;
}

/** Carro urbano em miniatura (carroceria + cabine fundidas) */
function criarCarroUrbano() {
  const b = caixaChanfrada(0.76, 0.24, 1.48, 0.05);
  const c = caixaChanfrada(0.64, 0.20, 0.76, 0.05);
  c.translate(0, 0.20, -0.05);
  const m = mergeGeometries([b, c])!;
  b.dispose();
  c.dispose();
  m.computeVertexNormals();
  return m;
}

/** Faixa curva acompanhando exatamente a elipse da fachada branca superior do Mercado Central */
function criarFaixaCurvaMercado() {
  const mcX = -2.6, mcY = 19.2, ang = THREE.MathUtils.degToRad(-20);
  const cm = Math.cos(ang), sm = Math.sin(ang);
  const rx = 8.62, ry = 4.62;
  const seg = 14;
  const y0 = 5.76, y1 = 6.32;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const f = i / seg;
    // De -114° a -66° (face sul voltada para a esplanada, sentido externo)
    const a = THREE.MathUtils.degToRad(-114 + f * 48);
    const u = rx * Math.cos(a), v = ry * Math.sin(a);
    const xb = mcX + u * cm - v * sm;
    const yb = mcY + u * sm + v * cm;
    // Normal externa da elipse rotacionada -> Three.js (nx, 0, -ny)
    const nu = Math.cos(a) / rx, nv = Math.sin(a) / ry;
    const nxb = nu * cm - nv * sm, nyb = nu * sm + nv * cm;
    const nl = Math.hypot(nxb, nyb) || 1;
    pos.push(xb, y0, -yb, xb, y1, -yb);
    nor.push(nxb / nl, 0, -nyb / nl, nxb / nl, 0, -nyb / nl);
    uv.push(f, 0, f, 1);
    if (i < seg) {
      const b = i * 2;
      idx.push(b, b + 2, b + 3, b, b + 3, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Luminária histórica de globo da Praça do Ferreira */
function criarLuminariaGlobo() {
  const haste = new THREE.CylinderGeometry(0.04, 0.06, 1.75, 6);
  haste.translate(0, 0.875, 0);
  const globo = new THREE.SphereGeometry(0.14, 8, 6);
  globo.translate(0, 1.84, 0);
  const m = mergeGeometries([haste, globo])!;
  haste.dispose();
  globo.dispose();
  m.computeVertexNormals();
  return m;
}

/** 1. Textura do piso quadriculado diagonal em pedra portuguesa da Praça do Ferreira (128×128 px) */
function texturaPisoPraca() {
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 128;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#e8e2d4";
  g.fillRect(0, 0, 128, 128);
  const rnd = aleatorio(42);
  for (let i = 0; i < 120; i++) {
    g.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.06)";
    g.fillRect(rnd() * 128, rnd() * 128, 3, 3);
  }
  g.strokeStyle = "#76736c";
  g.lineWidth = 5;
  for (let i = -128; i <= 256; i += 32) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 128, 128);
    g.stroke();
    g.beginPath();
    g.moveTo(i, 128);
    g.lineTo(i + 128, 0);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3.2, 6.0);
  t.anisotropy = 4;
  return t;
}

/** 2. Textura do letreiro cursivo e marquise do Cineteatro São Luiz (256×64 px) */
function texturaLetreiroSaoLuiz() {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 64;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#f5f4ee";
  g.fillRect(0, 0, 256, 64);
  g.strokeStyle = "#d6d3c9";
  g.lineWidth = 1;
  for (let x = 0; x <= 256; x += 16) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 64);
    g.stroke();
  }
  g.fillStyle = "#b02328";
  g.font = "italic 700 34px Georgia, serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("São Luiz", 128, 24);
  g.font = "700 11px sans-serif";
  g.fillText("CINETEATRO SÃO LUIZ", 128, 50);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 3. Textura do letreiro frontal do Mercado Central sobre pastilha branca (256×64 px) */
function texturaLetreiroMercado() {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 64;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#f1f3f6";
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = "#2b3646";
  g.font = "700 24px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("MERCADO CENTRAL", 128, 33);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 4. Textura do mostrador art déco da Coluna da Hora (64×64 px) */
function texturaRelogio() {
  const cv = document.createElement("canvas");
  cv.width = 64;
  cv.height = 64;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#faf8f0";
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = "#3a231b";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(32, 32, 28, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 2.5;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    g.beginPath();
    g.moveTo(32 + Math.cos(a) * 21, 32 + Math.sin(a) * 21);
    g.lineTo(32 + Math.cos(a) * 26, 32 + Math.sin(a) * 26);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(32, 32);
  g.lineTo(21, 23);
  g.moveTo(32, 32);
  g.lineTo(45, 21);
  g.stroke();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function Centro({ fab }: { fab: Fabrica }) {
  const gltf = useLoader(GLTFLoader, urlPecas);

  const pecas = useMemo(() => {
    const clone = gltf.scene.clone(true);
    let idx = 1;
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        if (!m.name) m.name = `Centro_Malha_${idx++}`;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat, k) => {
          if (mat && !mat.name) mat.name = `Mat_Centro_${k + 1}`;
        });
      }
    });
    return clone;
  }, [gltf]);

  const mats = useMemo(() => {
    const criar = (nome: string, p: THREE.MeshStandardMaterialParameters) =>
      Object.assign(new THREE.MeshStandardMaterial(p), { name: nome });
    return {
      pisoPraca: criar("Mat_Praca_Pedra_Portuguesa", { map: texturaPisoPraca(), roughness: 0.92 }),
      letreiroCine: criar("Mat_Cine_Letreiro", { map: texturaLetreiroSaoLuiz(), roughness: 0.55 }),
      letreiroMercado: criar("Mat_Mercado_Letreiro", { map: texturaLetreiroMercado(), roughness: 0.65 }),
      relogio: criar("Mat_Coluna_Mostrador", { map: texturaRelogio(), roughness: 0.45 }),
    };
  }, []);

  const geo = useMemo(
    () => ({
      troncoPalma: new THREE.CylinderGeometry(0.08, 0.13, 3.85, 7).translate(0, 1.925, 0),
      coroaPalma: criarCoroaPalmeiraImperial(),
      troncoArvore: new THREE.CylinderGeometry(0.11, 0.16, 1.25, 6).translate(0, 0.625, 0),
      copaArvore: new THREE.IcosahedronGeometry(1.05, 1).scale(1, 0.78, 1),
      banco: caixaChanfrada(1.45, 0.36, 0.46, 0.05),
      luminaria: criarLuminariaGlobo(),
      carro: criarCarroUrbano(),
      faixaViaria: new THREE.BoxGeometry(0.13, 0.015, 1.1),
      faixaMercado: criarFaixaCurvaMercado(),
    }),
    [],
  );

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
    },
    [geo, mats],
  );

  const dados = useMemo(() => {
    const rnd = aleatorio(1978);

    // Coordenadas Three.js no grupo rotacionado: x = x_bl, y = z_bl, z = -y_bl
    // Praça do Ferreira: centro (-9.4, +9.2), Coluna da Hora: (-9.0, +7.8), Cine São Luiz: (-16.7, +9.6)
    const palmeiras: [number, number, number, number, number][] = [
      [-12.8, 0.38, 3.2, 1.05, 0.4],
      [-6.0, 0.38, 3.2, 1.02, 1.7],
      [-12.8, 0.38, 15.2, 1.00, 2.5],
      [-6.0, 0.38, 15.2, 1.06, 0.9],
      // Palmeiras junto ao adro da Catedral e esplanada do Mercado Central
      [0.6, 0.34, -5.8, 0.96, 1.2],
      [0.6, 0.34, 4.4, 0.98, 2.8],
      [-10.8, 0.34, -14.2, 0.95, 0.6],
      [3.8, 0.34, -15.8, 0.96, 2.1],
    ];

    const arvores: [number, number, number, number, number][] = [
      // Árvores frondosas da Praça do Ferreira (deixando aberto o corredor visual da Coluna da Hora e São Luiz!)
      [-12.4, 0.38, 6.2, 1.08, 0.3],
      [-5.8, 0.38, 5.8, 1.14, 1.9],
      [-12.4, 0.38, 12.2, 1.04, 2.7],
      [-5.8, 0.38, 11.8, 1.18, 0.8],
      [-9.2, 0.38, 16.0, 1.12, 1.5],
      // Jardins da Catedral (como em ref-3.jpg!)
      [5.2, 0.34, 6.8, 0.95, 2.2],
      [12.8, 0.34, 6.6, 1.02, 0.7],
      [16.8, 0.34, 4.6, 0.96, 1.8],
      [16.6, 0.34, -6.2, 0.98, 2.9],
      // Calçada arborizada diante do Mercado Central (ref-wiki-Mercado_Central_de_Fortaleza.jpg!)
      [-7.8, 0.34, -14.2, 0.94, 0.5],
      [2.6, 0.34, -15.6, 0.96, 1.4],
      [8.2, 0.34, -18.0, 0.98, 2.4],
      // Boulevard arborizado nos canteiros perimetrais do disco (r ~ 30.8 m)
      [-28.5, 0.38, -11.8, 1.02, 0.6],
      [-28.5, 0.38, 11.8, 1.06, 1.8],
      [-11.8, 0.38, 28.5, 1.00, 2.5],
      [11.8, 0.38, 28.5, 1.04, 0.9],
      [28.5, 0.38, 11.8, 1.08, 1.4],
      [28.5, 0.38, -11.8, 1.02, 2.7],
      [11.8, 0.38, -28.5, 1.05, 0.3],
      [-11.8, 0.38, -28.5, 0.98, 2.1],
    ];

    const bancos: [number, number, number, number, number][] = [
      [-10.8, 0.38, 5.4, 1, 0],
      [-7.2, 0.38, 5.4, 1, 0],
      [-10.8, 0.38, 10.4, 1, 0],
      [-7.2, 0.38, 10.4, 1, 0],
      [-11.3, 0.38, 7.8, 1, Math.PI / 2],
      [-6.7, 0.38, 7.8, 1, Math.PI / 2],
    ];

    const luminarias: [number, number, number, number, number][] = [
      [-11.6, 0.38, 4.4, 1, 0],
      [-6.4, 0.38, 4.4, 1, 0],
      [-11.6, 0.38, 11.4, 1, 0],
      [-6.4, 0.38, 11.4, 1, 0],
      [-13.4, 0.36, 8.2, 1, 0],
      [-13.4, 0.36, 11.0, 1, 0],
      [0.2, 0.36, -2.6, 1, 0],
      [0.2, 0.36, 1.0, 1, 0],
    ];

    const carros: [number, number, number, number, number][] = [
      [-2.8, 0.24, 6.2, 1, 0.0],
      [-2.8, 0.24, 12.5, 1, 0.0],
      [8.6, 0.24, 10.2, 1, Math.PI / 2],
      [-14.5, 0.24, -4.2, 1, Math.PI / 2],
      [-5.2, 0.24, -11.4, 1, Math.PI / 2 + 0.3],
      [1.8, 0.24, -13.0, 1, Math.PI / 2 + 0.3],
      [20.2, 0.24, -6.0, 1, 0.0],
    ];

    const faixas: [number, number, number, number, number][] = [];
    for (let z = -22; z <= 24; z += 2.8) {
      if (Math.hypot(-3.0, z) < 28 && (z < -10.5 || z > 2.5)) {
        faixas.push([-3.0, 0.245, z, 1, 0]);
      }
    }
    for (let x = -22; x <= 22; x += 2.8) {
      if (Math.hypot(x, 9.8) < 28 && (x < -19.8 || x > -1.5) && (x < 0.0 || x > 18.0)) {
        faixas.push([x, 0.245, 9.8, 1, Math.PI / 2]);
      }
    }

    // leve variação determinística de rotação nas árvores
    arvores.forEach((a) => {
      a[4] += rnd() * 0.5;
    });

    return { palmeiras, arvores, bancos, luminarias, carros, faixas };
  }, []);

  const refTrPalma = useRef<THREE.InstancedMesh>(null);
  const refCoPalma = useRef<THREE.InstancedMesh>(null);
  const refTrArvore = useRef<THREE.InstancedMesh>(null);
  const refCoArvore = useRef<THREE.InstancedMesh>(null);
  const refBancos = useRef<THREE.InstancedMesh>(null);
  const refLum = useRef<THREE.InstancedMesh>(null);
  const refCarros = useRef<THREE.InstancedMesh>(null);
  const refFaixas = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    posicionar(refTrPalma.current!, dados.palmeiras);
    posicionar(
      refCoPalma.current!,
      dados.palmeiras.map(([x, y, z, e, g]) => [x, y + 3.80 * e, z, e, g]),
      ["#487830", "#3c6a27", "#56883a"],
    );

    posicionar(refTrArvore.current!, dados.arvores);
    posicionar(
      refCoArvore.current!,
      dados.arvores.map(([x, y, z, e, g]) => [x, y + 1.35 * e, z, e, g]),
      ["#3d6e2e", "#4d7e38", "#2f5d26", "#5a8c42"],
    );

    posicionar(refBancos.current!, dados.bancos);
    posicionar(refLum.current!, dados.luminarias);
    posicionar(refCarros.current!, dados.carros, ["#f2f3f5", "#d8dce0", "#2a323d", "#962d28", "#e2b534"]);
    posicionar(refFaixas.current!, dados.faixas);
  }, [dados]);

  return (
    <group name="Centro_Historico_Fortaleza" rotation-y={GIRO_MALHA}>
      <primitive object={pecas} />

      {/* Piso em pedra portuguesa diagonal da Praça do Ferreira */}
      <mesh
        name="Praca_do_Ferreira_Pedra_Portuguesa"
        position={[-9.4, 0.386, 9.2]}
        rotation-x={-Math.PI / 2}
        material={mats.pisoPraca}
        receiveShadow
      >
        <planeGeometry args={[9.0, 17.0]} />
      </mesh>

      {/* Espelho d'água real na base da Coluna da Hora */}
      <mesh
        name="Coluna_da_Hora_Espelho_Dagua"
        position={[-9.0, 0.585, 7.8]}
        rotation-x={-Math.PI / 2}
        material={fab.agua()}
        receiveShadow
      >
        <planeGeometry args={[2.52, 2.52]} />
      </mesh>

      {/* 4 Mostradores circulares luminosos no topo da Coluna da Hora */}
      {[0, 1, 2, 3].map((i) => {
        const a = (i * Math.PI) / 2;
        return (
          <mesh
            key={i}
            name={`Coluna_da_Hora_Mostrador_${i + 1}`}
            position={[-9.0 + Math.sin(a) * 0.49, 5.83, 7.8 + Math.cos(a) * 0.49]}
            rotation-y={a}
            material={mats.relogio}
          >
            <circleGeometry args={[0.31, 16]} />
          </mesh>
        );
      })}

      {/* Letreiro histórico na marquise do Cineteatro São Luiz */}
      <mesh
        name="Cineteatro_Sao_Luiz_Letreiro"
        position={[-13.26, 2.86, 9.6]}
        rotation-y={Math.PI / 2}
        material={mats.letreiroCine}
      >
        <planeGeometry args={[5.4, 0.88]} />
      </mesh>

      {/* Letreiro institucional MERCADO CENTRAL curvado exatamente sobre a faixa branca frontal */}
      <mesh
        name="Mercado_Central_Letreiro_Frontal"
        geometry={geo.faixaMercado}
        material={mats.letreiroMercado}
      />

      {/* Vegetação, mobiliário histórico e veículos em InstancedMesh */}
      <instancedMesh
        name="Centro_Palmeiras_Imperiais_Troncos"
        ref={refTrPalma}
        args={[geo.troncoPalma, fab.cor("#7c6a56", 0.9), dados.palmeiras.length]}
        castShadow
      />
      <instancedMesh
        name="Centro_Palmeiras_Imperiais_Coroas"
        ref={refCoPalma}
        args={[geo.coroaPalma, fab.cor("#ffffff", 0.85), dados.palmeiras.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Centro_Arvores_Troncos"
        ref={refTrArvore}
        args={[geo.troncoArvore, fab.cor("#66503d", 0.92), dados.arvores.length]}
        castShadow
      />
      <instancedMesh
        name="Centro_Arvores_Copas"
        ref={refCoArvore}
        args={[geo.copaArvore, fab.cor("#ffffff", 0.88), dados.arvores.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Praca_do_Ferreira_Bancos"
        ref={refBancos}
        args={[geo.banco, fab.cor("#bdb7ac", 0.88), dados.bancos.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Praca_do_Ferreira_Luminarias"
        ref={refLum}
        args={[geo.luminaria, fab.cor("#363330", 0.55), dados.luminarias.length]}
        castShadow
      />
      <instancedMesh
        name="Centro_Veiculos"
        ref={refCarros}
        args={[geo.carro, fab.cor("#ffffff", 0.35), dados.carros.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        name="Centro_Faixas_Viarias"
        ref={refFaixas}
        args={[geo.faixaViaria, fab.cor("#eae6dc", 0.82), dados.faixas.length]}
        receiveShadow
      />
    </group>
  );
}
