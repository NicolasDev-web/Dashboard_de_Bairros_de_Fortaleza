import type { Metadata } from "next";

export const SITE = "https://dashboardfortaleza.vercel.app";
const altIngles = "Where to live in Fortaleza? The 121 neighborhoods on a map and the result of the Onde morar quiz.";

/** título, descrição e cartão de compartilhamento de uma página */
export function meta(p: { titulo: string; descricao: string; caminho: string; cartao?: { titulo: string; descricao: string } }): Metadata {
  const { titulo, descricao } = p.cartao ?? p;
  return {
    title: p.titulo,
    description: p.descricao,
    alternates: { canonical: p.caminho },
    openGraph: {
      type: "website", siteName: "Bairros de Fortaleza", title: titulo, description: descricao, url: p.caminho,
      images: [{ url: "/og.jpg", width: 1200, height: 630, alt: altIngles }],
    },
    twitter: { card: "summary_large_image" },
  };
}
