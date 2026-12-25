import { BAIRROS, FORMAS } from "../dados/bairros";
import type { Quartos } from "../dados/tipos";
import { malhaPlana } from "../geo";
import { precoDoBairro } from "./contas";

/* A cidade em 121 quadrados do mesmo tamanho, um por bairro, para a chamada do quiz na página inicial. Roda só na
   construção do site: a página recebe a tabela pronta. */

/** nome, coluna, linha e o preço mediano com 1, 2, 3 e 4+ quartos (0 = sem preço) */
export type Azulejo = [nome: string, x: number, y: number, ...precos: number[]];
export const QUARTOS: Quartos[] = ["1", "2", "3", "4+"];

/** a maior malha quadrada com exatamente uma casa por bairro dentro do contorno da cidade */
function casas(n: number): [number, number][] {
  const { BB, bairroEm } = malhaPlana(FORMAS), largura = BB[2] - BB[0], altura = BB[3] - BB[1];
  for (let lado = largura / 8; lado > largura / 24; lado *= 0.999) {
    const c: [number, number][] = [];
    for (let j = 0; j * lado < altura; j++) for (let i = 0; i * lado < largura; i++) {
      if (bairroEm(BB[0] + (i + 0.5) * lado, BB[3] - (j + 0.5) * lado) != null) c.push([i, j]);
    }
    if (c.length === n) return c;
  }
  throw new Error(`Nenhuma malha com ${n} casas`);
}

/** quem fica em que casa com a menor soma de deslocamentos (algoritmo húngaro); devolve a casa de cada linha */
function distribuir(custo: number[][]): number[] {
  const n = custo.length, u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), volta = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) {
    const menor = new Float64Array(n + 1).fill(Infinity), usada = new Uint8Array(n + 1);
    let j0 = 0;
    p[0] = i;
    do {
      usada[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= n; j++) if (!usada[j]) {
        const atual = custo[i0 - 1][j - 1] - u[i0] - v[j];
        if (atual < menor[j]) { menor[j] = atual; volta[j] = j0; }
        if (menor[j] < delta) { delta = menor[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) if (usada[j]) { u[p[j]] += delta; v[j] -= delta; } else menor[j] -= delta;
      j0 = j1;
    } while (p[j0]);
    do { const j1 = volta[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const casa = new Array<number>(n);
  for (let j = 1; j <= n; j++) casa[p[j] - 1] = j - 1;
  return casa;
}

export function azulejos(): Azulejo[] {
  const cs = casas(BAIRROS.length), kx = Math.cos((-3.78 * Math.PI) / 180);
  const centros = FORMAS.map((f) => {
    const anel = f.geometry.coordinates[0];
    return [anel.reduce((s, [lo]) => s + lo * kx, 0) / anel.length, anel.reduce((s, [, la]) => s - la, 0) / anel.length];
  });
  // casas e centros na mesma régua de 0 a 1, para comparar distâncias
  const regua = (pts: number[][]) => {
    const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
    return pts.map(([x, y]) => [(x - x0) / (x1 - x0), ((y - y0) / (y1 - y0)) * ((y1 - y0) / (x1 - x0))]);
  };
  const a = regua(centros), b = regua(cs), casa = distribuir(a.map(([x, y]) => b.map(([i, j]) => (x - i) ** 2 + (y - j) ** 2)));
  return BAIRROS.map((p, k) => [p.nome, ...cs[casa[k]], ...QUARTOS.map((q) => Math.round(precoDoBairro(p, q)?.valor ?? 0))] as Azulejo);
}
