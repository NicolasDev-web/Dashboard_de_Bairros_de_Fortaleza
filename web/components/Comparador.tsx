"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { Compartilhar } from "./Compartilhar";
import { Ir } from "./Ir";
import { Contorno } from "./Miolo";
import { nf0, nf1, nfAte2, plural, reais, tempo } from "@/lib/formato";
import type { Cidade, Resumo } from "@/lib/resumo";

interface Base { cidade: Cidade; bairros: Resumo[] }
let base: Promise<Base> | null = null;
const baixarBase = () => (base ??= fetch("/resumo.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Base>; })
  .catch((e) => { base = null; throw e; }));

interface Linha {
  nome: string; de(r: Resumo): number | null; texto(v: number, r: Resumo): string;
  /** 1 = mais é melhor, -1 = menos é melhor, 0 = só informa */
  bom: 1 | -1 | 0;
  /** média da cidade, na mesma medida */
  cidade?(c: Cidade): number;
  falta?(r: Resumo): string; violencia?: boolean; nota?: string;
}
const LINHAS: Linha[] = [
  { nome: "Índice, de 0 a 100", de: (r) => r.indice, texto: (v, r) => `${nf0.format(v)} (${r.pos}º de 121)`, bom: 1 },
  { nome: "Renda por mês", de: (r) => r.renda, texto: reais, bom: 1, cidade: (c) => c.renda, nota: "média da pessoa responsável pela casa, Censo 2022" },
  { nome: "Casas com esgoto em rede", de: (r) => r.saneamento, texto: (v) => `${nf0.format(v)}%`, bom: 1, cidade: (c) => c.saneamento },
  { nome: "Mortes violentas por 100 mil", de: (r) => r.mortes, texto: (v) => nf1.format(v), bom: -1, cidade: (c) => c.mortes, violencia: true, nota: "valor da área de segurança (AIS) inteira" },
  { nome: "Roubos por 100 mil", de: (r) => r.roubos, texto: (v) => nf0.format(v), bom: -1, violencia: true, nota: "valor da área de segurança (AIS) inteira" },
  { nome: "Preço do m²", de: (r) => r.preco, texto: reais, bom: -1, cidade: (c) => c.preco, falta: (r) => (r.anuncios ? `só ${r.anuncios} ${plural(r.anuncios, "anúncio")}` : "sem anúncios"), nota: "mediana dos anúncios" },
  { nome: "Ônibus ao Centro", de: (r) => r.centro, texto: tempo, bom: -1, falta: () => "sem rota em 2h30", nota: "estimativa, saindo de manhã" },
  { nome: "Linhas de ônibus e metrô", de: (r) => r.linhas, texto: (v) => nf0.format(v), bom: 1 },
  { nome: "Hospital mais perto", de: (r) => r.hospital, texto: (v) => `${nf1.format(v)} km`, bom: -1, falta: () => "sem dado" },
  { nome: "Praças por morador", de: (r) => r.pracaPorMorador ?? 0, texto: (v) => `${nfAte2.format(v)} m²`, bom: 1 },
  { nome: "Moradores", de: (r) => r.pop, texto: (v) => nf0.format(v), bom: 0 },
  { nome: "Moradores por km²", de: (r) => r.densidade, texto: (v) => nf0.format(v), bom: 0 },
];

/** o que mais separa os dois, em até três frases; diferença pequena não vira frase */
function diferencas(a: Resumo, b: Resumo): string[] {
  const frases: string[] = [];
  const maior = (de: (r: Resumo) => number) => (de(a) >= de(b) ? [a, b] : [b, a]);
  const [r1, r2] = maior((r) => r.renda), razao = r1.renda / r2.renda;
  if (razao >= 1.1) frases.push(`A renda em ${r1.nome} é ${razao >= 1.95 ? `${nf1.format(razao)} vezes a de ${r2.nome}` : `${nf0.format((razao - 1) * 100)}% maior`}.`);
  if (a.preco && b.preco) {
    const [caro, barato] = maior((r) => r.preco!), d = (1 - barato.preco! / caro.preco!) * 100;
    if (d >= 5) frases.push(`O m² em ${barato.nome} custa ${nf0.format(d)}% menos.`);
  }
  if (a.ais === b.ais) frases.push(`Os dois ficam na ${a.ais}, então a taxa de violência é a mesma.`);
  else {
    const [mais, menos] = maior((r) => r.mortes), d = (1 - menos.mortes / mais.mortes) * 100;
    if (d >= 10) frases.push(`A área de ${menos.nome} tem ${nf0.format(d)}% menos mortes violentas.`);
  }
  const [s1, s2] = maior((r) => r.saneamento);
  if (frases.length < 3 && s1.saneamento - s2.saneamento >= 10) frases.push(`O esgoto em rede chega a ${nf0.format(s1.saneamento)}% das casas em ${s1.nome} e a ${nf0.format(s2.saneamento)}% em ${s2.nome}.`);
  return frases;
}

export function Comparador({ nomes }: { nomes: [slug: string, nome: string][] }) {
  const router = useRouter(), busca = useSearchParams(), [dados, setDados] = useState<Base | null>(null), [falhou, setFalhou] = useState(false), [vez, setVez] = useState(0);
  useEffect(() => { setFalhou(false); baixarBase().then(setDados, () => setFalhou(true)); }, [vez]);
  const existe = (s: string | null) => (s && nomes.some(([x]) => x === s) ? s : "");
  const a = existe(busca.get("a")), b = existe(busca.get("b"));
  const ir = (na: string, nb: string) => {
    const q = new URLSearchParams();
    if (na) q.set("a", na);
    if (nb) q.set("b", nb);
    router.replace(`/comparar${q.size ? `?${q}` : ""}`, { scroll: false });
  };
  const ra = dados?.bairros.find((r) => r.slug === a), rb = dados?.bairros.find((r) => r.slug === b);
  const campo = (id: string, rotulo: string, valor: string, outro: string, mudar: (v: string) => void) => (
    <label className="tj-campo" htmlFor={id}><span className="tj-rotulo">{rotulo}</span>
      <select id={id} value={valor} onChange={(e) => mudar(e.target.value)}>
        <option value="">Escolha um bairro</option>
        {nomes.map(([s, n]) => <option key={s} value={s} disabled={s === outro}>{n}</option>)}
      </select>
    </label>
  );
  return (
    <>
      <div className="cmp-form">
        {campo("cmp-a", "Primeiro bairro", a, b, (v) => ir(v, b))}
        <button type="button" className="tj-trocar" onClick={() => ir(b, a)} aria-label="Trocar os dois de lado" disabled={!a && !b}>⇄</button>
        {campo("cmp-b", "Segundo bairro", b, a, (v) => ir(a, v))}
      </div>
      {falhou && <p className="cmp-aviso" role="alert">Não deu para baixar os números. <button type="button" className="link-botao" onClick={() => setVez(vez + 1)}>Tentar de novo</button></p>}
      {!ra || !rb ? !falhou && (
        <div className="cmp-aviso">
          {(a && b) ? <p>Baixando os números…</p> : <>
            <p>{a || b ? "Falta escolher o outro bairro." : "Escolha os dois bairros acima ou comece por um destes pares:"}</p>
            {!a && !b && <p className="ficha-chips">{[["meireles", "bom-jardim"], ["messejana", "parangaba"], ["benfica", "fatima"], ["aldeota", "coco"]].map(([x, y]) => (
              <button key={x} type="button" onClick={() => ir(x, y)}>{nomes.find(([s]) => s === x)?.[1]} e {nomes.find(([s]) => s === y)?.[1]}</button>))}</p>}
          </>}
        </div>
      ) : <Quadro a={ra} b={rb} cidade={dados!.cidade} />}
    </>
  );
}

function Quadro({ a, b, cidade }: { a: Resumo; b: Resumo; cidade: Cidade }) {
  const frases = diferencas(a, b);
  const cabeca = (r: Resumo) => (
    <th scope="col"><Ir href={`/bairro/${r.slug}`}><Contorno d={r.forma} /><span><b>{r.nome}</b><small>Regional {r.regional}</small></span></Ir></th>
  );
  return (
    <>
      <p className="cmp-resumo" aria-live="polite">{frases.length ? frases.join(" ") : "Os dois são muito parecidos em renda, preço e violência."}</p>
      <table className="cmp">
        <caption className="sr">{a.nome} e {b.nome}, lado a lado</caption>
        <thead><tr>{cabeca(a)}<td />{cabeca(b)}</tr></thead>
        <tbody>
          {LINHAS.map((l) => {
            const va = l.de(a), vb = l.de(b), vc = l.cidade?.(cidade), max = Math.max(va ?? 0, vb ?? 0, vc ?? 0) || 1;
            // compara o que está escrito: valores que aparecem iguais não têm lado melhor
            const igual = va == null || vb == null || l.texto(va, a) === l.texto(vb, b), lado = igual || !l.bom ? 0 : Math.sign((va - vb) * l.bom);
            const celula = (r: Resumo, v: number | null, melhor: boolean, classe: string) => (
              <td className={`${classe}${melhor ? " melhor" : ""}`}>
                <span className="cmp-valor">{v == null ? <small>{l.falta?.(r) ?? "–"}</small> : l.texto(v, r)}{melhor && <span className="sr"> (melhor)</span>}</span>
                <span className="cmp-barra" aria-hidden="true">{v != null && <i style={{ width: `${(v / max) * 100}%` }} />}{vc != null && <em style={{ "--c": `${(vc / max) * 100}%` } as CSSProperties} />}</span>
              </td>
            );
            return (
              <tr key={l.nome} className={l.violencia ? "violencia" : undefined}>
                {celula(a, va, lado > 0, "lado-a")}
                <th scope="row">{l.nome}{(vc != null || l.nota) && <small>{[vc != null && `cidade: ${l.texto(vc, a)}`, l.nota].filter(Boolean).join("; ")}</small>}</th>
                {celula(b, vb, lado < 0, "lado-b")}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="b-nota">Em destaque, o lado mais favorável a quem vai morar. O risco nas barras é a média da cidade.</p>
      <div className="b-acoes"><Compartilhar titulo={`${a.nome} e ${b.nome}, lado a lado`} /><Ir className="botao botao-contorno" href={`/bairro/${a.slug}`}>Página de {a.nome}</Ir><Ir className="botao botao-contorno" href={`/bairro/${b.slug}`}>Página de {b.nome}</Ir></div>
    </>
  );
}
