import L from "leaflet";
import type { IndiceMarcos } from "../dados/tipos";
import { nomeBairro } from "../dados/bairros";
import { escapar } from "../dom";
import { camadaSimples, linhaLegenda, painelDoMapa, type Camada, type Rotulo } from "./base";

const ZOOM_RETRATO = 13, LARG = 76, ALT = 50;

/** Monumentos com maquete: clicar abre o tour 3D direto no capítulo deles. De longe são losangos; de perto, onde há espaço,
    cada um vira o retrato da maquete (scripts/20_retratos_marcos.mjs), baixado só nessa hora. */
export function camadaMarcos(mapa: L.Map, { marcos, bairroDoMarco }: IndiceMarcos, aoAbrir: (bairro: number, marco: string) => void, aoMirar: (bairro: number) => void) {
  const pane = painelDoMapa(mapa, "marcos3d", 470);
  const icon = L.divIcon({ className: "marco-pin", html: '<img alt="" draggable="false"><span aria-hidden="true"></span>', iconSize: [27, 27], iconAnchor: [13.5, 13.5] });
  const itens = Object.entries(marcos).filter(([id, m]) => !m.revisao && id in bairroDoMarco).map(([id, m]) => {
    const bid = bairroDoMarco[id], bairro = nomeBairro(bid), nome = m.rotulo ?? m.nome;
    const pino = L.marker([m.lat, m.lng], { icon, pane, riseOnHover: true, title: `${m.nome}${bairro ? ` (${bairro})` : ""} — abrir em 3D` })
      .bindTooltip(`<b>${escapar(nome)}</b>${bairro ? `<em>${escapar(bairro)}</em>` : ""}<small>monumento 3D · clique para abrir</small>`,
        { direction: "top", offset: [0, -12], className: "dica-mapa dica-praca" })
      .on("mouseover", () => aoMirar(bid))
      .on("click", (e) => { L.DomEvent.stopPropagation(e); aoAbrir(bid, id); });
    return { pino, nome, bid, ponto: [m.lat, m.lng] as [number, number], foto: `/marcos/retratos/${m.arquivo.replace(/\.glb$/, ".webp")}`, perto: false };
  });
  const base = camadaSimples(mapa, L.layerGroup(itens.map((i) => i.pino)), itens.length);

  /** quem vira retrato no zoom atual: nenhum retrato cobre outro nem o losango de quem ficou sem lugar */
  function retratar() {
    if (!base.ligada) return;
    const pontos = itens.map((i) => mapa.latLngToLayerPoint(i.ponto)), vista = mapa.getBounds().pad(0.1), longe = mapa.getZoom() < ZOOM_RETRATO;
    itens.forEach((i, k) => {
      i.perto = !longe && pontos.every((p, j) => j === k || (itens[j].perto && j < k
        ? Math.abs(p.x - pontos[k].x) > LARG || Math.abs(p.y - pontos[k].y) > ALT
        : Math.abs(p.x - pontos[k].x) > LARG / 2 + 9 || Math.abs(p.y - pontos[k].y) > ALT / 2 + 9));
      const no = i.pino.getElement(), img = no?.querySelector("img");
      if (!no || !img) return;
      if (i.perto && !img.src && vista.contains(i.ponto)) {
        img.onload = () => no.classList.add("com-foto"); // sem a foto, o losango continua no lugar
        img.src = i.foto;
      }
      no.classList.toggle("perto", i.perto);
    });
  }
  mapa.on("zoomend moveend", retratar);
  const camada: Camada = {
    ligar(sim) { void base.ligar(sim); retratar(); },
    get ligada() { return base.ligada; },
    total: base.total,
    legenda: () => linhaLegenda("marco", "monumento: clique para abrir em 3D"),
    rotulos: (): Rotulo[] => itens.filter((i) => i.perto).map((i) => ({ ponto: i.ponto, nome: i.nome, raio: ALT / 2, peso: 1 })),
  };
  return Object.assign(camada, {
    noBairro: (id: number) => itens.filter((i) => i.bid === id).length,
    pontos: () => itens.map((i) => i.ponto),
    /** o lugar que cada um ocupa na tela, para os nomes desviarem */
    ocupados: () => (base.ligada ? itens.map((i) => ({ ponto: i.ponto, larg: i.perto ? LARG : 16, alt: i.perto ? ALT : 16 })) : []),
  });
}
