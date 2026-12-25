import type { Ciclo } from "../ciclo";
import { depois } from "../ciclo";
import { BAIRROS, FORMAS, POR_ID, POR_NOME } from "../dados/bairros";
import { TRANSPORTE } from "../dados/transporte";
import type { Bairro, Quartos } from "../dados/tipos";
import { el, movimentoReduzido, porId } from "../dom";
import { milhares, nf0, reais, tempo } from "../formato";
import { cidadePixels } from "../pixels";
import { CRITERIOS, DENSIDADE, INDICE, minutos, NIVEIS, nomeDestino, RITMO, SITUACAO, teto, type Respostas } from "./contas";
import { icone, type Icone } from "./icones";
import { rolar } from "../movimento";

const PASSOS = ["intro", "renda", "trajeto", ...CRITERIOS.map((c) => c.id), "ritmo"];
const TOTAL = PASSOS.length - 1;
const ORIGENS: [number, number][] = [[0.5, 0.45], [0.15, 0.2], [0.85, 0.25], [0.3, 0.85], [0.8, 0.8], [0.1, 0.6], [0.6, 0.1], [0.9, 0.55], [0.4, 0.4], [0.5, 0.9]];
const criterio = (id: string) => CRITERIOS.find((c) => c.id === id);

/** uma pergunta por tela, com a cidade em pixels respondendo ao fundo */
export function criarQuestionario(ciclo: Ciclo, resp: Respostas, aoTerminar: () => void) {
  const REDUZIR = movimentoReduzido();
  const { r, TRAJETO } = resp;
  const secao = porId("quiz"), passosEl = porId("passos"), progressoEl = porId("progresso"), dicaEl = porId("quiz-dica");
  const voltarBt = porId<HTMLButtonElement>("voltar"), avancarBt = porId<HTMLButtonElement>("avancar");
  let passo = 0, encerrado = false, autoAvanco = 0, focoDepois = 0;

  // ---------- cidade em pixels ----------
  const tela = porId<HTMLCanvasElement>("cidade-quiz"), legendaEl = porId("quiz-legenda"), tagEl = porId("quiz-tag");
  const cidade = cidadePixels(ciclo, tela, FORMAS, (w) => (w < 520 ? 5 : 7));

  /** quanto cada bairro acende na pergunta da vez */
  function brilho(id: string): Map<number, number> {
    const cada = (fn: (p: Bairro) => number) => new Map(BAIRROS.map((p) => [p.id, fn(p)]));
    const pos = (m: Map<number, number>, p: Bairro) => (m.get(p.id) ?? 0) / 100;
    if (id === "intro") return cada((p) => 0.15 + 0.85 * pos(INDICE, p) ** 1.4);
    if (id === "renda") {
      const total = resp.tetoTotal(), nivel = { cabe: 1, limite: 0.5, sem_preco: 0.4, fora: 0.04 };
      return cada((p) => nivel[resp.orcamento(p, total).sit]);
    }
    if (id === "trajeto") {
      if (!r.destino) return cada(() => 0.22);
      const k = [0.15, 0.6, 0.9, 1][r.deslocNivel ?? 2];
      return cada((p) => (1 - k) * 0.3 + k * pos(TRAJETO.pos, p) ** 1.6);
    }
    if (id === "ritmo") {
      const v = r.ritmo == null ? 1 : RITMO[r.ritmo].v;
      return cada((p) => (v === 0 ? 0.42 : 0.08 + 0.92 * (v > 0 ? pos(DENSIDADE, p) : 1 - pos(DENSIDADE, p)) ** 1.6));
    }
    if (id === "resultado") {
      const lista = resp.pontuar(), max = lista[0].match, min = lista[lista.length - 1].match;
      return new Map(lista.map((x) => [x.p.id, x.orc.sit === "fora" ? 0.03 : 0.08 + 0.92 * ((x.match - min) / (max - min || 1)) ** 1.5]));
    }
    // quanto mais importa, mais contraste: em "não importa" a cidade fica quase uniforme
    const c = criterio(id)!, k = [0.12, 0.5, 0.85, 1][r.niveis[c.id] ?? 2];
    return cada((p) => (1 - k) * 0.3 + k * pos(c.pos, p) ** 1.6);
  }

  function legenda(id: string) {
    const v = r.ritmo == null ? null : RITMO[r.ritmo].v;
    const txt = id === "intro" ? "Fortaleza, 121 bairros · acesos: melhor índice de renda, saneamento e segurança"
      : id === "renda" ? "Acesos: bairros onde o preço mediano cabe no seu teto"
      : id === "trajeto" ? (r.destino ? `Acendem os bairros mais perto de ${nomeDestino(r.destino)} de ônibus` : "Escolha para onde você vai")
      : id === "ritmo" ? (v === 0 ? "Tanto faz: a densidade não entra na conta" : `Acesos: os bairros mais ${v === -1 ? "tranquilos" : "movimentados"}`)
      : criterio(id)!.legenda;
    if (legendaEl.textContent === txt) return;
    legendaEl.classList.remove("trocando"); void legendaEl.offsetWidth; legendaEl.classList.add("trocando");
    legendaEl.textContent = txt;
  }

  function rotuloDoBairro(p: Bairro): string {
    const id = PASSOS[passo];
    if (id === "renda") {
      const o = resp.orcamento(p);
      return (o.preco ? `≈ ${milhares(o.preco.valor)} · ` : "") + SITUACAO[o.sit].rotulo.toLowerCase();
    }
    if (id === "ritmo") return `${nf0.format(p.densidade_2022)} moradores por km²`;
    if (id === "trajeto" && r.destino) {
      const m = minutos(p, r.destino);
      return m == null ? "sem rota em até 2h30" : `≈ ${tempo(m)} de ônibus até ${nomeDestino(r.destino)}`;
    }
    const c = criterio(id);
    return c ? `${c.nome.toLowerCase()}: melhor que ${nf0.format(c.pos.get(p.id) ?? 0)}% dos bairros` : `Regional ${p.regional}`;
  }
  tela.addEventListener("pointermove", (e) => {
    const id = cidade.idEm(e.clientX, e.clientY), p = id == null ? undefined : POR_ID.get(id);
    cidade.focar(id);
    tagEl.hidden = !p;
    if (!p) return;
    const caixa = tela.getBoundingClientRect();
    tagEl.replaceChildren(el("b", { texto: p.nome }), rotuloDoBairro(p));
    tagEl.style.left = e.clientX - caixa.left + "px";
    tagEl.style.top = e.clientY - caixa.top + "px";
  });
  tela.addEventListener("pointerleave", () => { cidade.focar(null); tagEl.hidden = true; });

  // ---------- montagem das perguntas ----------
  const linhas = (txts: string[]) => txts.map((t, i) => el("span", { class: "linha", style: `--i:${i}` }, el("span", { texto: t })));
  const kicker = (n: number, nome: string) => el("p", { class: "passo-kicker" }, [el("span", { class: "passo-num", texto: `${n} de ${TOTAL}` }), nome]);

  function construir(id: string, n: number): HTMLElement {
    if (id === "intro") {
      return el("div", { class: "passo passo-intro" }, [
        el("p", { class: "rotulo" }, [el("span", { class: "rotulo-marca", "aria-hidden": "true" }), "Para quem procura casa"]),
        el("h1", { class: "passo-titulo grande", tabindex: "-1" }, linhas(["Onde você vai", "morar em", "Fortaleza?"])),
        el("p", { class: "passo-lede", texto: `${TOTAL} perguntas rápidas: quanto você pode pagar e o que pesa na escolha. No fim, o mapa mostra os bairros que mais combinam com você.` }),
        el("ul", { class: "passo-selos" }, ["≈ 1 minuto", "121 bairros", "preços do PriceRadar"].map((t) => el("li", { texto: t }))),
      ]);
    }
    if (id === "renda") return construirRenda(n);
    if (id === "trajeto") return construirTrajeto(n);
    if (id === "ritmo") {
      return construirOpcoes({
        n, nome: "Ritmo do bairro", ic: "lua", pergunta: "Você prefere um bairro tranquilo ou movimentado?",
        detalhe: "Pela densidade de moradores de cada bairro (Censo 2022).",
        opcoes: RITMO, atual: r.ritmo, barras: [0, 1, 3], escolher: (i) => { r.ritmo = i; },
      });
    }
    const c = criterio(id)!;
    return construirOpcoes({
      n, nome: c.nome, ic: c.icone, pergunta: c.pergunta, detalhe: c.detalhe,
      opcoes: NIVEIS, atual: r.niveis[c.id], barras: [0, 1, 2, 3], escolher: (i) => { r.niveis[c.id] = i; },
    });
  }

  interface Opcoes {
    n: number; nome: string; ic: Icone; pergunta: string; detalhe: string; antes?: HTMLElement;
    opcoes: { rotulo: string; nota: string }[]; atual: number | null; barras: number[]; escolher(i: number): void;
  }
  function construirOpcoes({ n, nome, ic, pergunta, detalhe, antes, opcoes, atual, barras, escolher }: Opcoes): HTMLElement {
    const botoes = opcoes.map((o, i) => {
      const b = el("button", { type: "button", class: "opcao", role: "radio", "aria-checked": String(atual === i), style: `--i:${i}`, "data-i": i }, [
        el("span", { class: "opcao-tecla", "aria-hidden": "true", texto: i + 1 }),
        el("span", { class: "opcao-niveis", "aria-hidden": "true" }, [0, 1, 2].map((k) => el("i", { class: k < barras[i] ? "on" : "" }))),
        el("span", { class: "opcao-texto" }, [el("b", { texto: o.rotulo }), el("small", { texto: o.nota })]),
      ]);
      b.addEventListener("click", () => {
        const nova = atual !== i;
        atual = i;
        escolher(i);
        botoes.forEach((x, k) => x.setAttribute("aria-checked", String(k === i)));
        b.classList.remove("pulsa"); void b.offsetWidth; b.classList.add("pulsa");
        responder([0.55 + 0.1 * (i - 1.5), 0.5]);
        if (nova) avancarSozinho();
      });
      return b;
    });
    return el("div", { class: "passo" }, [
      kicker(n, nome),
      el("div", { class: "passo-icone" }, icone(ic)),
      el("h2", { class: "passo-titulo", tabindex: "-1" }, linhas([pergunta])),
      el("p", { class: "passo-detalhe", texto: detalhe }),
      antes,
      el("div", { class: "opcoes", role: "radiogroup", "aria-label": pergunta }, botoes),
    ]);
  }

  /** a cidade e os botões reagem à resposta */
  function responder(origem: [number, number]) {
    cidade.alvo(brilho(PASSOS[passo]), { origem, espalhar: 650 });
    legenda(PASSOS[passo]);
    atualizarNav();
  }
  // avança sozinho na primeira escolha, como um formulário de uma pergunta por vez
  function avancarSozinho() {
    clearTimeout(autoAvanco);
    autoAvanco = depois(ciclo, REDUZIR ? 150 : 560, avancar);
  }

  function construirTrajeto(n: number): HTMLElement {
    const sel = el("select", { class: "destino-sel", "aria-label": "Ou escolha um bairro" }, [
      el("option", { value: "", texto: "ou escolha um bairro…" }), ...POR_NOME.map((p) => el("option", { value: `b${p.id}`, texto: p.nome })),
    ]);
    const chips = TRANSPORTE.polos.map((q) => {
      const b = el("button", { type: "button", class: "destino", "data-d": q.id, texto: nomeDestino(q.id) });
      b.addEventListener("click", () => escolher(q.id));
      return b;
    });
    const marcar = () => {
      for (const b of chips) b.setAttribute("aria-pressed", String(b.dataset.d === r.destino));
      sel.value = r.destino?.startsWith("b") ? r.destino : "";
    };
    const escolher = (id: string) => {
      resp.irPara(id || null);
      marcar();
      responder([0.6, 0.4]);
      // destino escolhido depois do peso: avança como as outras perguntas
      if (r.deslocNivel != null && respondido("trajeto")) avancarSozinho();
    };
    sel.addEventListener("change", () => escolher(sel.value));
    marcar();
    return construirOpcoes({
      n, nome: "Trajeto", ic: "pino", pergunta: "Para onde você vai quase todo dia?",
      detalhe: `Trabalho, faculdade, escola dos filhos. O tempo de ônibus até lá entra na conta: estimativa de tabela, saindo de manhã num ${TRANSPORTE.meta.dia_rotulo || "dia útil"}.`,
      antes: el("div", { class: "destino-caixa" }, [el("div", { class: "destinos", role: "group", "aria-label": "Polos da cidade" }, chips), sel]),
      opcoes: NIVEIS.map((x, i) => (i === 0 ? { rotulo: "Não vou todo dia", nota: "o trajeto fica fora da conta" } : x)),
      atual: r.deslocNivel, barras: [0, 1, 2, 3], escolher: (i) => { r.deslocNivel = i; },
    });
  }

  let tetoMostrado = 0;
  function construirRenda(n: number): HTMLElement {
    const deslizante = (rotulo: string, min: number, max: number, step: number, value: number) =>
      el("input", { type: "range", class: "renda-slider", min, max, step, value, "aria-label": rotulo });
    const campo = el("input", { class: "renda-campo", id: "renda-campo", type: "text", inputmode: "numeric", autocomplete: "off", "aria-label": "Renda familiar por mês, em reais", value: nf0.format(r.renda) });
    const renda = deslizante("Renda familiar por mês", 1000, 40000, 250, Math.min(40000, r.renda));
    const entrada = deslizante("Entrada disponível", 0, 400000, 5000, r.entrada);
    const entradaTxt = el("output", { class: "entrada-valor", texto: reais(r.entrada) });
    const quartos = (["1", "2", "3", "4+"] as Quartos[]).map((q) => {
      const b = el("button", { type: "button", "aria-pressed": String(r.quartos === q), texto: q });
      b.addEventListener("click", () => {
        for (const x of quartos) x.setAttribute("aria-pressed", String(x === b));
        r.quartos = q; atualizar([0.5, 0.8]);
      });
      return b;
    });
    const tetoNum = el("p", { class: "teto-num", "aria-live": "polite" }), tetoSub = el("p", { class: "teto-sub" }), cabem = el("p", { class: "teto-cabem" });

    function atualizar(origem: [number, number]) {
      const t = teto(r.renda, r.entrada);
      rolar(tetoNum, tetoMostrado, t.total, milhares);
      tetoMostrado = t.total;
      tetoSub.textContent = `parcela de até ${reais(t.parcela)} por mês (30% da renda), 30 anos a 10,5% ao ano, mais ${reais(r.entrada)} de entrada`;
      cabem.replaceChildren(el("b", { texto: BAIRROS.filter((p) => resp.orcamento(p, t.total).sit === "cabe").length }), " de 121 bairros cabem");
      cidade.alvo(brilho("renda"), { origem, espalhar: 420 });
    }
    campo.addEventListener("input", () => {
      const v = +campo.value.replace(/\D/g, "");
      if (v < 500) return;
      r.renda = Math.min(v, 200000); renda.value = String(Math.min(40000, r.renda)); atualizar([0.5, 0.5]);
    });
    campo.addEventListener("blur", () => { campo.value = nf0.format(r.renda); });
    renda.addEventListener("input", () => { r.renda = +renda.value; campo.value = nf0.format(r.renda); atualizar([r.renda / 40000, 0.5]); });
    entrada.addEventListener("input", () => { r.entrada = +entrada.value; entradaTxt.textContent = reais(r.entrada); atualizar([0.5, 0.2]); });
    requestAnimationFrame(() => atualizar([0.5, 0.5]));

    return el("div", { class: "passo passo-renda" }, [
      kicker(n, "Orçamento"),
      el("div", { class: "passo-icone" }, icone("moeda")),
      el("h2", { class: "passo-titulo", tabindex: "-1" }, linhas(["Quanto entra por mês na sua casa?"])),
      el("div", { class: "renda-linha" }, [el("span", { class: "renda-rs", "aria-hidden": "true", texto: "R$" }), campo]),
      renda,
      el("div", { class: "renda-extras" }, [
        el("label", { class: "entrada" }, [el("span", { texto: "Entrada disponível" }), entrada, entradaTxt]),
        el("div", { class: "segmentado segmentado-claro", role: "group", "aria-label": "Quartos" },
          [el("span", { class: "seg-rotulo", "aria-hidden": "true", texto: "Quartos" }), ...quartos]),
      ]),
      el("div", { class: "teto" }, [el("p", { class: "teto-rotulo", texto: "Você consegue um imóvel de até" }), tetoNum, tetoSub, cabem]),
    ]);
  }

  // ---------- navegação ----------
  progressoEl.replaceChildren(...PASSOS.slice(1).map((id) =>
    el("li", { title: criterio(id)?.nome ?? { renda: "Orçamento", trajeto: "Trajeto", ritmo: "Ritmo do bairro" }[id] }, el("span"))));

  function respondido(id: string): boolean {
    if (id === "intro" || id === "renda") return true;
    if (id === "ritmo") return r.ritmo != null;
    if (id === "trajeto") return r.deslocNivel === 0 || (r.deslocNivel != null && !!r.destino);
    return r.niveis[id] != null;
  }
  function atualizarNav() {
    const id = PASSOS[passo];
    voltarBt.hidden = passo === 0;
    porId("avancar-texto").textContent = id === "intro" ? "Começar" : passo === TOTAL ? "Ver meus bairros" : "Continuar";
    avancarBt.disabled = !respondido(id);
    dicaEl.hidden = id === "intro" || id === "renda";
    [...progressoEl.children].forEach((li, i) => {
      li.classList.toggle("feito", i + 1 < passo);
      li.classList.toggle("atual", i + 1 === passo);
    });
  }

  function mostrarPasso(i: number, dir: 1 | -1) {
    clearTimeout(autoAvanco); clearTimeout(focoDepois);
    passo = i;
    const id = PASSOS[i], antigo = passosEl.lastElementChild, novo = construir(id, i);
    // só a última pergunta sai animada; se alguém avançar depressa, as que ainda estavam saindo somem na hora
    for (const x of [...passosEl.children]) if (x !== antigo) x.remove();
    if (antigo) {
      antigo.classList.remove("chega", "chega-volta");
      antigo.classList.add(dir > 0 ? "sai" : "sai-volta");
      antigo.setAttribute("aria-hidden", "true");
      antigo.setAttribute("inert", "");
      setTimeout(() => antigo.remove(), REDUZIR ? 0 : 380);
    }
    novo.classList.add(dir > 0 ? "chega" : "chega-volta");
    passosEl.append(novo);
    requestAnimationFrame(() => requestAnimationFrame(() => novo.classList.add("visivel")));
    atualizarNav();
    legenda(id);
    if (id !== "renda") cidade.alvo(brilho(id), { origem: ORIGENS[i % ORIGENS.length], espalhar: 900 });
    if (innerWidth <= 1080 && scrollY > 0) window.scrollTo({ top: 0, behavior: REDUZIR ? "auto" : "smooth" });
    const foco = novo.querySelector<HTMLElement>(".opcao[aria-checked='true']") ?? novo.querySelector<HTMLElement>(id === "renda" ? "#renda-campo" : ".passo-titulo");
    focoDepois = depois(ciclo, REDUZIR ? 0 : 420, () => foco?.focus({ preventScroll: true }));
  }
  function avancar() {
    if (encerrado || !respondido(PASSOS[passo])) return;
    if (passo < TOTAL) { mostrarPasso(passo + 1, 1); return; }
    encerrar();
  }
  const voltar = () => { if (!encerrado && passo > 0) mostrarPasso(passo - 1, -1); };
  function encerrar() {
    encerrado = true;
    clearTimeout(autoAvanco); clearTimeout(focoDepois);
    cidade.alvo(brilho("resultado"), { origem: [0.5, 0.5], espalhar: 700 });
    if (REDUZIR) { aoTerminar(); return; }
    secao.classList.add("encerrando");
    depois(ciclo, 1100, aoTerminar);
  }
  avancarBt.addEventListener("click", avancar);
  voltarBt.addEventListener("click", voltar);
  document.addEventListener("keydown", (e) => {
    if (encerrado || e.altKey || e.ctrlKey || e.metaKey || !(e.target instanceof Element)) return;
    if (e.key === "Enter" && !e.target.matches("button, a, select")) { e.preventDefault(); avancar(); return; }
    if (e.target.matches("input[type=text], select")) return;
    if (/^[1-4]$/.test(e.key)) {
      const b = passosEl.lastElementChild?.querySelector<HTMLButtonElement>(`.opcao[data-i="${+e.key - 1}"]`);
      if (b) { e.preventDefault(); b.click(); }
    } else if (e.key === "ArrowLeft" && !e.target.matches("input[type=range]")) voltar();
  }, { signal: ciclo.signal });

  return {
    comecar() {
      cidade.montar();
      mostrarPasso(0, 1);
      requestAnimationFrame(() => secao.classList.add("pronto"));
    },
    /** quem chega por um link de resultado não passa pelas perguntas */
    pular() { encerrado = true; passo = TOTAL; },
    refazer() {
      encerrado = false;
      secao.hidden = false;
      secao.classList.remove("encerrando");
      requestAnimationFrame(() => { cidade.montar(); mostrarPasso(1, -1); });
    },
    redimensionar() { if (!secao.hidden) cidade.montar(); },
  };
}
