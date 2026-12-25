import { type Ciclo, depois } from "../ciclo";
import { BAIRROS, FORMAS, POR_ID } from "../dados/bairros";
import type { Bairro } from "../dados/tipos";
import { el, type Filho, movimentoReduzido, porId } from "../dom";
import { milhares, nf0, plural, tempo } from "../formato";
import { ms } from "../movimento";
import { cidadePixels } from "../pixels";
import { CRITERIOS, colocacao, DENSIDADE, INDICE, minutos, nomeDestino, RITMO, SITUACAO, type Respostas, type Resultado } from "./contas";

/* O palco do quiz: a cidade em pixels e o placar embaixo dela. São sempre as mesmas três marcas, da primeira pergunta ao
   resultado: pontinho é bairro que saiu do páreo, o tamanho do pixel é o assunto da pergunta, e a mancha cheia são os 10
   que estão na frente com as respostas dadas até ali. */

const NA_FRENTE = 10;
type Mapa = Map<number, number>;
const criterio = (id: string) => CRITERIOS.find((c) => c.id === id);
const cada = (fn: (p: Bairro) => number): Mapa => new Map(BAIRROS.map((p) => [p.id, fn(p)]));
const fracao = (m: Mapa, p: Bairro) => (m.get(p.id) ?? 0) / 100;

