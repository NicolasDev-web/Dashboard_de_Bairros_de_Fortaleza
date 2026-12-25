import { BAIRROS } from "../dados/bairros";
import { EQUIP } from "../dados/equipamentos";
import { PRACAS } from "../dados/pracas";
import { PRECOS } from "../dados/precos";
import { STRAVA } from "../dados/rotas";
import { TRANSPORTE } from "../dados/transporte";
import type { Bairro, EquipBairro, Quartos } from "../dados/tipos";
import { nf0, plural } from "../formato";
import { PADRAO, situacao, teto, type Situacao } from "./financiamento";
import type { Icone } from "./icones";

/* As contas do "Onde morar": orçamento, nota de cada critério e compatibilidade. Não mexe na tela. */

// ---------- critérios: toda nota vira a posição do bairro entre os 121 (0 a 100) ----------
export type Posicoes = Map<number, number>;
function posicoes(fn: (p: Bairro) => number | null): Posicoes {
  const pares = BAIRROS.flatMap((p) => { const v = fn(p); return v != null && Number.isFinite(v) ? [[p.id, v] as const] : []; }).sort((a, b) => a[1] - b[1]);
  const m: Posicoes = new Map(), n = pares.length;
  for (let i = 0; i < n;) {
    let j = i;
    while (j + 1 < n && pares[j + 1][1] === pares[i][1]) j++;
    const pos = (((i + j) / 2 + 1) / n) * 100; // empate recebe a posição média
    for (let k = i; k <= j; k++) m.set(pares[k][0], pos);
    i = j + 1;
  }
  return m;
}
const equip = (k: keyof EquipBairro) => (p: Bairro) => EQUIP.bairros[p.id]?.[k] ?? null;

// lazer: 60% OpenStreetMap, 20% m² de praça por morador (URBIFOR), 20% Strava. Bairro sem praça no cadastro fica sem
// essa parte (não leva zero: pode ser só falta de cadastro) e os pesos se redistribuem.
const PRACAS_POS = posicoes((p) => { const q = PRACAS.bairros[p.id]; return q?.n ? q.m2_hab : null; });
function lazer(p: Bairro): number | null {
  const s = STRAVA.bairros[p.id];
  const partes = ([[equip("lazer")(p), 0.6], [PRACAS_POS.get(p.id), 0.2], [s ? (s[0] + s[1]) / 2 : null, 0.2]] as const)
    .flatMap(([v, w]) => (v == null ? [] : [[v, w]]));
  return partes.length ? partes.reduce((t, [v, w]) => t + v * w, 0) / partes.reduce((t, [, w]) => t + w, 0) : null;
}

export interface Criterio { id: string; nome: string; icone: Icone; pos: Posicoes }
export interface Pergunta extends Criterio { pergunta: string; detalhe: string; /** o que quer dizer pixel pequeno e pixel grande */ escala: [string, string] }
export const CRITERIOS: Pergunta[] = [
  {
    id: "seguranca", nome: "Segurança", icone: "escudo",
    pergunta: "Quanto pesa a segurança na sua escolha?",
    detalhe: "Mortes violentas por habitante na área de segurança (AIS) do bairro, da SSPDS: 2019 a 2025, com peso maior nos anos recentes. O valor é o mesmo para todos os bairros de uma AIS.",
    escala: ["menos seguro", "mais seguro"], pos: posicoes((p) => p.score_seguranca),
  },
  {
    id: "saude", nome: "Saúde", icone: "cruz",
    pergunta: "E ter hospital e posto de saúde por perto?",
    detalhe: "Distância até o hospital mais próximo e clínicas e postos no bairro e a 500 m dele (OpenStreetMap).",
    escala: ["saúde longe", "saúde perto"], pos: posicoes(equip("saude")),
  },
  {
    id: "lazer", nome: "Lazer", icone: "arvore",
    pergunta: "Parques, praças, praia e cultura importam?",
    detalhe: "Parques, quadras, academias, teatros, cinemas, shoppings e praia por perto (OpenStreetMap), área de praças por morador (URBIFOR, 2019) e o movimento de corrida e pedal do Strava.",
    escala: ["menos lazer", "mais lazer"], pos: posicoes(lazer),
  },
  {
    id: "infra", nome: "Infraestrutura", icone: "gota",
    pergunta: "Saneamento e serviços básicos são prioridade?",
    detalhe: "Esgoto em rede, água encanada e coleta de lixo nos domicílios (Censo 2022).",
    escala: ["pior rede", "melhor rede"], pos: posicoes((p) => (p.score_saneamento_2022 + p.agua_2022 + p.lixo_2022) / 3),
  },
  {
    id: "mobilidade", nome: "Mobilidade", icone: "onibus",
    pergunta: "Quanto importa se locomover sem carro?",
    detalhe: "Paradas de ônibus, estações de metrô e VLT e quilômetros de ciclovia por perto (OpenStreetMap).",
    escala: ["menos transporte", "mais transporte"], pos: posicoes(equip("mobilidade")),
  },
  {
    id: "escolas", nome: "Escolas", icone: "livro",
    pergunta: "Escola, creche ou faculdade perto de casa?",
    detalhe: "Escolas, creches, faculdades e universidades no bairro e a 500 m dele (OpenStreetMap).",
    escala: ["menos escolas", "mais escolas"], pos: posicoes(equip("escolas")),
  },
  {
    id: "comercio", nome: "Comércio", icone: "sacola",
    pergunta: "E o comércio do dia a dia?",
    detalhe: "Supermercados, mercadinhos, padarias e farmácias por perto (OpenStreetMap).",
    escala: ["menos comércio", "mais comércio"], pos: posicoes(equip("comercio")),
  },
];
export const DENSIDADE = posicoes((p) => p.densidade_2022);
export const INDICE = posicoes((p) => p.indice);

