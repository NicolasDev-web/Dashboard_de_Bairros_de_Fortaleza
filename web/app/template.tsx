"use client";
import { usePathname } from "next/navigation";
import { ViewTransition, type ReactNode } from "react";

/** A página que sai some depressa e a nova assenta no lugar; o menu fica parado (ver "troca de página" em base.css).
    A chave é o caminho: sem ela, cada history.replaceState (o # do bairro, do tour, das respostas) animava a página inteira. */
export default function Modelo({ children }: { children: ReactNode }) {
  return <ViewTransition key={usePathname()} enter="pagina" exit="pagina" default="none">{children}</ViewTransition>;
}
