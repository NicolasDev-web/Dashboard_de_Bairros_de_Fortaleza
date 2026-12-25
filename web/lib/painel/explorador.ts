import L from "leaflet";
import { PIOR_TAXA } from "../bairro";
import type { Ciclo } from "../ciclo";
import { DADOS, FORMAS, POR_ID } from "../dados/bairros";
import { EQUIP } from "../dados/equipamentos";
import { PRACAS } from "../dados/pracas";
import { STRAVA } from "../dados/rotas";
import type { Atividade } from "../dados/tipos";
import type { Ano, Bairro, FormaBairro, IndiceMarcos } from "../dados/tipos";
import { css, el, marcar, movimentoReduzido, porId, segmentado } from "../dom";
import { nf0, plural } from "../formato";
import { dentro } from "../geo";
import { curvaCss, ms } from "../movimento";
import { camadaSimples, criarMapa, DICA, painelDoMapa, sobDemanda, type Camada } from "../mapa/base";
import { chaoDaCidade, limitesDasAis, nomesDosBairros, type Caixa } from "../mapa/cidade";
import { META_LINHAS, paradasNoBairro } from "../mapa/linhas";
import { camadaMarcos } from "../mapa/marcos";
import type { criarNomes } from "../mapa/nomes";
import { escalaComCortes } from "../mapa/legenda";
import { criarFicha } from "./ficha";
import { criarIndicadores, type Eixo, type Indicador, type Pesos } from "./indicadores";
import { criarRanking } from "./ranking";

export type NomeCamada = "marcos" | "paradas" | "pracas" | "hospitais" | "strava";
export type Explorador = ReturnType<typeof criarExplorador>;
/** o que a tela cheia (mapa/tela.ts) precisa saber do mapa; fora dela, nada disso existe */
export interface Tela {
  /** alguém mexeu numa camada, nas rotas ou no indicador */
  mexeu(): void;
  escolheu(id: number | null): void;
  /** px que os painéis cobrem em cada borda do mapa */
  margens(): { topo: number; dir: number; baixo: number; esq: number };
}
interface Opcoes { pesos: Pesos; marcos: IndiceMarcos; abrirTour(id: number, marco?: string): void; prepararTour(id: number): void; sairDe(id: number): void }

