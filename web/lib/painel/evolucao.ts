import { aoAparecer, type Ciclo } from "../ciclo";
import { BAIRROS } from "../dados/bairros";
import type { Bairro } from "../dados/tipos";
import { css, el, movimentoReduzido, porId, segmentado, svg } from "../dom";
import { nf0, nf1, reais, sinal } from "../formato";
import { curvaCss, ms, quadros } from "../movimento";

type Medida = "var_indice_socio" | "var_renda_real_pct" | "var_saneamento_pp";
const MEDIDAS: Record<Medida, { fmt(v: number): string; eixo(v: number): string; antesDepois(p: Bairro): string }> = {
  var_indice_socio: { fmt: (v) => sinal(v, nf1.format) + " pts", eixo: (v) => nf0.format(v), antesDepois: (p) => `nota ${nf0.format(p.indice_socio_2010)} → ${nf0.format(p.indice_socio_2022)}` },
  var_renda_real_pct: { fmt: (v) => sinal(v, nf0.format) + "%", eixo: (v) => nf0.format(v) + "%", antesDepois: (p) => `${reais(p.renda_real_2010)} → ${reais(p.renda_real_2022)}` },
  var_saneamento_pp: { fmt: (v) => sinal(v, nf0.format) + " p.p.", eixo: (v) => nf0.format(v), antesDepois: (p) => `${nf0.format(p.saneamento_2010)}% → ${nf0.format(p.saneamento_2022)}%` },
};

