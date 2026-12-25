import type { Ciclo } from "./ciclo";
import type { FormaBairro } from "./dados/tipos";
import { movimentoReduzido } from "./dom";
import { malhaPlana } from "./geo";
import { curva, ms } from "./movimento";

/* A cidade desenhada em pixels: uma grade sobre o mapa, em que cada célula pertence a um bairro e o tamanho e o brilho
   seguem um valor de 0 a 1. O valor pode mudar a qualquer momento (alvo), e os pixels migram até ele numa onda. */
interface Celula { x: number; y: number; id: number; t: number; de: number; alvo: number; inicio: number; ruido: number }
export interface Onda { origem?: [number, number]; espalhar?: number }

export function cidadePixels(ciclo: Ciclo, tela: HTMLCanvasElement, formas: FormaBairro[], lado: (largura: number) => number) {
  const REDUZIR = movimentoReduzido(), DUR = ms("lenta"), entrar = curva("entrar");
  const ctx = tela.getContext("2d")!;
  const { BB, bairroEm } = malhaPlana(formas);
  let celulas: Celula[] = [], grade: { lado: number; cols: number; lins: number; ids: Int16Array } | null = null;
  let valores = new Map<number, number>();
  let rodando = false, visivel = true, foco: number | null = null, largura = 0, altura = 0;

  function montar() {
    const r = tela.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = r.width; altura = r.height;
    tela.width = Math.round(largura * dpr); tela.height = Math.round(altura * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const l = lado(largura), pad = 12, w = largura - 2 * pad, h = altura - 2 * pad;
    const esc = Math.min(w / (BB[2] - BB[0]), h / (BB[3] - BB[1]));
    const ox = pad + (w - (BB[2] - BB[0]) * esc) / 2, oy = pad + (h - (BB[3] - BB[1]) * esc) / 2;
    const cols = Math.floor(largura / l), lins = Math.floor(altura / l);
    const antigas = new Map(celulas.map((c) => [c.id, c.t]));
    grade = { lado: l, cols, lins, ids: new Int16Array(cols * lins).fill(-1) };
    celulas = [];
    for (let j = 0; j < lins; j++) for (let i = 0; i < cols; i++) {
      const id = bairroEm(BB[0] + (i * l + l / 2 - ox) / esc, BB[3] - (j * l + l / 2 - oy) / esc);
      if (id == null) continue;
      grade.ids[j * cols + i] = id;
      const t = antigas.get(id) ?? 0;
      celulas.push({ x: i * l, y: j * l, id, t, de: t, alvo: valores.get(id) ?? 0, inicio: 0, ruido: Math.random() });
    }
    alvo(valores, { origem: [0.5, 0.45], espalhar: 1300 }); // a primeira entrada nasce do centro para fora
  }

  /** valores: id do bairro -> 0 a 1; origem: ponto da tela (0 a 1) de onde a onda parte */
  function alvo(novos: Map<number, number>, { origem = [0.5, 0.5], espalhar = 700 }: Onda = {}) {
    valores = new Map(novos);
    const agora = performance.now(), ox = origem[0] * largura, oy = origem[1] * altura, diag = Math.hypot(largura, altura) || 1;
    for (const c of celulas) {
      c.de = c.t;
      c.alvo = valores.get(c.id) ?? 0;
      c.inicio = REDUZIR ? 0 : agora + (Math.hypot(c.x - ox, c.y - oy) / diag) * espalhar + c.ruido * 160;
    }
    ligar();
  }

  function desenhar(agora: number) {
    ctx.clearRect(0, 0, largura, altura);
    if (!grade) return;
    const l = grade.lado, varre = REDUZIR ? -1e9 : ((agora / 7000) % 1) * (largura + 240) - 120;
    for (const c of celulas) {
      const k = REDUZIR ? 1 : Math.min(1, Math.max(0, (agora - c.inicio) / DUR));
      c.t = c.de + (c.alvo - c.de) * entrar(k);
      const emFoco = foco === c.id, brilho = Math.exp(-(((c.x - varre) / 46) ** 2));
      const tam = emFoco ? l - 1 : l * (0.16 + 0.7 * c.t + 0.16 * brilho);
      if (tam < 0.6) continue;
      ctx.fillStyle = `rgba(255,255,255,${emFoco ? 1 : Math.min(1, 0.22 + 0.72 * c.t + 0.25 * brilho)})`;
      ctx.fillRect(c.x + (l - tam) / 2, c.y + (l - tam) / 2, tam, tam);
    }
  }
  function laco(agora: number) {
    if (!visivel || ciclo.signal.aborted) { rodando = false; return; }
    desenhar(agora);
    if (REDUZIR) { rodando = false; return; }
    requestAnimationFrame(laco);
  }
  function ligar() { if (!rodando) { rodando = true; requestAnimationFrame(laco); } }

  const io = new IntersectionObserver((ents) => { visivel = ents[0].isIntersecting; if (visivel) ligar(); });
  io.observe(tela);
  ciclo.aoEncerrar(() => io.disconnect());

  return {
    montar, alvo,
    idEm(cx: number, cy: number): number | null {
      if (!grade) return null;
      const r = tela.getBoundingClientRect();
      const i = Math.floor((cx - r.left) / grade.lado), j = Math.floor((cy - r.top) / grade.lado);
      const id = i >= 0 && j >= 0 && i < grade.cols && j < grade.lins ? grade.ids[j * grade.cols + i] : -1;
      return id >= 0 ? id : null;
    },
    focar(id: number | null) { foco = id; if (REDUZIR) desenhar(performance.now()); },
  };
}