/** mapa dos bairros, com camadas, legenda, ficha e ranking */
export function criarExplorador(ciclo: Ciclo, op: Opcoes) {
  const REDUZIR = movimentoReduzido();
  const COR = { escuro: css("--cobalto-escuro"), branco: "#ffffff", divisa: css("--s1") };
  const { DEF, escala } = criarIndicadores(op.pesos);
  const estado: { ind: Indicador; ano: Ano; sel: number | null } = { ind: "indice", ano: "2022", sel: null };
  let regua = escala(estado.ind, estado.ano);
  const nota = (p: Bairro) => DEF[estado.ind].nota(p, estado.ano);
  const texto = (p: Bairro) => DEF[estado.ind].texto(p, estado.ano);

  // ---------- mapa ----------
  const mapa = criarMapa(ciclo, "mapa-leaflet");
  const caixa = mapa.getContainer();
  // Strava Global Heatmap: tiles públicos até z12; acima disso o Leaflet amplia o z12.
  const strava = L.tileLayer("https://heatmap-external-{s}.strava.com/tiles/all/blue/{z}/{x}/{y}.png?px=256", {
    subdomains: "abc", maxNativeZoom: 12, maxZoom: 16, opacity: 0.95,
    attribution: '<a href="https://www.strava.com/maps/global-heatmap">Strava Global Heatmap</a>',
  });
  const cMarcos = camadaMarcos(mapa, op.marcos, (id, marco) => { selecionar(id, false); op.abrirTour(id, marco); }, op.prepararTour);
  const camadas: Record<NomeCamada, Camada> = {
    marcos: cMarcos,
    paradas: sobDemanda(META_LINHAS.paradas, () => import("../mapa/densidade").then((m) => m.camadaParadas(mapa))),
    pracas: sobDemanda(PRACAS.cidade.n, () => import("../mapa/pracas").then((m) => m.camadaPracas(mapa, PRACAS, true))),
    hospitais: sobDemanda(EQUIP.hospitais.length, () => import("../mapa/hospitais").then((m) => m.camadaHospitais(mapa, EQUIP.hospitais))),
    strava: camadaSimples(mapa, strava, 0),
  };
  /** quantos há no bairro, contados nos mesmos dados que desenham o mapa */
  function quantos(nome: Exclude<NomeCamada, "strava">, id: number): number {
    if (nome === "marcos") return cMarcos.noBairro(id);
    if (nome === "paradas") return paradasNoBairro(id);
    if (nome === "pracas") return PRACAS.bairros[id]?.n ?? 0;
    const anel = FORMAS.find((f) => f.properties.id === id)!.geometry.coordinates[0];
    return EQUIP.hospitais.filter(([la, lo]) => dentro(lo, la, anel)).length;
  }
  /** com uma camada ligada, a dica do bairro também diz quantos há nele */
  const contaNaDica = (id: number) => ([["paradas", "parada"], ["pracas", "praça"], ["hospitais", "hospital", "hospitais"]] as const)
    .filter(([n]) => camadas[n].ligada).map(([n, um, varios]) => { const q = quantos(n, id); return `<small>${nf0.format(q)} ${plural(q, um, varios)}</small>`; }).join("");
  const ocupados = () => [...divisas.ocupados(), ...cMarcos.ocupados(), ...(camadas.hospitais.ligada ? EQUIP.hospitais.map(([la, lo]) => ({ ponto: [la, lo] as [number, number], larg: 18, alt: 18 })) : [])];

  /** Força das cores do indicador. Com uma camada ligada elas recuam, e a camada vira o assunto. Os monumentos já vêm
      ligados e são poucos: sozinhos, não mudam nada. */
  const forca = () => (camadas.strava.ligada ? 0.1 : camadas.paradas.ligada ? 0.16 : camadas.pracas.ligada || camadas.hospitais.ligada ? 0.3 : 0.9);
  function estilo(p: Bairro): L.PathOptions {
    const sel = estado.sel === p.id, noite = camadas.strava.ligada, f = forca();
    return {
      className: "bairro-forma", fillColor: regua.cor(p), fillOpacity: sel && f < 0.5 ? f + 0.2 : f,
      color: sel ? (noite ? COR.branco : COR.escuro) : noite || f > 0.5 ? COR.branco : COR.divisa, weight: sel ? 3 : 0.8, opacity: noite && !sel ? 0.3 : 1,
      dashArray: noite && sel ? "7 6" : undefined, // à noite as rotas também são brancas
    };
  }
  const formas = new Map<number, L.Path & { getBounds(): L.LatLngBounds }>();
  const camada = L.geoJSON<Bairro>(DADOS.geojson, {
    style: (f) => estilo(f!.properties),
    onEachFeature(f: FormaBairro, layer) {
      const p = f.properties, forma = layer as L.Polygon;
      formas.set(p.id, forma);
      forma.bindTooltip(() => `<b>${p.nome}</b><span>${texto(p)}</span>${contaNaDica(p.id)}`, DICA);
      forma.on({
        // sem bringToFront() aqui: reordenar o DOM no meio do clique faz o navegador cancelar o "click"
        mouseover: () => { if (estado.sel !== p.id) forma.setStyle({ weight: 2.2, color: camadas.strava.ligada ? COR.branco : COR.escuro, opacity: 1 }); },
        mouseout: () => forma.setStyle(estilo(p)),
        click: (e) => { if (!camadas.paradas.pega!(e.latlng)) selecionar(p.id, false); }, // clique numa parada é dela
      });
    },
  }).addTo(mapa);
  // no celular sobra altura: a cidade sobe para não ficar atrás da legenda. no tablet, desce para não ficar atrás dos botões
  const [topo, baixo] = innerWidth <= 600 ? [36, 120] : innerWidth <= 820 ? [64, 48] : [12, 12];
  mapa.fitBounds(camada.getBounds(), { paddingTopLeft: [12, topo], paddingBottomRight: [12, baixo] });
  const distancia = () => { caixa.classList.toggle("longe", mapa.getZoom() < 11.75); };
  mapa.on("zoomend", distancia); distancia();
  void chaoDaCidade(mapa);
  const divisas = limitesDasAis(mapa);
  const nomes = nomesDosBairros(mapa, ocupados);
  function pintar() {
    camada.setStyle((f) => estilo(f!.properties as Bairro));
    if (estado.sel != null) formas.get(estado.sel)?.bringToFront();
    const f = forca();
    caixa.classList.toggle("recuado", f < 0.5 && !camadas.strava.ligada);
    caixa.classList.toggle("com-grade", camadas.paradas.ligada && !camadas.strava.ligada);
    nomes.atualizar((p) => camadas.strava.ligada || (f > 0.5 && regua.escuro(p)), estado.sel);
    nomear();
  }
  // hospitais, praças e retratos dos monumentos têm nome; o código que os arruma só é baixado quando há o que escrever
  let letras: ReturnType<typeof criarNomes> | null = null, pedido = false;
  const comNome = () => (["marcos", "hospitais", "pracas"] as const).map((n) => ({ classe: `nome-${n}`, itens: camadas[n].rotulos!() }));
  function nomear() {
    if (letras) { letras.colocar(); return; }
    if (pedido || !comNome().some((f) => f.itens.length)) return;
    pedido = true;
    import("../mapa/nomes").then((m) => {
      if (ciclo.signal.aborted) return;
      letras = m.criarNomes(mapa, comNome, () => [...nomes.caixas(), ...ocupados().map(({ ponto, larg, alt }): Caixa => {
        const c = mapa.latLngToLayerPoint(ponto);
        return [c.x - larg / 2, c.y - alt / 2, c.x + larg / 2, c.y + alt / 2];
      })]);
      letras.colocar();
    }).catch(() => { pedido = false; }); // sem os nomes, as marcas continuam no mapa
  }
  mapa.on("moveend", nomear);
  // no celular as listas ficam abaixo do mapa: ao escolher um item, a tela volta para ele
  const mostrarMapa = () => { if (!tela && innerWidth <= 1080) caixa.scrollIntoView({ behavior: REDUZIR ? "auto" : "smooth", block: innerWidth <= 820 ? "start" : "center" }); };

  let tela: Tela | null = null;
  /** leva o mapa até a área, descontando o que os painéis da tela cheia cobrem */
  function voar(area: L.LatLngBounds, maxZoom: number, folga = 50) {
    mostrarMapa();
    const m = tela?.margens() ?? { topo: 0, dir: 0, baixo: 0, esq: 0 };
    mapa.flyToBounds(area, { paddingTopLeft: [m.esq + folga, m.topo + folga], paddingBottomRight: [m.dir + folga, m.baixo + folga], maxZoom, animate: !REDUZIR, duration: ms("cena") / 1000 });
  }

  // ---------- camadas ----------
  const aviso = porId("mapa-aviso");
  const avisar = (t: string) => { aviso.hidden = !t; aviso.textContent = t; };
  const nomesCamadas = Object.keys(camadas) as NomeCamada[];
  const chave = (nome: NomeCamada) => porId<HTMLInputElement>(`ctl-${nome}`);
  // o estilo do que só existe com camada ligada ou de perto vem à parte
  const vestir = () => { import("../mapa/estilo").catch(() => {}); };
  const dePerto = () => { if (mapa.getZoom() >= 13) { vestir(); mapa.off("zoomend", dePerto); } };
  mapa.on("zoomend", dePerto);
  function mudouCamada() {
    if (forca() < 0.9) vestir();
    const noite = camadas.strava.ligada;
    caixa.classList.toggle("com-strava", noite);
    porId("mapa").classList.toggle("noite", noite);
    pintar(); legenda(); contarCamadas();
  }
  async function ligar(nome: NomeCamada, sim: boolean) {
    chave(nome).checked = sim;
    if (camadas[nome].ligada === sim) return;
    const feito = camadas[nome].ligar(sim); // o fundo recua já, sem esperar a camada baixar
    mudouCamada();
    try { await feito; }
    catch { chave(nome).checked = false; await camadas[nome].ligar(false); avisar("Não deu para baixar esta camada. Confira a conexão e ligue de novo."); }
    if (!ciclo.signal.aborted) mudouCamada();
  }
  for (const nome of nomesCamadas) chave(nome).addEventListener("change", (e) => { avisar(""); void ligar(nome, (e.target as HTMLInputElement).checked); tela?.mexeu(); });

  /** o total na cidade e, com um bairro escolhido, quantos há nele */
  function contagens() {
    const p = estado.sel == null ? null : POR_ID.get(estado.sel)!;
    const escrever = (nome: NomeCamada, cidade: string, bairro: (id: number) => string) =>
      porId(`${nome}-sub`).replaceChildren(cidade, ...(p ? [el("b", { texto: `${p.nome}: ${bairro(p.id)}` })] : []));
    for (const nome of ["marcos", "paradas", "pracas", "hospitais"] as const) escrever(nome, `${nf0.format(noTotal(nome))} na cidade`, (id) => nf0.format(quantos(nome, id)));
    escrever("strava", "corrida e pedal", (id) => { const s = STRAVA.bairros[id]; return s ? `corrida ${nf0.format(s[0])}, pedal ${nf0.format(s[1])}, de 100` : "sem dados"; });
  }
  // a rede de paradas passa da divisa: na cidade contam só as que ficam dentro de algum bairro
  const noTotal = (nome: Exclude<NomeCamada, "strava">) => (nome === "paradas" ? DADOS.geojson.features.reduce((a, f) => a + paradasNoBairro(f.properties.id), 0) : camadas[nome].total);
  // quantas camadas estão ligadas aparece no botão, para não esquecer nada aceso com o painel fechado
  function contarCamadas() {
    const n = nomesCamadas.filter((c) => camadas[c].ligada).length + (querRotas ? 1 : 0), conta = porId("camadas-conta");
    conta.hidden = !n; conta.textContent = String(n);
    camadasBt.classList.toggle("ativo", n > 0);
  }
  const camadasBt = porId("camadas-botao"), camadasPainel = porId("camadas-painel"), camadasCaixa = porId("camadas-mapa");
  function abrirCamadas(abrir: boolean) {
    camadasPainel.hidden = !abrir;
    camadasBt.setAttribute("aria-expanded", String(abrir));
    if (abrir && !REDUZIR) camadasPainel.animate([{ opacity: 0, transform: "translateY(-6px) scale(.98)" }, { opacity: 1, transform: "none" }], { duration: ms("media"), easing: curvaCss("entrar") });
  }
  camadasBt.addEventListener("click", () => { vestir(); abrirCamadas(!!camadasPainel.hidden); });
  document.addEventListener("click", (e) => { if (!camadasPainel.hidden && !camadasCaixa.contains(e.target as Node)) abrirCamadas(false); }, { signal: ciclo.signal });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !camadasPainel.hidden) { abrirCamadas(false); camadasBt.focus(); } }, { signal: ciclo.signal });
  L.DomEvent.disableClickPropagation(camadasCaixa);
  L.DomEvent.disableScrollPropagation(camadasCaixa);

  const paneLinhas = painelDoMapa(mapa, "linhasBairro", 440);
  const camadaLinhas = L.layerGroup().addTo(mapa); // linhas do bairro selecionado, a pedido da ficha
  // rotas do Strava: o código delas só é baixado quando alguém as pede
  let rotas: ReturnType<typeof import("./rotas").criarRotas> | null = null, querRotas: Atividade | null = null;
  async function mostrarRotas(a: Atividade | null) {
    marcar(ctlRotas, a ?? "nenhuma");
    querRotas = a;
    contarCamadas();
    if (!a && !rotas) return;
    try {
      const m = await import("./rotas");
      if (ciclo.signal.aborted) return;
      (rotas ??= m.criarRotas(mapa, voar)).mostrar(querRotas);
    } catch { querRotas = null; marcar(ctlRotas, "nenhuma"); contarCamadas(); avisar("Não deu para baixar as rotas. Confira a conexão e tente de novo."); }
  }
  const ctlRotas = segmentado("ctl-rotas", (v) => { void mostrarRotas(v === "nenhuma" ? null : (v as Atividade)); tela?.mexeu(); });

  function legenda() {
    const noite = camadas.strava.ligada;
    porId("legenda").replaceChildren(...[
      // o assunto vem primeiro: as camadas ligadas, depois a escala do indicador, com a mesma força que ela tem no mapa
      noite && el("div", {}, [
        el("p", { class: "legenda-titulo", texto: "Onde mais se corre e pedala" }),
        el("div", { class: "legenda-calor", role: "img", "aria-label": "Mais claro: mais gente passa ali" }),
        el("p", { class: "legenda-rotulos" }, [el("span", { texto: "pouca gente" }), el("span", { texto: "muita gente" })]),
      ]),
      ...(["paradas", "pracas", "hospitais", "marcos"] as const).filter((n) => camadas[n].ligada).map((n) => camadas[n].legenda!()),
      !noite && forca() > 0.2 && el("div", { class: "legenda-indicador", style: `--forca:${forca()}` }, [
        el("p", { class: "legenda-titulo", texto: DEF[estado.ind].legenda(estado.ano) }),
        escalaComCortes(regua.cores, regua.cortes),
        estado.ind === "seguranca" && el("p", { class: "legenda-praca" }, [el("i", { class: "divisa", "aria-hidden": "true" }), "limite de área de segurança (AIS)"]),
      ]),
    ].filter((x) => x !== false));
  }
  mapa.on("zoomend", () => { if (camadas.paradas.ligada) legenda(); }); // a grade vira pontos

  // ---------- ficha e ranking ----------
  const ficha = criarFicha(ciclo, { pesos: op.pesos, marcos: op.marcos.porBairro, camadaLinhas, paneLinhas, abrirTour: op.abrirTour, prepararTour: op.prepararTour, sairDe: op.sairDe, escolher: (id) => selecionar(id, true), fechar: limpar });
  const ranking = criarRanking((id) => selecionar(id, true));

  function selecionar(id: number, centralizar: boolean) {
    if (!POR_ID.has(id)) return;
    estado.sel = id;
    pintar();
    ficha.mostrar(id);
    ranking.marcar(id);
    contagens();
    tela?.escolheu(id);
    const forma = formas.get(id);
    // o calor do Strava só tem detalhe até o zoom 12: de noite, para antes de borrar
    if ((centralizar || tela) && forma) voar(forma.getBounds(), camadas.strava.ligada ? 13 : 14, 60);
  }

  function limpar() {
    estado.sel = null;
    pintar();
    ficha.mostrar(null);
    ranking.marcar(null);
    contagens();
    tela?.escolheu(null);
  }

  // ---------- controles ----------
  const pesosEl = porId("pesos");
  const ctlAno = segmentado("ctl-ano", (v) => { estado.ano = v as Ano; atualizar(); });
  const ctlIndicador = segmentado("ctl-indicador", (v) => { estado.ind = v as Indicador; atualizar(); tela?.mexeu(); });
  const controles = [...pesosEl.querySelectorAll<HTMLInputElement>("input[data-eixo]")];
  function mudarPesos() {
    const w = op.pesos;
    for (const i of controles) w[i.dataset.eixo as Eixo] = +i.value;
    const soma = w.renda + w.saneamento + w.seguranca;
    for (const i of controles) i.parentElement!.querySelector("output")!.textContent = (soma ? Math.round((+i.value / soma) * 100) : 33) + "%";
  }
  pesosEl.addEventListener("input", () => { mudarPesos(); atualizar(); });
  porId("pesos-reset").addEventListener("click", () => { for (const i of controles) i.value = "5"; mudarPesos(); atualizar(); });

  function atualizar() {
    const d = DEF[estado.ind];
    regua = escala(estado.ind, estado.ano);
    divisas.ligar(estado.ind === "seguranca");
    for (const b of ctlAno.querySelectorAll("button")) b.disabled = !d.anual;
    ctlAno.title = d.anual ? "" : "Este indicador só existe para o período atual";
    pesosEl.hidden = estado.ind !== "indice";
    pintar();
    legenda();
    ranking.ler({ nota, texto, divergente: !!d.divergente, barra: estado.ind === "seguranca" ? (p) => p.cvli_pond / PIOR_TAXA : undefined });
    ficha.atualizarIndice();
  }

  mudarPesos();
  ficha.mostrar(null);
  atualizar();
  contagens();
  for (const nome of nomesCamadas) void ligar(nome, chave(nome).checked); // o navegador pode ter guardado as chaves de antes
  return {
    mapa, caixa, estado: estado as Readonly<typeof estado>, voar, ligar, limpar, quantos, noTotal, abrirCamadas,
    marcos: cMarcos, area: camada.getBounds(),
    escolher: (id: number) => selecionar(id, true),
    rotas: mostrarRotas, linhas: ficha.mostrarLinhas,
    indicador(v: Indicador) { if (estado.ind === v) return; marcar(ctlIndicador, v); estado.ind = v; atualizar(); },
    /** a tela cheia se apresenta ao entrar e sai com null */
    usarTela(t: Tela | null) { tela = t; },
    /** o contorno do bairro como está na tela, para o tour 3D sair dele; null se a maior parte está fora da vista */
    noMapa(id: number) {
      const f = DADOS.geojson.features.find((g) => g.properties.id === id), r = caixa.getBoundingClientRect();
      if (!f || !r.width) return null;
      const pontos = f.geometry.coordinates[0].map(([lo, la]): [number, number] => { const c = mapa.latLngToContainerPoint([la, lo]); return [r.left + c.x, r.top + c.y]; });
      const x0 = Math.max(0, r.left), x1 = Math.min(innerWidth, r.right), y0 = Math.max(0, r.top), y1 = Math.min(innerHeight, r.bottom);
      const vistos = pontos.filter(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1).length;
      return vistos >= pontos.length * 0.6 ? { pontos, cor: regua.cor(f.properties) } : null;
    },
    /** seleciona um bairro vindo de outra parte da página e rola até o mapa */
    mostrar(id: number) {
      if (!POR_ID.has(id)) return;
      selecionar(id, true);
      if (!tela) porId("mapa").scrollIntoView();
    },
  };
}
