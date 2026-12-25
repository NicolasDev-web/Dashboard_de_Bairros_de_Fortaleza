/* Utilitários de DOM, antes copiados em seis arquivos. */

export type Filho = Node | string | null | undefined | false;
type Valor = string | number | boolean | null | undefined;
export type Atributos = Record<string, Valor>;

function aplicar(n: Element, attrs: Atributos, filhos: Filho | Filho[]): void {
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "texto") n.textContent = String(v);
    else if (k === "html") n.innerHTML = String(v);
    else n.setAttribute(k, v === true ? "" : String(v));
  }
  for (const f of Array.isArray(filhos) ? filhos : [filhos]) if (f != null && f !== false) n.append(f);
}

/** cria um elemento HTML; `texto` e `html` preenchem o conteúdo, null e false omitem o atributo */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Atributos = {}, filhos: Filho | Filho[] = []): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  aplicar(n, attrs, filhos);
  return n;
}

/** o mesmo, para SVG */
export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Atributos = {}, filhos: Filho | Filho[] = []): SVGElementTagNameMap[K] {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  aplicar(n, attrs, filhos);
  return n;
}

/** elemento que a página garante ter; o erro diz qual id faltou */
export function porId<T extends Element = HTMLElement>(id: string): T {
  const n = document.getElementById(id);
  if (!n) throw new Error(`Falta #${id} na página`);
  return n as unknown as T;
}

export const css = (v: string): string => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
/** rampa sequencial da casa, do claro ao escuro */
export const rampa = (letra = "s"): string[] => [1, 2, 3, 4, 5, 6].map((i) => css(`--${letra}${i}`));
export const movimentoReduzido = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const escapar = (t: unknown): string =>
  String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** marca um botão do grupo, sem avisar ninguém */
export function marcar(g: Element, v: string | null): void {
  for (const x of g.querySelectorAll<HTMLButtonElement>("button[data-v]")) x.setAttribute("aria-pressed", String(x.dataset.v === v));
}
/** grupo de botões em que só um fica marcado */
export function segmentado(id: string, aoMudar: (v: string) => void): HTMLElement {
  const g = porId(id);
  g.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button[data-v]");
    if (!b || b.disabled) return;
    marcar(g, b.dataset.v ?? "");
    aoMudar(b.dataset.v ?? "");
  });
  return g;
}

/** quebra a frase em palavras que acendem com a rolagem; devolve a função que atualiza */
export function fraseQueAcende(p: HTMLElement, texto: string): () => void {
  const palavras = texto.trim().split(/\s+/);
  p.setAttribute("aria-label", palavras.join(" "));
  p.replaceChildren(...palavras.flatMap((w, i) => [el("span", { class: "p", "aria-hidden": "true", texto: w }), i < palavras.length - 1 ? " " : ""]));
  const spans = [...p.querySelectorAll(".p")];
  const secao = p.closest(".frase") as HTMLElement;
  const parado = movimentoReduzido();
  return () => {
    const r = secao.getBoundingClientRect();
    const prog = parado ? 1 : Math.min(1, Math.max(0, (-r.top + innerHeight * 0.35) / (r.height - innerHeight * 0.6)));
    const n = Math.round(prog * spans.length);
    spans.forEach((s, i) => s.classList.toggle("on", i < n));
  };
}

/** lista de números grandes (dt = explicação, dd = valor) */
export const numeros = (itens: [string, string][]): HTMLElement[] =>
  itens.map(([v, t]) => el("div", {}, [el("dt", { texto: t }), el("dd", { texto: v })]));
