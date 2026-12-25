import L from "leaflet";
import { baixar } from "../baixar";
import type { Paradas } from "../dados/tipos";
import { css, el, escapar } from "../dom";
import { plural } from "../formato";
import { ms, quadros } from "../movimento";
import { linhaLegenda, painelDoMapa, type Camada } from "./base";
import { cores, htmlSelo, info, META_LINHAS } from "./linhas";

/* Paradas de ônibus. De longe, as ~7 mil viram uma grade de pixels: um quadrado para cada 400 m da cidade, maior e mais
   escuro onde há mais paradas. De perto, cada parada é um ponto, e o clique mostra as linhas dela. */
export const ZOOM_PONTOS = 13.5;
const LADO = 400, M_LAT = 111_320, M_LON = M_LAT * Math.cos((-3.78 * Math.PI) / 180);

interface Celula { canto: L.LatLng; oposto: L.LatLng; faixa: number }
/** quantas paradas abrem cada faixa de cor */
const FAIXAS = [1, 2, 4, 7, 10];
const tamanho = (faixa: number) => 0.34 + (faixa / (FAIXAS.length - 1)) * 0.58;
const tons = () => [2, 3, 4, 5, 6].map((i) => css(`--s${i}`));

function agrupar(paradas: Paradas): Celula[] {
  const conta = new Map<string, number>();
  for (const [la, lo] of paradas) {
    const k = `${Math.floor((lo * M_LON) / LADO)},${Math.floor((la * M_LAT) / LADO)}`;
    conta.set(k, (conta.get(k) ?? 0) + 1);
  }
  return [...conta].map(([k, n]) => {
    const [x, y] = k.split(",").map(Number);
    return { canto: L.latLng(((y + 1) * LADO) / M_LAT, (x * LADO) / M_LON), oposto: L.latLng((y * LADO) / M_LAT, ((x + 1) * LADO) / M_LON), faixa: FAIXAS.findLastIndex((f) => n >= f) };
  });
}

/* O L.Renderer já sabe acompanhar o arrasto e o zoom do mapa; aqui ele só ganha um desenho próprio, com cada quadrado
   em pixels inteiros. As partes com _ são do Leaflet 1.9 e não estão nos tipos. */
interface Base { _map: L.Map; _bounds: L.Bounds; _container: HTMLCanvasElement; _ctx: CanvasRenderingContext2D }
interface Grade extends L.Layer { crescer(k: number): void }
function criarGrade(celulas: Celula[], pane: string): Grade {
  const TONS = tons(), padrao = (L.Renderer as unknown as { prototype: { _update(): void } }).prototype;
  let k = 1;
  const Classe = L.Renderer.extend({
    _initContainer(this: Base) { this._container = L.DomUtil.create("canvas", "grade-paradas"); this._ctx = this._container.getContext("2d")!; },
    _destroyContainer(this: Base) { this._container.remove(); this._container = undefined as unknown as HTMLCanvasElement; },
    _update(this: Base) {
      padrao._update.call(this);
      const t = this._bounds.getSize(), dpr = Math.min(devicePixelRatio || 1, 2), c = this._container;
      L.DomUtil.setPosition(c, this._bounds.min!);
      c.width = t.x * dpr; c.height = t.y * dpr;
      c.style.width = `${t.x}px`; c.style.height = `${t.y}px`;
      this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      (this as unknown as { _pintar(): void })._pintar();
    },
    _pintar(this: Base) {
      const { min, max } = this._bounds as { min: L.Point; max: L.Point }, x = this._ctx;
      x.clearRect(0, 0, max.x - min.x, max.y - min.y);
      for (const c of celulas) {
        const a = this._map.latLngToLayerPoint(c.canto), b = this._map.latLngToLayerPoint(c.oposto);
        if (b.x < min.x || a.x > max.x || b.y < min.y || a.y > max.y) continue;
        const lado = b.x - a.x, t = Math.max(1, Math.round(lado * tamanho(c.faixa) * k)), folga = (lado - t) / 2;
        x.fillStyle = TONS[c.faixa];
        x.fillRect(Math.round(a.x - min.x + folga), Math.round(a.y - min.y + folga), t, t);
      }
    },
    crescer(this: Base & { _pintar(): void }, v: number) { k = v; if (this._container) this._pintar(); },
  }) as unknown as new (o: L.RendererOptions) => Grade;
  return new Classe({ pane, padding: 0.15 });
}

