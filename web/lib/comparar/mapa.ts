import { parecidos, slug } from "../bairro";
import { BAIRROS, FORMAS, POR_NOME } from "../dados/bairros";
import { PRECOS } from "../dados/precos";
import type { Bairro, MapaBase } from "../dados/tipos";
import { nf1 } from "../formato";
import { caixa, dentro } from "../geo";
import { resumo, type Resumo } from "../resumo";
import { vizinhos } from "../vizinhos";
import { escrever, simplificar, type Ponto } from "./traco";
import chao from "@/public/dados/mapa_base.json";

/* O mapa do comparador, desenhado no build: contornos em inteiros numa folha de 1000 de largura, cerca de 26 m por unidade. */

/** um bairro no mapa; `x` e `y` são o ponto da placa e `vao`, a largura livre nele (para o nome caber) */
export type BairroMapa = [slug: string, nome: string, regional: number, d: string, x: number, y: number, vao: number];
export interface Par { rotulo: string; a: string; b: string }
export interface MapaCmp { alt: number; kmPorUnidade: number; bairros: BairroMapa[]; mar: string; agua: string; vias: string; pares: Par[] }

const LARG = 1000, GRAU_KM = 111.2, KX = Math.cos((-3.79 * Math.PI) / 180);
const [X0, Y0, X1, Y1] = caixa(FORMAS.flatMap((f) => f.geometry.coordinates[0]));
const K = LARG / ((X1 - X0) * KX), ALT = Math.ceil((Y1 - Y0) * K);
const naFolha = ([lo, la]: readonly number[]): Ponto => [(lo - X0) * KX * K, (Y1 - la) * K];

/** distância do ponto ao segmento */
function ateLado([x, y]: Ponto, [ax, ay]: Ponto, [bx, by]: Ponto): number {
  const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + k * dx - x, ay + k * dy - y);
}
/** O centro do bairro, se cair dentro dele e longe da borda; senão, o ponto mais folgado (bairro em forma de "C"). */
function miolo(anel: Ponto[]): Ponto {
  const [x0, y0, x1, y1] = caixa(anel), folga = ([x, y]: Ponto) => (dentro(x, y, anel) ? Math.min(...anel.slice(1).map((p, i) => ateLado([x, y], anel[i], p))) : -1);
  let area = 0, cx = 0, cy = 0, melhor: Ponto = [(x0 + x1) / 2, (y0 + y1) / 2];
  for (let i = 1; i < anel.length; i++) {
    const c = anel[i - 1][0] * anel[i][1] - anel[i][0] * anel[i - 1][1];
    area += c; cx += (anel[i - 1][0] + anel[i][0]) * c; cy += (anel[i - 1][1] + anel[i][1]) * c;
  }
  for (let a = 1; a < 14; a++) for (let b = 1; b < 14; b++) {
    const p: Ponto = [x0 + ((x1 - x0) * a) / 14, y0 + ((y1 - y0) * b) / 14];
    if (folga(p) > folga(melhor)) melhor = p;
  }
  const centro: Ponto = [cx / (3 * area), cy / (3 * area)];
  return folga(centro) > folga(melhor) * 0.5 ? centro : melhor;
}
/** largura do bairro na altura do ponto */
function vao(anel: Ponto[], [x, y]: Ponto): number {
  let e = -Infinity, d = Infinity;
  for (let i = 1; i < anel.length; i++) {
    const [ax, ay] = anel[i - 1], [bx, by] = anel[i];
    if (ay > y === by > y) continue;
    const c = ax + ((bx - ax) * (y - ay)) / (by - ay);
    if (c <= x) e = Math.max(e, c); else d = Math.min(d, c);
  }
  return Math.round(2 * Math.min(x - e, d - x));
}

const divisas = new Map(BAIRROS.map((p) => [p, vizinhos(p)]));
const vizinhosDe = (p: Bairro) => divisas.get(p)!;

/** pares para quem ainda não sabe por onde começar: todos saem dos dados */
function pares(): Par[] {
  const rs = FORMAS.map(resumo), extremos = (de: (r: Resumo) => number | null) => {
    const l = rs.filter((r) => de(r) != null).sort((a, b) => de(b)! - de(a)!);
    return [l[0], l[1], l[l.length - 1]];
  };
  const [rica, , pobre] = extremos((r) => r.renda), [caro, , barato] = extremos((r) => r.preco), [m1, m2] = extremos((r) => r.pop);
  // vizinhos de muro com a maior distância de renda
  let salto = 0, lado: [Bairro, Bairro] = [BAIRROS[0], BAIRROS[1]];
  for (const p of BAIRROS) for (const q of vizinhosDe(p)) {
    const v = p.renda_real_2022 / q.renda_real_2022;
    if (v > salto) { salto = v; lado = [p, q]; }
  }
  return [
    { rotulo: "A maior e a menor renda", a: rica.slug, b: pobre.slug },
    { rotulo: `Vizinhos, com renda ${nf1.format(salto)} vezes maior de um lado`, a: slug(lado[0].nome), b: slug(lado[1].nome) },
    { rotulo: "Os dois com mais moradores", a: m1.slug, b: m2.slug },
    { rotulo: "O m² mais caro e o mais barato", a: caro.slug, b: barato.slug },
  ];
}

export function mapaDoComparador(): MapaCmp {
  const b = chao as unknown as MapaBase, trocar = (l: [number, number][]) => l.map(([la, lo]) => naFolha([lo, la]));
  // o mar acaba logo depois da cidade; em tela larga a costa precisa seguir no mesmo rumo
  const costa = [[-4.3, -37.98], ...b.mar.map(([la, lo]) => [la, lo > -38 ? -36 : lo]), [-4.3, -36]] as [number, number][];
  const perto = (l: Ponto[], borda: number) => l.some(([x, y]) => x > -borda && x < LARG + borda && y > -borda && y < ALT + borda);
  const agua = b.agua.map((aneis) => trocar(aneis[0])).filter((l) => perto(l, 100)).filter((l) => { const c = caixa(l); return Math.max(c[2] - c[0], c[3] - c[1]) > 18; });
  return {
    alt: ALT, kmPorUnidade: GRAU_KM / K,
    bairros: POR_NOME.map((p) => {
      const anel = FORMAS.find((f) => f.properties === p)!.geometry.coordinates[0].map(naFolha), [x, y] = miolo(anel);
      return [slug(p.nome), p.nome, p.regional, escrever(simplificar(anel, 0.7)), Math.round(x), Math.round(y), vao(anel, [x, y])];
    }),
    mar: escrever(simplificar(trocar(costa), 1)),
    agua: agua.map((l) => escrever(simplificar(l, 2))).join(""),
    vias: b.vias.map(trocar).filter((l) => perto(l, 0)).map((l) => escrever(simplificar(l, 1.2), false)).join(""),
    pares: pares(),
  };
}

/** o que o comparador baixa depois de abrir; o desenho do bairro já veio na página */
export interface Dado extends Omit<Resumo, "forma" | "faixa" | "notaRenda" | "pop2010" | "varRenda" | "varSaneamento" | "pracas"> {
  area: number; vizinhos: string[]; parecidos: string[];
}
export const dados = (): Dado[] => FORMAS.map((f) => {
  const { forma: _f, faixa: _x, notaRenda: _n, pop2010: _p, varRenda: _r, varSaneamento: _s, pracas: _q, ...r } = resumo(f), p = f.properties;
  return { ...r, area: p.area_km2, vizinhos: vizinhosDe(p).map((q) => slug(q.nome)), parecidos: parecidos(p, 4).map((q) => slug(q.nome)) };
});
