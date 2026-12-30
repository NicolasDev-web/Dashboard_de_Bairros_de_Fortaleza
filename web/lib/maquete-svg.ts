import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { HISTORIAS, MARCOS, marcosDoBairro } from "./dados/historias";
import type { FormaBairro, Maquete } from "./dados/tipos";
import { caixa, dentro } from "./geo";
import { assentar, type P, projecao, S } from "./tour/forma";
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

/** As miniaturas dos marcos, assentadas como no tour, com a base um pouco maior: a imagem é vista pequena. A foto vai de
    ponta a ponta da base redonda e o pé dela é a borda da frente (scripts/20_retratos_marcos.mjs). */
async function miniaturas(id: number, xz: (lo: number, la: number) => P, anel: P[]) {
  const caps = marcosDoBairro(HISTORIAS[id]?.capitulos ?? []);
  if (!caps.length) return [];
  const reais = caps.map(({ marco, lng, lat }) => xz(lng ?? MARCOS[marco].lng, lat ?? MARCOS[marco].lat));
  // a base encolhe enquanto alguma ficar pendurada para fora do bairro
  const pousada = (r: number) => ([x, z]: P) => { let sobre = 0; for (let g = 0; g < 24; g++) sobre += Number(dentro(x + r * Math.cos((g * Math.PI) / 12), z + r * Math.sin((g * Math.PI) / 12), anel)); return sobre >= 17; };
  let base = ((S * 0.44) / 2 / Math.sqrt(caps.length)) * (caps.length > 1 ? 1.12 : 1), lugar = assentar(reais, anel, base);
  while (base > S * 0.08 && !lugar.posicoes.every(pousada(lugar.r))) lugar = assentar(reais, anel, base *= 0.92);
  const { posicoes, r } = lugar;
  return Promise.all(caps.map(async ({ marco }, i) => {
    const arquivo = join(process.cwd(), "content/marcos-cartao", MARCOS[marco].arquivo.replace(/\.glb$/, ".webp"));
    const { data, info } = await sharp(readFileSync(arquivo)).png().toBuffer({ resolveWithObject: true });
    return { x: posicoes[i][0], z: posicoes[i][1], r, alto: (2 * r * info.height) / info.width, foto: `data:image/png;base64,${data.toString("base64")}` };
  }));
}

/** `larg` × `alt`: o tamanho do quadro; a maquete ocupa o máximo dele, com folga para a sombra e as árvores */
export async function maqueteSvg(f: FormaBairro, larg: number, alt: number): Promise<string> {
  const d = JSON.parse(readFileSync(join(process.cwd(), `public/dados/maquete/${f.properties.id}.json`), "utf8")) as Maquete;
  const { xz, metro } = projecao(f), aneis = f.geometry.coordinates.map((a) => a.map(([lo, la]) => xz(lo, la)));
  const marcos = await miniaturas(f.properties.id, xz, aneis[0]);
  /** o quadro da foto: a base no chão, o monumento para cima */
  const quadro = (m: (typeof marcos)[number], v: ReturnType<typeof vista>) => { const [x, y] = v.ver([m.x, m.z]); return { x: x - m.r, y: y + m.r * ACHATA - m.alto, pe: y + m.r * ACHATA, meio: y }; };

  // o giro que deixa o bairro maior no quadro; na dúvida, o mais perto de −25°
  let giro = vista(-25), k = 0, nota = 0, bb = [0, 0, 0, 0];
  for (let g = -60; g <= 60; g += 5) {
    const v = vista(g), b = caixa([...aneis[0].map(v.ver), ...marcos.flatMap((m): P[] => { const q = quadro(m, v); return [[q.x, q.y], [q.x + 2 * m.r, q.pe]]; })]), escala = Math.min((larg * 0.94) / (b[2] - b[0]), (alt * 0.9) / (b[3] - b[1] + ALTURA));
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

  const arvores = lugaresDasArvores(d, aneis[0], marcos, 420).map(({ x: ax, z, t, mata }) => {
    const r = 1.5 * t, [x, y] = giro.ver([ax, z]);
    return { y, svg: `<ellipse cx="${n(x + r * 0.7)}" cy="${n(y + 0.1)}" rx="${n(r * 1.1)}" ry="${n(r * 0.5)}" fill="#1f2599" opacity=".18"/><path d="M${n(x)} ${n(y)}v${n(-r * 1.4)}" stroke="#8a6f5a" stroke-width=".5"/><circle cx="${n(x)}" cy="${n(y - r * 1.8)}" r="${n(r)}" fill="${mata ? "#4f8f74" : "#5da263"}"/><circle cx="${n(x - r * 0.3)}" cy="${n(y - r * 2.1)}" r="${n(r * 0.55)}" fill="${mata ? "#6aa88c" : "#7dbb7e"}"/>` };
  });
  const maquetes = marcos.map((m) => {
    const q = quadro(m, giro), cx = q.x + m.r;
    return { y: q.meio, svg: `<ellipse cx="${n(cx + m.r * 0.05)}" cy="${n(q.meio + m.r * 0.07)}" rx="${n(m.r * 1.02)}" ry="${n(m.r * 1.02 * ACHATA)}" fill="#1f2599" opacity=".28"/><image x="${n(q.x)}" y="${n(q.y)}" width="${n(2 * m.r)}" height="${n(m.alto)}" href="${m.foto}"/>` };
  });
  const emPe = [...arvores, ...maquetes].sort((a, b) => a.y - b.y).map((o) => o.svg).join("");

  const w = larg / k, h = alt / k, x0 = (bb[0] + bb[2]) / 2 - w / 2, y0 = (bb[1] + bb[3] + ALTURA) / 2 - h / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" width="${larg}" height="${alt}"><defs><clipPath id="c"><path d="${contorno}" clip-rule="evenodd"/></clipPath><filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter></defs>`
    + `<path d="${contorno}" transform="translate(4 ${ALTURA + 5})" fill="#141a78" opacity=".55" filter="url(#b)"/>${paredes}<path d="${contorno}" fill="${TERRA}" fill-rule="evenodd"/>`
    + `<g clip-path="url(#c)"><g transform="${giro.matriz} scale(${1 / u})">${chao}${ruas}</g></g><path d="${contorno}" fill="none" stroke="#fff" stroke-width=".7" stroke-linejoin="round"/>${emPe}</svg>`;
}
