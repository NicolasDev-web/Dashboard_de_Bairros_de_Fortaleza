/* O código das páginas mexe direto no DOM (Leaflet, SVG, canvas, three.js). Um Ciclo vai do momento em que a página
   entra até ela sair: tudo o que foi pendurado fora dela (document, window, mapas) é desfeito em encerrar(). */

export interface Ciclo {
  /** passe em addEventListener de document e window */
  signal: AbortSignal;
  aoEncerrar(fn: () => void): void;
  /** roda um pedaço da página; se falhar, os outros continuam de pé */
  parte(nome: string, fn: () => void): void;
}

export function iniciar(montar: (ciclo: Ciclo) => void): () => void {
  const controle = new AbortController();
  const fins: (() => void)[] = [];
  montar({
    signal: controle.signal,
    aoEncerrar: (fn) => { fins.push(fn); },
    parte(nome, fn) {
      try { fn(); } catch (erro) { console.error(`Falhou a parte "${nome}" da página`, erro); }
    },
  });
  return () => {
    controle.abort();
    for (const fn of fins.reverse()) fn();
  };
}

/** chama fn uma vez, quando o alvo entra na tela */
export function aoAparecer(ciclo: Ciclo, alvo: Element, fn: () => void, opcoes: IntersectionObserverInit = { threshold: 0.25 }): void {
  const io = new IntersectionObserver((ents) => {
    if (ents.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
  }, opcoes);
  io.observe(alvo);
  ciclo.aoEncerrar(() => io.disconnect());
}

/** avisa cada vez que o alvo entra na tela ou sai dela. Com a página ocupada, o navegador junta várias mudanças numa
    chamada só: vale a última, a de agora */
export function aoMudarDeVista(ciclo: Ciclo, alvo: Element, fn: (visivel: boolean) => void, opcoes: IntersectionObserverInit = {}): void {
  const io = new IntersectionObserver((ents) => fn(ents[ents.length - 1].isIntersecting), opcoes);
  io.observe(alvo);
  ciclo.aoEncerrar(() => io.disconnect());
}

/** setTimeout que não dispara se a página já saiu */
export const depois = (ciclo: Ciclo, ms: number, fn: () => void): number =>
  window.setTimeout(() => { if (!ciclo.signal.aborted) fn(); }, ms);
