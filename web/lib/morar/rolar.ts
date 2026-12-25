import { movimentoReduzido } from "../dom";

const quadros = new WeakMap<Element, number>();

/** número que rola até o valor novo */
export function rolar(no: Element, de: number, ate: number, texto: (v: number) => string, dur = 650): void {
  cancelAnimationFrame(quadros.get(no) ?? 0);
  if (movimentoReduzido() || de === ate) { no.textContent = texto(ate); return; }
  const t0 = performance.now();
  const passo = (agora: number) => {
    const k = Math.min(1, Math.max(0, (agora - t0) / dur));
    no.textContent = texto(de + (ate - de) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) quadros.set(no, requestAnimationFrame(passo));
  };
  quadros.set(no, requestAnimationFrame(passo));
}
