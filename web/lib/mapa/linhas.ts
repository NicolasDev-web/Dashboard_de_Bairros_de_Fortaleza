import L from "leaflet";
import { LINHAS as D } from "../dados/linhas";
import { baixar } from "../baixar";
import { css, el, escapar } from "../dom";

/* Linhas de ônibus e metrô que passam em cada bairro, e as paradas (scripts/13_linhas_bairros.py). O índice das linhas
   vem com a página; os traçados são baixados só quando alguém pede. As paradas no mapa estão em densidade.ts. */
export type TipoLinha = "onibus" | "arce" | "metro";
export const META_LINHAS = D.meta;
const OPERADORA: Record<string, string> = { etufor: "ETUFOR", arce: "metropolitana (ARCE)", metrofor: "Metrofor" };
export const cores = (): Record<TipoLinha, string> => ({ onibus: css("--cobalto"), arce: css("--metropolitana"), metro: css("--metro") });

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
export const htmlSelo = (i: number) => { const l = info(i); return `<span class="tj-badge ${CLASSE[l.tipo]}" title="${escapar(titulo(l))}">${escapar(l.curto)}</span>`; };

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
  const tracados = await baixar("linhas_tracados"), COR = cores(), muitas = idxs.length > 24; // muitas linhas juntas: mais finas e translúcidas
  grupo.clearLayers();
  for (const i of idxs) {
    const l = info(i);
    for (const forma of tracados[i] ?? []) {
      L.polyline(forma, { pane, color: COR[l.tipo], weight: muitas ? 2.5 : 3, opacity: muitas ? 0.5 : 0.9, interactive: true, lineCap: "round", lineJoin: "round" })
        .bindTooltip(`<b>${escapar(l.curto)}</b> ${escapar(l.longo)}<small>${escapar(OPERADORA[l.op] ?? l.op)}</small>`, { sticky: true, className: "dica-mapa" })
        .addTo(grupo);
    }
  }
}
