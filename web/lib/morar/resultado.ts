import L from "leaflet";
import { type Ciclo, depois } from "../ciclo";
import { BAIRROS, DADOS, POR_NOME } from "../dados/bairros";
import { EQUIP } from "../dados/equipamentos";
import { PRACAS } from "../dados/pracas";
import { TRANSPORTE } from "../dados/transporte";
import type { Bairro, FormaBairro, Quartos } from "../dados/tipos";
import { css, el, escapar, type Filho, movimentoReduzido, porId, rampa } from "../dom";
import { area, milhares, nf0, nfAte2, plural, reais, tempo } from "../formato";
import { caixa as caixaDe, dentro } from "../geo";
import { camadaSimples, criarMapa, DICA, type Camada } from "../mapa/base";
import { camadaHospitais } from "../mapa/hospitais";
import { contar, doBairro, doDestino, emComum } from "../mapa/linhas";
import { camadaPracas } from "../mapa/pracas";
import { CRITERIOS, minutos, NIVEIS, nomeDestino, type Respostas, type Resultado, RITMO, SITUACAO } from "./contas";
import { icone, type Icone } from "./icones";
import { rolar } from "./rolar";

const CURVA = "cubic-bezier(.2,.7,.1,1)";
const POR_AIS = BAIRROS.reduce((m, p) => m.set(p.ais, (m.get(p.ais) ?? 0) + 1), new Map<string, number>());

/** ponto bem dentro do polígono (o centro do retângulo cai fora em bairro em forma de "C") */
function pontoDentro(f: FormaBairro): [number, number] {
  const anel = f.geometry.coordinates[0], [x0, y0, x1, y1] = caixaDe(anel);
  let melhor: [number, number] = [(y0 + y1) / 2, (x0 + x1) / 2], dist = -1;
  for (let a = 1; a < 12; a++) for (let b = 1; b < 12; b++) {
    const x = x0 + ((x1 - x0) * a) / 12, y = y0 + ((y1 - y0) * b) / 12;
    if (!dentro(x, y, anel)) continue;
    const d = Math.min(...anel.map(([px, py]) => (px - x) ** 2 + (py - y) ** 2));
    if (d > dist) { dist = d; melhor = [y, x]; }
  }
  return melhor;
}

