import type L from "leaflet";
import { BAIRROS, POR_ID } from "../dados/bairros";
import { EQUIP } from "../dados/equipamentos";
import { PRACAS } from "../dados/pracas";
import { PRECOS } from "../dados/precos";
import { STRAVA } from "../dados/rotas";
import { TRANSPORTE as T } from "../dados/transporte";
import type { Bairro } from "../dados/tipos";
import { el, porId } from "../dom";
import { area, nf0, nf1, nfAte2, plural, reais, sinal, tempo } from "../formato";
import * as Linhas from "../mapa/linhas";
import { indice, type Pesos } from "./indicadores";

interface Opcoes {
  pesos: Pesos;
  /** quantos marcos em miniatura cada bairro tem no tour */
  marcos: Record<string, number>;
  /** grupo do mapa onde as linhas do bairro são desenhadas */
  camadaLinhas: L.LayerGroup; paneLinhas: string;
  abrirTour(id: number): void;
  sairDe(id: number): void;
}

export function criarFicha(op: Opcoes) {
  const box = porId("ficha");
  let atual: Bairro | null = null;
  let linhasDe: number | null = null; // bairro cujas linhas estão no mapa
  let vivo: { indice: Text; pos: HTMLElement } | null = null; // o que muda com os pesos

  const posicao = (p: Bairro) => BAIRROS.filter((q) => indice(q, op.pesos) > indice(p, op.pesos)).length + 1;

  function limparLinhas() { op.camadaLinhas.clearLayers(); linhasDe = null; }

  /** só o número e a posição: refazer a ficha inteira a cada passo do controle a fazia piscar */
  function atualizarIndice() {
    if (!atual || !vivo) return;
    vivo.indice.data = nf0.format(indice(atual, op.pesos));
    vivo.pos.textContent = `${posicao(atual)}º de 121 no índice`;
  }

  function mostrar(id: number | null) {
    atual = id == null ? null : POR_ID.get(id) ?? null;
    if (linhasDe !== null && linhasDe !== id) limparLinhas();
    if (!atual) {
      vivo = null;
      box.replaceChildren(
        el("p", { class: "ficha-ais", texto: "Nenhum bairro selecionado" }),
        el("h3", { texto: "Escolha um bairro" }),
        el("p", { class: "ficha-vazia", texto: "Clique num bairro no mapa ou na lista abaixo para ver a renda, o saneamento, a segurança e quanto ele mudou desde 2010." }),
      );
      return;
    }
    const p = atual, vr = p.var_renda_real_pct, vs = p.var_saneamento_pp;
    vivo = { indice: document.createTextNode(""), pos: el("p", { class: "ficha-pos" }) };
    const eixo = (nome: string, valor: string, nota: number) => el("li", {}, [
      el("div", { class: "eixo-linha" }, [el("span", { texto: nome }), el("span", { texto: valor })]),
      el("div", { class: "barra", role: "img", "aria-label": `${nome}: nota ${nf0.format(nota)} de 100` }, el("i", { style: `width:${Math.max(1, nota)}%` })),
    ]);
    const mudanca = (v: number, unidade: string, legenda: string) =>
      el("div", {}, [el("b", { class: v < 0 ? "menos" : "", texto: sinal(v, nf0.format) + unidade }), legenda]);
    const strava = STRAVA.bairros[p.id], hospital = EQUIP.bairros[p.id]?.dist_hospital_km;
    const partes: (HTMLElement | null)[] = [
      el("p", { class: "ficha-ais", texto: `Regional ${p.regional} · ${p.ais}, ${nf0.format(p.pop_2022)} moradores` }),
      el("h3", { texto: p.nome }),
      tour(p),
      el("div", { class: "ficha-topo" }, [el("p", { class: "ficha-indice" }, [vivo.indice, el("small", { texto: "de 100" })]), vivo.pos]),
      el("ul", { class: "eixos" }, [
        eixo("Renda", reais(p.renda_real_2022) + " por mês", p.score_renda_2022),
        eixo("Saneamento", nf0.format(p.saneamento_2022) + "% com esgoto em rede", p.score_saneamento_2022),
        eixo("Segurança", `${nf1.format(p.cvli_pond)} mortes violentas por 100 mil`, p.score_seguranca),
      ]),
      el("p", { class: "ficha-nota" }, `Segurança medida pela ${p.ais}: o mesmo valor para os ${p.n_bairros_ais} bairros dela. Roubos registrados: ${nf0.format(p.cvp)} por 100 mil, fora da nota.`),
      el("div", { class: "ficha-mudanca" }, [mudanca(vr, "%", "renda real desde 2010"), mudanca(vs, " p.p.", "esgoto em rede desde 2010")]),
      strava ? el("p", { class: "ficha-strava" }, [
        "Movimento no Strava, de 0 a 100: ", el("b", { texto: `corrida ${nf0.format(strava[0])}` }), ", ", el("b", { texto: `pedal ${nf0.format(strava[1])}` }),
      ]) : null,
      onibus(p), linhas(p), pracas(p),
      hospital != null ? el("p", { class: "ficha-strava" }, ["Hospital mais próximo: ", el("b", { texto: `${nf1.format(hospital)} km` }), " do centro do bairro"]) : null,
      preco(p),
    ];
    box.replaceChildren(...partes.filter((x) => x != null));
    atualizarIndice();
    box.classList.remove("entrando"); void box.offsetWidth; box.classList.add("entrando");
  }

  function tour(p: Bairro) {
    const n = op.marcos[p.id] ?? 0;
    const bt = el("button", { type: "button", class: "botao botao-cheio" }, [el("span", { class: "botao-icone", "aria-hidden": "true", texto: "↗" }), "Conhecer o bairro em 3D"]);
    bt.addEventListener("click", () => op.abrirTour(p.id));
    return el("div", { class: "ficha-3d" }, [bt, n ? el("span", { class: "selo-3d", texto: n === 1 ? "com marco em miniatura" : `com ${n} marcos em miniatura` }) : null]);
  }

  // tempo de ônibus até três polos de referência e atalho para a seção de rotas
  function onibus(p: Bairro) {
    const p50 = T.tempos[`b${p.id}`]?.[1];
    if (!p50) return null;
    const polos = ["p_centro", "p_aldeota", "p_beira_mar"].map((id) => T.polos.find((q) => q.id === id)).filter((q) => q != null);
    const bt = el("button", { type: "button", class: "link-botao", texto: "Ver rotas de ônibus a partir daqui →" });
    bt.addEventListener("click", () => op.sairDe(p.id));
    return el("div", { class: "ficha-onibus" }, [
      el("p", { texto: "De ônibus, saindo de manhã (estimativa):" }),
      el("ul", {}, polos.map((q) => {
        const m = p50[T.destinos.indexOf(q.id)];
        return el("li", {}, [el("b", { texto: m == null ? "–" : tempo(m) }), q.nome.replace(/ \(.*\)$/, "")]);
      })),
      bt,
    ]);
  }

  // linhas que passam no bairro (rede atual), com o botão para desenhá-las no mapa
  function linhas(p: Bairro) {
    const idxs = Linhas.doBairro(p.id);
    if (!idxs.length) return el("p", { class: "ficha-strava" }, "Nenhuma linha de ônibus com parada no bairro ou a até 300 m dele.");
    const c = Linhas.contar(idxs), MOSTRA = 16, nParadas = Linhas.paradasNoBairro(p.id);
    const partes = [c.onibus && `${c.onibus} ETUFOR`, c.arce && `${c.arce} ${plural(c.arce, "metropolitana")}`, c.metro && `${c.metro} de metrô/VLT`].filter(Boolean);
    const bt = el("button", { type: "button", class: "link-botao" });
    const rotular = () => { bt.textContent = linhasDe === p.id ? "Tirar as linhas do mapa" : "Ver essas linhas no mapa →"; };
    rotular();
    bt.addEventListener("click", async () => {
      if (linhasDe === p.id) limparLinhas();
      else {
        try { await Linhas.tracar(op.camadaLinhas, idxs, op.paneLinhas); }
        catch { bt.textContent = "Não deu para baixar as linhas. Tentar de novo"; return; }
        if (atual !== p) { limparLinhas(); return; } // trocou de bairro no meio do carregamento
        linhasDe = p.id;
      }
      rotular();
    });
    return el("div", { class: "ficha-linhas" }, [
      el("p", {}, [el("b", { texto: `${idxs.length} linhas` }), ` passam no bairro ou a até ${Linhas.META_LINHAS.raio_m} m dele (${partes.join(", ")})`,
        nParadas ? `; ${nParadas} ${plural(nParadas, "parada")} dentro do bairro.` : "."]),
      el("div", { class: "selos" }, [...idxs.slice(0, MOSTRA).map((i) => Linhas.selo(i)),
        idxs.length > MOSTRA ? el("span", { class: "selos-mais", texto: `+${idxs.length - MOSTRA}` }) : null]),
      bt,
    ]);
  }

  function pracas(p: Bairro) {
    const q = PRACAS.bairros[p.id];
    if (!q) return null;
    if (!q.n) return el("p", { class: "ficha-strava" }, `Nenhuma praça no cadastro da URBIFOR (${PRACAS.ano}): pode faltar praça ou só o cadastro.`);
    return el("p", { class: "ficha-strava" }, [
      "Praças cadastradas: ", el("b", { texto: `${q.n} ${plural(q.n, "espaço")}, ${area(q.area_m2)}` }),
      ` · ${nfAte2.format(q.m2_hab)} m² por morador (cidade: ${nfAte2.format(PRACAS.cidade.m2_por_morador)})`,
    ]);
  }

  function preco(p: Bairro) {
    const x = PRECOS.bairros[p.id]?.todos;
    if (!x) return null;
    if (x.n < PRECOS.min_amostra.bairro) return el("p", { class: "ficha-strava" }, `Preço do m²: só ${x.n} ${plural(x.n, "anúncio")} no bairro, pouco para estimar (veja a regional em Preços).`);
    return el("p", { class: "ficha-strava" }, ["Preço do m² nos anúncios: ", el("b", { texto: `${reais(x.mediana)} (mediana)` }), `, ${nf0.format(x.n)} anúncios`]);
  }

  return { mostrar, atualizarIndice };
}