/** colocação do bairro num critério, de 1 a 121; quem empata fica com a mesma. null = sem dado */
export function colocacao(pos: Posicoes, id: number): number | null {
  const v = pos.get(id);
  if (v == null) return null;
  let n = 1;
  for (const x of pos.values()) if (x > v) n++;
  return n;
}

export const NIVEIS = [
  { rotulo: "Não importa", peso: 0, nota: "fica fora da conta" },
  { rotulo: "Pouco", peso: 1, nota: "conta um pouco" },
  { rotulo: "Importa", peso: 2, nota: "pesa bastante" },
  { rotulo: "Essencial", peso: 4, nota: "não abro mão" },
];
const ESSENCIAL = 3;
export const RITMO = [
  { rotulo: "Bem tranquilo", v: -1, nota: "menos gente por quarteirão" },
  { rotulo: "Tanto faz", v: 0, nota: "não entra na conta" },
  { rotulo: "Movimentado", v: 1, nota: "vida na rua, mais densidade" },
];

// ---------- trajeto: tempo de ônibus até onde a pessoa vai todo dia ----------
const NOME_DESTINO = new Map([
  ...BAIRROS.map((p) => [`b${p.id}`, p.nome] as const),
  ...TRANSPORTE.polos.map((q) => [q.id, q.nome.replace(/ \(.*\)$/, "")] as const),
]);
export const nomeDestino = (id: string | null): string => NOME_DESTINO.get(id ?? "") ?? "";
/** minutos típicos do bairro ao destino; null = sem rota em até 2h30 */
export function minutos(p: Bairro, destino: string): number | null {
  const i = TRANSPORTE.destinos.indexOf(destino);
  return i >= 0 ? TRANSPORTE.tempos[`b${p.id}`]?.[1][i] ?? null : null;
}

// ---------- situação no orçamento ----------
export const SITUACAO: Record<Situacao, { rotulo: string; classe: string }> = {
  cabe: { rotulo: "Cabe no orçamento", classe: "cabe" },
  limite: { rotulo: "No limite do orçamento", classe: "limite" },
  fora: { rotulo: "Fora do orçamento", classe: "fora" },
  sem_preco: { rotulo: "Sem preço coletado", classe: "sem" },
};
export interface Orcamento { sit: Situacao; preco: { valor: number; fonte: string } | null; razao: number }

export function precoDoBairro(p: Bairro, quartos: Quartos): Orcamento["preco"] {
  // amostra mínima do próprio PriceRadar (5 anúncios no bairro, 15 na regional); abaixo disso a mediana é ruído
  const minimo = PRECOS.min_amostra, b = PRECOS.bairros[p.id], r = PRECOS.regionais[p.regional];
  const tamanho = `${quartos} ${plural(quartos === "1" ? 1 : 2, "quarto")}`, daRegional = `da Regional ${p.regional}`;
  for (const [x, min, onde, oque] of [
    [b?.[quartos], minimo.bairro, "do bairro", tamanho], [r?.[quartos], minimo.regional, daRegional, tamanho],
    [b?.todos, minimo.bairro, "do bairro", "todos os tamanhos"], [r?.todos, minimo.regional, daRegional, "todos os tamanhos"],
  ] as const) {
    if (x && x.n >= min) return { valor: x.preco_mediano, fonte: `mediana de ${nf0.format(x.n)} ${plural(x.n, "anúncio")} ${onde}, ${oque}` };
  }
  return null;
}

export interface Resultado { p: Bairro; match: number; orc: Orcamento; partes: { c: Criterio; v: number; w: number }[]; fracos: Criterio[] }

