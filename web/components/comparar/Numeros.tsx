"use client";
import { useMemo, type CSSProperties } from "react";
import { Ir } from "@/components/Ir";
import { entreTodos, GRUPOS, INDICADORES, lado, type Grupo, type Indicador } from "@/lib/comparar/indicadores";
import type { Dado } from "@/lib/comparar/mapa";
import type { Base } from "./dados";

const falta = (l: Indicador, r: Dado) => l.falta?.(r) ?? "sem dado";

/** Os números de um grupo por vez. Cada linha é um botão: escolhida, pinta o mapa. */
export function Numeros({ a, b, base, ind, foco, aoVer }: { a: Dado; b: Dado; base: Base; ind: Indicador; foco: string | null; aoVer(id: string): void }) {
  const grupo = ind.grupo, visto = foco ? base.bairros.find((r) => r.slug === foco) : undefined;
  return (
    <section className="cmp-numeros" aria-labelledby="t-numeros">
      <h2 id="t-numeros">Número por número</h2>
      <p className="cmp-nota">Escolha uma linha para pintar o mapa com ela. Cada risco é um bairro{grupo === "seguranca" ? " ou, aqui, uma área de segurança" : ""}.</p>
      <div className="cmp-grupos" role="group" aria-label="Assunto">
        {GRUPOS.map(([g, nome]) => <button key={g} type="button" aria-pressed={g === grupo} onClick={() => { if (g !== grupo) aoVer(primeiro(g)); }}>{nome}</button>)}
      </div>
      <div className="cmp-linhas" key={grupo}>
        {INDICADORES.filter((l) => l.grupo === grupo).map((l) => <Linha key={l.id} l={l} a={a} b={b} base={base} ativa={l === ind} visto={l === ind ? visto : undefined} aoVer={aoVer} />)}
      </div>
      <p className="cmp-nota">{grupo === "seguranca" && a.ais === b.ais ? `Os dois ficam na ${a.ais}: o número é o mesmo, e nenhum leva vantagem.` : "Em destaque, o lado mais favorável a quem vai morar."}</p>
    </section>
  );
}
const primeiro = (g: Grupo) => INDICADORES.find((l) => l.grupo === g)!.id;

function Linha({ l, a, b, base, ativa, visto, aoVer }: { l: Indicador; a: Dado; b: Dado; base: Base; ativa: boolean; visto?: Dado; aoVer(id: string): void }) {
  const { min, max, tracos } = useMemo(() => {
    const v = [...new Set(base.bairros.map(l.de).filter((x) => x != null))], min = Math.min(...v), max = Math.max(...v);
    return { min, max, tracos: v.map((x) => `M${(((x - min) / (max - min || 1)) * 1000).toFixed(0)} 0v10`).join("") };
  }, [l, base]);
  const pos = (v: number) => ({ left: `${((v - min) / (max - min || 1)) * 100}%` }), melhor = lado(l, a, b), media = l.cidade?.(base.cidade), vv = visto && l.de(visto);
  const valor = (r: Dado, qual: "a" | "b", ganhou: boolean) => {
    const v = l.de(r);
    return (
      <span className={`valor lado-${qual}`}>
        <span className="sr">{r.nome}: </span>
        {v == null ? <em className="falta">{falta(l, r)}</em> : <em className={ganhou ? "melhor" : undefined}>{l.texto(v)}</em>}
        {ganhou && <span className="sr"> (melhor)</span>}
        {v != null && <small>{entreTodos(l, r, base.bairros)}</small>}
      </span>
    );
  };
  const va = l.de(a), vb = l.de(b);
  return (
    <button type="button" className={`cmp-linha${l.violencia ? " violencia" : ""}`} aria-pressed={ativa} onClick={() => aoVer(l.id)}>
      <span className="titulo"><b>{l.nome}</b>{media != null && <span className="media"><i aria-hidden="true" />cidade: {l.texto(media)}</span>}{l.nota && <small>{l.nota}</small>}</span>
      {valor(a, "a", melhor < 0)}{valor(b, "b", melhor > 0)}
      <span className="fila" aria-hidden="true">
        <svg viewBox="0 0 1000 10" preserveAspectRatio="none"><path d={tracos} /></svg>
        {media != null && <i className="media" style={pos(media)} />}
        {vv != null && <i className="visto" style={pos(vv)} />}
        {va != null && <i className="pino lado-a" style={pos(va)} />}
        {vb != null && <i className="pino lado-b" style={pos(vb)} />}
      </span>
    </button>
  );
}

/** tudo de uma vez, para quem prefere ler ou usa leitor de tela */
export function Tabela({ a, b, base }: { a: Dado; b: Dado; base: Base }) {
  const coluna = (r: Dado, l: Indicador, ganhou: boolean) => {
    const v = l.de(r);
    return <td className={ganhou ? "melhor" : undefined}>{v == null ? falta(l, r) : l.texto(v)}{v != null && l.pos && ` (${l.pos(r)}º de ${base.bairros.length})`}{ganhou && <span className="sr"> (melhor)</span>}</td>;
  };
  const cabeca = (r: Dado, qual: string) => <th scope="col" className={qual}><Ir href={`/bairro/${r.slug}`}>{r.nome}</Ir></th>;
  return (
    <details className="cmp-tudo">
      <summary>Os {INDICADORES.length} números numa tabela</summary>
      <table className="cmp">
        <caption className="sr">{a.nome} e {b.nome}, lado a lado</caption>
        <thead><tr><td />{cabeca(a, "lado-a")}{cabeca(b, "lado-b")}<th scope="col">Cidade</th></tr></thead>
        <tbody>{INDICADORES.map((l) => {
          const m = lado(l, a, b), c = l.cidade?.(base.cidade);
          return <tr key={l.id} className={l.violencia ? "violencia" : undefined}><th scope="row">{l.nome}{l.nota && <small>{l.nota}</small>}</th>{coluna(a, l, m < 0)}{coluna(b, l, m > 0)}<td>{c == null ? <span aria-label="sem média">–</span> : l.texto(c)}</td></tr>;
        })}</tbody>
      </table>
      <p className="cmp-nota">Em negrito, o lado mais favorável a quem vai morar.</p>
    </details>
  );
}
