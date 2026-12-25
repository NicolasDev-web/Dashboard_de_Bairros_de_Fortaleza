import { ViewTransition, type ReactNode } from "react";

/** A página que sai some depressa e a nova assenta no lugar; o menu fica parado (ver "troca de página" em base.css). */
export default function Modelo({ children }: { children: ReactNode }) {
  return <ViewTransition enter="pagina" exit="pagina" update="pagina" default="none">{children}</ViewTransition>;
}
