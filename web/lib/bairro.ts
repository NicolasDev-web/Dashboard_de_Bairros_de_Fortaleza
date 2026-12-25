import { BAIRROS, DADOS } from "./dados/bairros";
import type { Bairro } from "./dados/tipos";
import { nf0, semAcento } from "./formato";

/* O que se diz de um bairro em qualquer parte do site: endereço, posição, frase-síntese, parecidos. */

export type Eixo = "renda" | "saneamento" | "seguranca";
export type Pesos = Record<Eixo, number>;
export const PESOS_IGUAIS: Pesos = { renda: 1, saneamento: 1, seguranca: 1 };

export const slug = (nome: string): string => semAcento(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const POR_SLUG = new Map(BAIRROS.map((p) => [slug(p.nome), p]));
export const paginaDo = (p: Bairro): string => `/bairro/${slug(p.nome)}`;

/** média ponderada das três notas; com tudo em zero, vale o peso igual */
export function indice(p: Bairro, w: Pesos): number {
  const soma = w.renda + w.saneamento + w.seguranca;
  if (!soma) return indice(p, PESOS_IGUAIS);
  return (w.renda * p.score_renda_2022 + w.saneamento * p.score_saneamento_2022 + w.seguranca * p.score_seguranca) / soma;
}
export const posicao = (p: Bairro, w: Pesos): number => {
  const v = indice(p, w);
  return BAIRROS.filter((q) => indice(q, w) > v).length + 1;
};

/* Os três eixos somam 100%, e cada um vai de 20% a 60%, de 10 em 10: 15 combinações. */
export const FAIXA_PESOS: [number, number] = [20, 60];
let faixas: Map<number, [number, number]> | null = null;
/** melhor e pior posição do bairro entre as combinações de peso */
export function faixa(p: Bairro): [number, number] {
  if (!faixas) {
    faixas = new Map(BAIRROS.map((q) => [q.id, [121, 1]]));
    for (let r = 2; r <= 6; r++) for (let s = 2; r + s <= 8; s++) {
      const w: Pesos = { renda: r, saneamento: s, seguranca: 10 - r - s };
      const notas = BAIRROS.map((q) => indice(q, w)).sort((a, b) => b - a);
      for (const q of BAIRROS) {
        const f = faixas.get(q.id)!, pos = notas.indexOf(indice(q, w)) + 1;
        f[0] = Math.min(f[0], pos); f[1] = Math.max(f[1], pos);
      }
    }
  }
  return faixas.get(p.id)!;
}

const [LMIN, LMAX] = DADOS.meta.renda_log_min_max;
/** nota de renda (0 a 100) de um valor em reais de 2022, e o inverso */
export const notaDaRenda = (v: number): number => Math.max(0, Math.min(100, (100 * (Math.log(v) - LMIN)) / (LMAX - LMIN)));

const POP = BAIRROS.reduce((a, p) => a + p.pop_2022, 0);
export const CIDADE = {
  renda: DADOS.cidade.renda_2022_oficial,
  saneamento: DADOS.cidade.saneamento_2022,
  /** mesma medida da ficha (2019 a 2025, com mais peso nos anos recentes), média dos bairros pela população */
  mortes: BAIRROS.reduce((a, p) => a + p.cvli_pond * p.pop_2022, 0) / POP,
};
export const PIOR_TAXA = Math.max(...BAIRROS.map((p) => p.cvli_pond));

/** os três eixos na mesma régua: `v` é o bairro e `media` a cidade, de 0 a 100 da largura da barra */
export function eixos(p: Bairro) {
  return {
    renda: { v: p.score_renda_2022, media: notaDaRenda(CIDADE.renda) },
    saneamento: { v: p.saneamento_2022, media: CIDADE.saneamento },
    violencia: { v: (p.cvli_pond / PIOR_TAXA) * 100, media: (CIDADE.mortes / PIOR_TAXA) * 100 },
  };
}

const TAXAS = [...new Map(BAIRROS.map((p) => [p.ais, p.cvli_pond])).values()].sort((a, b) => a - b);
/** uma frase com o que mais define o bairro nos três eixos */
export function sintese(p: Bairro): string {
  const pr = BAIRROS.filter((q) => q.renda_real_2022 > p.renda_real_2022).length + 1, n = BAIRROS.length;
  const renda = pr === 1 ? "A maior renda da cidade" : pr <= 10 ? "Uma das dez maiores rendas da cidade" : pr <= 40 ? "Renda acima da maioria dos bairros"
    : pr <= 81 ? "Renda no meio da lista dos bairros" : pr <= n - 10 ? "Renda abaixo da maioria dos bairros" : pr < n ? "Uma das dez menores rendas da cidade" : "A menor renda da cidade";
  const s = p.saneamento_2022, dez = Math.round(s / 10);
  const esgoto = s >= 95 ? "esgoto em rede em quase todas as casas" : dez >= 7 ? `esgoto em rede em ${dez} de cada 10 casas`
    : dez >= 2 ? `só ${dez} de cada 10 casas com esgoto em rede` : "quase nenhuma casa com esgoto em rede";
  const a = TAXAS.indexOf(p.cvli_pond), u = TAXAS.length - 1;
  const area = a === 0 ? "na área de segurança com menos mortes violentas" : a <= 2 ? "numa das áreas com menos mortes violentas"
    : a === u ? "na área de segurança com mais mortes violentas" : a >= u - 2 ? "numa das áreas com mais mortes violentas" : "numa área de violência perto da média";
  return `${renda}, ${esgoto}, ${area}.`;
}

/** bairros com renda, saneamento e segurança mais próximos, do mais parecido ao menos */
export function parecidos(p: Bairro, n = 3): Bairro[] {
  const d = (q: Bairro) => Math.hypot(q.score_renda_2022 - p.score_renda_2022, q.score_saneamento_2022 - p.score_saneamento_2022, q.score_seguranca - p.score_seguranca);
  return BAIRROS.filter((q) => q !== p).sort((a, b) => d(a) - d(b)).slice(0, n);
}
export const textoFaixa = ([a, b]: [number, number]): string =>
  a === b ? `Fica em ${a}º com qualquer peso de ${FAIXA_PESOS[0]}% a ${FAIXA_PESOS[1]}% por eixo.`
    : `Vai de ${a}º a ${b}º conforme o peso de cada eixo (de ${FAIXA_PESOS[0]}% a ${FAIXA_PESOS[1]}%).`;
export const textoAis = (p: Bairro): string =>
  `A violência é medida por área de segurança: o valor da ${p.ais} vale para os ${nf0.format(p.n_bairros_ais)} bairros dela. É a média de 2019 a 2025, com mais peso nos anos recentes.`;
