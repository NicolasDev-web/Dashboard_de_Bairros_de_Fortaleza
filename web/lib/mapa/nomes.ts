import L from "leaflet";
import { css, escapar } from "../dom";
import { painelDoMapa, type Rotulo } from "./base";
import type { Caixa } from "./cidade";

/* Nomes de hospitais, praças e monumentos no mapa. Cada um procura lugar ao lado do seu ponto, sem encostar em outro
   nome nem cobrir outro ponto; o que não couber espera o próximo zoom. */
const ALT = 14;
const cruza = (a: Caixa, b: Caixa) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** nome comprido quebra em duas linhas, no espaço mais perto do meio */
function quebrar(nome: string): string[] {
  if (nome.length <= 20) return [nome];
  const meio = nome.length / 2, cortes = [...nome.matchAll(/ /g)].map((m) => m.index);
  if (!cortes.length) return [nome];
  const c = cortes.reduce((a, b) => (Math.abs(b - meio) < Math.abs(a - meio) ? b : a));
  return [nome.slice(0, c), nome.slice(c + 1)];
}

export function criarNomes(mapa: L.Map, fontes: () => { classe: string; itens: Rotulo[] }[], ocupados: () => Caixa[]) {
  const pane = painelDoMapa(mapa, "nomesLugares", 471);
  mapa.getPane(pane)!.style.pointerEvents = "none";
  const regua = document.createElement("canvas").getContext("2d")!;
  regua.font = `500 12px ${getComputedStyle(document.body).fontFamily || css("--sans")}`;
  const larguras = new Map<string, number>();
  const largura = (t: string) => larguras.get(t) ?? (larguras.set(t, regua.measureText(t).width + 6), larguras.get(t)!);
  let naTela = new Map<string, L.Marker>();

  function colocar() {
    const vista = mapa.getBounds().pad(0.05), postos = ocupados(), novos = new Map<string, L.Marker>();
    for (const { classe, itens } of fontes()) {
      const visiveis = itens.filter((r) => vista.contains(r.ponto)).sort((a, b) => b.peso - a.peso);
      for (const r of visiveis) {
        const c = mapa.latLngToLayerPoint(r.ponto), linhas = quebrar(r.nome), w = Math.max(...linhas.map(largura)), h = linhas.length * ALT, d = r.raio + 2;
        // à direita, à esquerda, embaixo ou em cima do ponto
        const lugares: [number, number][] = [[d, -h / 2], [-d - w, -h / 2], [-w / 2, d], [-w / 2, -d - h]];
        const lugar = lugares.find(([x, y]) => { const q: Caixa = [c.x + x, c.y + y, c.x + x + w, c.y + y + h]; return !postos.some((p) => cruza(p, q)); });
        if (!lugar) continue;
        const [x, y] = lugar.map(Math.round);
        postos.push([c.x + x, c.y + y, c.x + x + w, c.y + y + h]);
        const chave = `${classe}|${r.nome}|${r.ponto}|${x},${y}`;
        novos.set(chave, naTela.get(chave) ?? L.marker(r.ponto, {
          pane, interactive: false, keyboard: false,
          icon: L.divIcon({ className: `nome-lugar ${classe}`, iconSize: [0, 0], html: `<span style="left:${x}px;top:${y}px;width:${Math.ceil(w)}px">${linhas.map(escapar).join("<br>")}</span>` }),
        }).addTo(mapa));
      }
    }
    for (const [k, m] of naTela) if (!novos.has(k)) m.remove();
    naTela = novos;
  }
  return { colocar };
}
