import L from "leaflet";
import { baixar } from "../baixar";
import { aoAparecer, type Ciclo } from "../ciclo";
import { DADOS, POR_NOME } from "../dados/bairros";
import { TRANSPORTE as T } from "../dados/transporte";
import type { Opcao, RotasDoBairro, Tracados } from "../dados/tipos";
import { css, el, movimentoReduzido, porId } from "../dom";
import { mesAno, plural, tempo } from "../formato";
import { criarMapa, painelDoMapa } from "../mapa/base";
import { chaoDaCidade } from "../mapa/cidade";
import * as Linhas from "../mapa/linhas";
import { curvaCss, ms } from "../movimento";

type Ponto = [number, number];
interface Trecho { tipo: "pe" | Linhas.TipoLinha; pts: Ponto[]; parada?: Ponto; fantasma?: boolean }

const NOME = new Map([...POR_NOME.map((p) => [`b${p.id}`, p.nome] as const), ...T.polos.map((p) => [p.id, p.nome] as const)]);
const nomeCurto = (id: string) => (NOME.get(id) ?? "").replace(/ \(.*\)$/, "");
const COLUNA = new Map(T.destinos.map((id, i) => [id, i]));
const tipoDe = (chave: string): Linhas.TipoLinha => {
  const [, , modo = "onibus", op] = T.linhas[chave] ?? [];
  return modo !== "onibus" ? "metro" : op === "arce" ? "arce" : "onibus";
};

// "dia útil" ou "sábado": o script cai para o sábado quando o GTFS não tem viagem de dia útil
const DIA = T.meta.dia_rotulo || "dia útil";
const ETUFOR = T.meta.gtfs.find((g) => g.nome === "etufor");
const TABELA = ETUFOR ? `${mesAno(ETUFOR.de)} a ${mesAno(ETUFOR.ate)}` : "";
// "otimista no pico" só vale para a tabela de dia útil: a de sábado tem menos viagens
const RESSALVA = DIA === "dia útil"
  ? "não considera trânsito nem atraso. No pico, conte com mais."
  : `não considera trânsito nem atraso, e é a tabela de ${DIA}, com menos viagens: num dia útil a espera costuma ser menor, mas o trânsito do pico pesa no sentido contrário.`;
const horaFim = () => {
  const [h, m] = T.meta.saida.split(":").map(Number), t = h * 60 + m + T.meta.janela_min;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
const ICONE_PE = '<svg viewBox="0 0 7 9" aria-hidden="true"><rect x="3" y="0" width="2" height="2"/><rect x="2" y="2" width="3" height="3"/><rect x="1" y="3" width="1" height="2"/><rect x="5" y="3" width="1" height="1"/><rect x="2" y="5" width="1" height="4"/><rect x="4" y="5" width="1" height="2"/><rect x="5" y="7" width="1" height="2"/></svg>';

/** trecho da linha entre a subida e a descida, no sentido certo: projeta as paradas no traçado e fica com o miolo */
function trechoDaLinha(formas: Ponto[][] | undefined, a: Ponto, b: Ponto): Ponto[] {
  const k = Math.cos((-3.75 * Math.PI) / 180), xy = (p: Ponto) => [p[1] * k, p[0]];
  function projetar(f: Ponto[], p: Ponto) {
    const [px, py] = xy(p);
    let melhor = { pos: 0, d: Infinity };
    for (let i = 0; i < f.length - 1; i++) {
      const [x1, y1] = xy(f[i]), [x2, y2] = xy(f[i + 1]), dx = x2 - x1, dy = y2 - y1;
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1e-12)));
      const d = (x1 + t * dx - px) ** 2 + (y1 + t * dy - py) ** 2;
      if (d < melhor.d) melhor = { pos: i + t, d };
    }
    return melhor;
  }
  let melhor: { custo: number; pts: Ponto[] } | null = null;
  for (const f of formas ?? []) {
    if (f.length < 2) continue;
    const pa = projetar(f, a), pb = projetar(f, b), custo = pa.d + pb.d;
    if (pa.pos < pb.pos && (!melhor || custo < melhor.custo)) melhor = { custo, pts: f.filter((_, i) => i > pa.pos && i < pb.pos) };
  }
  return melhor ? [a, ...melhor.pts, b] : [a, b];
}

