import { svg } from "../dom";
import { ms, quadros } from "../movimento";

/** ponto da tela, em px */
export type Ponto = [x: number, y: number];
/** o contorno do bairro como o mapa o mostra agora */
export interface NoMapa { pontos: Ponto[]; cor: string }

/** O contorno que sai do mapa e vira a laje (e o caminho de volta). Os pontos vão um a um de um desenho ao outro;
    como mapa e maquete usam o mesmo contorno, o último quadro do voo coincide com a tampa da laje. */
export function criarVoo() {
  const forma = svg("path", { class: "b3d-voo-forma" });
  const tela = svg("svg", { class: "b3d-voo", "aria-hidden": "true" }, forma);
  tela.style.display = "none";
  let agora: Ponto[] = [], parar = () => {};
  function desenhar(ps: Ponto[]) {
    agora = ps;
    forma.setAttribute("d", "M" + ps.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L") + "Z");
  }
  return {
    tela,
    mostrar(ps: Ponto[], cor: string) { tela.style.display = ""; tela.style.opacity = "1"; forma.style.fill = cor; desenhar(ps); },
    pintar(cor: string) { forma.style.fill = cor; },
    /** leva o contorno até o destino, que pode mudar durante o caminho (a câmera se mexe); k vai de 0 a 1 */
    ir(destino: (k: number) => Ponto[], de: ((k: number) => Ponto[]) | null = null): Promise<void> {
      parar();
      const saida = agora;
      return new Promise((fim) => {
        parar = quadros(ms("lenta"), "mover", (k) => {
          const a = de ? de(k) : saida, b = destino(k);
          desenhar(a.map(([x, y], i) => [x + (b[i][0] - x) * k, y + (b[i][1] - y) * k]));
        }, fim);
      });
    },
    sumir() {
      parar();
      if (tela.style.display === "none") return;
      tela.style.opacity = "0";
      setTimeout(() => { if (tela.style.opacity === "0") tela.style.display = "none"; }, ms("rapida"));
    },
  };
}
