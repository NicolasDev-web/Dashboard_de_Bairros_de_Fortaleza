import { Ir } from "@/components/Ir";
import { LigarTransito } from "@/components/Ligar";
import { meta } from "@/lib/meta";
import "@/estilos/transito.css";

export const metadata = meta({
  titulo: "O trânsito de Fortaleza",
  descricao: "Por onde passa mais carro em Fortaleza, segundo os radares da AMC, e onde o trânsito machuca.",
  caminho: "/transito",
});

export default function Transito() {
  return (
    <div className="pagina-transito">
      <a className="skip" href="#volume">Pular para o mapa</a>
      <header className="nav" id="topo">
        <Ir className="marca" href="/" aria-label="Bairros de Fortaleza, voltar ao painel"><span className="marca-nome">Bairros</span>{" "}<span className="marca-sub">de Fortaleza</span></Ir>
        <nav className="nav-links" aria-label="Seções">
          <a href="#volume">Mais carro</a>
          <a href="#lentidao">Mais lento</a>
          <a href="#sinistros">Sinistros</a>
          <a href="#vitimas">Vítimas</a>
          <a href="#quando">Quando</a>
          <a href="#metodo">Método</a>
          <Ir href="/" className="nav-destaque">Painel</Ir>
        </nav>
        <Ir className="botao botao-contorno nav-cta" href="/"><span className="botao-icone" aria-hidden="true">←</span>Voltar ao painel</Ir>
      </header>
      {/* Abertura */}
      <section className="hero t-hero" aria-labelledby="hero-titulo">
        <div className="hero-texto">
          <p className="rotulo"><span className="rotulo-marca" aria-hidden="true" /><span id="hero-rotulo">Radares da AMC · sinistros de 2015 a 2024</span></p>
          <h1 id="hero-titulo" className="hero-titulo">
            <span className="linha"><span>O trânsito</span></span>{" "}<span className="linha"><span>de Fortaleza</span></span>{" "}<span className="linha t-sub"><span>onde passa mais carro, onde trava e onde machuca</span></span>
          </h1>
          <div className="hero-pe">
            <p className="hero-lede">O que os radares da AMC, os registros de acidentes e o tempo de viagem nas avenidas dizem sobre o dia a dia de quem circula pela cidade.</p>
            <div className="hero-acoes">
              <a className="botao botao-claro" href="#volume"><span className="botao-icone" aria-hidden="true">+</span>Ver as avenidas</a>
              <a className="botao botao-contorno-claro" href="#sinistros"><span className="botao-icone" aria-hidden="true">↳</span>Onde o trânsito machuca</a>
            </div>
          </div>
        </div>
        <figure className="t-hero-mapa" aria-label="Fortaleza com as avenidas medidas pelos radares: quanto mais grossa a linha, mais carros por dia">
          <svg id="hero-mapa" role="img" aria-hidden="true" />
          <figcaption className="hero-legenda"><span className="t-leg-linha fina" aria-hidden="true" />menos carro <span className="t-leg-linha grossa" aria-hidden="true" />mais carro</figcaption>
        </figure>
      </section>
      {/* Frase */}
      <section className="frase" aria-label="Resumo">
        <div className="frase-fixa">
          <p className="frase-texto" id="frase-texto" />
          <dl className="numeros" id="numeros" />
        </div>
      </section>
      {/* 1. Volume */}
      <section className="t-sec" id="volume" aria-labelledby="volume-titulo">
        <div className="secao-cabeca">
          <div>
            <p className="t-kicker">01 · Volume</p>
            <h2 id="volume-titulo">Por onde passa mais carro</h2>
          </div>
          <p className="secao-nota">
            Veículos por dia, somando os dois sentidos, no ponto de cada avenida onde há radar com contagem. Passe o mouse nas linhas ou escolha uma via na lista.
          </p>
        </div>
        <div className="t-grade">
          <figure className="t-mapa" id="mapa-volume-fig">
            <svg id="mapa-volume" role="img" aria-label="Mapa de Fortaleza com as avenidas coloridas pelo número de veículos por dia" />
            <div className="t-dica" id="dica-volume" role="status" hidden />
            <figcaption className="t-legenda">
              <span>veículos por dia</span>{" "}<span className="t-rampa" id="rampa-volume" aria-hidden="true" />{" "}<span className="t-rampa-rotulos" id="rampa-volume-rotulos" />{" "}<button type="button" className="t-pausa" id="pausar-fluxo" aria-pressed="false">❚❚ Pausar o movimento</button>
            </figcaption>
          </figure>
          <aside className="t-lista" aria-labelledby="ranking-titulo">
            <div className="t-lista-cabeca">
              <h3 id="ranking-titulo">As 15 mais carregadas</h3>
              <button type="button" className="link-botao" id="limpar-volume" hidden>Mostrar todas</button>
            </div>
            <ol className="t-ranking" id="ranking-volume" />
            <p className="t-nota">
              Média de <span id="janela-txt">jul/2024 a jun/2025</span>. Os números somam os dois sentidos, o que favorece avenidas de mão dupla; uma avenida pode ter vários pontos de medição, e a lista mostra o mais movimentado. <span id="maior-sentido" />
            </p>
          </aside>
        </div>
      </section>
      {/* 2. Lentidão */}
      <section className="t-sec" id="lentidao" aria-labelledby="lent-titulo">
        <div className="secao-cabeca">
          <div>
            <p className="t-kicker t-kicker-lento">02 · Lentidão</p>
            <h2 id="lent-titulo">Onde o trânsito é mais lento</h2>
          </div>
          <p className="secao-nota" id="lent-nota">Quanto tempo a mais a mesma viagem leva no horário escolhido, comparado com a madrugada, no trânsito típico de um dia útil. Escolha o horário.</p>
        </div>
        <div className="controles">
          <div className="segmentado" id="ctl-hora" role="group" aria-label="Horário">
            <button type="button" data-v="manha" aria-pressed="false">7h30 · manhã</button>
            <button type="button" data-v="almoco" aria-pressed="false">12h · almoço</button>
            <button type="button" data-v="tarde" aria-pressed="true">18h · fim da tarde</button>
          </div>
        </div>
        <dl className="t-numeros t-numeros-lento" id="numeros-lento" />
        <div className="t-grade">
          <figure className="t-mapa" id="mapa-lento-fig">
            <svg id="mapa-lento" role="img" aria-label="Mapa das avenidas de Fortaleza coloridas pelo fator de lentidão" />
            <div className="t-dica" id="dica-lento" role="status" hidden />
            <figcaption className="t-legenda">
              <span>tempo de viagem comparado à madrugada</span>{" "}<span className="t-rampa" id="rampa-lento" aria-hidden="true" />{" "}<span className="t-rampa-rotulos"><span>livre</span><span>· 1,5× ·</span><span>2× ou mais</span></span>{" "}<button type="button" className="t-pausa" id="pausar-lento" aria-pressed="false">❚❚ Pausar o movimento</button>
            </figcaption>
          </figure>
          <aside className="t-lista" aria-labelledby="ranking-lento-titulo">
            <div className="t-lista-cabeca">
              <h3 id="ranking-lento-titulo">Os 12 trechos mais lentos</h3>
              <button type="button" className="link-botao" id="limpar-lento" hidden>Mostrar todos</button>
            </div>
            <ol className="t-ranking t-ranking-lento" id="ranking-lento" />
            <p className="t-nota">Trechos de cerca de 2 km. O fator diz quantas vezes o tempo da madrugada a viagem leva: 2,0× é o dobro.</p>
          </aside>
        </div>
      </section>
      {/* 3. Sinistros */}
      <section className="t-sec t-sec-sinistros" id="sinistros" aria-labelledby="sinistros-titulo">
        <div className="secao-cabeca">
          <div>
            <p className="t-kicker t-kicker-laranja">03 · Segurança no trânsito</p>
            <h2 id="sinistros-titulo">Onde o trânsito machuca</h2>
          </div>
          <p className="secao-nota">
            Cada círculo é um trecho de 150 m onde a AMC registrou pelo menos 8 sinistros entre <span className="anos-sin">2022 e 2024</span>. Quanto maior, mais registros.
          </p>
        </div>
        <dl className="t-numeros" id="numeros-sinistros" />
        <div className="t-grade">
          <figure className="t-mapa">
            <svg id="mapa-sinistros" role="img" aria-label="Mapa de Fortaleza com os pontos de mais sinistros de trânsito" />
            <div className="t-dica" id="dica-sinistros" role="status" hidden />
            <figcaption className="t-legenda">
              <span className="t-bola p" aria-hidden="true" />10 <span className="t-bola m" aria-hidden="true" />50 <span className="t-bola g" aria-hidden="true" />150 sinistros <span className="t-bola morte" aria-hidden="true" />teve morte
            </figcaption>
          </figure>
          <aside className="t-lista" aria-labelledby="vias-sin-titulo">
            <div className="t-lista-cabeca"><h3 id="vias-sin-titulo">Vias com mais sinistros</h3></div>
            <ol className="t-ranking t-ranking-laranja" id="ranking-sinistros" />
            <p className="t-nota">Sinistros a até 35 m da via, <span className="anos-sin">2022 a 2024</span>. Vias longas, como a BR-116, somam mais quilômetros.</p>
          </aside>
        </div>
      </section>
      {/* 4. Quem morre */}
      <section className="t-sec" id="vitimas" aria-labelledby="vitimas-titulo">
        <div className="secao-cabeca">
          <div>
            <p className="t-kicker t-kicker-laranja">04 · Vítimas</p>
            <h2 id="vitimas-titulo">Quem morre no trânsito</h2>
          </div>
          <p className="secao-nota" id="vitimas-nota" />
        </div>
        <div className="v-serie-bloco">
          <div className="v-serie-texto">
            <h3 id="serie-titulo">Mortes no trânsito por ano</h3>
            <p className="t-nota" id="serie-nota" />
          </div>
          <svg id="serie" className="t-serie v-serie" role="img" aria-label="Mortes no trânsito em Fortaleza por ano, desde 2002" />
        </div>
        <div className="v-quem">
          <figure className="v-picto-fig">
            <figcaption className="v-picto-cabeca">
              <h3>As 157 pessoas que morreram em 2023</h3>
              <p className="t-nota">Cada figura é uma pessoa.</p>
            </figcaption>
            <div className="v-picto" id="picto-transito" role="img" />
            <div className="v-picto-leg" id="picto-transito-leg" />
          </figure>
          <div className="v-perfil">
            <h3>Idade de quem morre e de quem se fere</h3>
            <div className="v-idade" id="idade-transito" />
            <p className="t-nota" id="idade-nota" />
          </div>
        </div>
        <div className="v-mundo">
          <div className="v-mundo-texto">
            <h3>Fortaleza e outros lugares</h3>
            <p className="t-nota" id="mundo-nota" />
          </div>
          <ol className="v-mundo-lista" id="mundo" />
        </div>
      </section>
      {/* 5. Quando */}
      <section className="t-sec" id="quando" aria-labelledby="quando-titulo">
        <div className="secao-cabeca">
          <div>
            <p className="t-kicker t-kicker-laranja">05 · Hora e dia</p>
            <h2 id="quando-titulo">Quando acontecem</h2>
          </div>
          <p className="secao-nota" id="quando-nota">Sinistros por hora e dia da semana. Cada quadradinho é a média de registros por semana naquele horário.</p>
        </div>
        <figure className="t-calor-fig">
          <div className="t-calor" id="calor" role="img" aria-label="Mapa de calor dos sinistros por hora e dia da semana" />
          <div className="t-dica t-dica-calor" id="dica-calor" role="status" hidden />
        </figure>
      </section>
      {/* Método */}
      <section className="metodo" id="metodo" aria-labelledby="metodo-titulo">
        <div className="secao-cabeca">
          <h2 id="metodo-titulo">Como lemos os dados</h2>
          <p className="secao-nota">
            Volume e sinistros vêm do Portal de Dados Abertos da Prefeitura de Fortaleza; a lentidão, da Mapbox. Os números saem de <code>scripts/14_transito.py</code> e <code>scripts/15_lentidao.py</code>.
          </p>
        </div>
        <div className="metodo-grade">
          <div className="bloco">
            <h3>Volume</h3>
            <p>
              A AMC publica, para cada radar com contagem, a média de veículos por dia em cada mês. Usamos os últimos 12 meses publicados, com pelo menos 6 meses de contagem. Radares da mesma avenida a até 300 m viram um ponto, com os sentidos somados. A cor de cada avenida vem do ponto de medição mais próximo, até 2 km dele; fora disso a rua fica cinza.
            </p>
          </div>
          <div className="bloco">
            <h3>Lentidão</h3>
            <p>
              As avenidas (classes Expressa e Arterial dos Trechos de Logradouro) foram cortadas em pedaços de cerca de 2 km. Para cada pedaço, nos dois sentidos, a Mapbox Directions API devolveu o tempo de viagem com o trânsito típico de dois dias úteis às 3h, 7h30, 12h e 18h. O fator é o tempo no horário dividido pelo tempo às 3h; cada pedaço mostra o sentido mais lento. Sentidos em que a rota foge da avenida (mão única) ficam de fora.
            </p>
          </div>
          <div className="bloco">
            <h3>Sinistros</h3>
            <p>
              São os registros do SIST, o sistema de sinistros da AMC, hoje dentro da Plataforma VIDA. Ele junta os boletins da AMC com os da CIOPS, da Perícia Forense, do IJF, das polícias rodoviárias, do SAMU e o sistema de mortalidade da Saúde. Os pontos críticos são quadrículas de 150 m; a lista de vias conta os sinistros a até 35 m de cada via principal. As mortes por ano e o perfil das vítimas vêm do Relatório Anual de Segurança Viária 2023 da AMC, que conta os óbitos até um ano depois do sinistro. O dado aberto bate com ele de 2019 em diante, mas tem menos mortes de 2015 a 2018 (255 contra 316 em 2015), por isso a série usa o número do relatório.
            </p>
          </div>
          <div className="bloco">
            <h3>Limitações</h3>
            <p>
              Volume não é lentidão: uma avenida larga pode levar muito carro e fluir bem. O radar mede um ponto, não a avenida inteira, e há vias sem radar. Em vias de mão única, o número é de um sentido só. A AMC trocou os radares por volta de 2023, então não comparamos o volume com anos anteriores. Meses em que um radar contou menos de 30% do seu normal (sensor parado) ficam fora da média, e sinistros duplicados são descartados.
            </p>
          </div>
        </div>
        <ul className="fontes">
          <li><a href="https://dados.fortaleza.ce.gov.br/dataset/volume-trafego-mensal" rel="noopener">AMC, Volume Tráfego Mensal</a></li>
          <li><a href="https://dados.fortaleza.ce.gov.br/dataset/fiscalizacao-eletronica" rel="noopener">AMC, Fiscalização Eletrônica</a></li>
          <li><a href="https://dados.fortaleza.ce.gov.br/dataset/sinistros-transito" rel="noopener">AMC, Sinistros de Trânsito</a></li>
          <li><a href="https://vida.centralamc.com.br/" rel="noopener">AMC, Relatório Anual de Segurança Viária 2023</a></li>
          <li><a href="https://dados.fortaleza.ce.gov.br/dataset/logradouros-fortaleza" rel="noopener">Seuma, Trechos de Logradouro</a></li>
          <li><a href="https://dados.fortaleza.ce.gov.br/" rel="noopener">Prefeitura de Fortaleza, malha de bairros</a></li>
          <li><a href="https://docs.mapbox.com/api/navigation/directions/" rel="noopener">Mapbox Directions API (trânsito típico)</a></li>
        </ul>
      </section>
      <footer className="rodape">
        <p>
          Bairros de Fortaleza · O trânsito de Fortaleza. Volume de jul/2024 a jun/2025, lentidão em trânsito típico de dia útil (Mapbox), sinistros de 2015 a 2024.
        </p>
        <Ir href="/seguranca">Ver também: A violência em Fortaleza →</Ir>{" "}<a href="#topo">Voltar ao topo</a>
      </footer>
      <LigarTransito />
    </div>
  );
}
