import { BAIRROS, DADOS } from "../dados/bairros";
import type { Ano, Bairro } from "../dados/tipos";
import { css, rampa } from "../dom";
import { nf0, nf1, reais, sinal } from "../formato";

export type Eixo = "renda" | "saneamento" | "seguranca";
export type Pesos = Record<Eixo, number>;
export type Indicador = "indice" | Eixo | "evolucao";

/** média ponderada das três notas; com tudo em zero, vale o peso igual */
export function indice(p: Bairro, w: Pesos): number {
  const soma = w.renda + w.saneamento + w.seguranca;
  if (!soma) return (p.score_renda_2022 + p.score_saneamento_2022 + p.score_seguranca) / 3;
  return (w.renda * p.score_renda_2022 + w.saneamento * p.score_saneamento_2022 + w.seguranca * p.score_seguranca) / soma;
}

interface Definicao {
  /** varia com o ano do censo */
  anual: boolean; divergente?: boolean;
  /** 0 a 100, maior = melhor (na evolução, a variação em pontos) */
  nota(p: Bairro, a: Ano): number;
  /** valor na unidade original */
  texto(p: Bairro, a: Ano): string;
  legenda(a: Ano): string;
}

const [LMIN, LMAX] = DADOS.meta.renda_log_min_max;
const rendaDaNota = (s: number) => Math.exp(LMIN + (s / 100) * (LMAX - LMIN)); // inverso da nota, para rotular em reais

export function criarIndicadores(pesos: Pesos) {
  const RAMPA = rampa();
  const DEF: Record<Indicador, Definicao> = {
    indice: { anual: false, nota: (p) => indice(p, pesos), texto: (p) => nf0.format(indice(p, pesos)), legenda: () => "Índice (0 a 100)" },
    renda: { anual: true, nota: (p, a) => p[`score_renda_${a}`], texto: (p, a) => reais(p[`renda_real_${a}`]), legenda: (a) => `Renda média do responsável, ${a} (R$ de 2022)` },
    saneamento: { anual: true, nota: (p, a) => p[`saneamento_${a}`], texto: (p, a) => nf0.format(p[`saneamento_${a}`]) + "%", legenda: (a) => `Domicílios com esgoto em rede, ${a}` },
    seguranca: { anual: false, nota: (p) => p.score_seguranca, texto: (p) => nf1.format(p.cvli_pond) + " mortes", legenda: () => "Segurança da AIS (mortes violentas por 100 mil, 2019–2025)" },
    evolucao: { anual: false, divergente: true, nota: (p) => p.var_indice_socio, texto: (p) => sinal(p.var_indice_socio, nf1.format) + " pts", legenda: () => "Mudança em renda e saneamento, 2010 → 2022 (pontos)" },
  };
  // evolução: laranja = perda, cinza = estável, azul = ganho
  const CORTES_EVO = [-2, 2, 10, 20];
  const CORES_EVO = [css("--perda"), css("--neutro"), RAMPA[1], RAMPA[3], RAMPA[5]];

  /** 6 classes de intervalos iguais; em renda e saneamento a régua cobre 2010 e 2022 juntos, para os anos se compararem */
  function escala(ind: Indicador) {
    const d = DEF[ind];
    const vals = d.anual ? BAIRROS.flatMap((p) => [d.nota(p, "2010"), d.nota(p, "2022")]) : BAIRROS.map((p) => d.nota(p, "2022"));
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const cor = d.divergente
      ? (v: number) => { const i = CORTES_EVO.findIndex((c) => v < c); return CORES_EVO[i === -1 ? CORTES_EVO.length : i]; }
      : (v: number) => RAMPA[Math.max(0, Math.min(5, Math.floor(((v - lo) / (hi - lo || 1)) * 6)))];
    const rotulo = ind === "renda" ? (s: number) => reais(Math.round(rendaDaNota(s) / 100) * 100)
      : ind === "saneamento" ? (s: number) => nf0.format(s) + "%"
      : ind === "seguranca" ? (s: number) => (s < 50 ? "pior" : "melhor") + " AIS"
      : (s: number) => nf0.format(s);
    return {
      cor, cores: d.divergente ? CORES_EVO : RAMPA,
      rotulos: d.divergente ? ["perdeu", "estável", "ganhou muito"] : [rotulo(lo), rotulo(hi)],
    };
  }
  return { DEF, escala };
}
