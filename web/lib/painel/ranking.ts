import { BAIRROS } from "../dados/bairros";
import type { Bairro } from "../dados/tipos";
import { el, porId } from "../dom";
import { semAcento } from "../formato";

/** `barra`: de 0 a 1, no lugar da nota (na violência, barra maior é mais morte) */
interface Leitura { nota(p: Bairro): number; texto(p: Bairro): string; divergente: boolean; barra?(p: Bairro): number }

/** Cada bairro tem uma linha só, criada uma vez: ao mudar indicador, peso ou seleção, a linha é atualizada no lugar.
    Refazer a lista tirava o foco de quem navega pelo teclado. */
export function criarRanking(aoEscolher: (id: number) => void) {
  const ol = porId<HTMLOListElement>("ranking-lista");
  const vazio = el("li", { class: "ficha-vazia", style: "padding:8px 14px", texto: "Nenhum bairro com esse nome." });
  const linhas = new Map(BAIRROS.map((p) => {
    const pos = el("span", { class: "rk-pos" }), barra = el("i"), valor = el("span", { class: "rk-valor" });
    const bt = el("button", { type: "button", "aria-current": "false" }, [
      pos, el("span", { class: "rk-nome", texto: p.nome }), el("span", { class: "rk-barra", "aria-hidden": "true" }, barra), valor,
    ]);
    bt.addEventListener("click", () => aoEscolher(p.id));
    return [p.id, { li: el("li", {}, bt), bt, pos, barra, valor, busca: semAcento(p.nome) }];
  }));
  let leitura: Leitura | null = null, decrescente = true, termo = "";

  function desenhar() {
    if (!leitura) return;
    const { nota, texto, divergente, barra } = leitura;
    const ord = [...BAIRROS].sort((a, b) => nota(b) - nota(a));
    const max = Math.max(...ord.map((p) => Math.abs(nota(p))));
    ord.forEach((p, i) => {
      const l = linhas.get(p.id)!, v = nota(p);
      l.pos.textContent = String(i + 1);
      l.valor.textContent = texto(p);
      l.barra.className = barra ? "violencia" : v < 0 ? "menos" : "";
      l.barra.style.width = `${Math.max(1, barra ? barra(p) * 100 : divergente ? (Math.abs(v) / max) * 100 : v)}%`;
    });
    const visiveis = (decrescente ? ord : ord.reverse()).map((p) => linhas.get(p.id)!).filter((l) => l.busca.includes(termo)).map((l) => l.li);
    if (!visiveis.length) visiveis.push(vazio);
    if (visiveis.length === ol.children.length && visiveis.every((li, i) => ol.children[i] === li)) return;
    const foco = document.activeElement, rolagem = ol.scrollTop;
    ol.replaceChildren(...visiveis);
    ol.scrollTop = rolagem;
    if (foco instanceof HTMLElement && ol.contains(foco)) foco.focus({ preventScroll: true });
  }

  const ordem = porId("ranking-ordem");
  ordem.addEventListener("click", () => {
    decrescente = !decrescente;
    ordem.textContent = decrescente ? "Melhores primeiro" : "Piores primeiro";
    desenhar();
  });
  porId<HTMLInputElement>("busca").addEventListener("input", (e) => { termo = semAcento((e.target as HTMLInputElement).value.trim()); desenhar(); });

  return {
    ler(l: Leitura) { leitura = l; desenhar(); },
    marcar(id: number | null) { for (const [k, l] of linhas) l.bt.setAttribute("aria-current", String(k === id)); },
  };
}
