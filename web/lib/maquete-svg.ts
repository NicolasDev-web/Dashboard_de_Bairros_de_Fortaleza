import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { FormaBairro, Maquete } from "./dados/tipos";
import { caixa } from "./geo";
import { type P, projecao, S } from "./tour/forma";
import { CAMADAS, COR, GRADE, lugaresDasArvores, RUA } from "./tour/terreno";

/* A maquete do tour 3D desenhada em SVG, para as imagens de compartilhar. Só roda no build. */

const TERRA = "#d7d9f3", PAREDE = ["#8d93e2", "#7178d3"], ACHATA = 0.62, ALTURA = 13;
const n = (v: number) => v.toFixed(1);
const linha = (pts: readonly P[]) => "M" + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L");

/** o plano do bairro girado e visto de cima, em ângulo */
const vista = (graus: number) => {
  const c = Math.cos((graus * Math.PI) / 180), s = Math.sin((graus * Math.PI) / 180);
  return { matriz: `matrix(${c} ${s * ACHATA} ${-s} ${c * ACHATA} 0 0)`, ver: ([x, z]: P): P => [x * c - z * s, (x * s + z * c) * ACHATA] };
};

/** `larg` × `alt`: o tamanho do quadro; a maquete ocupa o máximo dele, com folga para a sombra e as árvores */
export function maqueteSvg(f: FormaBairro, larg: number, alt: number): string {
  const d = JSON.parse(readFileSync(join(process.cwd(), `public/dados/maquete/${f.properties.id}.json`), "utf8")) as Maquete;
  const { xz, metro } = projecao(f), aneis = f.geometry.coordinates.map((a) => a.map(([lo, la]) => xz(lo, la)));

  // o giro que deixa o bairro maior no quadro; na dúvida, o mais perto de −25°
  let giro = vista(-25), k = 0, nota = 0, bb = [0, 0, 0, 0];
  for (let g = -60; g <= 60; g += 5) {
    const v = vista(g), b = caixa(aneis[0].map(v.ver)), escala = Math.min((larg * 0.94) / (b[2] - b[0]), (alt * 0.9) / (b[3] - b[1] + ALTURA));
    const valor = escala * (1 - Math.abs(g + 25) * 0.002);
    if (valor > nota) { nota = valor; giro = v; k = escala; bb = b; }
  }
  const topo = aneis.map((a) => a.map(giro.ver)), contorno = topo.map((a) => `${linha(a)}Z`).join("");

  // as paredes: um quadrilátero por trecho do contorno, do fundo para a frente. A tampa vem por cima
  const paredes = topo.flatMap((a) => a.slice(1).map((b, i) => [a[i], b])).sort((p, q) => p[0][1] + p[1][1] - q[0][1] - q[1][1]).map(([[ax, ay], [bx, by]]) => {
    const cor = PAREDE[Math.abs(by - ay) > Math.abs(bx - ax) * 0.6 ? 1 : 0];
    return `<path d="M${n(ax)} ${n(ay)}L${n(bx)} ${n(by)}v${ALTURA}L${n(ax)} ${n(ay + ALTURA)}Z" fill="${cor}" stroke="${cor}" stroke-width=".3"/>`;
  }).join("");

  // o chão, na unidade do arquivo
  const u = GRADE / S, trilha = (l: number[]) => { let t = ""; for (let i = 0; i < l.length; i += 2) t += `${i ? "L" : "M"}${l[i]} ${l[i + 1]}`; return t; };
  const chao = CAMADAS.map((c) => (d[c] ?? []).map((as) => `<path d="${as.map((a) => `${trilha(a)}Z`).join("")}" fill="${COR[c]}" fill-rule="evenodd"${c === "agua" ? ` stroke="${COR.margem}" stroke-width="${0.35 * u}"` : ""}/>`).join("")).join("");
  const ruas = [false, true].map((leito) => (["l", "c", "a", "e"] as const).map((c) => {
    const l = (Math.max(RUA[c][1], RUA[c][0] * metro) + (leito ? 0 : 0.5)) * u;
    return `<path d="${(d.ruas[c] ?? []).map(trilha).join("")}" fill="none" stroke="${leito ? "#ffffff" : "#b9bce4"}" stroke-width="${n(l)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join("")).join("");

  const arvores = lugaresDasArvores(d, aneis[0], [], 420).map((a) => ({ ...a, em: giro.ver([a.x, a.z]) })).sort((a, b) => a.em[1] - b.em[1]).map(({ em: [x, y], t, mata }) => {
    const r = 1.5 * t;
    return `<ellipse cx="${n(x + r * 0.7)}" cy="${n(y + 0.1)}" rx="${n(r * 1.1)}" ry="${n(r * 0.5)}" fill="#1f2599" opacity=".18"/><path d="M${n(x)} ${n(y)}v${n(-r * 1.4)}" stroke="#8a6f5a" stroke-width=".5"/><circle cx="${n(x)}" cy="${n(y - r * 1.8)}" r="${n(r)}" fill="${mata ? "#4f8f74" : "#5da263"}"/><circle cx="${n(x - r * 0.3)}" cy="${n(y - r * 2.1)}" r="${n(r * 0.55)}" fill="${mata ? "#6aa88c" : "#7dbb7e"}"/>`;
  }).join("");

  const w = larg / k, h = alt / k, x0 = (bb[0] + bb[2]) / 2 - w / 2, y0 = (bb[1] + bb[3] + ALTURA) / 2 - h / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" width="${larg}" height="${alt}"><defs><clipPath id="c"><path d="${contorno}" clip-rule="evenodd"/></clipPath><filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter></defs>`
    + `<path d="${contorno}" transform="translate(4 ${ALTURA + 5})" fill="#141a78" opacity=".55" filter="url(#b)"/>${paredes}<path d="${contorno}" fill="${TERRA}" fill-rule="evenodd"/>`
    + `<g clip-path="url(#c)"><g transform="${giro.matriz} scale(${1 / u})">${chao}${ruas}</g></g><path d="${contorno}" fill="none" stroke="#fff" stroke-width=".7" stroke-linejoin="round"/>${arvores}</svg>`;
}
