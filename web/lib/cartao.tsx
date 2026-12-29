import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import cartoes from "@/content/cartoes.json";
import { paginaDo } from "./bairro";
import { FORMAS } from "./dados/bairros";
import { HISTORIAS } from "./dados/historias";
import type { Bairro } from "./dados/tipos";
import { nf0 } from "./formato";
import { maqueteSvg } from "./maquete-svg";
import { SITE } from "./meta";
import { PONTOS } from "./vizinhos";

/* As imagens de compartilhar um bairro: o story (1080 × 1920) e a prévia do link (1200 × 630). Só roda no build. */

export interface Fato { valor?: string; texto: string }
/** Uma linha da história do bairro. content/cartoes.json tem as escolhidas a dedo, para o que não se entende fora da
    página; no resto, vale o primeiro destaque da história sem disputa entre as fontes ou, sem nenhum, o primeiro título. */
export function fato(p: Bairro): Fato {
  const escolhido = (cartoes as Record<string, Fato>)[p.id];
  if (escolhido) return escolhido;
  const caps = HISTORIAS[p.id].capitulos, c = caps.find((x) => x.destaque && !x.disputado);
  return c ? { valor: c.destaque!.valor, texto: c.destaque!.legenda } : { texto: caps[0].titulo };
}
export const textoFato = (p: Bairro): string => { const f = fato(p); return f.valor ? `${f.valor}: ${f.texto}` : f.texto; };

const fonte = readFile(join(process.cwd(), "node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf"));
const uri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

/** largura aproximada de uma palavra na Geist, em corpos, já com o espaçamento apertado dos títulos */
const largura = (palavra: string) => [...palavra].reduce((x, c) => x + (/[MWmw]/.test(c) ? 0.84 : /[IíìijlftrÍ1-]/.test(c) ? 0.33 : /[A-ZÀ-Ý]/.test(c) ? 0.66 : 0.55), 0);
/** o maior corpo em que o nome cabe na largura, em até duas linhas; com duas, não passa de `max2` */
function corpo(nome: string, larg: number, max: number, max2: number): number {
  for (let t = max; t > 40; t -= 4) {
    let linhas = 1, x = 0;
    const palavras = nome.split(" ").map((w) => largura(w) * t);
    for (const w of palavras) { if (x && x + w > larg) { linhas++; x = 0; } x += w + t * 0.22; }
    if (linhas <= (t > max2 ? 1 : 2) && Math.max(...palavras) <= larg) return t;
  }
  return 40;
}

