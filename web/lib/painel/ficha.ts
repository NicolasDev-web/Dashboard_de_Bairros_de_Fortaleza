import type L from "leaflet";
import { CIDADE, eixos, faixa, indice, paginaDo, parecidos, posicao, sintese, textoAis, textoFaixa, type Pesos } from "../bairro";
import type { Ciclo } from "../ciclo";
import { compartilhar } from "../compartilhar";
import { BAIRROS, FORMAS, POR_ID } from "../dados/bairros";
import { EQUIP } from "../dados/equipamentos";
import { PRACAS } from "../dados/pracas";
import { PRECOS } from "../dados/precos";
import { STRAVA } from "../dados/rotas";
import type { Bairro } from "../dados/tipos";
import { el, porId, svg, type Filho } from "../dom";
import { nf0, nf1, nfAte2, plural, reais, sinal, tempo } from "../formato";
import { contorno } from "../geo";
import { ms, rolar } from "../movimento";
import * as Linhas from "../mapa/linhas";
import { minutosAteOCentro } from "../resumo";
import { criarFolha } from "./folha";

interface Opcoes {
  pesos: Pesos;
  /** quantos marcos em miniatura cada bairro tem no tour */
  marcos: Record<string, number>;
  /** grupo do mapa onde as linhas do bairro são desenhadas */
  camadaLinhas: L.LayerGroup; paneLinhas: string;
  abrirTour(id: number): void;
  prepararTour(id: number): void;
  sairDe(id: number): void;
  escolher(id: number): void;
  fechar(): void;
}

const N = BAIRROS.length;

