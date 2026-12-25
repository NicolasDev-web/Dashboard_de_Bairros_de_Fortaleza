import { depois, iniciar } from "../ciclo";
import { criarRespostas } from "./contas";
import { criarQuestionario } from "./questionario";
import { criarResultado } from "./resultado";

/** "Onde morar": questionário e recomendação de bairros. */
export const iniciarMorar = (): (() => void) => iniciar((ciclo) => {
  const respostas = criarRespostas();
  const questionario = criarQuestionario(ciclo, respostas, () => resultado.abrir());
  const resultado = criarResultado(ciclo, respostas, () => questionario.refazer());

  let espera = 0;
  addEventListener("resize", () => {
    clearTimeout(espera);
    espera = depois(ciclo, 200, () => { questionario.redimensionar(); resultado.redimensionar(); });
  }, { signal: ciclo.signal });

  if (respostas.lerHash(location.hash)) { questionario.pular(); resultado.abrir(); }
  else questionario.comecar();
});
