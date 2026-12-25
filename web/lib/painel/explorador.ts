import L from "leaflet";
import { PIOR_TAXA } from "../bairro";
import type { Ciclo } from "../ciclo";
import { DADOS, POR_ID } from "../dados/bairros";
import { EQUIP } from "../dados/equipamentos";
import { PRACAS } from "../dados/pracas";
import type { Ano, Bairro, FormaBairro, IndiceMarcos } from "../dados/tipos";
import { css, el, movimentoReduzido, porId, segmentado } from "../dom";
import { nf0 } from "../formato";
import { curvaCss, ms } from "../movimento";
import { criarMapa, DICA, painelDoMapa, type Camada } from "../mapa/base";
import { chaoDaCidade, limitesDasAis, nomesDosBairros } from "../mapa/cidade";
import { camadaHospitais } from "../mapa/hospitais";
import { camadaParadas } from "../mapa/linhas";
import { camadaMarcos } from "../mapa/marcos";
import { camadaPracas } from "../mapa/pracas";
import { escalaComCortes } from "../mapa/legenda";
import { criarFicha } from "./ficha";
import { criarIndicadores, type Eixo, type Indicador, type Pesos } from "./indicadores";
import { criarRanking } from "./ranking";
import { criarRotas } from "./rotas";

interface Opcoes { pesos: Pesos; marcos: IndiceMarcos; abrirTour(id: number, marco?: string): void; prepararTour(id: number): void; sairDe(id: number): void }

