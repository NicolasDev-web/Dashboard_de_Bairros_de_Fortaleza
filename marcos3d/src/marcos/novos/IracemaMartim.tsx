import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Fabrica } from "../../Cena";
import { aleatorio } from "../../util/geometria";
import layout from "../../../blender/saida/iracemaMartim-layout.json";

/**
 * Monumento a Iracema, Martim, Moacir e Japi (calçadão da Av. Beira-Mar, Mucuripe; −3,7230553, −38,4843485): conjunto
 * de concreto armado pintado de José Corbiniano Lins, inaugurado em 24/6/1965 no centenário do romance de José de
 * Alencar. Mostra a partida da família numa jangada de seis paus roliços: Iracema em pé no centro como protagonista
 * vertical com a haste; Martim Soares Moreno sentado, com Moacir no cesto entre as pernas; e o cão Japi na jangada.
 * As peças estáticas vêm do Blender (`blender/iracemaMartim.py` → `blender/saida/iracemaMartim-pecas.glb`), com a
 * oclusão de ambiente assada nas cores de vértice e numa imagem do chão.
 * Aqui entram o mar (`fab.agua()`), texturas suaves em canvas e o que se repete (coqueiros, pessoas e carros).
 * Posições em `blender/saida/iracemaMartim-layout.json`. Metros, base em y = 0, norte em −z.
 */

/** Altura da etiqueta com o nome no tour (ponta da lança de Iracema a ~11,0 m, + ~1,5 m) */
export const ALTURA_ETIQUETA = 12.5;

const BASE = "/blender/saida/";

type Coqueiro = [x: number, z: number, h: number, giro: number, inclinacao: number, rumo: number];
type Pessoa = [x: number, y: number, z: number, giro: number, cor: number];
type Carro = [x: number, z: number, giro: number, cor: number];
const L = layout as { coqueiros: Coqueiro[]; pessoas: Pessoa[]; carros: Carro[]; chao: { lado: number; z0: number } };
const Z0 = L.chao.z0;