/** tempo e rotas de ônibus entre bairros e polos (scripts/12_transporte.py) */
export function criarTrajeto(ciclo: Ciclo) {
  const REDUZIR = movimentoReduzido(), BRANCO = "#ffffff";
  const COR = { onibus: css("--cobalto"), metro: css("--metro"), arce: css("--metropolitana"), pe: css("--tinta-3"), escuro: css("--cobalto-escuro"), papel: css("--papel-claro"), linha: css("--linha"), s1: css("--s1") };
  const secao = porId("trajeto"), box = porId("tj-resultado");
  const selO = porId<HTMLSelectElement>("tj-origem"), selD = porId<HTMLSelectElement>("tj-destino"), polosEl = porId("tj-polos");

  // tabela vencida há mais de um ano: a rede pode ter mudado desde então
  const antiga = !!ETUFOR && Date.now() - Date.parse(ETUFOR.ate) > 365 * 864e5;
  porId("metodo-dia").textContent = (DIA === "dia útil" ? "num dia útil" : `num ${DIA} (o GTFS da ETUFOR em uso não traz as viagens de dia útil)`)
    + (TABELA ? `, com a tabela de horários da ETUFOR de ${TABELA}` : "")
    + (!antiga ? "" : DIA === "dia útil"
      ? " (a mais recente publicada com as viagens de dia útil; linhas criadas ou alteradas depois dela não aparecem)"
      : " (linhas criadas ou alteradas depois dela não aparecem)");
  if (DIA !== "dia útil") porId("metodo-pico").textContent = `É tempo de tabela: ${RESSALVA}`;

  const estado = { o: `b${(POR_NOME.find((p) => p.nome === "Jangurussu") ?? POR_NOME[0]).id}`, d: "p_aldeota", opcao: 0 };

  // ---------- formulário ----------
  const opcaoBairro = () => POR_NOME.map((p) => el("option", { value: `b${p.id}`, texto: p.nome }));
  selO.replaceChildren(...opcaoBairro());
  selD.replaceChildren(
    el("optgroup", { label: "Polos da cidade" }, T.polos.map((p) => el("option", { value: p.id, texto: p.nome }))),
    el("optgroup", { label: "Bairros" }, opcaoBairro()),
  );
  const mudar = (novo: Partial<typeof estado>) => { Object.assign(estado, { opcao: 0 }, novo); void atualizar(); };
  polosEl.replaceChildren(...T.polos.map((p) => {
    const b = el("button", { type: "button", "data-d": p.id, "aria-pressed": "false", texto: nomeCurto(p.id) });
    b.addEventListener("click", () => mudar({ d: p.id }));
    return b;
  }));
  selO.addEventListener("change", () => mudar({ o: selO.value }));
  selD.addEventListener("change", () => mudar({ d: selD.value }));
  porId("tj-trocar").addEventListener("click", () => {
    // polo não vira origem (as saídas são bairros): troca pelo bairro do polo
    const polo = T.polos.find((p) => p.id === estado.d);
    mudar({ o: polo ? `b${polo.bairro}` : estado.d, d: estado.o });
  });

  // ---------- mapa ----------
  const mapa = criarMapa(ciclo, "mapa-trajeto");
  const fundo = L.geoJSON(DADOS.geojson, { interactive: false, style: { fillColor: COR.papel, fillOpacity: 1, color: COR.linha, weight: 0.8 } }).addTo(mapa);
  void chaoDaCidade(mapa);
  mapa.fitBounds(fundo.getBounds(), { padding: [12, 12] });
  const pane = painelDoMapa(mapa, "rota", 450);
  const camadaRota = L.layerGroup().addTo(mapa), camadaDiretas = L.layerGroup().addTo(mapa);
  function pintarFundo() {
    const polo = T.polos.find((p) => p.id === estado.d);
    const pontas = [+estado.o.slice(1), polo ? polo.bairro : +estado.d.slice(1)];
    fundo.setStyle((f) => {
      const ponta = pontas.includes(f!.properties.id);
      return { fillColor: ponta ? COR.s1 : COR.papel, fillOpacity: ponta ? 0.55 : 1, color: COR.linha, weight: 0.8 };
    });
  }
  const pino = (txt: string, classe: string) => L.divIcon({ className: `tj-pin ${classe}`, html: `<span>${txt}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] });

  function desenhar(op: Opcao | undefined, paradas: RotasDoBairro["paradas"], tracados: Tracados) {
    camadaRota.clearLayers();
    const pO = T.pontos[estado.o], pD = T.pontos[estado.d];
    if (!pO || !pD) return;
    const coord = (id: string): Ponto | null => { const [, la, lo] = paradas[id] ?? []; return la != null && lo != null ? [la, lo] : null; };
    const longe = (a: Ponto, b: Ponto) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 1e-4;
    const trechos: Trecho[] = [];
    let cursor = pO;
    if (op) {
      op.p.forEach((p, i) => {
        if (p[0] === "a") {
          const prox = op.p.slice(i + 1).find((q) => q[0] === "l"), fim = prox ? coord(prox[4]) ?? pD : pD;
          trechos.push({ tipo: "pe", pts: [cursor, fim] }); cursor = fim;
        } else {
          const a = coord(p[4]) ?? cursor, b = coord(p[5]) ?? pD;
          if (longe(a, cursor)) trechos.push({ tipo: "pe", pts: [cursor, a] });
          trechos.push({ tipo: tipoDe(p[1]), pts: trechoDaLinha(tracados[p[1]], a, b), parada: b });
          cursor = b;
        }
      });
      if (longe(cursor, pD)) trechos.push({ tipo: "pe", pts: [cursor, pD] });
    } else trechos.push({ tipo: "pe", pts: [pO, pD], fantasma: true });

    for (const s of trechos) {
      if (s.tipo === "pe") L.polyline(s.pts, { pane, color: COR.pe, weight: 3, dashArray: s.fantasma ? "1 8" : "2 7", lineCap: "round", className: "tj-linha" }).addTo(camadaRota);
      else {
        L.polyline(s.pts, { pane, color: BRANCO, weight: 9, opacity: 0.9, lineCap: "round", lineJoin: "round", interactive: false }).addTo(camadaRota);
        L.polyline(s.pts, { pane, color: COR[s.tipo], weight: 4.5, lineCap: "round", lineJoin: "round", className: "tj-linha" }).addTo(camadaRota);
      }
    }
    // baldeações: onde desce de uma linha para pegar outra
    trechos.forEach((s, i) => {
      if (s.parada && trechos.slice(i + 1).some((q) => q.tipo !== "pe")) L.circleMarker(s.parada, { pane, radius: 5, color: COR.escuro, weight: 2, fillColor: BRANCO, fillOpacity: 1 }).addTo(camadaRota);
    });
    L.marker(pO, { icon: pino("A", "tj-pin-a"), keyboard: false, zIndexOffset: 1000 }).addTo(camadaRota);
    L.marker(pD, { icon: pino("B", "tj-pin-b"), keyboard: false, zIndexOffset: 1000 }).addTo(camadaRota);
    mapa.flyToBounds(L.latLngBounds(trechos.flatMap((s) => s.pts)), { padding: [48, 48], maxZoom: 15, duration: REDUZIR ? 0 : ms("cena") / 1000 });
    if (!REDUZIR) animar();
  }

  // a rota se desenha da saída à chegada, trecho por trecho
  function animar() {
    requestAnimationFrame(() => {
      let atraso = 350;
      mapa.getPane(pane)?.querySelectorAll<SVGPathElement>("path.tj-linha").forEach((p) => {
        const n = p.getTotalLength(), dur = Math.min(900, 250 + n * 1.2), traco = p.getAttribute("stroke-dasharray") ?? "";
        p.style.strokeDasharray = p.style.strokeDashoffset = String(n);
        p.getBoundingClientRect();
        p.style.transition = `stroke-dashoffset ${dur}ms ${curvaCss("mover")} ${atraso}ms`;
        p.style.strokeDashoffset = "0";
        p.addEventListener("transitionend", () => { p.style.strokeDasharray = traco; p.style.strokeDashoffset = ""; p.style.transition = ""; }, { once: true });
        atraso += dur * 0.85;
      });
    });
  }

  // ---------- resultado ----------
  let mostrado = 0;
  function rolar(no: HTMLElement, ate: number) {
    const de = mostrado;
    mostrado = ate;
    if (REDUZIR || !de) { no.textContent = tempo(ate); return; }
    const t0 = performance.now();
    const passo = (t: number) => {
      const k = Math.min(1, (t - t0) / 600);
      no.textContent = tempo(de + (ate - de) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  // `curto`: no passo a passo o selo fica numa coluna estreita; metrô e VLT, que não têm número,
  // aparecem como "Sul", "Oeste" e "VLT" (o nome inteiro vai no título do passo)
  function selo(chave: string, curto = false) {
    const [nome = "?", , modo = "onibus", op] = T.linhas[chave] ?? [], tipo = tipoDe(chave);
    let texto = nome || (modo === "onibus" ? "ônibus" : modo);
    if (curto && modo !== "onibus") texto = /^VLT/i.test(texto) ? "VLT" : texto.replace(/^Linha\s+/i, "");
    return el("span", { class: `tj-badge tj-${tipo === "arce" ? "metropolitana" : tipo}`, texto, title: op === "arce" ? `${nome} · metropolitana (ARCE)` : nome || null });
  }

  // linhas da rede atual que param perto da saída e do destino: dá para ir sem baldeação
  // (scripts/13_linhas_bairros.py; sem horário, por isso fica à parte do tempo estimado)
  function diretas() {
    const doDestino = Linhas.doDestino(estado.d), comuns = Linhas.emComum(Linhas.doBairro(+estado.o.slice(1)), doDestino);
    const nomeD = nomeCurto(estado.d), ondeD = estado.d.startsWith("p_") ? `a até ${Linhas.META_LINHAS.raio_polo_m} m do polo ${nomeD}` : `em ${nomeD}`;
    const lista = comuns.length ? comuns : doDestino, MOSTRA = 24;
    let ativa: number | null = null;
    const aoClicar = async (i: number, bt: HTMLElement) => {
      caixa.querySelectorAll("button.tj-badge").forEach((b) => b.setAttribute("aria-pressed", "false"));
      if (ativa === i) { camadaDiretas.clearLayers(); ativa = null; return; }
      try { await Linhas.tracar(camadaDiretas, [i], pane); ativa = i; bt.setAttribute("aria-pressed", "true"); }
      catch { bt.title = "Não deu para baixar o traçado. Tente de novo."; }
    };
    const caixa = el("div", { class: "tj-diretas" }, [
      el("p", { class: "tj-sec", texto: comuns.length ? "Linhas que passam perto dos dois" : "Nenhuma linha passa perto dos dois" }),
      el("p", { texto: comuns.length
        ? `${comuns.length} ${plural(comuns.length, "linha para", "linhas param")} em ${NOME.get(estado.o)} e ${ondeD}: dá para ir sem baldeação. Clique numa linha para ver o trajeto.`
        : `${doDestino.length} linhas param ${ondeD}, mas nenhuma delas passa em ${NOME.get(estado.o)}: combine uma delas com outra que passe lá. Clique numa linha para ver o trajeto.` }),
      el("div", { class: "selos" }, [...lista.slice(0, MOSTRA).map((i) => Linhas.selo(i, aoClicar)),
        lista.length > MOSTRA ? el("span", { class: "selos-mais", texto: `+${lista.length - MOSTRA}` }) : null]),
      el("p", { class: "tj-nota", texto: "Rede atual (ETUFOR 2026, metropolitanas da ARCE e metrô), sem horário: a linha passa por lá, mas o tempo não está estimado." }),
    ]);
    return caixa;
  }

  const resumo = (op: Opcao) => op.p.flatMap((p, i) => [
    i ? el("span", { class: "tj-seta", "aria-hidden": "true", texto: "›" }) : null,
    p[0] === "a" ? el("span", { class: "tj-pe", "aria-label": `${p[1]} min a pé` }, [el("i", { "aria-hidden": "true" }), `${p[1]}`]) : selo(p[1]),
  ]);
  function passos(op: Opcao, paradas: RotasDoBairro["paradas"]) {
    const parada = (id: string) => paradas[id]?.[0] || "a parada";
    return el("ol", { class: "tj-passos" }, op.p.map((p, i) => {
      if (p[0] === "a") {
        const prox = op.p.slice(i + 1).find((q) => q[0] === "l");
        return el("li", { class: "tj-passo-pe", style: `--i:${i}` }, [
          el("span", { class: "tj-passo-icone", "aria-hidden": "true", html: ICONE_PE }),
          el("div", {}, [el("b", { texto: `Caminhe ${tempo(p[1])}` }), el("span", { texto: prox ? `até ${parada(prox[4])}` : `até ${NOME.get(estado.d)}` })]),
        ]);
      }
      const [curto, longo] = T.linhas[p[1]] ?? ["", ""];
      return el("li", { class: "tj-passo-linha", style: `--i:${i}` }, [
        selo(p[1], true),
        el("div", {}, [
          el("b", { texto: longo || `Linha ${curto}` }),
          el("span", { texto: `Suba em ${parada(p[4])}${p[3] ? ` · espera de ~${tempo(p[3])}` : ""}` }),
          el("span", { texto: `${tempo(p[2])} de viagem · desça em ${parada(p[5])}` }),
        ]),
      ]);
    }));
  }

  let pedido = 0;
  async function atualizar() {
    const meu = ++pedido, { o, d } = estado;
    ligado = true;
    selO.value = o; selD.value = d;
    polosEl.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.d === d)));
    pintarFundo();
    if (o === d) {
      box.replaceChildren(el("p", { class: "tj-vazio-titulo", texto: "Saída e chegada são o mesmo bairro." }), el("p", { class: "tj-vazio", texto: "Escolha outro destino." }));
      camadaRota.clearLayers(); camadaDiretas.clearLayers();
      return;
    }
    const i = COLUNA.get(d) ?? -1, [p25, p50, p75] = [0, 1, 2].map((k) => T.tempos[o]?.[k][i] ?? null);

    let opcoes: Opcao[] = [], paradas: RotasDoBairro["paradas"] = {}, tracados: Tracados = {}, falhou = false;
    if (T.meta.rotas && (!d.startsWith("b") || T.meta.rotas_entre_bairros)) {
      try {
        const [r, t] = await Promise.all([baixar(`rotas/${o.slice(1)}`), baixar("transporte_linhas").catch(() => ({}))]);
        // baldeação na mesma parada vira "caminhe 0 min": não é um passo
        opcoes = (r.rotas[d] ?? []).map((op) => ({ ...op, p: op.p.filter((q) => q[0] !== "a" || q[1] >= 1) }));
        paradas = r.paradas; tracados = t;
      } catch { falhou = true; }
    }
    if (meu !== pedido || ciclo.signal.aborted) return; // a pessoa já trocou de destino no meio do carregamento
    if (estado.opcao >= opcoes.length) estado.opcao = 0;

    const cab = el("div", { class: "tj-cabeca" }, el("p", { class: "tj-rotulo-res", texto: `${NOME.get(o)} → ${NOME.get(d)}` }));
    const minutos = p50 ?? opcoes[0]?.t;
    if (minutos == null) cab.append(el("p", { class: "tj-vazio-titulo", texto: `Sem rota de transporte público em até ${tempo(T.meta.max_min)}.` }));
    else {
      const num = el("p", { class: "tj-tempo" });
      cab.append(el("div", { class: "tj-tempo-linha" }, [el("span", { class: "tj-aprox", texto: "≈" }), num]), el("p", {
        class: "tj-faixa",
        // sem mediana, na maior parte da janela passa de 2h30, mas saindo às 7h há rota: mostra essa, com a ressalva
        texto: p50 == null ? `saindo às ${T.meta.saida_rotas}. Em boa parte da manhã a viagem passa de ${tempo(T.meta.max_min)}.`
          : p25 != null && p75 != null && p75 > p25 ? `entre ${tempo(p25)} e ${tempo(p75)}, conforme o horário em que você sai (${T.meta.saida} às ${horaFim()}, ${DIA})`
          : `saindo entre ${T.meta.saida} e ${horaFim()}, num ${DIA}`,
      }));
      rolar(num, minutos);
    }

    const lista = el("div", { class: "tj-opcoes" });
    if (opcoes.length) {
      lista.append(el("p", { class: "tj-sec", texto: `Como ir · saindo às ${T.meta.saida_rotas}` }));
      opcoes.forEach((op, k) => {
        const aberta = k === estado.opcao;
        const bt = el("button", { type: "button", class: "tj-opcao", "aria-expanded": String(aberta), style: `--i:${k}` }, [
          el("span", { class: "tj-opcao-topo" }, [
            el("span", { class: "tj-opcao-nome", texto: k === 0 ? "Mais rápida" : `Opção ${k + 1}` }), el("span", { class: "tj-opcao-tempo", texto: tempo(op.t) }),
          ]),
          el("span", { class: "tj-resumo" }, resumo(op)),
        ]);
        bt.addEventListener("click", async () => {
          await atualizarCom(k);
          box.querySelectorAll<HTMLElement>(".tj-opcao")[k]?.focus({ preventScroll: true }); // a lista é refeita: devolve o foco
        });
        lista.append(el("div", { class: "tj-opcao-caixa" + (aberta ? " aberta" : "") }, [bt, aberta ? passos(op, paradas) : null]));
      });
    } else if (falhou || p50 != null) {
      lista.append(el("p", { class: "tj-vazio", texto: falhou ? "Não deu para baixar o passo a passo das linhas. Confira a conexão e escolha o destino de novo."
        : !T.meta.rotas ? "O passo a passo das linhas ainda não foi calculado: por enquanto aparece só o tempo estimado."
        : d.startsWith("b") && !T.meta.rotas_entre_bairros ? "Entre bairros aparece só o tempo. O passo a passo das linhas está calculado até os polos: escolha um deles acima para ver como ir."
        : "As linhas desta viagem não foram encontradas no arquivo de rotas." }));
    }
    camadaDiretas.clearLayers();
    box.replaceChildren(cab, lista, el("p", { class: "tj-nota", texto: `Tempo de tabela da ETUFOR${TABELA ? ` (${TABELA})` : ""}${T.meta.feeds.includes("arce") ? ", dos ônibus metropolitanos (ARCE)" : ""} e do Metrofor: ${RESSALVA}` }), diretas());
    desenhar(opcoes[estado.opcao], paradas, tracados);
    legenda(opcoes.length > 0);
  }
  const atualizarCom = (opcao: number) => { estado.opcao = opcao; return atualizar(); };

  function legenda(comRota: boolean) {
    const linhas = Object.values(T.linhas);
    const item = (classe: string, texto: string) => el("p", { class: "tj-leg" }, [el("i", { class: `tj-leg-${classe}`, "aria-hidden": "true" }), texto]);
    porId("tj-legenda").replaceChildren(...[
      el("p", { class: "legenda-titulo", texto: "Rota" }), item("onibus", "ônibus"),
      linhas.some((l) => l[2] !== "onibus") ? item("metro", "metrô / VLT") : null,
      linhas.some((l) => l[3] === "arce") ? item("metropolitana", "metropolitano") : null,
      item("pe", comRota ? "a pé" : "sem rota detalhada"),
    ].filter((x) => x != null));
  }

  // as rotas de exemplo só são baixadas quando a seção chega perto da tela
  let ligado = false;
  pintarFundo();
  selO.value = estado.o; selD.value = estado.d;
  aoAparecer(ciclo, secao, () => { if (!ligado) void atualizar(); }, { rootMargin: "300px 0px" });

  return {
    /** "ver rotas a partir daqui", na ficha do bairro */
    sairDe(id: number) {
      mudar({ o: `b${id}` });
      secao.scrollIntoView({ behavior: REDUZIR ? "auto" : "smooth" });
    },
    abrir(o: string, d: string) {
      if (!NOME.has(o) || !COLUNA.has(d)) return;
      mudar({ o, d });
      secao.scrollIntoView();
    },
  };
}
