/* As figuras da abertura: ilustrações em tons de cinza (0 = fundo azul, 1 = branco), pintadas com Canvas2D numa caixa de
   0 a 100 e reduzidas à grade de pixels. Cada célula vira um de seis tons (tamanho + opacidade), com pontilhado ordenado
   (Bayer 4×4) nas passagens, que é o que dá volume às figuras. */
type G = CanvasRenderingContext2D;
/** parte visível da tela, nas unidades do desenho */
interface Quadro { x0: number; x1: number; y0: number; y1: number }
type Desenho = (g: G, cx: Quadro) => void;
interface Pintor { fill(f: Path2D): void; stroke(f: Path2D): void; lineWidth?: number; globalCompositeOperation?: GlobalCompositeOperation }
/** tom de 0 a 1 de cada célula, e quais cintilam (reflexo do sol na água) */
export interface Mascara { tom: Float32Array; pisca: Uint8Array }

export const TONS = [[0, 0], [0.3, 0.34], [0.44, 0.5], [0.6, 0.68], [0.76, 0.85], [0.92, 1]];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function tomDaCelula(v: number, i: number, j: number): number {
  const x = Math.max(0, Math.min(1, v)) * (TONS.length - 1), n = Math.floor(x);
  return Math.min(TONS.length - 1, n + (x - n > (BAYER[(j & 3) * 4 + (i & 3)] + 0.5) / 16 ? 1 : 0));
}

// desenha uma figura numa grade cols×lins e devolve o tom 0–1 de cada célula
export function rasterizar(desenho: Desenho, cols: number, lins: number): Mascara {
  const S = 4, W = cols * S, H = lins * S;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  const L = Math.min(W, H) * 0.98, u = L / 100, ox = (W - L) / 2, oy = (H - L) / 2;
  g.translate(ox, oy); g.scale(u, u);
  g.lineCap = g.lineJoin = "round";
  desenho(g, { x0: -ox / u, x1: (W - ox) / u, y0: -oy / u, y1: (H - oy) / u });
  const px = g.getImageData(0, 0, W, H).data, m = new Float32Array(cols * lins), pisca = new Uint8Array(cols * lins);
  for (let j = 0; j < lins; j++) {
    for (let i = 0; i < cols; i++) {
      let a = 0, b = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (((j * S + y) * W) + i * S + x) * 4; a += px[o]; b += px[o] - px[o + 2]; }
      m[j * cols + i] = a / (255 * S * S);
      if (b > 255 * S * S * 0.2) pisca[j * cols + i] = 1;
    }
  }
  return { tom: m, pisca };
}

