import L from "leaflet";
import { indice, PESOS_IGUAIS } from "../bairro";
import { BAIRROS, POR_ID } from "../dados/bairros";
import { STRAVA } from "../dados/rotas";
import type { Atividade } from "../dados/tipos";
import { el, marcar, porId } from "../dom";
import { nf0, nf1, plural } from "../formato";
import { icone, type Icone } from "../morar/icones";
import type { Explorador, NomeCamada } from "../painel/explorador";
import { contar, doBairro, META_LINHAS } from "./linhas";

/* As quatro leituras da tela cheia. Cada uma liga as camadas dela, leva o mapa ao lugar certo e diz uma frase com um
   número, sempre calculado dos dados que desenham o mapa. */
export type Vista = "morar" | "circular" | "passear" | "correr";
export const ehVista = (v: string): v is Vista => v in VISTAS;
/** número em destaque e o resto da frase */
type Frase = [numero: string, texto: string];
interface Definicao {
  nome: string; icone: Icone; camadas: NomeCamada[]; rotas?: Atividade;
  onde(ex: Explorador): L.LatLngBounds;
  cidade(ex: Explorador): Frase;
  bairro(ex: Explorador, id: number): Frase;
}

const conta = (n: number, um: string, varios?: string) => `${nf0.format(n)} ${plural(n, um, varios)}`;

/** o trecho da cidade com mais monumentos juntos: os `n` mais próximos entre si */
function trechoDosMarcos(ex: Explorador, n = 8): L.LatLng[] {
  const ps = ex.marcos.pontos().map((p) => L.latLng(p));
  let melhor: L.LatLng[] = [], menor = Infinity;
  for (const p of ps) {
    const perto = [...ps].sort((a, b) => a.distanceTo(p) - b.distanceTo(p)).slice(0, n), raio = perto[perto.length - 1].distanceTo(p);
    if (raio < menor) { menor = raio; melhor = perto; }
  }
  return melhor;
}

const VISTAS: Record<Vista, Definicao> = {
  morar: {
    nome: "Morar", icone: "casa", camadas: ["hospitais", "pracas"], onde: (ex) => ex.area,
    cidade(ex) {
      const N = 20, topo = [...BAIRROS].sort((a, b) => indice(b, PESOS_IGUAIS) - indice(a, PESOS_IGUAIS)).slice(0, N);
      const com = topo.filter((p) => ex.quantos("hospitais", p.id) && ex.quantos("pracas", p.id)).length;
      return [`${com} dos ${N}`, "bairros com o maior índice têm hospital e praça dentro deles."];
    },
    bairro: (ex, id) => [nf0.format(indice(POR_ID.get(id)!, PESOS_IGUAIS)), `de 100 no índice, com ${conta(ex.quantos("hospitais", id), "hospital", "hospitais")} e ${conta(ex.quantos("pracas", id), "praça")}.`],
  },
  circular: {
    nome: "Circular", icone: "onibus", camadas: ["paradas"], onde: (ex) => ex.area,
    cidade(ex) {
      const total = ex.noTotal("paradas"), ordem = BAIRROS.map((p) => ex.quantos("paradas", p.id)).sort((a, b) => b - a);
      let soma = 0, n = 0;
      while (soma < total / 2) soma += ordem[n++];
      return [nf0.format(total), `paradas de ônibus e metrô na cidade. Metade delas fica em ${n} dos ${BAIRROS.length} bairros.`];
    },
    bairro(ex, id) {
      const linhas = doBairro(id), { metro } = contar(linhas), paradas = ex.quantos("paradas", id);
      return [nf0.format(linhas.length), `${plural(linhas.length, "linha passa", "linhas passam")} no bairro ou a até ${META_LINHAS.raio_m} m dele${metro ? `, ${metro} de metrô ou VLT` : ""}. São ${conta(paradas, "parada")} lá dentro.`];
    },
  },
  passear: {
    nome: "Passear", icone: "pino", camadas: ["marcos", "pracas"], onde: (ex) => L.latLngBounds(trechoDosMarcos(ex)),
    cidade: (ex) => [`${trechoDosMarcos(ex).length} dos ${ex.noTotal("marcos")}`, `monumentos em 3D ficam neste trecho. Clique num deles para abrir a maquete. A cidade tem ${conta(ex.noTotal("pracas"), "praça")}.`],
    bairro(ex, id) {
      const m = ex.quantos("marcos", id), p = ex.quantos("pracas", id);
      return m ? [nf0.format(m), `${plural(m, "monumento", "monumentos")} em 3D e ${conta(p, "praça")} no bairro.`] : [nf0.format(p), `${plural(p, "praça")} no bairro, sem monumento em 3D.`];
    },
  },
  correr: {
    nome: "Correr", icone: "lua", camadas: ["strava"], rotas: "run",
    onde: () => L.geoJSON(STRAVA.run.top).getBounds(),
    cidade() {
      const rs = STRAVA.run.top.features.map((f) => f.properties), maior = rs.reduce((a, b) => (b.comp_km > a.comp_km ? b : a));
      return [`${nf0.format(rs.reduce((a, r) => a + r.comp_km, 0))} km`, `é a soma das ${rs.length} rotas de corrida mais feitas. A maior é a ${maior.nome}, com ${nf1.format(maior.comp_km)} km.`];
    },
    bairro(_, id) {
      const s = STRAVA.bairros[id], n = STRAVA.run.top.features.filter((f) => f.properties.bairros.includes(POR_ID.get(id)!.nome)).length;
      if (!s) return ["0", "registros do Strava neste bairro."];
      return [nf0.format(s[0]), `de 100 em movimento de corrida e ${nf0.format(s[1])} em pedal.${n ? ` ${n === 1 ? "Uma das rotas mais feitas passa" : `${n} das rotas mais feitas passam`} por aqui.` : ""}`];
    },
  },
};

