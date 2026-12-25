import L from "leaflet";
import type { Ciclo } from "../ciclo";
import { BAIRROS, DADOS } from "../dados/bairros";
import { PRECOS as P } from "../dados/precos";
import type { Bairro, Preco, Quartos, Regional } from "../dados/tipos";
import { css, el, movimentoReduzido, porId, rampa, segmentado, type Filho } from "../dom";
import { milhares, nf0, nf1, plural, reais } from "../formato";
import { criarMapa, DICA } from "../mapa/base";
import { chaoDaCidade } from "../mapa/cidade";
import { ms } from "../movimento";

const REGS = DADOS.regionais.features.map((f) => f.properties).sort((a, b) => a.regional - b.regional);
const DA_REG = new Map(REGS.map((r) => [r.regional, BAIRROS.filter((b) => b.regional === r.regional)]));
const MEDIDA = { mediana: "mediana", media: "média" };
const data = (iso: string) => iso.split("-").reverse().join("/");

/** preço do m² por regional, dos anúncios coletados com o PriceRadar (scripts/09_precos_priceradar.py) */
export function criarPrecos(ciclo: Ciclo, aoEscolherBairro: (id: number) => void): void {
  const REDUZIR = movimentoReduzido(), RAMPA = rampa(), ESCURO = css("--cobalto-escuro"), NEUTRO = css("--neutro"), BRANCO = "#ffffff";
  const estado: { medida: keyof typeof MEDIDA; quartos: Quartos | "todos"; sel: number; foco: number | null } = { medida: "mediana", quartos: "todos", sel: 0, foco: null };
  const dado = (r: number): Preco | undefined => P.regionais[r]?.[estado.quartos];
  const dadoBairro = (id: number): Preco | undefined => P.bairros[id]?.[estado.quartos];
  const val = (x: Preco) => x[estado.medida];

  // 6 classes de intervalos iguais entre a regional mais barata e a mais cara (a mesma rampa do mapa principal)
  let DOM = [0, 1];
  const cor = (v: number) => RAMPA[Math.max(0, Math.min(5, Math.floor(((v - DOM[0]) / (DOM[1] - DOM[0] || 1)) * 6)))];
  const ordem = () => [...REGS].sort((a, b) => {
    const x = dado(a.regional), y = dado(b.regional);
    if (!x || !y) return (y ? 1 : 0) - (x ? 1 : 0) || a.regional - b.regional;
    return val(y) - val(x);
  });

  // ---------- mapa ----------
  const mapa = criarMapa(ciclo, "mapa-precos", { maxZoom: 15 });
  const formas = new Map<number, L.Polygon>();
  function estilo({ regional: r }: Regional): L.PathOptions {
    const x = dado(r), ativo = estado.sel === r || estado.foco === r;
    return {
      fillColor: x ? cor(val(x)) : NEUTRO, fillOpacity: x?.pouco_confiavel ? 0.45 : 0.92,
      color: ativo ? ESCURO : BRANCO, weight: ativo ? 3 : 1.4, dashArray: x?.pouco_confiavel && !ativo ? "4 3" : undefined,
    };
  }
  const camada = L.geoJSON<Regional>(DADOS.regionais, {
    onEachFeature(f, layer) {
      const r = f.properties.regional;
      formas.set(r, layer as L.Polygon);
      layer.bindTooltip(() => { const x = dado(r); return `<b>Regional ${r}</b><span>${x ? `${reais(val(x))}/m²` : "sem anúncios"}</span>`; }, DICA);
      layer.on({ mouseover: () => focar(r), mouseout: () => focar(null), click: () => selecionar(r, false) });
    },
  }).addTo(mapa);
  mapa.fitBounds(camada.getBounds(), { padding: [12, 12] });
  const numerosMapa = new Map(REGS.map(({ regional: r, rotulo }) => [r, L.marker(rotulo, {
    keyboard: false, icon: L.divIcon({ className: "reg-num", html: String(r), iconSize: [24, 24] }),
  }).on({ click: () => selecionar(r, false), mouseover: () => focar(r), mouseout: () => focar(null) }).addTo(mapa)]));
  void chaoDaCidade(mapa);

  function pintar() {
    camada.setStyle((f) => estilo(f!.properties as Regional));
    formas.get(estado.foco ?? estado.sel)?.bringToFront();
    numerosMapa.forEach((m, r) => m.getElement()?.classList.toggle("ativa", r === estado.sel));
  }
  function legenda() {
    const q = estado.quartos === "todos" ? "" : `, ${estado.quartos} ${estado.quartos === "1" ? "quarto" : "quartos"}`;
    const partes: HTMLElement[] = [
      el("p", { class: "legenda-titulo", texto: `Preço do m², ${MEDIDA[estado.medida]}${q}` }),
      el("div", { class: "legenda-escala", "aria-hidden": "true" }, RAMPA.map((c) => el("span", { style: `background:${c}` }))),
      el("div", { class: "legenda-rotulos" }, DOM.map((v) => el("span", { texto: reais(v) }))),
    ];
    if (REGS.some((r) => !dado(r.regional))) partes.push(el("p", { class: "legenda-sem" }, [el("i", { "aria-hidden": "true" }), "sem anúncios"]));
    porId("legenda-precos").replaceChildren(...partes);
  }

  // ---------- lista ----------
  const listaEl = porId("regionais-lista");
  let botoes = new Map<number, HTMLButtonElement>();
  function lista() {
    const regs = ordem(), comDado = regs.map((r) => dado(r.regional)).filter((x) => x != null);
    // régua comum para as faixas: da menor ponta de baixo à maior ponta de cima
    const lo = Math.min(...comDado.map((x) => x.p25)), hi = Math.max(...comDado.map((x) => x.p75));
    const pct = (v: number) => ((v - lo) / (hi - lo || 1)) * 100;
    let pos = 0;
    botoes = new Map();
    listaEl.replaceChildren(...regs.map(({ regional: r }) => {
      const x = dado(r);
      const nomes = [...DA_REG.get(r)!].sort((a, b) => b.pop_2022 - a.pop_2022).slice(0, 3).map((b) => b.nome).join(", ");
      const b = el("button", { type: "button", "aria-current": String(estado.sel === r) }, [
        el("span", { class: "rk-pos", texto: x ? ++pos : "–" }),
        el("span", { class: "rota-nome" }, [el("span", { class: "rk-nome", texto: `Regional ${r}` }), el("small", { texto: nomes })]),
        ...(x ? [
          el("span", { class: "faixa", title: `Metade dos anúncios entre ${reais(x.p25)} e ${reais(x.p75)} por m²` }, [
            el("i", { class: "faixa-iqr", style: `left:${pct(x.p25)}%;width:${Math.max(1, pct(x.p75) - pct(x.p25))}%` }),
            el("b", { class: "faixa-valor", style: `left:${Math.max(0, Math.min(100, pct(val(x))))}%` }),
          ]),
          el("span", { class: "reg-valor" }, [
            el("span", { texto: reais(val(x)) }),
            el("small", { texto: `${nf0.format(x.n)} ${plural(x.n, "anúncio")}${x.pouco_confiavel ? " · poucos" : ""}` }),
          ]),
        ] : [el("span", { class: "faixa faixa-vazia", "aria-hidden": "true" }), el("span", { class: "reg-valor" }, el("small", { texto: "sem anúncios" }))]),
      ]);
      b.addEventListener("click", () => selecionar(r, true));
      b.addEventListener("mouseenter", () => focar(r));
      b.addEventListener("mouseleave", () => focar(null));
      botoes.set(r, b);
      return el("li", {}, b);
    }));
    porId("regionais-pe").textContent =
      `Cidade inteira: ${reais(P.cidade_resumo.mediana)}/m² de mediana e ${reais(P.cidade_resumo.media)}/m² de média. ` +
      "A barra mostra onde fica a metade do meio dos anúncios; o traço é o valor da regional.";
  }

  // ---------- detalhe ----------
  function detalhe() {
    const box = porId("regional-detalhe"), r = REGS.find((x) => x.regional === estado.sel);
    if (!r) return;
    const x = dado(r.regional), bs = DA_REG.get(r.regional)!;
    const kpis = x ? el("dl", { class: "detalhe-numeros" }, ([
      [reais(val(x)), `por m², ${MEDIDA[estado.medida]}` + (estado.medida === "mediana" ? ` (média ${reais(x.media)})` : ` (mediana ${reais(x.mediana)})`)],
      [`${reais(x.p25)} a ${reais(x.p75)}`, "por m², a metade do meio dos anúncios"],
      [milhares(x.preco_mediano), `preço mediano do imóvel, ${nf0.format(x.area_mediana)} m² de área mediana`],
      [nf0.format(x.n), x.pouco_confiavel ? "anúncios: amostra pequena, leia com cuidado" : "anúncios usados"],
    ]).map(([v, t]) => el("div", {}, [el("dt", { texto: t }), el("dd", { texto: v })]))) : null;
    // sempre as quatro classes, para comparar tipologias na mesma regional
    const porQuartos = el("div", { class: "detalhe-quartos" }, [
      el("h4", { texto: `Por número de quartos (${MEDIDA[estado.medida]} do m²)` }),
      el("ul", {}, (["1", "2", "3", "4+"] as const).map((q) => {
        const y = P.regionais[r.regional]?.[q];
        return el("li", { class: q === estado.quartos ? "atual" : "" }, [
          el("span", { texto: `${q} ${q === "1" ? "quarto" : "quartos"}` }), el("b", { texto: y ? reais(val(y)) : "–" }),
          el("small", { texto: y ? `${nf0.format(y.n)} ${plural(y.n, "anúncio")}` : "sem anúncios" }),
        ]);
      })),
    ]);
    // com preço, do mais caro ao mais barato; os sem anúncio numa linha no fim
    const comPreco = bs.flatMap((b) => { const y = dadoBairro(b.id); return y ? [{ b, y }] : []; }).sort((a, b) => val(b.y) - val(a.y));
    const semPreco = bs.filter((b) => !dadoBairro(b.id)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const max = Math.max(1, ...comPreco.map(({ y }) => val(y)));
    const botao = (b: Bairro, filhos: Filho | Filho[]) => {
      const bt = el("button", { type: "button", title: `Ver ${b.nome} no mapa dos bairros` }, filhos);
      bt.addEventListener("click", () => aoEscolherBairro(b.id));
      return bt;
    };
    const bairros = el("div", { class: "detalhe-bairros" }, [
      el("h4", { texto: "Bairros da regional" }),
      comPreco.length ? el("ol", {}, comPreco.map(({ b, y }) => el("li", { class: y.pouco_confiavel ? "pouco" : "" }, botao(b, [
        el("span", { class: "rk-nome", texto: b.nome }),
        el("span", { class: "rk-barra", "aria-hidden": "true" }, el("i", { style: `width:${(val(y) / max) * 100}%` })),
        el("span", { class: "rk-valor", texto: reais(val(y)) }),
        el("small", { texto: `${nf0.format(y.n)}${y.pouco_confiavel ? " · poucos" : ""}` }),
      ])))) : null,
      semPreco.length ? el("p", { class: "detalhe-sem" }, [
        el("span", { texto: "Sem anúncios suficientes: " }), ...semPreco.flatMap((b, i) => [i ? ", " : "", botao(b, b.nome)]),
      ]) : null,
    ]);
    box.replaceChildren(
      el("div", { class: "detalhe-cabeca" }, [
        el("h3", { texto: `Regional ${r.regional}` }),
        el("p", { texto: `${r.n_bairros} bairros · ${nf0.format(r.pop_2022)} moradores · ${nf1.format(r.area_km2)} km²` }),
      ]),
      el("div", { class: "detalhe-grade" }, [el("div", {}, [kpis, porQuartos]), bairros]),
    );
    box.classList.remove("entrando"); void box.offsetWidth; box.classList.add("entrando");
  }

  // ---------- estado ----------
  function focar(r: number | null) {
    estado.foco = r;
    pintar();
    botoes.forEach((b, k) => b.classList.toggle("foco", k === r));
  }
  function selecionar(r: number, centralizar: boolean) {
    estado.sel = r;
    pintar();
    botoes.forEach((b, k) => b.setAttribute("aria-current", String(k === r)));
    detalhe();
    const forma = formas.get(r);
    if (centralizar && forma) mapa.flyToBounds(forma.getBounds(), { padding: [40, 40], maxZoom: 13, duration: REDUZIR ? 0 : ms("cena") / 1000 });
  }
  function atualizar() {
    const v = REGS.flatMap((r) => { const x = dado(r.regional); return x ? [val(x)] : []; });
    DOM = v.length ? [Math.min(...v), Math.max(...v)] : [0, 1];
    pintar(); legenda(); lista(); detalhe();
  }
  segmentado("ctl-medida", (v) => { estado.medida = v as keyof typeof MEDIDA; atualizar(); });
  segmentado("ctl-quartos", (v) => { estado.quartos = v as Quartos | "todos"; atualizar(); });

  const periodo = P.coleta_inicio === P.coleta_fim ? `em ${data(P.coleta_fim)}` : `entre ${data(P.coleta_inicio)} e ${data(P.coleta_fim)}`;
  porId("precos-nota").textContent =
    `${nf0.format(P.total)} anúncios de venda de apartamentos em ${Object.keys(P.portais).length} portais, coletados pelo PriceRadar ${periodo}. ` +
    "A mediana não se move com anúncio fora da curva; a média é a conta simples.";
  estado.sel = ordem()[0].regional;
  atualizar();
}