/** as respostas de quem está usando a página e o que sai delas */
export function criarRespostas() {
  const r = {
    renda: PADRAO.renda, entrada: PADRAO.entrada, quartos: PADRAO.quartos as Quartos,
    niveis: Object.fromEntries(CRITERIOS.map((c) => [c.id, null])) as Record<string, number | null>,
    ritmo: null as number | null, destino: null as string | null, deslocNivel: null as number | null,
  };
  const TRAJETO: Criterio = { id: "desloc", nome: "Trajeto", icone: "pino", pos: new Map() };
  const nivelDe = (c: Criterio) => (c === TRAJETO ? r.deslocNivel : r.niveis[c.id]);
  const peso = (c: Criterio) => { const n = nivelDe(c); return n != null && (c !== TRAJETO || r.destino) ? NIVEIS[n].peso : 0; };
  /** critérios que contam, do mais para o menos importante */
  const ativos = () => [TRAJETO, ...CRITERIOS].filter((c) => peso(c) > 0);
  const tetoTotal = () => teto(r.renda, r.entrada).total;

  function irPara(destino: string | null) {
    r.destino = destino;
    // sem rota em até 2h30 conta como o pior tempo, não some da conta
    TRAJETO.pos = destino ? posicoes((p) => -(minutos(p, destino) ?? 999)) : new Map();
  }
  function orcamento(p: Bairro, total = tetoTotal()): Orcamento {
    const preco = precoDoBairro(p, r.quartos);
    if (!preco) return { sit: "sem_preco", preco: null, razao: 0 };
    const razao = total / preco.valor;
    return { sit: situacao(razao), preco, razao };
  }
  function pontuar(): Resultado[] {
    const total = tetoTotal(), contam = ativos(), ritmo = r.ritmo != null ? RITMO[r.ritmo].v : 0;
    return BAIRROS.map((p) => {
      let soma = 0, pesos = 0, pen = 1;
      const fracos: Criterio[] = [], partes: Resultado["partes"] = [];
      for (const c of contam) {
        const v = c.pos.get(p.id) ?? 50, w = peso(c);
        soma += w * v; pesos += w;
        partes.push({ c, v, w });
        if (nivelDe(c) === ESSENCIAL && v < 30) { pen *= 0.7; fracos.push(c); }
      }
      if (ritmo) {
        const d = DENSIDADE.get(p.id) ?? 50;
        soma += 2 * (ritmo > 0 ? d : 100 - d); pesos += 2;
      }
      const base = pesos ? soma / pesos : CRITERIOS.reduce((s, c) => s + (c.pos.get(p.id) ?? 50), 0) / CRITERIOS.length;
      const orc = orcamento(p, total);
      if (orc.sit === "limite") pen *= 0.92;
      return { p, match: base * pen, orc, partes, fracos };
    }).sort((a, b) => b.match - a.match);
  }

  // ---------- respostas no endereço (link compartilhável) ----------
  function paraHash(): string {
    const n = CRITERIOS.map((c) => r.niveis[c.id] ?? "x").join("");
    return `#r=${r.renda}&e=${r.entrada}&q=${encodeURIComponent(r.quartos)}&n=${n}&m=${r.ritmo ?? "x"}`
      + (r.destino ? `&d=${r.destino}` : "") + (r.deslocNivel != null ? `&dn=${r.deslocNivel}` : "");
  }
  function lerHash(hash: string): boolean {
    const h = new URLSearchParams(hash.slice(1)), n = h.get("n");
    if (n == null) return false;
    r.renda = Math.max(500, Number(h.get("r")) || r.renda);
    r.entrada = Math.max(0, Number(h.get("e")) || 0);
    const q = h.get("q")?.replace("4 ", "4+") ?? ""; // "+" sem codificar vira espaço
    if (["1", "2", "3", "4+"].includes(q)) r.quartos = q as Quartos;
    [...n].forEach((ch, i) => { if (CRITERIOS[i] && /[0-3]/.test(ch)) r.niveis[CRITERIOS[i].id] = +ch; });
    if (/^[0-2]$/.test(h.get("m") ?? "")) r.ritmo = Number(h.get("m"));
    if (/^[0-3]$/.test(h.get("dn") ?? "")) r.deslocNivel = Number(h.get("dn"));
    const d = h.get("d");
    irPara(d && TRANSPORTE.destinos.includes(d) ? d : null);
    return true;
  }
  /** a primeira pergunta respondida na página inicial: só orçamento, sem as notas (que são o que faz um link de resultado) */
  function lerComeco(hash: string): boolean {
    const h = new URLSearchParams(hash.slice(1)), renda = Number(h.get("r"));
    if (h.has("n") || !(renda >= 500)) return false;
    r.renda = Math.min(renda, 200000);
    r.entrada = Math.max(0, Number(h.get("e")) || 0);
    const q = h.get("q")?.replace("4 ", "4+") ?? "";
    if (["1", "2", "3", "4+"].includes(q)) r.quartos = q as Quartos;
    return true;
  }
  /** quem segue na disputa: cabe, está no limite ou não tem preço coletado. Se ninguém couber, todos */
  function pareo(ranking = pontuar()): Resultado[] {
    const dentro = ranking.filter((x) => x.orc.sit !== "fora");
    return dentro.length ? dentro : ranking;
  }
  /** alguma resposta já ordena os bairros? */
  const ordena = () => ativos().length > 0 || (r.ritmo != null && RITMO[r.ritmo].v !== 0);
  return { r, TRAJETO, lerComeco, pareo, ordena, nivelDe, peso, ativos, tetoTotal, irPara, orcamento, pontuar, paraHash, lerHash, essencial: (c: Criterio) => nivelDe(c) === ESSENCIAL };
}
export type Respostas = ReturnType<typeof criarRespostas>;
