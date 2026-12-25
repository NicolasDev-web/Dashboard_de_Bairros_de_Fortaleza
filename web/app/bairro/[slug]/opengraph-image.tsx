import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { PESOS_IGUAIS, posicao, POR_SLUG, sintese } from "@/lib/bairro";
import { PONTOS } from "@/lib/vizinhos";

/* Prévia de cada bairro ao compartilhar o link: nome, frase-síntese e o bairro aceso na cidade em pontos. */
export const alt = "O bairro no mapa de Fortaleza, com uma frase sobre renda, esgoto e segurança";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamicParams = false;
export const generateStaticParams = () => [...POR_SLUG.keys()].map((slug) => ({ slug }));

const fonte = readFile(join(process.cwd(), "node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf"));

export default async function Previa({ params }: { params: Promise<{ slug: string }> }) {
  const p = POR_SLUG.get((await params).slug)!, px = PONTOS();
  const traco = (d: string, cor: string) => `<path d="${d}" fill="none" stroke="${cor}" stroke-width=".7" stroke-dasharray=".7 .3"/>`;
  const mapa = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${px.larg} ${px.alt}" width="${px.larg * 7}" height="${px.alt * 7}">${traco(px.cidade, "#5a61d6")}${traco(px.de(p.id), "#ffffff")}</svg>`;
  const altMapa = 480, larg = Math.round((altMapa * px.larg) / px.alt);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#2a31b8", color: "#fff", padding: 56, fontFamily: "Geist" }}>
      <div style={{ display: "flex", flexDirection: "column", width: 560 }}>
        <div style={{ display: "flex", fontSize: 26 }}>Bairros de Fortaleza</div>
        <div style={{ display: "flex", marginTop: "auto", fontSize: p.nome.length > 16 ? 60 : p.nome.length > 10 ? 76 : 104, lineHeight: 1, letterSpacing: "-0.045em" }}>{p.nome}</div>
        <div style={{ display: "flex", marginTop: 28, fontSize: 28, lineHeight: 1.35, color: "#dfe0f8" }}>{sintese(p)}</div>
        <div style={{ display: "flex", marginTop: 28, fontSize: 26 }}>{`${posicao(p, PESOS_IGUAIS)}º entre os 121 bairros`}</div>
      </div>
      <img alt="" width={larg} height={altMapa} style={{ position: "absolute", right: 40, top: 75 }} src={`data:image/svg+xml;base64,${Buffer.from(mapa).toString("base64")}`} />
    </div>,
    { ...size, fonts: [{ name: "Geist", data: await fonte, weight: 400, style: "normal" }] },
  );
}
