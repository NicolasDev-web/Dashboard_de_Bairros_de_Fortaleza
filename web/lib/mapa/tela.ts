import "@/estilos/tela.css";
import L from "leaflet";
import type { Ciclo } from "../ciclo";
import { POR_ID } from "../dados/bairros";
import { movimentoReduzido, porId } from "../dom";
import { curvaCss, ms } from "../movimento";
import type { Explorador } from "../painel/explorador";
import { criarVistas, ehVista, type Vista } from "./vistas";

/* Mapa em tela cheia: uma classe na seção #mapa, que já tem controles, mapa, ficha e ranking. O modo nativo do navegador é
   pedido para a página inteira, para o tour 3D continuar abrindo por cima; onde ele não existe ou é recusado, o mapa ocupa
   a página com a mesma aparência. O endereço guarda a vista e o bairro: #tela=morar&b=57. */
const ENDERECO = /^#tela=(\w+)(?:&b=(\d+))?$/;
interface Pedido { vista: Vista | null; bairro: number | null }
function lerEndereco(): Pedido | null {
  const m = ENDERECO.exec(location.hash);
  return m && { vista: ehVista(m[1]) ? m[1] : null, bairro: m[2] && POR_ID.has(+m[2]) ? +m[2] : null };
}
/** parte da janela, em px */
type Retangulo = Pick<DOMRect, "left" | "top" | "width" | "height">;
type ComTrava = Navigator & { keyboard?: { lock?(teclas: string[]): Promise<void>; unlock?(): void } };

