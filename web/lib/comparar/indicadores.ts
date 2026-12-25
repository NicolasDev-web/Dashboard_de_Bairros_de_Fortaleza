import { nf0, nf1, nfAte2, plural, reais, tempo } from "../formato";
import type { Cidade } from "../resumo";
import type { Dado } from "./mapa";

/* Os 12 números do comparador, agrupados pela pergunta de quem vai morar, e o que se diz deles. */

export type Grupo = "dinheiro" | "seguranca" | "dia" | "bairro";
export const GRUPOS: [Grupo, string][] = [["dinheiro", "Dinheiro"], ["seguranca", "Segurança"], ["dia", "Dia a dia"], ["bairro", "O bairro"]];

export interface Indicador {
  id: string; grupo: Grupo; nome: string; de(r: Dado): number | null; texto(v: number): string;
  /** 1 = mais é melhor, -1 = menos é melhor, 0 = só informa */
  bom: 1 | -1 | 0;
  /** média da cidade, na mesma medida */
  cidade?(c: Cidade): number;
  falta?(r: Dado): string; violencia?: boolean; nota?: string;
  /** como se diz que o valor é mais alto que em outros bairros; sem ele, "maior" */
  mais?: string;
  /** a posição que já vem pronta: a do índice */
  pos?(r: Dado): number;
  /** arredonda os cortes do mapa; `mil` escreve a legenda em milhares */
  passo: number; mil?: boolean;
}
const AIS = "valor da área de segurança (AIS) inteira";
export const INDICADORES: Indicador[] = [
  { id: "renda", grupo: "dinheiro", nome: "Renda por mês", de: (r) => r.renda, texto: reais, bom: 1, cidade: (c) => c.renda, nota: "média da pessoa responsável pela casa, Censo 2022", passo: 100, mil: true },
  { id: "preco", grupo: "dinheiro", nome: "Preço do m²", de: (r) => r.preco, texto: reais, bom: -1, cidade: (c) => c.preco, falta: (r) => (r.anuncios ? `só ${r.anuncios} ${plural(r.anuncios, "anúncio")}` : "sem anúncios"), nota: "mediana dos anúncios", mais: "mais caro", passo: 100, mil: true },
  { id: "mortes", grupo: "seguranca", nome: "Mortes violentas por 100 mil", de: (r) => r.mortes, texto: (v) => nf1.format(v), bom: -1, cidade: (c) => c.mortes, violencia: true, nota: AIS, passo: 1 },
  { id: "roubos", grupo: "seguranca", nome: "Roubos por 100 mil", de: (r) => r.roubos, texto: (v) => nf0.format(v), bom: -1, violencia: true, nota: AIS, passo: 10 },
  { id: "centro", grupo: "dia", nome: "Ônibus ao Centro", de: (r) => r.centro, texto: tempo, bom: -1, falta: () => "sem rota em 2h30", nota: "estimativa, saindo de manhã", mais: "mais longo", passo: 1 },
  { id: "linhas", grupo: "dia", nome: "Linhas de ônibus e metrô", de: (r) => r.linhas, texto: (v) => nf0.format(v), bom: 1, nota: "com parada no bairro ou a até 300 m", mais: "mais linhas", passo: 1 },
  { id: "hospital", grupo: "dia", nome: "Hospital mais perto", de: (r) => r.hospital, texto: (v) => `${nf1.format(v)} km`, bom: -1, falta: () => "sem dado", nota: "do centro do bairro, em linha reta", mais: "mais longe", passo: 0.1 },
  { id: "pracas", grupo: "dia", nome: "Praças por morador", de: (r) => r.pracaPorMorador ?? 0, texto: (v) => `${nfAte2.format(v)} m²`, bom: 1, mais: "mais", passo: 0.1 },
  { id: "indice", grupo: "bairro", nome: "Índice, de 0 a 100", de: (r) => r.indice, texto: (v) => nf0.format(v), bom: 1, pos: (r) => r.pos, nota: "renda, esgoto e segurança com o mesmo peso", passo: 1 },
  { id: "esgoto", grupo: "bairro", nome: "Casas com esgoto em rede", de: (r) => r.saneamento, texto: (v) => `${nf0.format(v)}%`, bom: 1, cidade: (c) => c.saneamento, passo: 1 },
  { id: "pop", grupo: "bairro", nome: "Moradores", de: (r) => r.pop, texto: (v) => nf0.format(v), bom: 0, mais: "mais gente", passo: 1000, mil: true },
  { id: "densidade", grupo: "bairro", nome: "Moradores por km²", de: (r) => r.densidade, texto: (v) => nf0.format(v), bom: 0, passo: 100, mil: true },
];
export const indicador = (id: string): Indicador => INDICADORES.find((x) => x.id === id)!;

/** Que lado é mais favorável a quem vai morar: -1 = a, 1 = b, 0 = nenhum. Compara o que está escrito: valores que aparecem
    iguais não têm lado melhor. */
