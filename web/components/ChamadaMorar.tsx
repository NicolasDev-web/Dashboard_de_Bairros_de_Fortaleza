"use client";
import { useState, type CSSProperties, type PointerEvent } from "react";
import { Ir } from "./Ir";
import { milhares, nf0, plural, reais } from "@/lib/formato";
import { PADRAO, situacao, teto } from "@/lib/morar/financiamento";
import type { Azulejo } from "@/lib/morar/azulejos";

const QUARTOS = ["1", "2", "3", "4+"];
const enche = (v: number, min: number, max: number) => ({ "--v": (v - min) / (max - min) }) as CSSProperties;
/** o código do quiz começa a baixar quando a pessoa se aproxima do botão, para a segunda pergunta já entrar pronta */
const adiantar = () => { void import("@/lib/morar").catch(() => {}); };

/** A chamada do quiz na página inicial é a primeira pergunta dele, respondida aqui mesmo: as contas são as do quiz, e o
    link leva as respostas para lá. */
export function ChamadaMorar({ azulejos }: { azulejos: Azulejo[] }) {
  const [renda, setRenda] = useState<number>(PADRAO.renda), [entrada, setEntrada] = useState<number>(PADRAO.entrada), [quartos, setQuartos] = useState<string>(PADRAO.quartos);
  const [olhando, setOlhando] = useState<Azulejo | null>(null);
  const q = QUARTOS.indexOf(quartos), total = teto(renda, entrada).total;
  const preco = (a: Azulejo) => a[3 + q] as number;
  const sit = (a: Azulejo) => (preco(a) ? situacao(total / preco(a)) : "sem");
  const cabem = azulejos.filter((a) => sit(a) === "cabe").length;
  const olhar = (e: PointerEvent<HTMLDivElement>) => {
    setOlhando(azulejos[[...e.currentTarget.children].indexOf(e.target as HTMLElement)] ?? null);
  };

  return (
    <section className="chamada" id="quiz" aria-labelledby="chamada-titulo">
      <div className="chamada-texto">
        <p className="rotulo"><span className="rotulo-marca" aria-hidden="true" />Quiz: 10 perguntas, de 1 a 2 minutos</p>
        <h2 id="chamada-titulo">Que bairro combina com você?</h2>
        <div className="chamada-pergunta">
          <p className="chamada-guia"><b>Comece aqui.</b> Quanto entra por mês na sua casa?</p>
          <output className="chamada-renda" htmlFor="chamada-renda"><small>R$</small> {nf0.format(renda)}</output>
          <input id="chamada-renda" type="range" min={1000} max={40000} step={250} value={renda} style={enche(renda, 1000, 40000)}
            onChange={(e) => setRenda(+e.target.value)} aria-label="Renda familiar por mês" aria-valuetext={reais(renda)} />
          <div className="chamada-extras">
            <label><span>Entrada <b>{reais(entrada)}</b></span>
              <input type="range" min={0} max={400000} step={5000} value={entrada} style={enche(entrada, 0, 400000)}
                onChange={(e) => setEntrada(+e.target.value)} aria-label="Entrada disponível" aria-valuetext={reais(entrada)} />
            </label>
            <div><span aria-hidden="true">Quartos</span>
              <div className="segmentado" role="group" aria-label="Quartos">
                {QUARTOS.map((x) => <button key={x} type="button" aria-pressed={x === quartos} onClick={() => setQuartos(x)}>{x}</button>)}
              </div>
            </div>
          </div>
        </div>
        <div className="chamada-ir">
          <Ir className="botao botao-cheio" href={`/onde-morar#r=${renda}&e=${entrada}&q=${encodeURIComponent(quartos)}`} onPointerEnter={adiantar} onFocus={adiantar}>
            <span className="botao-icone" aria-hidden="true">→</span>Continuar o quiz
          </Ir>
          <p>Faltam 9: trajeto, segurança, saúde, lazer e o mais que pesa na escolha.</p>
        </div>
      </div>
      <div className="chamada-cidade">
        <p className="chamada-conta" aria-live="polite"><b>{cabem}</b><span>{plural(cabem, "bairro cabe", "bairros cabem")} num teto de {milhares(total)}</span></p>
        <div className="azulejos" role="img" aria-label="Fortaleza em 121 quadrados, um por bairro, mais ou menos no lugar de cada um: os cheios cabem no seu teto" onPointerOver={olhar} onPointerLeave={() => setOlhando(null)}>
          {azulejos.map((a, k) => <i key={k} className={sit(a)} style={{ gridArea: `${a[2] + 1}/${a[1] + 1}` }} />)}
        </div>
        <p className="chamada-legenda">
          {olhando ? <><b>{olhando[0]}</b> {preco(olhando) ? `preço mediano de ${milhares(preco(olhando))}` : "sem preço coletado"}</>
            : <><span><i className="cabe" />cabe</span><span><i className="limite" />no limite</span><span><i className="fora" />fora do orçamento</span></>}
        </p>
      </div>
    </section>
  );
}
