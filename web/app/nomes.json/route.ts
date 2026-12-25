import { slug } from "@/lib/bairro";
import { POR_NOME } from "@/lib/dados/bairros";

/** lista leve para a busca do menu: [id, nome, endereço, regional]; gerada no build */
export const dynamic = "force-static";
export const GET = () => Response.json(POR_NOME.map((p) => [p.id, p.nome, slug(p.nome), p.regional]));
