import { iniciar } from "../ciclo";
import { DADOS, POR_ID } from "../dados/bairros";
import type { IndiceMarcos } from "../dados/tipos";
import { el, fraseQueAcende, numeros, porId } from "../dom";
import { nf0, nf1, reais } from "../formato";
import { criarAbertura } from "./abertura";
import { criarEvolucao } from "./evolucao";
import { criarExplorador } from "./explorador";
import type { Pesos } from "../bairro";
import { criarPrecos } from "./precos";
import { criarTrajeto } from "./trajeto";
import type { Tour } from "../tour";
import type { TelaCheia } from "../mapa/tela";

/** Liga a página do painel. Cada parte sobe sozinha: se uma falhar, as outras funcionam. */
export const iniciarPainel = (marcos: IndiceMarcos): (() => void) => iniciar((ciclo) => {
  const { signal } = ciclo;
  const pesos: Pesos = { renda: 5, saneamento: 5, seguranca: 5 };
  let explorador: ReturnType<typeof criarExplorador> | null = null;
  let trajeto: ReturnType<typeof criarTrajeto> | null = null;
  const mostrarBairro = (id: number) => explorador?.mostrar(id);

  // ---------- tour 3D: código, textos e three.js só são baixados quando alguém abre ----------
  let tour: Promise<Tour> | null = null;
  const baixarTour = () => (tour ??= import("../tour").then((m) => m.criarTour(ciclo, porId<HTMLDialogElement>("b3d"), (id) => explorador?.noMapa(id) ?? null)));
  async function abrirTour(id: number, marco?: string) {
    const aviso = porId("mapa-aviso");
    try {
      await (await baixarTour()).abrir(id, marco ?? null);
      if (aviso.querySelector(".tentar")) aviso.hidden = true;
    } catch (erro) {
      tour = null; // a próxima tentativa baixa de novo
      console.error("Não deu para abrir o tour", erro);
      const bt = el("button", { type: "button", class: "link-botao tentar", texto: "Tentar de novo" });
      bt.addEventListener("click", () => void abrirTour(id, marco));
      aviso.hidden = false;
      aviso.replaceChildren("Não deu para baixar o tour 3D. ", bt);
    }
  }
  /** quem para o ponteiro no botão deve abrir o tour: começa a baixar antes do clique, menos para quem economiza dados */
  function prepararTour(id: number) {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    baixarTour().then((t) => t.preparar(id)).catch(() => { tour = null; });
  }

  // ---------- mapa em tela cheia: o código e o estilo só são baixados quando alguém pede ----------
  let tela: Promise<TelaCheia> | null = null, telaAberta: TelaCheia | null = null;
  const baixarTela = () => (tela ??= import("../mapa/tela").then((m) => (telaAberta = m.criarTela(ciclo, explorador!))));
  /** `crescer`: a caixa abre de onde está; sem isso, a tela cheia segue o que diz o endereço */
  async function abrirTela(crescer: boolean) {
    try { const t = await baixarTela(); if (!signal.aborted) await t.entrar(crescer); }
    catch (erro) {
      tela = null;
      console.error("Não deu para abrir a tela cheia", erro);
      const aviso = porId("mapa-aviso");
      aviso.hidden = false; aviso.textContent = "Não deu para baixar a tela cheia. Confira a conexão e tente de novo.";
    }
  }
  ciclo.parte("tela cheia", () => {
    const bt = porId("tela-botao");
    bt.addEventListener("click", () => { if (telaAberta?.aberta) void telaAberta.sair(); else void abrirTela(true); });
    for (const ev of ["pointerenter", "focus"]) bt.addEventListener(ev, () => { baixarTela().catch(() => { tela = null; }); }, { once: true });
  });

  ciclo.parte("frase", () => {
    const hero = document.querySelector(".hero")!, nav = document.querySelector(".nav")!;
    const p = porId("frase-texto"), revelar = fraseQueAcende(p, p.textContent ?? "");
    const C = DADOS.cidade;
    porId("numeros").replaceChildren(...numeros([
      [nf0.format(C.saneamento_2022) + "%", `dos domicílios com esgoto em rede em 2022. Eram ${nf0.format(C.saneamento_2010)}% em 2010.`],
      [reais(C.renda_2022_oficial), "de renda média mensal de quem sustenta a casa, em 2022."],
      [nf1.format(C.cvli_cidade), "mortes violentas por 100 mil habitantes ao ano, média de 2023 a 2025."],
    ]));
    const rolagem = () => { nav.classList.toggle("clara", hero.getBoundingClientRect().bottom < 64); revelar(); };
    addEventListener("scroll", rolagem, { passive: true, signal });
    rolagem();
    requestAnimationFrame(() => hero.classList.add("pronto"));
  });
  ciclo.parte("mapa dos bairros", () => {
    explorador = criarExplorador(ciclo, { pesos, marcos, abrirTour, prepararTour, sairDe: async (id) => { await telaAberta?.sair(); trajeto?.sairDe(id); } });
  });
  const aoRedimensionar: ((mudouLargura: boolean) => void)[] = [];
  ciclo.parte("evolução", () => {
    const e = criarEvolucao(ciclo, mostrarBairro);
    aoRedimensionar.push((mudou) => { if (mudou) e.redesenhar(); });
  });
  ciclo.parte("abertura", () => {
    const a = criarAbertura(ciclo, pesos, mostrarBairro);
    aoRedimensionar.push(() => a.redimensionar());
  });
  ciclo.parte("preços", () => criarPrecos(ciclo, mostrarBairro));
  ciclo.parte("ônibus", () => { trajeto = criarTrajeto(ciclo); });

  let espera = 0, largura = innerWidth;
  addEventListener("resize", () => {
    clearTimeout(espera);
    espera = window.setTimeout(() => {
      if (signal.aborted) return;
      const mudou = innerWidth !== largura;
      largura = innerWidth;
      for (const fn of aoRedimensionar) fn(mudou);
    }, 200);
  }, { signal });

  // ---------- links compartilhados: #b=ID, #b3d=ID[&marco=CHAVE], #rota=ID:destino, #tela=VISTA[&b=ID] ----------
  function abrirLink(e?: HashChangeEvent) {
    if (/^#tela=/.test(location.hash)) { if (explorador) void abrirTela(false); return; }
    // "voltar" saindo da tela cheia: o mapa já está onde a pessoa o deixou
    if (e && /#tela=/.test(e.oldURL)) return;
    const b = /^#b=(\d+)$/.exec(location.hash), t = /^#b3d=(\d+)(?:&marco=(\w+))?$/.exec(location.hash), r = /^#rota=(\d+):(\w+)$/.exec(location.hash);
    if (b) requestAnimationFrame(() => mostrarBairro(+b[1]));
    else if (t && POR_ID.has(+t[1])) void abrirTour(+t[1], t[2]);
    else if (r) requestAnimationFrame(() => trajeto?.abrir(`b${r[1]}`, r[2]));
  }
  addEventListener("hashchange", abrirLink, { signal });
  abrirLink();
});
