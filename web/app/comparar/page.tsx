import { Suspense } from "react";
import { Comparador } from "@/components/Comparador";
import { Ir } from "@/components/Ir";
import { Menu } from "@/components/Menu";
import { slug } from "@/lib/bairro";
import { POR_NOME } from "@/lib/dados/bairros";
import { meta } from "@/lib/meta";
import "@/estilos/bairro.css";

export const metadata = meta({
  titulo: "Comparar dois bairros de Fortaleza",
  descricao: "Dois bairros de Fortaleza lado a lado: renda, esgoto, violência, preço do m², ônibus ao Centro, hospital e praças.",
  caminho: "/comparar",
});

export default function Comparar() {
  return (
    <div className="pagina-bairro">
      <Menu atual="/comparar" clara />
      <main className="comparar">
        <h1>Comparar dois bairros</h1>
        <Suspense><Comparador nomes={POR_NOME.map((p) => [slug(p.nome), p.nome])} /></Suspense>
      </main>
      <footer className="rodape"><p>Bairros de Fortaleza. Tudo é dado público.</p><Ir href="/#metodo">De onde vêm os números</Ir></footer>
    </div>
  );
}
