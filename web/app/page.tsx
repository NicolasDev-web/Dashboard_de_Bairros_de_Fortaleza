import { ChamadaMorar } from "@/components/ChamadaMorar";
import { Ir } from "@/components/Ir";
import { Menu } from "@/components/Menu";
import { LigarPainel } from "@/components/Ligar";
import { indiceMarcos } from "@/lib/dados/historias";
import { meta } from "@/lib/meta";
import { azulejos } from "@/lib/morar/azulejos";
import "@/estilos/chamada-morar.css";

export const metadata = meta({
  titulo: "Bairros de Fortaleza",
  descricao: "Índice de renda, saneamento e segurança dos 121 bairros de Fortaleza, com a evolução entre os Censos de 2010 e 2022.",
  caminho: "/",
  cartao: {
    titulo: "Bairros de Fortaleza: where to live in Fortaleza?",
    descricao: "All 121 neighborhoods of Fortaleza, Brazil, compared by income, sanitation, safety, bus travel time and price per m², with open data, plus a quiz that finds the ones that fit you.",
  },
});

export default function Painel() {
  return (
    <div className="pagina-painel">
      <a className="skip" href="#mapa">Pular para o mapa</a>
      <Menu atual="/" secoes={[["#quiz", "Que bairro combina com você"], ["#mapa", "Mapa dos bairros"], ["#trajeto", "Tempo de ônibus"], ["#evolucao", "Evolução 2010–2022"], ["#precos", "Preço do m²"], ["#analises", "Mais análises"], ["#metodo", "De onde vêm os números"]]} />
      {/* Abertura: a cidade em pixels */}
      <section className="hero" aria-labelledby="hero-titulo">
        <div className="hero-texto">
          <p className="rotulo"><span className="rotulo-marca" aria-hidden="true" />121 bairros, dois censos, sete anos de segurança</p>
          <h1 id="hero-titulo" className="hero-titulo"><span className="linha"><span>Onde morar</span></span>{" "}<span className="linha"><span>em Fortaleza</span></span></h1>
          <div className="hero-pe">
            <p className="hero-lede">Um índice que junta renda, saneamento e segurança de cada bairro da cidade, e mostra quanto cada um mudou entre 2010 e 2022.</p>
            <div className="hero-acoes">
              <Ir className="botao botao-claro" href="/onde-morar"><span className="botao-icone" aria-hidden="true">?</span>Descobrir o meu bairro</Ir>
              <a className="botao botao-contorno-claro" href="#mapa"><span className="botao-icone" aria-hidden="true">+</span>Explorar o mapa</a>
              <a className="botao botao-contorno-claro" href="#evolucao"><span className="botao-icone" aria-hidden="true">↳</span>Ver a evolução</a>
            </div>
          </div>
        </div>
        <figure className="hero-cidade" aria-label="Fortaleza desenhada em pixels: quanto maior e mais claro o pixel, maior o índice do bairro">
          <canvas id="cidade" role="img" aria-label="Mapa em pixels dos bairros de Fortaleza pelo índice" />
          <div className="cidade-tag" id="cidade-tag" hidden />
          <figcaption className="hero-legenda">
            <span className="hero-cena" id="cidade-cena" />
            <span className="hero-escala" id="cidade-escala">
              <span className="px px-p" aria-hidden="true" />índice baixo <span className="px px-g" aria-hidden="true" />índice alto
            </span>
            <span className="hero-cenas" id="cidade-cenas" role="group" aria-label="Figuras da abertura" />
          </figcaption>
        </figure>
      </section>
      {/* O quiz "Onde morar" começa aqui: a primeira pergunta já se responde */}
      <ChamadaMorar azulejos={azulejos()} />
      {/* Frase que se revela com a rolagem */}
      <section className="frase" aria-label="Resumo">
        <div className="frase-fixa">
          <p className="frase-texto" id="frase-texto">Em doze anos, a rede de esgoto chegou a mais 13 de cada 100 casas da cidade. A renda real de quem sustenta a casa, porém, caiu em 73 dos 121 bairros.</p>
          <dl className="numeros" id="numeros" />
        </div>
      </section>
      {/* Explorador */}
      <section className="explorar" id="mapa" aria-labelledby="mapa-titulo">
        <div className="secao-cabeca">
          <h2 id="mapa-titulo">Mapa dos bairros</h2>
          <p className="secao-nota">Escolha o que pintar no mapa. Clique num bairro para ver os números dele.</p>
        </div>
        <div className="controles" role="toolbar" aria-label="Controles do mapa">
          <div className="segmentado" id="ctl-indicador" role="group" aria-label="Indicador">
            <button type="button" data-v="indice" aria-pressed="true">Índice</button>
            <button type="button" data-v="renda" aria-pressed="false">Renda</button>
            <button type="button" data-v="saneamento" aria-pressed="false">Saneamento</button>
            <button type="button" data-v="seguranca" aria-pressed="false">Segurança</button>
            <button type="button" data-v="evolucao" aria-pressed="false">Evolução</button>
          </div>
          <div className="segmentado" id="ctl-ano" role="group" aria-label="Ano do censo">
            <button type="button" data-v="2010" aria-pressed="false">2010</button>
            <button type="button" data-v="2022" aria-pressed="true">2022</button>
          </div>
        </div>
        <div className="pesos" id="pesos">
          <p className="pesos-titulo">Peso de cada eixo no índice</p>
          <label>Renda <input type="range" min="0" max="10" defaultValue="5" data-eixo="renda" /><output>33%</output></label>
          <label>Saneamento <input type="range" min="0" max="10" defaultValue="5" data-eixo="saneamento" /><output>33%</output></label>
          <label>Segurança <input type="range" min="0" max="10" defaultValue="5" data-eixo="seguranca" /><output>33%</output></label>
          <button type="button" className="link-botao" id="pesos-reset">Voltar aos pesos iguais</button>
        </div>
        <div className="explorar-grade">
          <div className="mapa-caixa">
            <div id="mapa-leaflet" className="mapa" aria-label="Mapa coroplético dos bairros" />
            <div className="camadas-mapa" id="camadas-mapa">
              <button type="button" className="camadas-botao" id="camadas-botao" aria-expanded="false" aria-controls="camadas-painel">
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M8 1.5 15 5 8 8.5 1 5Z" />
                  <path d="M1 8l7 3.5L15 8" fill="none" />
                  <path d="M1 11l7 3.5 7-3.5" fill="none" />
                </svg>
                Camadas<span className="camadas-conta" id="camadas-conta" hidden />
              </button>
              <div className="camadas-painel" id="camadas-painel" hidden>
                <p className="camadas-sec">Sobre o mapa</p>
                <label className="camada-item" id="chave-marcos">
                  <span className="camada-amostra amostra-marcos" aria-hidden="true" />
                  <span className="camada-nome">Monumentos 3D<small id="marcos-sub">31 na cidade</small><small className="camada-dica">de perto, o retrato da maquete</small></span>
                  <input type="checkbox" id="ctl-marcos" defaultChecked />
                  <span className="chave-trilho" aria-hidden="true" />
                </label>
                <label className="camada-item" id="chave-paradas">
                  <span className="camada-amostra amostra-paradas" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>
                  <span className="camada-nome">Paradas de ônibus<small id="paradas-sub">ETUFOR, ARCE e metrô</small><small className="camada-dica">quadrado escuro: mais paradas</small></span>
                  <input type="checkbox" id="ctl-paradas" />
                  <span className="chave-trilho" aria-hidden="true" />
                </label>
                <label className="camada-item" id="chave-pracas">
                  <span className="camada-amostra amostra-pracas" aria-hidden="true" />
                  <span className="camada-nome">Praças<small id="pracas-sub">URBIFOR, 2019</small><small className="camada-dica">de perto, o contorno e o nome</small></span>
                  <input type="checkbox" id="ctl-pracas" />
                  <span className="chave-trilho" aria-hidden="true" />
                </label>
                <label className="camada-item" id="chave-hospitais">
                  <span className="camada-amostra amostra-hospitais" aria-hidden="true" />
                  <span className="camada-nome">Hospitais<small id="hospitais-sub">OpenStreetMap</small><small className="camada-dica">de perto, o nome</small></span>
                  <input type="checkbox" id="ctl-hospitais" />
                  <span className="chave-trilho" aria-hidden="true" />
                </label>
                <label className="camada-item" id="chave-strava">
                  <span className="camada-amostra amostra-strava" aria-hidden="true" />
                  <span className="camada-nome">Calor do Strava<small id="strava-sub">corrida e pedal</small><small className="camada-dica">linha clara: mais gente passa</small></span>
                  <input type="checkbox" id="ctl-strava" />
                  <span className="chave-trilho" aria-hidden="true" />
                </label>
                <div className="camadas-rotas" id="camadas-rotas">
                  <p className="camadas-sec">Rotas mais feitas</p>
                  <div className="segmentado" id="ctl-rotas" role="group" aria-label="Rotas mais feitas">
                    <button type="button" data-v="nenhuma" aria-pressed="true">Nenhuma</button>
                    <button type="button" data-v="run" aria-pressed="false">Corrida</button>
                    <button type="button" data-v="ride" aria-pressed="false">Pedal</button>
                  </div>
                </div>
              </div>
            </div>
            <button type="button" className="tela-botao" id="tela-botao" aria-label="Ver o mapa em tela cheia">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" /></svg>
              <span>Tela cheia</span>
            </button>
            <div className="legenda" id="legenda" aria-live="polite" />
            <p className="mapa-aviso" id="mapa-aviso" hidden />
          </div>
          <aside className="painel">
            <article className="ficha" id="ficha" aria-live="polite" />
            <div className="ranking rotas" id="rotas" hidden />
            <div className="ranking" id="ranking">
              <div className="ranking-cabeca">
                <h3>Ranking</h3>
                <button type="button" className="link-botao" id="ranking-ordem" aria-label="Inverter ordem do ranking">Melhores primeiro</button>
              </div>
              <label className="busca"><span className="sr">Buscar bairro</span>{" "}<input type="search" id="busca" placeholder="Buscar bairro" autoComplete="off" /></label>
              <ol className="ranking-lista" id="ranking-lista" />
            </div>
          </aside>
        </div>
      </section>
      {/* Como chegar de ônibus: tempo e rotas entre bairros e polos (scripts/12_transporte.py) */}
      <section className="trajeto" id="trajeto" aria-labelledby="trajeto-titulo">
        <div className="secao-cabeca">
          <h2 id="trajeto-titulo">Quanto tempo de ônibus</h2>
          <p className="secao-nota" id="trajeto-nota">Escolha de onde sai e para onde vai: o tempo estimado de porta a porta e as linhas para chegar lá.</p>
        </div>
        <div className="tj-form">
          <label className="tj-campo">
            <span className="tj-rotulo"><i className="tj-ponto tj-a" aria-hidden="true">A</i>Saindo de</span>{" "}<select id="tj-origem" aria-label="Bairro de saída" />
          </label>
              <button type="button" className="tj-trocar" id="tj-trocar" aria-label="Inverter saída e chegada" title="Inverter">⇄</button>
          <label className="tj-campo"><span className="tj-rotulo"><i className="tj-ponto tj-b" aria-hidden="true">B</i>Indo para</span>{" "}<select id="tj-destino" aria-label="Destino" /></label>
        </div>
        <div className="tj-polos" id="tj-polos" role="group" aria-label="Polos da cidade" />
        <div className="tj-grade">
          <div className="tj-resultado" id="tj-resultado" aria-live="polite" />
          <div className="mapa-caixa">
            <div id="mapa-trajeto" className="mapa mapa-trajeto" aria-label="Mapa da rota" />
            <div className="legenda tj-legenda" id="tj-legenda" />
          </div>
        </div>
      </section>
      {/* Evolução 2010 → 2022 */}
      <section className="evolucao" id="evolucao" aria-labelledby="evo-titulo">
        <div className="secao-cabeca">
          <h2 id="evo-titulo">Como cada bairro mudou de 2010 a 2022</h2>
          <p className="secao-nota">Cada linha é um bairro, ordenado da maior perda ao maior ganho. A renda de 2010 está corrigida pela inflação.</p>
        </div>
        <div className="segmentado" id="ctl-evo" role="group" aria-label="Medida da evolução">
          <button type="button" data-v="var_indice_socio" aria-pressed="true">Renda e saneamento</button>
          <button type="button" data-v="var_renda_real_pct" aria-pressed="false">Renda real</button>
          <button type="button" data-v="var_saneamento_pp" aria-pressed="false">Esgoto em rede</button>
        </div>
        <div className="linhas-caixa">
          <svg id="linhas" className="linhas" role="img" aria-labelledby="evo-titulo" />
          <div className="dica" id="linhas-dica" hidden />
        </div>
        <div className="extremos" id="extremos" />
      </section>
      {/* Preço do m² por regional (PriceRadar) */}
      <section className="precos" id="precos" aria-labelledby="precos-titulo">
        <div className="secao-cabeca">
          <h2 id="precos-titulo">Quanto custa o m² em cada regional</h2>
          <p className="secao-nota" id="precos-nota">Preço pedido nos anúncios de venda de apartamentos, coletados pelo PriceRadar e separados pelas 12 regionais da prefeitura.</p>
        </div>
        <div className="controles" role="toolbar" aria-label="Controles de preço">
          <div className="segmentado" id="ctl-medida" role="group" aria-label="Medida">
            <button type="button" data-v="mediana" aria-pressed="true">Mediana</button>
            <button type="button" data-v="media" aria-pressed="false">Média</button>
          </div>
          <div className="segmentado" id="ctl-quartos" role="group" aria-label="Quartos">
            <span className="seg-rotulo" aria-hidden="true">Quartos</span>
            <button type="button" data-v="todos" aria-pressed="true">Todos</button>
            <button type="button" data-v="1" aria-pressed="false">1</button>
            <button type="button" data-v="2" aria-pressed="false">2</button>
            <button type="button" data-v="3" aria-pressed="false">3</button>
            <button type="button" data-v="4+" aria-pressed="false">4+</button>
          </div>
        </div>
        <div className="precos-grade">
          <div className="mapa-caixa">
            <div id="mapa-precos" className="mapa mapa-precos" aria-label="Mapa das regionais pelo preço do m²" />
            <div className="legenda" id="legenda-precos" aria-live="polite" />
          </div>
          <div className="ranking regionais" id="regionais">
            <div className="ranking-cabeca"><h3>Regionais, do m² mais caro ao mais barato</h3></div>
            <ol className="regionais-lista" id="regionais-lista" />
            <p className="regionais-pe" id="regionais-pe" />
          </div>
        </div>
        <div className="regional-detalhe" id="regional-detalhe" aria-live="polite" />
      </section>
      {/* Método */}
      {/* Análises especiais */}
      <section className="analises" id="analises" aria-labelledby="analises-titulo">
        <div className="secao-cabeca">
          <h2 id="analises-titulo">Mais análises</h2>
          <p className="secao-nota">Duas reportagens em dados sobre a cidade inteira, cada uma numa página própria.</p>
        </div>
        <div className="analises-grade">
          <Ir className="analise-card analise-transito" href="/transito">
            <span className="analise-kicker">Trânsito</span>
            <span className="analise-titulo">O trânsito de Fortaleza</span>
            <span className="analise-texto">Por onde passa mais carro, onde o trânsito fica mais lento no pico e onde ele machuca. Radares e sinistros da AMC, trânsito típico da Mapbox.</span>
            <span className="analise-ir">Abrir <span aria-hidden="true">→</span></span>
          </Ir>
          <Ir className="analise-card analise-seguranca" href="/seguranca">
            <span className="analise-kicker">Segurança</span>
            <span className="analise-titulo">A violência em Fortaleza</span>
            <span className="analise-texto">Onde a violência pesa mais, a que horas, quem são as vítimas e o que aparece junto. Dados oficiais da SSPDS e do SIM, por área de segurança.</span>
            <span className="analise-ir">Abrir <span aria-hidden="true">→</span></span>
          </Ir>
        </div>
      </section>
      <section className="metodo" id="metodo" aria-labelledby="metodo-titulo">
        <div className="secao-cabeca">
          <h2 id="metodo-titulo">De onde vêm os números</h2>
          <p className="secao-nota">Tudo é dado público. Os scripts que montam cada tabela estão no repositório.</p>
        </div>
        <div className="metodo-grade">
          <div className="bloco">
            <h3>Renda</h3>
            <p>
              Rendimento médio mensal da pessoa responsável pelo domicílio, nos Censos 2010 e 2022 do IBGE, por setor censitário. Os valores de 2010 foram corrigidos pelo IPCA até julho de 2022 (×2,06).
            </p>
          </div>
          <div className="bloco">
            <h3>Saneamento</h3>
            <p>
              Parte dos domicílios com esgoto ligado à rede geral ou pluvial. Em 2022 inclui a fossa séptica ligada à rede, categoria nova que em 2010 era respondida como rede geral.
            </p>
          </div>
          <div className="bloco">
            <h3>Segurança</h3>
            <p>
              Mortes violentas (CVLI) por 100 mil habitantes, da SSPDS do Ceará: média de 2019 a 2025 com peso maior nos anos recentes (2025 pesa sete vezes 2019). Os roubos (CVP) aparecem na ficha, mas ficam fora da nota: roubo registrado se concentra onde há comércio e é sub-registrado na periferia, o que fazia áreas violentas parecerem seguras. O dado só existe por Área Integrada de Segurança: todos os bairros de uma AIS recebem o mesmo valor.
            </p>
          </div>
          <div className="bloco">
            <h3>Índice</h3>
            <p>
              Cada eixo vira uma nota de 0 a 100: renda em escala logarítmica, saneamento pelo próprio percentual e segurança comparando as mortes violentas das 10 AIS da cidade. O índice é a média ponderada das três notas; os pesos podem ser ajustados acima do mapa.
            </p>
          </div>
          <div className="bloco">
            <h3>Do setor ao bairro</h3>
            <p>
              Os setores censitários foram cruzados com os 121 bairros oficiais (Seuma, 2025) pela área de interseção. Os setores de 2010 seguem limites antigos e foram repartidos entre os bairros atuais.
            </p>
          </div>
          <div className="bloco">
            <h3>Rotas mais feitas</h3>
            <p>
              Estimadas a partir do mapa de calor público do Strava (corrida e pedal), cruzado com as ruas do OpenStreetMap. Trechos contínuos da mesma via viram uma rota, e vias paralelas (pista, calçadão, ciclovia) contam como uma só. A ordem é a extensão no nível máximo de uso. É intensidade relativa entre quem usa o Strava, não contagem de viagens, e usar o mapa de calor assim fica numa zona cinzenta dos termos do Strava.
            </p>
          </div>
          <div className="bloco">
            <h3>Preço do m²</h3>
            <p>
              Anúncios de venda de apartamentos coletados com o PriceRadar (VivaReal, Zap, ImovelWeb, ChavesNaMão e OLX), que já descarta aluguel, faixa de área e valor implausível, junta o mesmo imóvel visto em mais de um portal e tira outliers. Cada anúncio vai para um bairro pela coordenada do portal ou, sem ela, pelo nome do bairro. A regional segue o Decreto nº 14.899/2020. É preço pedido, não preço de venda.
            </p>
          </div>
          <div className="bloco">
            <h3>Ônibus</h3>
            <p>
              Tempo de porta a porta pelo transporte público, calculado com o R5 (o mesmo motor do projeto Acesso a Oportunidades, do IPEA) sobre o GTFS da ETUFOR e do Metrofor e as ruas do OpenStreetMap. Sai do ponto onde mais gente mora em cada bairro, <span id="metodo-dia">num dia útil</span>, entre 6h30 e 8h; o número é a mediana dessa janela. <span id="metodo-pico">É tempo de tabela: não considera trânsito nem atraso, então no pico tende a ser otimista.</span> Os ônibus metropolitanos (ARCE) entram no cálculo. As linhas que passam em cada bairro, as linhas diretas entre saída e destino e as paradas do mapa vêm da rede mais atual (ETUFOR de 2026, ARCE de 2025 e Metrofor), que não tem horário de dia útil: mostram por onde a linha passa, não quanto tempo leva.
            </p>
          </div>
          <div className="bloco">
            <h3>Praças</h3>
            <p>
              Cadastro de praças e espaços públicos da URBIFOR, de 2019: praças, largos, areninhas, calçadões e polos de lazer. Cada espaço foi posto no bairro atual pela posição no mapa, não pelo código antigo de bairro. É área de praças cadastradas, não área verde, e fica fora do índice. Quinze bairros não têm nenhum espaço no cadastro, o que pode ser falta de praça ou só de cadastro.
            </p>
          </div>
          <div className="bloco">
            <h3>Histórias e maquetes</h3>
            <p>
              A história de cada bairro parte da ficha "História e curiosidades" do Fortaleza em Bairros, do Iplanfor, e as datas dos marcos foram conferidas em jornais e nas instituições citadas em cada capítulo, com a fonte ao pé do texto. Onde as fontes divergem, o texto diz. A maquete é o contorno oficial do bairro (Seuma) erguido em 3D; as 31 miniaturas de marcos são fora de escala, montadas a partir de formas do OpenStreetMap (ODbL) e de fotos públicas (a Duna da Baleia usa também o relevo e as imagens de satélite do Copernicus), e ficam o mais perto possível do ponto real, dentro do bairro.
            </p>
          </div>
          <div className="bloco">
            <h3>Limitações</h3>
            <p>
              A renda de 2022 é ponderada pelo total de responsáveis, porque o IBGE não informa quantos têm rendimento. Praia de Iracema não aparece na lista oficial de AIS e foi posta na AIS 08. A camada do Strava mostra onde as pessoas correm e pedalam; é contexto visual, não entra no índice.
            </p>
          </div>
        </div>
        <ul className="fontes">
          <li><a href="https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/" rel="noopener">IBGE, Censo 2022</a></li>
          <li>
            <a href="https://ftp.ibge.gov.br/Censos/Censo_Demografico_2010/Resultados_do_Universo/Agregados_por_Setores_Censitarios/" rel="noopener">IBGE, Censo 2010</a>
          </li>
          <li><a href="https://www.ce.gov.br/sspds/estatisticas/dados-detalhados/" rel="noopener">SSPDS, dados detalhados</a></li>
          <li><a href="https://www.ce.gov.br/sspds/ais/" rel="noopener">SSPDS, composição das AIS</a></li>
          <li><a href="https://dados.fortaleza.ce.gov.br/" rel="noopener">Prefeitura de Fortaleza, malha de bairros</a></li>
          <li><a href="https://www.strava.com/maps/global-heatmap" rel="noopener">Strava Global Heatmap</a></li>
          <li><a href="https://github.com/NicolasDev-web/priceradar" rel="noopener">PriceRadar</a></li>
          <li><a href="https://dados.fortaleza.ce.gov.br/" rel="noopener">URBIFOR, praças (2019)</a></li>
          <li><a href="https://dados.fortaleza.ce.gov.br/dataset/d6f1e64c-aca3-4867-8f39-53b7c9c2d211" rel="noopener">ETUFOR, GTFS</a></li>
          <li><a href="https://www.metrofor.ce.gov.br/gtfs/" rel="noopener">Metrofor, GTFS</a></li>
          <li><a href="https://fortalezaembairros.fortaleza.ce.gov.br/" rel="noopener">Iplanfor, Fortaleza em Bairros</a></li>
          <li><a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap (ODbL)</a></li>
        </ul>
      </section>
      <footer className="rodape">
        <p>Bairros de Fortaleza. Dados de 2010 a 2025, consolidados em 2026.</p>
        <a href="#topo">Voltar ao topo</a>
      </footer>
      {/* O bairro em 3D: preenchido por lib/tour */}
      <dialog className="b3d" id="b3d" aria-label="O bairro em 3D" />
      <LigarPainel marcos={indiceMarcos()} />
    </div>
  );
}
