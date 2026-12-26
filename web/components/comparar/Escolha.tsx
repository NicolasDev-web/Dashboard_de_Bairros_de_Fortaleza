"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { achar } from "@/lib/busca";
import type { BairroMapa } from "@/lib/comparar/mapa";
import type { Lado } from "./dados";

/** O lugar de um dos dois bairros: mostra o escolhido e, ao tocar, vira busca por nome. A opção da vez acende no mapa. */
export function Escolha({ lado, valor, outro, bairros, armado, campo, aoArmar, aoEscolher, aoFocar }: {
  lado: Lado; valor?: BairroMapa; outro?: BairroMapa; bairros: BairroMapa[]; armado: boolean; campo: RefObject<HTMLInputElement | null>;
  aoArmar(sim: boolean): void; aoEscolher(slug: string, peloTeclado: boolean): void; aoFocar(slug: string | null): void;
}) {
  const id = useId(), lista = useRef<HTMLUListElement>(null);
  const [termo, setTermo] = useState<string | null>(null), [vez, setVez] = useState(-1);
  const aberto = termo != null, achados = aberto ? achar(bairros, termo, (b) => b[1]) : [];
  const livre = (b: BairroMapa | undefined) => b && b !== outro;

  function marcar(i: number) {
    setVez(i);
    aoFocar(achados[i]?.[0] ?? null);
    const no = lista.current?.children[i] as HTMLElement | undefined, l = lista.current;
    if (no && l) l.scrollTop = Math.min(no.offsetTop, Math.max(l.scrollTop, no.offsetTop + no.offsetHeight - l.clientHeight));
  }
  function abrir() {
    if (aberto) return;
    // fechado, o campo mostra o nome do escolhido; outra coisa ali foi digitada antes de a página ligar
    const escrito = campo.current?.value ?? "";
    setTermo(escrito === (valor?.[1] ?? "") ? "" : escrito); setVez(-1); aoArmar(true);
  }
  // quem chegou ao campo antes de a página ligar já está com ele aberto
  useEffect(() => { if (campo.current && campo.current === document.activeElement) abrir(); }, []);
  function fechar() { setTermo(null); setVez(-1); aoFocar(null); }
  function levar(b: BairroMapa, peloTeclado = false) { fechar(); aoEscolher(b[0], peloTeclado); }
  /** a próxima opção que se pode escolher, pulando o bairro do outro lado */
  function andar(passo: number) {
    let i = vez < 0 ? (passo > 0 ? 0 : achados.length - 1) : vez + passo;
    if (!livre(achados[i])) i += passo;
    if (achados[i]) marcar(i);
  }
  function teclas(e: KeyboardEvent) {
    if (e.key === "Escape") { if (aberto) { e.preventDefault(); fechar(); aoArmar(false); } return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (aberto) andar(e.key === "ArrowDown" ? 1 : -1); else abrir(); return; }
    if (e.key === "Enter" && aberto) {
      e.preventDefault();
      const b = achados[vez] ?? (termo.trim() ? achados.find(livre) : undefined);
      if (b && livre(b)) levar(b, true);
    }
  }
  const nome = valor?.[1], ordinal = lado === "a" ? "Primeiro" : "Segundo";
  return (
    <div className={`cmp-lugar lado-${lado}${nome ? " cheio" : ""}${armado ? " armado" : ""}${aberto ? " aberto" : ""}`}>
      <label htmlFor={id}>{ordinal}<span className="sr"> bairro</span></label>
      {nome && !aberto && <span className={nome.length > 18 ? "nome longo" : nome.length > 12 ? "nome medio" : "nome"} aria-hidden="true">{nome}</span>}
      <input id={id} ref={campo} role="combobox" aria-expanded={aberto} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={vez >= 0 ? `${id}-${vez}` : undefined}
        autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" placeholder={nome ?? "Digite o nome"} value={termo ?? nome ?? ""}
        onFocus={abrir} onClick={abrir} onKeyDown={teclas} onChange={(e) => { setTermo(e.target.value); setVez(-1); aoFocar(null); }}
        // clicar no mapa também tira o foco daqui, mas o lugar continua à espera; passar adiante com Tab, não
        onBlur={(e) => { fechar(); if (e.relatedTarget) aoArmar(false); }} />
      {aberto && (
        <ul className="cmp-lista" id={`${id}-l`} role="listbox" aria-label={`${ordinal} bairro`} ref={lista} onMouseDown={(e) => e.preventDefault()}>
          {achados.map((b, i) => (
            <li key={b[0]} id={`${id}-${i}`} role="option" aria-selected={i === vez} aria-disabled={b === outro || undefined}
              onPointerMove={(e) => { if (e.pointerType === "mouse" && i !== vez) { setVez(i); aoFocar(b[0]); } }} onClick={() => { if (livre(b)) levar(b); }}>
              <b>{b[1]}</b><small>{b === outro ? "já escolhido" : `Regional ${b[2]}`}</small>
            </li>
          ))}
          {!achados.length && <li className="nada" role="presentation">Nenhum bairro com “{termo}”.</li>}
        </ul>
      )}
    </div>
  );
}
