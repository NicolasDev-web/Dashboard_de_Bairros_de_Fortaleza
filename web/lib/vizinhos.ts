import { FORMAS } from "./dados/bairros";
import type { Bairro } from "./dados/tipos";
import { caixa, dentro, malhaPlana } from "./geo";

/* Contas de mapa que só rodam no build, para a página do bairro e a imagem de prévia. */

const formas = FORMAS.map((f) => ({ p: f.properties, anel: f.geometry.coordinates[0], bb: caixa(f.geometry.coordinates[0]) }));
const bairroEm = (x: number, y: number) => formas.find(({ bb, anel }) => x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3] && dentro(x, y, anel))?.p;
const PASSO = 0.0009, FORA = 0.0006; // cerca de 100 m entre amostras, 65 m para fora da divisa

/** bairros que fazem divisa com este, da divisa mais longa à mais curta; contato de esquina não conta */
export function vizinhos(p: Bairro): Bairro[] {
  const { anel } = formas.find((f) => f.p === p)!, conta = new Map<Bairro, number>();
  for (let i = 1; i < anel.length; i++) {
    const [ax, ay] = anel[i - 1], [bx, by] = anel[i], n = Math.hypot(bx - ax, by - ay);
    if (!n) continue;
    const nx = (-(by - ay) / n) * FORA, ny = ((bx - ax) / n) * FORA, partes = Math.max(1, Math.round(n / PASSO));
    for (let k = 0; k < partes; k++) {
      const t = (k + 0.5) / partes, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      for (const q of new Set([bairroEm(x + nx, y + ny), bairroEm(x - nx, y - ny)])) if (q && q !== p) conta.set(q, (conta.get(q) ?? 0) + n / partes);
    }
  }
  return [...conta].filter(([, c]) => c > 0.0015).sort((a, b) => b[1] - a[1]).map(([q]) => q);
}

/** A cidade em pontos, com um bairro aceso. Cada linha de pontos é um traço só, tracejado (dasharray), o que deixa
    o desenho com poucos KB: o tracejado recomeça a cada "M". Um ponto ocupa 1 unidade do viewBox. */
export function cidadeEmPontos(): { larg: number; alt: number; cidade: string; de(id: number): string } {
  const { BB: [x0, y0, x1, y1], bairroEm: em } = malhaPlana(FORMAS), COLUNAS = 78, lado = (x1 - x0) / COLUNAS, linhas = Math.ceil((y1 - y0) / lado);
  const grade = Array.from({ length: linhas }, (_, l) => Array.from({ length: COLUNAS }, (_, c) => em(x0 + (c + 0.5) * lado, y1 - (l + 0.5) * lado)));
  const tracos = (vale: (id: number | null) => boolean) => grade.map((linha, l) => {
    let d = "";
    for (let c = 0; c < COLUNAS; c++) {
      if (!vale(linha[c])) continue;
      const ini = c;
      while (c + 1 < COLUNAS && vale(linha[c + 1])) c++;
      d += `M${ini} ${l + 0.5}h${c - ini + 0.7}`;
    }
    return d;
  }).join("");
  return { larg: COLUNAS, alt: linhas, cidade: tracos((id) => id != null), de: (id) => tracos((x) => x === id) };
}
let pontos: ReturnType<typeof cidadeEmPontos> | null = null;
export const PONTOS = () => (pontos ??= cidadeEmPontos());
