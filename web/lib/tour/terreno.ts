import type * as Three from "three";
import type { Maquete } from "../dados/tipos";
import { dentro } from "../geo";
import { type P, S } from "./forma";

/* O que dá cara de maquete à laje: um desenho das ruas, praças e águas que cobre a tampa, e árvores de verdade em cima. */

export const GRADE = 4000; // unidade do arquivo: 1/4000 da maior extensão do bairro
/** largura real da rua (m) e a mínima na maquete, para o bairro grande não perder as ruas pequenas */
export const RUA = { l: [8, 0.42], c: [13, 0.8], a: [20, 1.25], e: [30, 1.7] } as const;
export const COR = { mato: "#cfe0c4", parque: "#a9d3a4", praca: "#8cc793", mata: "#86b98a", mangue: "#6fa58c", areia: "#f0dfbb", agua: "#7fb4e6", margem: "#5f9ad6" };
export const CAMADAS = ["mato", "parque", "praca", "mata", "mangue", "areia", "agua"] as const;

/** desenha o chão do bairro visto de cima, com o norte para cima; `metro` = unidades da cena por metro */
export function pintarChao(d: Maquete, terra: string, metro: number, lado: number): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cv.height = lado;
  const g = cv.getContext("2d")!, k = lado / GRADE, meio = lado / 2, porUnidade = lado / S;
  const trilha = (l: number[]) => { for (let i = 0; i < l.length; i += 2) g[i ? "lineTo" : "moveTo"](l[i] * k + meio, l[i + 1] * k + meio); };
  g.fillStyle = terra;
  g.fillRect(0, 0, lado, lado);
  g.lineCap = g.lineJoin = "round";
  for (const nome of CAMADAS) for (const aneis of d[nome] ?? []) {
    g.beginPath();
    for (const a of aneis) { trilha(a); g.closePath(); }
    g.fillStyle = COR[nome];
    g.fill("evenodd");
    if (nome === "agua") { g.strokeStyle = COR.margem; g.lineWidth = 0.35 * porUnidade; g.stroke(); }
  }
  // primeiro a sombra de todas as ruas, depois o leito: onde se cruzam, o encontro fica aberto
  const larg = (c: keyof typeof RUA) => Math.max(RUA[c][1], RUA[c][0] * metro) * porUnidade;
  for (const leito of [false, true]) for (const c of ["l", "c", "a", "e"] as const) {
    g.beginPath();
    for (const l of d.ruas[c] ?? []) trilha(l);
    g.strokeStyle = leito ? (c === "l" ? "#f6f6fc" : "#ffffff") : "rgba(47, 55, 160, .16)";
    g.lineWidth = larg(c) + (leito ? 0 : 0.3 * porUnidade);
    g.stroke();
  }
  return cv;
}

/** onde ficam as árvores: praças e parques ralos, mata e mangue cheios; nunca sob uma maquete nem fora da laje */
export function lugaresDasArvores(d: Maquete, contorno: P[], livres: { x: number; z: number; r: number }[], teto: number): { x: number; z: number; t: number; mata: boolean }[] {
  const k = S / GRADE, saida: { x: number; z: number; t: number; mata: boolean }[] = [];
  // sorteio fixo pelo lugar: a mesma praça tem sempre as mesmas árvores
  const sorte = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const emPontos = (aneis: number[][]) => aneis.map((a) => { const r: P[] = []; for (let i = 0; i < a.length; i += 2) r.push([a[i] * k, a[i + 1] * k]); return r; });
  // com buracos e partes, está dentro quem cruza um número ímpar de anéis
  const naForma = (x: number, z: number, formas: P[][]) => formas.reduce((n, f) => n + Number(dentro(x, z, f)), 0) % 2 === 1;
  const aguas = (d.agua ?? []).map(emPontos); // o parque da lagoa inclui a lagoa
  const cabe = (x: number, z: number) => dentro(x, z, contorno) && !aguas.some((a) => naForma(x, z, a)) && !livres.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1);
  for (const [nome, passo] of [["praca", 2.7], ["parque", 3.6], ["mata", 3], ["mangue", 3.2]] as const) for (const aneis of d[nome] ?? []) {
    const formas = emPontos(aneis);
    const xs = formas[0].map((p) => p[0]), zs = formas[0].map((p) => p[1]), mata = nome === "mata" || nome === "mangue";
    let postas = 0;
    for (let i = Math.floor(Math.min(...xs) / passo); i * passo <= Math.max(...xs); i++) for (let j = Math.floor(Math.min(...zs) / passo); j * passo <= Math.max(...zs); j++) {
      const x = (i + sorte(i, j) * 0.8) * passo, z = (j + sorte(j, i + 7) * 0.8) * passo;
      if (!naForma(x, z, formas) || !cabe(x, z)) continue;
      saida.push({ x, z, t: 0.75 + sorte(x, z) * 0.55, mata });
      postas++;
    }
    // a praça pequena escapa da malha: ganha uma árvore no meio
    if (!postas && nome === "praca") {
      const x = xs.reduce((a, b) => a + b) / xs.length, z = zs.reduce((a, b) => a + b) / zs.length;
      if (cabe(x, z)) saida.push({ x, z, t: 0.8, mata });
    }
  }
  if (saida.length <= teto) return saida;
  return saida.sort((a, b) => sorte(a.x, a.z) - sorte(b.x, b.z)).slice(0, teto);
}

/** todas as árvores numa malha só (uma chamada de desenho para a copa, outra para o tronco) */
export function plantar(THREE: typeof Three, lugares: ReturnType<typeof lugaresDasArvores>, chao: number): Three.Group {
  const grupo = new THREE.Group(), n = lugares.length;
  if (!n) return grupo;
  const copa = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.05, 1), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), n);
  const tronco = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.22, 1.2, 5), new THREE.MeshStandardMaterial({ color: 0x8a6f5a, roughness: 1 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), eixo = new THREE.Vector3(0, 1, 0), cor = new THREE.Color();
  lugares.forEach(({ x, z, t, mata }, i) => {
    q.setFromAxisAngle(eixo, x * 3 + z);
    m.compose(new THREE.Vector3(x, chao + 0.5 * t, z), q, new THREE.Vector3(t, t, t));
    tronco.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(x, chao + 1.75 * t, z), q, new THREE.Vector3(t, t * 1.12, t));
    copa.setMatrixAt(i, m);
    copa.setColorAt(i, cor.setHSL(mata ? 0.41 : 0.35, 0.3, 0.36 + (t - 0.75) * 0.14));
  });
  copa.castShadow = tronco.castShadow = copa.receiveShadow = true;
  grupo.add(copa, tronco);
  return grupo;
}
