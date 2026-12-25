/* Contornos escritos com inteiros relativos ("M10 20l3-4 5 6z"), no servidor, e lidos de volta no navegador. */

export type Ponto = readonly [x: number, y: number];
export type Caixa = [x0: number, y0: number, x1: number, y1: number];

export function escrever(pontos: readonly Ponto[], fechado = true): string {
  let [ax, ay] = pontos[0].map(Math.round), d = `M${ax} ${ay}l`, vazio = true;
  for (const p of pontos.slice(1)) {
    const x = Math.round(p[0]), y = Math.round(p[1]), dx = x - ax, dy = y - ay;
    if (!dx && !dy) continue;
    d += `${vazio || dx < 0 ? "" : " "}${dx}${dy < 0 ? "" : " "}${dy}`;
    [ax, ay, vazio] = [x, y, false];
  }
  return vazio ? "" : fechado ? d + "z" : d;
}

/** caixa de um contorno de `escrever`, com um "M" só */
export function caixaDe(d: string): Caixa {
  const n = (d.match(/-?\d+/g) ?? []).map(Number);
  let [x, y] = n;
  const c: Caixa = [x, y, x, y];
  for (let i = 2; i < n.length; i += 2) {
    x += n[i]; y += n[i + 1];
    if (x < c[0]) c[0] = x; else if (x > c[2]) c[2] = x;
    if (y < c[1]) c[1] = y; else if (y > c[3]) c[3] = y;
  }
  return c;
}

/** Douglas-Peucker: tira os pontos que mudam o traço em menos que `folga` */
export function simplificar(pts: readonly Ponto[], folga: number): Ponto[] {
  if (pts.length < 3) return [...pts];
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1], n = Math.hypot(bx - ax, by - ay);
  let pior = 0, onde = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i], d = n ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / n : Math.hypot(x - ax, y - ay);
    if (d > pior) { pior = d; onde = i; }
  }
  if (pior <= folga) return [pts[0], pts[pts.length - 1]];
  return [...simplificar(pts.slice(0, onde + 1), folga).slice(0, -1), ...simplificar(pts.slice(onde), folga)];
}
