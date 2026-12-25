import L from "leaflet";
import type { Pracas, PracasMapa } from "../dados/tipos";
import { nomeBairro } from "../dados/bairros";
import { baixar } from "../baixar";
import { css, escapar } from "../dom";
import { area } from "../formato";
import { linhaLegenda, painelDoMapa, type Camada, type Rotulo } from "./base";

/* A praça mediana tem uns 2 mil m², menos de um pixel no zoom da cidade: até o zoom 13 cada praça é um ponto com
   tamanho pela área; do 14 em diante, o polígono. O contorno só é baixado quando a camada é ligada. */
const ZOOM_POLIGONO = 14;

/** `miudas`: na cidade inteira numa tela pequena, os pontos encolhem para não se amontoar */
export function camadaPracas(mapa: L.Map, P: Pracas, miudas = false): Camada {
  const cor = css("--praca") || "#138a5e";
  const pane = painelDoMapa(mapa, "pracas", 430); // acima dos bairros, abaixo das rotas
  const dica = (p: PracasMapa["features"][number]["properties"]) => [
    `<b>${p.nome ? escapar(p.nome) : "Sem denominação oficial"}</b>`,
    p.popular ? `<em>“${escapar(p.popular)}”</em>` : "",
    p.nome && !p.oficial ? "<small>sem denominação oficial</small>" : "",
    `<span>${area(p.area)} · ${escapar(nomeBairro(p.bairro))}</span>`,
    `<small>URBIFOR, cadastro de ${P.ano}</small>`,
  ].join("");
  const opDica: L.TooltipOptions = { sticky: true, direction: "top", offset: [0, -6], className: "dica-mapa dica-praca" };

  const grupo = L.layerGroup();
  const raios = new Map<L.CircleMarker, number>();
  let nomes: (Rotulo & { area: number })[] = [];
  let ligada = false, formas: { poligonos: L.Layer; pontos: L.Layer } | null = null;
  async function montar() {
    const geo = await baixar("pracas_mapa");
    nomes = geo.features.flatMap(({ properties: p }) => (p.nome ? [{ ponto: p.ponto, nome: p.nome, raio: 5, peso: p.area, area: p.area }] : []));
    formas ??= {
      poligonos: L.geoJSON(geo, {
        pane, style: { color: "#ffffff", weight: 1, fillColor: cor, fillOpacity: 0.85, className: "praca-forma" },
        onEachFeature: (f, l) => { l.bindTooltip(dica(f.properties), opDica); },
      }),
      pontos: L.layerGroup(geo.features.map(({ properties: p }) => {
        const radius = Math.max(2.6, Math.min(10, 2.2 + Math.sqrt(p.area) / 40));
        const m = L.circleMarker(p.ponto, { pane, radius, color: "#ffffff", weight: 1, fillColor: cor, fillOpacity: 0.9, className: "praca-ponto" }).bindTooltip(dica(p), opDica);
        raios.set(m, radius);
        return m;
      })),
    };
  }
  function trocar() {
    if (!ligada || !formas) return;
    grupo.clearLayers();
    grupo.addLayer(mapa.getZoom() >= ZOOM_POLIGONO ? formas.poligonos : formas.pontos);
    if (miudas) for (const [m, r] of raios) m.setRadius(mapa.getZoom() < 11.75 ? r * 0.65 : r);
  }
  mapa.on("zoomend", trocar);
  return {
    async ligar(sim) {
      ligada = sim;
      if (!sim) { mapa.removeLayer(grupo); return; }
      await montar();
      if (ligada) { trocar(); grupo.addTo(mapa); }
    },
    get ligada() { return ligada; },
    total: P.cidade.n,
    legenda: () => linhaLegenda("", `praça (URBIFOR, ${P.ano})`),
    // de longe, só as praças grandes têm nome; de perto, todas em que ele couber
    rotulos() {
      const z = mapa.getZoom(), minima = z >= 15 ? 0 : z >= ZOOM_POLIGONO ? 2500 : z >= 13 ? 10000 : Infinity;
      return nomes.filter((n) => n.area >= minima);
    },
  };
}
