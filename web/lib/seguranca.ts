import seguranca from "@/data/seguranca.json";
import { iniciar } from "./ciclo";
import { css, el, movimentoReduzido, numeros, porId, rampa, segmentado, svg } from "./dom";
import { nf0, nf1, nf2 } from "./formato";
import { abertura, amostras, animarAoVer, calor, depoisDeDesenhar, dica, legendaCalor, letraFixa, pessoa } from "./graficos";

/* A violência em Fortaleza, por área integrada de segurança (AIS). Dados: scripts/16_seguranca.py. */
type Ind = "cvli" | "cvp";
type Fator = "renda" | "idh" | "saneamento" | "negros";
type PorAno = Record<number, number>;
type Contagem = Record<string, number>;
type Area = Omit<(typeof seguranca)["areas"][number], Ind> & Record<Ind, PorAno>;
interface Parcial { atual: number; anterior: number; ais: Record<string, { atual: number; anterior: number }> }

const S = seguranca as unknown as Omit<typeof seguranca, "areas" | "cidade" | "corrente" | "perfil" | "mulheres" | "raca"> & {
  areas: Area[];
  cidade: { pop: number; cvli_taxa: number; cvp_taxa: number; serie: Record<Ind, PorAno> };
  corrente: { ano: number; ate: string; cvli: Parcial; cvp: Parcial; furto?: number };
  perfil: Omit<(typeof seguranca)["perfil"], "genero" | "meio" | "idade" | "escolaridade" | "natureza">
    & Record<"genero" | "meio" | "idade" | "escolaridade" | "natureza", Contagem>;
  mulheres: Omit<(typeof seguranca)["mulheres"], "por_ano"> & { por_ano: Record<string, { mortas: number; feminicidio: number }> };
  raca: Omit<(typeof seguranca)["raca"], "serie"> & { serie: Record<string, { parcial: boolean; ignorada_pct: number }> };
};
const A = S.areas, C = S.cidade;
const pct = (a: number, b: number) => Math.round((a / b) * 100);

