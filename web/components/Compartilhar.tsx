"use client";
import { useState } from "react";
import { compartilhar } from "@/lib/compartilhar";
import { abrirFolhaCompartilhar, type BairroNaFolha } from "@/lib/folha-compartilhar";

/** com `bairro`, abre a folha com a imagem para o story; sem ele, compartilha só o link da página */
export function Compartilhar({ titulo, bairro, classe = "botao botao-contorno" }: { titulo: string; bairro?: BairroNaFolha; classe?: string }) {
  const [texto, setTexto] = useState("Compartilhar");
  return (
    <button type="button" className={classe} onClick={async () => {
      if (bairro) return abrirFolhaCompartilhar(bairro);
      const r = await compartilhar(titulo, location.href);
      if (r) { setTexto(r); setTimeout(() => setTexto("Compartilhar"), 2200); }
    }}><span className="botao-icone" aria-hidden="true">↗</span><span aria-live="polite">{texto}</span></button>
  );
}
