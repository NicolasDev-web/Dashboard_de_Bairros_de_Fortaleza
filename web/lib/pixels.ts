import type { Ciclo } from "./ciclo";
import type { FormaBairro } from "./dados/tipos";
import { movimentoReduzido } from "./dom";
import { caixa, malhaPlana } from "./geo";
import { curva, ms } from "./movimento";

/* A cidade desenhada em pixels: uma grade sobre o mapa, em que cada célula pertence a um bairro. O tamanho e o brilho
   seguem um valor de 0 a 1; os bairros "cheios" fecham a célula inteira e viram uma mancha branca. Os dois podem mudar a
   qualquer momento (alvo), e os pixels migram até lá numa onda. Parada, a cidade não gasta quadro nenhum. */
interface Celula { x: number; y: number; id: number; t: number; de: number; alvo: number; c: number; deC: number; alvoC: number; inicio: number; ruido: number }
export interface Onda {
  /** ponto da tela (0 a 1) de onde a onda parte */
  origem?: [number, number];
  /** ms até a onda chegar ao outro lado */
  espalhar?: number;
  cheios?: Iterable<number>;
}

export function cidadePixels(ciclo: Ciclo, tela: HTMLCanvasElement, formas: FormaBairro[], lado: (largura: number) => number) {
  const REDUZIR = movimentoReduzido(), DUR = ms("lenta"), suave = curva("entrar");
  const ctx = tela.getContext("2d")!;
  const { BB, bairroEm } = malhaPlana(formas);
  let celulas: Celula[] = [], grade: { lado: number; cols: number; lins: number; ids: Int16Array } | null = null;
  let valores = new Map<number, number>(), cheios = new Set<number>();
  let recorte: [number, number, number, number] = BB;
  let rodando = false, visivel = true, foco: number | null = null, largura = 0, altura = 0;

  function montar(espalhar = 900) {
    const r = tela.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = r.width; altura = r.height;
    tela.width = Math.round(largura * dpr); tela.height = Math.round(altura * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const l = lado(largura), pad = 12, w = largura - 2 * pad, h = altura - 2 * pad;
    const Q = recorte, esc = Math.min(w / (Q[2] - Q[0]), h / (Q[3] - Q[1]));
    const ox = pad + (w - (Q[2] - Q[0]) * esc) / 2, oy = pad + (h - (Q[3] - Q[1]) * esc) / 2;
    const cols = Math.floor(largura / l), lins = Math.floor(altura / l);
    const antigas = new Map(celulas.map((c) => [c.id, c]));
    grade = { lado: l, cols, lins, ids: new Int16Array(cols * lins).fill(-1) };
    celulas = [];
    for (let j = 0; j < lins; j++) for (let i = 0; i < cols; i++) {
      const id = bairroEm(Q[0] + (i * l + l / 2 - ox) / esc, Q[3] - (j * l + l / 2 - oy) / esc);
      if (id == null) continue;
      grade.ids[j * cols + i] = id;
      const t = antigas.get(id)?.t ?? 0, c = antigas.get(id)?.c ?? 0;
      celulas.push({ x: i * l, y: j * l, id, t, de: t, alvo: t, c, deC: c, alvoC: c, inicio: 0, ruido: Math.random() });
    }
    alvo(valores, { origem: [0.5, 0.45], espalhar, cheios }); // a primeira entrada nasce do centro para fora
  }

  /** valores: id do bairro -> 0 a 1 */
  function alvo(novos: Map<number, number>, onda: Onda = {}) {
    const { origem = [0.5, 0.5], espalhar = 400 } = onda;
    valores = new Map(novos); cheios = new Set(onda.cheios ?? []);
    const agora = performance.now(), ox = origem[0] * largura, oy = origem[1] * altura, diag = Math.hypot(largura, altura) || 1;
    for (const c of celulas) {
      c.de = c.t; c.deC = c.c;
      c.alvo = valores.get(c.id) ?? 0;
      c.alvoC = cheios.has(c.id) ? 1 : 0;
      c.inicio = REDUZIR ? 0 : agora + (Math.hypot(c.x - ox, c.y - oy) / diag + c.ruido * 0.2) * espalhar;
    }
    ligar();
  }

  /** devolve se ainda há pixel a caminho */
  function desenhar(agora: number): boolean {
    ctx.clearRect(0, 0, largura, altura);
    if (!grade) return false;
    const l = grade.lado;
    let andando = false;
    for (const c of celulas) {
      const k = REDUZIR ? 1 : Math.min(1, Math.max(0, (agora - c.inicio) / DUR));
      if (k < 1) andando = true;
      const s = suave(k), emFoco = foco === c.id;
      c.t = c.de + (c.alvo - c.de) * s;
      c.c = c.deC + (c.alvoC - c.deC) * s;
      const tam = emFoco ? l - 1 : l * (0.18 + 0.6 * c.t + (0.82 - 0.6 * c.t) * c.c);
      ctx.fillStyle = `rgba(255,255,255,${emFoco ? 1 : 0.28 + 0.52 * c.t + (0.72 - 0.52 * c.t) * c.c})`;
      ctx.fillRect(c.x + (l - tam) / 2, c.y + (l - tam) / 2, tam, tam);
    }
    return andando;
  }
  function laco(agora: number) {
    if (!visivel || ciclo.signal.aborted || !desenhar(agora)) { rodando = false; return; }
    requestAnimationFrame(laco);
  }
  function ligar() { if (!rodando) { rodando = true; requestAnimationFrame(laco); } }

  const io = new IntersectionObserver((ents) => { visivel = ents[0].isIntersecting; if (visivel) ligar(); });
  io.observe(tela);
  ciclo.aoEncerrar(() => io.disconnect());

  /** aproxima a cidade até estes bairros, sem passar de `minimo` da largura dela; lista vazia = cidade inteira. Pede montar() */
  function enquadrar(ids: number[], minimo = 0.5) {
    const suas = formas.filter((f) => ids.includes(f.properties.id));
    if (!suas.length) { recorte = BB; return; }
    const kx = Math.cos((-3.78 * Math.PI) / 180), c = caixa(suas.flatMap((f) => f.geometry.coordinates[0].map(([lo, la]) => [lo * kx, la])));
    const L = BB[2] - BB[0], A = BB[3] - BB[1], k = Math.min(1, Math.max(minimo, ((c[2] - c[0]) / L) * 1.3, ((c[3] - c[1]) / A) * 1.3));
    const meio = (a: number, b: number, de: number, ate: number, tam: number) => Math.max(de, Math.min(ate - tam, (a + b) / 2 - tam / 2));
    const x = meio(c[0], c[2], BB[0], BB[2], L * k), y = meio(c[1], c[3], BB[1], BB[3], A * k);
    recorte = [x, y, x + L * k, y + A * k];
  }

  return {
    montar, alvo, enquadrar,
    idEm(cx: number, cy: number): number | null {
      if (!grade) return null;
      const r = tela.getBoundingClientRect();
      const i = Math.floor((cx - r.left) / grade.lado), j = Math.floor((cy - r.top) / grade.lado);
      const id = i >= 0 && j >= 0 && i < grade.cols && j < grade.lins ? grade.ids[j * grade.cols + i] : -1;
      return id >= 0 ? id : null;
    },
    /** um ponto dentro do bairro, em pixels da tela: a célula mais perto do meio dele */
    centro(id: number): [number, number] | null {
      const suas = celulas.filter((c) => c.id === id);
      if (!grade || !suas.length) return null;
      const mx = suas.reduce((s, c) => s + c.x, 0) / suas.length, my = suas.reduce((s, c) => s + c.y, 0) / suas.length;
      const m = suas.reduce((a, c) => (Math.hypot(c.x - mx, c.y - my) < Math.hypot(a.x - mx, a.y - my) ? c : a));
      return [m.x + grade.lado / 2, m.y + grade.lado / 2];
    },
    focar(id: number | null) { if (id !== foco) { foco = id; ligar(); } },
  };
}
