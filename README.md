<div align="center">

<img src="web/public/og.jpg" alt="Bairros de Fortaleza: os 121 bairros comparados com dados públicos" width="100%">

# Bairros de Fortaleza

**Fortaleza inteira na palma da sua mão.**
Compare os 121 bairros por renda, saneamento, segurança, trânsito, tempo de ônibus e preço do m², e descubra onde morar.

### [dashboardfortaleza.vercel.app](https://dashboardfortaleza.vercel.app)

![Python](https://img.shields.io/badge/Python-pipeline_de_dados-3776AB?logo=python&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-tour_3D-000000?logo=threedotjs&logoColor=white)
![Dados](https://img.shields.io/badge/dados-p%C3%BAblicos-2A2FBB)

<img src="docs/img/cartaz.jpg" alt="Cartaz do app: Onde morar em Fortaleza, no celular" width="480">

</div>

## O que é

Um dashboard que compara os 121 bairros de Fortaleza por renda, saneamento e segurança, com a evolução entre os Censos de 2010 e 2022, e o preço do m² dos imóveis em cada uma das 12 regionais, coletado com o [PriceRadar](https://github.com/NicolasDev-web/priceradar). O Python prepara os dados e o Next.js gera páginas estáticas: não há servidor nem banco.

| Página | O que mostra |
|---|---|
| Mapa dos bairros (`/`) | índice, evolução 2010–2022, preço do m², rotas do Strava, ônibus |
| Página do bairro (`/bairro/messejana`) | os números, o que mudou, a história com fontes e os bairros parecidos; uma para cada um dos 121 |
| Comparar (`/comparar`) | dois bairros lado a lado, escolhidos no mapa |
| Onde morar (`/onde-morar`) | quiz de 10 perguntas e os bairros mais compatíveis |
| Trânsito (`/transito`) | volume, lentidão e sinistros nas avenidas |
| Segurança (`/seguranca`) | violência por AIS, horário e perfil das vítimas |
| Tour 3D | cada bairro em 3D, com marcos e história |

## Como rodar

```sh
git clone https://github.com/NicolasDev-web/Dashboard_de_Bairros_de_Fortaleza.git
cd Dashboard_de_Bairros_de_Fortaleza/web
npm install
npm run dev        # http://localhost:3000
```

Outros comandos, também em `web/`:

```sh
npm run build      # páginas estáticas de produção
npm run tipos      # confere os tipos
npm run historias  # confere as histórias, os marcos e os pinos
npx playwright install && npm run teste   # fluxos no Chromium, celular, Firefox e WebKit (depois do build)
```

Os dados já vêm prontos: `web/data/*.json` vai junto com a página e `web/public/dados/` é baixado quando alguém pede. Para refazê-los a partir das fontes, veja o [pipeline](#pipeline-de-dados); todos os scripts gravam por meio de `scripts/saida_web.py`.

## Páginas

### O mapa dos bairros

`/`: o painel principal, com o índice, a evolução 2010–2022 e o preço do m². A camada do Strava precisa de internet.

O mapa é pintado em seis faixas com o mesmo número de bairros, e a legenda mostra os cortes. O mar, a água, as avenidas e os nomes delas vêm do OpenStreetMap (etapa 18). A ficha de um bairro mostra a posição dele no índice e a faixa em que ela varia quando cada eixo pesa de 20% a 60%; no celular, sobe de baixo da tela.

O botão "Camadas" liga monumentos, paradas, praças, hospitais e o calor do Strava, com o total na cidade e, com um bairro escolhido, quantos há nele. Quando uma camada entra, as cores do índice recuam. As paradas viram uma grade de 400 m de longe e pontos clicáveis de perto; de perto, praças ganham contorno e nome, hospitais ganham nome e o losango do monumento vira o retrato da maquete (etapa 20). O Strava escurece o mapa inteiro. O código fica em `web/lib/mapa/`.

"Tela cheia" abre o mapa na tela toda, com quatro leituras prontas (Morar, Circular, Passear e Correr): cada uma liga as camadas dela e diz um número tirado dos dados (`web/lib/mapa/vistas.ts`). Onde o navegador não oferece tela cheia, o mapa ocupa a página. Sai-se pelo botão, com Esc ou voltando no navegador. O endereço guarda a leitura e o bairro, em `#tela=circular&b=22` (`#tela=livre` abre sem leitura).

### A página do bairro e o comparador

`/bairro/<nome>` sai pronta do build, com título, descrição e imagem de prévia próprios, e entra no `sitemap.xml`. `/comparar?a=<nome>&b=<nome>` põe dois bairros lado a lado: escolhe-se tocando no mapa ou digitando, e troca-se um deles arrastando a placa, pela busca ou tocando num terceiro bairro. O resultado começa pela distância e pelo que mais separa os dois; escolher um número pinta a cidade por ele. O mapa é SVG, desenhado no build em `web/lib/comparar/mapa.ts` (contornos, mar, lagoas e avenidas simplificados), e os 12 números, com as regras de quem leva vantagem, ficam em `web/lib/comparar/indicadores.ts`. A busca do menu (atalho `/`) leva a qualquer bairro. As contas comuns a todas as páginas (índice, posição, faixa, frase-síntese, parecidos) ficam em `web/lib/bairro.ts`.

### Compartilhar um bairro

"Compartilhar", na página do bairro e na ficha do mapa, abre uma folha com a imagem do story (1080 × 1920): a maquete do bairro com as miniaturas dos marcos, o nome e uma frase que descreve o bairro. No celular, "Postar no Instagram" entrega a imagem à lista de apps e copia o link; a figurinha de link é colada à mão, porque o Instagram não deixa um site colocá-la. Onde o navegador não envia arquivos, dá para baixar a imagem. As 121 saem do build em `/bairro/<nome>/story.jpg`, e a prévia do link usa o mesmo desenho (`web/lib/cartao.tsx` e `web/lib/maquete-svg.ts`). A frase de cada bairro fica em `web/content/cartoes.json`; ao mudar uma história, confira se ela ainda vale.

### Onde morar

`/onde-morar` é um quiz de 10 perguntas (orçamento, trajeto, o peso de segurança, saúde, lazer, infraestrutura, mobilidade, escolas e comércio, e o ritmo do bairro). A cidade em pixels é o placar: quem não cabe no orçamento some, e os 10 da frente ficam cheios e mudam a cada resposta. No fim, o vencedor aparece no mesmo palco, com os motivos e o ponto fraco, e embaixo vêm o mapa e a lista. A primeira pergunta também se responde na página inicial, que leva ao quiz com `#r=renda&e=entrada&q=quartos`. O resultado fica no endereço da página, então dá para compartilhar o link.

### O trânsito de Fortaleza

`/transito` mostra por onde passa mais carro em Fortaleza, pela média de veículos por dia dos radares da AMC (jul/2024 a jun/2025), com cada avenida desenhada sobre os trechos de logradouro da Seuma; onde o trânsito é mais lento, pelo tempo de viagem com trânsito típico de dia útil às 7h30, 12h e 18h comparado com a madrugada (Mapbox Directions, etapa 15); e onde o trânsito machuca: pontos críticos, quem morre no trânsito (série oficial de mortes desde 2002, tipo de usuário, idade e a comparação com outras cidades, do Relatório Anual de Segurança Viária 2023 da AMC, etapa 17) e o mapa de calor hora × dia. Tudo em SVG, sem biblioteca de mapa.

### A violência em Fortaleza

`/seguranca` mostra onde a violência pesa mais, por AIS (a SSPDS não publica por bairro), em taxa por 100 mil moradores, com a tendência de cada área, o horário das mortes e dos roubos, o perfil das vítimas e o que aparece junto (IDH, renda, esgoto). Os dados saem da etapa 16, que lê as planilhas de dados detalhados da SSPDS (as mesmas da etapa 3, em `data/cache/sspds/`). A cor da pele das vítimas vem do SIM/DATASUS, porque a SSPDS deixa a raça sem informação na maioria dos casos. Baixe as declarações de óbito do Ceará em [datasus.saude.gov.br/transferencia-de-arquivos](https://datasus.saude.gov.br/transferencia-de-arquivos/) (SIM > DO > Dados > CE), salve os `DOCEaaaa.dbc` em `data/cache/sim/` e rode a etapa 16. A página usa 2023 a 2025 (em 2025, ainda preliminar no DATASUS, entram também as mortes por arma de fogo à espera de laudo, CID Y22–Y24). Se houver planilhas do ano em curso da SSPDS (`CVLI_aaaa.xlsx`, `CVP_aaaa.xlsx`, `Furto_aaaa.xlsx`) em `data/cache/sspds/`, a página mostra o ano até o último mês publicado contra o mesmo período do ano anterior. A cor ou raça da população vem do Censo 2022 por setor, que a etapa 16 baixa do IBGE.

### O bairro em 3D

A ficha de cada bairro tem o botão "Conhecer o bairro em 3D", que abre um tour em tela cheia (`web/lib/tour/`). O contorno do bairro sai do mapa, vai ao centro da tela e vira a laje; ao fechar, faz o caminho de volta. Sobre a laje ficam as ruas, as praças, a mata, a areia e a água (etapa 19, um arquivo de até 28 KB por bairro). As miniaturas dos marcos (`web/public/marcos/*.glb`, 31 modelos low-poly) pousam em cima e a câmera percorre os capítulos da história, com pinos nos outros pontos importantes. O texto e as fontes de cada capítulo ficam em `web/content/historias.json`, e `#b3d=ID` no endereço abre o tour direto (com `&marco=CHAVE`, já no capítulo do marco). O three.js só é baixado na primeira abertura, ou quando o ponteiro para sobre o botão; se algo não baixar, o tour oferece tentar de novo, e sem WebGL a camada mostra só o texto. Depois de mexer nas histórias, rode `npm run historias`: ele confere se todo bairro tem história com fonte e se cada pino cai dentro do próprio bairro. Os bairros com o campo `revisado` seguem um padrão que ele também cobra: 3 a 5 capítulos, 140 a 240 palavras, duas fontes ou mais (uma fora da ficha da Prefeitura), sem ano em destaque onde as fontes discordam (`disputado`) e um `gancho`, a frase que liga a história ao número de hoje e cujos valores têm que existir nos dados. `citacao` guarda a fala de um morador, copiada da fonte.


### Movimento

O site usa cinco durações e três curvas, em `web/estilos/base.css` (`--t-*` e `--curva-*`); o JS lê os mesmos valores por `web/lib/movimento.ts`. Com movimento reduzido no sistema, nada desliza nem voa.

## Pipeline de dados

```sh
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt   # Windows; no Linux/macOS: .venv/bin/python

.venv/Scripts/python scripts/01_malha_bairros.py    # malha Seuma (KMZ) -> data/geo/bairros_fortaleza.geojson
.venv/Scripts/python scripts/02_ibge.py             # Censos 2010/2022 por setor -> data/raw/ibge_*.csv
.venv/Scripts/python scripts/03_seguranca.py        # SSPDS por AIS -> data/raw/seguranca_ais.csv, bairro_ais.csv
.venv/Scripts/python scripts/04_join_bairros.py     # setor -> bairro -> data/processed/bairros_indicadores.csv
.venv/Scripts/python scripts/05_indice.py           # notas 0-100 e índice -> data/processed/bairros_indice.csv
.venv/Scripts/python scripts/06_dados_dashboard.py  # -> web/data/data.json
.venv/Scripts/python scripts/07_rotas_strava.py     # rotas de corrida e pedal (heatmap Strava + OSM) -> web/data/rotas.json
.venv/Scripts/python scripts/08_regionais.py        # bairro -> regional (Decreto 14.899/2020) -> data/raw/bairro_regional.csv
.venv/Scripts/python scripts/09_precos_priceradar.py  # preço do m² por regional com o PriceRadar -> web/data/precos.json
.venv/Scripts/python scripts/10_equipamentos_osm.py   # saúde, lazer, mobilidade, escolas e comércio (OpenStreetMap) -> web/data/equipamentos.json
                                                       #   --das-contagens refaz só as notas, sem baixar
.venv/Scripts/python scripts/11_pracas.py             # praças da URBIFOR (2019) por bairro -> web/data/pracas.json
.venv/Scripts/python scripts/12_transporte.py         # tempo e rotas de ônibus/metrô -> web/data/transporte.json e web/public/dados/
.venv/Scripts/python scripts/13_linhas_bairros.py     # linhas por bairro e paradas (rede atual) -> web/data/linhas.json, web/public/dados/{linhas_tracados,paradas}.json
.venv/Scripts/python scripts/14_transito.py           # volume dos radares e sinistros da AMC -> web/data/transito.json
MAPBOX_TOKEN=pk.... .venv/Scripts/python scripts/15_lentidao.py  # lentidão nas avenidas (Mapbox, trânsito típico) -> web/data/lentidao.json
                                                       #   --da-tabela refaz a página sem consultar a Mapbox
.venv/Scripts/python scripts/16_seguranca.py          # página A violência em Fortaleza: AIS, horário e vítimas (SSPDS) -> web/data/seguranca.json
.venv/Scripts/python scripts/17_relatorio_viario.py  # números do Relatório Anual de Segurança Viária 2023 (AMC) -> web/data/relatorio_viario.json
.venv/Scripts/python scripts/18_mapa_base.py          # mar, água e avenidas do mapa (OpenStreetMap) -> web/public/dados/mapa_base.json
.venv/Scripts/python scripts/19_maquete.py            # ruas, praças, mata, areia e água da laje 3D -> web/public/dados/maquete/<id>.json
node scripts/20_retratos_marcos.mjs                    # fotos de cada maquete, para o mapa e para a imagem de compartilhar (precisa do npm ci em web/); refaça quando uma miniatura mudar -> web/public/marcos/retratos/*.webp e web/content/marcos-cartao/*.webp
```

A etapa 6 lê a saída da 8: se mexer nas regionais, rode a 8 e depois a 6.

## Preço do m² por regional (PriceRadar)

A etapa 9 usa o PriceRadar para coletar anúncios de venda de apartamentos em Fortaleza, põe cada um num bairro oficial (pela coordenada do portal ou pelo nome do bairro) e resume por regional e por bairro, com mediana, média e quartis do preço por m², também por número de quartos.

```sh
# o PriceRadar clonado ao lado deste repositório (../priceradar), com o venv dele ou estas dependências:
.venv/Scripts/python -m pip install -r ../priceradar/priceradar/backend/requirements.txt

.venv/Scripts/python scripts/09_precos_priceradar.py                    # coleta nova (6 faixas de preço + reforço por bairro)
.venv/Scripts/python scripts/09_precos_priceradar.py --fonte historico  # usa as buscas já gravadas no priceradar.db (90 dias)
.venv/Scripts/python scripts/09_precos_priceradar.py --fonte csv        # só reagrega a última coleta
.venv/Scripts/python scripts/09_precos_priceradar.py --priceradar C:/outro/caminho/priceradar
```

## Tempo e rotas de ônibus (etapa 12)

Calcula, com o r5py (o motor R5, o mesmo do projeto Acesso a Oportunidades do IPEA), o tempo de porta a porta por transporte público de cada bairro até os outros 120 e até 12 polos (Centro, Beira-Mar, Aldeota, Papicu, Iguatemi, Unifor, Centro de Eventos, Parangaba, Messejana, UFC Benfica, UFC Pici, Aeroporto), num dia útil com saída entre 6h30 e 8h. Até os polos sai também o passo a passo: até 3 opções de linhas, onde subir e descer. Cada bairro sai do centro ponderado pela população, levado para a rua residencial mais próxima, com até 20 min a pé até a parada e até 3 conduções.

**Qual GTFS.** O GTFS da ETUFOR publicado no portal da Prefeitura em 2026 traz só as viagens de sábado e domingo (o serviço de dia útil aparece no `calendar.txt`, sem viagens). A tabela publicada usa o GTFS da ETUFOR de 10/11/2023 a 10/02/2024 e o do Metrofor de 2024, os mais recentes com dia útil, guardados no [Mobility Database](https://mobilitydatabase.org). Com um GTFS sem viagens de dia útil o script cai sozinho para o sábado, e a página ajusta o texto. Comparando os 16 mil pares, a tabela publicada dá em média 2 min a mais que a de sábado de 2026 (80% dos pares entre −3 e +8 min), parte disso pelos limites de caminhada e de conduções acrescentados junto.

```sh
# precisa de Java 21 instalado (https://adoptium.net) e de:
.venv/Scripts/python -m pip install r5py osmium

# a tabela publicada (GTFS com dia útil, do Mobility Database, + os metropolitanos da ARCE):
curl -L -o data/cache/transporte/etufor_2023.zip https://storage.googleapis.com/mdb-latest/br-ceara-etufor-gtfs-2011.zip
curl -L -o data/cache/transporte/metrofor_2024.zip https://storage.googleapis.com/mobilitydata-datasets-prod/mdb-2010/latest.zip
# data/cache/transporte/arce_2025.zip: GTFS da ARCE (GTFS_Arce_01082025.zip, ônibus metropolitanos)
.venv/Scripts/python scripts/12_transporte.py --gtfs data/cache/transporte/etufor_2023.zip data/cache/transporte/metrofor_2024.zip \
    data/cache/transporte/arce_2025.zip --deslocar-calendario arce   # ~2h

.venv/Scripts/python scripts/12_transporte.py                 # padrão: ETUFOR 2023/24 (Mobility Database) + Metrofor atual, com o
                                                              #   calendário do Metrofor movido para 2023 (--deslocar-calendario)
.venv/Scripts/python scripts/12_transporte.py --sem-rotas     # só os tempos (poucos minutos)
.venv/Scripts/python scripts/12_transporte.py --da-tabela     # refaz transporte.json da última tabela, sem Java
.venv/Scripts/python scripts/12_transporte.py --memoria 4G    # limita a memória da JVM do R5 (padrão 6G)
```

O nome de cada arquivo passado em `--gtfs` precisa começar por `etufor_` ou `metrofor_`. Sem `--gtfs`, o Metrofor baixado (vigência 2026-27) não cruza com a ETUFOR de 2023/24, e o script move as datas dele em semanas inteiras para a vigência da ETUFOR (os horários continuam os do arquivo; o deslocamento fica em `transporte_meta.json`). A tabela publicada usa o Metrofor de 2024, que já cruza com a ETUFOR, sem deslocar nada. Se o link do Metrofor mudar, baixe em https://www.ce.gov.br/metrofor/gtfs/ e passe com `--gtfs` (sem ele, só ônibus). As ruas vêm do Overpass e ficam em `data/cache/transporte/fortaleza_ruas.osm.pbf`; se o Overpass não responder, passe outro `.osm.pbf` com `--osm`. Se o cálculo das rotas parar no meio, `--continuar` pula os bairros que já têm arquivo em `web/public/dados/rotas/`. As rotas passo a passo entre quaisquer dois bairros ficam atrás de `--rotas-entre-bairros`, porque levam horas. Para conferir a ordem de grandeza, `data/processed/transporte_validacao.csv` tem 12 trajetos com o tempo calculado e o link do Google Maps em modo transporte público, com colunas em branco para anotar o tempo de lá. É tempo de tabela: o resultado não considera trânsito e tende a ser otimista no pico.

## Linhas por bairro e paradas (etapa 13)

O tempo e a rota da etapa 12 precisam de horário de dia útil, e o GTFS de dia útil mais recente da ETUFOR é de 2023/24. Já "quais linhas param aqui" não depende de horário, então a etapa 13 usa a rede mais atual: o GTFS da ETUFOR de 03/2026 (Mobility Database, `mdb-2934`), o da ARCE (ônibus metropolitanos, 08/2025) e o do Metrofor. As 40 linhas da ETUFOR que estão no GTFS de 2026 sem nenhuma viagem (as que só rodam em dia útil) entram com as paradas e o traçado de 2023/24.

Para cada bairro, saem as linhas com parada dentro dele ou a até 300 m da divisa; para cada polo, as linhas a até 800 m. A ficha do bairro mostra essas linhas e as desenha no mapa; o "Quanto tempo de ônibus" mostra as linhas que passam perto da saída e do destino (dá para ir sem baldeação); a camada "Paradas de ônibus" mostra as 7.407 paradas, com as linhas de cada uma; e os cards do "Onde morar" dizem quantas linhas passam no bairro.

```sh
# em data/cache/transporte/: etufor_2026.zip (mdb-2934), arce_2025.zip, metrofor_2025.zip e etufor_2023.zip (complemento)
.venv/Scripts/python scripts/13_linhas_bairros.py
```

## Onde morar: o que cada arquivo alimenta

A página funciona só com `data.json`. `precos.json` (etapa 9) troca a estimativa de orçamento pela comparação com o preço mediano dos anúncios; sem ele, o orçamento usa a renda dos moradores do bairro como aproximação. `equipamentos.json` (etapa 10) liga as perguntas de saúde, mobilidade, escolas e comércio e completa o lazer; sem ele, essas perguntas aparecem desligadas com o aviso. As constantes do financiamento (30% da renda, 360 meses, 10,5% ao ano) ficam no topo de `web/lib/morar/contas.ts`.

A coleta usa o `.env` do PriceRadar e precisa de uma rede de onde os portais respondam (a mesma em que o app funciona). Enquanto `web/data/precos.json` não existir, a seção "Preços" mostra só as regionais e como gerar os números. Anúncios com bairro que não foi reconhecido aparecem no fim da saída do script: acrescente o apelido em `APELIDOS` no próprio script.

Os downloads brutos (~330 MB) ficam em `data/cache/`, fora do git; os scripts baixam de novo se faltarem.

## Fontes

| Dado | Fonte |
|---|---|
| Limites dos bairros | Prefeitura de Fortaleza / Seuma, mai/2025 |
| Renda e saneamento | IBGE, agregados por setor censitário, Censos 2010 e 2022 |
| CVLI e CVP | SSPDS/Supesp, dados detalhados 2019–2025, por AIS. A nota de segurança usa só mortes violentas (CVLI), média 2019–2025 com peso crescente; roubos (CVP) aparecem à parte, fora da nota |
| Contexto visual e rotas mais feitas | Strava Global Heatmap (tiles públicos até zoom 12), cruzado com ruas do OpenStreetMap |
| Regionais | Prefeitura de Fortaleza, Decreto nº 14.899/2020 (12 Secretarias Regionais) |
| Preço do m² | Anúncios de VivaReal, Zap, ImovelWeb, ChavesNaMão e OLX, coletados e limpos pelo PriceRadar |
| Hospitais, lazer, transporte, escolas e comércio | OpenStreetMap (Overpass, via osmnx), contados no bairro e num raio de 500 m |
| Ônibus, metrô e VLT | GTFS da ETUFOR (nov/2023 a fev/2024) e do Metrofor (2024), cópias do Mobility Database, e da ARCE (ônibus metropolitanos, 2025), roteados com r5py sobre as ruas do OpenStreetMap |
| Linhas por bairro e paradas | GTFS da ETUFOR de 03/2026 (Mobility Database), da ARCE (08/2025) e do Metrofor: a rede atual, sem horário |
| Praças e espaços públicos | URBIFOR, cadastro de 2019 (484 polígonos), em `data/raw/pracas_urbifor_2019.geojson`; camada de contexto, fora do índice e da nota do "Onde morar" |

As decisões de método e as limitações estão na seção "De onde vêm os números" do próprio dashboard e no cabeçalho de cada script.
