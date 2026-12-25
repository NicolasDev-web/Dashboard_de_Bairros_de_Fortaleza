import type { Ciclo } from "../ciclo";
import { el, porId } from "../dom";

/** No celular a ficha vira uma folha presa embaixo da tela, com o mapa à vista: recolhida mostra o nome, o resumo e o
    índice; puxada para cima, mostra tudo. Só fica na tela enquanto a seção do mapa também está. */
export function criarFolha(ciclo: Ciclo, box: HTMLElement, aoFechar: () => void) {
  const celular = matchMedia("(max-width: 820px)");
  let aberta = false, cheia = false, puxador: HTMLButtonElement | null = null;

  function aplicar() {
    const folha = aberta && celular.matches;
    box.classList.toggle("folha", folha);
    box.classList.toggle("folha-cheia", folha && cheia);
    puxador?.setAttribute("aria-expanded", String(cheia));
    if (!cheia) box.scrollTop = 0;
  }
  celular.addEventListener("change", aplicar, { signal: ciclo.signal });
  box.classList.add("folha-fora"); // quem chega por um link começa longe do mapa: a folha espera a página rolar até ele
  const io = new IntersectionObserver(([e]) => box.classList.toggle("folha-fora", !e.isIntersecting), { rootMargin: "-35% 0px -35% 0px" });
  io.observe(porId("mapa"));
  ciclo.aoEncerrar(() => io.disconnect());

  return {
    /** puxador e botão de fechar, no topo da ficha */
    cabo(nome: string): HTMLElement {
      puxador = el("button", { type: "button", class: "folha-puxador", "aria-label": `Ver tudo sobre ${nome}`, "aria-expanded": "false" });
      const fechar = el("button", { type: "button", class: "ficha-fechar", "aria-label": "Fechar a ficha", texto: "×" });
      fechar.addEventListener("click", aoFechar);
      let y0: number | null = null, arrastou = false;
      puxador.addEventListener("pointerdown", (e) => { y0 = e.clientY; arrastou = false; puxador!.setPointerCapture(e.pointerId); });
      puxador.addEventListener("pointermove", (e) => {
        if (y0 == null || Math.abs(e.clientY - y0) < 24) return;
        const subir = e.clientY < y0;
        y0 = null; arrastou = true;
        if (!subir && !cheia) { aoFechar(); return; }
        cheia = subir; aplicar();
      });
      puxador.addEventListener("click", () => { if (arrastou) { arrastou = false; return; } cheia = !cheia; aplicar(); });
      return el("div", { class: "ficha-cabo" }, [puxador, fechar]);
    },
    abrir() { aberta = true; aplicar(); },
    fechar() { aberta = false; cheia = false; aplicar(); },
    recolher() { cheia = false; aplicar(); },
  };
}
