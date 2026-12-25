"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { classes, type Indicador } from "@/lib/comparar/indicadores";
import type { BairroMapa, MapaCmp } from "@/lib/comparar/mapa";
import { caixaDe, type Caixa } from "@/lib/comparar/traco";
import { nf0, nf1 } from "@/lib/formato";
import type { Base, Lado } from "./dados";

const L = 1000; // largura da folha em que o mapa foi desenhado
/** o que o mapa enquadra: a cidade, os dois bairros ou o entorno de um toque */
export type Vista = "cidade" | "par" | { x: number; y: number };
/** para onde a placa sai do ponto dela */
type Rumo = "acima" | "abaixo" | "oeste" | "leste";
interface Olhar { k: number; tx: number; ty: number }
/** o quadro em pixels: tamanho livre para a cidade, escala da folha e a sobra em volta dela */
interface Tela { w: number; h: number; s: number; ox: number; oy: number }

/** Enquadra a caixa sem passar de `teto` de aproximação nem mostrar mais vazio que cidade. As margens são em pixels. */
function enquadrar(c: Caixa, alt: number, tela: Tela, teto: number, margem: [x: number, cima: number, baixo: number] = [0, 0, 0]): Olhar {
  const { s } = tela, vw = tela.w / s, vh = tela.h / s, [mx, cima, baixo] = margem;
  const k = Math.max(1, Math.min(teto, (vw - (2 * mx) / s) / (c[2] - c[0] || 1), (vh - (cima + baixo) / s) / (c[3] - c[1] || 1)));
  const preso = (v: number, total: number, meia: number) => Math.max(Math.min(total / 2, meia), Math.min(Math.max(total / 2, total - meia), v));
  const x = preso((c[0] + c[2]) / 2, L, vw / 2 / k), y = preso((c[1] + c[3]) / 2 + (baixo - cima) / 2 / s / k, alt, vh / 2 / k);
  return { k, tx: L / 2 - k * x, ty: alt / 2 - k * y };
}

const slugEm = (no: Element | null | undefined) => no?.closest?.("[data-b]")?.getAttribute("data-b") ?? null;
/** com o dedo, um toque perto da divisa pode ser de mais de um bairro */
function duvidoso(x: number, y: number): boolean {
  const vistos = new Set<string>();
  for (let i = 0; i < 8; i++) {
    const s = slugEm(document.elementFromPoint(x + 11 * Math.cos((i * Math.PI) / 4), y + 11 * Math.sin((i * Math.PI) / 4)));
    if (s) vistos.add(s);
  }
  return vistos.size > 1;
}

interface Props {
  mapa: MapaCmp; a?: BairroMapa; b?: BairroMapa; base: Base | null; ind: Indicador | null; armado: Lado | null;
  foco: string | null; aoFocar(slug: string | null): void; vista: Vista; aoVer(v: Vista): void;
  aoEscolher(lado: Lado, slug: string): void; aoLimpar(lado: Lado): void; aoPedir(lado: Lado): void;
}

