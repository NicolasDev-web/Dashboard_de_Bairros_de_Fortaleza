"use client";
import { useState } from "react";
import { compartilhar } from "@/lib/compartilhar";

export function Compartilhar({ titulo, classe = "botao botao-contorno" }: { titulo: string; classe?: string }) {
  const [texto, setTexto] = useState("Compartilhar");
  return (
    <button type="button" className={classe} onClick={async () => {
      const r = await compartilhar(titulo, location.href);
      if (r) { setTexto(r); setTimeout(() => setTexto("Compartilhar"), 2200); }
    }}><span className="botao-icone" aria-hidden="true">↗</span><span aria-live="polite">{texto}</span></button>
  );
}
