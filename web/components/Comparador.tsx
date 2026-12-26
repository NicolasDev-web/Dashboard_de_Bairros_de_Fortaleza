"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Compartilhar } from "./Compartilhar";
import { baixarBase, type Base, type Lado } from "./comparar/dados";
import { Escolha } from "./comparar/Escolha";
import { Mapa, type Vista } from "./comparar/Mapa";
import { Numeros, Tabela } from "./comparar/Numeros";
import { Resposta } from "./comparar/Resposta";
import { Ir } from "./Ir";
import { diferencas, indicador } from "@/lib/comparar/indicadores";
import type { BairroMapa, MapaCmp } from "@/lib/comparar/mapa";

/**
 * Lê o endereço e avisa. Fica sozinho dentro do Suspense, sem desenhar nada: o useSearchParams faz o React refazer no
 * navegador tudo o que está no mesmo Suspense, e quem já estava digitando perderia o campo.
 */
function Endereco({ aoLer }: { aoLer(sa: string | null, sb: string | null): void }) {
  const busca = useSearchParams(), sa = busca.get("a"), sb = busca.get("b");
  useLayoutEffect(() => aoLer(sa, sb), [sa, sb, aoLer]);
  return null;
}

/** O endereço diz quem são os dois: /comparar?a=meireles&b=coco. O servidor entrega a página sem ninguém escolhido. */
export function Comparador({ mapa }: { mapa: MapaCmp }) {
  const [[sa, sb], setPar] = useState<[string | null, string | null]>([null, null]);
  const ler = useCallback((na: string | null, nb: string | null) => setPar((p) => (p[0] === na && p[1] === nb ? p : [na, nb])), []);
  const achar = (s: string | null) => mapa.bairros.find((x) => x[0] === s);
  const a = achar(sa), b = sb === sa ? undefined : achar(sb);
  const [base, setBase] = useState<Base | null>(null), [falhou, setFalhou] = useState(false), [tentativa, setTentativa] = useState(0);
  const [armado, setArmado] = useState<Lado | null>(null), [foco, setFoco] = useState<string | null>(null), [escolhido, setEscolhido] = useState<string | null>(null), [vista, setVista] = useState<Vista>("par");
  /** quem trocou pelos botões do fim da página volta para ver a resposta; pelo mapa, continua onde está lendo */
  const subir = useRef(false);
  const raiz = useRef<HTMLDivElement>(null), campos = { a: useRef<HTMLInputElement>(null), b: useRef<HTMLInputElement>(null) };

  useEffect(() => { setFalhou(false); baixarBase().then(setBase, () => setFalhou(true)); }, [tentativa]);
  // par novo, por qualquer caminho (toque, busca, voltar do navegador): o mapa se ajeita de novo
  const antes = useRef([a, b]);
  useEffect(() => {
    if (antes.current[0] === a && antes.current[1] === b) return; // ao ligar a página ninguém mudou, e alguém pode já estar digitando
    antes.current = [a, b];
    setVista("par"); setArmado(null); setFoco(null);
    // só depois de a página mudar: no Safari, a rolagem suave para no meio se o conteúdo troca durante ela
    if (subir.current) { subir.current = false; raiz.current?.scrollIntoView({ block: "start" }); }
  }, [a, b]);

  const da = a && base?.bairros.find((r) => r.slug === a[0]), db = b && base?.bairros.find((r) => r.slug === b[0]);
  const frases = useMemo(() => (da && db && base ? diferencas(da, db, base.bairros) : []), [da, db, base]);
  const ind = da && db ? indicador(escolhido ?? frases[0]?.ind ?? "renda") : null;

  /** Quem está no endereço agora. O useSearchParams chega um instante depois, e quem digita depressa já está no segundo bairro. */
  function agora(): [string | undefined, string | undefined] {
    const q = new URLSearchParams(location.search);
    return [achar(q.get("a"))?.[0], achar(q.get("b"))?.[0]];
  }
  function ir(na?: string, nb?: string) {
    const q = new URLSearchParams();
    if (na) q.set("a", na);
    if (nb) q.set("b", nb);
    window.history.pushState(null, "", `/comparar${q.size ? `?${q}` : ""}`);
  }
  function escolher(lado: Lado, slug: string, peloTeclado = false) {
    const [sa, sb] = agora();
    setArmado(null);
    ir(lado === "a" ? slug : sa, lado === "b" ? slug : sb);
    // no teclado, depois do primeiro já se digita o segundo
    const outro = lado === "a" ? "b" : "a";
    if (peloTeclado && !(lado === "a" ? sb : sa)) campos[outro].current?.focus();
  }
  const ver = (id: string) => { setEscolhido(id); setVista("cidade"); };
  const lugar = (lado: Lado, q?: BairroMapa, outro?: BairroMapa) => (
    <Escolha lado={lado} valor={q} outro={outro} bairros={mapa.bairros} armado={armado === lado || (!q && !armado && (lado === "a" || !!outro))} campo={campos[lado]}
      aoArmar={(sim) => setArmado(sim ? lado : null)} aoEscolher={(s, t) => escolher(lado, s, t)} aoFocar={setFoco} />
  );
  const nome = (s: string) => achar(s)?.[1] ?? s;

  return (
    <div className={`cmp-quadro${a && b ? " com-dois" : a || b ? " com-um" : ""}`} ref={raiz}>
      <Suspense fallback={null}><Endereco aoLer={ler} /></Suspense>
      <div className="cmp-topo">
        <div className="cmp-titulo"><h1>Comparar dois bairros</h1>{a && b && <button type="button" className="link-botao" onClick={() => { setEscolhido(null); ir(); }}>Recomeçar</button>}</div>
        <div className="cmp-lugares">
          {lugar("a", a, b)}
          <button type="button" className="cmp-inverter" onClick={() => { const [sa, sb] = agora(); ir(sb, sa); }} aria-label="Trocar os dois de lado" disabled={!a && !b}>⇄</button>
          {lugar("b", b, a)}
        </div>
      </div>

      <Mapa mapa={mapa} a={a} b={b} base={base} ind={ind} armado={armado} foco={foco} aoFocar={setFoco} vista={vista} aoVer={setVista}
        aoEscolher={escolher} aoLimpar={(l) => ir(l === "a" ? undefined : a?.[0], l === "b" ? undefined : b?.[0])} aoPedir={(l) => campos[l].current?.focus()} />

      <div className="cmp-corpo">
        {falhou && (a || b) && <p className="cmp-aviso" role="alert">Não deu para baixar os números. <button type="button" className="link-botao" onClick={() => setTentativa(tentativa + 1)}>Tentar de novo</button></p>}
        {!a && !b && (
          <div className="cmp-atalhos">
            <h2>Ou comece por um destes</h2>
            <ul>{mapa.pares.map((p) => <li key={p.rotulo}><button type="button" onClick={() => ir(p.a, p.b)}><small>{p.rotulo}</small><span>{nome(p.a)} <i>e</i> {nome(p.b)}</span></button></li>)}</ul>
          </div>
        )}
        {!a !== !b && !falhou && <Sugestoes de={(da ?? db)} nome={nome} titulo={`Para pôr ao lado de ${(a ?? b)![1]}`} aoLevar={(s) => escolher(a ? "b" : "a", s)} />}
        {a && b && !falhou && !(da && db) && <p className="cmp-aviso">Baixando os números…</p>}
        {a && b && da && db && base && ind && (
          <>
            <Resposta a={a} b={b} da={da} db={db} frases={frases} kmPorUnidade={mapa.kmPorUnidade} ind={ind.id} aoVer={ver} />
            <Numeros a={da} b={db} base={base} ind={ind} foco={foco} aoVer={ver} />
            <Tabela a={da} b={db} base={base} />
            <section className="cmp-trocas" aria-labelledby="t-trocas">
              <h2 id="t-trocas">Trocar só um lado</h2>
              <Sugestoes de={da} fora={b[0]} lado="a" nome={nome} titulo={`No lugar de ${a[1]}`} aoLevar={(s) => { subir.current = true; escolher("a", s); }} />
              <Sugestoes de={db} fora={a[0]} lado="b" nome={nome} titulo={`No lugar de ${b[1]}`} aoLevar={(s) => { subir.current = true; escolher("b", s); }} />
            </section>
            <div className="cmp-acoes"><Compartilhar titulo={`${a[1]} e ${b[1]}, lado a lado`} /><Ir className="botao botao-contorno" href={`/bairro/${a[0]}`}>Página de {a[1]}</Ir><Ir className="botao botao-contorno" href={`/bairro/${b[0]}`}>Página de {b[1]}</Ir></div>
          </>
        )}
      </div>
    </div>
  );
}

/** vizinhos e parecidos de um bairro, a um toque */
function Sugestoes({ de, fora, lado, nome, titulo, aoLevar }: { de?: Base["bairros"][number]; fora?: string; lado?: Lado; nome(s: string): string; titulo: string; aoLevar(s: string): void }) {
  if (!de) return null;
  const vizinhos = de.vizinhos.filter((s) => s !== fora).slice(0, lado ? 3 : 4), parecidos = de.parecidos.filter((s) => s !== fora && !vizinhos.includes(s)).slice(0, lado ? 2 : 4);
  const fila = (rotulo: string, l: string[]) => l.length > 0 && <div><dt>{rotulo}</dt><dd>{l.map((s) => <button key={s} type="button" onClick={() => aoLevar(s)}>{nome(s)}</button>)}</dd></div>;
  return <div className={`cmp-sugestoes${lado ? ` lado-${lado}` : ""}`}><h3>{lado && <i aria-hidden="true" />}{titulo}</h3><dl>{fila("Vizinhos", vizinhos)}{fila("Parecidos", parecidos)}</dl></div>;
}