export function Mapa({ mapa, a, b, base, ind, armado, foco, aoFocar, vista, aoVer, aoEscolher, aoLimpar, aoPedir }: Props) {
  const quadro = useRef<HTMLDivElement>(null), palco = useRef<HTMLDivElement>(null), tag = useRef<HTMLDivElement>(null), dedo = useRef(false);
  const [tela, setTela] = useState<Tela | null>(null), [proposta, setProposta] = useState<string | null>(null), [peloMouse, setPeloMouse] = useState(false), [arrasto, setArrasto] = useState<Lado | null>(null);
  const { alt, bairros } = mapa, porSlug = useMemo(() => new Map(bairros.map((x) => [x[0], x])), [bairros]);

  useEffect(() => {
    const p = palco.current!, io = new ResizeObserver(() => {
      const w = quadro.current!.clientWidth, s = p.offsetWidth / L, ox = p.offsetLeft, oy = p.offsetTop;
      setTela({ w, h: p.offsetHeight + 2 * oy, s, ox, oy });
    });
    io.observe(quadro.current!); io.observe(p);
    return () => io.disconnect();
  }, []);
  useEffect(() => setProposta(null), [a, b, armado]);
  useEffect(() => {
    if (!proposta) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setProposta(null); };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [proposta]);

  const t = tela ?? { w: L * 0.7, h: alt * 0.7, s: 0.7, ox: 0, oy: 0 }, { s } = t, largo = t.w > 520, perto = Math.max(1.6, 1.05 / s);
  const doPar = useMemo(() => {
    if (!a || !b) return null;
    const [p, q] = [caixaDe(a[3]), caixaDe(b[3])];
    return enquadrar([Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])], alt, t, Math.min(3, 1.7 / s), largo ? [56, 64, 110] : [40, 36, 36]);
  }, [a, b, alt, t.w, t.h, s]);
  const olhar: Olhar = vista === "par" && doPar ? doPar : typeof vista === "object" ? enquadrar([vista.x, vista.y, vista.x, vista.y], alt, t, perto) : { k: 1, tx: 0, ty: 0 };
  const { k, tx, ty } = olhar;
  const em = (x: number, y: number): CSSProperties => ({ left: `${(k * x + tx) / 10}%`, top: `${((k * y + ty) / alt) * 100}%` });
  const px = (x: number, y: number) => [(k * x + tx) * s, (k * y + ty) * s]; // dentro do palco

  // ---------- pintura ----------
  const pintura = useMemo(() => {
    if (!ind || !base) return null;
    const c = classes(ind, base.bairros), n = c.cortes.length + 1, letra = ind.violencia ? "v" : "n", tom = (i: number) => 6 - n + i + 1;
    return { ...c, cor: (i: number) => `var(--${letra}${tom(i)})`, n, classe: new Map(base.bairros.map((r) => [r.slug, c.de(r)])), escuro: (i: number | null | undefined) => i != null && tom(i) >= (ind.violencia ? 4 : 5) };
  }, [ind, base]);
  const chao = useMemo(() => bairros.map(([slug, , , d]) => {
    const i = pintura?.classe.get(slug);
    return <path key={slug} data-b={slug} d={d} style={{ fill: !pintura ? undefined : i == null ? "url(#sem-dado)" : pintura.cor(i) }} />;
  }), [bairros, pintura]);
  const semDado = pintura && [...pintura.classe.values()].some((x) => x == null);

  /** nomes que cabem no próprio bairro, dos maiores aos menores, sem encostar uns nos outros nem nas placas */
  const nomes = useMemo(() => {
    const postos: Caixa[] = [a, b].flatMap((q) => { if (!q) return []; const [x, y] = px(q[4], q[5]); return [[x - 70, y - 52, x + 70, y + 52] as Caixa]; });
    if (a && b) { const [x, y] = px((a[4] + b[4]) / 2, (a[5] + b[5]) / 2); postos.push([x - 34, y - 14, x + 34, y + 14]); }
    return [...bairros].sort((p, q) => q[6] - p[6]).filter((q) => {
      const larg = q[1].length * 6.3 + 8, [x, y] = px(q[4], q[5]), c: Caixa = [x - larg / 2, y - 8, x + larg / 2, y + 8];
      if (q === a || q === b || q[6] * k * s * (typeof vista === "object" ? 1.4 : 1) < larg || postos.some((o) => c[0] < o[2] && c[2] > o[0] && c[1] < o[3] && c[3] > o[1])) return false;
      postos.push(c);
      return true;
    });
  }, [bairros, a, b, k, tx, ty, s, vista]);

  // ---------- toque, clique e mouse ----------
  function clicar(e: MouseEvent<SVGSVGElement>) {
    const slug = slugEm(e.target as Element);
    if (!slug) { setProposta(null); return; }
    if (dedo.current && k < perto * 0.8 && duvidoso(e.clientX, e.clientY)) {
      const r = palco.current!.getBoundingClientRect();
      aoVer({ x: (((e.clientX - r.left) / r.width) * L - tx) / k, y: (((e.clientY - r.top) / r.height) * alt - ty) / k });
      aoFocar(slug); // o de debaixo do dedo já aparece com nome: outro toque confirma
      return;
    }
    if (slug === a?.[0] || slug === b?.[0]) { if (!a || !b) aoLimpar(a ? "a" : "b"); return; }
    if (armado) aoEscolher(armado, slug);
    else if (!a || !b) aoEscolher(a ? "b" : "a", slug);
    else setProposta(slug);
  }
  function passar(e: PointerEvent<SVGSVGElement>) {
    if (e.pointerType !== "mouse" || arrasto) return;
    const slug = slugEm(e.target as Element), r = quadro.current!.getBoundingClientRect();
    if (slug !== foco || !peloMouse) { aoFocar(slug); setPeloMouse(true); }
    if (tag.current) { tag.current.style.left = `${e.clientX - r.left}px`; tag.current.style.top = `${e.clientY - r.top}px`; }
  }
  const largar = () => { if (peloMouse) { aoFocar(null); setPeloMouse(false); } };

  // ---------- placas ----------
  /** Quem está mais ao norte leva a placa para cima, e o outro para baixo: vizinhos não se tapam. A haste passa da borda
      do bairro, para a placa não cobrir o desenho. Sem altura no quadro, a placa deita para o lado de fora do par. */
  function fincar(q: BairroMapa, outro?: BairroMapa): { rumo: Rumo; haste: number } {
    const c = caixaDe(q[3]), y = px(q[4], q[5])[1] + t.oy, placa = largo ? 38 : 32;
    const haste = (sobe: boolean) => Math.min(Math.max(16, Math.min(largo ? 84 : 44, (sobe ? q[5] - c[1] : c[3] - q[5]) * k * s + 8)), (sobe ? y : t.h - y) - placa);
    const quer = outro ? q[5] < outro[5] || (q[5] === outro[5] && q === a) : true;
    if (haste(quer) >= 12) return { rumo: quer ? "acima" : "abaixo", haste: Math.round(haste(quer)) };
    if (!outro) return { rumo: "abaixo", haste: Math.round(haste(false)) };
    const oeste = q[4] < outro[4];
    return { rumo: oeste ? "oeste" : "leste", haste: Math.round(Math.max(16, (oeste ? q[4] - c[0] : c[2] - q[4]) * k * s + 8)) };
  }
  const placa = (lado: Lado, q: BairroMapa, outro?: BairroMapa) => {
    const x = px(q[4], q[5])[0] + t.ox, { rumo, haste } = fincar(q, outro), meia = q[1].length * 4.1 + 16;
    return <Placa key={lado} lado={lado} nome={arrasto === lado && foco ? porSlug.get(foco)![1] : q[1]} style={{ ...em(q[4], q[5]), "--desvio": `${Math.max(meia + 6, Math.min(t.w - meia - 6, x)) - x}px`, "--haste": `${haste}px` } as CSSProperties} rumo={rumo}
      aoArrastar={(slug, andando) => { setPeloMouse(false); setArrasto(andando ? lado : null); aoFocar(andando && slug !== outro?.[0] ? slug : null); }}
      aoSoltar={(slug) => { if (slug && slug !== outro?.[0] && slug !== q[0]) aoEscolher(lado, slug); }} aoTocar={() => aoPedir(lado)} />;
  };
  const f = foco ? porSlug.get(foco) : undefined, dado = f && base?.bairros.find((r) => r.slug === f[0]), v = dado && ind ? ind.de(dado) : null;
  const dist = a && b ? Math.hypot(a[4] - b[4], a[5] - b[5]) : 0, p = proposta ? porSlug.get(proposta) : undefined;
  const vez = armado ?? (!a ? "a" : !b ? "b" : null), dica = typeof vista === "object" ? "Toque de novo para escolher"
    : a && b ? (armado ? `Escolha quem entra no lugar de ${(armado === "a" ? a : b)[1]}` : "Arraste uma placa para trocar de bairro")
    : a || b ? "Agora escolha o segundo" : "Escolha o primeiro bairro no mapa";

  return (
    <div className={`cmp-mapa${pintura ? " pintado" : ""}${arrasto ? " arrastando" : ""}`} ref={quadro} onPointerDown={(e) => { dedo.current = e.pointerType === "touch"; }}>
      <div className="cmp-palco" ref={palco} style={{ aspectRatio: `${L} / ${alt}`, "--prop": L / alt } as CSSProperties}>
        <svg viewBox={`0 0 ${L} ${alt}`} role="img" aria-label={`Mapa dos ${bairros.length} bairros de Fortaleza${a ? `, com ${a[1]}${b ? ` e ${b[1]}` : ""} em destaque` : ""}`} onClick={clicar} onPointerMove={passar} onPointerLeave={largar}>
          <defs><pattern id="sem-dado" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" className="papel" /><path d="M0 0v7" className="risco" /></pattern></defs>
          <g className="olhar" style={{ transform: `translate(${tx}px, ${ty}px) scale(${k})` }}>
            <path className="mar" d={mapa.mar} />
            <g className="bairros">{chao}</g>
            <path className="agua" d={mapa.agua} /><path className="vias" d={mapa.vias} />
            {f && <path className={`foco${vez ? ` lado-${vez}` : ""}`} d={f[3]} />}
            {p && <path className="foco" d={p[3]} />}
            {a && b && <path key={a[0] + b[0]} className="linha" d={`M${a[4]} ${a[5]}L${b[4]} ${b[5]}`} />}
            {a && <path className="sel lado-a" d={a[3]} />}
            {b && <path className="sel lado-b" d={b[3]} />}
          </g>
        </svg>
        <div className="cmp-nomes" aria-hidden="true">{nomes.map((q) => q !== f && <span key={q[0]} className={pintura?.escuro(pintura.classe.get(q[0])) ? "claro" : undefined} style={em(q[4], q[5])}>{q[1]}</span>)}</div>
        <div aria-hidden="true">
          {a && b && dist * k * s > (largo ? 130 : 220) && <span className="cmp-km" style={em((a[4] + b[4]) / 2, (a[5] + b[5]) / 2)}>{nf1.format(dist * mapa.kmPorUnidade)} km</span>}
          {a && placa("a", a, b)}
          {b && placa("b", b, a)}
        </div>
        {f && !peloMouse && !arrasto && <div className="cmp-tag parada" style={em(f[4], f[5])} aria-hidden="true"><b>{f[1]}</b></div>}
      </div>
      {f && peloMouse && <div className="cmp-tag" ref={tag} aria-hidden="true"><b>{f[1]}</b>{ind && dado && <span>{v == null ? ind.falta?.(dado) ?? "sem dado" : ind.texto(v)}</span>}</div>}
      <p className={`cmp-dica${vez ? ` lado-${vez}` : typeof vista === "object" ? "" : " so-mouse"}`}>{vez && <i aria-hidden="true" />}{dica}</p>
      {pintura && ind && (
        <div className="cmp-legenda">
          <p>{ind.nome}{ind.mil && <span className="mil"> (em mil)</span>}</p>
          <div className="legenda-cortes" style={{ "--n": pintura.n } as CSSProperties} role="img" aria-label={`Do claro ao escuro: de ${ind.texto(pintura.min)} a ${ind.texto(pintura.max)}`}>
            {Array.from({ length: pintura.n }, (_, i) => <i key={i} style={{ background: pintura.cor(i) }} />)}
            {pintura.cortes.map((c, i) => <span key={i} style={{ "--k": i + 1 } as CSSProperties} aria-hidden="true">{ind.mil ? nf1.format(c / 1000) : ind.passo < 1 ? nf1.format(c) : nf0.format(c)}</span>)}
          </div>
          <p className="pontas" aria-hidden="true">{ind.texto(pintura.min)} a {ind.texto(pintura.max)}</p>
          {semDado && <p className="sem"><i aria-hidden="true" />sem dado</p>}
        </div>
      )}
      {k > 1.15 ? <button type="button" className="cmp-zoom" onClick={() => { aoVer("cidade"); aoFocar(null); }}><i aria-hidden="true">−</i><span>Cidade inteira</span></button>
        : doPar && doPar.k > 1.2 && <button type="button" className="cmp-zoom" onClick={() => aoVer("par")}><i aria-hidden="true">+</i><span>Aproximar dos dois</span></button>}
      {p && a && b && (
        <div className="cmp-proposta" role="group" aria-label={`Pôr ${p[1]} na comparação`}>
          <p><b>{p[1]}</b> entra no lugar de</p>
          <button type="button" className="fechar" onClick={() => setProposta(null)} aria-label="Fechar">×</button>
          <button type="button" className="lado-a" onClick={() => aoEscolher("a", p[0])}>{a[1]}</button>
          <button type="button" className="lado-b" onClick={() => aoEscolher("b", p[0])}>{b[1]}</button>
        </div>
      )}
    </div>
  );
}

