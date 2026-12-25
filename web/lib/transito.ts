import lentidao from "@/data/lentidao.json";
import relatorio from "@/data/relatorio_viario.json";
import transito from "@/data/transito.json";
import { iniciar } from "./ciclo";
import { el, movimentoReduzido, numeros, porId, rampa, segmentado, svg } from "./dom";
import { mesAno, nf0, nf1 } from "./formato";
import { abertura, amostras, animarAoVer, botaoPausa, calor, depoisDeDesenhar, dica, legendaCalor, letraFixa, pessoa } from "./graficos";

/* O trânsito de Fortaleza, em SVG. Dados: radares e sinistros da AMC (scripts/14_transito.py), trânsito típico da Mapbox
   (scripts/15_lentidao.py) e relatório anual de segurança viária (scripts/17_relatorio_viario.py). */
interface Radar { via: string; vmd: number; xy: number[] }
type Hora = "manha" | "almoco" | "tarde";
interface Medida { f: number; kmh: number; kmhl: number; min: number; minl: number; de: string | null; para: string | null }

const T = transito;
const L = lentidao as unknown as {
  dias: string[]; km: number; cidade: Record<Hora, { fator: number; kmh: number; kmh_livre: number }>;
  trechos: { id: number; rua: string; km: number; d: string; p: Partial<Record<Hora, Medida>> }[];
};
const RV = relatorio as unknown as Omit<typeof relatorio, "mortos_ano" | "taxa_100mil" | "comparacao"> & {
  mortos_ano: Record<number, number>; taxa_100mil: Record<number, number>; comparacao: [string, number, string][];
};
const mil = (v: number) => (v >= 1000 ? nf0.format(Math.round(v / 1000)) + " mil" : nf0.format(v));
const meio = (p: SVGPathElement) => p.getPointAtLength(p.getTotalLength() / 2);

