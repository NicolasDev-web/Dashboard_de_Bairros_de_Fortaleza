import historias from "@/content/historias.json";
import marcos from "@/content/marcos.json";
import type { Capitulo, Historias, IndiceMarcos, Marcos } from "./tipos";

export const HISTORIAS = historias as unknown as Historias;
export const MARCOS = marcos as unknown as Marcos;

/** os marcos que uma história conta, cada um com o seu primeiro capítulo */
export function marcosDoBairro(caps: Capitulo[]) {
  const vistos = new Map<string, Capitulo & { marco: string }>();
  for (const c of caps) if (c.tipo === "marco" && c.marco && MARCOS[c.marco] && !vistos.has(c.marco)) vistos.set(c.marco, { ...c, marco: c.marco });
  return [...vistos.values()];
}

/** Roda no build: a página recebe só este índice, e os textos ficam para quem abre o tour. */
export function indiceMarcos(): IndiceMarcos {
  const porBairro: Record<string, number> = {}, bairroDoMarco: Record<string, number> = {};
  for (const [id, h] of Object.entries(HISTORIAS)) {
    const vistos = new Set<string>();
    for (const c of h.capitulos) {
      if (c.tipo !== "marco" || !c.marco) continue;
      vistos.add(c.marco);
      // o bairro principal do marco é o do capítulo sem posição própria
      if (!(c.marco in bairroDoMarco) || c.lat == null) bairroDoMarco[c.marco] = +id;
    }
    if (vistos.size) porBairro[id] = vistos.size;
  }
  return { marcos: MARCOS, porBairro, bairroDoMarco };
}
