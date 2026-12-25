import L from "leaflet";
import type { Lugar } from "../dados/tipos";
import { escapar } from "../dom";
import { camadaSimples, linhaLegenda, type Camada, type Rotulo } from "./base";

/** hospitais do OpenStreetMap (scripts/10_equipamentos_osm.py) */
export function camadaHospitais(mapa: L.Map, lista: Lugar[]): Camada {
  const icon = L.divIcon({ className: "hosp-pin", html: "<i></i>", iconSize: [16, 16], iconAnchor: [8, 8] });
  const grupo = L.layerGroup(lista.map(([la, lo, nome]) =>
    L.marker([la, lo], { icon, keyboard: false, riseOnHover: true })
      .bindTooltip(`<b>${nome ? escapar(nome) : "Hospital"}</b><small>hospital · OpenStreetMap</small>`,
        { direction: "top", offset: [0, -8], className: "dica-mapa dica-praca" })));
  // quem se chama hospital vem antes de clínica e posto quando não cabem todos os nomes
  const nomes: Rotulo[] = lista.flatMap(([la, lo, nome]) => (nome ? [{ ponto: [la, lo], nome, raio: 9, peso: /^hospital/i.test(nome) ? 1 : 0 }] : []));
  return Object.assign(camadaSimples(mapa, grupo, lista.length), {
    rotulos: () => (mapa.getZoom() >= 13 ? nomes : []),
    legenda: () => linhaLegenda("hosp", "hospital (OpenStreetMap)"),
  });
}
