import { aoAparecer, type Ciclo } from "./ciclo";
import { el, fraseQueAcende, movimentoReduzido, porId, svg } from "./dom";

/* Peças comuns às páginas de trânsito e de segurança. */

/** anima quando o alvo entra na tela; com movimento reduzido, já nasce no estado final */
export function animarAoVer(ciclo: Ciclo, alvo: Element, fn: () => void): void {
  if (movimentoReduzido()) fn(); else aoAparecer(ciclo, alvo, fn);
}

/** deixa o navegador desenhar o estado inicial antes de mudar, para a transição de CSS acontecer */
export const depoisDeDesenhar = (fn: () => void): void => { requestAnimationFrame(() => requestAnimationFrame(fn)); };

/** dica flutuante, presa à figura */
export function dica(fig: Element, caixa: HTMLElement) {
  return {
    mostrar(ev: PointerEvent, html: string) {
      caixa.innerHTML = html;
      caixa.hidden = false;
      const r = fig.getBoundingClientRect(), w = caixa.offsetWidth, h = caixa.offsetHeight;
      let x = ev.clientX - r.left + 14, y = ev.clientY - r.top + 14;
      if (x + w > r.width - 8) x = ev.clientX - r.left - w - 14;
      if (y + h > r.height - 8) y = ev.clientY - r.top - h - 14;
      caixa.style.left = Math.max(6, x) + "px";
      caixa.style.top = Math.max(6, y) + "px";
    },
    esconder() { caixa.hidden = true; },
  };
}

/** frase que acende com a rolagem e menu que clareia ao passar da abertura */
export function abertura(ciclo: Ciclo, hero: HTMLElement, frase: string): void {
  const nav = document.querySelector(".nav")!, revelar = fraseQueAcende(porId("frase-texto"), frase);
  const rolar = () => { nav.classList.toggle("clara", hero.getBoundingClientRect().bottom < 64); revelar(); };
  addEventListener("scroll", rolar, { passive: true, signal: ciclo.signal });
  rolar();
}

/** Quantas unidades do viewBox valem 1 px na tela, em `--u`. O CSS multiplica a letra por ele, e ela fica do mesmo
    tamanho com o desenho grande ou pequeno: `font-size: calc(12px * var(--u, 1))`. */
export function letraFixa(ciclo: Ciclo, ...telas: SVGSVGElement[]): void {
  const ro = new ResizeObserver((es) => {
    for (const { target: t } of es) {
      const { width: vw, height: vh } = (t as SVGSVGElement).viewBox.baseVal, r = t.getBoundingClientRect();
      if (vw && r.width && r.height) (t as SVGSVGElement).style.setProperty("--u", (1 / Math.min(r.width / vw, r.height / vh)).toFixed(3));
    }
  });
  for (const t of telas) ro.observe(t);
  ciclo.aoEncerrar(() => ro.disconnect());
}

export const amostras = (cores: string[]): HTMLElement[] => cores.map((c) => el("i", { style: `background:${c}` }));

/** boneco de pictograma */
export const pessoa = (classe?: string): SVGSVGElement => svg("svg", { viewBox: "0 0 20 32", "aria-hidden": "true" }, [
  svg("circle", { cx: 10, cy: 6, r: 5, class: classe }), svg("path", { d: "M3 31V18a7 7 0 0 1 14 0v13z", class: classe }),
]);

const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
export interface Pico { v: number; d: number; h: number }

/** mapa de calor dia × hora; devolve o horário de pico */
export function calor(caixa: HTMLElement, op: {
  matriz: number[][]; cores: string[]; atraso: number; dicaHtml(v: number, d: number, h: number): string; dica: ReturnType<typeof dica>;
}): Pico {
  const parado = movimentoReduzido();
  const todos = op.matriz.flat().sort((a, b) => a - b);
  const cortes = [0.2, 0.4, 0.6, 0.8, 0.95].map((p) => todos[Math.floor(p * (todos.length - 1))]);
  let pico: Pico = { v: -1, d: 0, h: 0 };
  caixa.replaceChildren(
    ...op.matriz.flatMap((linha, d) => [
      el("span", { class: "dia", texto: DIAS[d] }),
      ...linha.map((v, h) => {
        if (v > pico.v) pico = { v, d, h };
        const cel = el("span", { class: "cel" });
        cel.style.background = op.cores[cortes.filter((c) => v >= c).length];
        cel.style.transitionDelay = (parado ? 0 : (h + d * 2) * op.atraso) + "ms";
        cel.addEventListener("pointermove", (ev) => op.dica.mostrar(ev, op.dicaHtml(v, d, h)));
        cel.addEventListener("pointerleave", () => op.dica.esconder());
        return cel;
      }),
    ]),
    el("span"),
    ...Array.from({ length: 24 }, (_, h) => el("span", { class: "hora", texto: h })),
  );
  return pico;
}
export const legendaCalor = (cores: string[], mais: string): HTMLElement[] => [
  el("span", { texto: "menos" }),
  ...cores.map((c) => el("span", { style: `width:16px;height:12px;border-radius:2px;background:${c}` })),
  el("span", { texto: mais }),
];

/** botão que pausa o movimento contínuo da figura */
export function botaoPausa(id: string, aoMudar: (pausado: boolean) => void): () => boolean {
  const parado = movimentoReduzido(), bt = porId(id);
  let pausado = parado;
  bt.hidden = parado;
  bt.addEventListener("click", () => {
    pausado = !pausado;
    aoMudar(pausado);
    bt.setAttribute("aria-pressed", String(pausado));
    bt.textContent = pausado ? "▶ Ver o movimento" : "❚❚ Pausar o movimento";
  });
  return () => pausado;
}
