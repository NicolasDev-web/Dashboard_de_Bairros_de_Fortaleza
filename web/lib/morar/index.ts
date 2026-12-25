import { depois, iniciar } from "../ciclo";
import { criarRespostas } from "./contas";
import { criarPalco } from "./palco";
import { criarQuestionario } from "./questionario";
import { criarResultado } from "./resultado";

/** "Onde morar": questionário e recomendação de bairros. */
export const iniciarMorar = (): (() => void) => iniciar((ciclo) => {
  const respostas = criarRespostas(), palco = criarPalco(ciclo, respostas);
  const questionario = criarQuestionario(ciclo, respostas, palco, () => resultado.abrir());
  const resultado = criarResultado(ciclo, respostas, palco, (passo) => questionario.refazer(passo));

  let espera = 0;
  addEventListener("resize", () => {
    clearTimeout(espera);
    espera = depois(ciclo, 200, () => { palco.montar(); resultado.redimensionar(); });
  }, { signal: ciclo.signal });

  if (respostas.lerHash(location.hash)) { questionario.pular(); resultado.abrir(); }
  else if (respostas.lerComeco(location.hash)) questionario.comecar(2); // a renda já foi respondida na página inicial
  else questionario.comecar(0);
});