export function criarPalco(ciclo: Ciclo, resp: Respostas) {
  const { r, TRAJETO } = resp;
  const tela = porId<HTMLCanvasElement>("cidade-quiz"), tagEl = porId("quiz-tag"), marcasEl = porId("quiz-marcas");
  const numeroEl = porId("placar-numero"), rotuloEl = porId("placar-rotulo"), notaEl = porId("placar-nota"), chaveEl = porId("placar-chave");
  const cidade = cidadePixels(ciclo, tela, FORMAS, (w) => (w < 520 ? 5 : 7));
  let passo = "intro", mostrando = "intro", frente: Set<number> | null = null, aoFocar: (p: Bairro) => string = () => "", marcados: Bairro[] = [];
  let desfile = 0, noQuadro = "";

  // ---------- placar ----------
  function placar(numero: number | string, rotulo: string, nota: Filho[], chave: [classe: string, texto: string][]) {
    numeroEl.textContent = String(numero);
    rotuloEl.textContent = rotulo;
    const texto = nota.map((n) => (n instanceof Node ? n.textContent : n || "")).join("");
    if (notaEl.textContent !== texto) {
      notaEl.replaceChildren(...nota.filter((n): n is Node | string => !!n));
      if (!movimentoReduzido()) notaEl.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: ms("media") });
    }
    chaveEl.replaceChildren(...chave.map(([c, t]) => el("li", {}, [el("i", { class: c, "aria-hidden": "true" }), t])));
  }
  const b = (texto: string | number) => el("b", { texto });
  const FORA: [string, string] = ["fora", "fora do orçamento"];
  const FRENTE: [string, string] = ["frente", `os ${NA_FRENTE} da frente`];

  // ---------- o que cada pergunta acende ----------
  /** valor de 0 a 1 do assunto da pergunta; quanto mais ele importa, mais contraste */
  function assunto(id: string): Mapa {
    const contraste = (nivel: number | null) => [0.12, 0.5, 0.85, 1][nivel ?? 2];
    const mistura = (m: Mapa, k: number) => cada((p) => (1 - k) * 0.35 + k * fracao(m, p) ** 1.6);
    if (id === "intro") return cada((p) => 0.1 + 0.9 * fracao(INDICE, p) ** 1.4);
    if (id === "trajeto") return r.destino ? mistura(TRAJETO.pos, contraste(r.deslocNivel)) : cada(() => 0.35);
    if (id === "ritmo") {
      const v = r.ritmo == null ? 1 : RITMO[r.ritmo].v;
      return v === 0 ? cada(() => 0.35) : cada((p) => (v > 0 ? fracao(DENSIDADE, p) : 1 - fracao(DENSIDADE, p)) ** 1.6);
    }
    const c = criterio(id)!;
    return mistura(c.pos, contraste(r.niveis[c.id]));
  }
  function escala(id: string): [string, string] | null {
    if (id === "trajeto") return r.destino ? ["mais longe", "mais perto"] : null;
    if (id === "ritmo") return r.ritmo != null && RITMO[r.ritmo].v === 0 ? null : r.ritmo === 0 ? ["mais gente", "menos gente"] : ["menos gente", "mais gente"];
    return criterio(id)?.escala ?? null;
  }

  function pintarOrcamento(origem: [number, number], espalhar: number) {
    const total = resp.tetoTotal(), sit = new Map(BAIRROS.map((p) => [p.id, resp.orcamento(p, total).sit]));
    const conta = (s: string) => [...sit.values()].filter((x) => x === s).length;
    const cabem = conta("cabe"), limite = conta("limite"), sem = conta("sem_preco");
    cidade.alvo(cada((p) => ({ cabe: 0.9, limite: 0.42, sem_preco: 0.3, fora: 0 })[sit.get(p.id)!]), { origem, espalhar });
    placar(cabem, `${plural(cabem, "bairro cabe", "bairros cabem")} em ${milhares(total).replace(" ", "\u00a0")}`,
      cabem + limite + sem === 0 ? ["Com esse teto nenhum entra. Dá para seguir: o resultado mostra quem chega mais perto."]
        : [limite > 0 && b(limite), limite > 0 && ` ${plural(limite, "fica", "ficam")} no limite. `, "Quem passa disso sai do páreo."],
      [["cheio", "cabe"], ["meio", "no limite"], FORA]);
  }

  /** a pergunta da vez; com `respondeu`, conta o que a resposta mudou entre os da frente */
  function perguntar(id: string, { origem = [0.5, 0.5], espalhar = 400, respondeu = false }: { origem?: [number, number]; espalhar?: number; respondeu?: boolean } = {}) {
    clearTimeout(desfile);
    passo = mostrando = id;
    aoFocar = rotulo;
    marcar([]);
    if (id === "intro") { apresentar(); return; }
    if (id === "renda") { frente = null; pintarOrcamento(origem, espalhar); return; }
    const pareo = resp.pareo(), ids = new Set(pareo.map((x) => x.p.id)), ninguem = pareo[0].orc.sit === "fora";
    const antes = frente;
    frente = resp.ordena() ? new Set(pareo.slice(0, NA_FRENTE).map((x) => x.p.id)) : null;
    const base = assunto(id);
    cidade.alvo(cada((p) => (ids.has(p.id) ? base.get(p.id)! : 0)), { origem, espalhar, cheios: frente ?? [] });

    let nota: Filho[];
    if (respondeu && frente) {
      const novos = antes ? [...frente].filter((x) => !antes.has(x)).length : 0;
      nota = !antes ? [`Estes são seus ${frente.size} da frente, por enquanto.`]
        : novos ? [b(novos), ` ${plural(novos, "bairro entrou", "bairros entraram")} nos ${frente.size} da frente com essa resposta.`]
        : [`Essa resposta não mudou os ${frente.size} da frente.`];
    } else if (id === "trajeto" && r.destino) {
      const perto = pareo.filter((x) => (minutos(x.p, r.destino!) ?? 999) <= 45).length;
      nota = [`Até ${nomeDestino(r.destino)}: `, b(perto), ` ${plural(perto, "bairro fica", "bairros ficam")} a até 45 min de ônibus.`];
    } else nota = [frente ? "Sua resposta pode mudar quem está na frente." : `Conforme você responde, os ${NA_FRENTE} da frente aparecem aqui.`];
    const e = escala(id);
    placar(ninguem ? 0 : pareo.length, ninguem ? "bairros no orçamento: valem todos" : plural(pareo.length, "bairro no páreo", "bairros no páreo"), nota,
      [...(e ? [["pouco", e[0]], ["muito", e[1]]] as [string, string][] : []), ...(frente ? [FRENTE] : []), ...(ninguem || e && frente ? [] : [FORA])]);
  }

  /** na abertura, a cidade passa uma vez por cada assunto do quiz: é a mesma linguagem que as perguntas vão usar */
  function apresentar() {
    frente = null;
    const mostrar = (id: string, nome: string, e: [string, string]) => {
      mostrando = id;
      cidade.alvo(assunto(id), { origem: [Math.random(), Math.random()], espalhar: 500 });
      placar(BAIRROS.length, "bairros na disputa", [nome], [["pouco", e[0]], ["muito", e[1]]]);
    };
    const geral = () => mostrar("intro", "Índice de renda, saneamento e segurança", ["índice baixo", "índice alto"]);
    geral();
    if (movimentoReduzido()) return;
    let i = 0;
    const seguir = () => {
      if (passo !== "intro") return;
      if (!tagEl.hidden) { desfile = depois(ciclo, 1200, seguir); return; } // quem está lendo um bairro não é interrompido
      const c = CRITERIOS[i++];
      if (!c) { geral(); return; }
      mostrar(c.id, c.nome, c.escala);
      desfile = depois(ciclo, 2400, seguir);
    };
    desfile = depois(ciclo, 3200, seguir);
  }

  // ---------- resultado ----------
  /** some tudo menos os da frente: o respiro entre a última resposta e o vencedor */
  function apagar() {
    clearTimeout(desfile);
    cidade.alvo(new Map(), { espalhar: 60, cheios: frente ?? [] });
  }
  /** o primeiro fica cheio, os seguintes ganham número; `lista` vazia = ninguém coube, e `perto` é quem chegou mais perto */
  function resultado(lista: Resultado[], perto?: Resultado) {
    clearTimeout(desfile);
    passo = "resultado"; frente = null;
    const notas = new Map(lista.map((x, i) => [x.p.id, { match: x.match, i }]));
    aoFocar = (p) => { const n = notas.get(p.id); return n ? `${nf0.format(n.match)}% compatível · ${n.i + 1}º` : SITUACAO.fora.rotulo.toLowerCase(); };
    const alvos = lista.length ? lista.slice(0, 5).map((x) => x.p.id) : perto ? [perto.p.id] : [];
    if (alvos.join() !== noQuadro) { noQuadro = alvos.join(); cidade.enquadrar(alvos); cidade.montar(0); }
    if (!lista.length) {
      cidade.alvo(cada(() => 0), { cheios: alvos });
      marcar(perto ? [perto.p] : [], () => perto!.p.nome);
      return;
    }
    const max = lista[0].match, min = lista[lista.length - 1].match, cinco = lista.slice(0, 5);
    cidade.alvo(new Map(lista.map((x, i) => [x.p.id, i < 5 ? 0.95 : 0.06 + 0.5 * ((x.match - min) / (max - min || 1)) ** 1.5])), { origem: centroRelativo(cinco[0].p), espalhar: 260, cheios: [cinco[0].p.id] });
    marcar(cinco.map((x) => x.p), (p, i) => (i ? String(i + 1) : p.nome));
  }
  function centroRelativo(p: Bairro): [number, number] {
    const c = cidade.centro(p.id), caixa = tela.getBoundingClientRect();
    return c && caixa.width ? [c[0] / caixa.width, c[1] / caixa.height] : [0.5, 0.5];
  }
  /** o primeiro leva uma bandeira com o nome; os seguintes, um número */
  let texto = (_: Bairro, i: number) => String(i + 1);
  function marcar(lista: Bairro[], escrever = (_: Bairro, i: number) => String(i + 1)) {
    marcados = lista; texto = escrever;
    const pontos = lista.map((p) => cidade.centro(p.id));
    marcasEl.replaceChildren(...lista.flatMap((p, i) => {
      const c = pontos[i];
      return c ? [el("span", { class: i ? "marca-bairro" : "marca-bairro primeira", style: `left:${c[0]}px;top:${c[1]}px;--i:${i}`, texto: texto(p, i) })] : [];
    }));
    const bandeira = marcasEl.querySelector<HTMLElement>(".primeira"), c = pontos[0];
    if (!bandeira || !c) return;
    const meia = bandeira.offsetWidth / 2, sobra = marcasEl.offsetWidth - meia;
    // a bandeira não sai da tela, e desce se em cima cobriria o número de um vizinho
    bandeira.style.setProperty("--desvio", `${Math.max(meia, Math.min(sobra, c[0])) - c[0]}px`);
    const tapa = (sinal: number) => pontos.slice(1).filter((q) => q && Math.abs(q[0] - c[0]) < meia + 11 && (q[1] - c[1]) * sinal > 10 && (q[1] - c[1]) * sinal < 84).length;
    bandeira.classList.toggle("embaixo", c[1] < 84 || tapa(1) < tapa(-1));
  }

  // ---------- passar o dedo ou o mouse pela cidade ----------
  function rotulo(p: Bairro): string {
    if (mostrando === "renda") {
      const o = resp.orcamento(p);
      return (o.preco ? `≈ ${milhares(o.preco.valor)} · ` : "") + SITUACAO[o.sit].rotulo.toLowerCase();
    }
    if (mostrando === "ritmo") return `${nf0.format(p.densidade_2022)} moradores por km²`;
    if (mostrando === "trajeto" && r.destino) {
      const m = minutos(p, r.destino);
      return m == null ? "sem rota em até 2h30" : `≈ ${tempo(m)} de ônibus até ${nomeDestino(r.destino)}`;
    }
    const c = criterio(mostrando), n = c && colocacao(c.pos, p.id);
    return c && n ? `${n}º de ${BAIRROS.length} em ${c.nome.toLowerCase()}` : `Regional ${p.regional}`;
  }
  tela.addEventListener("pointermove", (e) => {
    const id = cidade.idEm(e.clientX, e.clientY), p = id == null ? undefined : POR_ID.get(id);
    cidade.focar(id);
    tagEl.hidden = !p;
    if (!p) return;
    const caixa = tela.getBoundingClientRect(), x = e.clientX - caixa.left;
    tagEl.replaceChildren(el("b", { texto: p.nome }), aoFocar(p));
    tagEl.classList.toggle("a-esquerda", x > caixa.width * 0.55); // perto da borda, a etiqueta abre para dentro
    tagEl.style.left = x + "px";
    tagEl.style.top = e.clientY - caixa.top + "px";
  });
  const largar = () => { cidade.focar(null); tagEl.hidden = true; };
  tela.addEventListener("pointerleave", largar);
  tela.addEventListener("pointercancel", largar);

  return {
    perguntar, apagar, resultado,
    montar() { cidade.montar(); if (marcados.length) marcar(marcados, texto); },
    /** volta à cidade inteira, depois de um resultado */
    afastar() { noQuadro = ""; cidade.enquadrar([]); marcar([]); },
    /** acende um bairro de fora do palco (a lista "logo atrás") */
    focar: (id: number | null) => cidade.focar(id),
  };
}
export type Palco = ReturnType<typeof criarPalco>;