/** uma barra por bairro, da maior perda ao maior ganho entre os censos */
export function criarEvolucao(ciclo: Ciclo, aoEscolher: (id: number) => void) {
  const REDUZIR = movimentoReduzido();
  const PERDA = css("--perda"), GANHO = css("--cobalto");
  const tela = porId<SVGSVGElement>("linhas"), dica = porId("linhas-dica"), caixa = tela.parentElement!;
  let medida: Medida = "var_indice_socio", visto = false;
  const lugar = new Map<number, [x: number, y: number, alt: number]>(); // onde a barra de cada bairro está agora
  let parar = () => {};
  let barras: SVGRectElement[] = [], ordem: Bairro[] = [], geo = { E: 0, larg: 1, W: 1, H: 1, y0: 0 };

  /** `deslizar`: cada barra vai do lugar que tinha na medida anterior ao novo, para dar para seguir um bairro */
  function desenhar(deslizar = false) {
    parar();
    const m = medida, cfg = MEDIDAS[m];
    // desenhado na largura real do contêiner, para o texto não encolher no celular
    const W = Math.max(320, Math.round(caixa.clientWidth || 1200)), estreito = W < 640;
    const H = estreito ? 300 : 400, T = 34, B = 30, E = estreito ? 36 : 46, Dd = 6;
    ordem = [...BAIRROS].sort((a, b) => a[m] - b[m]);
    const vals = ordem.map((p) => p[m]), teto = Math.max(...vals.map(Math.abs));
    const st = teto > 60 ? 20 : teto > 25 ? 10 : 5;
    const y0 = Math.min(0, Math.floor(Math.min(...vals) / st) * st), y1 = Math.max(0, Math.ceil(Math.max(...vals) / st) * st);
    const y = (v: number) => T + ((y1 - v) / (y1 - y0)) * (H - T - B);
    const larg = (W - E - Dd) / ordem.length, xb = (i: number) => E + i * larg + larg / 2, bw = Math.max(2, larg * 0.5);
    geo = { E, larg, W, H, y0: y(0) };

    const eixo: SVGElement[] = [];
    for (let v = y0; v <= y1; v += st) {
      if (v !== 0) eixo.push(svg("line", { class: "grade", x1: E, x2: W - Dd, y1: y(v), y2: y(v) }));
      eixo.push(svg("text", { x: E - 8, y: y(v) + 4, "text-anchor": "end", texto: v === 0 ? "0" : cfg.eixo(v) }));
    }
    const de = new Map(lugar), destino = new Map<number, [number, number, number]>();
    barras = ordem.map((p, i) => {
      const v = p[m], a = y(Math.max(v, 0)), b = y(Math.min(v, 0));
      destino.set(p.id, [xb(i) - bw / 2, a, Math.max(1, b - a)]);
      return svg("rect", {
        class: "barra-evo", x: xb(i) - bw / 2, y: a, width: bw, height: Math.max(1, b - a), rx: 1, fill: v < 0 ? PERDA : GANHO,
        style: `transform-box:fill-box;transform-origin:center ${v < 0 ? "top" : "bottom"};` +
          (REDUZIR ? "" : `transform:scaleY(${visto ? 1 : 0});transition:transform ${ms("lenta")}ms ${curvaCss("entrar")} ${i * 4}ms`),
      });
    });
    // rótulos diretos só nos extremos
    const rotular = (i: number, acima: boolean) => {
      const p = ordem[i], v = p[m], inicio = i < ordem.length / 2;
      return svg("text", {
        class: "rotulo-barra", x: xb(i) + (inicio ? -2 : 2), y: acima ? y(Math.max(v, 0)) - 8 : y(Math.min(v, 0)) + 16,
        "text-anchor": inicio ? "start" : "end", texto: `${p.nome} ${cfg.fmt(v)}`,
      });
    };
    tela.setAttribute("viewBox", `0 0 ${W} ${H}`);
    tela.replaceChildren(
      svg("title", { texto: "Mudança por bairro entre 2010 e 2022" }), ...eixo, ...barras,
      svg("line", { class: "zero", x1: E, x2: W - Dd, y1: y(0), y2: y(0) }),
      rotular(ordem.length - 1, true), rotular(0, vals[0] >= 0),
    );
    const pousar = (k: number) => ordem.forEach((p, i) => {
      const b = destino.get(p.id)!, a = de.get(p.id) ?? b, c = b.map((v, j) => a[j] + (v - a[j]) * k) as [number, number, number];
      lugar.set(p.id, c);
      barras[i].setAttribute("x", String(c[0])); barras[i].setAttribute("y", String(c[1])); barras[i].setAttribute("height", String(c[2]));
    });
    if (deslizar && visto && !REDUZIR) {
      pousar(0);
      parar = quadros(ms("cena"), "mover", pousar);
      for (const r of tela.querySelectorAll(".rotulo-barra")) r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms("lenta"), delay: ms("lenta"), fill: "backwards" });
    } else pousar(1);
    const lista = (classe: string, titulo: string, ps: Bairro[]) => el("div", { class: classe }, [
      el("h3", { texto: titulo }), el("ol", {}, ps.map((p) => el("li", {}, [el("span", { texto: p.nome }), el("span", { texto: cfg.fmt(p[m]) })]))),
    ]);
    porId("extremos").replaceChildren(
      lista("ganho", "Mais avançaram", ordem.slice(-5).reverse()),
      lista("perda", vals[0] < 0 ? "Mais recuaram" : "Avançaram menos", ordem.slice(0, 5)),
    );
  }
  function crescer() { if (!REDUZIR) requestAnimationFrame(() => barras.forEach((r) => { r.style.transform = "scaleY(1)"; })); }

  function esconder() { tela.classList.remove("focando"); barras.forEach((r) => r.classList.remove("ativa")); dica.hidden = true; }
  tela.addEventListener("pointermove", (e) => {
    const box = tela.getBoundingClientRect();
    const i = Math.floor((((e.clientX - box.left) / box.width) * geo.W - geo.E) / geo.larg);
    if (i < 0 || i >= ordem.length) return esconder();
    const p = ordem[i], cfg = MEDIDAS[medida];
    tela.classList.add("focando");
    barras.forEach((r, k) => r.classList.toggle("ativa", k === i));
    dica.replaceChildren(el("b", { texto: `${p.nome} ${cfg.fmt(p[medida])}` }), el("span", { texto: cfg.antesDepois(p) }));
    dica.hidden = false;
    const r = barras[i].getBoundingClientRect(), c = caixa.getBoundingClientRect();
    dica.style.left = Math.min(Math.max(r.left + r.width / 2 - c.left, 90), c.width - 90) + "px";
    dica.style.top = Math.min(r.top, (geo.y0 / geo.H) * box.height + box.top) - c.top + "px";
  });
  tela.addEventListener("pointerleave", esconder);
  tela.addEventListener("click", () => {
    const i = barras.findIndex((r) => r.classList.contains("ativa"));
    if (i >= 0) aoEscolher(ordem[i].id);
  });
  segmentado("ctl-evo", (v) => { medida = v as Medida; desenhar(true); });
  aoAparecer(ciclo, tela, () => { visto = true; crescer(); }, { threshold: 0.3 });
  desenhar();
  return { redesenhar: () => desenhar() };
}
