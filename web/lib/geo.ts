import type { FormaBairro } from "./dados/tipos";

/** o ponto (x, y) está dentro do anel? */
export function dentro(x: number, y: number, anel: readonly (readonly number[])[]): boolean {
  let c = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [xi, yi] = anel[i], [xj, yj] = anel[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** caixa [x0, y0, x1, y1] de uma lista de pontos */
export function caixa(pontos: readonly (readonly number[])[]): [number, number, number, number] {
  let b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of pontos) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  return b;
}

/** a cidade em coordenadas planas simples (lon·cos(lat), lat), para achar o bairro de cada pixel */
export function malhaPlana(formas: FormaBairro[]) {
  const KX = Math.cos((-3.78 * Math.PI) / 180);
  const bairros = formas.map((f) => {
    const aneis = f.geometry.coordinates.map((r) => r.map(([lo, la]) => [lo * KX, la]));
    return { id: f.properties.id, aneis, bb: caixa(aneis[0]) };
  });
  const BB = caixa(bairros.flatMap(({ bb }) => [[bb[0], bb[1]], [bb[2], bb[3]]]));
  return {
    BB,
    bairroEm(x: number, y: number): number | null {
      for (const { id, aneis: [fora, ...buracos], bb } of bairros) {
        if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) continue;
        if (dentro(x, y, fora) && !buracos.some((b) => dentro(x, y, b))) return id;
      }
      return null;
    },
  };
}

/** contorno do bairro centralizado num quadrado de 100, com o norte para cima */
export function contorno(f: FormaBairro): string {
  const KX = Math.cos((-3.79 * Math.PI) / 180);
  const pts = f.geometry.coordinates[0].map(([lo, la]) => [lo * KX, -la]), [x0, y0, x1, y1] = caixa(pts);
  const k = 96 / Math.max(x1 - x0, y1 - y0), dx = 50 - ((x0 + x1) / 2) * k, dy = 50 - ((y0 + y1) / 2) * k;
  return "M" + pts.map(([x, y]) => `${(x * k + dx).toFixed(1)} ${(y * k + dy).toFixed(1)}`).join("L") + "Z";
}
