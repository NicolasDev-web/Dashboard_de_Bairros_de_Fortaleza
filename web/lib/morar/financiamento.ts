/* O teto do imóvel. Fica separado das contas porque a página inicial usa só isto, sem baixar os dados do quiz. */

/** parcela de até 30% da renda, 30 anos, tabela Price */
const JUROS_ANO = 0.105, PRESTACOES = 360, COMPROMETE = 0.30;
const JUROS_MES = Math.pow(1 + JUROS_ANO, 1 / 12) - 1;

export function teto(renda: number, entrada: number) {
  const i = JUROS_MES, parcela = renda * COMPROMETE;
  return { parcela, total: (parcela * (1 - Math.pow(1 + i, -PRESTACOES))) / i + entrada };
}
/** o caminho inverso: a renda que faz um imóvel deste valor caber, arredondada para cima de 50 em 50 */
export const rendaPara = (valor: number, entrada: number): number =>
  Math.ceil(Math.max(0, valor - entrada) / (teto(1, 0).total) / 50) * 50;

export type Situacao = "cabe" | "limite" | "fora" | "sem_preco";
/** razão entre o teto e o preço mediano: se o teto cobre pelo menos 85% do preço, ainda é "no limite" */
export const situacao = (razao: number): Situacao => (razao >= 1 ? "cabe" : razao >= 0.85 ? "limite" : "fora");

/** o ponto de partida do quiz, na página inicial e na própria */
export const PADRAO = { renda: 6000, entrada: 30000, quartos: "2" as const };
