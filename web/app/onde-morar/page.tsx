import { Ir } from "@/components/Ir";
import { LigarMorar } from "@/components/Ligar";
import { meta } from "@/lib/meta";
import "@/estilos/morar.css";

export const metadata = meta({
  titulo: "Onde morar em Fortaleza",
  descricao: "Tell it what matters to you and what you can afford: the map shows the neighborhoods of Fortaleza that fit you best.",
  caminho: "/onde-morar",
  cartao: {
    titulo: "Where to live in Fortaleza?",
    descricao: "Tell it what matters to you and what you can afford: the map shows the neighborhoods of Fortaleza that fit you best.",
  },
});

export default function OndeMorar() {
  return (
    <div className="pagina-morar">
      <a className="skip" href="#passos">Pular para o questionário</a>
      <header className="nav" id="topo">
        <Ir className="marca" href="/" aria-label="Bairros de Fortaleza, voltar ao painel"><span className="marca-nome">Bairros</span>{" "}<span className="marca-sub">de Fortaleza</span></Ir>
        <nav className="nav-links" aria-label="Seções">
          <Ir href="/">Painel</Ir>
          <Ir href="/onde-morar" aria-current="page">Onde morar</Ir>
          <Ir href="/transito">Trânsito</Ir>
          <Ir href="/seguranca">Segurança</Ir>
        </nav>
        <Ir className="botao botao-contorno nav-cta" href="/"><span className="botao-icone" aria-hidden="true">←</span>Voltar ao painel</Ir>
      </header>
      {/* Questionário: uma pergunta por tela, a cidade em pixels responde ao fundo */}
      <section className="quiz" id="quiz" aria-label="Questionário">
        <div className="quiz-texto">
          <ol className="progresso" id="progresso" aria-label="Progresso" />
          <div className="passos" id="passos" aria-live="polite" />
          <div className="quiz-nav" id="quiz-nav">
            <button type="button" className="botao botao-contorno-claro" id="voltar" hidden><span className="botao-icone" aria-hidden="true">←</span>Voltar</button>
            <button type="button" className="botao botao-claro" id="avancar" disabled><span className="botao-icone" aria-hidden="true">→</span><span id="avancar-texto">Começar</span></button>
            <span className="quiz-dica" id="quiz-dica" aria-hidden="true">teclas 1–4 escolhem · Enter avança</span>
          </div>
        </div>
        <figure className="quiz-cidade" aria-label="Fortaleza em pixels: os bairros acendem conforme o que você responde">
          <canvas id="cidade-quiz" role="img" aria-label="Mapa em pixels dos bairros de Fortaleza" />
          <div className="cidade-tag" id="quiz-tag" hidden />
          <figcaption className="quiz-legenda" id="quiz-legenda" />
        </figure>
      </section>
      {/* Resultado */}
      <section className="resultado" id="resultado" aria-labelledby="res-titulo" hidden>
        <div className="res-cabeca">
          <div>
            <p className="rotulo res-rotulo"><span className="rotulo-marca" aria-hidden="true" />Seu resultado</p>
            <h1 id="res-titulo" className="res-titulo"><span className="linha"><span>Os bairros que</span></span><span className="linha"><span>combinam com você</span></span></h1>
          </div>
          <div className="res-resumo" id="res-resumo" />
        </div>
        <div className="res-acoes" role="toolbar" aria-label="Ações do resultado">
          <button type="button" className="botao botao-contorno" id="ajustar" aria-expanded="false" aria-controls="ajustes"><span className="botao-icone" aria-hidden="true">±</span>Ajustar respostas</button>
          <button type="button" className="botao botao-contorno" id="refazer"><span className="botao-icone" aria-hidden="true">↺</span>Refazer</button>
          <button type="button" className="botao botao-contorno" id="copiar"><span className="botao-icone" aria-hidden="true">⧉</span><span id="copiar-texto">Copiar link do resultado</span></button>
          <label className="chave"><input type="checkbox" id="ctl-fora" />{" "}<span className="chave-trilho" aria-hidden="true" /> Mostrar fora do orçamento</label>
        </div>
        <div className="ajustes" id="ajustes" hidden />
        <div className="res-aviso" id="res-aviso" />
        <div className="res-grade">
          <div className="mapa-caixa">
            <div id="mapa-morar" className="mapa mapa-morar" aria-label="Mapa dos bairros pela compatibilidade" />
            <div className="legenda" id="legenda-morar" aria-live="polite" />
            <div className="camadas" id="camadas" />
          </div>
          <ol className="cards" id="cards" aria-label="Bairros mais compatíveis" />
        </div>
        <div className="res-metodo">
          <h2>Como a conta é feita</h2>
          <div className="res-metodo-grade">
            <div>
              <h3>Orçamento</h3>
              <p>
                A parcela cabe em 30% da renda familiar. Com financiamento de 30 anos a 10,5% ao ano (tabela Price), isso vira o valor que o banco empresta; somado à entrada, dá o teto do imóvel. O teto é comparado ao preço mediano dos anúncios do bairro coletados pelo PriceRadar, para o número de quartos escolhido. É uma estimativa: banco, prazo e juros reais mudam o número.
              </p>
            </div>
            <div>
              <h3>Notas dos bairros</h3>
              <p>
                Cada critério vira a posição do bairro entre os 121 (0 a 100). Segurança são as mortes violentas da SSPDS por AIS (2019 a 2025, com peso maior nos anos recentes; roubos ficam fora); infraestrutura junta esgoto em rede, água e coleta de lixo do Censo 2022; saúde, lazer, mobilidade, escolas e comércio contam o que o OpenStreetMap registra no bairro e num raio de 500 m em volta, metade por km² e metade por morador; o lazer também usa a área de praças da URBIFOR.
              </p>
            </div>
            <div>
              <h3>Compatibilidade</h3>
              <p>
                É a média das notas pesada pelas suas respostas: não importa 0, pouco 1, importa 2, essencial 4. Num critério essencial, bairro entre os 30% piores perde 30% da compatibilidade. Bairro no limite do orçamento perde 8%; fora dele, sai da lista. As praças do cadastro da URBIFOR (2019) aparecem nos cards e no mapa só como informação: não entram na conta.
              </p>
            </div>
          </div>
        </div>
      </section>
      <footer className="rodape">
        <p>Bairros de Fortaleza. Uma ajuda para começar a procurar, não uma avaliação de imóvel.</p>
        <Ir href="/">Ir para o painel</Ir>
      </footer>
      <LigarMorar />
    </div>
  );
}