// --- utilitários de desenho ---
const cinza = (v: number) => { const c = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgb(${c},${c},${c})`; };
function tom(g: G, v: number) { g.fillStyle = g.strokeStyle = cinza(v); }
// tinta de brilho que pisca (reflexo do sol na água): o canal azul zerado marca a célula
function cintila(g: G, v: number) { const c = Math.round(Math.max(0, Math.min(1, v)) * 255); g.fillStyle = g.strokeStyle = `rgb(${c},${c},0)`; }
function sorteio(s: number) {                     // aleatório com semente: a figura sai igual em toda visita
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// curva suave (Catmull-Rom) passando pelos pontos
function suave(pts: number[][], fechada = false, p = new Path2D()) {
  const n = pts.length, P = (i: number) => (fechada ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (fechada ? n : n - 1); i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  if (fechada) p.closePath();
  return p;
}
// contorno de um membro que afina: linha central de pontos [x, y, largura], pontas arredondadas
function tubo(pts: number[][]) {
  const e: number[][] = [], d: number[][] = [];
  const dir = (i: number) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
    return [dx / n, dy / n];
  };
  pts.forEach(([x, y, w], i) => { const [dx, dy] = dir(i); e.push([x - (dy * w) / 2, y + (dx * w) / 2]); d.push([x + (dy * w) / 2, y - (dx * w) / 2]); });
  const [fx, fy] = dir(pts.length - 1), [ix, iy] = dir(0), f = pts[pts.length - 1], o = pts[0];
  return suave([...e, [f[0] + fx * f[2] * 0.42, f[1] + fy * f[2] * 0.42], ...d.reverse(), [o[0] - ix * o[2] * 0.42, o[1] - iy * o[2] * 0.42]], true);
}
// relevo: as formas desenhadas em `desenhar` (máscara) ganham volume de verdade — a máscara é
// borrada até virar um campo de alturas, as normais saem do gradiente e a luz é calculada pixel a
// pixel (difusa vinda de cima à esquerda, brilho especular e um reflexo do mar pela direita).
// Um traço apagado (destination-out) entre duas partes vira um sulco que as separa.
function borrar(a: Float32Array, W: number, H: number, r: number) {
  const t = new Float32Array(a.length), n = 2 * r + 1;
  for (let passo = 0; passo < 3; passo++) {
    for (let y = 0; y < H; y++) {
      let s = 0; const o = y * W;
      for (let x = -r; x <= r; x++) s += a[o + Math.min(W - 1, Math.max(0, x))];
      for (let x = 0; x < W; x++) { t[o + x] = s / n; s += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += t[Math.min(H - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < H; y++) { a[y * W + x] = s / n; s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; }
    }
  }
  return a;
}
function relevo(g: G, desenhar: (m: G) => void, { raio = 3, amb = 0.34, dif = 0.72, brilho = 0.3, reflexo = 0.22, expReflexo = 3, luz = [-0.62, -0.6, 0.5] } = {}) {
  const W = g.canvas.width, H = g.canvas.height, T = g.getTransform();
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const m = cv.getContext("2d", { willReadFrequently: true })!;
  m.setTransform(T); m.lineCap = m.lineJoin = "round"; m.fillStyle = m.strokeStyle = "#fff";
  desenhar(m);
  const img = m.getImageData(0, 0, W, H), d = img.data, a = new Float32Array(W * H);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
  const rp = Math.max(1, Math.round(raio * Math.hypot(T.a, T.b))), h = borrar(Float32Array.from(a), W, H, rp);
  const K = rp * 2.2, nl = Math.hypot(...luz), L = luz.map((v) => v / nl);
  const Hm = [L[0], L[1], L[2] + 1], nh = Math.hypot(...Hm), R = [0.85, 0.1, 0.35], nr = Math.hypot(...R);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (a[i] <= 0) continue;
      const nx = -(h[i + 1] - h[i - 1]) * K, ny = -(h[i + W] - h[i - W]) * K, nn = Math.hypot(nx, ny, 1);
      const ld = (nx * L[0] + ny * L[1] + L[2]) / nn, hd = (nx * Hm[0] + ny * Hm[1] + Hm[2]) / nn / nh;
      const rd = (nx * R[0] + ny * R[1] + R[2]) / nn / nr;
      const v = amb + dif * Math.max(0, ld) + brilho * Math.max(0, hd) ** 24 + reflexo * Math.max(0, rd) ** expReflexo;
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.min(255, v * 255);
    }
  }
  m.putImageData(img, 0, 0);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.drawImage(cv, 0, 0); g.restore();
}
// num desenho de máscara: abre um sulco em volta da forma (separa da que está atrás) e a preenche
function sobrepor(m: Pintor, forma: Path2D, sulco: number) {
  m.globalCompositeOperation = "destination-out"; m.lineWidth = sulco; m.stroke(forma);
  m.globalCompositeOperation = "source-over"; m.fill(forma);
}
function traco(g: G, v: number, w: number, ...pts: number[]) {
  tom(g, v); g.lineWidth = w; g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke();
}
function gaivota(g: G, x: number, y: number, s: number, v: number) {         // um "m" aberto, asas arqueadas
  tom(g, v); g.lineWidth = s * 0.28;
  g.beginPath(); g.moveTo(x - s, y + s * 0.35);
  g.quadraticCurveTo(x - s * 0.55, y - s * 0.75, x, y + s * 0.2);
  g.quadraticCurveTo(x + s * 0.55, y - s * 0.75, x + s, y + s * 0.35); g.stroke();
}
// contorno escuro: apaga uma faixa em volta das formas para destacá-las do que está atrás
function contornar(g: G, desenhar: (m: Pintor) => void, larg: number) {
  g.save(); tom(g, 0); g.lineWidth = larg;
  const pinta: Pintor = { fill: (f: Path2D) => { g.fill(f); g.stroke(f); }, stroke: (f: Path2D) => g.stroke(f) };
  desenhar(pinta); g.restore();
}
// mar em perspectiva: fileiras de pontos cada vez mais espaçadas e grossas perto de quem olha,
// com o brilho modulado pelo marulho; sob o sol, um caminho de luz
function mar(g: G, cx: Quadro, hz: number, fundo: number, sol: { x: number } | null, extra: ((x: number, y: number, p: number, ondula: number) => number) | null, semente: number) {
  const rnd = sorteio(semente);
  for (let y = hz + 1; y < cx.y1 + 1; ) {
    const p = Math.max(0, (y - hz) / (fundo - hz)), lw = 0.55 + p * 0.45;
    const f1 = 1.3 / (0.2 + p * 1.25), ph = rnd() * 7, ph2 = rnd() * 7;
    for (let x = cx.x0; x < cx.x1; x += 0.7) {
      const ondula = Math.sin(x * f1 + ph + Math.sin(x * f1 * 0.23 + ph2) * 2.2) * 0.7 + Math.sin(x * f1 * 0.37 + ph2) * 0.3;
      let v = 0.1 + p * 0.1 + ondula * (0.24 + p * 0.22), raio = 0;
      if (sol) { raio = Math.exp(-(((x - sol.x) / (1.3 + p * 8)) ** 2)) * (0.3 + 0.7 * Math.max(0, ondula)); v += raio; }
      if (extra) v += extra(x, y, p, ondula);
      if (v < 0.14) continue;
      (raio > 0.3 ? cintila : tom)(g, v); g.fillRect(x, y - lw / 2, 0.72, lw);
    }
    y += 1 + p * 2.2;
  }
}

// JANGADA — a jangada de piúba do Mucuripe, de perfil, proa à direita, voltando no fim da tarde.
// Mastro perto da proa, inclinado para trás; retranca longa que passa da popa; vela latina
// triangular de pano em tiras; banco de vela, bolina, espeque com o samburá, banco do mestre
// e o remo de governo na popa.
function desenharJangada(g: G, cx: Quadro) {
  const HZ = 70, LUZ = [0.62, -0.62, 0.48];                 // o sol está à direita
  // céu: o sol baixo à frente da proa, cortado por faixas; nuvens finas; gaivotas
  const sol = { x: 87, y: 46.5, r: 7 };
  tom(g, 0.2); g.beginPath(); g.arc(sol.x, sol.y, sol.r * 1.6, 0, 7); g.fill();
  tom(g, 0); g.beginPath(); g.arc(sol.x, sol.y, sol.r * 1.32, 0, 7); g.fill();
  tom(g, 0.6); g.beginPath(); g.arc(sol.x, sol.y, sol.r, 0, 7); g.fill();
  tom(g, 0.8); g.beginPath(); g.arc(sol.x + 0.6, sol.y - 1.2, sol.r * 0.66, 0, 7); g.fill();
  tom(g, 0); for (let k = 0; k < 4; k++) g.fillRect(sol.x - 12, sol.y + 1.6 + k * 1.75, 24, 0.4 + k * 0.22);
  [[79, 33, 20], [88, 35.4, 14], [10, 39, 18], [16, 41.4, 12], [93, 27, 10]].forEach(([x, y, w]) => {
    tom(g, 0.2); g.lineWidth = 0.8; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x + w / 2, y); g.stroke();
  });
  gaivota(g, 17, 16, 3.6, 1); gaivota(g, 27, 10, 2.8, 0.8); gaivota(g, 9, 23.5, 2.3, 0.6); gaivota(g, 94, 15, 2, 0.6);

  // horizonte, jangadas ao longe, mar (com o reflexo da vela quebrado pelo marulho)
  tom(g, 0.4); g.fillRect(cx.x0, HZ - 0.3, cx.x1 - cx.x0, 0.6);
  tom(g, 0.6); g.fill(new Path2D("M6.4 69.8 L7.1 62.4 L3.3 69.3 Z")); tom(g, 0.4); g.fillRect(3.1, 69.6, 5, 0.8);
  tom(g, 0.4); g.fill(new Path2D("M-3 69.8 L-2.6 66 L-4.8 69.5 Z"));
  mar(g, cx, HZ, 100, sol, (x, y, p, o) => {
    if (y < 84) return 0;
    const t = (y - 84) / 14, a = 21 + t * 7, b = 66 - t * 24;
    return x > a && x < b ? (0.42 - t * 0.3) * (o > -0.2 ? 1 : 0.3) : 0;
  }, 7);

  // vela: testa presa ao mastro curvo, esteira na retranca, valuma com barriga
  const linhaMastro = [[61, 5], [64.4, 13], [67.6, 28], [70.2, 52], [71.3, 76.2]];
  const topo = [61.5, 7.4] as const, amura = [70.1, 63.2] as const, punho = [12, 55.4] as const, ctrl = [30.2, 24.6] as const;
  const vela = suave(linhaMastro.slice(0, 4).map(([x, y]) => [x - 0.55, y]).concat([[amura[0] - 0.5, amura[1]]]));
  vela.lineTo(punho[0], punho[1]);
  vela.quadraticCurveTo(ctrl[0], ctrl[1], topo[0], topo[1]); vela.closePath();
  g.save(); g.clip(vela);
  const pano = g.createLinearGradient(70, 40, 20, 46);                    // pano mais claro junto ao mastro
  pano.addColorStop(0, cinza(1)); pano.addColorStop(0.5, cinza(0.9)); pano.addColorStop(1, cinza(0.7));
  g.fillStyle = pano; g.fillRect(0, 0, 100, 100);
  g.globalCompositeOperation = "multiply";
  const barriga = g.createRadialGradient(40, 47, 1, 40, 47, 21);           // sombra da barriga da vela
  barriga.addColorStop(0, cinza(0.8)); barriga.addColorStop(1, cinza(1));
  g.fillStyle = barriga; g.fillRect(0, 0, 100, 100);
  tom(g, 0.72); g.lineWidth = 0.42;                                        // costuras das tiras de pano
  for (let k = 1; k < 12; k++) {
    const t = k / 12, a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t;
    const x = a * punho[0] + b * ctrl[0] + c * topo[0], y = a * punho[1] + b * ctrl[1] + c * topo[1];
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 70, y + 71); g.stroke();
  }
  g.globalCompositeOperation = "source-over";
  g.restore();
  g.save(); g.clip(vela);                                                   // reforços nos punhos
  tom(g, 1); g.beginPath(); g.arc(...topo, 4, 0, 7); g.fill();
  tom(g, 0.8); g.beginPath(); g.arc(...punho, 3.2, 0, 7); g.fill();
  g.restore();
  tom(g, 1); g.lineWidth = 0.7;                                            // tralha da valuma
  g.beginPath(); g.moveTo(...punho); g.quadraticCurveTo(...ctrl, ...topo); g.stroke();

  // retranca: do pé do mastro até além da popa, subindo um pouco
  traco(g, 1, 1.05, amura[0] + 0.5, amura[1] + 0.25, punho[0] - 1.4, punho[1] - 0.2);
  // mastro: curvo, inclinado para trás, mais grosso no pé
  const mastro = tubo(linhaMastro.map(([x, y], i) => [x, y, [0.6, 0.8, 1, 1.25, 1.5][i]]).reverse());
  tom(g, 1); g.fill(mastro);
  tom(g, 0.6); g.save(); g.clip(mastro); g.translate(-0.55, 0); g.fill(mastro); g.restore();  // lado da sombra
  tom(g, 1); g.fill(new Path2D("M61.2 5.3 L54.4 3.6 L56 5.6 L54.8 7.6 Z")); // bandeirola no tope

  // casco: duas fiadas de toras roliças; a proa se ergue e as toras se juntam numa ponta
  const deck = (x: number) => 76.2 - Math.max(0, (x - 76) / 13) ** 2 * 3.4;
  const fundoCasco = (x: number) => 83.2 - Math.max(0, (x - 74) / 15) ** 2 * 4.8;
  const meioCasco = (x: number) => (deck(x) + fundoCasco(x)) / 2;
  const tora = (f: (x: number) => number, x0: number, x1: number, w0: number) => {
    const pts: number[][] = [];
    for (let x = x0; x <= x1; x += 4) pts.push([x, f(x), w0 * (x > 80 ? 1 - ((x - 80) / (x1 - 80)) * 0.45 : 1)]);
    return tubo(pts);
  };
  const toraBaixo = tora((x) => (meioCasco(x) + fundoCasco(x)) / 2 - 0.15, 21, 89, 3.6);
  const toraCima = tora((x) => (deck(x) + meioCasco(x)) / 2 + 0.1, 21, 91, 3.6);
  relevo(g, (m) => { m.fill(toraBaixo); sobrepor(m, toraCima, 0.45); }, { raio: 1.1, amb: 0.3, dif: 0.8, luz: LUZ, reflexo: 0.1 });
  for (const [yy, r] of [[deck(21) + 1.8, 1.75], [meioCasco(21) + 1.75, 1.75]]) {   // as pontas cortadas das toras, na popa
    tom(g, 0.8); g.beginPath(); g.ellipse(20.6, yy, r * 0.6, r, 0, 0, 7); g.fill();
    tom(g, 0.4); g.beginPath(); g.ellipse(20.7, yy, r * 0.22, r * 0.4, 0, 0, 7); g.fill();
  }

  // no convés: banco de vela, bolina, espeque com o samburá, rolo de linha, banco do mestre
  tom(g, 1); g.fillRect(65.8, 71.4, 9.4, 1.1);
  tom(g, 0.6); g.fillRect(66.5, 72.5, 0.9, deck(67) - 72.5); g.fillRect(73.9, 72.5, 0.9, deck(74) - 72.5);
  tom(g, 0.8); g.fillRect(56.4, 69.4, 1.9, deck(57) - 69.4);
  traco(g, 0.8, 0.85, 44.2, deck(44), 44.2, 62.4);
  traco(g, 0.8, 0.8, 41.4, 63.2, 47, 62);
  traco(g, 0.6, 0.4, 44.2, 62.8, 44.2, 66.4);
  const samb = suave([[42.2, 66.4], [46.2, 66.3], [46.9, 69.4], [45.8, 72.2], [42.8, 72.3], [41.5, 69.4]], true);
  relevo(g, (m) => m.fill(samb), { raio: 0.8, amb: 0.25, dif: 0.7, luz: LUZ });
  tom(g, 0.2); g.lineWidth = 0.3;
  for (let y = 67.8; y < 72.4; y += 1.25) { g.beginPath(); g.moveTo(41.6, y); g.lineTo(46.8, y); g.stroke(); }
  tom(g, 0.6); g.beginPath(); g.ellipse(36, deck(36) - 1, 2.4, 1.15, 0, 0, 7); g.fill();
  tom(g, 0.2); g.beginPath(); g.ellipse(36, deck(36) - 1, 1, 0.45, 0, 0, 7); g.fill();
  tom(g, 0.8); g.fillRect(22.6, 72.6, 7.6, 1);
  tom(g, 0.4); g.fillRect(23.3, 73.6, 0.8, deck(23) - 73.6); g.fillRect(29, 73.6, 0.8, deck(29) - 73.6);

  // remo de governo: cabo saindo da mão do mestre, pá larga entrando na água
  const remo = tubo([[21, 68.6, 0.85], [17.6, 76, 0.9], [15.6, 80.6, 1.1], [14.2, 83.4, 2.4], [12.8, 86.6, 2.8], [12.2, 88.2, 2.4]]);
  relevo(g, (m) => m.fill(remo), { raio: 0.6, amb: 0.4, dif: 0.7, luz: LUZ });

  // gente: o mestre sentado na popa, com o remo e a escota; o proeiro de pé, a mão no mastro
  traco(g, 0.6, 0.4, punho[0] + 0.3, punho[1] + 0.4, 32, 66.2);           // escota
  function jangadeiro(x: number, y: number, s: number, partes: number[][][], cabeca: number[]) {
    const T = (pts: number[][]) => tubo(pts.map(([px, py, w]) => [x + px * s, y + py * s, w * s]));
    const formas = partes.map(T);
    const desenha = (m: Pintor) => formas.forEach((f, i) => (i ? sobrepor(m, f, 0.3) : m.fill(f)));
    contornar(g, desenha, 0.9);
    relevo(g, desenha, { raio: 0.45, amb: 0.3, dif: 0.75, luz: LUZ, brilho: 0.2 });
    const hx = x + cabeca[0] * s, hy = y + cabeca[1] * s;
    tom(g, 0); g.beginPath(); g.arc(hx, hy, 1.05 * s + 0.4, 0, 7); g.fill();
    tom(g, 0.6); g.beginPath(); g.arc(hx, hy, 0.95 * s, 0, 7); g.fill();          // cabeça
    tom(g, 0.4); g.beginPath(); g.arc(hx - 0.25 * s, hy + 0.2 * s, 0.7 * s, 0, 7); g.fill(); // rosto na sombra da aba
    tom(g, 0); g.beginPath(); g.ellipse(hx, hy - 0.8 * s, 2.9 * s, 0.75 * s, 0, 0, 7); g.fill();
    tom(g, 1); g.beginPath(); g.ellipse(hx, hy - 0.8 * s, 2.6 * s, 0.48 * s, 0, 0, 7); g.fill();       // aba do chapéu de palha
    tom(g, 0.8); g.beginPath(); g.ellipse(hx, hy - 1.15 * s, 1.25 * s, 1.1 * s, 0, Math.PI, 0); g.fill(); // copa
    tom(g, 0.4); g.fillRect(hx - 1.25 * s, hy - 1.35 * s, 2.5 * s, 0.32 * s);                            // fita
  }
  jangadeiro(25.6, 72.6, 1.6, [
    [[0.2, -0.1, 1.9], [2.6, -0.5, 1.6], [3.3, 1.6, 1.25], [3.5, 2.6, 1.1]],     // pernas
    [[0, -0.2, 2.3], [0.25, -2.6, 2.4], [0.6, -5, 2]],                           // tronco
    [[0.3, -4.6, 0.9], [-1.2, -3.2, 0.8], [-2.9, -2.5, 0.7]],                    // braço no remo
    [[0.7, -4.6, 0.9], [2.4, -3.8, 0.8], [3.9, -4.1, 0.7]],                      // braço na escota
  ], [0.95, -6.3]);
  jangadeiro(59.4, deck(59.4) - 0.2, 1.5, [
    [[0, -0.8, 1.9], [2.4, -2.6, 1.5], [3.6, -0.2, 1.2], [4.6, 0, 1]],          // pernas dobradas, sentado no convés
    [[0, -0.8, 2.3], [0.1, -3.4, 2.4], [0.4, -5.8, 2]],                         // tronco
    [[0.5, -5.4, 0.9], [2, -4.4, 0.8], [3.4, -3.4, 0.7]],                       // braço no joelho
    [[0.2, -5.4, 0.9], [-0.9, -3.8, 0.8], [-0.4, -2.2, 0.7]],                   // braço apoiado
  ], [0.7, -7.1]);

  // espuma: a água lava as toras, a proa abre um bigode branco, a popa deixa esteira
  const rnd = sorteio(31);
  for (let k = 0; k < 360; k++) {
    const x = 12 + rnd() * 84, base = x < 21 ? 82.4 : x > 90 ? 78.6 : fundoCasco(x) - 0.4;
    const solta = x > 84 ? 1.8 : x < 24 ? 1.4 : 0.6;
    const y = base - 0.4 + (rnd() ** 2) * 3 * solta;
    tom(g, [0.6, 0.8, 1, 1][Math.floor(rnd() * 4)]); g.fillRect(x, y, 0.5 + rnd() * 1.3, 0.45 + rnd() * 0.3);
  }
  tom(g, 1); g.lineWidth = 0.8;
  g.beginPath(); g.moveTo(91, 74.8); g.quadraticCurveTo(94, 78, 100.5, 78.8); g.stroke();      // bigode de proa
  tom(g, 0.8); g.lineWidth = 0.6;
  g.beginPath(); g.moveTo(88.6, 78.6); g.quadraticCurveTo(94, 80.8, cx.x1, 81.3); g.stroke();
  tom(g, 0.8); g.lineWidth = 0.6;                                                            // esteira
  g.beginPath(); g.moveTo(19.6, 83); g.quadraticCurveTo(10, 84.2, cx.x0, 84); g.stroke();
  tom(g, 0.6);
  g.beginPath(); g.moveTo(20.6, 84.2); g.quadraticCurveTo(12, 86.8, cx.x0 + 2, 87.8); g.stroke();
}

// IRACEMA GUARDIÃ — a escultura de Zenon Barreto (1996) no calçadão da Praia de Iracema:
// a índia ajoelhada sobre uma perna, braços erguidos segurando no alto o grande arco que
// quase fecha um círculo em volta dela; pedestal de granito em tronco de pirâmide; ao fundo,
// o mar à esquerda e os prédios da Beira-Mar à direita, com as janelas acendendo.
// Desenhada nas coordenadas de uma foto de referência (x 0–1000, y 0–665) e encaixada na caixa 0–100.
function desenharIracema(g: G, cx: Quadro) {
  const s = 100 / 545, X0 = 452, Y0 = 22;
  g.save(); g.translate(50 - X0 * s, -Y0 * s); g.scale(s, s);
  const ix0 = X0 + (cx.x0 - 50) / s, ix1 = X0 + (cx.x1 - 50) / s, iy1 = Y0 + cx.y1 / s, rnd = sorteio(11);
  const HZ = 468, CHAO = 560;
  [[640, 96, 16, 1], [690, 140, 12, 0.8], [598, 156, 10, 0.6], [292, 122, 10, 0.4]].forEach(([x, y, w, v]) => gaivota(g, x, y, w, v));
  [[620, 200, 110], [660, 214, 70], [230, 300, 70]].forEach(([x, y, w]) => {
    tom(g, 0.2); g.lineWidth = 5; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x + w / 2, y); g.stroke();
  });

  // horizonte: o mar e, lá longe, a ponta do Mucuripe
  tom(g, 0.4); g.fillRect(ix0, HZ - 2, 340 - ix0, 4);
  for (let x = ix0 + 4; x < 258; x += 8 + rnd() * 9) { const h = 5 + rnd() * 15; tom(g, 0.2); g.fillRect(x, HZ - h, 5 + rnd() * 5, h); }
  for (let y = HZ + 6, k = 0; y < 512; y += 5 + k * 1.5, k++) {
    for (let x = ix0 - rnd() * 30; x < 340; x += 22 + rnd() * 30) {
      const v = k < 2 ? 0.2 : rnd() < 0.2 ? 0.6 : 0.4; (v > 0.5 ? cintila : tom)(g, v); g.lineWidth = 3 + k * 0.4;
      const c = 10 + rnd() * 14 + k * 4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + c / 2, y - 2 - k * 0.4, x + c, y); g.stroke();
    }
  }
  // prédios da Beira-Mar ao entardecer: torres escuras desenhadas pela platibanda, pela quina
  // que pega o último sol e pela grade de janelas (as mais próximas mais acesas)
  const predios = [[586, 392, 40, 0], [620, 300, 48, 1], [668, 236, 56, 1], [724, 318, 46, 0], [770, 270, 56, 1]];
  for (const [x, topo, w, perto] of predios) {
    if (x > ix1) continue;
    tom(g, 0); g.fillRect(x - 4, topo - 6, w + 8, 516 - topo + 6);         // apaga o que está atrás
    tom(g, perto ? 0.8 : 0.6); g.fillRect(x, topo - 5, w, 5);                 // platibanda
    tom(g, perto ? 0.6 : 0.4); g.fillRect(x, topo, 4, 516 - topo);            // quina ao sol
    for (let y = topo + 10; y < 506; y += 12) {
      for (let xx = x + 9; xx < x + w - 4; xx += 10) {
        const acesa = rnd(); tom(g, acesa < 0.16 ? (perto ? 1 : 0.8) : acesa < 0.6 ? 0.2 : 0); g.fillRect(xx, y, 5, 6);
      }
    }
  }
  // coqueiros do calçadão
  [[598, 500, 82, -0.16], [700, 502, 96, 0.12]].forEach(([x, y, h, inc]) => {
    const tx = x + h * inc, ty = y - h;
    tom(g, 0.4); g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + h * inc * 0.2, y - h * 0.6, tx, ty); g.stroke();
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + (k - 4) * 0.42 + (rnd() - 0.5) * 0.2, L = h * (0.44 + rnd() * 0.14);
      const ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.5 + L * 0.46;
      tom(g, k % 3 ? 0.4 : 0.6); g.lineWidth = 4;
      g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * L * 0.6, ty + Math.sin(a) * L * 0.6 - 5, ex, ey); g.stroke();
    }
  });
  // guarda-corpo, mureta de azulejo e o chão do calçadão em perspectiva
  tom(g, 0.6); g.fillRect(ix0, 484, ix1 - ix0, 4);
  tom(g, 0.4); for (let x = ix0 - (ix0 % 52); x < ix1; x += 52) g.fillRect(x, 488, 3, 28);
  tom(g, 0.4); g.fillRect(ix0, 500, ix1 - ix0, 3);
  tom(g, 0.8); g.fillRect(ix0, 516, ix1 - ix0, 6);
  tom(g, 0.2); g.fillRect(ix0, 522, ix1 - ix0, 20);
  tom(g, 0); for (let x = ix0 - (ix0 % 15); x < ix1; x += 15) g.fillRect(x, 522, 4, 20);
  tom(g, 0.4); g.fillRect(ix0, 542, ix1 - ix0, 3);
  tom(g, 0.2); for (let y = CHAO + 10, k = 0; y < iy1; y += 12 + k * 6, k++) g.fillRect(ix0, y, ix1 - ix0, 3);

  // pedestal: tronco de pirâmide de granito escuro em placas, aresta esquerda ao sol, placa de bronze
  const ped = new Path2D(`M330 383 L620 383 L685 ${CHAO} L258 ${CHAO} Z`);
  g.save(); g.clip(ped);
  tom(g, 0.2); g.fill(ped);
  tom(g, 0.4); g.beginPath(); g.moveTo(330, 383); g.lineTo(258, CHAO); g.lineTo(316, CHAO); g.lineTo(378, 383); g.fill(); // a face pega luz à esquerda
  for (let k = 0; k < 520; k++) { tom(g, rnd() < 0.75 ? 0.4 : 0.6); g.fillRect(258 + rnd() * 430, 383 + rnd() * 180, 4, 4); } // grão do granito
  tom(g, 0); for (let y = 442; y < CHAO; y += 59) g.fillRect(200, y, 540, 4);    // juntas das placas
  g.lineWidth = 4;
  for (let x = 346; x < 640; x += 82) { g.beginPath(); g.moveTo(x, 383); g.lineTo(x + (x - 470) * 0.26, CHAO); g.stroke(); }
  g.restore();
  tom(g, 1); g.lineWidth = 6; g.beginPath(); g.moveTo(330, 385); g.lineTo(259, CHAO); g.stroke();
  tom(g, 0.8); g.lineWidth = 5; g.beginPath(); g.moveTo(330, 385); g.lineTo(620, 385); g.stroke();
  tom(g, 0.6); g.lineWidth = 4; g.beginPath(); g.moveTo(620, 385); g.lineTo(685, CHAO); g.stroke();
  tom(g, 0); g.fillRect(426, 416, 96, 64);                                         // placa
  tom(g, 0.8); g.lineWidth = 4; g.strokeRect(431, 421, 86, 54);
  tom(g, 0.6); for (let k = 0; k < 4; k++) g.fillRect(470, 432 + k * 10, 38 - (k % 2) * 12, 4);
  tom(g, 0.6); g.beginPath(); g.arc(451, 448, 10, 0, 7); g.fill();
  tom(g, 0.6); g.fillRect(ix0, CHAO, ix1 - ix0, 4);

  // o arco: quase um círculo, do pé da índia até acima das mãos
  const arco = new Path2D();
  arco.arc(380, 210, 170, 1.62, Math.PI * 1.56);
  arco.bezierCurveTo(470, 42, 505, 52, 532, 72);
  arco.lineTo(566, 106);
  const LUZ = [-0.7, -0.5, 0.5];
  relevo(g, (m) => { m.lineWidth = 11; m.stroke(arco); }, { raio: 3, amb: 0.5, dif: 0.8, luz: LUZ, brilho: 0.4 });

  // corpo: as partes vão de trás para frente; um sulco separa cada uma da que está atrás.
  // O relevo arredonda tudo como bronze polido, com luz da esquerda (o sol sobre o mar).
  const partes = [
    tubo([[540, 367, 12], [500, 372, 15], [458, 373, 19], [428, 371, 22]]),                 // canela de trás, no chão
    suave([[541, 377], [547, 356], [557, 358], [557, 381]], true),                          // pé de trás
    tubo([[475, 300, 40], [452, 330, 32], [432, 355, 25], [424, 370, 22]]),                 // coxa de trás
    tubo([[527, 76, 9], [524, 110, 11], [523, 142, 14], [516, 172, 18]]),                   // braço de trás, esticado
    suave([[486, 166], [520, 162], [530, 186], [522, 214], [503, 236], [491, 262], [488, 290], [478, 312],
      [455, 312], [438, 280], [442, 256], [452, 236], [460, 214], [468, 196], [474, 180]], true), // tronco
    suave([[473, 183], [461, 189], [455, 198], [462, 207], [477, 207]], true),              // seio
    tubo([[458, 270, 46], [420, 252, 34], [385, 243, 26], [366, 245, 24]]),                 // coxa da frente
    tubo([[369, 251, 23], [380, 296, 19], [392, 336, 15], [400, 364, 12]]),                 // canela da frente
    tubo([[404, 372, 11], [388, 376, 9], [372, 378, 7]]),                                   // pé da frente
    tubo([[522, 76, 9], [500, 87, 10], [482, 98, 12], [472, 120, 12], [484, 150, 14], [500, 168, 16]]), // braço da frente, dobrado
    suave([[468, 128], [492, 127], [507, 145], [510, 172], [503, 198], [494, 186], [494, 163], [484, 148], [466, 141]], true), // cabelo preso, caindo na nuca
    suave([[476, 136], [493, 140], [499, 155], [494, 170], [477, 177], [462, 171], [458, 164], [455, 159], [451, 153], [457, 147], [462, 139]], true), // rosto de perfil, voltado para o mar
    suave([[512, 63], [530, 59], [541, 72], [534, 87], [516, 87], [507, 76]], true),        // mãos no arco
  ];
  const corpo = (m: Pintor) => partes.forEach((f, i) => (i ? sobrepor(m, f, 3.2) : m.fill(f)));
  relevo(g, corpo, { raio: 7, amb: 0.42, dif: 0.86, luz: LUZ, brilho: 0.45, reflexo: 0.5, expReflexo: 2 });
  g.restore();
}

export const CENAS: { nome: string; desenho?: Desenho }[] = [
  { nome: "Fortaleza" },
  { nome: "Jangada", desenho: desenharJangada },
  { nome: "Iracema Guardiã", desenho: desenharIracema },
];
