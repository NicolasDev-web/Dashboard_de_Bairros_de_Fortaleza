import { css, movimentoReduzido } from "./dom";

/* Os tempos e as curvas do site moram em estilos/base.css; daqui o JS lê os mesmos valores. */
export type Tempo = "toque" | "rapida" | "media" | "lenta" | "cena";
export type Curva = "entrar" | "mover" | "sair";

/** duração do token, em ms */
export function ms(nome: Tempo): number {
  const v = css(`--t-${nome}`), n = parseFloat(v);
  return /[\d.]s$/.test(v) ? n * 1000 : n; // o compactador pode trocar 520ms por .52s
}
/** a curva como o CSS e o Element.animate() escrevem */
export const curvaCss = (nome: Curva): string => css(`--curva-${nome}`);

const curvas = new Map<Curva, (t: number) => number>();
/** a mesma curva como função de 0 a 1, para o que é desenhado quadro a quadro */
export function curva(nome: Curva): (t: number) => number {
  let f = curvas.get(nome);
  if (!f) {
    const [x1, y1, x2, y2] = (curvaCss(nome).match(/-?[\d.]+/g) ?? [0.2, 0.7, 0.1, 1]).map(Number);
    curvas.set(nome, (f = bezier(x1, y1, x2, y2)));
  }
  return f;
}
/** cubic-bezier() resolvida por Newton */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const b = (u: number, a: number, c: number) => 3 * (1 - u) * (1 - u) * u * a + 3 * (1 - u) * u * u * c + u * u * u;
  const db = (u: number, a: number, c: number) => 3 * (1 - u) * (1 - u) * a + 6 * (1 - u) * u * (c - a) + 3 * u * u * (1 - c);
  return (t: number) => {
    if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1;
    let u = t;
    for (let i = 0; i < 8; i++) {
      const x = b(u, x1, x2) - t, d = db(u, x1, x2);
      if (Math.abs(x) < 1e-5 || Math.abs(d) < 1e-6) break;
      u = Math.min(1, Math.max(0, u - x / d));
    }
    return b(u, y1, y2);
  };
}

/** chama passo(k) a cada quadro, com k de 0 a 1 já na curva; devolve como parar. Com movimento reduzido, vai direto ao fim */
export function quadros(dur: number, nome: Curva, passo: (k: number) => void, aoFim?: () => void): () => void {
  if (movimentoReduzido() || dur <= 0) { passo(1); aoFim?.(); return () => {}; }
  const c = curva(nome), t0 = performance.now();
  let id = requestAnimationFrame(function quadro(agora) {
    const t = Math.min(1, Math.max(0, (agora - t0) / dur));
    passo(c(t));
    if (t < 1) id = requestAnimationFrame(quadro); else aoFim?.();
  });
  return () => cancelAnimationFrame(id);
}

const rolando = new WeakMap<Node, () => void>();
/** número que rola até o valor novo */
export function rolar(no: Node, de: number, ate: number, texto: (v: number) => string, dur = ms("lenta")): void {
  rolando.get(no)?.();
  if (de === ate) { no.textContent = texto(ate); return; }
  rolando.set(no, quadros(dur, "entrar", (k) => { no.textContent = texto(de + (ate - de) * k); }));
}
