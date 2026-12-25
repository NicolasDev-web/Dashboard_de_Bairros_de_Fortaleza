import { CIDADE, faixa, PESOS_IGUAIS, indice, posicao, slug } from "./bairro";
import { FORMAS } from "./dados/bairros";
import { EQUIP } from "./dados/equipamentos";
import { LINHAS } from "./dados/linhas";
import { PRACAS } from "./dados/pracas";
import { PRECOS } from "./dados/precos";
import { TRANSPORTE as T } from "./dados/transporte";
import type { Bairro, FormaBairro } from "./dados/tipos";
import { contorno } from "./geo";

/** o que a página do bairro e o comparador mostram; roda no build */
export interface Resumo {
  id: number; nome: string; slug: string; regional: number; ais: string; bairrosNaAis: number;
  pop: number; pop2010: number; densidade: number;
  indice: number; pos: number; faixa: [number, number];
  renda: number; notaRenda: number; saneamento: number; mortes: number; roubos: number;
  varRenda: number; varSaneamento: number;
  /** preço mediano do m² nos anúncios; null com amostra pequena */
  preco: number | null; anuncios: number;
  centro: number | null; linhas: number; hospital: number | null;
  pracas: number | null; pracaPorMorador: number | null;
  /** contorno para um viewBox de 100 × 100 */
  forma: string;
}
export type Cidade = typeof CIDADE & { preco: number };
export const cidade = (): Cidade => ({ ...CIDADE, preco: PRECOS.cidade_resumo.mediana });

export const minutosAteOCentro = (p: Bairro): number | null => T.tempos[`b${p.id}`]?.[1][T.destinos.indexOf("p_centro")] ?? null;

export function resumo(f: FormaBairro): Resumo {
  const p = f.properties, x = PRECOS.bairros[p.id]?.todos, q = PRACAS.bairros[p.id];
  return {
    id: p.id, nome: p.nome, slug: slug(p.nome), regional: p.regional, ais: p.ais, bairrosNaAis: p.n_bairros_ais,
    pop: p.pop_2022, pop2010: p.pop_2010, densidade: p.densidade_2022,
    indice: Math.round(indice(p, PESOS_IGUAIS) * 10) / 10, pos: posicao(p, PESOS_IGUAIS), faixa: faixa(p),
    renda: Math.round(p.renda_real_2022), notaRenda: p.score_renda_2022, saneamento: p.saneamento_2022, mortes: p.cvli_pond, roubos: p.cvp,
    varRenda: p.var_renda_real_pct, varSaneamento: p.var_saneamento_pp,
    preco: x && x.n >= PRECOS.min_amostra.bairro ? x.mediana : null, anuncios: x?.n ?? 0,
    centro: minutosAteOCentro(p), linhas: LINHAS.bairros[p.id]?.linhas.length ?? 0, hospital: EQUIP.bairros[p.id]?.dist_hospital_km ?? null,
    pracas: q?.n ?? null, pracaPorMorador: q?.m2_hab ?? null,
    forma: contorno(f),
  };
}
export const RESUMOS = (): Resumo[] => FORMAS.map(resumo);
