import L from "leaflet";
import { type Ciclo, depois } from "../ciclo";
import { paginaDo, sintese, slug } from "../bairro";
import { BAIRROS, DADOS, POR_NOME } from "../dados/bairros";
import { EQUIP } from "../dados/equipamentos";
import { PRACAS } from "../dados/pracas";
import { TRANSPORTE } from "../dados/transporte";
import type { Bairro, FormaBairro, Quartos } from "../dados/tipos";
import { css, el, escapar, type Filho, movimentoReduzido, porId, rampa } from "../dom";
import { area, milhares as emMilhares, nf0, nfAte2, plural, reais as emReais, tempo } from "../formato";
import { camadaSimples, criarMapa, DICA, type Camada } from "../mapa/base";
import { chaoDaCidade, pontoDentro } from "../mapa/cidade";
import { camadaHospitais } from "../mapa/hospitais";
import { contar, doBairro, doDestino, emComum } from "../mapa/linhas";
import { camadaPracas } from "../mapa/pracas";
import { CRITERIOS, colocacao, minutos, NIVEIS, nomeDestino, type Respostas, type Resultado, RITMO, SITUACAO } from "./contas";
import { rendaPara } from "./financiamento";
import { icone, type Icone } from "./icones";
import { curvaCss, ms, rolar } from "../movimento";
import type { Palco } from "./palco";

const POR_AIS = BAIRROS.reduce((m, p) => m.set(p.ais, (m.get(p.ais) ?? 0) + 1), new Map<string, number>());

// o cifrão não se separa do número na quebra de linha
const preso = (t: string) => t.replace(" ", "\u00a0"), milhares = (v: number) => preso(emMilhares(v)), reais = (v: number) => preso(emReais(v));

