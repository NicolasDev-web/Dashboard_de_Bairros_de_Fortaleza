import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../../Cena";
import { aleatorio, caixaChanfrada } from "../../util/geometria";
import layout from "../../../blender/saida/dunaDaBaleia-layout.json";

/**
 * Duna da Baleia (Duna do Pôr do Sol), na Sabiaguaba: a duna móvel que chega à beira da CE-010, quase em frente ao
 * Complexo Gastronômico (crista em −3,7847, −38,4390). Não é a relação "Morro da Baleia" do OSM, que cobre o campo de
 * dunas inteiro (2,4 × 2,6 km): o recorte é um círculo real de 300 m de raio em volta da duna visitada.
 * O relevo, a pista e as cores de vértice vêm do Blender (`blender/dunaDaBaleia.py` → `blender/saida/`), a partir de
 * dados abertos (`pesquisa/dunaDaBaleia/preparar.py`): Copernicus GLO-30, OpenStreetMap e Sentinel-2 de 2026.
 * Aqui entram as ondulações do vento e o intertravado em canvas, e o que se repete: copas do mangue e da mata, moitas,
 * gente, carros e postes. K = 0,1113 na planta e alturas 1,6 × K. Metros, base em y = 0, norte em −z (rumo real).
 * Fontes, medidas e suposições em pesquisa/dunaDaBaleia/ficha.md.
 */

/** Altura da etiqueta com o nome no tour (areia até 6,1 m, + ~2 m) */
export const ALTURA_ETIQUETA = 8;

const BASE = "/blender/saida/";

type Copa = [x: number, y: number, z: number, raio: number, altura: number, giro: number, tipo: number];
type Pessoa = [x: number, y: number, z: number, giro: number, cor: number, sentada: number];
type Carro = [x: number, y: number, z: number, giro: number, cor: number];
type Poste = [x: number, y: number, z: number, giro: number];
const L = layout as unknown as { copas: Copa[]; arbustos: Copa[]; pessoas: Pessoa[]; carros: Carro[]; postes: Poste[] };

/** As pessoas ficam 3× maiores que a planta (1,7 m reais viram 0,57 m) e os carros 1,8×, para aparecerem na tela */
const ESCALA_PESSOA = 0.57;
const ESCALA_CARRO = 0.86;

function texturaDeCanvas(cv: HTMLCanvasElement, rx: number, ry: number, giro = 0) {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.repeat.set(rx, ry);
  t.rotation = giro;
  return t;
}

/** Ondulações do vento na areia: cristas finas, sinuosas e que se bifurcam, em cinza quase branco (a cor vem do vértice) */
function texturaOndulacoes() {
  const n = 160;
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const g = cv.getContext("2d")!;
  const img = g.createImageData(n, n);
  const tau = Math.PI * 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n;
    // a fase ondula com períodos inteiros, para a textura emendar
    const fase = v * 14 + 0.3 * Math.sin(tau * (u * 2 + v)) + 0.22 * Math.sin(tau * (u * 3 - v * 2) + 1.3) + 0.16 * Math.sin(tau * (u * 7 + v * 3));
    const t = fase - Math.floor(fase);
    const onda = t < 0.72 ? t / 0.72 : (1 - t) / 0.28; // barlavento suave, sotavento curto
    const forca = 0.85 + 0.15 * Math.sin(tau * (u * 3 + v * 2));
    const c = 247 - 15 * forca * (1 - onda);
    const i = (y * n + x) * 4;
    img.data[i] = c; img.data[i + 1] = c * 0.992; img.data[i + 2] = c * 0.975; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return texturaDeCanvas(cv, 12.5, 12.5, THREE.MathUtils.degToRad(-25));
}