/** Piso em placas com juntas (calçadão, calçada); em cinza, a cor vem de cada material do chão */
function texturaPiso(semente: number, quadros: number, junta = 0.24) {
  const n = 128;
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#f4f4f4";
  g.fillRect(0, 0, n, n);
  const r = aleatorio(semente);
  const q = n / quadros;
  for (let i = 0; i < quadros; i++) for (let j = 0; j < quadros; j++) {
    g.fillStyle = `rgba(0,0,0,${r() * 0.07})`;
    g.fillRect(i * q, j * q, q, q);
  }
  g.strokeStyle = `rgba(0,0,0,${junta})`;
  g.lineWidth = 1.5;
  for (let j = 0; j <= quadros; j++) {
    g.beginPath(); g.moveTo(0, j * q); g.lineTo(n, j * q); g.stroke();
    g.beginPath(); g.moveTo(j * q, 0); g.lineTo(j * q, n); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Textura orgânica suave sem blocos duros (asfalto e grama), em tons neutros para tingimento pelo material */
function texturaSuave(semente: number, variacao = 0.055) {
  const n = 128;
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#f7f7f7";
  g.fillRect(0, 0, n, n);
  const r = aleatorio(semente);
  for (let i = 0; i < 90; i++) {
    const cx = r() * n, cy = r() * n, rad = 10 + r() * 22;
    const v = (r() - 0.5) * 2 * variacao;
    const c = v > 0 ? "255,255,255" : "0,0,0";
    const a = Math.abs(v);
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
      const x = cx + ox, y = cy + oy;
      if (x + rad < 0 || x - rad > n || y + rad < 0 || y - rad > n) continue;
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, `rgba(${c},${a})`);
      grad.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Textura suave de areia de praia (256 px): ondulações sutis de vento e grão fino sem pixelização */
function texturaAreia(semente: number) {
  const n = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#faf8f4";
  g.fillRect(0, 0, n, n);
  const r = aleatorio(semente);
  // Ondulações horizontais suaves (marcas de vento/maré) sem emendas no tiling
  for (let y = 0; y < n; y += 2) {
    const onda = Math.sin((y / n) * Math.PI * 10) * 0.022 + Math.sin((y / n) * Math.PI * 24 + 1.1) * 0.012;
    g.fillStyle = onda > 0 ? `rgba(255,255,255,${onda})` : `rgba(110,85,45,${-onda})`;
    g.fillRect(0, y, n, 2);
  }
  // Nuvens radiais amplas muito sutis para quebrar uniformidade sem blocos
  for (let i = 0; i < 48; i++) {
    const cx = r() * n, cy = r() * n, rad = 24 + r() * 44;
    const claro = r() > 0.5;
    const a = 0.018 + r() * 0.02;
    const c = claro ? "255,252,240" : "145,115,70";
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
      const x = cx + ox, y = cy + oy;
      if (x + rad < 0 || x - rad > n || y + rad < 0 || y - rad > n) continue;
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, `rgba(${c},${a})`);
      grad.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  }
  // Grão fino de areia (pontos suaves de 1-2 px)
  for (let i = 0; i < 1400; i++) {
    const a = 0.015 + r() * 0.025;
    g.fillStyle = r() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(120,95,55,${a})`;
    g.fillRect(r() * n, r() * n, 1.5, 1.5);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Peças do Blender: sombras, nomes por material, mar, oclusão e texturas no chão */
function PecasBlender({ fab }: { fab: Fabrica }) {
  const gltf = useLoader(GLTFLoader, `${BASE}iracemaMartim-pecas.glb`);
  const ao = useLoader(THREE.TextureLoader, `${BASE}iracemaMartim-ao-chao.jpg`);
  const extras = useMemo(() => {
    const lado = L.chao.lado;
    const calcadao = texturaPiso(19, 2);
    calcadao.repeat.set(lado / 2.4, lado / 2.4);
    const calcada = texturaPiso(31, 4, 0.2);
    calcada.repeat.set(lado / 3.0, lado / 3.0);
    const suave = texturaSuave(11, 0.055);
    suave.repeat.set(6, 6);
    const areia = texturaAreia(47);
    areia.repeat.set(5, 5);
    return { calcadao, calcada, suave, areia };
  }, []);
  useEffect(() => () => { Object.values(extras).forEach((x) => x.dispose()); }, [extras]);
  const cena = useMemo(() => {
    ao.flipY = false;
    ao.colorSpace = THREE.NoColorSpace;
    ao.userData.mimeType = "image/jpeg"; // o GLTFExporter regrava em JPEG em vez de PNG
    ao.needsUpdate = true;
    const raiz = gltf.scene.clone(true);
    raiz.name = "Pecas_Iracema_Martim";
    const MAPA: Record<string, THREE.Texture> = {
      Mat_Chao_Calcadao: extras.calcadao,
      Mat_Chao_Calcadao_Faixa: extras.calcadao,
      Mat_Chao_Calcada: extras.calcada,
      Mat_Chao_Asfalto: extras.suave,
      Mat_Chao_Grama: extras.suave,
      Mat_Chao_Areia: extras.areia,
      Mat_Chao_Areia_Molhada: extras.areia,
    };
    const trocas = new Map<THREE.Material, THREE.Material>();
    raiz.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      const pai = m.parent && m.parent !== raiz ? m.parent.name : m.name;
      m.name = `${pai}_${mat.name.replace(/^Mat_/, "")}`;
      const chao = mat.name.startsWith("Mat_Chao_") || mat.name === "Mat_Agua_Mar" || mat.name === "Mat_Espuma" || mat.name === "Mat_Faixa_Branca";
      m.castShadow = !chao;
      m.receiveShadow = true;
      let novo = trocas.get(mat);
      if (!novo) {
        if (mat.name === "Mat_Agua_Mar") novo = fab.agua();
        else {
          novo = mat;
          if (mat.name.startsWith("Mat_Chao_")) {
            mat.aoMap = ao;
            mat.aoMapIntensity = 1;
            if (MAPA[mat.name]) mat.map = MAPA[mat.name];
            mat.needsUpdate = true;
          }
        }
        trocas.set(mat, novo);
      }
      m.material = novo;
    });
    return raiz;
  }, [gltf, ao, extras, fab]);
  return <primitive object={cena} />;
}

/**
 * Folha de coqueiro: tira em "V" raso que sobe um pouco e cai em arco, afinando na ponta.
 * Base na origem, correndo em +z; material de dois lados.
 */
function geometriaFolha(comp: number, queda: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = 0.5 * t - queda * t * t;
    const w = t < 0.15 ? 0.06 + t * 1.6 : 0.3 * (1 - t) + 0.03;
    const z = comp * t;
    pos.push(-w, y - 0.07, z, 0, y, z, w, y - 0.07, z);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 3, b = a + 3;
    idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const FOLHAS = 11;

/** Coqueiros do calçadão e da calçada sul: estipe fino e inclinado, cocos e coroa de folhas arqueadas */
function Coqueiros({ fab }: { fab: Fabrica }) {
  const estipe = useRef<THREE.InstancedMesh>(null);
  const cocos = useRef<THREE.InstancedMesh>(null);
  const folhas = useRef<THREE.InstancedMesh>(null);
  const rec = useMemo(() => ({
    mat: Object.assign(new THREE.MeshStandardMaterial({ color: "#5f9a3c", roughness: 0.8, side: THREE.DoubleSide }), { name: "Mat_Folha_Coqueiro" }),
    folha: geometriaFolha(3.0, 1.35),
    estipe: new THREE.CylinderGeometry(0.12, 0.19, 1, 8).translate(0, 0.5, 0),
    cocos: new THREE.IcosahedronGeometry(0.4, 0).translate(0, -0.25, 0),
  }), []);
  useEffect(() => () => { Object.values(rec).forEach((x) => x.dispose()); }, [rec]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const cor = new THREE.Color();
    const topo = new THREE.Vector3();
    L.coqueiros.forEach(([x, z, h, giro, inc, rumo], i) => {
      o.position.set(x, Z0, z);
      o.rotation.set(inc, rumo, 0, "YXZ");
      o.scale.set(1, h, 1);
      o.updateMatrix();
      estipe.current!.setMatrixAt(i, o.matrix);
      topo.set(0, h, 0).applyEuler(new THREE.Euler(inc, rumo, 0, "YXZ")).add(new THREE.Vector3(x, Z0, z));
      o.position.copy(topo);
      o.rotation.set(0, giro, 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      cocos.current!.setMatrixAt(i, o.matrix);
      for (let f = 0; f < FOLHAS; f++) {
        const a = giro + (f / FOLHAS) * Math.PI * 2;
        o.rotation.set(f % 3 === 0 ? -0.75 : f % 3 === 1 ? -0.3 : 0.05, a, 0, "YXZ");
        o.position.copy(topo);
        o.scale.setScalar(f % 3 === 0 ? 0.8 : 1);
        o.updateMatrix();
        folhas.current!.setMatrixAt(i * FOLHAS + f, o.matrix);
        folhas.current!.setColorAt(i * FOLHAS + f, cor.set(f % 3 ? "#ffffff" : "#e6d9a8"));
      }
    });
    for (const m of [estipe.current!, cocos.current!, folhas.current!]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, []);
  const n = L.coqueiros.length;
  return (
    <>
      <instancedMesh name="Coqueiros_Estipes" ref={estipe} args={[rec.estipe, undefined, n]} castShadow material={fab.cor("#9c8f7c", 0.85)} />
      <instancedMesh name="Coqueiros_Cocos" ref={cocos} args={[rec.cocos, undefined, n]} castShadow material={fab.cor("#7a6a35", 0.7)} />
      <instancedMesh name="Coqueiros_Folhas" ref={folhas} args={[rec.folha, rec.mat, n * FOLHAS]} castShadow />
    </>
  );
}

/** Gente no calçadão, em volta do monumento, na areia e na calçada sul (~1,55 m) */
function Pessoas({ fab }: { fab: Fabrica }) {
  const corpo = useRef<THREE.InstancedMesh>(null);
  const cabeca = useRef<THREE.InstancedMesh>(null);
  const pernas = useRef<THREE.InstancedMesh>(null);
  const rec = useMemo(() => ({
    corpo: new THREE.CylinderGeometry(0.18, 0.21, 0.64, 7).translate(0, 0.9, 0),
    cabeca: new THREE.IcosahedronGeometry(0.15, 1).translate(0, 1.39, 0),
    pernas: new THREE.CylinderGeometry(0.15, 0.12, 0.6, 6).translate(0, 0.3, 0),
    mat: Object.assign(new THREE.MeshStandardMaterial({ roughness: 0.8 }), { name: "Mat_Pessoas" }),
  }), []);
  useEffect(() => () => { Object.values(rec).forEach((x) => x.dispose()); }, [rec]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const cor = new THREE.Color();
    const camisas = ["#f2f2ee", "#2f5fa8", "#e0b23a", "#c8463c", "#3d8a5a", "#1e2a44"];
    const peles = ["#c99a74", "#8d5e3c", "#e3bf9b", "#a8714b"];
    L.pessoas.forEach(([x, y, z, g, k], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, g, 0);
      o.updateMatrix();
      for (const m of [corpo.current!, cabeca.current!, pernas.current!]) m.setMatrixAt(i, o.matrix);
      corpo.current!.setColorAt(i, cor.set(camisas[k % camisas.length]));
      cabeca.current!.setColorAt(i, cor.set(peles[(i * 3 + k) % peles.length]));
    });
    for (const m of [corpo.current!, cabeca.current!, pernas.current!]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, []);
  const n = L.pessoas.length;
  return (
    <>
      <instancedMesh name="Pessoas_Corpo" ref={corpo} args={[rec.corpo, rec.mat, n]} castShadow />
      <instancedMesh name="Pessoas_Cabeca" ref={cabeca} args={[rec.cabeca, rec.mat, n]} castShadow />
      <instancedMesh name="Pessoas_Pernas" ref={pernas} args={[rec.pernas, undefined, n]} castShadow material={fab.cor("#2c3540", 0.3)} />
    </>
  );
}

/** Geometrias de carro detalhado (perfil lateral chanfrado com capô/para-brisa/teto + faixa de vidros + 4 rodas) */
function geometriasCarro() {
  // Carroceria completa em perfil lateral (frente em +x, base em y = 0.24 sobre os pneus)
  const corpoForma = new THREE.Shape();
  corpoForma.moveTo(-1.80, 0.26);
  corpoForma.lineTo(1.80, 0.26);
  corpoForma.lineTo(1.86, 0.46);
  corpoForma.lineTo(1.72, 0.72);   // frente do capô
  corpoForma.lineTo(0.92, 0.80);   // base do para-brisa
  corpoForma.lineTo(0.42, 1.32);   // topo do para-brisa
  corpoForma.lineTo(-0.76, 1.34);  // teto
  corpoForma.lineTo(-1.32, 0.86);  // base do vidro traseiro
  corpoForma.lineTo(-1.82, 0.80);  // porta-malas
  corpoForma.lineTo(-1.88, 0.46);
  corpoForma.closePath();
  const carroceria = new THREE.ExtrudeGeometry(corpoForma, {
    depth: 1.40,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 2,
  });
  carroceria.translate(0, 0, -0.70);
  carroceria.computeVertexNormals();

  // Vidros (para-brisa inclinado, janelas laterais e vidro traseiro salientes 3 cm além do bevel da carroceria)
  const vidroForma = new THREE.Shape();
  vidroForma.moveTo(0.98, 0.84);
  vidroForma.lineTo(0.47, 1.29);
  vidroForma.lineTo(-0.80, 1.31);
  vidroForma.lineTo(-1.38, 0.88);
  vidroForma.closePath();
  const vidros = new THREE.ExtrudeGeometry(vidroForma, {
    depth: 1.56,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 1,
    curveSegments: 1,
  });
  vidros.translate(0, 0, -0.78);
  vidros.computeVertexNormals();

  // Uma roda cilíndrica centrada na origem, eixo ao longo de Z (instanciada 4× por carro)
  const roda = new THREE.CylinderGeometry(0.30, 0.30, 0.22, 12);
  roda.rotateX(Math.PI / 2);
  roda.computeVertexNormals();

  return { carroceria, vidros, roda };
}

/** Carros nos dois sentidos da Av. Beira-Mar (~3,8 m) com carroceria chanfrada, para-brisa inclinado e 4 rodas */
function Carros({ fab }: { fab: Fabrica }) {
  const corpo = useRef<THREE.InstancedMesh>(null);
  const vidros = useRef<THREE.InstancedMesh>(null);
  const rodas = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => geometriasCarro(), []);
  const matVidro = useMemo(
    () => Object.assign(new THREE.MeshStandardMaterial({ color: "#1f2a36", roughness: 0.18, metalness: 0.4 }), { name: "Mat_Vidro_Carro" }),
    [],
  );
  useEffect(() => () => {
    geo.carroceria.dispose();
    geo.vidros.dispose();
    geo.roda.dispose();
    matVidro.dispose();
  }, [geo, matVidro]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const rObj = new THREE.Object3D();
    const cor = new THREE.Color();
    const tons = ["#f2f2ef", "#c8ccd0", "#2b2f36", "#8e959c", "#b33a32", "#1f4e8c"];
    const offsetsRodas: [number, number][] = [[1.14, 0.78], [1.14, -0.78], [-1.14, 0.78], [-1.14, -0.78]];
    L.carros.forEach(([x, z, g, k], i) => {
      o.position.set(x, Z0 + 0.006, z);
      o.rotation.set(0, g, 0);
      o.updateMatrix();
      corpo.current!.setMatrixAt(i, o.matrix);
      vidros.current!.setMatrixAt(i, o.matrix);
      corpo.current!.setColorAt(i, cor.set(tons[k % tons.length]));
      const c = Math.cos(g), s = Math.sin(g);
      offsetsRodas.forEach(([lx, lz], rIdx) => {
        // rotação Y por +g: x' = x*cos + z*sin, z' = -x*sin + z*cos
        rObj.position.set(x + lx * c + lz * s, Z0 + 0.006 + 0.31, z - lx * s + lz * c);
        rObj.rotation.set(0, g, 0);
        rObj.updateMatrix();
        rodas.current!.setMatrixAt(i * 4 + rIdx, rObj.matrix);
      });
    });
    for (const m of [corpo.current!, vidros.current!, rodas.current!]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, []);
  const n = L.carros.length;
  return (
    <>
      <instancedMesh name="Carros_Carroceria" ref={corpo} args={[geo.carroceria, undefined, n]} castShadow receiveShadow>
        <meshStandardMaterial name="Mat_Carroceria" roughness={0.4} metalness={0.22} />
      </instancedMesh>
      <instancedMesh name="Carros_Vidros" ref={vidros} args={[geo.vidros, matVidro, n]} castShadow />
      <instancedMesh name="Carros_Rodas" ref={rodas} args={[geo.roda, undefined, n * 4]} castShadow material={fab.cor("#22252a", 0.85)} />
    </>
  );
}

export function IracemaMartim({ fab }: { fab: Fabrica }) {
  return (
    <group name="Monumento_Iracema_Martim">
      <PecasBlender fab={fab} />
      <Coqueiros fab={fab} />
      <Pessoas fab={fab} />
      <Carros fab={fab} />
    </group>
  );
}