/** legenda da grade: os mesmos quadrados do mapa, do vazio ao cheio */
const legendaDaGrade = () => el("div", { class: "legenda-grade" }, [
  el("p", { class: "legenda-titulo", texto: `Paradas em cada quadrado de ${LADO} m` }),
  el("div", { role: "img", "aria-label": "Quadrado maior e mais escuro: mais paradas" }, tons().map((tom, i) => {
    const de = FAIXAS[i], ate = (FAIXAS[i + 1] ?? 0) - 1;
    return el("span", {}, [el("i", { style: `--t:${tamanho(i)};background:${tom}` }), ate < 0 ? `${de}+` : ate > de ? `${de} a ${ate}` : String(de)]);
  })),
]);

export function camadaParadas(mapa: L.Map): Camada {
  const pane = painelDoMapa(mapa, "paradas", 435); // acima dos bairros e das praças; deixa o clique passar para eles
  mapa.getPane(pane)!.style.pointerEvents = "none";
  const caixa = mapa.getContainer(), renderer = L.canvas({ padding: 0.3, pane }), pontos = L.layerGroup();
  let ligada = false, paradas: Paradas | null = null, grade: Grade | null = null, parar = () => {};
  const raio = () => (mapa.getZoom() >= 15 ? 5 : 3.5);
  const dePerto = () => mapa.getZoom() >= ZOOM_PONTOS;

  async function montar() {
    const lista = await baixar("paradas"), COR = cores();
    if (paradas) return;
    paradas = lista;
    grade = criarGrade(agrupar(lista), pane);
    for (const [la, lo, , idxs] of lista) {
      const metro = idxs.some((i) => info(i).tipo === "metro");
      L.circleMarker([la, lo], { renderer, interactive: false, radius: raio(), weight: 1, color: "#ffffff", fillColor: metro ? COR.metro : COR.onibus, fillOpacity: 1 }).addTo(pontos);
    }
  }
  function trocar(entrando = false) {
    if (!ligada || !grade) return;
    if (dePerto()) {
      grade.remove(); pontos.addTo(mapa);
      pontos.eachLayer((m) => { (m as L.CircleMarker).setRadius(raio()); });
      return;
    }
    pontos.remove();
    if (mapa.hasLayer(grade)) return;
    parar();
    grade.crescer(entrando ? 0 : 1);
    grade.addTo(mapa);
    if (entrando) parar = quadros(ms("lenta"), "entrar", (k) => grade!.crescer(k)); // os quadrados brotam do ponto
  }

  /** a parada embaixo do ponteiro ou do dedo, se houver */
  function parada(onde: L.LatLng) {
    if (!ligada || !paradas || !dePerto()) return null;
    const p = mapa.latLngToContainerPoint(onde), perto = mapa.getBounds();
    let melhor: Paradas[number] | null = null, dist = matchMedia("(pointer: coarse)").matches ? 16 : 8;
    for (const x of paradas) {
      if (!perto.contains([x[0], x[1]])) continue;
      const d = mapa.latLngToContainerPoint([x[0], x[1]]).distanceTo(p);
      if (d < dist) { dist = d; melhor = x; }
    }
    return melhor;
  }
  mapa.on("zoomend", () => trocar());
  mapa.on("mousemove", (e) => { if (ligada) caixa.classList.toggle("sobre-parada", !!parada(e.latlng)); });
  mapa.on("click", (e) => {
    const x = parada(e.latlng);
    if (!x) return;
    const [la, lo, nome, idxs] = x;
    L.popup({ maxWidth: 300 }).setLatLng([la, lo])
      .setContent(`<div class="popup-parada"><b>${escapar(nome || "Parada")}</b><small>${idxs.length} ${plural(idxs.length, "linha")}</small><div class="selos">${idxs.map(htmlSelo).join("")}</div></div>`)
      .openOn(mapa);
  });
  return {
    async ligar(sim) {
      ligada = sim;
      if (!sim) { parar(); grade?.remove(); pontos.remove(); caixa.classList.remove("sobre-parada"); return; }
      await montar();
      trocar(true);
    },
    get ligada() { return ligada; },
    total: META_LINHAS.paradas,
    pega: (onde) => !!parada(onde),
    legenda: () => (dePerto() ? linhaLegenda("parada", "parada: clique para ver as linhas") : legendaDaGrade()),
  };
}