/** Placa com o nome, fincada no bairro. Arrastar leva a placa para outro bairro; um toque abre a busca daquele lado. */
function Placa({ lado, nome, style, rumo, aoArrastar, aoSoltar, aoTocar }: {
  lado: Lado; nome: string; style: CSSProperties; rumo: Rumo; aoArrastar(slug: string | null, andando: boolean): void; aoSoltar(slug: string | null): void; aoTocar(): void;
}) {
  const no = useRef<HTMLDivElement>(null), ini = useRef<{ x: number; y: number; px: number; py: number; andou: boolean; em: string | null } | null>(null);
  const [, desenhar] = useState(0);
  function mover(e: PointerEvent) {
    const i = ini.current, el = no.current;
    if (!i || !el) return;
    const dx = e.clientX - i.x, dy = e.clientY - i.y;
    if (!i.andou && Math.hypot(dx, dy) < 6) return;
    if (!i.andou) { i.andou = true; desenhar((n) => n + 1); }
    el.style.setProperty("--dx", `${dx}px`); el.style.setProperty("--dy", `${dy}px`);
    const slug = document.elementsFromPoint(i.px + dx, i.py + dy).map((x) => x.getAttribute("data-b")).find(Boolean) ?? null;
    if (slug !== i.em) { i.em = slug; aoArrastar(slug, true); }
  }
  function soltar(vale: boolean) {
    const i = ini.current, el = no.current;
    ini.current = null;
    if (!i || !el) return;
    el.style.removeProperty("--dx"); el.style.removeProperty("--dy");
    if (i.andou) { desenhar((n) => n + 1); aoArrastar(null, false); if (vale) aoSoltar(i.em); } else if (vale) aoTocar();
  }
  return (
    <div ref={no} className={`cmp-placa lado-${lado} ${rumo}${ini.current?.andou ? " solta" : ""}`} style={style}>
      <span onPointerDown={(e) => {
        if (e.button) return;
        const r = no.current!.getBoundingClientRect();
        e.currentTarget.setPointerCapture(e.pointerId);
        ini.current = { x: e.clientX, y: e.clientY, px: r.left, py: r.top, andou: false, em: null };
      }} onPointerMove={mover} onPointerUp={() => soltar(true)} onPointerCancel={() => soltar(false)}>{nome}</span>
    </div>
  );
}
