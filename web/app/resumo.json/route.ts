import { dados } from "@/lib/comparar/mapa";
import { cidade } from "@/lib/resumo";

/** números de todos os bairros para o comparador; gerado no build */
export const dynamic = "force-static";
export const GET = () => Response.json({ cidade: cidade(), bairros: dados() });
