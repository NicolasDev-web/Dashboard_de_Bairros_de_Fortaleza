import type { FormaBairro } from "../dados/tipos";
import { svg } from "../dom";
import { dentro } from "../geo";

/** ponto da cena: x = leste, z = sul (o norte fica em −z, como nas miniaturas) */
export type P = [number, number];
export const S = 200; // maior extensão do bairro, em unidades da cena
export const ALT = 7; // altura da laje do bairro

/** Curva da casa (--curva: cubic-bezier(.2, .7, .1, 1)) resolvida por Newton */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const b = (u: number, a: number, c: number) => 3 * (1 - u) * (1 - u) * u * a + 3 * (1 - u) * u * u * c + u * u * u;
  const db = (u: number, a: number, c: number) => 3 * (1 - u) * (1 - u) * a + 6 * (1 - u) * u * (c - a) + 3 * u * u * (1 - c);
  return (t: number) => {
    let u = t;
    for (let i = 0; i < 8; i++) {
      const x = b(u, x1, x2) - t, d = db(u, x1, x2);
      if (Math.abs(x) < 1e-5 || Math.abs(d) < 1e-6) break;
      u -= x / d;
    }
    return b(Math.min(1, Math.max(0, u)), y1, y2);
  };
}
export const CURVA = bezier(0.2, 0.7, 0.1, 1);
export const MOLA = (t: number) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }; // easeOutBack

/** lon/lat -> unidades da cena */
export function projecao(f: FormaBairro) {
  const anel = f.geometry.coordinates[0];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [lon, lat] of anel) { x0 = Math.min(x0, lon); x1 = Math.max(x1, lon); y0 = Math.min(y0, lat); y1 = Math.max(y1, lat); }
  const lon0 = (x0 + x1) / 2, lat0 = (y0 + y1) / 2;
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111320, ky = 110540;
  const ext = Math.max((x1 - x0) * kx, (y1 - y0) * ky);
  const k = S / ext; // unidades por metro
  return {
    xz: (lon: number, lat: number): P => [(lon - lon0) * kx * k, -(lat - lat0) * ky * k],
  };
}

/** O marco real costuma ficar na beira do bairro (avenida de divisa): procura, para cada um, o ponto mais perto do
    real onde a base redonda de raio r cabe sobre a laje sem encostar nas outras. Em bairros estreitos, reduz r para
    caber na largura útil do polígono. Testa as ordens possíveis e preserva a orientação relativa entre marcos. */
export function assentar(reais: P[], anel: P[], rInicial: number): { posicoes: P[]; r: number } {
  if (!reais.length) return { posicoes: [], r: rInicial };
  const folga = (x: number, z: number) => {
    let d = Infinity;
    for (let i = 0; i < anel.length - 1; i++) {
      const [ax, az] = anel[i], [bx, bz] = anel[i + 1];
      const vx = bx - ax, vz = bz - az, l = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l));
      d = Math.min(d, Math.hypot(x - ax - t * vx, z - az - t * vz));
    }
    return d;
  };
  const pontos: { x: number; z: number; f: number }[] = [];
  const passo = S / 50;
  let folgaMax = 0;
  for (let x = -S * 0.6; x <= S * 0.6; x += passo) {
    for (let z = -S * 0.6; z <= S * 0.6; z += passo) {
      if (dentro(x, z, anel)) {
        const f = folga(x, z);
        if (f > folgaMax) folgaMax = f;
        pontos.push({ x, z, f });
      }
    }
  }
  if (!pontos.length) return { posicoes: reais, r: rInicial };
  // em bairros estreitos (ex.: Praia do Futuro II), encolhe a base para não sobrar fora da laje
  const r = folgaMax > 0 ? Math.min(rInicial, folgaMax * 1.02) : rInicial;
  const celulas = pontos.map(({ x, z, f }) => ({ x, z, falta: Math.max(0, r * 0.94 - f) }));
  const ordens = (n: number): number[][] => (n <= 1 ? [[0]] : ordens(n - 1).flatMap((o) => o.map((_, i) => [...o.slice(0, i), n - 1, ...o.slice(i)]).concat([[...o, n - 1]])));
  let melhor: P[] = reais, menor = Infinity;
  // até 5 marcos testa todas as ordens (120); acima disso, encaixa na ordem dada
  for (const ordem of reais.length <= 5 ? ordens(reais.length) : [reais.map((_, i) => i)]) {
    const postos: P[] = [], saida: P[] = [];
    let total = 0;
    for (const k of ordem) {
      const [x0, z0] = reais[k];
      let esc = celulas[0], nota = Infinity;
      for (const c of celulas) {
        const encosta = postos.reduce((s, o) => s + Math.max(0, 2.18 * r - Math.hypot(o[0] - c.x, o[1] - c.z)), 0);
        const n = Math.hypot(c.x - x0, c.z - z0) + 12 * c.falta + 12 * encosta;
        if (n < nota) { nota = n; esc = c; }
      }
      postos.push([esc.x, esc.z]);
      saida[k] = [esc.x, esc.z];
      total += nota;
    }
    // preserva o rumo relativo entre pares de marcos (não deixa um trocar de lado ou inverter norte/sul)
    for (let i = 0; i < reais.length; i++) for (let j = i + 1; j < reais.length; j++) {
      const dx = reais[j][0] - reais[i][0], dz = reais[j][1] - reais[i][1];
      const sx = saida[j][0] - saida[i][0], sz = saida[j][1] - saida[i][1];
      const lr = Math.hypot(dx, dz), ls = Math.hypot(sx, sz);
      if (lr > 1e-3 && ls > 1e-3) {
        const cos = (dx * sx + dz * sz) / (lr * ls);
        if (cos < 0) total += S * 1.4;
        else if (cos < 0.45) total += (0.45 - cos) * S * 0.9;
      }
    }
    if (total < menor) { menor = total; melhor = saida; }
  }
  return { posicoes: melhor, r };
}

// Dígitos em matriz de 5 × 7, como os pixels da cidade na abertura do site
const PIXELS: Record<string, string[]> = {
  0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  2: ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  6: ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  9: ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
};

/** O valor do destaque (só dígitos) em pixels; cada pixel aceso leva --i para a varredura da esquerda para a direita */
export function pixels(valor: string): SVGSVGElement {
  const digitos = [...valor].filter((d) => PIXELS[d]), passo = 8, lado = 6.4;
  return svg("svg", { viewBox: `0 0 ${digitos.length * 6 * passo - passo} ${7 * passo}`, role: "img", "aria-label": valor },
    digitos.flatMap((d, k) => PIXELS[d].flatMap((linha, y) => [...linha].map((on, x) => {
      const col = k * 6 + x;
      return svg("rect", {
        x: col * passo, y: y * passo, width: lado, height: lado,
        ...(on === "1" ? { style: `--i:${col + y * 0.35}` } : { class: "apagado" }),
      });
    }))));
}
