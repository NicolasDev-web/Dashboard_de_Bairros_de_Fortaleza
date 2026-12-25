import L from "leaflet";
import { porId } from "../dom";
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

/** camada liga/desliga sobre um mapa */
export interface Camada { ligar(sim: boolean): void | Promise<void>; readonly ligada: boolean; total: number }

export function camadaSimples(mapa: L.Map, grupo: L.Layer, total: number): Camada {
  let ligada = false;
  return {
    ligar(sim) { ligada = sim; if (sim) grupo.addTo(mapa); else mapa.removeLayer(grupo); },
    get ligada() { return ligada; },
    total,
  };
}
