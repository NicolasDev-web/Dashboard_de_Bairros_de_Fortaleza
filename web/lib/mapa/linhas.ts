import L from "leaflet";
import { LINHAS as D } from "../dados/linhas";
import { baixar } from "../baixar";
import { css, el, escapar } from "../dom";
import { plural } from "../formato";
import type { Camada } from "./base";

/* Linhas de ônibus e metrô que passam em cada bairro, e as paradas (scripts/13_linhas_bairros.py). O índice das linhas
   vem com a página; os traçados e as paradas são baixados só quando alguém pede. */
export type TipoLinha = "onibus" | "arce" | "metro";
export const META_LINHAS = D.meta;
const OPERADORA: Record<string, string> = { etufor: "ETUFOR", arce: "metropolitana (ARCE)", metrofor: "Metrofor" };
const cores = (): Record<TipoLinha, string> => ({ onibus: css("--cobalto"), arce: css("--metropolitana"), metro: css("--metro") });

export function info(i: number) {
  const [chave, curto, longo, op, modo] = D.linhas[i];
  const tipo: TipoLinha = modo !== "onibus" ? "metro" : op === "arce" ? "arce" : "onibus";
  return { chave, curto, longo, op, modo, tipo };
}
const CLASSE: Record<TipoLinha, string> = { metro: "tj-metro", arce: "tj-metropolitana", onibus: "tj-onibus" };
const titulo = (l: ReturnType<typeof info>) => `${l.curto}${l.longo && l.longo !== l.curto ? ` · ${l.longo}` : ""} (${OPERADORA[l.op] ?? l.op})`;

/** selo da linha (o mesmo do passo a passo); com aoClicar, vira botão */
export function selo(i: number, aoClicar?: (i: number, bt: HTMLElement) => void): HTMLElement {
  const l = info(i);
  const attrs = {
    class: `tj-badge ${CLASSE[l.tipo]}`, title: titulo(l),
    texto: l.tipo === "metro" ? l.curto.replace(/^Linha\s+/i, "").replace(/^VLT.*/i, "VLT") : l.curto,
  };
  if (!aoClicar) return el("span", attrs);
  const b = el("button", { type: "button", ...attrs });
  b.addEventListener("click", () => aoClicar(i, b));
  return b;
}
const htmlSelo = (i: number) => { const l = info(i); return `<span class="tj-badge ${CLASSE[l.tipo]}" title="${escapar(titulo(l))}">${escapar(l.curto)}</span>`; };

export const doBairro = (id: number): number[] => D.bairros[id]?.linhas ?? [];
export const paradasNoBairro = (id: number): number => D.bairros[id]?.paradas ?? 0;
/** linhas perto do destino: bairro ("b12") ou polo ("p_centro") */
export const doDestino = (id: string): number[] => (id.startsWith("p_") ? D.polos[id] ?? [] : doBairro(+id.slice(1)));
export const emComum = (a: number[], b: number[]): number[] => { const s = new Set(b); return a.filter((i) => s.has(i)); };
export function contar(idxs: number[]): Record<TipoLinha, number> {
  const c = { onibus: 0, arce: 0, metro: 0 };
  for (const i of idxs) c[info(i).tipo]++;
  return c;
}

/** troca o conteúdo do grupo pelos traçados das linhas */
export async function tracar(grupo: L.LayerGroup, idxs: number[], pane: string): Promise<void> {
  const tracados = await baixar("linhas_tracados"), COR = cores();
  grupo.clearLayers();
  for (const i of idxs) {
    const l = info(i);
    for (const forma of tracados[i] ?? []) {
      L.polyline(forma, { pane, color: COR[l.tipo], weight: 3, opacity: 0.9, interactive: true, lineCap: "round", lineJoin: "round" })
        .bindTooltip(`<b>${escapar(l.curto)}</b> ${escapar(l.longo)}<small>${escapar(OPERADORA[l.op] ?? l.op)}</small>`, { sticky: true, className: "dica-mapa" })
        .addTo(grupo);
    }
  }
}

/** paradas em canvas, para as ~7 mil caberem; o clique mostra as linhas da parada */
export function camadaParadas(mapa: L.Map): Camada {
  const renderer = L.canvas({ padding: 0.3 });
  const grupo = L.layerGroup();
  let ligada = false, montada = false;
  const raio = () => (mapa.getZoom() >= 15 ? 4.5 : mapa.getZoom() >= 13.5 ? 3 : 1.8);
  async function montar() {
    const paradas = await baixar("paradas"), COR = cores();
    if (montada) return;
    montada = true;
    for (const [la, lo, nome, idxs] of paradas) {
      const metro = idxs.some((i) => info(i).tipo === "metro");
      L.circleMarker([la, lo], { renderer, radius: raio(), weight: 1, color: "#ffffff", fillColor: metro ? COR.metro : COR.onibus, fillOpacity: 0.95 })
        .bindPopup(() => `<div class="popup-parada"><b>${escapar(nome || "Parada")}</b><small>${idxs.length} ${plural(idxs.length, "linha")}</small>`
          + `<div class="selos">${idxs.map(htmlSelo).join("")}</div></div>`, { maxWidth: 300 }).addTo(grupo);
    }
  }
  mapa.on("zoomend", () => { if (montada) grupo.eachLayer((m) => { (m as L.CircleMarker).setRadius(raio()); }); });
  return {
    async ligar(sim) {
      ligada = sim;
      if (!sim) { mapa.removeLayer(grupo); return; }
      await montar();
      if (ligada) grupo.addTo(mapa);
    },
    get ligada() { return ligada; },
    total: D.meta.paradas,
  };
}
