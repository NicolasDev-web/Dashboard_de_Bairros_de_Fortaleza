import type { Dado } from "@/lib/comparar/mapa";
import type { Cidade } from "@/lib/resumo";

export interface Base { cidade: Cidade; bairros: Dado[] }
export type Lado = "a" | "b";
let base: Promise<Base> | null = null;
/** os números dos 121 bairros; se falhar, o próximo pedido baixa de novo */
export const baixarBase = () => (base ??= fetch("/resumo.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Base>; })
  .catch((e) => { base = null; throw e; }));