export const iniciarSeguranca = (): (() => void) => iniciar((ciclo) => {
  const REDUZIR = movimentoReduzido();
  const hero = document.querySelector<HTMLElement>(".s-hero")!;
  const VINHO = rampa("v"); // violência é sempre vinho, e mais escuro é sempre mais violento
  const IND: Record<Ind, { nome: string; taxa: "cvli_taxa" | "cvp_taxa"; rampa: string[]; unid: string; media: number; fmt: Intl.NumberFormat }> = {
    cvli: { nome: "mortes violentas", taxa: "cvli_taxa", rampa: VINHO, unid: "mortes por 100 mil", media: C.cvli_taxa, fmt: nf1 },
    cvp: { nome: "roubos", taxa: "cvp_taxa", rampa: VINHO, unid: "roubos por 100 mil", media: C.cvp_taxa, fmt: nf0 },
  };
  function escala(ind: Ind) {
    const vals = A.map((a) => a[IND[ind].taxa]);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    return { lo, hi, cor: (v: number) => IND[ind].rampa[Math.min(5, Math.floor(((v - lo) / (hi - lo || 1)) * 6))] };
  }
  const nomeArea = (a: Area) => `AIS ${a.num}`;
  const resumoBairros = (a: Area, n = 3) => a.bairros.slice(0, n).join(", ") + (a.bairros.length > n ? ` e mais ${a.bairros.length - n}` : "");

  // ----------------------------------------------------------- abertura
  ciclo.parte("abertura", () => {
    const tela = porId<SVGSVGElement>("hero-mapa");
    tela.setAttribute("viewBox", S.viewBox.join(" "));
    const e = escala("cvli"), escura = (a: Area) => VINHO.indexOf(e.cor(a.cvli_taxa)) >= 3;
    const ordem = [...A].sort((x, y) => x.cvli_taxa - y.cvli_taxa);
    ordem.forEach((a, i) => {
      const p = svg("path", { d: a.d, class: "area", fill: e.cor(a.cvli_taxa) });
      p.style.transitionDelay = (REDUZIR ? 0 : 250 + i * 110) + "ms";
      tela.append(p);
    });
    const gb = svg("g");
    for (const b of S.bairros) gb.append(svg("path", { d: b.d, class: "bairro-h" }));
    tela.append(gb);
    for (const a of A) tela.append(svg("text", { x: a.centro[0], y: a.centro[1], dy: ".35em", class: escura(a) ? "num-area claro" : "num-area", texto: a.num }));
    porId("hero-rampa").replaceChildren(...amostras(VINHO));
    letraFixa(ciclo, tela);
    porId("hero-rotulo").textContent = `Dados oficiais da SSPDS · ${nf0.format(S.n_cvli)} mortes violentas e ${nf0.format(S.n_cvp)} roubos de ${S.anos_media[0]} a ${S.anos_media[2]}`;
    requestAnimationFrame(() => setTimeout(() => hero.classList.add("pronto"), 60));
  });

  // ----------------------------------------------------------- frase
  ciclo.parte("frase", () => {
    const serie = C.serie.cvli;
    const anos = Object.keys(serie).map(Number);
    const ult = Math.max(...anos);
    const pior = anos.reduce((m, y) => (serie[y] > serie[m] ? y : m), anos[0]);
    const maisAlta = A[0], maisBaixa = A[A.length - 1];
    const razao = maisAlta.cvli_taxa / maisBaixa.cvli_taxa;
    const texto = `Em ${ult}, Fortaleza teve ${nf0.format(serie[ult])} mortes violentas, ${pct(serie[pior] - serie[ult], serie[pior])}% menos que em ${pior}, o pior ano da série. ` +
      `Nos três últimos anos o número ficou parecido: ${anos.slice(-3).map((y) => nf0.format(serie[y])).join(", ")}. ` +
      `E a violência não pesa igual: na área mais atingida, a taxa é ${nf1.format(razao)} vezes a da menos atingida.`;
    abertura(ciclo, hero, texto);
    const P = S.perfil;
    const totG = Object.values(P.genero).reduce((a, b) => a + b, 0);
    const totM = Object.values(P.meio).reduce((a, b) => a + b, 0);
    porId("numeros").replaceChildren(...numeros([
      [nf1.format(C.cvli_taxa), `mortes violentas por 100 mil moradores ao ano, média de ${S.anos_media[0]} a ${S.anos_media[2]}.`],
      [pct(P.genero.Masculino || 0, totG) + "%", "das vítimas eram homens. A metade tinha até " + nf0.format(P.idade_mediana) + " anos."],
      [pct(P.meio["Arma de fogo"] || 0, totM) + "%", "das mortes foram com arma de fogo."],
    ] as [string, string][]));
  });

  // ----------------------------------------------------------- 1. onde
  ciclo.parte("onde", () => {
    const tela = porId<SVGSVGElement>("mapa-onde"), fig = porId("mapa-onde-fig");
    const tip = dica(fig, porId("dica-onde"));
    tela.setAttribute("viewBox", S.viewBox.join(" "));
    const areas = new Map<string, SVGPathElement>();
    const gA = svg("g"), gB = svg("g"), gR = svg("g");
    for (const a of A) {
      const p = svg("path", { d: a.d, class: "area" });
      p.addEventListener("pointermove", (ev) => tip.mostrar(ev, ficha(a)));
      p.addEventListener("pointerleave", () => tip.esconder());
      p.addEventListener("click", () => focar(a.ais));
      gA.append(p);
      areas.set(a.ais, p);
    }
    for (const b of S.bairros) gB.append(svg("path", { d: b.d, class: "bairro-l" }));
    tela.append(gA, gB, gR);
    letraFixa(ciclo, tela);

    let ind: Ind = "cvli", atual: string | null = null;
    const lista = porId("ranking-onde");
    const botoes = new Map<string, HTMLButtonElement>();

    function ficha(a: Area) {
      const I = IND[ind], serie = a[ind];
      const v25 = serie[2025] ?? 0;
      return `<b>${nomeArea(a)}</b><small>${resumoBairros(a, 4)}</small><span class="num">${I.fmt.format(a[I.taxa])}</span>` +
        `<small>${I.unid} ao ano · cidade: ${I.fmt.format(I.media)}<br>${nf0.format(v25)} ${I.nome} em 2025 · ${nf0.format(a.pop)} moradores</small>`;
    }

    function desenhar() {
      const I = IND[ind], e = escala(ind);
      for (const a of A) areas.get(a.ais)?.setAttribute("fill", e.cor(a[I.taxa]));
      gR.replaceChildren();
      for (const a of A) {
        const escuro = Math.floor(((a[I.taxa] - e.lo) / (e.hi - e.lo || 1)) * 6) >= 3;
        gR.append(svg("text", { x: a.centro[0], y: a.centro[1], class: "rot-area", fill: escuro ? "#fff" : css("--tinta"), stroke: escuro ? "rgba(0,0,0,.15)" : "rgba(255,255,255,.6)" },
          [svg("tspan", { x: a.centro[0], dy: 0, texto: I.fmt.format(a[I.taxa]) }), svg("tspan", { x: a.centro[0], dy: "1.35em", class: "n", texto: nomeArea(a) })]));
      }
      porId("rampa-onde").replaceChildren(...amostras(I.rampa));
      porId("rampa-onde-rotulos").replaceChildren(el("span", { texto: I.fmt.format(e.lo) }), el("span", { texto: "→" }), el("span", { texto: I.fmt.format(e.hi) }));
      porId("leg-onde-titulo").textContent = I.unid;
      // ranking
      const ord = [...A].sort((x, y) => y[I.taxa] - x[I.taxa]);
      const max = ord[0][I.taxa];
      lista.replaceChildren();
      botoes.clear();
      ord.forEach((a) => {
        const barra = el("i");
        const bt = el("button", { type: "button", "aria-pressed": String(a.ais === atual) }, [
          el("span", { class: "nome", html: `${nomeArea(a)}<small>${resumoBairros(a)}</small>` }),
          el("span", { class: "valor", texto: I.fmt.format(a[I.taxa]) }),
          el("span", { class: "barra", "aria-hidden": "true" }, [barra, el("span", { class: "media", style: `left:${(I.media / max) * 100}%` })]),
        ]);
        bt.addEventListener("click", () => focar(a.ais));
        botoes.set(a.ais, bt);
        lista.append(el("li", {}, [bt]));
        depoisDeDesenhar(() => { barra.style.width = (a[I.taxa] / max) * 100 + "%"; });
      });
      porId("ranking-onde-nota").textContent = `A linha fina em cada barra é a média da cidade: ${I.fmt.format(I.media)} ${I.unid}.`;
      porId("onde-nota").textContent = ind === "cvli"
        ? `Mortes violentas por 100 mil moradores por ano, média de ${S.anos_media[0]} a ${S.anos_media[2]}. Passe o mouse numa área ou escolha na lista.`
        : `Roubos registrados por 100 mil moradores por ano, média de ${S.anos_media[0]} a ${S.anos_media[2]}. O roubo pesa onde há comércio e movimento, não só onde se mora.`;
    }
    function focar(ais: string | null) {
      atual = atual === ais ? null : ais;
      fig.classList.toggle("foco", !!atual);
      for (const [k, p] of areas) p.classList.toggle("ativo", k === atual);
      for (const [k, b] of botoes) b.setAttribute("aria-pressed", String(k === atual));
      porId("limpar-onde").hidden = !atual;
    }
    porId("limpar-onde").addEventListener("click", () => focar(atual));
    segmentado("ctl-indicador", (v) => { ind = v as Ind; desenhar(); });
    desenhar();
  });

  // ----------------------------------------------------------- 2. tendência
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const AG = S.corrente; // o ano em andamento
  const ateMes = MESES[+AG.ate.slice(5, 7) - 1];
  ciclo.parte("agora", () => {
    const box = porId("agora");
    box.hidden = false;
    const v = (a: number, b: number) => Math.round(((a - b) / b) * 100);
    const item = (rot: string, atual: number, ant: number) => {
      const p = v(atual, ant);
      return el("div", { class: "n" }, [
        el("b", { texto: nf0.format(atual) }),
        el("span", { class: "var " + (p <= 0 ? "queda" : "alta"), texto: `${p > 0 ? "+" : "−"}${Math.abs(p)}% ` }),
        el("small", { texto: `${rot}; eram ${nf0.format(ant)} no mesmo período de ${AG.ano - 1}` }),
      ]);
    };
    const n = [
      el("div", {}, [el("h3", { texto: `${AG.ano} até agora` }),
        el("p", { texto: `De janeiro a ${ateMes} de ${AG.ano}, pelos dados mais recentes da SSPDS, ainda preliminares (a secretaria revisa os meses depois). Comparar com o mesmo período do ano anterior evita confundir o ano incompleto com uma queda.` })]),
      item("mortes violentas", AG.cvli.atual, AG.cvli.anterior),
      item("roubos", AG.cvp.atual, AG.cvp.anterior),
    ];
    if (AG.furto) n.push(el("div", { class: "n" }, [el("b", { texto: nf0.format(AG.furto) }), el("small", { texto: `furtos registrados no mesmo período (a SSPDS só publica furtos detalhados de ${AG.ano}, então não há comparação)` })]));
    box.replaceChildren(...n);
  });

  ciclo.parte("tendencia", () => {
    // série da cidade
    const serie = C.serie.cvli;
    const anos = Object.keys(serie).map(Number);
    const tela = porId<SVGSVGElement>("serie-cidade");
    const W = Math.max(360, Math.min(760, tela.clientWidth || 760)), H = 230, P = { t: 24, b: 24, l: 4, r: 4 };
    tela.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const max = Math.max(...anos.map((y) => serie[y]));
    const pior = anos.reduce((m, y) => (serie[y] > serie[m] ? y : m), anos[0]);
    const bw = (W - P.l - P.r) / anos.length;
    const curto = W < 520;
    anos.forEach((y, i) => {
      const h = (serie[y] / max) * (H - P.t - P.b);
      const x = P.l + i * bw;
      const cls = y === pior ? "bar destaque" : i === anos.length - 1 ? "bar ultimo" : "bar";
      tela.append(svg("rect", { x: x + bw * 0.12, y: H - P.b - h, width: bw * 0.76, height: h, rx: 2, class: cls }));
      if (!curto || y === pior || i === 0 || i === anos.length - 1 || y === 2020)
        tela.append(svg("text", { x: x + bw / 2, y: H - P.b - h - 6, "text-anchor": "middle", class: "val", texto: nf0.format(serie[y]) }));
      if (!curto || i % 2 === 0) tela.append(svg("text", { x: x + bw / 2, y: H - 6, "text-anchor": "middle", texto: curto ? "’" + String(y).slice(2) : y }));
    });
    const ult = anos[anos.length - 1];
    porId("serie-cidade-nota").textContent = `Mortes violentas por ano. O pior ano foi ${pior}, com ${nf0.format(serie[pior])}. O salto de 2020 coincide com o motim de policiais militares de fevereiro daquele ano. Em ${ult}, foram ${nf0.format(serie[ult])}.`;

    // pequenos múltiplos por área, 2019–2025
    const box = porId("multiplos");
    const ANOS = [2019, 2020, 2021, 2022, 2023, 2024, 2025];
    const maxG = Math.max(...A.flatMap((a) => ANOS.map((y) => a.cvli[y] || 0)));
    let quedas = 0;
    for (const a of A) {
      const v = ANOS.map((y) => a.cvli[y] || 0);
      const base = a.cvli[2022] || 0, fim = a.cvli[2025] || 0;
      const varp = fim - base;   // diferença absoluta: com números pequenos, a porcentagem engana
      if (varp < 0) quedas++;
      const cor = varp <= 0 ? css("--cobalto") : css("--v5");
      const w = 200, h = 70;
      const x = (i: number) => 4 + (i * (w - 8)) / (ANOS.length - 1);
      const y = (val: number) => h - 12 - (val / maxG) * (h - 22);
      const d = v.map((val, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(val).toFixed(1)}`).join("");
      const g = svg("svg", { viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": `${nomeArea(a)}: de ${base} mortes em 2022 para ${fim} em 2025` }, [
        svg("path", { d: d + `L${x(ANOS.length - 1)} ${h - 12}L${x(0)} ${h - 12}Z`, class: "area-s", fill: cor }),
        svg("path", { d, class: "linha", stroke: cor, pathLength: 1 }),
        svg("circle", { cx: x(3), cy: y(v[3]), r: 2.5, fill: cor }),
        svg("circle", { cx: x(6), cy: y(v[6]), r: 3.5, fill: cor }),
        svg("text", { x: 2, y: h - 1, texto: "2019" }), svg("text", { x: w - 2, y: h - 1, "text-anchor": "end", texto: "2025" }),
        svg("text", { x: x(6), y: y(v[6]) - 7, "text-anchor": "end", texto: fim }),
      ]);
      box.append(el("div", { class: "s-mult" }, [
        el("h4", { texto: a.regiao }),
        el("p", { class: "bairros", texto: `${nomeArea(a)} · ${a.bairros.length} bairros` }),
        el("p", { class: "var " + (varp <= 0 ? "queda" : "alta"), html: `${varp > 0 ? "+" : varp < 0 ? "−" : ""}${Math.abs(varp)}<small>${Math.abs(varp) === 1 ? "morte" : "mortes"}</small><span class="de-para">${base} em 2022 → ${fim} em 2025</span>` }),
        g,
        AG.cvli.ais[a.ais] ? el("p", { class: "agora", texto: `jan–${ateMes.slice(0, 3)} ${AG.ano}: ${AG.cvli.ais[a.ais].atual} (${AG.cvli.ais[a.ais].anterior} em ${AG.ano - 1})` }) : null,
      ]));
    }
    letraFixa(ciclo, ...box.querySelectorAll("svg"));
    animarAoVer(ciclo, box, () => box.classList.add("visivel"));
    porId("tend-nota").textContent = `Cada cartão mostra as mortes violentas por ano numa área, de 2019 a 2025, e quantas mortes a mais ou a menos houve em 2025 do que em 2022. ${quedas} das 10 áreas terminaram 2025 abaixo de 2022. Em azul, queda; em vinho, alta.`;
  });

  // ----------------------------------------------------------- 3. horário
  ciclo.parte("horas", () => {
    const box = porId("calor"), tip = dica(box.closest(".t-calor-fig")!, porId("dica-calor"));
    const soma = (l: number[]) => l.reduce((a, b) => a + b, 0);
    function desenhar(ind: Ind) {
      const m = S[`calor_${ind}`], cores = IND[ind].rampa, periodo = `de ${S.anos_media[0]} a ${S.anos_media[2]}`;
      const pico = calor(box, {
        matriz: m, cores, atraso: 12, dica: tip,
        dicaHtml: (v, d, h) => `<b>${S.dias[d]}, ${h}h</b><span class="num">${nf0.format(v)}</span><small>${IND[ind].nome} ${periodo}</small>`,
      });
      porId("calor-leg").replaceChildren(...legendaCalor(cores, ind === "cvli" ? "mais mortes" : "mais roubos"));
      const total = soma(m.map(soma)), noite = soma(m.map((l) => soma(l.slice(18)))), fds = soma(m[5]) + soma(m[6]);
      const quando = `${S.dias[pico.d].toLowerCase()} às ${pico.h}h`;
      porId("horas-nota").textContent = ind === "cvli"
        ? `Mortes violentas ${periodo} por hora e dia da semana. ${pct(noite, total)}% aconteceram entre 18h e meia-noite, e ${pct(fds, total)}% no sábado ou no domingo. O horário com mais casos foi ${quando}.`
        : `Roubos ${periodo} por hora e dia da semana. O roubo acompanha o movimento da cidade: pesa no fim da tarde e no começo da noite dos dias úteis. O horário com mais registros foi ${quando}.`;
      depoisDeDesenhar(() => box.classList.add("visivel"));
    }
    let desenhado = false;
    segmentado("ctl-calor", (v) => { desenhado = true; box.classList.remove("visivel"); desenhar(v as Ind); });
    animarAoVer(ciclo, box, () => { if (!desenhado) desenhar("cvli"); });
  });

  // ----------------------------------------------------------- 4. vítimas
  ciclo.parte("vitimas", () => {
    const P = S.perfil;
    const totG = Object.values(P.genero).reduce((a, b) => a + b, 0);
    const homens = Math.round(((P.genero.Masculino || 0) / totG) * 100);
    const picto = porId("picto");
    picto.setAttribute("aria-label", `De cada 100 vítimas, ${homens} eram homens e ${100 - homens} mulheres`);
    for (let i = 0; i < 100; i++) {
      const cls = i < homens ? "h" : "m";
      const p = pessoa(cls);
      p.style.transitionDelay = (REDUZIR ? 0 : i * 12) + "ms";
      picto.append(p);
    }
    porId("picto-leg").innerHTML = `<span><i style="background:var(--noite)"></i>${homens} homens</span><span><i style="background:var(--v4)"></i>${100 - homens} mulheres</span><span>de cada 100 vítimas</span>`;
    animarAoVer(ciclo, picto, () => picto.classList.add("visivel"));

    function barras(alvo: string, dados: Record<string, number>, cinza: string[] = []) {
      const tot = Object.values(dados).reduce((a, b) => a + b, 0);
      const max = Math.max(...Object.values(dados));
      const box = porId(alvo);
      for (const [k, v] of Object.entries(dados)) {
        const i = el("i");
        box.append(el("div", { class: "s-barra" + (cinza.includes(k) ? " cinza" : "") }, [
          el("span", { class: "rot", texto: k }), el("span", { class: "trilho" }, [i]), el("span", { class: "pct", texto: pct(v, tot) + "%" }),
        ]));
        animarAoVer(ciclo, box, () => (i.style.width = (v / max) * 100 + "%"));
      }
    }
    barras("b-idade", P.idade, ["não informada"]);
    const meio = { "Arma de fogo": P.meio["Arma de fogo"] || 0, "Arma branca": P.meio["Arma branca"] || 0, "Outros meios": P.meio["Outros meios"] || 0 };
    barras("b-meio", meio, ["Outros meios"]);
    barras("b-escola", P.escolaridade, ["Não informada"]);
    const NAT: Record<string, string> = { "Homicidio doloso": "Homicídio", "Feminicídio": "Feminicídio", "Roubo seguido de morte (latrocinio)": "Latrocínio", "Lesao corporal seguida de morte": "Lesão seguida de morte" };
    barras("b-natureza", Object.fromEntries(Object.entries(P.natureza).map(([k, v]) => [NAT[k] || k, v])));
    const jovens = (P.idade["18 a 24"] || 0) + (P.idade["25 a 29"] || 0);
    const totI = Object.values(P.idade).reduce((a, b) => a + b, 0);
    porId("vit-nota").textContent = `Vítimas de mortes violentas em Fortaleza de ${S.anos_media[0]} a ${S.anos_media[2]}. ${pct(jovens, totI)}% tinham de 18 a 29 anos, e ${pct(P.escolaridade["Até o fundamental"], Object.values(P.escolaridade).reduce((a, b) => a + b, 0))}% estudaram no máximo até o ensino fundamental. Na planilha da SSPDS, a raça não foi informada em ${P.raca_nao_informada_pct}% dos casos; por isso a cor da pele, logo abaixo, vem do SIM, do Ministério da Saúde.`;
    mulheres();
    raca();
  });

  function mulheres() {
    const M = S.mulheres;
    const box = porId("mulheres");
    box.hidden = false;
    const anos = Object.keys(M.por_ano);
    const pctFem = Math.round((M.feminicidio / M.mortas) * 100);
    porId("mulheres-lede").textContent = `De ${anos[0]} a ${anos[anos.length - 1]}, ${nf0.format(M.mortas)} mulheres foram vítimas de mortes violentas em Fortaleza, ${pct(M.mortas, S.n_cvli)}% do total. A polícia registrou ${nf0.format(M.feminicidio)} delas como feminicídio (${pctFem}%); as outras entraram como homicídio, ${nf0.format(M.arma_fogo)} delas mortas a tiro.`;
    porId("mulheres-anos").replaceChildren(...anos.map((a) => {
      const x = M.por_ano[a];
      const iF = el("i", { class: "fem" }), iO = el("i", { class: "outro" });
      iF.style.width = (x.feminicidio / x.mortas) * 100 + "%"; iO.style.width = 100 - (x.feminicidio / x.mortas) * 100 + "%";
      return el("div", { class: "s-mulheres-ano" }, [
        el("span", { class: "a", texto: a }),
        el("span", { class: "t" }, [iF, iO]),
        el("span", { class: "n", html: `<b>${x.mortas}</b> mortas · ${x.feminicidio} feminicídios` }),
      ]);
    }));
    porId("mulheres-nota").textContent = `Por que tão poucos feminicídios? A lei só usa esse nome quando o crime tem motivação de gênero ou acontece em violência doméstica, e a imprensa cearense aponta falhas nesse registro. No Ceará todo, de ${nf0.format(M.ceara_mortas)} mulheres mortas no período, ${nf0.format(M.ceara_feminicidio)} (${Math.round((M.ceara_feminicidio / M.ceara_mortas) * 100)}%) foram registradas como feminicídio. Fonte: SSPDS, dados detalhados de CVLI.`;
  }

  function raca() {
    const R = S.raca;
    porId("raca").hidden = false;
    const [a0, , a2] = R.anos;
    const vezes = R.taxa_negros / R.taxa_nao_negros;
    porId("raca-lede").textContent = `De ${a0} a ${a2}, ${nf1.format(R.vitimas_negras_pct)}% das ${nf0.format(R.n)} vítimas de homicídio em Fortaleza eram negras. Os negros são ${nf1.format(R.pop_negra_pct)}% de quem mora na cidade.`;
    porId("raca-num").replaceChildren(...numeros([
      [nf1.format(R.taxa_negros), "homicídios por 100 mil negros ao ano"],
      [nf1.format(R.taxa_nao_negros), "homicídios por 100 mil não negros ao ano"],
    ] as [string, string][]));
    const ign = Object.values(R.serie).filter((x) => !x.parcial).map((x) => x.ignorada_pct);
    porId("raca-nota").textContent = `No Ceará todo, as vítimas negras são ${nf1.format(R.ceara_vitimas_negras_pct)}%. A conta da taxa dá ${nf0.format(vezes)} vezes, mas leia com cuidado: no SIM, quem preenche a declaração de óbito costuma atribuir a cor (no Ceará, quase sempre "parda"), enquanto no Censo cada pessoa declara a sua. Isso exagera a diferença. O certo é dizer que o risco é muitas vezes maior para negros. A cor fica sem registro em menos de ${nf1.format(Math.max(...ign) + 0.1)}% dos casos. Fontes: SIM/DATASUS, mortes por agressão ocorridas em Fortaleza (2025 ainda é preliminar: entram também as mortes por arma de fogo que esperam laudo para ter a intenção definida; somadas, dão quase o mesmo total da SSPDS); IBGE, Censo 2022.`;
    function barra(alvo: string, titulo: string, sub: string, neg: number) {
      const iN = el("i", { class: "neg", texto: nf1.format(neg) + "%" }), iB = el("i", { class: "nn", texto: nf1.format(100 - neg) + "%" });
      porId(alvo).replaceChildren(el("div", { class: "rot" }, [el("b", { texto: titulo }), el("span", { texto: sub })]), el("div", { class: "trilho" }, [iN, iB]));
      animarAoVer(ciclo, porId(alvo), () => { iN.style.width = neg + "%"; iB.style.width = 100 - neg + "%"; });
    }
    barra("raca-vitimas", "Vítimas de homicídio", `SIM, ${a0} a ${a2}`, R.vitimas_negras_pct);
    barra("raca-pop", "População de Fortaleza", "Censo 2022", R.pop_negra_pct);
  }

  // ----------------------------------------------------------- 5. contexto (linguagem simples)
  ciclo.parte("contexto", () => {
    const F: Record<Fator, { nome: string; menor: string; maior: string; fmt(v: number): string; ajuda: string }> = {
      renda: { nome: "renda", menor: "menor renda", maior: "maior renda", fmt: (v) => "R$ " + nf0.format(v) + "/mês",
               ajuda: "renda média de quem sustenta a casa (Censo 2022)" },
      idh: { nome: "desenvolvimento", menor: "menor desenvolvimento (IDH)", maior: "maior desenvolvimento (IDH)", fmt: (v) => "IDH " + nf2.format(v),
             ajuda: "IDH junta renda, escolaridade e expectativa de vida; vai de 0 a 1 (Prefeitura, 2010)" },
      saneamento: { nome: "esgoto", menor: "menos casas com esgoto", maior: "mais casas com esgoto", fmt: (v) => nf0.format(v) + "% com esgoto",
                    ajuda: "parte das casas ligadas à rede de esgoto (Censo 2022)" },
      negros: { nome: "moradores negros", menor: "menos moradores negros", maior: "mais moradores negros", fmt: (v) => nf0.format(v) + "% negros",
                ajuda: "parte dos moradores que se declaram pretos ou pardos (Censo 2022)" },
    };
    const casos = (a: Area) => (a.cvli_taxa * a.pop) / 1e5;
    const taxaGrupo = (g: Area[]) => (g.reduce((x, a) => x + casos(a), 0) / g.reduce((x, a) => x + a.pop, 0)) * 1e5;
    const escada = porId("escada");
    function desenhar(f: Fator) {
      const ord = [...A].filter((a) => a[f] != null).sort((x, y) => x[f] - y[f]);
      const metade = Math.floor(ord.length / 2);
      const baixo = ord.slice(0, metade), alto = ord.slice(metade);
      const tb = taxaGrupo(baixo), ta = taxaGrupo(alto);
      const maiorNoBaixo = tb >= ta;
      const razao = maiorNoBaixo ? tb / ta : ta / tb;
      const lista = (g: Area[]) => g.map((a) => a.regiao).join(" · ");
      porId("comparacao").replaceChildren(
        el("div", { class: "s-comp-card baixo" }, [
          el("span", { class: "quem", texto: `As ${baixo.length} áreas com ${F[f].menor}` }),
          el("span", { class: "valor", texto: nf0.format(tb) }),
          el("span", { class: "unid", texto: "mortes violentas por 100 mil moradores, por ano" }),
          el("span", { class: "lista", texto: lista(baixo) }),
        ]),
        el("div", { class: "s-comp-meio" }, [
          el("span", { class: "x", texto: nf1.format(razao) + "×" }),
          el("small", { texto: `mais mortes onde há ${maiorNoBaixo ? F[f].menor : F[f].maior}` }),
        ]),
        el("div", { class: "s-comp-card alto" }, [
          el("span", { class: "quem", texto: `As ${alto.length} áreas com ${F[f].maior}` }),
          el("span", { class: "valor", texto: nf0.format(ta) }),
          el("span", { class: "unid", texto: "mortes violentas por 100 mil moradores, por ano" }),
          el("span", { class: "lista", texto: lista(alto) }),
        ]),
      );
      const fraseFator = {
        renda: maiorNoBaixo ? "Onde a renda é menor, morre-se mais" : "Onde a renda é maior, morre-se mais",
        idh: maiorNoBaixo ? "Onde o desenvolvimento é menor, morre-se mais" : "Onde o desenvolvimento é maior, morre-se mais",
        saneamento: maiorNoBaixo ? "Onde falta esgoto, morre-se mais" : "Onde há mais esgoto, morre-se mais",
        negros: maiorNoBaixo ? "Onde há menos moradores negros, morre-se mais" : "Onde há mais moradores negros, morre-se mais",
      }[f];
      porId("comp-frase").innerHTML = `${fraseFator}: <b>${nf0.format(Math.max(tb, ta))}</b> contra <b>${nf0.format(Math.min(tb, ta))}</b> mortes violentas por 100 mil moradores por ano, ${nf1.format(razao)} vez${razao >= 2 ? "es" : ""} mais.`;
      porId("escada-titulo").textContent = `As 10 áreas, da que tem ${F[f].menor} para a que tem ${F[f].maior}`;
      const max = Math.max(...A.map((a) => a.cvli_taxa));
      escada.replaceChildren();
      ord.forEach((a, k) => {
        const i = el("i");
        const li = el("li", { class: a.cvli_taxa > C.cvli_taxa ? "alta" : "" }, [
          el("span", { class: "reg", html: `<b>${a.regiao}</b><small>AIS ${a.num} · ${a.bairros.length} bairros</small>` }),
          el("span", { class: "fat", texto: F[f].fmt(a[f]) }),
          el("span", { class: "bar" }, [el("span", { class: "t" }, [i, el("em", { style: `left:${(C.cvli_taxa / max) * 100}%`, title: "média da cidade" })]), el("b", { texto: nf0.format(a.cvli_taxa) })]),
        ]);
        if (k === 0) escada.append(el("li", { class: "sep", texto: `As ${baixo.length} áreas com ${F[f].menor}` }));
        if (k === metade) escada.append(el("li", { class: "sep", texto: `As ${alto.length} áreas com ${F[f].maior}` }));
        escada.append(li);
        depoisDeDesenhar(() => { i.style.width = (a.cvli_taxa / max) * 100 + "%"; });
      });
      // a área que mais foge do padrão, dita em português
      const fogeAlta = (maiorNoBaixo ? alto : baixo).sort((x, y) => y.cvli_taxa - x.cvli_taxa)[0];
      porId("junto-nota").textContent = `Como ler: ${F[f].ajuda}. A linha preta em cada barra é a média da cidade (${nf0.format(C.cvli_taxa)}). Nem toda área segue o padrão: ${fogeAlta.regiao} está no grupo de ${maiorNoBaixo ? F[f].maior : F[f].menor} e ainda assim tem ${nf0.format(fogeAlta.cvli_taxa)} mortes por 100 mil. São só 10 áreas, então isso mostra uma tendência, não uma regra. Aparecer junto não prova que uma coisa causa a outra: mostra onde os problemas se acumulam.`;
    }
    segmentado("ctl-fator", (v) => desenhar(v as Fator));
    desenhar("renda");
  });
});