export function criarFicha(ciclo: Ciclo, op: Opcoes) {
  const box = porId("ficha");
  const folha = criarFolha(ciclo, box, op.fechar); // no celular, a ficha sobe de baixo da tela
  let atual: Bairro | null = null;
  let linhasDe: number | null = null; // bairro cujas linhas estão no mapa
  let vivo: { indice: Text; pos: HTMLElement; pino: HTMLElement } | null = null; // o que muda com os pesos

  let rotularLinhas = () => {}; // o botão das linhas diz o que elas estão fazendo no mapa
  function limparLinhas() { op.camadaLinhas.clearLayers(); linhasDe = null; rotularLinhas(); }
  /** desenha no mapa as linhas do bairro que está na ficha, ou as tira */
  async function mostrarLinhas(sim: boolean): Promise<void> {
    const p = atual;
    if (!sim || !p) { limparLinhas(); return; }
    if (linhasDe === p.id) return;
    await Linhas.tracar(op.camadaLinhas, Linhas.doBairro(p.id), op.paneLinhas);
    if (atual !== p) { limparLinhas(); return; } // trocou de bairro no meio do carregamento
    linhasDe = p.id;
    rotularLinhas();
  }

  /** só o número e a posição: refazer a ficha inteira a cada passo do controle a fazia piscar. `de`: rola a partir desta nota */
  function atualizarIndice(de?: number) {
    if (!atual || !vivo) return;
    const pos = posicao(atual, op.pesos), nota = indice(atual, op.pesos);
    rolar(vivo.indice, de ?? nota, nota, (v) => nf0.format(v));
    vivo.pos.textContent = `${pos}º de ${N}`;
    vivo.pino.style.left = `${((pos - 0.5) / N) * 100}%`;
  }

  /** o que a ficha mostra agora, para a próxima partir daí: larguras das barras, posição, nota e o que estava aberto */
  function retrato() {
    return {
      nota: indice(atual!, op.pesos), pino: vivo!.pino.style.left, barras: [...box.querySelectorAll<HTMLElement>(".barra i")].map((i) => i.style.width),
      faixa: box.querySelector<HTMLElement>(".regua-faixa")!.style.cssText, aberto: !!box.querySelector<HTMLDetailsElement>(".ficha-mais")?.open, foco: box.contains(document.activeElement),
    };
  }

  function mostrar(id: number | null) {
    const antes = atual && vivo && id != null && id !== atual.id ? retrato() : null;
    atual = id == null ? null : POR_ID.get(id) ?? null;
    if (linhasDe !== null && linhasDe !== id) limparLinhas();
    if (!atual) {
      vivo = null;
      folha.fechar();
      box.replaceChildren(
        el("h3", { texto: "Escolha um bairro" }),
        el("p", { class: "ficha-vazia", texto: "Clique num bairro no mapa ou na lista para ver o resumo dele: índice, renda, saneamento, violência e como é morar lá." }),
      );
      return;
    }
    const p = atual;
    vivo = { indice: document.createTextNode(""), pos: el("p", { class: "ficha-pos" }), pino: el("i", { class: "regua-pino" }) };
    const [melhor, pior] = faixa(p);
    const corpo: Filho[] = [
      el("header", { class: "ficha-cabeca" }, [
        el("p", { class: "ficha-local", texto: `Regional ${p.regional} · ${nf0.format(p.pop_2022)} moradores` }),
        el("h3", { tabindex: "-1", texto: p.nome }),
        el("p", { class: "ficha-sintese", texto: sintese(p) }),
      ]),
      el("div", { class: "ficha-indice" }, [
        el("p", { class: "ficha-nota-num" }, [vivo.indice, el("small", { texto: "de 100" })]), vivo.pos,
        el("div", { class: "regua", "aria-hidden": "true" }, [
          el("i", { class: "regua-faixa", style: `left:${((melhor - 1) / N) * 100}%;width:${((pior - melhor + 1) / N) * 100}%` }), vivo.pino,
          el("span", { texto: "1º" }), el("span", { texto: `${N}º` }),
        ]),
        el("p", { class: "ficha-miudo", texto: textoFaixa([melhor, pior]) }),
      ]),
      listaEixos(p),
      morarAqui(p),
      tour(p),
      acoes(p),
      el("div", { class: "ficha-parte" }, [
        el("h4", { texto: "Bairros parecidos" }),
        el("div", { class: "ficha-chips" }, parecidos(p).map((q) => {
          const b = el("button", { type: "button", texto: q.nome });
          b.addEventListener("click", () => op.escolher(q.id));
          return b;
        })),
      ]),
      maisNumeros(p),
    ];
    box.replaceChildren(folha.cabo(p.nome), el("div", { class: "ficha-corpo" }, corpo));
    atualizarIndice(antes?.nota);
    folha.abrir();
    box.classList.toggle("entrando", !antes);
    if (!antes) return;
    // de um bairro para outro a ficha fica no lugar: as barras e a régua deslizam do valor anterior ao novo
    const faixaEl = box.querySelector<HTMLElement>(".regua-faixa")!, novas = [...box.querySelectorAll<HTMLElement>(".barra i")];
    const alvo = { pino: vivo.pino.style.left, faixa: faixaEl.style.cssText, barras: novas.map((i) => i.style.width) };
    vivo.pino.style.left = antes.pino; faixaEl.style.cssText = antes.faixa;
    novas.forEach((i, k) => { i.style.width = antes.barras[k] ?? alvo.barras[k]; });
    void box.offsetWidth;
    vivo.pino.style.left = alvo.pino; faixaEl.style.cssText = alvo.faixa;
    novas.forEach((i, k) => { i.style.width = alvo.barras[k]; });
    if (antes.aberto) box.querySelector<HTMLDetailsElement>(".ficha-mais")!.open = true;
    // quem estava com o foco dentro da ficha (nos bairros parecidos, por exemplo) continua nela
    if (antes.foco) box.querySelector<HTMLElement>("h3")!.focus({ preventScroll: true });
  }

  function listaEixos(p: Bairro) {
    const e = eixos(p);
    const eixo = (nome: string, valor: string, cidade: string, b: { v: number; media: number }, classe = "") => el("li", { class: classe }, [
      el("div", { class: "eixo-linha" }, [el("span", { texto: nome }), el("b", { texto: valor })]),
      el("div", { class: "barra", "aria-hidden": "true" }, [el("i", { style: `width:${Math.max(1, b.v)}%` }), el("em", { style: `left:${b.media}%` })]),
      el("p", { class: "ficha-miudo", texto: `cidade: ${cidade}` }),
    ]);
    return el("div", { class: "ficha-parte" }, [
      el("ul", { class: "eixos" }, [
        eixo("Renda", `${reais(p.renda_real_2022)} por mês`, reais(CIDADE.renda), e.renda),
        eixo("Esgoto em rede", `${nf0.format(p.saneamento_2022)}% das casas`, `${nf0.format(CIDADE.saneamento)}%`, e.saneamento),
        eixo("Mortes violentas", `${nf1.format(p.cvli_pond)} por 100 mil`, nf1.format(CIDADE.mortes), e.violencia, "violencia"),
      ]),
      el("p", { class: "ficha-miudo", texto: textoAis(p) }),
    ]);
  }

  function morarAqui(p: Bairro) {
    const x = PRECOS.bairros[p.id]?.todos, centro = minutosAteOCentro(p), hospital = EQUIP.bairros[p.id]?.dist_hospital_km, q = PRACAS.bairros[p.id];
    const item = (titulo: string, valor: string, nota: string) => el("div", {}, [el("dt", { texto: titulo }), el("dd", { texto: valor }), el("dd", { class: "nota", texto: nota })]);
    const rotas = el("button", { type: "button", class: "link-botao", texto: "Ver rotas de ônibus daqui →" });
    rotas.addEventListener("click", () => { folha.recolher(); op.sairDe(p.id); });
    return el("div", { class: "ficha-parte" }, [
      el("h4", { texto: "Morar aqui" }),
      el("dl", { class: "ficha-morar" }, [
        x && x.n >= PRECOS.min_amostra.bairro ? item("Preço do m²", reais(x.mediana), `mediana de ${nf0.format(x.n)} anúncios`)
          : item("Preço do m²", "–", x?.n ? `só ${x.n} ${plural(x.n, "anúncio")}, pouco para estimar` : "sem anúncios na coleta"),
        item("Ônibus ao Centro", centro == null ? "–" : tempo(centro), centro == null ? "sem rota em até 2h30" : "saindo de manhã, estimativa"),
        item("Hospital", hospital == null ? "–" : `${nf1.format(hospital)} km`, "o mais perto do centro do bairro"),
        item("Praças", q ? nf0.format(q.n) : "–", q?.n ? `${nfAte2.format(q.m2_hab)} m² por morador (${PRACAS.ano})` : `nenhuma no cadastro de ${PRACAS.ano}`),
      ]),
      rotas,
    ]);
  }

  function tour(p: Bairro) {
    const n = op.marcos[p.id] ?? 0;
    const bt = el("button", { type: "button", class: "ficha-3d" }, [
      svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }, [
        svg("path", { d: contorno(FORMAS.find((f) => f.properties === p)!), class: "base" }), svg("path", { d: contorno(FORMAS.find((f) => f.properties === p)!), class: "topo" }),
      ]),
      el("span", {}, [el("b", { texto: "Conhecer o bairro em 3D" }), el("small", { texto: n ? `a história e ${n} ${plural(n, "marco")} em maquete` : "a história contada sobre a maquete" })]),
    ]);
    bt.addEventListener("click", () => op.abrirTour(p.id));
    // só passar por cima não basta: espera o ponteiro parar um instante
    let espera = 0;
    bt.addEventListener("pointerenter", () => { espera = window.setTimeout(() => op.prepararTour(p.id), ms("toque")); });
    bt.addEventListener("pointerleave", () => clearTimeout(espera));
    bt.addEventListener("focus", () => op.prepararTour(p.id));
    return bt;
  }

  function acoes(p: Bairro) {
    const bt = el("button", { type: "button", class: "botao botao-contorno", texto: "Compartilhar" });
    bt.addEventListener("click", async () => {
      const r = await compartilhar(`${p.nome}, Fortaleza`, location.origin + paginaDo(p));
      if (!r) return;
      bt.textContent = r;
      setTimeout(() => { bt.textContent = "Compartilhar"; }, 2200);
    });
    return el("div", { class: "ficha-acoes" }, [
      el("a", { class: "botao botao-cheio", href: paginaDo(p), texto: "Página do bairro" }),
      el("a", { class: "botao botao-contorno", href: `/comparar?a=${paginaDo(p).split("/").pop()}`, texto: "Comparar" }), bt,
    ]);
  }

  function maisNumeros(p: Bairro) {
    const vr = p.var_renda_real_pct, vs = p.var_saneamento_pp, strava = STRAVA.bairros[p.id];
    const mudanca = (v: number, unidade: string, legenda: string) => el("div", {}, [el("b", { class: v < 0 ? "menos" : "", texto: sinal(v, nf0.format) + unidade }), legenda]);
    return el("details", { class: "ficha-mais" }, [
      el("summary", { texto: "Mais números" }),
      el("div", { class: "ficha-mudanca" }, [mudanca(vr, "%", "renda real desde 2010"), mudanca(vs, " p.p.", "esgoto em rede desde 2010")]),
      linhas(p),
      el("p", { class: "ficha-linha" }, ["Roubos registrados: ", el("b", { texto: `${nf0.format(p.cvp)} por 100 mil` }), `, na ${p.ais} inteira. Ficam fora do índice.`]),
      strava && el("p", { class: "ficha-linha" }, ["Movimento no Strava, de 0 a 100: ", el("b", { texto: `corrida ${nf0.format(strava[0])}` }), ", ", el("b", { texto: `pedal ${nf0.format(strava[1])}` })]),
    ]);
  }

  // linhas que passam no bairro (rede atual), com o botão para desenhá-las no mapa
  function linhas(p: Bairro) {
    const idxs = Linhas.doBairro(p.id);
    if (!idxs.length) return el("p", { class: "ficha-linha" }, "Nenhuma linha de ônibus com parada no bairro ou a até 300 m dele.");
    const c = Linhas.contar(idxs), MOSTRA = 16, nParadas = Linhas.paradasNoBairro(p.id);
    const partes = [c.onibus && `${c.onibus} ETUFOR`, c.arce && `${c.arce} ${plural(c.arce, "metropolitana")}`, c.metro && `${c.metro} de metrô/VLT`].filter(Boolean);
    const bt = el("button", { type: "button", class: "link-botao" });
    rotularLinhas = () => { bt.textContent = linhasDe === p.id ? "Tirar as linhas do mapa" : "Ver essas linhas no mapa →"; };
    rotularLinhas();
    bt.addEventListener("click", async () => {
      const tirar = linhasDe === p.id;
      try { await mostrarLinhas(!tirar); if (!tirar) folha.recolher(); }
      catch { bt.textContent = "Não deu para baixar as linhas. Tentar de novo"; }
    });
    return el("div", { class: "ficha-linhas" }, [
      el("p", {}, [el("b", { texto: `${idxs.length} ${plural(idxs.length, "linha")}` }), ` com parada no bairro ou a até ${Linhas.META_LINHAS.raio_m} m dele (${partes.join(", ")})`,
        nParadas ? `; ${nParadas} ${plural(nParadas, "parada")} dentro do bairro.` : "."]),
      el("div", { class: "selos" }, [...idxs.slice(0, MOSTRA).map((i) => Linhas.selo(i)),
        idxs.length > MOSTRA ? el("span", { class: "selos-mais", texto: `+${idxs.length - MOSTRA}` }) : null]),
      bt,
    ]);
  }

  return { mostrar, mostrarLinhas, atualizarIndice: () => atualizarIndice() };
}
