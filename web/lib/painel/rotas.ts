import L from "leaflet";
import { STRAVA } from "../dados/rotas";
import type { Atividade } from "../dados/tipos";
import { css, el, movimentoReduzido, porId, segmentado } from "../dom";
import { nf1 } from "../formato";
import { DICA, painelDoMapa } from "../mapa/base";
import { curvaCss, ms } from "../movimento";

const NOME: Record<Atividade, string> = { run: "corrida", ride: "pedal" };
type Rota = (typeof STRAVA)["run"]["top"]["features"][number];

/** rotas mais feitas de corrida e pedal, estimadas do mapa de calor do Strava */
export function criarRotas(mapa: L.Map, { mostrarMapa, aoMudar }: { mostrarMapa(): void; aoMudar(): void }) {
  const REDUZIR = movimentoReduzido(), ESCURO = css("--cobalto-escuro"), BRANCO = "#ffffff";
  const pane = painelDoMapa(mapa, "rotas", 450); // acima dos bairros, abaixo das dicas
  const grupo = L.layerGroup().addTo(mapa);
  const box = porId("rotas");
  let ativ: Atividade | null = null, sel: number | null = null;
  let linhas: { pos: number; halo: L.GeoJSON; traco: L.GeoJSON; num: L.Marker }[] = [];
  let botoes = new Map<number, HTMLButtonElement>();

  function pontoMeio(f: Rota): L.LatLngTuple { // meio da parte mais longa, para o número
    const partes = f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.coordinates;
    const maior = partes.reduce((a, b) => (b.length > a.length ? b : a));
    const [lo, la] = maior[Math.floor(maior.length / 2)];
    return [la, lo];
  }
  function estilo(ativo: boolean, nada: boolean) {
    const base = { lineCap: "round", lineJoin: "round" } as const;
    return {
      halo: { ...base, color: ESCURO, weight: ativo ? 9 : 7, opacity: nada || ativo ? 0.55 : 0.15 },
      traco: { ...base, color: BRANCO, weight: ativo ? 4.5 : 3, opacity: nada || ativo ? 1 : 0.35 },
    };
  }

  function realcar(pos: number | null) {
    for (const l of linhas) {
      const ativo = l.pos === pos, est = estilo(ativo, pos == null);
      l.halo.setStyle(est.halo);
      l.traco.setStyle(est.traco);
      l.num.getElement()?.classList.toggle("ativa", ativo);
    }
    for (const [k, b] of botoes) b.classList.toggle("ativa", k === pos);
  }
  function escolher(pos: number, centralizar: boolean) {
    sel = sel === pos && !centralizar ? null : pos;
    realcar(sel);
    for (const [k, b] of botoes) b.setAttribute("aria-current", String(k === sel));
    const l = linhas.find((x) => x.pos === pos);
    if (centralizar && l) {
      mostrarMapa();
      mapa.flyToBounds(l.traco.getBounds(), { padding: [50, 50], maxZoom: 15, duration: REDUZIR ? 0 : ms("cena") / 1000 });
    }
  }

  function desenhar() {
    grupo.clearLayers();
    linhas = []; botoes = new Map();
    box.hidden = !ativ;
    if (!ativ) return;
    const rotas = STRAVA[ativ].top.features;
    for (const f of rotas) {
      const { posicao: pos, nome, comp_km } = f.properties, est = estilo(false, true);
      const halo = L.geoJSON(f, { pane, interactive: false, style: est.halo });
      const traco = L.geoJSON(f, { pane, style: { ...est.traco, className: "rota-linha" } });
      traco.bindTooltip(`<b>${pos}. ${nome}</b><span>${nf1.format(comp_km)} km</span>`, DICA);
      traco.on({
        mouseover: () => realcar(pos), mouseout: () => realcar(sel),
        click: (e) => { L.DomEvent.stopPropagation(e); escolher(pos, false); },
      });
      const num = L.marker(pontoMeio(f), { pane, keyboard: false, icon: L.divIcon({ className: "rota-num", html: String(pos), iconSize: [22, 22] }) })
        .on("click", () => escolher(pos, false));
      grupo.addLayer(halo).addLayer(traco).addLayer(num);
      linhas.push({ pos, halo, traco, num });
    }
    if (!REDUZIR) animarTraco();
    box.replaceChildren(
      el("div", { class: "ranking-cabeca" }, el("h3", { texto: `Rotas de ${NOME[ativ]} mais feitas` })),
      el("p", { class: "rotas-nota", texto: "Estimadas pelo mapa de calor público do Strava: trechos com mais extensão no nível máximo de uso." }),
      el("ol", { class: "ranking-lista", id: "rotas-lista" }, rotas.map(({ properties: p }) => {
        const b = el("button", { type: "button", "aria-current": "false" }, [
          el("span", { class: "rk-pos", texto: p.posicao }),
          el("span", { class: "rota-nome" }, [el("span", { class: "rk-nome", texto: p.nome }), el("small", { texto: p.bairros.slice(0, 3).join(", ") })]),
          el("span", { class: "rk-valor", texto: nf1.format(p.comp_km) + " km" }),
        ]);
        b.addEventListener("click", () => escolher(p.posicao, true));
        b.addEventListener("mouseenter", () => realcar(p.posicao));
        b.addEventListener("mouseleave", () => realcar(sel));
        botoes.set(p.posicao, b);
        return el("li", {}, b);
      })),
    );
  }

  // desenha cada rota do início ao fim; depois limpa o tracejado (o Leaflet redesenha no zoom)
  function animarTraco() {
    requestAnimationFrame(() => {
      mapa.getPane(pane)?.querySelectorAll<SVGPathElement>("path.rota-linha").forEach((p, i) => {
        const n = String(p.getTotalLength());
        p.style.strokeDasharray = n; p.style.strokeDashoffset = n;
        p.getBoundingClientRect();
        p.style.transition = `stroke-dashoffset ${ms("cena")}ms ${curvaCss("entrar")} ${i * 70}ms`;
        p.style.strokeDashoffset = "0";
        p.addEventListener("transitionend", () => { p.style.strokeDasharray = ""; p.style.strokeDashoffset = ""; p.style.transition = ""; }, { once: true });
      });
    });
  }

  segmentado("ctl-rotas", (v) => { ativ = v === "nenhuma" ? null : (v as Atividade); sel = null; desenhar(); aoMudar(); });
  return { get ligada() { return ativ !== null; } };
}
