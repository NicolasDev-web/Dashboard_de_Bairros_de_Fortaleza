import { Suspense } from "react";
import { Comparador, Quadro } from "@/components/Comparador";
import { Ir } from "@/components/Ir";
import { Menu } from "@/components/Menu";
import { mapaDoComparador } from "@/lib/comparar/mapa";
import { meta } from "@/lib/meta";
import "@/estilos/comparar.css";

export const metadata = meta({
  titulo: "Comparar dois bairros de Fortaleza",
  descricao: "Escolha dois bairros no mapa de Fortaleza e veja lado a lado: renda, esgoto, violência, preço do m², ônibus ao Centro, hospital e praças.",
  caminho: "/comparar",
});

const MAPA = mapaDoComparador();

export default function Comparar() {
  return (
    <div className="pagina-comparar">
      <Menu atual="/comparar" clara />
      <main>
        {/* o servidor já entrega o mapa e os atalhos; os bairros do endereço entram no navegador */}
        <Suspense fallback={<Quadro mapa={MAPA} />}><Comparador mapa={MAPA} /></Suspense>
      </main>
      <footer className="rodape"><p>Bairros de Fortaleza. Tudo é dado público. Ruas e água: <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.</p><Ir href="/#metodo">De onde vêm os números</Ir></footer>
    </div>
  );
}
