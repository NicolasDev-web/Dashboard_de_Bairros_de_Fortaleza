import type { Ciclo } from "../ciclo";
import { BAIRROS, FORMAS, POR_ID } from "../dados/bairros";
import { el, movimentoReduzido, porId } from "../dom";
import { nf0 } from "../formato";
import { malhaPlana } from "../geo";
import { CENAS, rasterizar, tomDaCelula, TONS } from "./figuras";
import { indice, type Pesos } from "./indicadores";

/* A abertura alterna entre figuras feitas dos mesmos pixels: o mapa, a jangada e a Iracema Guardiã. Cada célula guarda o
   tamanho e a opacidade que tem em cada figura; na troca, os pixels migram de uma para a outra numa onda. */
interface Celula { x: number; y: number; id: number; tam: Float32Array; alfa: Float32Array; atraso: number; pisca: number; fase: number }
const DUR_PIXEL = 700, PAUSA_MAPA = 6500, PAUSA_FIGURA = 4200;

export function criarAbertura(ciclo: Ciclo, pesos: Pesos, aoEscolher: (id: number) => void) {
  const REDUZIR = movimentoReduzido();
  const tela = porId<HTMLCanvasElement>("cidade"), ctx = tela.getContext("2d")!, tag = porId("cidade-tag");
  const { BB, bairroEm } = malhaPlana(FORMAS);
  let celulas: Celula[] = [], grade = { lado: 1, cols: 0, lins: 0, ids: new Int16Array(0) };
  let largura = 0, altura = 0, rodando = false, visivel = true, emFoco: number | null = null;
  let cena = 0, deCena = -1, tTroca = 0, tFim = 0, estavel = false;

  function montar() {
    const r = tela.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = r.width; altura = r.height;
    tela.width = Math.round(largura * dpr); tela.height = Math.round(altura * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const lado = largura < 520 ? 4 : 5; // grade fina: as figuras precisam de ~120 linhas para ter rosto, cordas e costuras
    const pad = 12, w = largura - 2 * pad, h = altura - 2 * pad - 24;
    const esc = Math.min(w / (BB[2] - BB[0]), h / (BB[3] - BB[1]));
    const ox = pad + (w - (BB[2] - BB[0]) * esc) / 2, oy = pad + (h - (BB[3] - BB[1]) * esc) / 2;
    const notas = BAIRROS.map((p) => indice(p, pesos)), nmin = Math.min(...notas), nmax = Math.max(...notas);
    const cols = Math.floor(largura / lado), lins = Math.floor(altura / lado);
    grade = { lado, cols, lins, ids: new Int16Array(Math.max(0, cols * lins)).fill(-1) };
    celulas = [];
    if (!cols || lins < 4) return;
    // com movimento reduzido as figuras só aparecem se a pessoa pedir, mas precisam estar prontas
    const mascaras = CENAS.map((c) => (c.desenho ? rasterizar(c.desenho, cols, lins - 3) : null));
    for (let j = 0; j < lins; j++) for (let i = 0; i < cols; i++) {
      const id = bairroEm(BB[0] + (i * lado + lado / 2 - ox) / esc, BB[3] - (j * lado + lado / 2 - oy) / esc);
      const tam = new Float32Array(CENAS.length), alfa = new Float32Array(CENAS.length);
      let algum = false, pisca = 0;
      if (id != null) {
        grade.ids[j * cols + i] = id;
        const t = (indice(POR_ID.get(id)!, pesos) - nmin) / (nmax - nmin || 1);
        tam[0] = 0.26 + 0.6 * t; alfa[0] = 0.32 + 0.6 * t; algum = true;
      }
      mascaras.forEach((m, k) => {
        if (!m || j >= lins - 3) return;
        const n = tomDaCelula(m.tom[j * cols + i], i, j);
        if (!n) return;
        [tam[k], alfa[k]] = TONS[n]; algum = true;
        if (m.pisca[j * cols + i]) pisca |= 1 << k;
      });
      if (algum) celulas.push({ x: i * lado, y: j * lado, id: id ?? -1, tam, alfa, atraso: 0, pisca, fase: i * 0.5 + j * 1.7 + Math.random() * 2 });
    }
    // primeira entrada: do centro para fora
    const diag = Math.hypot(largura, altura);
    for (const c of celulas) c.atraso = (Math.hypot(c.x - largura * 0.42, c.y - altura * 0.3) / diag) * 1500 + Math.random() * 380;
  }

  // na troca, uma frente ondulada atravessa a tela da esquerda para a direita, com crista de espuma
  function definirOnda() {
    const fase = Math.random() * 6.3;
    for (const c of celulas) {
      const frente = c.x + Math.sin(c.y / 42 + fase) * 30 + Math.sin(c.y / 13 + fase * 2) * 8;
      c.atraso = ((frente + 50) / (largura + 100)) * 1300 + Math.random() * 140;
    }
  }

  function desenhar(agora: number) {
    ctx.clearRect(0, 0, largura, altura);
    const { lado } = grade, dt = agora - tTroca, foco = estavel && cena === 0 ? emFoco : null;
    const varre = REDUZIR ? -1e9 : ((agora / 6500) % 1) * (largura + 240) - 120;
    let pendente = false;
    ctx.fillStyle = "#fff";
    for (const c of celulas) {
      let f = c.tam[cena], al = c.alfa[cena];
      if (c.pisca & (1 << cena) && !REDUZIR) { const b = Math.sin(agora / 210 + c.fase); f *= 0.75 + 0.25 * b; al *= 0.6 + 0.4 * b; }
      if (!estavel) {
        const k0 = Math.min(1, Math.max(0, (dt - c.atraso) / DUR_PIXEL)), k = 1 - Math.pow(1 - k0, 3);
        if (k0 < 1) pendente = true;
        const de = deCena < 0 ? 0 : c.tam[deCena], ade = deCena < 0 ? 0 : c.alfa[deCena];
        f = de + (f - de) * k; al = ade + (al - ade) * k;
        if ((f > 0.02 || de > 0.02) && k0 < 0.32) { const crista = Math.sin((Math.PI * k0) / 0.32); f += 0.24 * crista; al += 0.45 * crista; }
      }
      const em = foco === c.id;
      if (f <= 0.02 && !em) continue;
      const onda = Math.exp(-(((c.x - varre) / 46) ** 2)) * (cena === 0 ? 1 : 0.45);
      const tam = em ? lado - 1 : lado * (f + 0.22 * onda);
      ctx.globalAlpha = em ? 1 : Math.min(1, al + 0.3 * onda);
      ctx.fillRect(c.x + (lado - tam) / 2, c.y + (lado - tam) / 2, tam, tam);
    }
    ctx.globalAlpha = 1;
    if (!estavel && !pendente) { estavel = true; tFim = agora; deCena = cena; }
  }

  // legenda e botões acompanham a figura que está na tela
  const rotulo = porId("cidade-cena"), escala = porId("cidade-escala");
  const botoes = CENAS.map((c, i) => {
    const b = el("button", { type: "button", class: "cena-ponto", "aria-label": `Mostrar: ${c.nome}`, title: c.nome });
    b.addEventListener("click", () => irPara(i));
    return b;
  });
  porId("cidade-cenas").replaceChildren(...botoes);
  function largarFoco() { emFoco = null; tag.hidden = true; }
  function marcar() {
    rotulo.textContent = cena === 0 ? "" : CENAS[cena].nome;
    escala.classList.toggle("oculta", cena !== 0);
    botoes.forEach((b, i) => { b.classList.toggle("on", i === cena); b.setAttribute("aria-pressed", String(i === cena)); });
    tela.style.cursor = cena === 0 ? "crosshair" : "default";
  }
  function irPara(i: number, agora = performance.now()) {
    if (i === cena && estavel) return;
    largarFoco();
    deCena = REDUZIR ? i : cena;
    cena = i;
    if (REDUZIR) { estavel = true; marcar(); desenhar(agora); return; }
    estavel = false; tTroca = agora;
    definirOnda(); marcar(); ligar();
  }

  function laco(agora: number) {
    if (!visivel || ciclo.signal.aborted) { rodando = false; return; }
    desenhar(agora);
    if (REDUZIR) { rodando = false; return; }
    if (estavel) {
      if (emFoco != null) tFim = agora; // quem está lendo um bairro não é interrompido
      else if (agora - tFim > (cena === 0 ? PAUSA_MAPA : PAUSA_FIGURA)) irPara((cena + 1) % CENAS.length, agora);
    }
    requestAnimationFrame(laco);
  }
  function ligar() { if (!rodando) { rodando = true; tFim = performance.now(); requestAnimationFrame(laco); } }

  tela.addEventListener("pointermove", (e) => {
    if (cena !== 0 || !estavel) return;
    const r = tela.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const i = Math.floor(x / grade.lado), j = Math.floor(y / grade.lado);
    const id = i >= 0 && j >= 0 && i < grade.cols && j < grade.lins ? grade.ids[j * grade.cols + i] : -1;
    const p = POR_ID.get(id);
    if (!p) { largarFoco(); tela.style.cursor = "default"; }
    else {
      emFoco = id;
      tag.replaceChildren(el("b", { texto: p.nome }), `índice ${nf0.format(indice(p, pesos))}`);
      tag.hidden = false;
      tag.style.left = x + "px"; tag.style.top = y + "px";
      tela.style.cursor = "pointer";
    }
    if (REDUZIR) desenhar(performance.now());
  });
  tela.addEventListener("pointerleave", () => { largarFoco(); if (REDUZIR) desenhar(performance.now()); });
  tela.addEventListener("click", () => { if (emFoco != null && cena === 0) aoEscolher(emFoco); });

  const io = new IntersectionObserver((ents) => { visivel = ents[0].isIntersecting; if (visivel) ligar(); });
  io.observe(tela);
  ciclo.aoEncerrar(() => io.disconnect());

  montar();
  marcar();
  estavel = REDUZIR; tTroca = performance.now();
  ligar();
  return { redimensionar() { montar(); deCena = cena; estavel = true; ligar(); } };
}
