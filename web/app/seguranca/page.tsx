import { Ir } from "@/components/Ir";
import { LigarSeguranca } from "@/components/Ligar";
import { meta } from "@/lib/meta";
import "@/estilos/transito.css";
import "@/estilos/seguranca.css";

export const metadata = meta({
  titulo: "A violência em Fortaleza",
  descricao: "Onde a violência pesa mais em Fortaleza, a que horas e quem são as vítimas, com os dados oficiais da SSPDS, por área de segurança.",
  caminho: "/seguranca",
  cartao: { titulo: "A violência em Fortaleza", descricao: "Onde a violência pesa mais em Fortaleza, com os dados oficiais da SSPDS." },
});

export default function Seguranca() {
  return (
    <div className="pagina-seguranca">
      <a className="skip" href="#onde">Pular para o mapa</a>
      <header className="nav" id="topo">
        <Ir className="marca" href="/" aria-label="Bairros de Fortaleza, voltar ao painel"><span className="marca-nome">Bairros</span>{" "}<span className="marca-sub">de Fortaleza</span></Ir>
        <nav className="nav-links" aria-label="Seções">
          <a href="#onde">Onde</a>
          <a href="#tendencia">Tendência</a>
          <a href="#horas">Horário</a>
          <a href="#vitimas">Vítimas</a>
          <a href="#junto">Contexto</a>
          <Ir href="/" className="nav-destaque">Painel</Ir>
        </nav>
        <Ir className="botao botao-contorno nav-cta" href="/"><span className="botao-icone" aria-hidden="true">←</span>Voltar ao painel</Ir>
      </header>
      {/* Abertura */}
      <section className="hero s-hero" aria-labelledby="hero-titulo">
        <div className="hero-texto">
          <p className="rotulo"><span className="rotulo-marca" aria-hidden="true" /><span id="hero-rotulo">Dados oficiais da SSPDS · 10 áreas de segurança</span></p>
          <h1 id="hero-titulo" className="hero-titulo">
            <span className="linha"><span>A violência</span></span>{" "}<span className="linha"><span>em Fortaleza</span></span>{" "}<span className="linha t-sub"><span>onde pesa mais, quando acontece e quem são as vítimas</span></span>
          </h1>
          <div className="hero-pe">
            <p className="hero-lede">
              As mortes violentas em Fortaleza caíram muito em dez anos, mas não pesam igual em toda a cidade. Aqui estão os números oficiais, por área de segurança, sem apontar o dedo para nenhum bairro.
            </p>
            <div className="hero-acoes">
              <a className="botao botao-claro" href="#onde"><span className="botao-icone" aria-hidden="true">+</span>Ver o mapa</a>
              <a className="botao botao-contorno-claro" href="#vitimas"><span className="botao-icone" aria-hidden="true">↳</span>Quem são as vítimas</a>
            </div>
          </div>
        </div>
        <figure className="t-hero-mapa" aria-label="Fortaleza dividida nas 10 áreas de segurança; quanto mais clara a área, maior a taxa de mortes violentas">
          <svg id="hero-mapa" role="img" aria-hidden="true" />
          <figcaption className="hero-legenda"><span className="s-leg-q baixo" aria-hidden="true" />taxa menor <span className="s-leg-q alto" aria-hidden="true" />taxa maior</figcaption>
        </figure>
      </section>
      {/* Frase */}
      <section className="frase" aria-label="Resumo">
        <div className="frase-fixa">
          <p className="frase-texto" id="frase-texto" />
          <dl className="numeros" id="numeros" />
        </div>
      </section>
      {/* 1. Onde */}
      <section className="t-sec" id="onde" aria-labelledby="onde-titulo">
        <div className="secao-cabeca">
          <div>
            <p className="t-kicker s-kicker">01 · Onde</p>
            <h2 id="onde-titulo">Onde a violência pesa mais</h2>
          </div>
          <p className="secao-nota" id="onde-nota">Casos por 100 mil moradores por ano, média de 2023 a 2025. Passe o mouse numa área ou escolha na lista.</p>
        </div>
        <div className="controles">
          <div className="segmentado" id="ctl-indicador" role="group" aria-label="Indicador">
            <button type="button" data-v="cvli" aria-pressed="true">Mortes violentas</button>
            <button type="button" data-v="cvp" aria-pressed="false">Roubos</button>
          </div>
        </div>
        <div className="t-grade">
          <figure className="t-mapa s-mapa" id="mapa-onde-fig">
            <svg id="mapa-onde" role="img" aria-label="Mapa das 10 áreas de segurança de Fortaleza coloridas pela taxa" />
            <div className="t-dica" id="dica-onde" role="status" hidden />
            <figcaption className="t-legenda">
              <span id="leg-onde-titulo">mortes por 100 mil</span>{" "}<span className="t-rampa" id="rampa-onde" aria-hidden="true" />{" "}<span className="t-rampa-rotulos" id="rampa-onde-rotulos" />
            </figcaption>
            <p className="s-aviso">
              <b>Por área, não por bairro.</b> A SSPDS publica os números por AIS (Área Integrada de Segurança). Todos os bairros de uma área aparecem com a mesma cor, o que não quer dizer que o bairro inteiro seja igual.
            </p>
          </figure>
          <aside className="t-lista" aria-labelledby="ranking-onde-titulo">
            <div className="t-lista-cabeca">
              <h3 id="ranking-onde-titulo">As 10 áreas</h3>
              <button type="button" className="link-botao" id="limpar-onde" hidden>Mostrar todas</button>
            </div>
            <ol className="t-ranking s-ranking" id="ranking-onde" />
            <p className="t-nota" id="ranking-onde-nota" />
          </aside>
        </div>
      </section>
      {/* 2. Tendência */}
      <section className="t-sec" id="tendencia" aria-labelledby="tend-titulo">
        <div className="secao-cabeca">
          <div>
            <p className="t-kicker s-kicker">02 · Tendência</p>
            <h2 id="tend-titulo">A área melhorou ou piorou?</h2>
          </div>
          <p className="secao-nota" id="tend-nota" />
        </div>
        <div className="s-agora" id="agora" hidden />
        <div className="s-serie-cidade">
          <div>
            <h3>Fortaleza, 2009 a 2025</h3>
            <p className="t-nota" id="serie-cidade-nota" />
          </div>
          <svg id="serie-cidade" className="t-serie s-serie" role="img" aria-label="Mortes violentas em Fortaleza por ano, de 2009 a 2025" />
        </div>
        <div className="s-multiplos" id="multiplos" />
      </section>
      {/* 3. Horário */}
      <section className="t-sec" id="horas" aria-labelledby="horas-titulo">
        <div className="secao-cabeca">
          <div>
            <p className="t-kicker s-kicker">03 · Hora e dia</p>
            <h2 id="horas-titulo">A que horas acontece</h2>
          </div>
          <p className="secao-nota" id="horas-nota" />
        </div>
        <div className="controles">
          <div className="segmentado" id="ctl-calor" role="group" aria-label="Indicador do mapa de calor">
            <button type="button" data-v="cvli" aria-pressed="true">Mortes violentas</button>
            <button type="button" data-v="cvp" aria-pressed="false">Roubos</button>
          </div>
        </div>
        <figure className="t-calor-fig">
          <div className="t-calor" id="calor" role="img" aria-label="Mapa de calor por hora e dia da semana" />
          <div className="t-dica t-dica-calor" id="dica-calor" role="status" hidden />
          <div className="t-calor-leg" id="calor-leg" />
        </figure>
      </section>
      {/* 4. Vítimas */}
      <section className="t-sec" id="vitimas" aria-labelledby="vit-titulo">
        <div className="secao-cabeca">
          <div>
            <p className="t-kicker s-kicker">04 · Vítimas</p>
            <h2 id="vit-titulo">Quem são as vítimas</h2>
          </div>
          <p className="secao-nota" id="vit-nota" />
        </div>
        <div className="s-vitimas">
          <figure className="s-picto-fig">
            <div className="s-picto" id="picto" role="img" />
            <figcaption className="s-picto-leg" id="picto-leg" />
          </figure>
          <div className="s-barras-grade">
            <div className="s-barras">
              <h3>Idade</h3>
              <div id="b-idade" />
            </div>
            <div className="s-barras">
              <h3>Como morreram</h3>
              <div id="b-meio" />
            </div>
            <div className="s-barras">
              <h3>Até onde estudaram</h3>
              <div id="b-escola" />
            </div>
            <div className="s-barras">
              <h3>Tipo de crime</h3>
              <div id="b-natureza" />
            </div>
          </div>
        </div>
        <div className="s-mulheres" id="mulheres" hidden>
          <div>
            <h3>As mulheres</h3>
            <p id="mulheres-lede" />
          </div>
          <div>
            <div id="mulheres-anos" />
            <p className="s-mulheres-leg"><span><i className="fem" />registradas como feminicídio</span><span><i className="outro" />registradas como homicídio e outros</span></p>
            <p className="t-nota" id="mulheres-nota" />
          </div>
        </div>
        <div className="s-raca" id="raca" hidden>
          <div className="s-raca-texto">
            <h3>Cor da pele</h3>
            <p id="raca-lede" />
            <dl className="s-raca-num" id="raca-num" />
            <p className="t-nota" id="raca-nota" />
          </div>
          <figure className="s-raca-fig">
            <div className="s-raca-barra" id="raca-vitimas" />
            <div className="s-raca-barra" id="raca-pop" />
            <figcaption className="s-raca-leg"><span><i className="neg" />negros (pretos e pardos)</span><span><i className="nn" />brancos, amarelos e indígenas</span></figcaption>
          </figure>
        </div>
      </section>
      {/* 5. Contexto */}
      <section className="t-sec" id="junto" aria-labelledby="junto-titulo">
        <div className="secao-cabeca">
          <div>
            <p className="t-kicker s-kicker">05 · Contexto</p>
            <h2 id="junto-titulo">O que aparece junto</h2>
          </div>
          <p className="secao-nota">
            Dividimos a cidade nas suas 10 áreas de segurança. Escolha uma característica e compare as mortes violentas nas áreas onde ela é mais baixa com as áreas onde é mais alta.
          </p>
        </div>
        <div className="controles">
          <div className="segmentado" id="ctl-fator" role="group" aria-label="Característica">
            <button type="button" data-v="renda" aria-pressed="true">Renda</button>
            <button type="button" data-v="idh" aria-pressed="false">Desenvolvimento (IDH)</button>
            <button type="button" data-v="saneamento" aria-pressed="false">Esgoto</button>
            <button type="button" data-v="negros" aria-pressed="false">Moradores negros</button>
          </div>
        </div>
        <div className="s-comp" id="comparacao" aria-live="polite" />
        <p className="s-comp-frase" id="comp-frase" />
        <div className="s-escada-cabeca">
          <h3 id="escada-titulo">As 10 áreas, da menor para a maior renda</h3>
          <span className="s-escada-leg">mortes violentas por 100 mil moradores, por ano · barra escura: acima da média da cidade</span>
        </div>
        <ol className="s-escada" id="escada" />
        <p className="t-nota" id="junto-nota" />
      </section>
      {/* Método */}
      <section className="metodo" id="metodo" aria-labelledby="metodo-titulo">
        <div className="secao-cabeca">
          <h2 id="metodo-titulo">Como lemos os dados</h2>
          <p className="secao-nota">Os números saem de <code>scripts/03_seguranca.py</code> e <code>scripts/16_seguranca.py</code>. A cor da pele das vítimas vem do SIM/DATASUS.</p>
        </div>
        <div className="metodo-grade">
          <div className="bloco">
            <h3>O que é cada número</h3>
            <p>
              Mortes violentas são os CVLI da SSPDS: homicídio doloso, feminicídio, latrocínio e lesão corporal seguida de morte, uma linha por vítima. Roubos são os CVP, crimes violentos contra o patrimônio, uma linha por ocorrência. As mortes por intervenção policial ficam fora da conta, como faz a SSPDS.
            </p>
          </div>
          <div className="bloco">
            <h3>Taxas e áreas</h3>
            <p>
              A taxa é a média de casos de 2023 a 2025 por 100 mil moradores (Censo 2022), porque áreas grandes têm mais casos só por terem mais gente. A composição de cada AIS vem da página da SSPDS; Praia de Iracema não aparece lá e foi posta na AIS 08. Renda, esgoto e IDH (de 2010, da Prefeitura) são médias dos bairros da área, pesadas pela população.
            </p>
          </div>
          <div className="bloco">
            <h3>Limitações</h3>
            <p>
              A SSPDS não publica crime por bairro. Os números contam onde o crime foi registrado, não onde a vítima mora. Roubo depende de a vítima registrar o boletim, e muita gente não registra. Cerca de 1 mil roubos por ano (uns 5%) vêm sem área definida: entram na taxa da cidade, mas não na de nenhuma área. A SSPDS não informa a raça na maioria dos casos, então a cor da pele vem do SIM, o sistema de mortalidade do Ministério da Saúde, em que quem preenche a declaração de óbito costuma atribuir a cor, enquanto no Censo cada pessoa declara a sua; isso pode exagerar a diferença entre as taxas. Comparar fatores com 10 áreas mostra tendências, não causas.
            </p>
          </div>
        </div>
        <ul className="fontes">
          <li><a href="https://www.ce.gov.br/sspds/estatisticas/dados-detalhados/" rel="noopener">SSPDS, dados detalhados (CVLI e CVP)</a></li>
          <li><a href="https://www.ce.gov.br/sspds/ais/" rel="noopener">SSPDS, composição das AIS</a></li>
          <li><a href="https://www.sspds.ce.gov.br/estatisticas-2-3/" rel="noopener">SSPDS, estatísticas mensais</a></li>
          <li><a href="https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/" rel="noopener">IBGE, Censo 2022</a></li>
          <li><a href="https://dados.fortaleza.ce.gov.br/dataset/desenvolvimento_humano_bairro" rel="noopener">SDE Fortaleza, IDH por bairro</a></li>
          <li><a href="https://datasus.saude.gov.br/transferencia-de-arquivos/" rel="noopener">DATASUS, SIM (declarações de óbito)</a></li>
          <li>
            <a href="https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/" rel="noopener">IBGE, Censo 2022, cor ou raça por setor</a>
          </li>
        </ul>
      </section>
      <footer className="rodape">
        <p>Bairros de Fortaleza · A violência em Fortaleza. Dados da SSPDS de 2009 a abril de 2026.</p>
        <Ir href="/transito">Ver também: O trânsito de Fortaleza →</Ir>{" "}<a href="#topo">Voltar ao topo</a>
      </footer>
      <LigarSeguranca />
    </div>
  );
}
