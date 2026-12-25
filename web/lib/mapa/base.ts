import L from "leaflet";
import { el, porId } from "../dom";
import type { Ciclo } from "../ciclo";

/** mapa padrão da casa; a rodinha só dá zoom depois do primeiro clique, para não prender a rolagem da página */
export function criarMapa(ciclo: Ciclo, id: string, opcoes: L.MapOptions = {}): L.Map {
  const caixa = porId(id);
  const mapa = L.map(caixa, { zoomSnap: 0.25, minZoom: 10.5, maxZoom: 16, scrollWheelZoom: false, ...opcoes });
  caixa.addEventListener("click", () => mapa.scrollWheelZoom.enable(), { once: true });
  ciclo.aoEncerrar(() => mapa.remove());
  return mapa;
}

export function painelDoMapa(mapa: L.Map, nome: string, z: number): string {
  const p = mapa.getPane(nome) ?? mapa.createPane(nome);
  p.style.zIndex = String(z);
  return nome;
}

export const DICA: L.TooltipOptions = { sticky: true, direction: "top", offset: [0, -8], className: "dica-mapa" };

/** nome escrito ao lado de um ponto da camada; os de maior `peso` escolhem o lugar primeiro */
export interface Rotulo { ponto: [lat: number, lon: number]; nome: string; raio: number; peso: number }
/** camada liga/desliga sobre um mapa */
export interface Camada {
  ligar(sim: boolean): void | Promise<void>; readonly ligada: boolean; total: number;
  /** nomes que cabem mostrar no zoom atual */
  rotulos?(): Rotulo[];
  /** o clique neste lugar é da camada, e não do bairro que está embaixo */
  pega?(onde: L.LatLng): boolean;
  /** o que escrever na legenda, com a mesma marca que aparece no mapa */
  legenda?(): HTMLElement;
}
/** linha da legenda: a marca (classe do <i>) e o que ela é */
export const linhaLegenda = (classe: string, texto: string): HTMLElement =>
  el("p", { class: "legenda-praca" }, [el("i", { class: classe || null, "aria-hidden": "true" }), texto]);

export function camadaSimples(mapa: L.Map, grupo: L.Layer, total: number): Camada {
  let ligada = false;
  return {
    ligar(sim) { ligada = sim; if (sim) grupo.addTo(mapa); else mapa.removeLayer(grupo); },
    get ligada() { return ligada; },
    total,
  };
}

/** camada cujo código só é baixado na primeira vez em que alguém a liga; até lá, só o total é conhecido */
export function sobDemanda(total: number, trazer: () => Promise<Camada>): Camada {
  let camada: Camada | null = null, ligada = false;
  return {
    async ligar(sim) {
      ligada = sim;
      if (sim) camada ??= await trazer();
      if (ligada === sim) await camada?.ligar(sim); // desligada enquanto baixava: não acende
    },
    get ligada() { return ligada; },
    total,
    rotulos: () => (ligada && camada?.rotulos?.()) || [],
    pega: (onde) => ligada && !!camada?.pega?.(onde),
    legenda: () => camada?.legenda?.() ?? el("p", { class: "legenda-praca", texto: "Baixando a camada…" }),
  };
}