/** mapa dos bairros, com camadas, legenda, ficha e ranking */
export function criarExplorador(ciclo: Ciclo, op: Opcoes) {
  const REDUZIR = movimentoReduzido();
  const COR = { escuro: css("--cobalto-escuro"), branco: "#ffffff" };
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
  function estilo(p: Bairro): L.PathOptions {
    const sel = estado.sel === p.id, comStrava = mapa.hasLayer(strava);
    return {
      className: "bairro-forma", fillColor: regua.cor(p), fillOpacity: comStrava ? 0.22 : 0.9,
      color: sel ? (comStrava ? COR.branco : COR.escuro) : COR.branco, weight: sel ? 3 : 0.8, opacity: comStrava && !sel ? 0.45 : 1,
    };
  }
  const formas = new Map<number, L.Path & { getBounds(): L.LatLngBounds }>();
  const camada = L.geoJSON<Bairro>(DADOS.geojson, {
    style: (f) => estilo(f!.properties),
    onEachFeature(f: FormaBairro, layer) {
      const p = f.properties, forma = layer as L.Polygon;
      formas.set(p.id, forma);
      forma.bindTooltip(() => `<b>${p.nome}</b><span>${texto(p)}</span>`, DICA);
      forma.on({
        // sem bringToFront() aqui: reordenar o DOM no meio do clique faz o navegador cancelar o "click"
        mouseover: () => { if (estado.sel !== p.id) forma.setStyle({ weight: 2.2, color: COR.escuro }); },
        mouseout: () => forma.setStyle(estilo(p)),
        click: () => selecionar(p.id, false),
      });
    },
  }).addTo(mapa);
  mapa.fitBounds(camada.getBounds(), { padding: [12, 12] });
  void chaoDaCidade(mapa);
  const divisas = limitesDasAis(mapa);
  const cMarcos = camadaMarcos(mapa, op.marcos, (id, marco) => { selecionar(id, false); op.abrirTour(id, marco); }, op.prepararTour);
  const nomes = nomesDosBairros(mapa, () => [
    ...divisas.ocupados(),
    ...(cMarcos.ligada ? Object.values(op.marcos.marcos).map((m) => ({ ponto: [m.lat, m.lng] as [number, number], larg: 16, alt: 16 })) : []),
  ]);
  function pintar() {
    camada.setStyle((f) => estilo(f!.properties as Bairro));
    if (estado.sel != null) formas.get(estado.sel)?.bringToFront();
    nomes.atualizar((p) => mapa.hasLayer(strava) || regua.escuro(p), estado.sel);
  }
  // no celular as listas ficam abaixo do mapa: ao escolher um item, a tela volta para ele
  const mostrarMapa = () => { if (innerWidth <= 1080) caixa.scrollIntoView({ behavior: REDUZIR ? "auto" : "smooth", block: innerWidth <= 820 ? "start" : "center" }); };

  // ---------- camadas ----------
  const aviso = porId("mapa-aviso");
  const AVISO_STRAVA = "Linhas claras: ruas onde mais gente corre e pedala no Strava. Detalhe máximo no zoom da cidade inteira.";
  const avisar = (t: string) => { aviso.hidden = !t; aviso.textContent = t; };
  const chaves: HTMLInputElement[] = [];
  function chave(nome: string, camadaDe: Camada, sub: string) {
    const ctl = porId<HTMLInputElement>(`ctl-${nome}`);
    chaves.push(ctl);
    porId(`${nome}-sub`).textContent = sub;
    const aplicar = async () => {
      try { await camadaDe.ligar(ctl.checked); }
      catch { ctl.checked = false; await camadaDe.ligar(false); avisar("Não deu para baixar esta camada. Confira a conexão e ligue de novo."); }
      legenda(); contarCamadas(); if (camadaDe === cMarcos) pintar();
    };
    ctl.addEventListener("change", aplicar);
    if (ctl.checked) void aplicar();
    return camadaDe;
  }
  // quantas camadas estão ligadas aparece no botão, para não esquecer nada aceso com o painel fechado
  function contarCamadas() {
    const n = chaves.filter((c) => c.checked).length + (rotas.ligada ? 1 : 0), conta = porId("camadas-conta");
    conta.hidden = !n; conta.textContent = String(n);
    camadasBt.classList.toggle("ativo", n > 0);
  }
  const camadasBt = porId("camadas-botao"), camadasPainel = porId("camadas-painel"), camadasCaixa = porId("camadas-mapa");
  function abrirCamadas(abrir: boolean) {
    camadasPainel.hidden = !abrir;
    camadasBt.setAttribute("aria-expanded", String(abrir));
    if (abrir && !REDUZIR) camadasPainel.animate([{ opacity: 0, transform: "translateY(-6px) scale(.98)" }, { opacity: 1, transform: "none" }], { duration: ms("media"), easing: curvaCss("entrar") });
  }
  camadasBt.addEventListener("click", () => abrirCamadas(!!camadasPainel.hidden));
  document.addEventListener("click", (e) => { if (!camadasPainel.hidden && !camadasCaixa.contains(e.target as Node)) abrirCamadas(false); }, { signal: ciclo.signal });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !camadasPainel.hidden) { abrirCamadas(false); camadasBt.focus(); } }, { signal: ciclo.signal });
  L.DomEvent.disableClickPropagation(camadasCaixa);
  L.DomEvent.disableScrollPropagation(camadasCaixa);

  const paneLinhas = painelDoMapa(mapa, "linhasBairro", 440);
  const camadaLinhas = L.layerGroup().addTo(mapa); // linhas do bairro selecionado, a pedido da ficha
  const rotas = criarRotas(mapa, { mostrarMapa, aoMudar: contarCamadas });
  const naLegenda: [Camada, string, string][] = [
    [cMarcos, "marco", "monumento 3D (clique para abrir a maquete)"],
    [camadaPracas(mapa, PRACAS), "", `praça ou espaço público (URBIFOR, ${PRACAS.ano})`],
    [camadaHospitais(mapa, EQUIP.hospitais), "hosp", "hospital (OpenStreetMap)"],
    [camadaParadas(mapa), "parada", "parada de ônibus (clique para ver as linhas)"],
  ];
  const [, [cPracas], [cHospitais], [cParadas]] = naLegenda;
  chave("marcos", cMarcos, cMarcos.emRevisao ? `${cMarcos.total} no mapa · ${cMarcos.emRevisao} em revisão 3D` : `${cMarcos.total} monumentos · clique para abrir em 3D`);
  chave("pracas", cPracas, `${cPracas.total} espaços · URBIFOR, ${PRACAS.ano}`);
  chave("hospitais", cHospitais, `${cHospitais.total} · OpenStreetMap`);
  chave("paradas", cParadas, `${nf0.format(cParadas.total)} · ETUFOR, metropolitanas e metrô`);
  const ctlStrava = porId<HTMLInputElement>("ctl-strava");
  chaves.push(ctlStrava);
  ctlStrava.addEventListener("change", () => {
    if (ctlStrava.checked) strava.addTo(mapa); else mapa.removeLayer(strava);
    caixa.classList.toggle("com-strava", ctlStrava.checked);
    avisar(ctlStrava.checked ? AVISO_STRAVA : "");
    pintar(); contarCamadas();
  });

  function legenda() {
    porId("legenda").replaceChildren(...[
      el("p", { class: "legenda-titulo", texto: DEF[estado.ind].legenda(estado.ano) }),
      escalaComCortes(regua.cores, regua.cortes),
      estado.ind === "seguranca" && el("p", { class: "legenda-praca" }, [el("i", { class: "divisa", "aria-hidden": "true" }), "limite de área de segurança (AIS)"]),
      ...naLegenda.filter(([c]) => c.ligada).map(([, classe, t]) => el("p", { class: "legenda-praca" }, [el("i", { class: classe || null, "aria-hidden": "true" }), t])),
    ].filter((x) => x !== false));
  }

  // ---------- ficha e ranking ----------
  const ficha = criarFicha(ciclo, { pesos: op.pesos, marcos: op.marcos.porBairro, camadaLinhas, paneLinhas, abrirTour: op.abrirTour, prepararTour: op.prepararTour, sairDe: op.sairDe, escolher: (id) => selecionar(id, true), fechar: limpar });
  const ranking = criarRanking((id) => selecionar(id, true));

  function selecionar(id: number, centralizar: boolean) {
    if (!POR_ID.has(id)) return;
    estado.sel = id;
    pintar();
    ficha.mostrar(id);
    ranking.marcar(id);
    const forma = formas.get(id);
    if (centralizar && forma) {
      mostrarMapa();
      mapa.flyToBounds(forma.getBounds(), { padding: [60, 60], maxZoom: 14, duration: REDUZIR ? 0 : ms("cena") / 1000 });
    }
  }

  function limpar() {
    estado.sel = null;
    pintar();
    ficha.mostrar(null);
    ranking.marcar(null);
  }

  // ---------- controles ----------
  const pesosEl = porId("pesos");
  const ctlAno = segmentado("ctl-ano", (v) => { estado.ano = v as Ano; atualizar(); });
  segmentado("ctl-indicador", (v) => { estado.ind = v as Indicador; atualizar(); });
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
  contarCamadas();
  return {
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
      porId("mapa").scrollIntoView();
    },
  };
}