/** o vencedor no palco e, embaixo, mapa, cards e ajustes */
export function criarResultado(ciclo: Ciclo, resp: Respostas, palco: Palco, aoRefazer: (passo: number) => void) {
  const REDUZIR = movimentoReduzido();
  const { r, TRAJETO } = resp;
  const RAMPA = rampa(), COR = { escuro: css("--cobalto-escuro"), neutro: css("--neutro"), papel: css("--papel-claro"), branco: "#ffffff" };
  const secao = porId("resultado"), cardsEl = porId("cards"), quiz = porId("quiz"), vencedorEl = porId("vencedor"), atrasEl = porId("logo-atras");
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
    void chaoDaCidade(m);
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
  function pintarMapa() {
    const cabem = ranking.filter((x) => x.orc.sit !== "fora"), notas = (cabem.length ? cabem : ranking).map((x) => x.match);
    regua = [Math.min(...notas), Math.max(...notas)];
    // dashArray vazio limpa o tracejado: o Leaflet ignora undefined
    for (const x of ranking) formas.get(x.p.id)?.setStyle({ dashArray: "", ...limpo(estilo(x)) });
    // os 5 melhores ganham um pino numerado
    pinos.clearLayers();
    visiveis().slice(0, 5).forEach((x, i) => {
      L.marker(pontoDentro(x.p.id), {
        keyboard: false, zIndexOffset: 1000 - i,
        icon: L.divIcon({ className: "pino-morar", html: `<span style="--i:${i}">${i + 1}</span>`, iconSize: [30, 30], iconAnchor: [15, 30] }),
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
    if (forma) mapa?.flyToBounds(forma.getBounds(), { padding: [60, 60], maxZoom: 14, duration: REDUZIR ? 0 : ms("cena") / 1000 });
    if (innerWidth <= 1080) porId("mapa-morar").scrollIntoView({ behavior, block: "center" });
  }

  // ---------- desenho ----------
  function render() {
    // guarda onde cada card estava, para animar a troca de posição
    const antes = new Map(cards().map((c) => [c.dataset.id, { topo: c.getBoundingClientRect().top, match: Number(c.dataset.match) }]));
    ranking = resp.pontuar();
    porBairro = new Map(ranking.map((x) => [x.p.id, x]));
    const todos = visiveis(), lista = todos.slice(0, 10);
    vencedor(todos);
    pintarMapa();
    resumo(); legenda(); avisos();
    porId("lista-titulo").textContent = lista.length > 1 ? `Os ${lista.length} que mais combinam` : lista.length ? "O único no páreo" : "Mude uma resposta e veja quem entra";
    secao.classList.toggle("vazia", !lista.length);
    cardsEl.replaceChildren(...lista.map(card));
    if (!lista.length) cardsEl.append(el("li", { class: "card-vazio" }, [el("b", { texto: "Nenhum bairro cabe nesse orçamento." }), " Ajuste a renda ou a entrada, ou ligue “Mostrar fora do orçamento”."]));

    cards().forEach((c) => {
      const velho = antes.get(c.dataset.id), match = Number(c.dataset.match);
      // na chegada os cards já estão prontos; nos ajustes, trocam de lugar à vista de todos
      rolar(c.querySelector(".card-match b")!, antes.size ? velho?.match ?? 0 : match, match, (v) => nf0.format(v));
      if (REDUZIR || !antes.size) return;
      if (!velho) { c.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: ms("media"), easing: curvaCss("entrar") }); return; }
      const dy = velho.topo - c.getBoundingClientRect().top;
      if (dy) c.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: ms("lenta"), easing: curvaCss("mover") });
    });
    gravar();
  }

  // ---------- o vencedor, no palco ----------
  /** o bairro que o orçamento chega mais perto de pagar */
  const maisPerto = () => ranking.filter((x) => x.orc.preco).sort((a, b) => b.orc.razao - a.orc.razao)[0] as Resultado | undefined;
  let noPalco: { id: number; match: number } | null = null;
  function vencedor(lista: Resultado[]) {
    const [x, segundo] = lista, t = resp.tetoTotal();
    const mudou = noPalco?.id !== x?.p.id;
    if (!x) {
      const perto = maisPerto();
      atrasEl.replaceChildren();
      palco.resultado([], perto);
      const preco = perto?.orc.preco?.valor;
      const mostrar = el("button", { type: "button", class: "botao botao-claro" }, [el("span", { class: "botao-icone", "aria-hidden": "true", texto: "→" }), "Ver quem combina, sem olhar o preço"]);
      mostrar.addEventListener("click", () => { ctlFora.checked = mostrarFora = true; render(); });
      const orcar = el("button", { type: "button", class: "botao botao-contorno-claro" }, [el("span", { class: "botao-icone", "aria-hidden": "true", texto: "←" }), "Mudar o orçamento"]);
      orcar.addEventListener("click", () => refazer(1));
      vencedorEl.replaceChildren(
        el("p", { class: "rotulo" }, [el("span", { class: "rotulo-marca", "aria-hidden": "true" }), "Seu resultado"]),
        el("h1", { id: "res-titulo", class: "vencedor-nome longo", tabindex: "-1", texto: `Nenhum bairro cabe em ${milhares(t)}` }),
        el("p", { class: "vencedor-sintese" }, perto && preco ? [
          "Quem chega mais perto é ", el("a", { href: paginaDo(perto.p), texto: perto.p.nome }), `, com preço mediano de ${milhares(preco)}. Com a mesma entrada, ele caberia numa renda de ${reais(rendaPara(preco, r.entrada))} por mês.`,
        ] : []),
        el("div", { class: "vencedor-acoes" }, [mostrar, orcar]),
      );
      noPalco = null;
      return;
    }
    const { p, orc } = x, match = Math.round(x.match), sit = SITUACAO[orc.sit];
    logoAtras(x, lista.slice(1, 5)); // antes do palco: esta lista muda a altura que sobra para a cidade
    palco.resultado(lista);
    const numero = el("b", { texto: nf0.format(match) });
    vencedorEl.replaceChildren(
      el("p", { class: "rotulo" }, [el("span", { class: "rotulo-marca", "aria-hidden": "true" }), mostrarFora ? "Seu primeiro lugar entre os 121 bairros" : segundo ? `Seu primeiro lugar entre ${lista.length} bairros no páreo` : "O único no páreo com esse orçamento"]),
      el("h1", { id: "res-titulo", class: `vencedor-nome${p.nome.length > 22 || p.nome.split(/[ -]/).some((w) => w.length > 11) ? " longo" : ""}`, tabindex: "-1", texto: p.nome }),
      el("div", { class: "vencedor-nota" }, [
        el("p", { class: "vencedor-match" }, [numero, el("span", { texto: "% compatível" })]),
        el("p", { class: "vencedor-sintese", texto: sintese(p) }),
      ]),
      el("ul", { class: "porques", "aria-label": `Por que ${p.nome}` }, porques(x)),
      el("p", { class: "vencedor-preco" }, [
        el("span", { class: `selo selo-${sit.classe}`, texto: sit.rotulo }), " ",
        orc.preco ? [`≈ ${milhares(orc.preco.valor)}`, `, ${orc.preco.fonte}`].join("") : "sem anúncios suficientes",
      ]),
      el("div", { class: "vencedor-acoes" }, [
        el("a", { class: "botao botao-claro", href: paginaDo(p) }, [el("span", { class: "botao-icone", "aria-hidden": "true", texto: "→" }), "Conhecer o bairro"]),
        segundo && el("a", { class: "botao botao-contorno-claro", href: `/comparar?a=${slug(p.nome)}&b=${slug(segundo.p.nome)}` }, [el("span", { class: "botao-icone", "aria-hidden": "true", texto: "=" }), `Comparar com ${segundo.p.nome}`]),
      ]),
    );
    rolar(numero, noPalco ? noPalco.match : 0, match, (v) => nf0.format(v));
    if (mudou && noPalco && !REDUZIR) vencedorEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms("media"), easing: curvaCss("entrar") });
    noPalco = { id: p.id, match };
  }

  /** até três motivos, na ordem do que mais somou na conta, e o ponto fraco */
  function porques(x: Resultado): HTMLElement[] {
    const { p } = x, semPrioridade = !x.partes.length;
    const partes = semPrioridade ? CRITERIOS.map((c) => ({ c, v: c.pos.get(p.id) ?? 50, w: 1 })) : x.partes;
    const lugar = (y: (typeof partes)[number]) => {
      const m = y.c === TRAJETO && r.destino ? minutos(p, r.destino) : null;
      if (y.c === TRAJETO) return m == null ? "sem rota de ônibus em até 2h30" : `${tempo(m)} de ônibus até ${nomeDestino(r.destino)}`;
      return `${colocacao(y.c.pos, p.id) ?? "?"}º de ${BAIRROS.length} bairros`;
    };
    const item = (y: (typeof partes)[number], classe: string, rotulo: string) => el("li", { class: classe }, [
      icone(y.c.icone, "px-mini"), el("b", { texto: y.c.nome }), el("span", { texto: lugar(y) }), el("small", { texto: rotulo }),
    ]);
    const nivel = (y: (typeof partes)[number]) => (semPrioridade ? "mesmo peso para todos" : `você marcou “${NIVEIS[resp.nivelDe(y.c) ?? 0].rotulo.toLowerCase()}”`);
    const fortes = [...partes].filter((y) => y.v >= 55).sort((a, b) => b.v * b.w - a.v * a.w).slice(0, 3);
    const fraco = [...partes].filter((y) => y.v < 40 && !fortes.includes(y)).sort((a, b) => b.w * (100 - b.v) - a.w * (100 - a.v))[0];
    return [...fortes.map((y) => item(y, "", nivel(y))), ...(fraco ? [item(fraco, "porem", "o ponto fraco dele")] : [])];
  }

  /** do segundo ao quinto, embaixo da cidade; passar por cima acende o bairro */
  function logoAtras(x: Resultado, seguintes: Resultado[]) {
    if (!seguintes.length) { atrasEl.replaceChildren(); return; }
    const [s] = seguintes, dif = Math.round(x.match) - Math.round(s.match);
    const vantagem = s.partes.map((y, k) => ({ c: y.c, d: (y.v - x.partes[k].v) * y.w, v: y.v - x.partes[k].v })).filter((y) => y.v >= 10).sort((a, b) => b.d - a.d)[0]?.c.nome.toLowerCase();
    atrasEl.replaceChildren(
      el("p", { class: "atras-titulo" }, [
        dif ? `${s.p.nome} ficou ${dif} ${plural(dif, "ponto", "pontos")} atrás` : `${s.p.nome} quase empatou`,
        vantagem ? `, mas vai melhor em ${vantagem}.` : ".",
      ]),
      el("ol", { start: 2 }, seguintes.map((y, i) => {
        const a = el("a", { href: paginaDo(y.p) }, [el("i", { "aria-hidden": "true", texto: i + 2 }), el("span", { texto: y.p.nome }), el("b", { texto: `${nf0.format(y.match)}%` })]);
        a.addEventListener("pointerenter", () => palco.focar(y.p.id));
        a.addEventListener("pointerleave", () => palco.focar(null));
        return el("li", {}, a);
      })),
    );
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
        el("p", { class: "card-match" }, [el("b", { texto: nf0.format(x.match) }), el("small", { texto: "% compatível" })]),
      ]),
      el("div", { class: "card-orc" }, [
        el("span", { class: `selo selo-${sit.classe}`, texto: sit.rotulo }),
        el("span", { class: "card-preco" }, orc.preco ? [`≈ ${milhares(orc.preco.valor)}`, el("small", { texto: ` ${orc.preco.fonte}` })] : el("small", { texto: "sem anúncios suficientes" })),
      ]),
      i < 3 && barras.length > 0 && el("ul", { class: "card-barras" }, barras),
      linhaTrajeto(p),
      el("details", { class: "card-mais" }, [
        el("summary", { texto: i < 3 || !barras.length ? "Ônibus, praças e segurança" : "Notas, ônibus, praças e segurança" }),
        i >= 3 && barras.length > 0 && el("ul", { class: "card-barras" }, barras), // do quarto em diante, a lista fica curta
        linhaLinhas(p), linhaPracas(p),
        el("p", { class: "card-ais" }, `Segurança medida pela ${p.ais}, igual para os ${POR_AIS.get(p.ais)} bairros dela`),
      ]),
      el("div", { class: "card-pe" }, [
        el("p", { texto: leitura || "Equilibrado nos critérios escolhidos" }),
        el("a", { class: "link-botao", href: paginaDo(p), texto: "Página do bairro" }),
      ]),
    ]);
    const noLink = (e: Event) => !!(e.target as Element).closest("a, summary");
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
    if (cabem >= 3 || !visiveis().length) return; // sem ninguém na lista, o palco já explica
    const t = milhares(resp.tetoTotal()), perto = maisPerto();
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
      b.addEventListener("click", () => { botoes.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); aoMudar(i); render(); });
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
        c.value = nf0.format(r[chave]); render();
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
      montarAjustes(); render();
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
    if (abrir && !REDUZIR) ajustesEl.animate([{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], { duration: ms("media"), easing: curvaCss("entrar") });
  });
  const ctlFora = porId<HTMLInputElement>("ctl-fora");
  ctlFora.addEventListener("change", () => { mostrarFora = ctlFora.checked; render(); });
  function refazer(passo = 1) {
    secao.hidden = vencedorEl.hidden = true;
    vencedorEl.classList.remove("pronto");
    atrasEl.replaceChildren(); cardsEl.replaceChildren();
    noPalco = null;
    ctlFora.checked = mostrarFora = false;
    abrirAjustes(false);
    history.replaceState(null, "", location.pathname);
    window.scrollTo({ top: 0, behavior: "instant" });
    aoRefazer(passo);
  }
  porId("refazer").addEventListener("click", () => refazer());
  const copiarTxt = porId("copiar-texto"), COPIAR = copiarTxt.textContent;
  porId("copiar").addEventListener("click", async () => {
    gravar();
    try { await navigator.clipboard.writeText(location.href); copiarTxt.textContent = "Link copiado"; }
    catch { copiarTxt.textContent = "Copie o endereço da barra"; }
    depois(ciclo, 2200, () => { copiarTxt.textContent = COPIAR; });
  });

  return {
    abrir() {
      porId("quiz-texto").hidden = true;
      secao.hidden = vencedorEl.hidden = false;
      quiz.classList.add("com-resultado"); // a cidade muda de altura: remonta antes de marcar os números
      window.scrollTo({ top: 0, behavior: "instant" });
      sel = null;
      palco.montar();
      if (mapa) mapa.invalidateSize(); else mapa = montarMapa();
      mostrarFora = ctlFora.checked;
      render();
      requestAnimationFrame(() => vencedorEl.classList.add("pronto"));
      porId("res-titulo").focus({ preventScroll: true });
    },
    redimensionar() { mapa?.invalidateSize(); if (!secao.hidden) palco.resultado(visiveis(), maisPerto()); },
  };
}
