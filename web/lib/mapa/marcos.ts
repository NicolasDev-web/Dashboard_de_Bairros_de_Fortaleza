import L from "leaflet";
import type { IndiceMarcos } from "../dados/tipos";
import { nomeBairro } from "../dados/bairros";
import { escapar } from "../dom";
import { camadaSimples, painelDoMapa, type Camada } from "./base";

/** monumentos com maquete: clicar abre o tour 3D direto no capítulo deles */
export function camadaMarcos(mapa: L.Map, { marcos, bairroDoMarco }: IndiceMarcos, aoAbrir: (bairro: number, marco: string) => void, aoMirar: (bairro: number) => void): Camada & { emRevisao: number } {
  const pane = painelDoMapa(mapa, "marcos3d", 470);
  const itens = Object.entries(marcos).filter(([id, m]) => !m.revisao && id in bairroDoMarco);
  const icon = L.divIcon({ className: "marco-pin", html: '<span aria-hidden="true"></span>', iconSize: [27, 27], iconAnchor: [13.5, 13.5] });
  const grupo = L.layerGroup(itens.map(([id, m]) => {
    const bid = bairroDoMarco[id], bairro = nomeBairro(bid);
    return L.marker([m.lat, m.lng], { icon, pane, riseOnHover: true, title: `${m.nome}${bairro ? ` (${bairro})` : ""} — abrir em 3D` })
      .bindTooltip(`<b>${escapar(m.rotulo ?? m.nome)}</b>${bairro ? `<em>${escapar(bairro)}</em>` : ""}<small>monumento 3D · clique para abrir</small>`,
        { direction: "top", offset: [0, -12], className: "dica-mapa dica-praca" })
      .on("mouseover", () => aoMirar(bid))
      .on("click", (e) => { L.DomEvent.stopPropagation(e); aoAbrir(bid, id); });
  }));
  return Object.assign(camadaSimples(mapa, grupo, itens.length), { emRevisao: Object.values(marcos).filter((m) => m.revisao).length });
}
