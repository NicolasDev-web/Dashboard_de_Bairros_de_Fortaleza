"use client";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import type { Frase } from "@/lib/comparar/indicadores";
import type { BairroMapa, Dado } from "@/lib/comparar/mapa";
import { caixaDe } from "@/lib/comparar/traco";
import { movimentoReduzido } from "@/lib/dom";
import { nf1 } from "@/lib/formato";
import { curvaCss, ms } from "@/lib/movimento";
import type { Lado } from "./dados";

/** A primeira coisa que se lê: os dois recortes na mesma escala, a distância e o que mais os separa. */
export function Resposta({ a, b, da, db, frases, kmPorUnidade, ind, aoVer }: {
  a: BairroMapa; b: BairroMapa; da: Dado; db: Dado; frases: Frase[]; kmPorUnidade: number; ind: string; aoVer(id: string): void;
}) {
  const ca = caixaDe(a[3]), cb = caixaDe(b[3]), lado = Math.max(ca[2] - ca[0], ca[3] - ca[1], cb[2] - cb[0], cb[3] - cb[1]) + 4;
  const km = Math.hypot(a[4] - b[4], a[5] - b[5]) * kmPorUnidade, divisa = da.vizinhos.includes(b[0]);
  const lugar = (l: Lado, r: Dado) => <p className={`lado-${l}`}><span>Regional {r.regional}</span><span>{nf1.format(r.area)} km²</span></p>;
  return (
    <section className="cmp-resposta" aria-labelledby="t-resposta">
      <h2 id="t-resposta" className="sr">{a[1]} e {b[1]}, lado a lado</h2>
      <div className="cmp-formas">
        <Forma q={a} caixa={ca} lado={lado} qual="a" />
        <p className="entre"><b>{nf1.format(km)} km</b><span>de centro a centro</span>{divisa && <span>fazem divisa</span>}</p>
        <Forma q={b} caixa={cb} lado={lado} qual="b" />
        {lugar("a", da)}
        <p className="regua-km" style={{ "--km": 1 / kmPorUnidade / lado } as CSSProperties}><i aria-hidden="true" />1 km</p>
        {lugar("b", db)}
      </div>
      <h3>O que mais separa os dois</h3>
      <div className="cmp-resumo" aria-live="polite">
        {frases.length ? <ul>{frases.map((f) => (
          <li key={f.ind}><button type="button" aria-pressed={f.ind === ind} onClick={() => aoVer(f.ind)}>
            <span>{f.partes.map((p, i) => (typeof p === "string" ? p : <b key={i} className={p === da ? "lado-a" : "lado-b"}>{p.nome}</b>))}</span><Alfinete />
          </button></li>))}</ul>
          : <p>Os dois são muito parecidos em renda, {da.preco && db.preco ? "preço, " : ""}esgoto e violência.</p>}
      </div>
    </section>
  );
}

const Alfinete = () => <svg className="alfinete" viewBox="0 0 16 20" aria-hidden="true"><path d="M8 19C4 13.600 1.500 10.800 1.500 7.500a6.500 6.500 0 0 1 13 0C14.500 10.800 12 13.600 8 19z" /><circle cx="8" cy="7.500" r="2.300" /></svg>;

/** o recorte do bairro; quando entra um novo, ele sai do mapa e pousa aqui */
function Forma({ q, caixa: c, lado, qual }: { q: BairroMapa; caixa: ReturnType<typeof caixaDe>; lado: number; qual: Lado }) {
  const no = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const aqui = no.current?.querySelector("path"), la = document.querySelector(`.bairros [data-b="${q[0]}"]`);
    if (!no.current || !aqui || !la || movimentoReduzido()) return;
    const p = aqui.getBoundingClientRect(), m = la.getBoundingClientRect();
    if (!p.width || m.bottom < 0 || m.top > innerHeight) return;
    const dx = m.left + m.width / 2 - p.left - p.width / 2, dy = m.top + m.height / 2 - p.top - p.height / 2;
    const forma = no.current;
    forma.style.zIndex = "7"; // só no voo: pousado, ele não pode cobrir a lista da busca
    const voo = forma.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${m.width / p.width})` }, { transform: "none" }], { duration: ms("lenta"), easing: curvaCss("mover") });
    voo.onfinish = voo.oncancel = () => { forma.style.zIndex = ""; };
    return () => voo.cancel();
  }, [q]);
  return (
    <svg ref={no} className={`forma lado-${qual}`} viewBox={`${(c[0] + c[2] - lado) / 2} ${(c[1] + c[3] - lado) / 2} ${lado} ${lado}`} aria-hidden="true"><path d={q[3]} /></svg>
  );
}
