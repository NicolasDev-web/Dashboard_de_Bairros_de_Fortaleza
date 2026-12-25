import L from "leaflet";
import { baixar } from "../baixar";
import { BAIRROS, FORMAS } from "../dados/bairros";
import type { Bairro } from "../dados/tipos";
import { escapar } from "../dom";
import { caixa, dentro } from "../geo";
import { painelDoMapa } from "./base";

/* O que dá chão ao mapa: mar, rios e lagoas, avenidas principais, nomes e o limite das áreas de segurança. */

type Par = [lat: number, lon: number];

/** mar, água e avenidas (OpenStreetMap, scripts/18_mapa_base.py). Se não baixar, o mapa funciona sem eles. */
export async function chaoDaCidade(mapa: L.Map): Promise<void> {
  const b = await baixar("mapa_base").catch(() => null);
  if (!b || !mapa.getPane("mapPane")?.isConnected) return; // a página saiu enquanto baixava
  const mar = painelDoMapa(mapa, "mar", 350), agua = painelDoMapa(mapa, "agua", 405), vias = painelDoMapa(mapa, "vias", 407), nomes = painelDoMapa(mapa, "nomesVias", 408);
  for (const p of [mar, agua, vias, nomes]) mapa.getPane(p)!.style.pointerEvents = "none";
  const fixo = { interactive: false, stroke: false, fillOpacity: 1 };
  // o recorte do mar acaba logo depois da cidade, e a borda apareceria na tela cheia: a costa segue reta para sudeste
  const [a, q] = b.mar, K = 45, longe: Par = [a[0] + (a[0] - q[0]) * K, a[1] + (a[1] - q[1]) * K];
  L.polygon([longe, ...b.mar.slice(0, -2), [b.mar.at(-2)![0], -37], [longe[0], -37]], { ...fixo, pane: mar, className: "mapa-mar" }).addTo(mapa);
  for (const a of b.agua) L.polygon(a, { ...fixo, pane: agua, className: "mapa-agua" }).addTo(mapa);
  L.polyline(b.vias, { interactive: false, pane: vias, className: "mapa-via", renderer: L.svg({ pane: vias }) }).addTo(mapa);
  mapa.attributionControl?.addAttribution('ruas e água: <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
  const rotulos = L.layerGroup(b.rotulos.map(([nome, la, lo, ang]) => L.marker([la, lo], {
    pane: nomes, interactive: false, keyboard: false,
    icon: L.divIcon({ className: "nome-via", html: `<span style="transform:translate(-50%,-50%) rotate(${ang}deg)">${escapar(nome)}</span>`, iconSize: [0, 0] }),
  })));
  // nomes de avenida só quando há espaço para eles
  const porZoom = () => { if (mapa.getZoom() >= 13) rotulos.addTo(mapa); else rotulos.remove(); };
  mapa.on("zoomend", porZoom); porZoom();
}

/** ponto bem dentro do polígono (o centro do retângulo cai fora em bairro em forma de "C") */
export function pontoDentro(id: number): Par {
  const anel = FORMAS.find((f) => f.properties.id === id)!.geometry.coordinates[0], [x0, y0, x1, y1] = caixa(anel);
  let melhor: Par = [(y0 + y1) / 2, (x0 + x1) / 2], dist = -1;
  for (let a = 1; a < 12; a++) for (let b = 1; b < 12; b++) {
    const x = x0 + ((x1 - x0) * a) / 12, y = y0 + ((y1 - y0) * b) / 12;
    if (!dentro(x, y, anel)) continue;
    const d = Math.min(...anel.map(([px, py]) => (px - x) ** 2 + (py - y) ** 2));
    if (d > dist) { dist = d; melhor = [y, x]; }
  }
  return melhor;
}

export type Caixa = [x0: number, y0: number, x1: number, y1: number];
/** trecho do bairro, de oeste a leste, na latitude dada e passando por `x` */
function vao(anel: number[][], y: number, x: number): [number, number] | null {
  const cortes: number[] = [];
  for (let i = 1; i < anel.length; i++) {
    const [ax, ay] = anel[i - 1], [bx, by] = anel[i];
    if (ay > y !== by > y) cortes.push(ax + ((bx - ax) * (y - ay)) / (by - ay));
  }
  cortes.sort((a, b) => a - b);
  for (let i = 0; i + 1 < cortes.length; i += 2) if (x >= cortes[i] && x <= cortes[i + 1]) return [cortes[i], cortes[i + 1]];
  return null;
}

/** Nomes dos bairros sobre o mapa: cada um aparece quando cabe dentro do próprio contorno, no zoom atual,
    e sobe ou desce um pouco para não ficar embaixo do que já ocupa o lugar (marcos e etiquetas das AIS). */
export function nomesDosBairros(mapa: L.Map, ocupados: () => { ponto: Par; larg: number; alt: number }[]) {
  const pane = painelDoMapa(mapa, "nomes", 460);
  mapa.getPane(pane)!.style.pointerEvents = "none";
  let escuro: (p: Bairro) => boolean = () => false, sel: number | null = null;
  const itens = [...FORMAS].sort((a, b) => b.properties.area_km2 - a.properties.area_km2).map((f) => {
    const p = f.properties, ponto = pontoDentro(p.id);
    const m = L.marker(ponto, { pane, interactive: false, keyboard: false, icon: L.divIcon({ className: "nome-bairro", html: `<span>${escapar(p.nome)}</span>`, iconSize: [0, 0] }) });
    return { p, m, ponto, anel: f.geometry.coordinates[0], larg: p.nome.length * 6.4 + 6 };
  });
  let letreiros: Caixa[] = [];
  function colocar() {
    letreiros = [];
    const postos: Caixa[] = ocupados().map(({ ponto, larg, alt }) => {
      const c = mapa.latLngToLayerPoint(ponto);
      return [c.x - larg / 2, c.y - alt / 2, c.x + larg / 2, c.y + alt / 2];
    });
    const vez = sel == null ? itens : [...itens].sort((a, b) => Number(b.p.id === sel) - Number(a.p.id === sel));
    for (const { p, m, ponto, anel, larg } of vez) {
      const c = mapa.latLngToLayerPoint(ponto);
      let lugar: L.Point | null = null;
      for (const dy of [0, -14, 14, -26, 26]) {
        const { lat } = mapa.layerPointToLatLng([c.x, c.y + dy]), v = vao(anel, lat, ponto[1]);
        if (!v) continue;
        const e = mapa.latLngToLayerPoint([lat, v[0]]).x, d = mapa.latLngToLayerPoint([lat, v[1]]).x;
        // centralizado no trecho livre; o selecionado aparece mesmo sem caber
        if (d - e < larg && p.id !== sel) continue;
        const x = d - e < larg ? c.x : Math.max(e + larg / 2, Math.min(d - larg / 2, c.x)), y = c.y + dy;
        const cx: Caixa = [x - larg / 2, y - 8, x + larg / 2, y + 8];
        if (postos.some((q) => cx[0] < q[2] && cx[2] > q[0] && cx[1] < q[3] && cx[3] > q[1])) continue;
        postos.push(cx); letreiros.push(cx); lugar = L.point(x, y); break;
      }
      if (!lugar) { m.remove(); continue; }
      m.setLatLng(mapa.layerPointToLatLng(lugar)).addTo(mapa);
      const no = m.getElement();
      no?.classList.toggle("claro", escuro(p)); no?.classList.toggle("escolhido", p.id === sel);
    }
  }
  mapa.on("zoomend", colocar);
  return {
    atualizar(e: (p: Bairro) => boolean, selecionado: number | null) { escuro = e; sel = selecionado; colocar(); },
    /** onde os nomes estão agora, em pontos da camada do mapa */
    caixas: () => letreiros,
  };
}

/** Limite das áreas de segurança (AIS). A malha simplificada não repete os mesmos vértices nos dois lados da divisa,
    então cada trecho do contorno é testado: se do outro lado há outra AIS, ou nenhum bairro, ele é limite. */
export function limitesDasAis(mapa: L.Map) {
  const pane = painelDoMapa(mapa, "ais", 430), sobre = painelDoMapa(mapa, "nomesAis", 459);
  for (const x of [pane, sobre]) mapa.getPane(x)!.style.pointerEvents = "none";
  let grupo: L.LayerGroup | null = null, ligada = false;
  const etiquetas: Par[] = [];
  function montar(): L.LayerGroup {
    const fs = FORMAS.map((f) => ({ ais: f.properties.ais, anel: f.geometry.coordinates[0], bb: caixa(f.geometry.coordinates[0]) }));
    const aisEm = (x: number, y: number) => fs.find(({ bb, anel }) => x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3] && dentro(x, y, anel))?.ais;
    const linhas: Par[][] = [], FORA = 0.0005; // cerca de 55 m
    for (const { ais, anel } of fs) {
      let atual: Par[] | null = null;
      for (let i = 1; i < anel.length; i++) {
        const [ax, ay] = anel[i - 1], [bx, by] = anel[i], n = Math.hypot(bx - ax, by - ay) || 1;
        const mx = (ax + bx) / 2, my = (ay + by) / 2, nx = (-(by - ay) / n) * FORA, ny = ((bx - ax) / n) * FORA;
        const lados = [aisEm(mx + nx, my + ny), aisEm(mx - nx, my - ny)];
        if (lados[0] === ais && lados[1] === ais) { atual = null; continue; }
        if (!atual) linhas.push((atual = [[ay, ax]]));
        atual.push([by, bx]);
      }
    }
    const tracos = L.polyline(linhas, { pane, interactive: false, className: "limite-ais", renderer: L.svg({ pane }) });
    const areas = new Map<string, Bairro[]>();
    for (const p of BAIRROS) areas.set(p.ais, [...(areas.get(p.ais) ?? []), p]);
    const nomes = [...areas].map(([ais, ps]) => {
      const pts = ps.map((p) => pontoDentro(p.id)), total = ps.reduce((a, p) => a + p.area_km2, 0);
      const c = [0, 1].map((k) => pts.reduce((a, pt, i) => a + pt[k] * ps[i].area_km2, 0) / total);
      const perto = pts.reduce((m, pt) => (Math.hypot(pt[0] - c[0], pt[1] - c[1]) < Math.hypot(m[0] - c[0], m[1] - c[1]) ? pt : m));
      etiquetas.push(perto);
      return L.marker(perto, { pane: sobre, interactive: false, keyboard: false, icon: L.divIcon({ className: "nome-ais", html: `<span>${ais}</span>`, iconSize: [0, 0] }) });
    });
    return L.layerGroup([tracos, ...nomes]);
  }
  return {
    ligar(sim: boolean) { ligada = sim; if (sim) (grupo ??= montar()).addTo(mapa); else grupo?.remove(); },
    /** onde estão as etiquetas, para os nomes dos bairros desviarem */
    ocupados: () => (ligada ? etiquetas.map((ponto) => ({ ponto, larg: 56, alt: 20 })) : []),
  };
}
