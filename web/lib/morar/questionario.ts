import type { Ciclo } from "../ciclo";
import { depois } from "../ciclo";
import { POR_NOME } from "../dados/bairros";
import { TRANSPORTE } from "../dados/transporte";
import type { Quartos } from "../dados/tipos";
import { el, type Filho, movimentoReduzido, porId } from "../dom";
import { milhares, nf0, reais } from "../formato";
import { CRITERIOS, NIVEIS, nomeDestino, RITMO, type Respostas } from "./contas";
import { teto } from "./financiamento";
import { icone, type Icone } from "./icones";
import { ms, rolar } from "../movimento";
import type { Palco } from "./palco";

const PASSOS = ["intro", "renda", "trajeto", ...CRITERIOS.map((c) => c.id), "ritmo"];
const TOTAL = PASSOS.length - 1;
const criterio = (id: string) => CRITERIOS.find((c) => c.id === id);
const FIXOS: Record<string, { nome: string; icone: Icone }> = {
  renda: { nome: "Orçamento", icone: "moeda" }, trajeto: { nome: "Trajeto", icone: "pino" }, ritmo: { nome: "Ritmo do bairro", icone: "lua" },
};
const assunto = (id: string) => FIXOS[id] ?? criterio(id)!;

/** uma pergunta por tela; a cidade em pixels, ao lado, mostra o que cada resposta muda */
export function criarQuestionario(ciclo: Ciclo, resp: Respostas, palco: Palco, aoTerminar: () => void) {
  const REDUZIR = movimentoReduzido();
  const { r } = resp;
  const secao = porId("quiz"), texto = porId("quiz-texto"), passosEl = porId("passos"), progressoEl = porId("progresso"), dicaEl = porId("quiz-dica");
  const voltarBt = porId<HTMLButtonElement>("voltar"), avancarBt = porId<HTMLButtonElement>("avancar");
  const intro = passosEl.firstElementChild as HTMLElement; // vem pronta do servidor
  let passo = 0, encerrado = false, autoAvanco = 0, focoDepois = 0;

  // ---------- montagem das perguntas ----------
  const kicker = (n: number, nome: string) => el("p", { class: "passo-kicker" }, [el("span", { class: "passo-num", texto: `${n} de ${TOTAL}` }), nome]);

  function construir(id: string, n: number): HTMLElement {
    if (id === "intro") {
      intro.className = "passo passo-intro";
      intro.removeAttribute("inert"); intro.removeAttribute("aria-hidden");
      return intro;
    }
    if (id === "renda") return construirRenda(n);
    if (id === "trajeto") return construirTrajeto(n);
    if (id === "ritmo") {
      return pergunta({
        n, id, titulo: "Você prefere um bairro tranquilo ou movimentado?", fonte: "Densidade de moradores de cada bairro (Censo 2022).",
        opcoes: opcoes("texturas", RITMO, r.ritmo, (i) => el("span", { class: `opcao-textura textura-${i}`, "aria-hidden": "true" }), (i) => { r.ritmo = i; }),
      });
    }
    const c = criterio(id)!;
    return pergunta({ n, id, titulo: c.pergunta, fonte: c.detalhe, opcoes: niveis(NIVEIS, r.niveis[c.id], (i) => { r.niveis[c.id] = i; }) });
  }

  /** título, resposta e, por último e menor, de onde vem o dado */
  function pergunta({ n, id, titulo, fonte, antes, opcoes }: { n: number; id: string; titulo: string; fonte: string; antes?: Filho; opcoes: HTMLElement }): HTMLElement {
    opcoes.setAttribute("aria-label", titulo);
    return el("div", { class: `passo passo-${id}` }, [
      kicker(n, assunto(id).nome),
      el("h2", { class: "passo-titulo", tabindex: "-1", texto: titulo }),
      antes, opcoes,
      el("p", { class: "passo-fonte" }, [el("b", { texto: "O que conta" }), " ", fonte]),
    ]);
  }

  interface Opcao { rotulo: string; nota: string }
  function opcoes(classe: string, lista: Opcao[], atual: number | null, desenho: (i: number) => HTMLElement, escolher: (i: number) => void): HTMLElement {
    const botoes = lista.map((o, i) => {
      const b = el("button", { type: "button", class: "opcao", role: "radio", "aria-checked": String(atual === i), "data-i": i }, [
        el("span", { class: "opcao-tecla", "aria-hidden": "true", texto: i + 1 }),
        desenho(i),
        el("span", { class: "opcao-texto" }, [el("b", { texto: o.rotulo }), el("small", { texto: o.nota })]),
      ]);
      b.addEventListener("click", () => {
        escolher(i);
        botoes.forEach((x, k) => x.setAttribute("aria-checked", String(k === i)));
        responder(b);
        avancarSozinho();
      });
      return b;
    });
    return el("div", { class: classe, role: "radiogroup" }, botoes);
  }
  /** a pilha tem tantos pixels quanto o peso da resposta na conta: 0, 1, 2 ou 4 */
  const niveis = (lista: Opcao[], atual: number | null, escolher: (i: number) => void) =>
    opcoes("niveis", lista, atual, (i) => el("span", { class: "opcao-pilha", "aria-hidden": "true" }, [4, 3, 2, 1].map((k) => el("i", { class: k <= NIVEIS[i].peso ? "on" : "" }))), escolher);

  /** a onda na cidade parte do botão tocado */
  function responder(de: Element) {
    const b = de.getBoundingClientRect(), c = porId("cidade-quiz").getBoundingClientRect();
    palco.perguntar(PASSOS[passo], { respondeu: true, espalhar: 260, origem: [(b.left + b.width / 2 - c.left) / c.width, (b.top + b.height / 2 - c.top) / c.height] });
    atualizarNav();
  }
  // avança sozinho depois de dar tempo de ver a cidade mudar; a última pergunta espera o botão
  function avancarSozinho() {
    clearTimeout(autoAvanco);
    if (passo < TOTAL && respondido(PASSOS[passo])) autoAvanco = depois(ciclo, REDUZIR ? ms("rapida") : ms("lenta") + ms("media"), avancar);
  }

  function construirTrajeto(n: number): HTMLElement {
    const sel = el("select", { class: "destino-sel", "aria-label": "Ou escolha um bairro" }, [
      el("option", { value: "", texto: "ou escolha um bairro…" }), ...POR_NOME.map((p) => el("option", { value: `b${p.id}`, texto: p.nome })),
    ]);
    const chips = TRANSPORTE.polos.map((q) => {
      const b = el("button", { type: "button", class: "destino", "data-d": q.id, texto: nomeDestino(q.id) });
      b.addEventListener("click", () => escolher(q.id, b));
      return b;
    });
    const pesos = niveis(NIVEIS.map((x, i) => (i === 0 ? { rotulo: "Não vou todo dia", nota: "o trajeto fica fora da conta" } : x)), r.deslocNivel, (i) => { r.deslocNivel = i; });
    const guia = el("p", { class: "destino-guia" });
    const marcar = () => {
      for (const b of chips) b.setAttribute("aria-pressed", String(b.dataset.d === r.destino));
      sel.value = r.destino?.startsWith("b") ? r.destino : "";
      sel.classList.toggle("on", !!sel.value);
      // sem destino não há tempo para pesar: só dá para dizer que não vai
      pesos.querySelectorAll("button").forEach((b, i) => { b.disabled = i > 0 && !r.destino; });
      guia.textContent = r.destino ? "Quanto pesa chegar rápido?" : "Escolha o destino para dizer quanto ele pesa.";
    };
    const escolher = (id: string, de: Element) => {
      resp.irPara(id || null);
      marcar();
      responder(de);
      // no celular a escala fica abaixo dos destinos: a página desce até ela
      if (r.destino && pesos.getBoundingClientRect().bottom > innerHeight - 72) guia.scrollIntoView({ behavior: REDUZIR ? "auto" : "smooth", block: "start" });
      if (r.deslocNivel) avancarSozinho(); // destino trocado com o peso já escolhido
    };
    sel.addEventListener("change", () => escolher(sel.value, sel));
    marcar();
    return pergunta({
      n, id: "trajeto", titulo: "Para onde você vai quase todo dia?",
      fonte: `Tempo de ônibus de porta a porta, estimado pela tabela de horários, saindo de manhã num ${TRANSPORTE.meta.dia_rotulo || "dia útil"}.`,
      antes: el("div", { class: "destino-caixa" }, [el("div", { class: "destinos", role: "group", "aria-label": "Polos e bairros da cidade" }, [...chips, sel]), guia]),
      opcoes: pesos,
    });
  }

  let tetoMostrado = 0;
  function construirRenda(n: number): HTMLElement {
    const deslizante = (rotulo: string, max: number, min: number, step: number, value: number) => {
      const d = el("input", { type: "range", class: "renda-slider", min, max, step, value, "aria-label": rotulo });
      return d;
    };
    const encher = (d: HTMLInputElement) => d.style.setProperty("--v", String((+d.value - +d.min) / (+d.max - +d.min)));
    const campo = el("input", { class: "renda-campo", id: "renda-campo", type: "text", inputmode: "numeric", autocomplete: "off", "aria-label": "Renda familiar por mês, em reais", value: nf0.format(r.renda) });
    const renda = deslizante("Renda familiar por mês", 40000, 1000, 250, Math.min(40000, r.renda));
    const entrada = deslizante("Entrada disponível", 400000, 0, 5000, Math.min(400000, r.entrada));
    const entradaTxt = el("output", { class: "entrada-valor", texto: reais(r.entrada) });
    const quartos = (["1", "2", "3", "4+"] as Quartos[]).map((q) => {
      const b = el("button", { type: "button", "aria-pressed": String(r.quartos === q), texto: q });
      b.addEventListener("click", () => {
        for (const x of quartos) x.setAttribute("aria-pressed", String(x === b));
        r.quartos = q; atualizar([0.2, 0.8]);
      });
      return b;
    });
    const tetoNum = el("p", { class: "teto-num", "aria-live": "polite" }), tetoSub = el("p", { class: "teto-sub" });

    function mostrar() {
      const t = teto(r.renda, r.entrada);
      encher(renda); encher(entrada);
      rolar(tetoNum, tetoMostrado, t.total, milhares);
      tetoMostrado = t.total;
      tetoSub.textContent = `Parcela de até ${reais(t.parcela)} por mês (30% da renda), em 30 anos a 10,5% ao ano, mais a entrada.`;
    }
    function atualizar(origem: [number, number]) { mostrar(); palco.perguntar("renda", { origem, espalhar: 200 }); }
    campo.addEventListener("input", () => {
      const v = +campo.value.replace(/\D/g, "");
      if (v < 500) return;
      r.renda = Math.min(v, 200000); renda.value = String(Math.min(40000, r.renda)); atualizar([0, 0.4]);
    });
    campo.addEventListener("blur", () => { campo.value = nf0.format(r.renda); });
    renda.addEventListener("input", () => { r.renda = +renda.value; campo.value = nf0.format(r.renda); atualizar([0, 0.4]); });
    entrada.addEventListener("input", () => { r.entrada = +entrada.value; entradaTxt.textContent = reais(r.entrada); atualizar([0, 0.6]); });
    mostrar();

    return el("div", { class: "passo passo-renda" }, [
      kicker(n, FIXOS.renda.nome),
      el("h2", { class: "passo-titulo", tabindex: "-1", texto: "Quanto entra por mês na sua casa?" }),
      el("div", { class: "renda-bloco" }, [
        el("label", { class: "renda-linha" }, [el("span", { class: "renda-rs", "aria-hidden": "true", texto: "R$" }), campo]),
        renda,
      ]),
      el("div", { class: "renda-extras" }, [
        el("label", { class: "entrada" }, [el("span", { texto: "Entrada" }), entradaTxt, entrada]),
        el("div", { class: "renda-quartos" }, [el("span", { "aria-hidden": "true", texto: "Quartos" }),
          el("div", { class: "segmentado segmentado-claro", role: "group", "aria-label": "Quartos" }, quartos)]),
      ]),
      el("div", { class: "teto" }, [el("p", { class: "teto-rotulo", texto: "Seu teto para comprar" }), tetoNum, tetoSub]),
    ]);
  }

  // ---------- navegação ----------
  progressoEl.replaceChildren(...PASSOS.slice(1).map((id) => el("li", { title: assunto(id).nome }, [icone(assunto(id).icone, "px-mini"), el("span")])));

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
    dicaEl.textContent = `teclas 1 a ${id === "ritmo" ? RITMO.length : NIVEIS.length} escolhem · Enter avança`;
    progressoEl.classList.toggle("parado", passo === 0);
    [...progressoEl.children].forEach((li, i) => {
      li.classList.toggle("feito", i + 1 < passo);
      li.classList.toggle("atual", i + 1 === passo);
      if (i + 1 === passo) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
  }

  function mostrarPasso(i: number, dir: 1 | -1 | 0) {
    clearTimeout(autoAvanco); clearTimeout(focoDepois);
    passo = i;
    const id = PASSOS[i], antigo = passosEl.lastElementChild, novo = construir(id, i);
    // só a última pergunta sai animada; se alguém avançar depressa, as que ainda estavam saindo somem na hora
    for (const x of [...passosEl.children]) if (x !== antigo || !dir) x.remove();
    if (antigo && dir && antigo !== novo) {
      antigo.classList.remove("chega", "chega-volta");
      antigo.classList.add(dir > 0 ? "sai" : "sai-volta");
      antigo.setAttribute("aria-hidden", "true");
      antigo.setAttribute("inert", "");
      setTimeout(() => { if (antigo !== passosEl.lastElementChild) antigo.remove(); }, REDUZIR ? 0 : ms("rapida"));
    }
    if (dir) novo.classList.add(dir > 0 ? "chega" : "chega-volta");
    passosEl.append(novo);
    passosEl.classList.add("parado");
    if (dir) requestAnimationFrame(() => requestAnimationFrame(() => novo.classList.add("visivel")));
    else novo.classList.add("visivel");
    atualizarNav();
    palco.perguntar(id, { origem: [dir < 0 ? 1 : 0, 0.5], espalhar: 500 });
    if (scrollY > 0) window.scrollTo({ top: 0, behavior: REDUZIR ? "auto" : "smooth" });
    if (i === 0 && !dir) return; // quem acabou de chegar não perde o foco que tinha
    const foco = novo.querySelector<HTMLElement>(".opcao[aria-checked='true']")
      ?? novo.querySelector<HTMLElement>(id === "renda" && matchMedia("(pointer: fine)").matches ? "#renda-campo" : ".passo-titulo"); // no celular, focar o campo abriria o teclado
    focoDepois = depois(ciclo, REDUZIR ? 0 : ms("media"), () => foco?.focus({ preventScroll: true }));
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
    if (REDUZIR) { aoTerminar(); return; }
    // o texto sai, a cidade fica só com os da frente, e o vencedor entra no mesmo palco
    palco.apagar();
    secao.classList.add("encerrando");
    depois(ciclo, ms("toque"), aoTerminar);
  }
  // o mouse que ficou parado onde estava a opção anterior não pode fazer a nova parecer marcada
  passosEl.addEventListener("pointermove", () => passosEl.classList.remove("parado"));
  avancarBt.addEventListener("click", avancar);
  voltarBt.addEventListener("click", voltar);
  document.addEventListener("keydown", (e) => {
    if (encerrado || e.altKey || e.ctrlKey || e.metaKey || !(e.target instanceof Element) || e.target.closest("dialog, .nav")) return;
    if (e.key === "Enter" && !e.target.matches("button, a, select")) { e.preventDefault(); avancar(); return; }
    if (e.target.matches("input[type=text], select")) return;
    const todas = [...(passosEl.lastElementChild?.querySelectorAll<HTMLButtonElement>(".opcao") ?? [])];
    if (/^[1-4]$/.test(e.key)) {
      const b = todas[+e.key - 1];
      if (b) { e.preventDefault(); b.click(); }
      return;
    }
    if (e.target.matches("input[type=range]")) return;
    if (e.key === "ArrowLeft") voltar();
    else if (e.key === "ArrowRight" && passo > 0 && passo < TOTAL) avancar();
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const i = todas.indexOf(e.target as HTMLButtonElement);
      if (i < 0) return;
      e.preventDefault();
      todas[Math.max(0, Math.min(todas.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))].focus();
    }
  }, { signal: ciclo.signal });

  return {
    /** passo 0 é a abertura, que já está na tela */
    comecar(i: number) { palco.montar(); mostrarPasso(i, 0); },
    /** quem chega por um link de resultado não passa pelas perguntas */
    pular() { encerrado = true; passo = TOTAL; palco.montar(); },
    refazer(i: number) {
      encerrado = false;
      texto.hidden = false;
      secao.classList.remove("encerrando", "com-resultado");
      palco.afastar(); palco.montar();
      mostrarPasso(i, -1);
    },
  };
}
