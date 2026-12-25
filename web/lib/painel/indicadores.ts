import { indice, type Eixo, type Pesos } from "../bairro";
import { BAIRROS } from "../dados/bairros";
import type { Ano, Bairro } from "../dados/tipos";
import { css, rampa } from "../dom";
import { nf0, nf1, reais, sinal } from "../formato";

export type { Eixo, Pesos } from "../bairro";
export type Indicador = "indice" | Eixo | "evolucao";

interface Definicao {
  /** varia com o ano do censo */
  anual: boolean; divergente?: boolean;
  /** ordem do ranking: maior = melhor (na evolução, a variação em pontos) */
  nota(p: Bairro, a: Ano): number;
  /** o que pinta o mapa, na unidade da legenda */
  valor(p: Bairro, a: Ano): number;
  texto(p: Bairro, a: Ano): string;
  legenda(a: Ano): string;
  /** arredonda os cortes das classes e os escreve na legenda */
  passo: number; corte(v: number): string;
}

/** corte de cada classe: a cor `i` vai de `cortes[i - 1]` até `cortes[i]` */
export interface Escala { cor(p: Bairro): string; escuro(p: Bairro): boolean; cores: string[]; cortes: string[] }

export function criarIndicadores(pesos: Pesos) {
  const RAMPA = rampa(), VINHO = rampa("v");
  const DEF: Record<Indicador, Definicao> = {
    indice: { anual: false, nota: (p) => indice(p, pesos), valor: (p) => indice(p, pesos), texto: (p) => nf0.format(indice(p, pesos)), legenda: () => "Índice, de 0 a 100", passo: 1, corte: nf0.format },
    renda: { anual: true, nota: (p, a) => p[`score_renda_${a}`], valor: (p, a) => p[`renda_real_${a}`], texto: (p, a) => reais(p[`renda_real_${a}`]), legenda: (a) => `Renda média do responsável, ${a} (em mil reais de 2022)`, passo: 100, corte: (v) => nf1.format(v / 1000) },
    saneamento: { anual: true, nota: (p, a) => p[`saneamento_${a}`], valor: (p, a) => p[`saneamento_${a}`], texto: (p, a) => nf0.format(p[`saneamento_${a}`]) + "%", legenda: (a) => `Casas com esgoto em rede, ${a} (%)`, passo: 1, corte: nf0.format },
    seguranca: { anual: false, nota: (p) => p.score_seguranca, valor: (p) => p.cvli_pond, texto: (p) => nf1.format(p.cvli_pond) + " mortes", legenda: () => "Mortes violentas por 100 mil, por área de segurança (2019–2025)", passo: 1, corte: nf0.format },
    evolucao: { anual: false, divergente: true, nota: (p) => p.var_indice_socio, valor: (p) => p.var_indice_socio, texto: (p) => sinal(p.var_indice_socio, nf1.format) + " pts", legenda: () => "Mudança em renda e saneamento, 2010 a 2022 (pontos)", passo: 1, corte: (v) => sinal(v, nf0.format) },
  };
  // evolução: laranja = perda, cinza = estável, azul = ganho
  const CORTES_EVO = [-2, 2, 10, 20];
  const CORES_EVO = [css("--perda"), css("--neutro"), RAMPA[1], RAMPA[3], RAMPA[5]];

  /** 6 classes com mais ou menos a mesma quantidade de bairros. Em intervalos iguais, 67 dos 121 caíam na mesma cor em
      saneamento. Em renda e saneamento a régua junta 2010 e 2022, para os anos se compararem. */
  function escala(ind: Indicador, ano: Ano): Escala {
    const d = DEF[ind];
    let cortes = CORTES_EVO, cores = CORES_EVO;
    if (!d.divergente) {
      const vals = (d.anual ? BAIRROS.flatMap((p) => [d.valor(p, "2010"), d.valor(p, "2022")]) : BAIRROS.map((p) => d.valor(p, ano))).sort((a, b) => a - b);
      cortes = [1, 2, 3, 4, 5].map((k) => Math.round(vals[Math.round((k / 6) * (vals.length - 1))] / d.passo) * d.passo);
      cores = ind === "seguranca" ? VINHO : RAMPA;
      // índice muito espremido pelos pesos: cortes iguais viram um só
      const unicos = [...new Set(cortes)];
      if (unicos.length < cortes.length) { cortes = unicos; cores = cores.slice(cores.length - unicos.length - 1); }
    }
    const classe = (p: Bairro) => { const v = d.valor(p, ano); return cortes.filter((c) => v >= c).length; };
    return {
      cor: (p) => cores[classe(p)],
      escuro: (p) => (d.divergente ? classe(p) >= 3 : classe(p) + (6 - cores.length) >= 2),
      cores, cortes: cortes.map(d.corte),
    };
  }
  return { DEF, escala };
}