/** Face de avalanche: areia lisa que escorre, com fios verticais bem leves (u ao longo da pista, v na altura) */
function texturaAvalanche() {
  const n = 128;
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#f7f5f0";
  g.fillRect(0, 0, n, n);
  const r = aleatorio(33);
  for (let k = 0; k < 90; k++) {
    const x = r() * n, y = r() * n, c = 20 + r() * 50, l = 1 + r() * 3;
    const claro = r() < 0.5;
    for (const dy of [0, -n]) {
      const f = g.createLinearGradient(0, y + dy, 0, y + dy + c);
      const cor = claro ? "255,255,255" : "120,95,55";
      f.addColorStop(0, `rgba(${cor},0)`);
      f.addColorStop(0.5, `rgba(${cor},${claro ? 0.22 : 0.035})`);
      f.addColorStop(1, `rgba(${cor},0)`);
      g.fillStyle = f;
      g.fillRect(x, y + dy, l, c);
    }
  }
  return texturaDeCanvas(cv, 10.7, 10.7);
}

/** Blocos intertravados da CE-010 (foto de 2024): fiadas miúdas desencontradas; UV = metros / 80 */
function texturaIntertravado() {
  const n = 128, q = 16;
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#e9e9e9";
  g.fillRect(0, 0, n, n);
  const r = aleatorio(10);
  for (let j = 0; j < n / (q / 2); j++) for (let i = -1; i < n / q; i++) {
    const c = 222 + Math.round(r() * 30);
    g.fillStyle = `rgb(${c},${c},${c})`;
    g.fillRect(i * q + (j % 2 ? q / 2 : 0) + 0.7, (j * q) / 2 + 0.7, q - 1.4, q / 2 - 1.4);
  }
  return texturaDeCanvas(cv, 128, 128);
}

/** Relevo, pista e faixas do Blender: sombras e texturas */
function PecasBlender() {
  const gltf = useLoader(GLTFLoader, `${BASE}dunaDaBaleia-pecas.glb`);
  const tex = useMemo(() => ({ ondas: texturaOndulacoes(), face: texturaAvalanche(), piso: texturaIntertravado() }), []);
  useEffect(() => () => { tex.ondas.dispose(); tex.face.dispose(); tex.piso.dispose(); }, [tex]);
  const cena = useMemo(() => {
    const raiz = gltf.scene.clone(true);
    raiz.name = "Relevo_e_Rodovia";
    raiz.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      m.receiveShadow = true;
      m.castShadow = m.name.startsWith("Duna") || m.name.startsWith("Solo");
      if (mat.name === "Mat_Areia") mat.map = tex.ondas;
      if (mat.name === "Mat_Areia_Avalanche") mat.map = tex.face;
      if (mat.name === "Mat_Intertravado") mat.map = tex.piso;
      mat.needsUpdate = true;
    });
    return raiz;
  }, [gltf, tex]);
  return <primitive object={cena} />;
}