export const iniciarTransito = (): (() => void) => iniciar((ciclo) => {
  const REDUZIR = movimentoReduzido();
  const hero = document.querySelector<HTMLElement>(".t-hero")!;
  const curto = (via: string) => via.replace(/^Av\.\s+/, "").replace(/\s*\(.*\)$/, "");

  // ----------------------------------------------------------- escalas
  const CORTES = [20000, 30000, 40000, 50000, 60000];
  const RAMPA = rampa(), LARANJA = rampa("l");
  const corVolume = (v: number) => RAMPA[CORTES.filter((c) => v >= c).length];
  const larguraVolume = (v: number) => Math.max(1.1, Math.min(6, 1 + (v / 75000) * 5));

  // um ponto de cada via: o radar mais movimentado
  const melhorPorVia = new Map<string, Radar>();
  for (const r of T.radares) if (r.vmd > (melhorPorVia.get(r.via)?.vmd ?? -1)) melhorPorVia.set(r.via, r);

  function baseMapa(tela: SVGSVGElement) {
    tela.setAttribute("viewBox", T.viewBox.join(" "));
    const g = svg("g");
    g.append(svg("g", {}, T.bairros.map((b) => svg("path", { d: b.d, class: "bairro" }, svg("title", { texto: b.nome })))));
    g.append(svg("path", { d: T.contorno, class: "contorno" }));
    for (const c of ["Coletora", "Arterial II", "Arterial I", "Expressa"] as const) g.append(svg("path", { d: T.base[c], class: "rua " + c.replace(" ", "-") }));
    tela.append(g);
    letraFixa(ciclo, tela);
  }

  // ----------------------------------------------------------- abertura
  ciclo.parte("abertura", () => {
    const tela = porId<SVGSVGElement>("hero-mapa");
    tela.setAttribute("viewBox", T.viewBox.join(" "));
    const gb = svg("g");
    for (const b of T.bairros) gb.append(svg("path", { d: b.d, class: "bairro" }));
    tela.append(svg("path", { d: T.contorno, class: "contorno" }), gb,
      svg("path", { d: T.base["Arterial I"], class: "rua" }), svg("path", { d: T.base["Expressa"], class: "rua" }));
    const gc = svg("g");
    T.corredores.forEach((c, i) => {
      const p = svg("path", { d: c.d, class: "corredor", pathLength: 1, "stroke-width": larguraVolume(c.vmd) });
      p.style.transitionDelay = (REDUZIR ? 0 : 300 + i * 9) + "ms";
      gc.append(p);
    });
    tela.append(gc);
    T.ranking.slice(0, 3).forEach((r, i) => {
      const pt = melhorPorVia.get(r.via);
      if (!pt) return;
      const [x, y] = pt.xy;
      const anel = svg("circle", { cx: x, cy: y, r: 6, class: "pulso-anel" });
      anel.style.animationDelay = 1.6 + i * 0.5 + "s";
      const esq = x > T.viewBox[2] * 0.62;
      tela.append(anel, svg("circle", { cx: x, cy: y, r: 3.2, class: "pulso" }),
        svg("text", { x: x + (esq ? -9 : 9), y, dy: ".35em", class: "pulso-rotulo", "text-anchor": esq ? "end" : "start",
          texto: `${curto(r.via)} · ${mil(r.vmd)}` }));
    });
    letraFixa(ciclo, tela);
    porId("hero-rotulo").textContent = `${nf0.format(T.resumo.radares)} radares da AMC · ${nf0.format(T.anual.reduce((a, b) => a + b.sinistros, 0))} sinistros de 2015 a 2024`;
    requestAnimationFrame(() => setTimeout(() => hero.classList.add("pronto"), 60));
  });

  // ----------------------------------------------------------- frase
  ciclo.parte("frase", () => {
    const top = T.ranking[0];
    const texto = `Num dia comum, ${mil(top.vmd)} veículos passam pela ${curto(top.via)} na altura do ${top.bairro}. ` +
      `É mais carro do que gente morando no Jangurussu, o bairro mais populoso da cidade.`;
    abertura(ciclo, hero, texto);
    const vias40 = [...melhorPorVia.values()].filter((r) => r.vmd >= 40000).length;
    porId("numeros").replaceChildren(...numeros([
      [nf0.format(T.resumo.radares), "radares com contagem de veículos, em " + nf0.format(T.resumo.pontos) + " pontos da cidade."],
      [nf0.format(T.resumo.vias), "avenidas e ruas medidas, de jul/2024 a jun/2025."],
      [nf0.format(vias40), "vias com mais de 40 mil veículos por dia no ponto mais movimentado."],
    ] as [string, string][]));
  });

  // ----------------------------------------------------------- 1. volume
  ciclo.parte("volume", () => {
    const tela = porId<SVGSVGElement>("mapa-volume");
    const fig = porId("mapa-volume-fig");
    const tip = dica(fig, porId("dica-volume"));
    baseMapa(tela);
    const gC = svg("g"), gF = svg("g", { class: "fluxos" }), gT = svg("g"), gR = svg("g", { class: "radares" }), gL = svg("g");
    const porVia = new Map<string, SVGPathElement[]>();
    const fluxoPorVia = new Map<string, SVGPathElement[]>();
    const guardar = (m: typeof porVia, via: string, p: SVGPathElement) => { const l = m.get(via); if (l) l.push(p); else m.set(via, [p]); };
    const linhas: [SVGPathElement, number][] = [];
    for (const c of T.corredores) {
      const linha = svg("path", { d: c.d, class: "corredor", stroke: corVolume(c.vmd), "stroke-width": larguraVolume(c.vmd), pathLength: 1 });
      linhas.push([linha, c.vmd]);
      // "carros andando": tracinhos que correm sobre a via; mais carro, tracinhos mais juntos e mais rápidos
      const f = Math.min(1, c.vmd / 70000);
      const fluxo = svg("path", { d: c.d, class: "fluxo", "stroke-width": Math.max(0.9, larguraVolume(c.vmd) * 0.5).toFixed(1), "stroke-dasharray": `${(1.6 + f * 1.4).toFixed(1)} ${(16 - f * 11).toFixed(1)}` });
      fluxo.style.animationDuration = (3.2 - f * 2).toFixed(2) + "s";
      fluxo.style.animationDelay = (-Math.random() * 3).toFixed(2) + "s";
      gF.append(fluxo);
      guardar(fluxoPorVia, c.via, fluxo);
      const toque = svg("path", { d: c.d, class: "corredor-toque" });
      const html = `<b>${c.via}</b><span class="num">${nf0.format(c.vmd)}</span><small>veículos por dia neste trecho</small>`;
      toque.addEventListener("pointermove", (ev) => { tip.mostrar(ev, html); linha.style.strokeWidth = String(larguraVolume(c.vmd) + 2); });
      toque.addEventListener("pointerleave", () => { tip.esconder(); linha.style.strokeWidth = ""; });
      toque.addEventListener("click", () => focar(c.via));
      gC.append(linha); gT.append(toque);
      guardar(porVia, c.via, linha);
    }
    const radarEl = T.radares.map((r) => {
      const c = svg("circle", { cx: r.xy[0], cy: r.xy[1], r: 1.8, class: "radar" });
      c.dataset.via = r.via;
      gR.append(c);
      return c;
    });
    tela.append(gC, gF, gR, gT, gL);

    // animação de entrada: as vias se desenham das mais carregadas para as menos, e aí o fluxo começa
    const ordem = [...linhas].sort((x, y) => y[1] - x[1]);
    function animarEntrada() {
      if (REDUZIR) { fig.classList.add("desenhado", "fluindo"); return; }
      ordem.forEach(([l], i) => {
        l.style.transition = `stroke-dashoffset 1100ms var(--curva-entrar) ${120 + i * 14}ms, opacity 180ms, stroke 180ms`;
        l.style.strokeDashoffset = "0";
      });
      const fim = 120 + ordem.length * 14 + 1100;
      setTimeout(() => {
        ordem.forEach(([l]) => { l.style.transition = ""; l.style.strokeDasharray = "none"; });
        fig.classList.add("desenhado");
        if (!pausado()) fig.classList.add("fluindo");
      }, fim);
    }
    if (!REDUZIR) ordem.forEach(([l]) => { l.style.strokeDasharray = "1"; l.style.strokeDashoffset = "1"; });
    animarAoVer(ciclo, fig, animarEntrada);

    // acessibilidade: nada se mexe sem um botão para parar
    const pausado = botaoPausa("pausar-fluxo", (p) => fig.classList.toggle("fluindo", !p && fig.classList.contains("desenhado")));

    // legenda
    porId("rampa-volume").replaceChildren(...amostras(RAMPA));
    porId("rampa-volume-rotulos").replaceChildren(el("span", { texto: "< 20 mil" }), el("span", { texto: "· 40 mil ·" }), el("span", { texto: "> 60 mil" }));
    porId("janela-txt").textContent = T.janela.map(mesAno).join(" a ");
    const MS = T.resumo.maior_sentido;
    if (MS) porId("maior-sentido").textContent = `Contando um sentido só, a mais carregada é a ${MS.via}, com ${nf0.format(MS.vmd)} veículos por dia.`;

    // ranking
    const lista = porId("ranking-volume");
    const maxV = T.ranking[0].vmd;
    const botoes = new Map<string, HTMLButtonElement>();
    T.ranking.forEach((r) => {
      const barra = el("i");
      const bt = el("button", { type: "button", "aria-pressed": "false" }, [
        el("span", { class: "nome", html: `${r.via}${r.bairro ? `<small>${r.bairro}</small>` : ""}` }),
        el("span", { class: "valor", texto: nf0.format(r.vmd) }),
        el("span", { class: "barra", "aria-hidden": "true" }, [barra]),
      ]);
      bt.addEventListener("click", () => focar(r.via));
      botoes.set(r.via, bt);
      lista.append(el("li", {}, [bt]));
      barra.dataset.w = (r.vmd / maxV) * 100 + "%";
    });
    animarAoVer(ciclo, lista, () => lista.querySelectorAll<HTMLElement>(".barra i").forEach((i, k) => setTimeout(() => (i.style.width = i.dataset.w ?? ""), REDUZIR ? 0 : k * 40)));

    let atual: string | null = null;
    const limpar = porId("limpar-volume");
    function focar(via: string | null) {
      atual = atual === via ? null : via;
      fig.classList.toggle("foco", !!atual);
      for (const [v, ls] of porVia) ls.forEach((l) => l.classList.toggle("ativo", v === atual));
      for (const [v, fs] of fluxoPorVia) fs.forEach((f) => f.classList.toggle("ativo", v === atual));
      radarEl.forEach((c) => c.classList.toggle("ativo", c.dataset.via === atual));
      for (const [v, bt] of botoes) bt.setAttribute("aria-pressed", String(v === atual));
      limpar.hidden = !atual;
      gL.replaceChildren();
      const p = atual ? melhorPorVia.get(atual) : undefined;
      if (atual && p) {
        const esq = p.xy[0] > T.viewBox[2] * 0.6;
        gL.append(svg("text", { x: p.xy[0] + (esq ? -10 : 10), y: p.xy[1] - 8, class: "rotulo-via", "text-anchor": esq ? "end" : "start",
          texto: `${curto(atual)} · ${nf0.format(p.vmd)}/dia` }));
      }
    }
    limpar.addEventListener("click", () => focar(atual));
  });


  // ----------------------------------------------------------- 2. lentidão (Mapbox, trânsito típico)
  ciclo.parte("lentidao", () => {
    const CORES = ["#b9bce0", "#f2c14e", "#ee8e53", "#e8631e", "#c2331b", "#86202a"];
    const CORTES = [1.15, 1.3, 1.5, 1.75, 2.0];
    const cor = (f: number) => CORES[CORTES.filter((c) => f >= c).length];
    const largura = (f: number) => Math.max(1.4, Math.min(6, 1.2 + (f - 1) * 4.2));
    const ROT: Record<Hora, string> = { manha: "7h30", almoco: "12h", tarde: "18h" };
    const trajeto = (p: Medida) => (p.de && p.para && p.de !== p.para ? `de ${p.de} para ${p.para}` : p.de ? `no ${p.de}` : p.para ? `chegando ao ${p.para}` : "");
    const tela = porId<SVGSVGElement>("mapa-lento"), fig = porId("mapa-lento-fig");
    const tip = dica(fig, porId("dica-lento"));
    baseMapa(tela);
    const gL = svg("g"), gC = svg("g"), gA = svg("g"), gT = svg("g"), gR = svg("g");
    tela.append(gL, gC, gA, gT, gR);
    let hora: Hora = "tarde", atual: number | null = null;
    const els = L.trechos.map((t) => {
      const linha = svg("path", { d: t.d, class: "lento", pathLength: 1 });
      const carro = svg("path", { d: t.d, class: "carro" });
      carro.style.animationDelay = (-Math.random() * 3).toFixed(2) + "s";
      const toque = svg("path", { d: t.d, class: "lento-toque" });
      toque.addEventListener("pointermove", (ev) => {
        const p = t.p[hora];
        if (!p) return;
        tip.mostrar(ev, `<b>${t.rua}</b><small>${trajeto(p)}</small>` +
          `<span class="num">${nf1.format(p.f)}×</span><small>o tempo da madrugada às ${ROT[hora]}<br>${nf1.format(p.min)} min contra ${nf1.format(p.minl)} min em ${nf1.format(t.km)} km · ${p.kmh} km/h (livre: ${p.kmhl} km/h)</small>`);
      });
      toque.addEventListener("pointerleave", () => tip.esconder());
      toque.addEventListener("click", () => focar(t.id));
      gL.append(linha); gC.append(carro); gT.append(toque);
      return { t, linha, carro };
    });
    porId("rampa-lento").replaceChildren(...amostras(CORES));

    function pintar() {
      for (const { t, linha, carro } of els) {
        const p = t.p[hora];
        const f = p ? p.f : 1;
        linha.setAttribute("stroke", p ? cor(f) : "transparent");
        linha.setAttribute("stroke-width", String(largura(f)));
        carro.setAttribute("stroke-width", Math.max(0.9, largura(f) * 0.45).toFixed(1));
        // quanto mais devagar o trânsito, mais devagar os "carros" andam
        carro.style.animationDuration = (p ? Math.max(1.2, Math.min(9, 90 / p.kmh)) : 3).toFixed(2) + "s";
        carro.style.visibility = p ? "visible" : "hidden";
      }
      // pulso nos 5 mais lentos
      const top = els.flatMap(({ t, linha }) => { const p = t.p[hora]; return p ? [{ t, linha, p }] : []; }).sort((a, b) => b.p.f - a.p.f);
      gA.replaceChildren();
      top.slice(0, 5).forEach(({ linha }, i) => {
        const m = meio(linha);
        const c = svg("circle", { cx: m.x, cy: m.y, r: 7, class: "alerta" });
        c.style.animationDelay = i * 0.35 + "s";
        gA.append(c);
      });
      // números
      const c = L.cidade[hora];
      porId("numeros-lento").replaceChildren(...numeros([
        [nf1.format(c.fator) + "×", `é quanto tempo a mais leva, em média, atravessar as avenidas às ${ROT[hora]} do que de madrugada.`],
        [nf0.format(c.kmh) + " km/h", `é a velocidade média nas avenidas às ${ROT[hora]}. De madrugada, ${nf0.format(c.kmh_livre)} km/h.`],
        [nf1.format(top[0].p.f) + "×", `no trecho mais lento: ${top[0].t.rua}, ${trajeto(top[0].p)}.`],
        [nf0.format(top.filter((e) => e.p.f >= 1.5).length), `trechos de ~2 km levam pelo menos 1,5 vez o tempo da madrugada às ${ROT[hora]}.`],
      ] as [string, string][]));
      // ranking
      const lista = porId("ranking-lento");
      lista.replaceChildren();
      const maxF = top[0].p.f;
      top.slice(0, 12).forEach(({ t, p }) => {
        const barra = el("i");
        const bt = el("button", { type: "button", "aria-pressed": String(t.id === atual) }, [
          el("span", { class: "nome", html: `${t.rua}<small>${p.de && p.para && p.de !== p.para ? p.de + " → " + p.para : trajeto(p)}</small>` }),
          el("span", { class: "fator", texto: nf1.format(p.f) + "×" }),
          el("span", { class: "barra", "aria-hidden": "true" }, [barra]),
        ]);
        bt.dataset.id = String(t.id);
        bt.addEventListener("click", () => focar(t.id));
        lista.append(el("li", {}, [bt]));
        depoisDeDesenhar(() => { barra.style.width = ((p.f - 1) / (maxF - 1)) * 100 + "%"; });
      });
    }
    function focar(id: number | null) {
      atual = atual === id ? null : id;
      fig.classList.toggle("foco", atual !== null);
      for (const { t, linha, carro } of els) { linha.classList.toggle("ativo", t.id === atual); carro.classList.toggle("ativo", t.id === atual); }
      porId("ranking-lento").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.id) === atual)));
      porId("limpar-lento").hidden = atual === null;
      gR.replaceChildren();
      const e = els.find((x) => x.t.id === atual);
      if (e) {
        const m = meio(e.linha);
        const esq = m.x > T.viewBox[2] * 0.6;
        gR.append(svg("text", { x: m.x + (esq ? -12 : 12), y: m.y - 10, class: "rotulo-via", "text-anchor": esq ? "end" : "start", texto: `${curto(e.t.rua)} · ${nf1.format(e.t.p[hora]?.f ?? 1)}×` }));
      }
    }
    porId("limpar-lento").addEventListener("click", () => focar(atual));

    // entrada: as vias se pintam das mais lentas para as mais livres
    const ordem = () => [...els].sort((a, b) => (b.t.p[hora]?.f || 0) - (a.t.p[hora]?.f || 0));
    if (!REDUZIR) els.forEach(({ linha }) => { linha.style.strokeDasharray = "1"; linha.style.strokeDashoffset = "1"; });
    pintar();
    animarAoVer(ciclo, fig, () => {
      if (REDUZIR) { fig.classList.add("fluindo"); return; }
      const o = ordem();
      o.forEach(({ linha }, i) => { linha.style.transition = `stroke-dashoffset 900ms var(--curva-entrar) ${100 + i * 8}ms, stroke 600ms, stroke-width 600ms, opacity 180ms`; linha.style.strokeDashoffset = "0"; });
      setTimeout(() => {
        o.forEach(({ linha }) => { linha.style.transition = ""; linha.style.strokeDasharray = "none"; });
        if (!pausado()) fig.classList.add("fluindo");
      }, 100 + o.length * 8 + 900);
    });
    const pausado = botaoPausa("pausar-lento", (p) => fig.classList.toggle("fluindo", !p));
    segmentado("ctl-hora", (v) => {
      hora = v as Hora;
      pintar();
      if (atual !== null) { const a = atual; atual = null; focar(a); }
    });
    const [d1, d2] = L.dias.map((d) => d.split("-").reverse().slice(0, 2).join("/"));
    porId("lent-nota").textContent = `Quanto tempo a mais a mesma viagem leva no horário escolhido, comparado com a madrugada, no trânsito típico de um dia útil (Mapbox, ${d1} e ${d2}). ${nf0.format(L.km)} km de avenidas, em pedaços de ~2 km. Os "carros" andam mais devagar onde o trânsito é mais lento.`;
  });

  // ----------------------------------------------------------- 2. sinistros
  ciclo.parte("sinistros", () => {
    const [a0, , a1] = T.anos_sinistros;
    document.querySelectorAll(".anos-sin").forEach((e) => (e.textContent = (e.textContent ?? "").includes(" e ") ? `${a0} e ${a1}` : `${a0} a ${a1}`));
    const R = T.resumo;
    const dias = T.anos_sinistros.length * 365;
    porId("numeros-sinistros").replaceChildren(...numeros([
      [nf0.format(R.sinistros_periodo), `sinistros registrados de ${a0} a ${a1}, uns ${nf0.format(R.sinistros_periodo / dias)} por dia (${nf0.format(R.sinistros_periodo - R.sinistros_no_mapa)} sem localização ficam fora do mapa).`],
      [nf0.format(R.mortos_periodo), `mortes no trânsito no mesmo período.`],
      [nf0.format(R.moto_pct) + "%", "dos sinistros tiveram pelo menos uma moto envolvida."],
      [nf0.format(Math.round((1 - RV.mortos_ano[2023] / RV.mortos_ano[2011]) * 100)) + "% menos",
        `mortes em 2023 do que em 2011, o pior ano recente (${RV.mortos_ano[2011]} → ${RV.mortos_ano[2023]}), segundo o relatório anual da AMC.`],
    ] as [string, string][]));

    const tela = porId<SVGSVGElement>("mapa-sinistros");
    const fig = tela.closest<HTMLElement>(".t-mapa")!;
    const tip = dica(fig, porId("dica-sinistros"));
    baseMapa(tela);
    const g = svg("g");
    const ordem = [...T.criticos].sort((x, y) => y.n - x.n);
    ordem.forEach((c, i) => {
      const bola = svg("circle", { cx: c.xy[0], cy: c.xy[1], r: 0.78 * Math.sqrt(c.n), class: "critico" + (c.mortos ? " morte" : "") });
      bola.style.transitionDelay = (REDUZIR ? 0 : 200 + i * 6) + "ms";
      const html = `<b>${c.local}</b><span class="num">${nf0.format(c.n)}</span><small>sinistros em 3 anos · ${nf0.format((c.moto / c.n) * 100)}% com moto${c.mortos ? ` · ${c.mortos} ${c.mortos > 1 ? "mortes" : "morte"}` : ""}</small>`;
      bola.addEventListener("pointermove", (ev) => { tip.mostrar(ev, html); bola.classList.add("ativo"); });
      bola.addEventListener("pointerleave", () => { tip.esconder(); bola.classList.remove("ativo"); });
      g.append(bola);
    });
    // os maiores atrás, para não esconder os pequenos
    tela.append(g);
    animarAoVer(ciclo, fig, () => fig.classList.add("visivel"));

    const lista = porId("ranking-sinistros");
    const maxN = T.sinistros_vias[0].n;
    T.sinistros_vias.slice(0, 10).forEach((v) => {
      const barra = el("i");
      barra.dataset.w = (v.n / maxN) * 100 + "%";
      lista.append(el("li", {}, [el("button", { type: "button", tabindex: "-1" }, [
        el("span", { class: "nome", html: `${v.via}${v.mortos ? `<small>${v.mortos} mortes</small>` : ""}` }),
        el("span", { class: "valor", texto: nf0.format(v.n) }),
        el("span", { class: "barra", "aria-hidden": "true" }, [barra]),
      ])]));
    });
    animarAoVer(ciclo, lista, () => lista.querySelectorAll<HTMLElement>(".barra i").forEach((i, k) => setTimeout(() => (i.style.width = i.dataset.w ?? ""), REDUZIR ? 0 : k * 40)));
  });

  // ----------------------------------------------------------- 3. quando
  ciclo.parte("quando", () => {
    const DIAS_LONGO = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
    const sem = T.calor.semanas;
    const m = T.calor.matriz.map((linha) => linha.map((v) => v / sem));
    const box = porId("calor"), fig = box.closest<HTMLElement>(".t-calor-fig")!;
    const pico = calor(box, {
      matriz: m, cores: LARANJA, atraso: 14, dica: dica(fig, porId("dica-calor")),
      dicaHtml: (v, d, h) => `<b>${DIAS_LONGO[d]}, ${h}h</b><span class="num">${nf1.format(v)}</span><small>sinistros por semana, em média</small>`,
    });
    fig.append(el("div", { class: "t-calor-leg" }, legendaCalor(LARANJA, "mais sinistros")));
    animarAoVer(ciclo, box, () => box.classList.add("visivel"));

    // fins de semana de madrugada x dias úteis
    const madrugadaFds = (m[5].slice(0, 5).reduce((a, b) => a + b) + m[6].slice(0, 5).reduce((a, b) => a + b)) / 10;
    const madrugadaUtil = m.slice(0, 5).reduce((a, l) => a + l.slice(0, 5).reduce((x, y) => x + y), 0) / 25;
    porId("quando-nota").textContent = `Cada quadradinho é a média de sinistros por semana naquele horário, de ${T.anos_sinistros[0]} a ${T.anos_sinistros[2]}. ` +
      `O pior horário é ${DIAS_LONGO[pico.d].toLowerCase()} às ${pico.h}h. Na madrugada do fim de semana há ${nf1.format(madrugadaFds / madrugadaUtil)} vezes mais registros que na dos dias úteis.`;
  });

  // ----------------------------------------------------------- 4. quem morre (relatório anual da AMC)
  ciclo.parte("vitimas", () => {
    const M = RV.mortos_ano;
    const anos = Object.keys(M).map(Number).sort((a, b) => a - b);
    const aberto = T.anual.filter((x) => x.ANO > anos[anos.length - 1]);   // anos que o relatório ainda não cobre
    const serie = [...anos.map((a) => ({ ano: a, v: M[a], oficial: true })), ...aberto.map((x) => ({ ano: x.ANO, v: x.mortos, oficial: false }))];
    const U = RV.usuario_2023;
    const total = Object.values(U).reduce((a, b) => a + b, 0);
    const moto = U.moto_condutor + U.moto_passageiro;
    const vulneraveis = moto + U.pedestre + U.ciclista;
    porId("vitimas-nota").textContent = `As mortes no trânsito caíram mais da metade desde 2011. Quem ainda morre está quase sempre fora de um carro: em 2023, ${nf0.format((vulneraveis / total) * 100)}% estavam numa moto, a pé ou de bicicleta. Os números desta seção vêm do relatório anual de segurança viária da AMC.`;

    // série: colunas que sobem juntas ao aparecer, com marcos numerados
    const tela = porId<SVGSVGElement>("serie");
    const W = Math.max(340, Math.min(760, tela.clientWidth || 760)), H = 250, P = { t: 34, r: 6, b: 24, l: 6 };
    const estreito = W < 520;
    tela.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const max = Math.max(...serie.map((x) => x.v));
    const bw = (W - P.l - P.r) / serie.length;
    const y = (v: number) => H - P.b - (v / max) * (H - P.t - P.b);
    const pico = serie.filter((x) => x.oficial && x.ano >= 2010).reduce((a, b) => (b.v > a.v ? b : a));
    const ultOf = serie.filter((x) => x.oficial).slice(-1)[0];
    const rotulados = new Set([serie[0].ano, pico.ano, 2019, ultOf.ano, ...aberto.map((x) => x.ANO)]);
    const g = svg("g", { class: "barras" });
    serie.forEach((x, i) => {
      const cx = P.l + bw * i + bw / 2;
      const cls = !x.oficial ? "bar aberto" : x.ano === ultOf.ano ? "bar ultimo" : x.ano === pico.ano ? "bar pico" : "bar";
      const r = svg("rect", { x: P.l + bw * i + bw * 0.14, y: y(x.v), width: bw * 0.72, height: H - P.b - y(x.v), rx: 2, class: cls });
      r.style.transitionDelay = (REDUZIR ? 0 : i * 18) + "ms";
      g.append(r);
      if (rotulados.has(x.ano)) tela.append(svg("text", { x: cx, y: y(x.v) - 6, "text-anchor": "middle", class: "val", texto: x.v }));
      // no celular, o ano em tracejado fica só na legenda, senão encosta no ano anterior
      if ((rotulados.has(x.ano) && (x.oficial || !estreito)) || (!estreito && x.ano % 4 === 2)) tela.append(svg("text", { x: cx, y: H - 7, "text-anchor": "middle", texto: estreito ? "’" + String(x.ano).slice(2) : x.ano }));
    });
    tela.prepend(g);
    RV.marcos.forEach((m, k) => {
      const i = serie.findIndex((x) => x.ano === m.ano);
      if (i < 0) return;
      const cx = P.l + bw * i + bw / 2;
      tela.append(svg("line", { x1: cx, x2: cx, y1: 18, y2: y(serie[i].v) - (rotulados.has(m.ano) ? 18 : 4), class: "marco-linha" }),
        svg("circle", { cx, cy: 9, r: 8, class: "marco" }), svg("text", { x: cx, y: 13, "text-anchor": "middle", class: "marco-n", texto: k + 1 }));
    });
    const fig = tela.closest<HTMLElement>(".v-serie-bloco")!;
    animarAoVer(ciclo, fig, () => fig.classList.add("visivel"));
    const [t0, t1] = [RV.taxa_100mil[2011], RV.taxa_100mil[2023]];
    porId("serie-nota").innerHTML = `De ${M[pico.ano]} mortes em ${pico.ano} para ${M[ultOf.ano]} em ${ultOf.ano}. Por 100 mil moradores, de ${nf1.format(t0)} para ${nf1.format(t1)}.` +
      `<ol class="v-marcos">${RV.marcos.map((m) => `<li><b>${m.ano}</b> ${m.texto}</li>`).join("")}</ol>` +
      (aberto.length ? `<span class="v-aberto"><i></i>${aberto.map((x) => x.ANO).join(", ")}: dado aberto da AMC; o relatório deste ano ainda não saiu.</span>` : "");

    // pictograma: uma figura por pessoa
    const GRUPOS = [
      { n: moto, rot: "numa moto", cor: "var(--perda)" },
      { n: U.pedestre, rot: "a pé", cor: "var(--tinta)" },
      { n: U.ciclista, rot: "de bicicleta", cor: "var(--cobalto)" },
      { n: U.carro_condutor + U.carro_passageiro, rot: "num carro", cor: "var(--neutro)" },
    ];
    const picto = porId("picto-transito");
    picto.setAttribute("aria-label", GRUPOS.map((x) => `${x.n} ${x.rot}`).join(", "));
    let n = 0;
    for (const gr of GRUPOS) for (let i = 0; i < gr.n; i++, n++) {
      const f = pessoa();
      f.style.fill = gr.cor;
      f.style.transitionDelay = (REDUZIR ? 0 : n * 7) + "ms";
      picto.append(f);
    }
    porId("picto-transito-leg").replaceChildren(...GRUPOS.filter((x) => x.n).map((x) =>
      el("span", { html: `<i style="background:${x.cor}"></i><b>${x.n}</b> ${x.rot} <small>${nf0.format((x.n / total) * 100)}%</small>` })));
    animarAoVer(ciclo, picto, () => picto.classList.add("visivel"));

    // idade: quem morre x quem se fere
    const I = RV.idade_2023;
    const maxI = Math.max(...I.mortos, ...I.feridos);
    const box = porId("idade-transito");
    box.append(el("div", { class: "v-idade-leg" }, [el("span", { html: '<i class="m"></i>mortos' }), el("span", { html: '<i class="f"></i>feridos' })]));
    I.faixas.forEach((fx, k) => {
      const im = el("i", { class: "m" }), iff = el("i", { class: "f" });
      box.append(el("div", { class: "v-idade-linha" + (k === I.faixas.length - 1 ? " destaque" : "") }, [
        el("span", { class: "rot", texto: fx + " anos" }),
        el("span", { class: "pares" }, [
          el("span", { class: "par" }, [el("span", { class: "trilho" }, [im]), el("b", { texto: nf0.format(I.mortos[k]) + "%" })]),
          el("span", { class: "par" }, [el("span", { class: "trilho" }, [iff]), el("b", { texto: nf0.format(I.feridos[k]) + "%" })]),
        ]),
      ]));
      animarAoVer(ciclo, box, () => { im.style.width = (I.mortos[k] / maxI) * 100 + "%"; iff.style.width = (I.feridos[k] / maxI) * 100 + "%"; });
    });
    const H2 = RV.homens_pct_2023;
    const k60 = I.faixas.length - 1;
    porId("idade-nota").textContent = `Quem tem 60 anos ou mais é ${nf0.format(I.feridos[k60])}% dos feridos e ${nf0.format(I.mortos[k60])}% dos mortos: o idoso se fere menos, mas sobrevive menos. ${nf1.format(H2.mortos)}% dos mortos eram homens. Nos sinistros, ${nf0.format(T.resumo.moto_pct)}% têm uma moto envolvida; entre os mortos, ${nf0.format((moto / total) * 100)}% estavam numa moto.`;

    // comparação: barras simples, sem animação
    const lista = porId("mundo");
    const maxC = Math.max(...RV.comparacao.map((c) => c[1]));
    for (const [lugar, v, tipo] of RV.comparacao) {
      const barra = el("i");
      barra.style.width = (v / maxC) * 100 + "%";
      lista.append(el("li", { class: lugar === "Fortaleza" ? "fortaleza" : "" }, [
        el("span", { class: "lugar", html: `${lugar}<small>${tipo}</small>` }),
        el("span", { class: "trilho" }, [barra]),
        el("b", { texto: nf1.format(v) }),
      ]));
    }
    const taxaDe = (lugar: string) => RV.comparacao.find((c) => c[0] === lugar)?.[1] ?? 0;
    const fz = taxaDe("Fortaleza");
    const br = taxaDe("Brasil");
    porId("mundo-nota").textContent = `Mortes no trânsito por 100 mil habitantes por ano. Fortaleza (${nf1.format(fz)}) está perto de Bogotá e de São Paulo, e bem abaixo do Brasil (${nf1.format(br)}), mas ainda longe de Londres ou da Suécia. As fontes e os anos variam de lugar para lugar, então vale como ordem de grandeza.`;
  });
});