export type TelaCheia = ReturnType<typeof criarTela>;
export function criarTela(ciclo: Ciclo, ex: Explorador) {
  const REDUZIR = movimentoReduzido(), { mapa, caixa } = ex;
  const html = document.documentElement, secao = porId("mapa"), botao = porId("tela-botao"), dlg = porId<HTMLDialogElement>("b3d");
  const ficha = porId("ficha"), busca = porId<HTMLInputElement>("busca"), camadasPainel = porId("camadas-painel"), camadasBt = porId("camadas-botao"), ranking = porId("ranking");
  const celular = matchMedia("(max-width: 820px)");
  const folga = () => (celular.matches ? 12 : 28);
  let aberta = false, saindo = false, empilhou = false, vista: Vista | null = null, inertes: Element[] = [], aoSair: (() => void)[] = [];
  const vistas = criarVistas(ex, (v) => { irPara(v); });
  const rotulo = botao.querySelector("span")!;

  // ---------- endereço ----------
  const endereco = () => `#tela=${vista ?? "livre"}${ex.estado.sel == null ? "" : `&b=${ex.estado.sel}`}`;
  const anotar = () => { if (aberta && !saindo && !dlg.open && location.hash !== endereco()) history.replaceState(null, "", endereco()); };

  // ---------- vistas ----------
  function escrever() { vistas.dizer(vista); anotar(); }
  function linhasDoBairro() {
    if (vista === "circular" && ex.estado.sel != null) ex.linhas(true).catch(() => {}); // sem os traçados, ficam as paradas
  }
  function irPara(v: Vista, mover = true) {
    if (vista === "circular" && v !== vista) void ex.linhas(false);
    vista = v;
    vistas.ligar(v);
    escrever(); linhasDoBairro();
    // com um bairro escolhido o mapa continua nele: a leitura muda, o lugar não
    if (mover && ex.estado.sel == null) ex.voar(vistas.area(v), 15, folga());
  }
  const naBusca = () => !!busca.value || ranking.contains(document.activeElement);
  function limparBusca() { busca.value = ""; busca.dispatchEvent(new Event("input")); }
  const ganchos = {
    mexeu() { if (vista) { vista = null; escrever(); } },
    escolheu(id: number | null) {
      escrever();
      if (id == null) return;
      linhasDoBairro();
      if (naBusca()) { limparBusca(); ficha.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true }); } // a lista fecha, e quem veio dela vai para a ficha
    },
    margens() {
      const r = caixa.getBoundingClientRect(), barra = vistas.no.getBoundingClientRect();
      if (celular.matches) {
        const folha = ficha.classList.contains("folha") ? Math.min(236, innerHeight * 0.4) : 0;
        return { topo: 116, dir: 0, esq: 0, baixo: Math.min(r.height * 0.5, folha + (folha ? 96 : r.bottom - barra.top)) };
      }
      return { topo: 76, dir: ex.estado.sel == null ? 0 : 384, esq: 0, baixo: r.bottom - barra.top };
    },
  };

  // ---------- modo nativo ----------
  async function pedirNativo() {
    if (!document.fullscreenEnabled || document.fullscreenElement) return;
    try {
      // há navegador que nunca responde ao pedido: a caixa não espera por ele
      await Promise.race([html.requestFullscreen({ navigationUI: "hide" }), new Promise((r) => setTimeout(r, ms("cena")))]);
      // onde dá, o Esc chega à página, que fecha primeiro o que estiver por cima do mapa
      await (navigator as ComTrava).keyboard?.lock?.(["Escape"]);
    } catch { /* recusado: vale o nosso */ }
  }
  async function largarNativo() {
    (navigator as ComTrava).keyboard?.unlock?.();
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  }

  // ---------- a caixa que cresce ----------
  const corte = (r: Retangulo) => `inset(${r.top}px ${innerWidth - r.left - r.width}px ${innerHeight - r.top - r.height}px ${r.left}px round 3px)`;
  const CHEIO = "inset(0px 0px 0px 0px round 0px)";
  function vestir(sim: boolean) {
    // a seção sai do fluxo da página; o espaço dela fica guardado, para nada rolar atrás
    if (sim) {
      html.style.setProperty("--vaga", `${secao.offsetHeight}px`);
      html.style.setProperty("--barra", `${innerWidth - html.clientWidth}px`);
    }
    html.classList.toggle("mapa-tela", sim);
    secao.classList.toggle("tela", sim);
    mapa.invalidateSize({ animate: false, pan: false });
  }
  /** põe no meio do mapa o ponto que faz `centro` cair no meio de `r` */
  function centroPara(centro: L.LatLng, zoom: number, r: Retangulo): L.LatLng {
    const t = mapa.getSize();
    return mapa.unproject(mapa.project(centro, zoom).add([t.x / 2 - (r.left + r.width / 2), t.y / 2 - (r.top + r.height / 2)]), zoom);
  }
  const recortar = (de: string, para: string) =>
    secao.animate([{ clipPath: de }, { clipPath: para }], { duration: ms("lenta"), easing: curvaCss("mover"), fill: "both" });

  /** `crescer`: veio do botão, com o mapa como a pessoa o deixou; sem ele, vale o endereço */
  async function entrar(crescer: boolean): Promise<void> {
    const p = (!crescer && lerEndereco()) || { vista: null, bairro: ex.estado.sel };
    if (aberta) { aplicar(p); return; }
    aberta = true;
    empilhou = crescer;
    if (crescer) await pedirNativo();
    if (ciclo.signal.aborted) return;
    const r = caixa.getBoundingClientRect(), centro = mapa.getCenter(), zoom = mapa.getZoom();
    vestir(true);
    secao.append(vistas.no);
    inertes = [...secao.parentElement!.children].filter((n) => n !== secao && n !== dlg && !n.hasAttribute("inert"));
    for (const n of inertes) n.setAttribute("inert", "");
    rotulo.textContent = "Sair";
    botao.setAttribute("aria-label", "Sair da tela cheia");
    ex.usarTela(ganchos);
    vista = p.vista;
    if (crescer) history.pushState(null, "", endereco());

    if (crescer && !REDUZIR) {
      // começa igual ao que estava na tela, dentro do recorte, e a janela se abre enquanto o mapa se ajeita
      mapa.setView(centroPara(centro, zoom, r), zoom, { animate: false });
      secao.classList.add("chegando");
      const a = recortar(corte(r), CHEIO);
      aplicar(p);
      await a.finished.catch(() => {});
      a.cancel();
      secao.classList.remove("chegando");
    } else aplicar(p);
    if (aberta && !saindo && !dlg.open) vistas.foco().focus({ preventScroll: true });
  }
  function aplicar({ vista: v, bairro }: Pedido) {
    if (bairro == null && ex.estado.sel != null) ex.limpar();
    if (v) irPara(v, bairro == null);
    else { vista = null; if (bairro == null) ex.voar(ex.area, 13, folga()); }
    if (bairro != null) ex.escolher(bairro); // mesmo já escolhido: agora ele tem a tela toda
    escrever();
  }

  /** fecha pelo caminho de volta: a janela encolhe até a caixa do mapa na página */
  async function recolher(): Promise<void> {
    if (!aberta || saindo) return;
    saindo = true;
    ex.abrirCamadas(false);
    const m = ganchos.margens(), t = mapa.getSize();
    // o que está no meio da parte livre continua no meio da caixa pequena
    const meio = mapa.containerPointToLatLng([(m.esq + t.x - m.dir) / 2, (m.topo + t.y - m.baixo) / 2]);
    await largarNativo();
    ex.usarTela(null);
    vestir(false); // mede a página como ela vai ficar; nada disso chega a ser pintado
    if (caixa.getBoundingClientRect().bottom < 0 || caixa.getBoundingClientRect().top > innerHeight) secao.scrollIntoView({ behavior: "instant" });
    const r = caixa.getBoundingClientRect(), zoomCidade = mapa.getBoundsZoom(ex.area, false, L.point(24, 24));
    const longe = mapa.getZoom() < zoomCidade + 0.75, zoom = longe ? zoomCidade : mapa.getZoom(), centro = longe ? ex.area.getCenter() : meio;
    if (!REDUZIR && !ciclo.signal.aborted) {
      vestir(true);
      secao.classList.add("saindo");
      mapa.flyTo(centroPara(centro, zoom, r), zoom, { duration: ms("lenta") / 1000 });
      const a = recortar(CHEIO, corte(r));
      await a.finished.catch(() => {});
      vestir(false);
      a.cancel();
      secao.classList.remove("saindo");
    }
    mapa.setView(centro, zoom, { animate: false });
    for (const n of inertes) n.removeAttribute("inert");
    vistas.no.remove();
    rotulo.textContent = "Tela cheia";
    botao.setAttribute("aria-label", "Ver o mapa em tela cheia");
    aberta = saindo = false;
    botao.focus({ preventScroll: true });
    for (const fn of aoSair.splice(0)) fn();
  }

  /** sai da tela cheia; quem entrou pelo botão volta pelo histórico, e o "voltar" do navegador faz o mesmo caminho */
  function sair(): Promise<void> {
    if (!aberta) return Promise.resolve();
    const fim = new Promise<void>((r) => { aoSair.push(r); });
    if (saindo) return fim;
    if (empilhou) history.back(); // o popstate recolhe
    else { history.replaceState(null, "", location.pathname + location.search); void recolher(); }
    return fim;
  }

  // a legenda fica acima da barra, que muda de altura com a frase
  const medir = new ResizeObserver(() => secao.style.setProperty("--vistas", `${vistas.no.offsetHeight}px`));
  medir.observe(vistas.no);
  ciclo.aoEncerrar(() => medir.disconnect());

  // ---------- o que está por cima fecha primeiro ----------
  const temPopup = () => !!caixa.querySelector(".leaflet-popup:not([style*='opacity: 0'])");
  /** fecha uma coisa só; false se não havia nada sobre o mapa */
  function fecharUm(): boolean {
    if (dlg.open) dlg.dispatchEvent(new Event("cancel", { cancelable: true })); // o tour faz o voo de volta
    else if (!camadasPainel.hidden) { ex.abrirCamadas(false); camadasBt.focus(); }
    else if (naBusca()) { limparBusca(); vistas.foco().focus(); }
    else if (temPopup()) mapa.closePopup();
    else if (ex.estado.sel != null) { ex.limpar(); vistas.foco().focus(); }
    else return false;
    return true;
  }
  let ultimoEsc = -Infinity;
  addEventListener("keydown", (e) => {
    if (!aberta) return;
    if (e.key === "Escape") {
      ultimoEsc = performance.now();
      if (document.querySelector("dialog[open]")) return; // o próprio diálogo trata
      e.preventDefault(); e.stopImmediatePropagation();
      if (!fecharUm()) void sair();
    } else if (e.key === "/" && !dlg.open && !(e.target as Element).closest?.("input")) {
      e.preventDefault(); e.stopImmediatePropagation(); // a busca do menu está atrás do mapa: aqui vale a do mapa
      busca.focus();
    }
  }, { capture: true, signal: ciclo.signal });
  document.addEventListener("fullscreenchange", () => {
    if (document.fullscreenElement) { if (!aberta || saindo) void largarNativo(); return; } // o pedido foi aceito tarde demais
    // saiu pelo navegador: vale como um Esc, a não ser que a página já tenha recebido essa mesma tecla
    if (!aberta || saindo || performance.now() - ultimoEsc < ms("lenta")) return;
    if (!fecharUm()) void sair();
  }, { signal: ciclo.signal });
  addEventListener("popstate", () => {
    if (!aberta || saindo || lerEndereco()) return;
    if (dlg.open) { fecharUm(); history.pushState(null, "", endereco()); return; } // "voltar" com o tour aberto fecha só o tour
    void recolher();
  }, { signal: ciclo.signal });
  dlg.addEventListener("close", () => queueMicrotask(anotar), { signal: ciclo.signal }); // o tour limpa o endereço ao fechar
  ciclo.aoEncerrar(() => {
    html.classList.remove("mapa-tela");
    if (aberta) void largarNativo();
  });

  return { entrar, sair, get aberta() { return aberta; } };
}