export function lado(l: Indicador, a: Dado, b: Dado): -1 | 0 | 1 {
  const va = l.de(a), vb = l.de(b);
  if (!l.bom || va == null || vb == null || l.texto(va) === l.texto(vb)) return 0;
  return (vb - va) * l.bom > 0 ? 1 : -1;
}

/** Quantos valores da cidade ficam abaixo do bairro. Na violência, conta as áreas de segurança, não os bairros. */
export function entreTodos(l: Indicador, r: Dado, todos: Dado[]): string {
  const v = l.de(r);
  if (v == null) return "";
  if (l.pos) return `${l.pos(r)}º de ${todos.length}`;
  const lista = (l.violencia ? [...new Map(todos.map((q) => [q.ais, q])).values()] : todos).map(l.de).filter((x) => x != null), n = lista.length;
  const abaixo = lista.filter((x) => x < v).length, acima = lista.filter((x) => x > v).length;
  if (!acima) return abaixo === n - 1 ? "o maior da cidade" : "entre os maiores da cidade";
  if (!abaixo) return acima === n - 1 ? "o menor da cidade" : "entre os menores da cidade";
  return l.violencia ? `maior que em ${abaixo} das ${n} áreas` : `${l.mais ?? "maior"} que em ${abaixo} ${n < todos.length ? `de ${n}` : "bairros"}`;
}

export interface Classes { cortes: number[]; min: number; max: number; de(r: Dado): number | null }
/** até 6 classes com mais ou menos a mesma quantidade de bairros, como no mapa da página inicial; null = sem dado */
export function classes(l: Indicador, todos: Dado[]): Classes {
  const v = todos.map(l.de).filter((x) => x != null).sort((a, b) => a - b), min = v[0], max = v[v.length - 1];
  const redondo = (x: number) => Math.round(Math.round(x / l.passo) * l.passo * 100) / 100;
  const cortes = [...new Set([1, 2, 3, 4, 5].map((k) => redondo(v[Math.round((k / 6) * (v.length - 1))])))].filter((c) => c > min && c <= max);
  return { cortes, min, max, de: (r) => { const x = l.de(r); return x == null ? null : cortes.filter((c) => x >= c).length; } };
}

/** frase do que separa os dois, em pedaços: um bairro no meio vira o nome dele, na cor dele */
export interface Frase { ind: string; partes: (string | Dado)[] }
/** O que mais separa os dois, em até três frases. A ordem é a distância entre eles na fila dos bairros da cidade, que
    vale para qualquer medida; diferença pequena não vira frase. */
export function diferencas(a: Dado, b: Dado, todos: Dado[]): Frase[] {
  const achadas: (Frase & { salto: number })[] = [];
  const maior = (de: (r: Dado) => number) => (de(a) >= de(b) ? [a, b] : [b, a]);
  const por = (ind: string, partes: Frase["partes"]) => {
    const l = indicador(ind), v = todos.map(l.de).filter((x) => x != null), abaixo = (r: Dado) => v.filter((x) => x < l.de(r)!).length;
    achadas.push({ ind, partes, salto: Math.abs(abaixo(a) - abaixo(b)) / v.length });
  };
  const [r1, r2] = maior((r) => r.renda), razao = r1.renda / r2.renda;
  if (razao >= 1.1) por("renda", ["A renda em ", r1, " é ", ...(razao >= 1.95 ? [`${nf1.format(razao)} vezes a de `, r2] : [`${nf0.format((razao - 1) * 100)}% maior`]), "."]);
  if (a.preco && b.preco) {
    const [caro, barato] = maior((r) => r.preco!), d = (1 - barato.preco! / caro.preco!) * 100;
    if (d >= 5) por("preco", ["O m² em ", barato, ` custa ${nf0.format(d)}% menos.`]);
  }
  if (a.ais !== b.ais) {
    const [mais, menos] = maior((r) => r.mortes), d = (1 - menos.mortes / mais.mortes) * 100;
    if (d >= 10) por("mortes", ["A área de ", menos, ` tem ${nf0.format(d)}% menos mortes violentas.`]);
  }
  const [s1, s2] = maior((r) => r.saneamento);
  if (s1.saneamento - s2.saneamento >= 10) por("esgoto", [`O esgoto em rede chega a ${nf0.format(s1.saneamento)}% das casas em `, s1, ` e a ${nf0.format(s2.saneamento)}% em `, s2, "."]);
  if (a.centro != null && b.centro != null) {
    const [longe, perto] = maior((r) => r.centro!), d = longe.centro! - perto.centro!;
    if (d >= 10) por("centro", ["De ônibus, ", perto, ` fica ${tempo(d)} mais perto do Centro.`]);
  }
  achadas.sort((x, y) => y.salto - x.salto);
  // na mesma área de segurança não há o que comparar, e isso precisa ser dito
  if (a.ais === b.ais) return [...achadas.slice(0, 2), { ind: "mortes", partes: [`Os dois ficam na ${a.ais}, então a taxa de violência é a mesma.`] }];
  return achadas.slice(0, 3);
}