/** barra das vistas; `aoEscolher` é chamado quando a pessoa clica numa delas */
export function criarVistas(ex: Explorador, aoEscolher: (v: Vista) => void) {
  const numero = el("b"), texto = el("span"), dono = el("span", { class: "vistas-dono" });
  const frase = el("p", { class: "vistas-frase", "aria-live": "polite", "aria-atomic": "true" }, [dono, " ", numero, " ", texto]);
  const grupo = el("div", { class: "vistas-grupo", role: "group", "aria-label": "Leituras da cidade" }, (Object.keys(VISTAS) as Vista[]).map((v) => {
    const b = el("button", { type: "button", "data-v": v, "aria-pressed": "false" }, [icone(VISTAS[v].icone), VISTAS[v].nome]);
    b.addEventListener("click", () => aoEscolher(v));
    return b;
  }));

  const camadas: NomeCamada[] = ["marcos", "paradas", "pracas", "hospitais", "strava"];
  return {
    no: el("div", { class: "vistas", id: "vistas" }, [frase, grupo]),
    /** o botão que recebe o foco ao entrar */
    foco: () => grupo.querySelector<HTMLElement>('[aria-pressed="true"]') ?? (grupo.firstElementChild as HTMLElement),
    /** liga as camadas da vista e apaga as outras */
    ligar(v: Vista) {
      const d = VISTAS[v];
      if (v === "morar") ex.indicador("indice");
      for (const c of camadas) void ex.ligar(c, d.camadas.includes(c));
      ex.rotas(d.rotas ?? null);
    },
    area: (v: Vista) => VISTAS[v].onde(ex),
    /** marca a vista e escreve a frase dela; null = controle livre */
    dizer(v: Vista | null) {
      porId("mapa").dataset.vista = v ?? "livre";
      marcar(grupo, v);
      const id = ex.estado.sel, [n, t] = v ? (id == null ? VISTAS[v].cidade(ex) : VISTAS[v].bairro(ex, id)) : ["", "Escolha uma leitura da cidade, ou ligue as camadas que quiser."];
      dono.textContent = v ? (id == null ? VISTAS[v].nome : POR_ID.get(id)!.nome) : "Mapa livre";
      numero.textContent = n; numero.hidden = !n;
      texto.textContent = t;
    },
  };
}