/** Copa arredondada e irregular (meia esfera achatada, sem fundo), raio 1 e altura 1; normais suaves */
function geometriaCopa(lados: number, aneis: number, semente: number) {
  const r = aleatorio(semente);
  const pos: number[] = [0, 1, 0];
  const idx: number[] = [];
  for (let a = 1; a <= aneis; a++) {
    const t = (a / aneis) * 1.75; // passa do equador: a saia da copa fecha para dentro
    for (let i = 0; i < lados; i++) {
      const g = ((i + (a % 2) * 0.5) / lados) * Math.PI * 2;
      const k = a === aneis ? 0.92 : 0.86 + r() * 0.26;
      pos.push(Math.sin(t) * Math.cos(g) * k, a === aneis ? 0 : 0.32 + Math.cos(t) * 0.68 * (0.9 + r() * 0.2), Math.sin(t) * Math.sin(g) * k);
    }
  }
  for (let i = 0; i < lados; i++) idx.push(0, 1 + ((i + 1) % lados), 1 + i);
  for (let a = 1; a < aneis; a++) for (let i = 0; i < lados; i++) {
    const p = 1 + (a - 1) * lados + i, q = 1 + (a - 1) * lados + ((i + 1) % lados);
    const des = a % 2 ? 0 : 1;
    const s = 1 + a * lados + ((i + des) % lados), sAnt = 1 + a * lados + ((i + des - 1 + lados) % lados);
    idx.push(p, s, sAnt, p, q, s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Copas ou moitas espalhadas pelo NDVI de 2026: posição e tamanho do layout, tom sorteado por tipo */
function Folhagem({ nome, itens, geo, tons, mat }: { nome: string; itens: Copa[]; geo: THREE.BufferGeometry; tons: string[][]; mat: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), c = new THREE.Color();
    const r = aleatorio(itens.length);
    itens.forEach(([x, y, z, raio, alt, giro, tipo], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, giro, 0);
      o.scale.set(raio, alt, raio * (0.85 + r() * 0.3));
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
      const t = tons[tipo % tons.length];
      ref.current!.setColorAt(i, c.set(t[Math.floor(r() * t.length)]).multiplyScalar(0.92 + r() * 0.16));
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.instanceColor!.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [itens, tons]);
  return <instancedMesh name={nome} ref={ref} args={[geo, mat, itens.length]} castShadow receiveShadow />;
}

const TONS_COPA = [["#3f6b33", "#4a7a39", "#355d30", "#567f3d"], ["#5c8a3a", "#6f9a42", "#4f7a36", "#7fa04c"]];
const TONS_MOITA = [["#7f9d4a", "#93a955"], ["#6d8f43", "#8aa24f"], ["#a5ab62", "#7d9648"]];

/** Mangue do Cocó a oeste da pista, mata das encostas e moitas de murici, guajeru e salsa na borda da areia */
function Vegetacao() {
  const rec = useMemo(() => ({
    copa: geometriaCopa(7, 3, 7),
    moita: geometriaCopa(6, 2, 21),
    mat: Object.assign(new THREE.MeshStandardMaterial({ roughness: 0.92 }), { name: "Mat_Folhagem" }),
  }), []);
  useEffect(() => () => { Object.values(rec).forEach((x) => x.dispose()); }, [rec]);
  const grupos = useMemo(() => ({ mangue: L.copas.filter((c) => c[6] === 0), mata: L.copas.filter((c) => c[6] === 1) }), []);
  return (
    <>
      <Folhagem nome="Copas_Mangue_Coco" itens={grupos.mangue} geo={rec.copa} tons={TONS_COPA} mat={rec.mat} />
      <Folhagem nome="Copas_Mata_Encosta" itens={grupos.mata} geo={rec.copa} tons={TONS_COPA} mat={rec.mat} />
      <Folhagem nome="Moitas_Borda_Areia" itens={L.arbustos} geo={rec.moita} tons={TONS_MOITA} mat={rec.mat} />
    </>
  );
}

/** Gente na crista vendo o pôr do sol (de pé e sentada, virada para oeste) e subindo a face íngreme */
function Pessoas() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const cabecas = useRef<THREE.InstancedMesh>(null);
  const rec = useMemo(() => ({
    corpo: mergeGeometries([new THREE.CylinderGeometry(0.13, 0.17, 0.42, 6).translate(0, 0.62, 0), new THREE.CylinderGeometry(0.12, 0.09, 0.42, 5).translate(0, 0.21, 0)])!,
    cabeca: new THREE.IcosahedronGeometry(0.115, 0).translate(0, 0.94, 0),
    mat: Object.assign(new THREE.MeshStandardMaterial({ roughness: 0.8 }), { name: "Mat_Pessoas" }),
  }), []);
  useEffect(() => () => { Object.values(rec).forEach((x) => x.dispose()); }, [rec]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), c = new THREE.Color();
    const roupas = ["#f4f2ec", "#2f6fb0", "#d9483b", "#23304a", "#e6a92f", "#2f8f7a"];
    const peles = ["#b07a52", "#8a5a3b", "#d3a47c", "#6f472f"];
    L.pessoas.forEach(([x, y, z, giro, cor, sentada], i) => {
      o.position.set(x, y - (sentada ? 0.17 : 0.02), z);
      o.rotation.set(0, giro, 0);
      o.scale.setScalar(ESCALA_PESSOA);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
      cabecas.current!.setMatrixAt(i, o.matrix);
      ref.current!.setColorAt(i, c.set(roupas[cor]));
      cabecas.current!.setColorAt(i, c.set(peles[(i * 3 + cor) % peles.length]));
    });
    for (const m of [ref.current!, cabecas.current!]) {
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, []);
  return (
    <>
      <instancedMesh name="Pessoas_Corpo" ref={ref} args={[rec.corpo, rec.mat, L.pessoas.length]} castShadow />
      <instancedMesh name="Pessoas_Cabeca" ref={cabecas} args={[rec.cabeca, rec.mat, L.pessoas.length]} castShadow />
    </>
  );
}

/** Carros parados dos dois lados da CE-010, como nas fotos de fim de tarde, e alguns rodando */
function Carros({ fab }: { fab: Fabrica }) {
  const corpo = useRef<THREE.InstancedMesh>(null);
  const vidro = useRef<THREE.InstancedMesh>(null);
  const rec = useMemo(() => ({
    corpo: caixaChanfrada(1, 0.2, 0.42, 0.04).translate(0, 0.05, 0),
    vidro: new THREE.BoxGeometry(0.54, 0.17, 0.35).translate(-0.05, 0.31, 0),
    mat: Object.assign(new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 }), { name: "Mat_Carroceria" }),
  }), []);
  useEffect(() => () => { Object.values(rec).forEach((x) => x.dispose()); }, [rec]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), c = new THREE.Color();
    const tons = ["#f3f3f1", "#f3f3f1", "#c9cdd1", "#1f2228", "#8b9096", "#a32c2c", "#2b4a7d"];
    L.carros.forEach(([x, y, z, giro, cor], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, giro, 0);
      o.scale.setScalar(ESCALA_CARRO);
      o.updateMatrix();
      corpo.current!.setMatrixAt(i, o.matrix);
      vidro.current!.setMatrixAt(i, o.matrix);
      corpo.current!.setColorAt(i, c.set(tons[cor]));
    });
    corpo.current!.instanceColor!.needsUpdate = true;
    for (const m of [corpo.current!, vidro.current!]) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, []);
  return (
    <>
      <instancedMesh name="Carros_Carroceria" ref={corpo} args={[rec.corpo, rec.mat, L.carros.length]} castShadow />
      <instancedMesh name="Carros_Vidros" ref={vidro} args={[rec.vidro, fab.cor("#2b343d", 0.25), L.carros.length]} castShadow />
    </>
  );
}

