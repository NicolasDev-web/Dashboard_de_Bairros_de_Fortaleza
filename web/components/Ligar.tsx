"use client";
import { useLayoutEffect } from "react";
import type { IndiceMarcos } from "@/lib/dados/tipos";

/* O HTML da página sai pronto do servidor; estes componentes baixam o código que a deixa interativa e a ligam ao DOM.
   O import fica dentro do efeito porque o Leaflet precisa do navegador para carregar. É useLayoutEffect por causa da saída:
   a limpeza dele roda junto com a troca de página; a do useEffect vem depois, e um import que terminasse nesse meio-tempo
   ligaria a página antiga sobre a nova. */
function useLigar(baixar: () => Promise<() => () => void>) {
  useLayoutEffect(() => {
    let saiu = false, desligar: (() => void) | undefined;
    baixar().then((ligar) => { if (!saiu) desligar = ligar(); })
      .catch((erro) => console.error("Não deu para ligar a página", erro));
    return () => { saiu = true; desligar?.(); };
    // liga uma vez por visita à página
  }, []);
  return null;
}

export const LigarPainel = ({ marcos }: { marcos: IndiceMarcos }) =>
  useLigar(() => import("@/lib/painel").then((m) => () => m.iniciarPainel(marcos)));
export const LigarMorar = () => useLigar(() => import("@/lib/morar").then((m) => m.iniciarMorar));
export const LigarTransito = () => useLigar(() => import("@/lib/transito").then((m) => m.iniciarTransito));
export const LigarSeguranca = () => useLigar(() => import("@/lib/seguranca").then((m) => m.iniciarSeguranca));
