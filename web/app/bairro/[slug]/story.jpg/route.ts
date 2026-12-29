import sharp from "sharp";
import { POR_SLUG } from "@/lib/bairro";
import { story } from "@/lib/cartao";

/** a imagem para postar o bairro no story do Instagram; as 121 saem prontas do build */
export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => [...POR_SLUG.keys()].map((slug) => ({ slug }));

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const png = await (await story(POR_SLUG.get((await params).slug)!)).arrayBuffer();
  const jpg = await sharp(Buffer.from(png)).jpeg({ quality: 88, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer();
  return new Response(new Uint8Array(jpg), { headers: { "Content-Type": "image/jpeg" } });
}
