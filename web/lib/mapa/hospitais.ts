import L from "leaflet";
import type { Lugar } from "../dados/tipos";
import { escapar } from "../dom";
import { camadaSimples, type Camada } from "./base";

/** hospitais do OpenStreetMap (scripts/10_equipamentos_osm.py) */
export function camadaHospitais(mapa: L.Map, lista: Lugar[]): Camada {
  const icon = L.divIcon({ className: "hosp-pin", html: "<i></i>", iconSize: [16, 16], iconAnchor: [8, 8] });
  const grupo = L.layerGroup(lista.map(([la, lo, nome]) =>
    L.marker([la, lo], { icon, keyboard: false, riseOnHover: true })
      .bindTooltip(`<b>${nome ? escapar(nome) : "Hospital"}</b><small>hospital · OpenStreetMap</small>`,
        { direction: "top", offset: [0, -8], className: "dica-mapa dica-praca" })));
  return camadaSimples(mapa, grupo, lista.length);
}