/** Postes de luz do canteiro central, com braço para as duas pistas (~12 m reais, na escala das alturas) */
function Postes({ fab }: { fab: Fabrica }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => mergeGeometries([
    new THREE.CylinderGeometry(0.03, 0.05, 2.15, 6).translate(0, 1.075, 0).toNonIndexed(),
    new THREE.BoxGeometry(0.05, 0.04, 0.8).translate(0, 2.15, 0).toNonIndexed(),
    new THREE.BoxGeometry(0.09, 0.05, 0.2).translate(0, 2.15, 0.42).toNonIndexed(),
    new THREE.BoxGeometry(0.09, 0.05, 0.2).translate(0, 2.15, -0.42).toNonIndexed(),
  ])!, []);
  useEffect(() => () => geo.dispose(), [geo]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    L.postes.forEach(([x, y, z, giro], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, giro, 0);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, []);
  return <instancedMesh name="Postes_Canteiro" ref={ref} args={[geo, fab.cor("#b9bdbf", 0.5), L.postes.length]} castShadow />;
}

export function DunaDaBaleia({ fab }: { fab: Fabrica }) {
  return (
    <group name="Duna_da_Baleia">
      <PecasBlender />
      <Vegetacao />
      <Pessoas />
      <Carros fab={fab} />
      <Postes fab={fab} />
    </group>
  );
}
