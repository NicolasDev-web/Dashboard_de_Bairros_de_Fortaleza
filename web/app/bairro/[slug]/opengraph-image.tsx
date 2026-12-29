import { POR_SLUG } from "@/lib/bairro";
import { previa } from "@/lib/cartao";

/* Prévia de cada bairro ao compartilhar o link: a maquete, o nome e uma linha da história. */
export const alt = "A maquete do bairro, com o nome e uma linha da história";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamicParams = false;
export const generateStaticParams = () => [...POR_SLUG.keys()].map((slug) => ({ slug }));

export default async function Previa({ params }: { params: Promise<{ slug: string }> }) {
  return previa(POR_SLUG.get((await params).slug)!);
}
