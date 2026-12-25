import { el } from "../dom";

/** faixas de cor com o número de cada corte na divisa entre duas cores */
export function escalaComCortes(cores: string[], cortes: string[]): HTMLElement {
  return el("div", { class: "legenda-cortes", style: `--n:${cores.length}`, role: "img", "aria-label": `Cortes entre as cores, do claro ao escuro: ${cortes.join(", ")}` }, [
    ...cores.map((c) => el("i", { style: `background:${c}` })),
    ...cortes.map((c, i) => el("span", { style: `--k:${i + 1}`, "aria-hidden": "true", texto: c })),
  ]);
}