function Fundo({ larg, alt, x, y }: { larg: number; alt: number; x: number; y: number }) {
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${larg}" height="${alt}"><defs><radialGradient id="l" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${larg * 0.75}"><stop offset="0" stop-color="#4d56e6"/><stop offset="1" stop-color="#2a31b8"/></radialGradient><pattern id="p" width="15" height="15" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#fff" opacity=".1"/></pattern></defs><rect width="100%" height="100%" fill="url(#l)"/><rect width="100%" height="100%" fill="url(#p)"/></svg>`;
  return <img alt="" width={larg} height={alt} style={{ position: "absolute", left: 0, top: 0 }} src={uri(s)} />;
}
function Cidade({ p, alt }: { p: Bairro; alt: number }) {
  const px = PONTOS(), larg = Math.round((alt * px.larg) / px.alt);
  const traco = (d: string, cor: string, l: number) => `<path d="${d}" fill="none" stroke="${cor}" stroke-width="${l}" stroke-dasharray=".7 .3"/>`;
  return <img alt="" width={larg} height={alt} src={uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${px.larg} ${px.alt}" width="${larg}" height="${alt}">${traco(px.cidade, "#7d84ea", 0.7)}${traco(px.de(p.id), "#ffffff", 1)}</svg>`)} />;
}
const Marca = ({ t }: { t: number }) => (
  <div style={{ display: "flex", alignItems: "center", fontSize: t }}>
    <div style={{ width: t * 0.62, height: t * 0.62, background: "#fff", marginRight: t * 0.14 }} /><div style={{ width: t * 0.24, height: t * 0.62, background: "#fff", marginRight: t * 0.45 }} />Bairros de Fortaleza
  </div>
);
const Linha = ({ p, t, lado }: { p: Bairro; t: number; lado?: boolean }) => {
  const { valor, texto } = fato(p);
  return (
    <div style={{ display: "flex", flexDirection: lado ? "row" : "column", alignItems: lado && valor ? "center" : "flex-start" }}>
      {valor && <div style={{ display: "flex", fontSize: t * 2.3, lineHeight: 1, letterSpacing: "-0.045em", marginRight: t * 0.7 }}>{valor}</div>}
      <div style={{ display: "flex", ...(lado && { flex: 1 }), fontSize: valor ? t : t * 1.2, lineHeight: 1.25, letterSpacing: "-0.02em", textWrap: "balance", marginTop: valor && !lado ? t * 0.3 : 0 }}>{texto}</div>
    </div>
  );
};
const maquete = (p: Bairro, larg: number, alt: number) => uri(maqueteSvg(FORMAS.find((f) => f.properties === p)!, larg, alt));
const sobre = (p: Bairro) => `Regional ${p.regional} · ${nf0.format(p.pop_2022)} moradores`;
const base = { width: "100%", height: "100%", display: "flex", background: "#2a31b8", color: "#fff", fontFamily: "Geist" } as const;
const imagem = async (el: React.ReactElement, larg: number, alt: number) =>
  new ImageResponse(el, { width: larg, height: alt, fonts: [{ name: "Geist", data: await fonte, weight: 400, style: "normal" }] });

/** O Instagram cobre uns 250 px em cima e 340 embaixo; entre o fato e o endereço sobra o lugar da figurinha de link. */
export const story = (p: Bairro) => imagem(
  <div style={base}>
    <Fundo larg={1080} alt={1920} x={540} y={930} />
    <div style={{ position: "absolute", left: 80, top: 262, display: "flex" }}><Marca t={36} /></div>
    <div style={{ position: "absolute", right: 80, top: 250, display: "flex" }}><Cidade p={p} alt={176} /></div>
    <div style={{ position: "absolute", left: 80, top: 420, width: 920, height: 270, display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
      <div style={{ display: "flex", fontSize: corpo(p.nome, 920, 184, 112), lineHeight: 0.96, letterSpacing: "-0.045em" }}>{p.nome}</div>
      <div style={{ display: "flex", marginTop: 22, fontSize: 36, color: "#dfe0f8" }}>{sobre(p)}</div>
    </div>
    <img alt="" width={1040} height={560} style={{ position: "absolute", left: 20, top: 706 }} src={maquete(p, 1040, 560)} />
    <div style={{ position: "absolute", left: 80, top: 1284, width: 920, height: 120, display: "flex", flexDirection: "column", justifyContent: "center" }}><Linha p={p} t={42} lado /></div>
    <div style={{ position: "absolute", left: 80, top: 1546, display: "flex", fontSize: 28, color: "#dfe0f8" }}>{SITE.replace("https://", "") + paginaDo(p)}</div>
  </div>, 1080, 1920);

export const previa = (p: Bairro) => imagem(
  <div style={base}>
    <Fundo larg={1200} alt={630} x={860} y={300} />
    <img alt="" width={640} height={520} style={{ position: "absolute", left: 540, top: 55 }} src={maquete(p, 640, 520)} />
    <div style={{ position: "absolute", left: 56, top: 56, width: 500, height: 518, display: "flex", flexDirection: "column" }}>
      <Marca t={26} />
      <div style={{ display: "flex", marginTop: "auto", fontSize: corpo(p.nome, 500, 104, 84), lineHeight: 0.98, letterSpacing: "-0.045em" }}>{p.nome}</div>
      <div style={{ display: "flex", marginTop: 16, marginBottom: 36, fontSize: 24, color: "#dfe0f8" }}>{sobre(p)}</div>
      <Linha p={p} t={28} />
    </div>
  </div>, 1200, 630);
