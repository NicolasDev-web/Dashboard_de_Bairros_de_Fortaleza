"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Ir } from "./Ir";
import { semAcento } from "@/lib/formato";
import "@/estilos/menu-quiz.css";

type Nome = [id: number, nome: string, slug: string, regional: number];
export type Secao = [href: string, nome: string];
const PAGINAS: Secao[] = [["/", "Mapa"], ["/onde-morar", "Onde morar"], ["/comparar", "Comparar"], ["/transito", "Trânsito"], ["/seguranca", "Segurança"]];
/** o quiz leva um selo, no menu e na folha do celular */
const Rotulo = ({ href, nome }: { href: string; nome: string }) => <>{nome}{href === "/onde-morar" && <>{" "}<span className="selo-quiz">quiz</span></>}</>;

let nomes: Promise<Nome[]> | null = null;
const baixarNomes = () => (nomes ??= fetch("/nomes.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Nome[]>; })
  .catch((e) => { nomes = null; throw e; }));

const Lupa = () => <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 4 4" /></svg>;

/** Menu de todas as páginas: links, busca de bairro e, no celular, tudo numa folha. `clara` = página sem abertura escura;
    `sobre` = seção escura que, ao sair da tela, deixa o menu claro (nas páginas com código próprio, é ele que faz isso). */
export function Menu({ atual, secoes = [], clara = false, sobre }: { atual?: string; secoes?: Secao[]; clara?: boolean; sobre?: string }) {
  const folha = useRef<HTMLDialogElement>(null), campo = useRef<HTMLInputElement>(null), dobra = useRef<HTMLDetailsElement>(null);
  const [lista, setLista] = useState<Nome[]>([]), [termo, setTermo] = useState(""), [modo, setModo] = useState<"menu" | "busca">("busca"), [falhou, setFalhou] = useState(false);

  function abrir(m: "menu" | "busca") {
    setModo(m); setTermo(""); setFalhou(false);
    baixarNomes().then(setLista, () => setFalhou(true));
    folha.current?.showModal();
    if (m === "busca") campo.current?.focus();
  }
  const fechar = () => folha.current?.close();
  useEffect(() => {
    const tecla = (e: globalThis.KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || alvo.closest("input, select, textarea, dialog[open]") || document.querySelector("dialog[open]")) return;
      e.preventDefault(); abrir("busca");
    };
    const fora = (e: MouseEvent) => { if (dobra.current?.open && !dobra.current.contains(e.target as Node)) dobra.current.open = false; };
    document.addEventListener("keydown", tecla); document.addEventListener("click", fora);
    return () => { document.removeEventListener("keydown", tecla); document.removeEventListener("click", fora); };
  }, []);

  useEffect(() => {
    const escura = sobre && document.querySelector(sobre), nav = document.getElementById("topo");
    if (!escura || !nav) return;
    const io = new IntersectionObserver((ents) => nav.classList.toggle("clara", !ents[ents.length - 1].isIntersecting), { rootMargin: "-64px 0px 0px" });
    io.observe(escura);
    return () => io.disconnect();
  }, [sobre]);

  const t = semAcento(termo.trim());
  // quem começa com o termo vem antes de quem só o contém
  const achados = lista.filter(([, n]) => semAcento(n).includes(t)).sort((a, b) => Number(semAcento(b[1]).startsWith(t)) - Number(semAcento(a[1]).startsWith(t)));
  const mostrarBairros = modo === "busca" || t !== "";
  /** setas andam pelos resultados; Enter no campo abre o primeiro */
  function teclas(e: KeyboardEvent<HTMLDialogElement>) {
    const links = [...e.currentTarget.querySelectorAll<HTMLAnchorElement>(".busca-ir")], i = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === "ArrowDown") { e.preventDefault(); links[Math.min(i + 1, links.length - 1)]?.focus(); }
    else if (e.key === "ArrowUp" && i >= 0) { e.preventDefault(); (links[i - 1] ?? campo.current)?.focus(); }
    else if (e.key === "Enter" && e.target === campo.current && t) { e.preventDefault(); links[0]?.click(); }
  }
  const itens = (links: Secao[]) => links.map(([href, nome]) => (
    <li key={href}>{href.startsWith("#") ? <a href={href} onClick={fechar}>{nome}</a> : <Ir href={href} onClick={fechar} aria-current={href === atual ? "page" : undefined}><Rotulo href={href} nome={nome} /></Ir>}</li>
  ));

  return (
    <header className={clara ? "nav clara" : "nav"} id="topo">
      <Ir className="marca" href="/" aria-label="Bairros de Fortaleza, início"><span className="marca-nome">Bairros</span>{" "}<span className="marca-sub">de Fortaleza</span></Ir>
      <nav className="nav-links" aria-label="Páginas">
        {PAGINAS.map(([href, nome]) => <Ir key={href} href={href} aria-current={href === atual ? "page" : undefined}><Rotulo href={href} nome={nome} /></Ir>)}
      </nav>
      <div className="nav-lado">
        {secoes.length > 0 && (
          <details className="nav-secoes" ref={dobra}>
            <summary>Nesta página</summary>
            <ul>{secoes.map(([href, nome]) => <li key={href}><a href={href} onClick={() => { dobra.current!.open = false; }}>{nome}</a></li>)}</ul>
          </details>
        )}
        <button type="button" className="nav-bt" onClick={() => abrir("busca")}><Lupa /><span>Buscar bairro</span></button>
        <button type="button" className="nav-bt nav-hamb" onClick={() => abrir("menu")}>Menu</button>
      </div>
      <dialog className="folha-menu" ref={folha} aria-label={modo === "menu" ? "Menu" : "Buscar bairro"} onKeyDown={teclas} onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
        <div className="folha-menu-caixa">
          <div className="folha-menu-topo">
            <label className="folha-busca"><Lupa /><span className="sr">Buscar bairro</span>
              <input ref={campo} type="search" placeholder="Buscar bairro" autoComplete="off" value={termo} onChange={(e) => setTermo(e.target.value)} />
            </label>
            <button type="button" className="folha-fechar" onClick={fechar} aria-label="Fechar">×</button>
          </div>
          {!mostrarBairros && <nav className="folha-links" aria-label="Menu"><ul>{itens(PAGINAS)}</ul>{secoes.length > 0 && <><p>Nesta página</p><ul className="folha-secoes">{itens(secoes)}</ul></>}</nav>}
          {mostrarBairros && (falhou ? <p className="folha-vazio">Não deu para baixar a lista. Confira a conexão e abra de novo.</p>
            : lista.length > 0 && !achados.length ? <p className="folha-vazio">Nenhum bairro com “{termo}”.</p>
            : <ul className="folha-bairros">{achados.map(([id, nome, slug, reg]) => (
              <li key={id}>
                <Ir className="busca-ir" href={`/bairro/${slug}`} onClick={fechar}><b>{nome}</b><small>Regional {reg}</small></Ir>
                {/* no painel, só o # muda, e o mapa responde a ele */}
                {atual === "/" ? <a href={`#b=${id}`} onClick={fechar}>ver no mapa</a> : <Ir href={`/#b=${id}`} onClick={fechar}>ver no mapa</Ir>}
              </li>))}</ul>)}
        </div>
      </dialog>
    </header>
  );
}
