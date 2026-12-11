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

/** Converte (u, v_local, altura y) para coordenadas Three.js (x, y, z) */
function localParaMundo(u: number, v: number, y: number): [number, number, number] {
  const vg = v + V_SHIFT;
  return [u * UX + vg * VX, y, u * UZ + vg * VZ];
}

/** Cria o painel em arco pleno do grande vitral central (u ∈ [-1.82, 1.82], y ∈ [7.58, 15.22]) com UVs [0,1] */
function criarGeometriaVitralCentral(): THREE.BufferGeometry {
  const r = 1.80;
  const hRet = 5.82; // base em y=0 até centro do semicírculo; topo em hRet + r = 7.62
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(r, 0);
  shape.lineTo(r, hRet);
  shape.absarc(0, hRet, r, 0, Math.PI, false);
  shape.lineTo(-r, 0);

  const g = new THREE.ShapeGeometry(shape, 16);
  // Normalizar UVs para [0, 1] cobrindo toda a altura do vitral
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

/** Textura procedural do Grande Vitral de Nossa Senhora de Fátima (128×256 px, inspirado em ref-1 e ref-2) */
function texturaVitralFatima(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 256;
  const g = cv.getContext("2d")!;

  // Fundo azul-safira profundo com brilho radial dourado
  const bg = g.createRadialGradient(64, 72, 8, 64, 110, 128);
  bg.addColorStop(0, "#4c6c9c");
  bg.addColorStop(0.35, "#233d6b");
  bg.addColorStop(1, "#142138");
  g.fillStyle = bg;
  g.fillRect(0, 0, 128, 256);

  // Raios radiantes estilizados ao redor da cabeça/auréola (ref-2.jpg)
  g.save();
  g.translate(64, 68);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a - 0.08) * 62, Math.sin(a - 0.08) * 62);
    g.lineTo(Math.cos(a + 0.08) * 62, Math.sin(a + 0.08) * 62);
    g.closePath();
    g.fillStyle = i % 3 === 0 ? "rgba(218,176,78,0.45)" : i % 3 === 1 ? "rgba(182,66,58,0.38)" : "rgba(76,142,188,0.38)";
    g.fill();
  }
  g.restore();

  // Auréola dourada
  g.beginPath();
  g.arc(64, 66, 22, 0, Math.PI * 2);
  g.fillStyle = "rgba(226,184,82,0.52)";
  g.fill();

  // Silhueta luminosa do manto de Nossa Senhora de Fátima (branco-dourado com bordas azuis)
  g.beginPath();
  g.moveTo(64, 52);
  g.quadraticCurveTo(42, 76, 36, 152);
  g.lineTo(92, 152);
  g.quadraticCurveTo(86, 76, 64, 52);
  g.closePath();
  const manto = g.createLinearGradient(36, 52, 92, 165);
  manto.addColorStop(0, "#d8c89c");
  manto.addColorStop(0.5, "#9fb8d4");
  manto.addColorStop(1, "#5c7ca0");
  g.fillStyle = manto;
  g.fill();

  // Túnica central clara + rosto
  g.fillStyle = "#e6d8ad";
  g.beginPath();
  g.ellipse(64, 66, 8, 10, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(54, 78);
  g.lineTo(74, 78);
  g.lineTo(78, 152);
  g.lineTo(50, 152);
  g.closePath();
  g.fillStyle = "#d9cca2";
  g.fill();

  // Nuvem / base com cenas dos pastorinhos em tons quentes (carmim/âmbar/verde-escuro)
  g.fillStyle = "#2b4238";
  g.fillRect(0, 165, 128, 91);
  const coresBase = ["#9e4436", "#c49444", "#3d6b8c", "#6c4838"];
  for (let i = 0; i < 4; i++) {
    g.fillStyle = coresBase[i];
    g.fillRect(10 + i * 28, 176, 22, 64);
  }

  // Grade escura de chumbos de vitral (quadriculado clássico)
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

/** Textura procedural da faixa horizontal de 4 vitrais sobre o pórtico (128×64 px) */
function texturaFaixaVitrais(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 64;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#192638";
  g.fillRect(0, 0, 128, 64);

  const pal = ["#9e4434", "#c49540", "#3a6e8e", "#5b8248", "#8d5c38"];
  for (let i = 0; i < 12; i++) {
    g.fillStyle = pal[i % pal.length];
    g.globalAlpha = 0.62;
    g.fillRect(4 + i * 10, 6 + (i % 2) * 4, 8, 50 - (i % 3) * 6);
  }
  g.globalAlpha = 1;
  g.strokeStyle = "#141a22";
  g.lineWidth = 2;
  for (let x = 0; x <= 128; x += 16) {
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

/** Copa orgânica de árvore tropical (2 volumes fundidos para evitar esferas rígidas) */
function criarCopaOrganica() {
  const c1 = new THREE.IcosahedronGeometry(1.55, 1).scale(1.12, 0.72, 1.04);
  const c2 = new THREE.IcosahedronGeometry(1.15, 1).scale(1.05, 0.78, 0.96);
  c2.translate(0.45, 0.55, 0.25);
  const g = mergeGeometries([c1, c2])!;
  c1.dispose();
  c2.dispose();
  g.computeVertexNormals();
  return g;
}

/** Textura limpa para o ônibus azul-celeste típico de Fortaleza (64×32 px, ref-3.jpg) */
function texturaOnibusFortaleza(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 64;
  cv.height = 32;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#6aa8c8";
  g.fillRect(0, 0, 64, 32);
  g.fillStyle = "#eef2f4";
  g.fillRect(0, 0, 64, 5);
  g.fillStyle = "#22303e";
  for (let x = 4; x < 60; x += 9) g.fillRect(x, 7, 7, 11);
  g.fillStyle = "#b84038";
  g.fillRect(0, 21, 64, 3);
  g.fillStyle = "#2d353e";
  g.fillRect(0, 26, 64, 6);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Geometria de carro compacto chanfrado */
function criarGeometriaCarro() {
  const base = caixaChanfrada(1.05, 0.34, 2.15, 0.06);
  const cabine = caixaChanfrada(0.90, 0.28, 1.08, 0.06);
  cabine.translate(0, 0.29, -0.10);
  const g = mergeGeometries([base, cabine])!;
  base.dispose();
  cabine.dispose();
  g.computeVertexNormals();
  return g;
}

/** Poste clássico da Praça de Fátima (haste esguia + luminária cônica, ref-1.jpg) */
function criarGeometriaPoste() {
  const haste = new THREE.CylinderGeometry(0.055, 0.085, 3.4, 7);
  haste.translate(0, 1.7, 0);
  const cupula = new THREE.ConeGeometry(0.28, 0.34, 7);
  cupula.rotateX(Math.PI);
  cupula.translate(0, 3.45, 0);
  const g = mergeGeometries([haste, cupula])!;
  haste.dispose();
  cupula.dispose();
  g.computeVertexNormals();
  return g;
}

/** Banco de praça simples (assento + encosto + 2 pés) */
function criarGeometriaBanco() {
  const assento = caixaChanfrada(1.45, 0.09, 0.44, 0.02);
  assento.translate(0, 0.38, 0);
  const encosto = caixaChanfrada(1.45, 0.32, 0.07, 0.02);
  encosto.translate(0, 0.56, -0.19);
  const peE = caixaChanfrada(0.09, 0.36, 0.38, 0.015);
  peE.translate(-0.56, 0.18, 0);
  const peD = caixaChanfrada(0.09, 0.36, 0.38, 0.015);
  peD.translate(0.56, 0.18, 0);
  const g = mergeGeometries([assento, encosto, peE, peD])!;
  assento.dispose();
  encosto.dispose();
  peE.dispose();
  peD.dispose();
  g.computeVertexNormals();
  return g;
}

export function IgrejaFatima({ fab }: { fab: Fabrica }) {
  const gltf = useLoader(GLTFLoader, urlPecas);

  const pecas = useMemo(() => {
    const clone = gltf.scene.clone(true);
    let idx = 1;
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        if (!m.name) m.name = `IgrejaFatima_Peca_${idx++}`;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat, k) => {
          if (mat && !mat.name) mat.name = `Mat_IgrejaFatima_${k + 1}`;
        });
      }
    });
    return clone;
  }, [gltf]);

  const geo = useMemo(
    () => ({
      vitralCentral: criarGeometriaVitralCentral(),
      faixaVitral: new THREE.PlaneGeometry(10.8, 1.88),
      // Base do tronco caiada de branco (detalhe documental de ref-1.jpg!) + tronco superior marrom
      troncoCaiado: new THREE.CylinderGeometry(0.16, 0.21, 1.15, 7).translate(0, 0.575, 0),
      troncoSuperior: new THREE.CylinderGeometry(0.11, 0.16, 1.25, 7).translate(0, 1.75, 0),
      copaArvore: criarCopaOrganica(),
      poste: criarGeometriaPoste(),
      banco: criarGeometriaBanco(),
      carro: criarGeometriaCarro(),
      onibus: caixaChanfrada(1.58, 1.78, 5.4, 0.12),
    }),
    [],
  );

  const matVitralCentral = useMemo(() => {
    const tex = texturaVitralFatima();
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.24,
      metalness: 0.14,
      emissive: new THREE.Color("#2b3648"),
      emissiveIntensity: 0.22,
    });
    m.name = "Mat_Vitral_Nossa_Senhora_Fatima";
    return m;
  }, []);

  const matFaixaVitral = useMemo(() => {
    const tex = texturaFaixaVitrais();
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.26,
      metalness: 0.14,
      emissive: new THREE.Color("#252d3a"),
      emissiveIntensity: 0.18,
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

  const matOnibus = useMemo(() => {
    const tex = texturaOnibusFortaleza();
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.36, metalness: 0.20 });
    m.name = "Mat_Onibus_Avenida_13_Maio";
    return m;
  }, []);

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      matVitralCentral.map?.dispose();
      matVitralCentral.dispose();
      matFaixaVitral.map?.dispose();
      matFaixaVitral.dispose();
      matPoste.dispose();
      matCarro.dispose();
      matOnibus.map?.dispose();
      matOnibus.dispose();
    },
    [geo, matVitralCentral, matFaixaVitral, matPoste, matCarro, matOnibus],
  );

  // Listas determinísticas de árvores, postes, bancos e veículos no entorno real
  const dados = useMemo(() => {
    const rnd = aleatorio(1955);

    // 1. Árvores frondosas dos canteiros laterais NW/SE, praça frontal e fundos (com tronco caiado!)
    const candidatosArvores: [number, number, number][] = [
      // Canteiros frontais flanqueando o adro/estacionamento (exatamente como em ref-1.jpg!)
      [13.4, 15.8, 1.08], [17.4, 16.5, 1.16], [19.8, 13.8, 0.96],
      [-13.4, 15.8, 1.12], [-17.4, 16.5, 1.04], [-19.8, 13.8, 0.98],
      // Praça arborizada lateral SE (u > 13.5)
      [15.8, 9.5, 1.18], [20.5, 6.2, 1.24], [16.5, 2.2, 1.06],
      [23.2, 0.4, 1.15], [17.8, -5.5, 1.10], [22.8, -8.5, 1.22],
      [16.6, -13.2, 1.05], [20.4, -15.8, 1.12],
      // Praça arborizada lateral NW (u < -13.5)
      [-15.8, 9.5, 1.15], [-20.5, 6.2, 1.20], [-16.5, 2.2, 1.08],
      [-23.2, 0.4, 1.18], [-17.8, -5.5, 1.12], [-22.8, -8.5, 1.20],
      [-16.6, -13.2, 1.04], [-20.4, -15.8, 1.10],
      // Cinturão verde nos fundos SW (atrás da sacristia)
      [-12.5, -24.5, 1.12], [-5.2, -25.8, 1.18], [3.5, -26.2, 1.14], [11.2, -24.8, 1.08],
    ];
    const arvores: [number, number, number, number, number][] = [];
    for (const [u, vg, esc] of candidatosArvores) {
      const [x, , z] = localParaMundo(u, vg - V_SHIFT, Z_PRACA + 0.14);
      if (Math.hypot(x, z) <= 30.8) {
        arvores.push([x, Z_PRACA + 0.14, z, esc, rnd() * Math.PI * 2]);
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

    // 4. Carros no estacionamento do adro (ref-1.jpg: prata e vermelho!) e na Av. 13 de Maio (ref-3.jpg!)
    const rotAv = Math.atan2(UX, UZ); // direção +u ao longo da avenida
    const carros: [number, number, number, number, number][] = [];
    const ptsCarros: [number, number, number][] = [
      // Dois carros no pátio frontal (homenagem direta a ref-1.jpg!)
      [5.4, 15.8, rotFrente + 0.12],
      [-6.8, 16.2, rotAv],
      // Fluxo na Av. 13 de Maio (pistas ida vg=24.4 / volta vg=28.5, 100% sobre o asfalto!)
      [-11.2, 24.4, rotAv],
      [-4.2, 24.4, rotAv],
      [11.4, 24.4, rotAv],
      [-8.0, 28.5, rotAv + Math.PI],
      [6.2, 28.5, rotAv + Math.PI],
    ];
    for (const [u, vg, giro] of ptsCarros) {
      const [x, , z] = localParaMundo(u, vg - V_SHIFT, Z_PRACA + 0.18);
      if (Math.hypot(x, z) <= 31.0) {
        carros.push([x, Z_PRACA + 0.18, z, 1, giro]);
      }
    }

    return { arvores, postes, bancos, carros, rotAv };
  }, []);

  const refTrCaiado = useRef<THREE.InstancedMesh>(null);
  const refTrSup = useRef<THREE.InstancedMesh>(null);
  const refCopas = useRef<THREE.InstancedMesh>(null);
  const refPostes = useRef<THREE.InstancedMesh>(null);
  const refBancos = useRef<THREE.InstancedMesh>(null);
  const refCarros = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const tonsCopa = ["#3c6f2d", "#4c8037", "#2e5e25", "#5a8e42"];
    const tonsCarro = ["#d4d8dc", "#9e2b26", "#2c3440", "#eceef0", "#3a5678", "#c8c2b6", "#58606a"];

    posicionar(refTrCaiado.current!, dados.arvores);
    posicionar(refTrSup.current!, dados.arvores);
    posicionar(
      refCopas.current!,
      dados.arvores.map(([x, y, z, e, g]) => [x, y + 2.85 * e, z, e, g]),
      tonsCopa,
    );
    posicionar(refPostes.current!, dados.postes);
    posicionar(refBancos.current!, dados.bancos);
    posicionar(refCarros.current!, dados.carros, tonsCarro);
  }, [dados]);

  // Posição dos painéis de vitral (alinhados exatamente no plano v_wall=10.05 atrás dos pilares brancos!)
  const posVitralCentral = useMemo(() => localParaMundo(0, 10.14, 7.58), []);
  const posFaixaVitral = useMemo(() => localParaMundo(0, 10.14, 6.16), []);
  // Ônibus azul-celeste na Av. 13 de Maio (homenagem a ref-3.jpg!)
  const posOnibus = useMemo(() => localParaMundo(4.2, 24.4 - V_SHIFT, Z_PRACA + 0.92), []);

  // Rotação Y para a normal +Z do PlaneGeometry apontar exatamente para (VX, 0, VZ) (Nordeste!)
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

      {/* Ônibus azul-celeste típico de Fortaleza na Av. 13 de Maio (ref-3.jpg) */}
      <mesh
        name="Avenida_Onibus_Urbano"
        geometry={geo.onibus}
        material={matOnibus}
        position={posOnibus}
        rotation={[0, dados.rotAv, 0]}
        castShadow
        receiveShadow
      />

      {/* Paisagismo: árvores frondosas com base do tronco caiada de branco (ref-1.jpg) */}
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
        name="Praca_Arvores_Copas"
        ref={refCopas}
        args={[geo.copaArvore, fab.cor("#ffffff", 0.88), dados.arvores.length]}
        castShadow
        receiveShadow
      />

      {/* Postes, bancos e veículos */}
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
        name="Avenida_e_Adro_Veiculos"
        ref={refCarros}
        args={[geo.carro, matCarro, dados.carros.length]}
        castShadow
        receiveShadow
      />
    </group>
  );
}