/** mapa, cards e ajustes do resultado */
export function criarResultado(ciclo: Ciclo, resp: Respostas, aoRefazer: () => void) {
  const REDUZIR = movimentoReduzido();
  const { r, TRAJETO } = resp;
  const RAMPA = rampa(), COR = { escuro: css("--cobalto-escuro"), neutro: css("--neutro"), papel: css("--papel-claro"), branco: "#ffffff" };
  const secao = porId("resultado"), cardsEl = porId("cards"), nav = document.querySelector(".nav")!;
  let ranking: Resultado[] = [], porBairro = new Map<number, Resultado>(), sel: number | null = null, mostrarFora = false;
  let regua: [number, number] = [0, 100];
  let mapa: L.Map | null = null;
  const formas = new Map<number, L.Polygon>(), pinos = L.layerGroup();
  const visiveis = () => ranking.filter((x) => mostrarFora || x.orc.sit !== "fora");
  const cards = () => [...cardsEl.querySelectorAll<HTMLElement>(".card")];

  // ---------- mapa ----------
  function montarMapa(): L.Map {
    const m = criarMapa(ciclo, "mapa-morar");
    const camada = L.geoJSON<Bairro>(DADOS.geojson, {
      style: () => ({ className: "bairro-forma", fillColor: COR.papel, fillOpacity: 1, color: COR.branco, weight: 0.8 }),
      onEachFeature(f: FormaBairro, layer) {
        const { id, nome } = f.properties, forma = layer as L.Polygon;
        formas.set(id, forma);
        forma.bindTooltip(() => {
          const x = porBairro.get(id);
          return `<b>${escapar(nome)}</b><span>${x ? `${nf0.format(x.match)}% · ${SITUACAO[x.orc.sit].rotulo.toLowerCase()}` : ""}</span>`;
        }, DICA);
        forma.on({ mouseover: () => realcar(id), mouseout: () => realcar(sel), click: () => selecionar(id, false) });
      },
    }).addTo(m);
    m.fitBounds(camada.getBounds(), { padding: [12, 12] });
    pinos.addTo(m);

    // praças (URBIFOR), hospitais e estações (OpenStreetMap), discretos e desligáveis
    const estacoes = L.layerGroup(EQUIP.estacoes.map(([la, lo, nome]) =>
      L.circleMarker([la, lo], { radius: 4, weight: 1.5, color: COR.escuro, fillColor: COR.escuro, fillOpacity: 1, className: "ponto-est" })
        .bindTooltip(`<b>${nome ? escapar(nome) : "Estação"}</b>`, { direction: "top", className: "dica-mapa" })));
    const chave = (txt: string, c: Camada, classe = "") => {
      const inp = el("input", { type: "checkbox" });
      inp.addEventListener("change", async () => {
        try { await c.ligar(inp.checked); } catch { inp.checked = false; void c.ligar(false); }
      });
      return el("label", { class: "chave chave-mini" }, [inp, el("span", { class: `chave-trilho ${classe}`.trim(), "aria-hidden": "true" }), `${txt} (${c.total})`]);
    };
    porId("camadas").replaceChildren(
      chave("Praças", camadaPracas(m, PRACAS), "chave-praca"),
      chave("Hospitais", camadaHospitais(m, EQUIP.hospitais)),
      chave("Metrô e VLT", camadaSimples(m, estacoes, EQUIP.estacoes.length)),
    );
    return m;
  }

  function estilo(x: Resultado): L.PathOptions {
    const fora = x.orc.sit === "fora", escolhido = sel === x.p.id, t = (x.match - regua[0]) / (regua[1] - regua[0] || 1);
    return {
      fillColor: fora ? COR.neutro : RAMPA[Math.max(0, Math.min(5, Math.floor(t * 6)))], fillOpacity: fora ? (mostrarFora ? 0.5 : 0.28) : 0.92,
      color: escolhido ? COR.escuro : COR.branco, weight: escolhido ? 3 : 0.8, dashArray: fora ? "3 3" : undefined,
    };
  }
  let pintura = 0; // uma pintura nova cancela a cascata da anterior
  function pintarMapa(animar: boolean) {
    const vez = ++pintura, cabem = ranking.filter((x) => x.orc.sit !== "fora"), notas = (cabem.length ? cabem : ranking).map((x) => x.match);
    regua = [Math.min(...notas), Math.max(...notas)];
    ranking.forEach((x, i) => {
      // dashArray vazio limpa o tracejado: o Leaflet ignora undefined
      const pintar = () => { if (vez === pintura) formas.get(x.p.id)?.setStyle({ dashArray: "", ...limpo(estilo(x)) }); };
      if (animar && !REDUZIR) depois(ciclo, 250 + i * 9, pintar); else pintar();
    });
    // os 5 melhores ganham um pino numerado que cai no lugar
    pinos.clearLayers();
    visiveis().slice(0, 5).forEach((x, i) => {
      L.marker(pontoDentro(DADOS.geojson.features.find((f) => f.properties.id === x.p.id)!), {
        keyboard: false, zIndexOffset: 1000 - i,
        icon: L.divIcon({ className: "pino-morar", html: `<span style="--i:${i};--d:${animar ? 900 : 60}ms">${i + 1}</span>`, iconSize: [30, 30], iconAnchor: [15, 30] }),
      }).on("click", () => selecionar(x.p.id, true)).addTo(pinos);
    });
  }
  const limpo = (o: L.PathOptions): L.PathOptions => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

  function realcar(id: number | null) {
    for (const x of ranking) {
      const forma = formas.get(x.p.id), st = estilo(x);
      if (x.p.id === id) { st.color = COR.escuro; st.weight = 3; }
      forma?.setStyle(limpo(st));
    }
    for (const c of cards()) c.classList.toggle("foco", Number(c.dataset.id) === id);
  }
  function selecionar(id: number, centralizar: boolean) {
    sel = sel === id && !centralizar ? null : id;
    realcar(sel);
    if (sel != null) formas.get(id)?.bringToFront();
    for (const c of cards()) c.setAttribute("aria-current", String(Number(c.dataset.id) === sel));
    if (sel == null) return;
    const behavior = REDUZIR ? "auto" : "smooth";
    if (!centralizar) { cards().find((c) => Number(c.dataset.id) === id)?.scrollIntoView({ behavior, block: "nearest" }); return; }
    const forma = formas.get(id);
    if (forma) mapa?.flyToBounds(forma.getBounds(), { padding: [60, 60], maxZoom: 14, duration: REDUZIR ? 0 : 0.8 });
    if (innerWidth <= 1080) porId("mapa-morar").scrollIntoView({ behavior, block: "center" });
  }

  // ---------- desenho ----------
  function render(animar: boolean) {
    // guarda onde cada card estava, para animar a troca de posição
    const antes = new Map(cards().map((c) => [c.dataset.id, { topo: c.getBoundingClientRect().top, match: Number(c.dataset.match) }]));
    ranking = resp.pontuar();
    porBairro = new Map(ranking.map((x) => [x.p.id, x]));
    pintarMapa(animar);
    resumo(); legenda(); avisos();

    const lista = visiveis().slice(0, 10);
    cardsEl.replaceChildren(...lista.map(card));
    if (!lista.length) cardsEl.append(el("li", { class: "card-vazio" }, [el("b", { texto: "Nenhum bairro cabe nesse orçamento." }), " Ajuste a renda ou a entrada, ou ligue “Mostrar fora do orçamento”."]));

    cards().forEach((c, i) => {
      const num = c.querySelector(".card-match b")!, velho = antes.get(c.dataset.id), match = Number(c.dataset.match);
      const contarAte = (dur: number) => rolar(num, velho?.match ?? 0, match, (v) => nf0.format(v), dur);
      if (REDUZIR) { contarAte(0); return; }
      if (animar) { c.classList.add("entra"); c.style.setProperty("--i", String(i)); depois(ciclo, 500 + i * 90, () => contarAte(900)); return; }
      contarAte(500);
      if (!velho) { c.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: CURVA }); return; }
      const dy = velho.topo - c.getBoundingClientRect().top;
      if (dy) c.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 560, easing: CURVA });
    });
    gravar();
  }
  function gravar() {
    const h = resp.paraHash();
    if (location.hash !== h) history.replaceState(null, "", h);
  }

  function card(x: Resultado, i: number): HTMLElement {
    const { p, orc } = x, sit = SITUACAO[orc.sit];
    const fortes = [...x.partes].sort((a, b) => b.v * b.w - a.v * a.w).filter((y) => y.v >= 60).slice(0, 2).map((y) => y.c.nome.toLowerCase());
    const fraco = [...x.partes].filter((y) => y.v < 40).sort((a, b) => b.w - a.w || a.v - b.v)[0]?.c.nome.toLowerCase();
    const leitura = [fortes.length && `Forte em ${fortes.join(" e ")}`, fraco && `atenção a ${fraco}`].filter(Boolean).join(" · ");
    const barras = [...x.partes].sort((a, b) => b.w - a.w).slice(0, 5).map(({ c, v }, k) => el("li", { class: x.fracos.includes(c) ? "fraco" : "" }, [
      el("span", { class: "barra-nome" }, [c.nome, resp.essencial(c) && el("i", { class: "essencial", title: "essencial", texto: "!" })]),
      el("span", { class: "barra-trilho" }, el("i", { style: `--v:${v / 100};--k:${k}` })),
      el("span", { class: "barra-valor", texto: nf0.format(v) }),
    ]));
    const li = el("li", { class: "card", "data-id": p.id, "data-match": Math.round(x.match), "aria-current": String(sel === p.id), tabindex: 0 }, [
      el("div", { class: "card-topo" }, [
        el("span", { class: "card-pos", texto: String(i + 1).padStart(2, "0") }),
        el("div", { class: "card-nome" }, [el("h3", { texto: p.nome }), el("p", { texto: `Regional ${p.regional} · ${nf0.format(p.pop_2022)} moradores` })]),
        el("p", { class: "card-match" }, [el("b", { texto: "0" }), el("small", { texto: "% compatível" })]),
      ]),
      el("div", { class: "card-orc" }, [
        el("span", { class: `selo selo-${sit.classe}`, texto: sit.rotulo }),
        el("span", { class: "card-preco" }, orc.preco ? [`≈ ${milhares(orc.preco.valor)}`, el("small", { texto: ` ${orc.preco.fonte}` })] : el("small", { texto: "sem anúncios suficientes" })),
      ]),
      barras.length > 0 && el("ul", { class: "card-barras" }, barras),
      linhaTrajeto(p), linhaLinhas(p),
      resp.peso(CRITERIOS[0]) > 0 && el("p", { class: "card-ais" }, `Segurança medida pela ${p.ais}, igual para os ${POR_AIS.get(p.ais)} bairros dela`),
      linhaPracas(p),
      el("div", { class: "card-pe" }, [el("p", { texto: leitura || "Equilibrado nos critérios escolhidos" }), el("a", { class: "link-botao", href: `/#b=${p.id}`, texto: "Abrir no painel ↗" })]),
    ]);
    const noLink = (e: Event) => !!(e.target as Element).closest("a");
    li.addEventListener("click", (e) => { if (!noLink(e)) selecionar(p.id, true); });
    li.addEventListener("keydown", (e) => { if (e.key === "Enter" && !noLink(e)) selecionar(p.id, true); });
    li.addEventListener("mouseenter", () => realcar(p.id));
    li.addEventListener("mouseleave", () => realcar(sel));
    return li;
  }
  function linhaTrajeto(p: Bairro): Filho {
    if (!r.destino) return null;
    const m = minutos(p, r.destino), destino = nomeDestino(r.destino);
    return el("p", { class: "card-trajeto" }, [
      el("i", { "aria-hidden": "true" }),
      m == null ? `Sem rota de ônibus até ${destino} em até 2h30` : `≈ ${tempo(m)} de ônibus até ${destino}`,
      el("a", { class: "link-botao", href: `/#rota=${p.id}:${r.destino}`, texto: "ver rota" }),
    ]);
  }
  // quantas linhas de ônibus e metrô passam no bairro (rede atual, scripts/13_linhas_bairros.py)
  function linhaLinhas(p: Bairro): Filho {
    const idxs = doBairro(p.id);
    if (!idxs.length) return null;
    const c = contar(idxs), destino = nomeDestino(r.destino);
    const extra = [c.arce && `${c.arce} ${plural(c.arce, "metropolitana")}`, c.metro && `${c.metro} de metrô/VLT`].filter(Boolean).join(", ");
    const diretas = r.destino ? emComum(idxs, doDestino(r.destino)).length : 0;
    return el("p", { class: "card-trajeto card-linhas" }, [
      el("i", { "aria-hidden": "true" }),
      `${idxs.length} linhas passam no bairro${extra ? ` (${extra})` : ""}`
        + (!r.destino ? "" : diretas ? ` · ${diretas} vão até ${destino} sem baldeação` : ` · nenhuma vai direto até ${destino}`),
    ]);
  }
  // praças do bairro (URBIFOR, 2019): só informação, não entra na compatibilidade
  function linhaPracas(p: Bairro): Filho {
    const q = PRACAS.bairros[p.id];
    return q && el("p", { class: "card-pracas" + (q.n ? "" : " sem") }, [
      el("i", { "aria-hidden": "true" }),
      q.n ? `${q.n} ${plural(q.n, "praça cadastrada", "praças cadastradas")} · ${area(q.area_m2)} · ${nfAte2.format(q.m2_hab)} m² por morador`
        : `Nenhuma praça no cadastro de ${PRACAS.ano}`,
    ]);
  }

  const quantosCabem = () => ranking.filter((x) => x.orc.sit === "cabe").length;
  function resumo() {
    const cabem = quantosCabem(), prioridades = resp.ativos().sort((a, b) => resp.peso(b) - resp.peso(a));
    const item = (t: string, v: string) => el("div", {}, [el("dt", { texto: t }), el("dd", { texto: v })]);
    porId("res-resumo").replaceChildren(
      el("dl", { class: "resumo-numeros" }, [
        item("teto do imóvel", milhares(resp.tetoTotal())),
        item(`cabem no orçamento · renda de ${reais(r.renda)}/mês, ${r.quartos} ${r.quartos === "1" ? "quarto" : "quartos"}`, `${cabem} ${plural(cabem, "bairro")}`),
      ]),
      el("ul", { class: "resumo-chips", "aria-label": "Suas prioridades" }, prioridades.length
        ? prioridades.map((c) => el("li", { class: resp.essencial(c) ? "forte" : "" }, [icone(c.icone, "px-mini"),
          `${c === TRAJETO ? `Trajeto até ${nomeDestino(r.destino)}` : c.nome} · ${NIVEIS[resp.nivelDe(c) ?? 0].rotulo.toLowerCase()}`]))
        : el("li", { texto: "Sem prioridades: todos os critérios com o mesmo peso" })),
    );
  }
  function legenda() {
    porId("legenda-morar").replaceChildren(
      el("p", { class: "legenda-titulo", texto: "Compatibilidade com você" }),
      el("div", { class: "legenda-escala", "aria-hidden": "true" }, RAMPA.map((c) => el("span", { style: `background:${c}` }))),
      el("div", { class: "legenda-rotulos" }, regua.map((v) => el("span", { texto: nf0.format(v) + "%" }))),
      el("p", { class: "legenda-sem" }, [el("i", { "aria-hidden": "true" }), "fora do orçamento"]),
    );
  }
  function avisos() {
    const cabem = quantosCabem(), aviso = porId("res-aviso");
    aviso.replaceChildren();
    if (cabem >= 3) return;
    const t = milhares(resp.tetoTotal()), perto = ranking.filter((x) => x.orc.preco).sort((a, b) => b.orc.razao - a.orc.razao)[0];
    aviso.append(el("p", { class: "aviso-orc" }, [
      el("b", { texto: cabem ? `Só ${cabem} ${plural(cabem, "bairro cabe", "bairros cabem")} num teto de ${t}. ` : `Nenhum bairro cabe num teto de ${t}. ` }),
      perto?.orc.preco ? `O mais perto é ${perto.p.nome}, com mediana de ${milhares(perto.orc.preco.valor)}. ` : "",
      "Aumente a entrada, mude o número de quartos em “Ajustar respostas” ou ligue “Mostrar fora do orçamento” para ver os bairros que combinam mesmo acima do teto.",
    ]));
  }

  // ---------- ajustes ao vivo ----------
  const ajustesEl = porId("ajustes"), ajustarBt = porId("ajustar");
  function grupo(nome: string, ic: Icone, opcoes: string[], atual: number | null, aoMudar: (i: number) => void): HTMLElement {
    const botoes = opcoes.map((o, i) => {
      const b = el("button", { type: "button", "aria-pressed": String(atual === i), texto: o });
      b.addEventListener("click", () => { botoes.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); aoMudar(i); render(false); });
      return b;
    });
    return el("div", { class: "ajuste" }, [
      el("span", { class: "ajuste-nome" }, [icone(ic, "px-mini"), nome]),
      el("div", { class: "segmentado", role: "group", "aria-label": nome }, botoes),
    ]);
  }
  function montarAjustes() {
    const campo = (rotulo: string, chave: "renda" | "entrada", minimo: number) => {
      const c = el("input", { type: "text", inputmode: "numeric", class: "ajuste-campo", value: nf0.format(r[chave]) });
      c.addEventListener("change", () => {
        const v = +c.value.replace(/\D/g, "");
        if (v >= minimo) r[chave] = v;
        c.value = nf0.format(r[chave]); render(false);
      });
      return el("label", {}, [el("span", { texto: rotulo }), c]);
    };
    const qs: Quartos[] = ["1", "2", "3", "4+"], niveis = NIVEIS.map((n) => n.rotulo);
    const destino = el("select", { class: "ajuste-campo ajuste-destino", "aria-label": "Para onde você vai todo dia" }, [
      el("option", { value: "", texto: "não vou todo dia" }),
      el("optgroup", { label: "Polos" }, TRANSPORTE.polos.map((q) => el("option", { value: q.id, texto: nomeDestino(q.id) }))),
      el("optgroup", { label: "Bairros" }, POR_NOME.map((p) => el("option", { value: `b${p.id}`, texto: p.nome }))),
    ]);
    destino.value = r.destino ?? "";
    destino.addEventListener("change", () => {
      resp.irPara(destino.value || null);
      if (r.destino && !r.deslocNivel) r.deslocNivel = 2;
      montarAjustes(); render(false);
      ajustesEl.querySelector<HTMLElement>(".ajuste-destino")?.focus();
    });
    ajustesEl.replaceChildren(
      el("div", { class: "ajustes-orc" }, [
        campo("Renda por mês (R$)", "renda", 500), campo("Entrada (R$)", "entrada", 0),
        grupo("Quartos", "casa", qs, qs.indexOf(r.quartos), (i) => { r.quartos = qs[i]; }),
      ]),
      el("div", { class: "ajustes-grade" }, [
        ...CRITERIOS.map((c) => grupo(c.nome, c.icone, niveis, r.niveis[c.id], (i) => { r.niveis[c.id] = i; })),
        grupo("Ritmo", "lua", RITMO.map((x) => x.rotulo), r.ritmo, (i) => { r.ritmo = i; }),
      ]),
      el("div", { class: "ajustes-trajeto" }, [
        el("label", {}, [el("span", { class: "ajuste-nome" }, [icone("pino", "px-mini"), "Trajeto: para onde vai todo dia"]), destino]),
        r.destino && grupo("Peso do trajeto", "onibus", niveis, r.deslocNivel, (i) => { r.deslocNivel = i; }),
      ]),
    );
  }
  const abrirAjustes = (abrir: boolean) => { ajustesEl.hidden = !abrir; ajustarBt.setAttribute("aria-expanded", String(abrir)); };
  ajustarBt.addEventListener("click", () => {
    const abrir = !!ajustesEl.hidden;
    if (abrir) montarAjustes();
    abrirAjustes(abrir);
    if (abrir && !REDUZIR) ajustesEl.animate([{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: CURVA });
  });
  const ctlFora = porId<HTMLInputElement>("ctl-fora");
  ctlFora.addEventListener("change", () => { mostrarFora = ctlFora.checked; render(false); });
  porId("refazer").addEventListener("click", () => {
    secao.hidden = true; secao.classList.remove("pronto");
    nav.classList.remove("clara");
    abrirAjustes(false);
    history.replaceState(null, "", location.pathname);
    window.scrollTo(0, 0);
    aoRefazer();
  });
  const copiarTxt = porId("copiar-texto"), COPIAR = copiarTxt.textContent;
  porId("copiar").addEventListener("click", async () => {
    gravar();
    try { await navigator.clipboard.writeText(location.href); copiarTxt.textContent = "Link copiado"; }
    catch { copiarTxt.textContent = "Copie o endereço da barra"; }
    depois(ciclo, 2200, () => { copiarTxt.textContent = COPIAR; });
  });

  return {
    abrir() {
      porId("quiz").hidden = true;
      secao.hidden = false;
      nav.classList.add("clara");
      window.scrollTo(0, 0);
      sel = null;
      if (mapa) mapa.invalidateSize(); else mapa = montarMapa();
      mostrarFora = ctlFora.checked;
      render(true);
      requestAnimationFrame(() => secao.classList.add("pronto"));
      const titulo = porId("res-titulo");
      titulo.setAttribute("tabindex", "-1");
      titulo.focus({ preventScroll: true });
    },
    redimensionar() { mapa?.invalidateSize(); },
  };
}
