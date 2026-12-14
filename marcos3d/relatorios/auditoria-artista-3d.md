# Auditoria de Artista 3D — 17 Monumentos (`novos/`)

Auditoria visual e técnica realizada em **14/12/2026** sobre os 17 arquivos `.glb` publicados em `dashboard/marcos/` (`--fonte glb`), renderizados em 5 ângulos (`perspectiva`, `frente`, `close`, `topo`, `lado` — 85 PNGs em `marcos3d/renders/<id>/glb-*.png`), seguindo os critérios de `marcos3d/MASTERCRAFT.md` e `marcos3d/CONVENCOES.md`.

**Critério objetivo de aprovação:**
- `marcos3d/scripts/checar.mjs --de publicados`: **OK** (≤ 600 KB, ≤ 40 materiais, raio ≤ 34 m, base em `y = 0`, normais válidas)
- Média das 10 notas ≥ **7,50**
- *Proporções* ≥ **7,0** e *Realismo estilizado* ≥ **7,0**
- **ZERO** defeitos de severidade `CRÍTICO` ou `ALTO`

---

## Placar Consolidado (7 APROVADOS / 10 REPROVADOS)

| # | ID | Monumento | KB | Tris | Geo | Top | Prop | Det | Mat | Tex | Shad | Real | Otim | Apres | **Média** | CRÍT / ALTO | **Veredicto** |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|:---:|:---:|
| 1 | `mercadoAerolandia` | Mercado da Aerolândia | 508 | 35.200 | 9,0 | 8,6 | 8,4 | 9,2 | 8,8 | 8,4 | 8,8 | 9,0 | 7,4 | 9,2 | **8,68** | 0 / 0 | **APROVADO** |
| 2 | `estoril` | Estoril | 407 | 22.604 | 8,5 | 8,5 | 9,0 | 8,0 | 8,0 | 8,5 | 8,5 | 8,5 | 8,0 | 8,5 | **8,40** | 0 / 0 | **APROVADO** |
| 3 | `centroEventos` | Centro de Eventos do Ceará | 245 | 21.748 | 8,0 | 8,2 | 8,8 | 8,3 | 7,6 | 7,5 | 8,0 | 8,4 | 9,0 | 8,2 | **8,20** | 0 / 0 | **APROVADO** |
| 4 | `casaAlencar` | Casa de José de Alencar | 272 | 26.730 | 8,2 | 8,0 | 8,8 | 8,2 | 7,6 | 6,8 | 7,8 | 8,5 | 8,8 | 8,3 | **8,10** | 0 / 0 | **APROVADO** |
| 5 | `palacioAbolicao` | Palácio da Abolição | 252 | 28.382 | 8,2 | 8,2 | 8,4 | 7,4 | 7,4 | 7,0 | 8,2 | 7,8 | 8,8 | 8,2 | **7,96** | 0 / 0 | **APROVADO** |
| 6 | `ccbj` | Centro Cultural Bom Jardim | 212 | 15.452 | 7,8 | 8,0 | 7,8 | 7,6 | 7,5 | 7,7 | 8,0 | 7,2 | 9,2 | 7,8 | **7,86** | 0 / 0 | **APROVADO** |
| 7 | `marcoZero` | Marco Zero / Praça de Santiago | 482 | 27.416 | 7,8 | 8,0 | 8,2 | 7,4 | 7,0 | 6,8 | 8,0 | 7,7 | 6,8 | 8,1 | **7,58** | 0 / 0 | **APROVADO** |
| 8 | `estadioPv` | Estádio Presidente Vargas | 448 | 31.186 | 8,5 | 8,0 | 9,0 | 8,0 | 7,5 | 8,0 | 8,5 | 8,0 | 7,5 | 7,5 | **8,05** | 0 / 1 | **REPROVADO** |
| 9 | `theatroJoseDeAlencar` | Theatro José de Alencar | 481 | 28.221 | 7,5 | 7,5 | 8,5 | 8,5 | 7,5 | 8,0 | 8,0 | 8,0 | 7,5 | 7,5 | **7,85** | 0 / 1 | **REPROVADO** |
| 10 | `dragaoDoMar` | Centro Dragão do Mar | 486 | 31.705 | 7,5 | 7,5 | 8,5 | 8,5 | 7,0 | 7,5 | 8,0 | 8,0 | 7,5 | 7,0 | **7,70** | 0 / 2 | **REPROVADO** |
| 11 | `forteAssuncao` | Fortaleza de N. S. da Assunção | 532 | 40.939 | 7,0 | 7,0 | 8,5 | 8,5 | 8,0 | 7,5 | 8,0 | 8,0 | 6,5 | 7,0 | **7,60** | 0 / 1 | **REPROVADO** |
| 12 | `farolMucuripe` | Farol do Mucuripe | 382 | 19.759 | 6,5 | 7,0 | 8,5 | 8,0 | 7,0 | 6,5 | 7,5 | 7,8 | 7,2 | 7,5 | **7,35** | 0 / 2 | **REPROVADO** |
| 13 | `reitoriaUfc` | Reitoria da UFC | 516 | 69.298 | 7,5 | 7,0 | 7,5 | 8,0 | 6,5 | 7,5 | 7,0 | 7,0 | 6,0 | 7,0 | **7,10** | 0 / 3 | **REPROVADO** |
| 14 | `igrejaFatima` | Igreja de N. S. de Fátima | 198 | 14.349 | 6,5 | 7,0 | 7,5 | 6,5 | 6,5 | 5,5 | 7,0 | 6,5 | 9,0 | 6,5 | **6,85** | 0 / 3 | **REPROVADO** |
| 15 | `mosteiroSaoBento` | Mosteiro de São Bento | 194 | 18.989 | 6,0 | 6,0 | 7,5 | 7,0 | 5,5 | 5,5 | 6,5 | 6,5 | 9,0 | 6,5 | **6,60** | 0 / 3 | **REPROVADO** |
| 16 | `iracemaMartim` | Iracema e Martim (Mucuripe) | 303 | 22.070 | 5,2 | 6,2 | 5,5 | 6,0 | 6,5 | 6,2 | 6,8 | 5,4 | 8,0 | 6,8 | **6,26** | **1 / 2** | **REPROVADO** |
| 17 | `passeioPublico` | Passeio Público | 550 | 61.460 | 5,5 | 5,5 | 6,5 | 7,0 | 6,5 | 6,5 | 7,5 | 6,5 | 4,5 | 5,5 | **6,15** | **1 / 2** | **REPROVADO** |

---

## Grupo A — 7 Monumentos APROVADOS (prontos para o mapa)

1. **`mercadoAerolandia` (8,68):** Pavilhão metálico *Belle Époque* impecável, lunetas/vitrais, boxes internos, quadra e praça dentro do disco. *(Polimentos opcionais: 508 KB > meta 300 KB; anexo comercial NE liso.)*
2. **`estoril` (8,40):** Melhor composição do lote A, casarão eclético fiel, 100% contido no pedestal, 22,6k tris. *(Polimentos opcionais: carros primitivos no close; anexo esquerdo mais simples.)*
3. **`centroEventos` (8,20):** Planta em chevron, sheds, 18 torres de resfriamento e túnel da Washington Soares super fiéis. *(Polimento opcional: leve invasão da caixa-d'água cilíndrica na borda do Pavilhão Oeste; brises cobre escuros na sombra.)*
4. **`casaAlencar` (8,10):** Casinha de 1826, telhado 3D de telhas e ruínas do engenho excelentes. *(Polimentos opcionais: textura do gramado pixelada; telhado do pavilhão UFC liso.)*
5. **`palacioAbolicao` (7,96):** Conjunto modernista de Sérgio Bernardes limpo e muito leve (252 KB, 26 materiais). *(Polimentos opcionais: Mausoléu fechado/cego; guarita/carros simples.)*
6. **`ccbj` (7,86):** Planta real de 26 lados, mural colorido, Bicicletar e pergolado muito bem integrados (212 KB). *(Polimentos opcionais: lanternins/placas solares mais detalhados; folga dos pilares no estacionamento leste.)*
7. **`marcoZero` (7,58):** Cruzeiro de Santiago muito fiel e geografia rio+mar excelente. *(Polimentos opcionais: barracas com fundos lisos; diferenciar água fluvial/oceânica; 482 KB.)*

---

## Grupo B — 5 Monumentos REPROVADOS por defeitos cirúrgicos (protagonista excelente)

Todos têm o monumento principal muito bem feito, mas falharam em 1–2 defeitos `ALTO` localizados:

8. **`estadioPv` (8,05 — 1 ALTO):**
   - **ALTO:** Copas de árvores da calçada Leste e borda Oeste atravessando diretamente os telhados cerâmicos das casinhas do entorno (muito visível no primeiro plano de `glb-lado.png` e em `glb-topo.png`).
   - *Médio:* Carros quase colidindo nas vias; arquibancadas não cobertas todas cinzas; traseiras cegas das casinhas.

9. **`theatroJoseDeAlencar` (7,85 — 1 ALTO):**
   - **ALTO:** Bloco bege no fundo do palco e uma copa de árvore frontal (às 5h30) ultrapassam a borda branca do pedestal de 34 m em `glb-topo.png`.
   - *Médio:* Canteiros do Jardim de Burle Marx ultrassaturados/plásticos com clipping entre si; empena cega no sobrado anexo + árvore tocando seu telhado; carros primitivos.

10. **`dragaoDoMar` (7,70 — 2 ALTO):**
    - **ALTO 1:** Extensão da treliça vermelha frontal (às 6h30 em `glb-topo.png`) ultrapassa a borda branca do pedestal e fica suspensa sem apoio em `glb-frente.png`.
    - **ALTO 2:** Telhado da ala dos museus à esquerda do Planetário está em rosa-magenta liso sem textura de telha (`glb-close.png`, `glb-topo.png`).
    - *Médio:* Empenas cegas dos fundos dos casarões obstruindo `glb-frente.png`/`glb-lado.png`; clipping pontual de palmeira e treliça.

11. **`forteAssuncao` (7,60 — 1 ALTO):**
    - **ALTO:** Ponta triangular branca do muro de contenção quebrada/espetada sobre o talude até o aro branco em `glb-lado.png` (e bloqueando a avenida em `glb-topo.png` às 2h); árvore (9h) e palmeira (10h30) ultrapassam a borda branca do pedestal.
    - *Médio:* Excesso (~100+) de carros-caixa inflando o arquivo para 532 KB; casario frontal obstruindo a fachada sul.

12. **`farolMucuripe` (7,35 — 2 ALTO):**
    - **ALTO 1:** Contêineres do Porto do Mucuripe se cruzam em "X" (clipping severo) e invadem um muro cinza fragmentado (`glb-topo.png` 8h–10h, `glb-close.png`).
    - **ALTO 2:** Pista da Av. Vicente de Castro rachada em duas fendas transversais/diagonais deixando vazar o piso claro (`glb-topo.png`, `glb-perspectiva.png`, `glb-close.png`).
    - *Médio:* Árvore invadindo muro octogonal; telhados do Serviluz se interpenetrando; textura do gramado pixelada.

---

## Grupo C — 5 Monumentos REPROVADOS por defeitos estruturais mais profundos

13. **`reitoriaUfc` (7,10 — 3 ALTO):**
    - **ALTO 1:** Rumo geográfico invertido em 180° (`glb-topo.png` mostra fachada e Av. da Universidade voltadas para Sudeste em vez de 311° Noroeste).
    - **ALTO 2:** Clipping entre cornija/balaustrada do torreão e pórtico central + arcos térreos do torreão tampados por planos pretos chapados (`glb-close.png`, `glb-frente.png`).
    - **ALTO 3:** Bandeira do Brasil atravessa copa de palmeira; artefatos escuros nas copas; carro vermelho parado sobre a faixa de pedestres.
    - *Médio:* Reboco terracota escuro em vez de rosa-salmão; 69.298 tris (> meta 60k) e 516 KB.

14. **`igrejaFatima` (6,85 — 3 ALTO):**
    - **ALTO 1:** Ônibus na Av. 13 de Maio parado sobre a faixa de pedestres e aparentemente flutuando sem rodas apoiadas no asfalto (`glb-lado.png`, `glb-close.png`, `glb-topo.png`).
    - **ALTO 2:** 3 árvores colidindo com a parede/beiral da sacristia posterior + vegetação toda em icospheres `detail=1` idênticas.
    - **ALTO 3:** Enorme telhado cerâmico 100% cor lisa sem textura de telhas; janelas da nave/transepto/torre em retângulos pretos lisos sem arcos plenos nem molduras; ombros da fachada com pequenos telhados desconectados.

15. **`mosteiroSaoBento` (6,60 — 3 ALTO):**
    - **ALTO 1:** Estrada `Via Dom Beda` quebrada em placas retangulares desalinhadas com fendas escuras/degraus em todas as vistas + árvore sobre o leito da estrada (`glb-close.png`, `glb-topo.png`).
    - **ALTO 2:** Paredes principais renderizam em cinza-chumbo frio em vez do creme-manteiga luminoso de `ref-1.jpg` + enorme laje de cobertura cinza 100% lisa.
    - **ALTO 3:** Catavento metálico clipando parede/janela do bloco de 3 pavimentos; pilares soltos no claustro + telhado do claustro 100% chapado sem textura.

16. **`iracemaMartim` (6,26 — 1 CRÍTICO, 2 ALTO):**
    - **CRÍTICO:** Escultura protagonista (Iracema, Martim, Moacir e Japi) modelada com esferas/cilindros/cones brutos desconexos (aparência de manequim mecânico no `glb-close.png`).
    - **ALTO 1:** Composição histórica invertida frente à obra real de Corbiniano Lins (Martim aparece em pé mais alto que Iracema, e Moacir como criança em pé, em vez de Iracema em destaque vertical com Martim sentado/inclinado na jangada segurando o bebê).
    - **ALTO 2:** Escala da estátua exagerada em ~7–8× frente aos pedestres no calçadão.

17. **`passeioPublico` (6,15 — 1 CRÍTICO, 2 ALTO):**
    - **CRÍTICO:** Grande edifício vizinho em vinho à direita projeta-se claramente para fora da borda branca do pedestal nas duas pontas (`glb-topo.png`, `glb-perspectiva.png`).
    - **ALTO 1:** Orçamento estourado (61.460 tris, 79/80 malhas, 38/40 materiais, 550 KB) gasto em entorno excessivo (prédio vizinho bloqueando `glb-lado.png`, casarios bloqueando `glb-frente.png`, 50+ carros-caixa) que sufoca a praça protagonista.
    - **ALTO 2:** Café Passeio todo cinza (contradizendo o telhado piramidal vermelho da ficha) e Fonte Ornamental pequena/escondida atrás do Baobá e árvores.

---

## Origem dos arquivos-fonte para correção (Fase 2)

- **Já na `main` (`marcos3d/blender/*.py`):** `igrejaFatima`, `mosteiroSaoBento`.
- **Na branch `origin/claude/epic-einstein-r0ury3` (`marcos3d/blender/*.py` + `src/marcos/novos/*.tsx`):** `estadioPv`, `theatroJoseDeAlencar`, `dragaoDoMar`, `forteAssuncao`, `farolMucuripe`, `reitoriaUfc`, `iracemaMartim`, `passeioPublico` — será necessário trazer os `.py`/`.tsx` dessa branch antes de editar, para corrigir a partir dos modelos reais publicados em `dashboard/marcos/`.

---

## Reavaliação dos dez candidatos

A primeira auditoria acima registra as maquetes que o painel servia antes desta revisão. A reavaliação comparou cinco vistas dos GLBs exportados em `marcos3d/saida/` com as versões anteriores. Os dez GLBs revisados foram incorporados ao painel após o pedido de publicação para conferência. [Comparativo interativo local](../renders/revisao-monumentos.html)

### Correções verificadas

| Monumento | KB antes → candidato | Triângulos do candidato | O que conferir no comparativo |
|---|---:|---:|---|
| Igreja de Fátima | 198 → 474 | 34.225 | Ônibus fora da faixa, copas afastadas da sacristia, telhas cerâmicas e arcos nas janelas. |
| Mosteiro de São Bento | 194 → 343 | 30.654 | Via Dom Beda contínua, paredes em creme, cobertura do claustro detalhada e catavento afastado da fachada. |
| Iracema e Martim | 303 → 483 | 25.491 | Figuras contínuas em escala reduzida. Iracema em pé e Martim sentado com Moacir no cesto entre as pernas. |
| Reitoria da UFC | 516 → 368 | 45.502 | Avenida e fachada voltadas a noroeste, torreão com arcada vazada, bandeira livre da copa e travessia desobstruída. |
| Passeio Público | 550 → 315 | 29.633 | Praça livre do edifício que extrapolava o disco, fonte visível e telhado do café em terracota. |
| Estádio Presidente Vargas | 448 → 446 | 30.946 | Copas fora dos telhados das casas, mantendo as quatro torres e a tribuna coberta. |
| Theatro José de Alencar | 481 → 480 | 28.557 | Caixa cênica e copas recuadas, canteiros mais discretos e vãos nas empenas vizinhas. |
| Dragão do Mar | 486 → 483 | 30.901 | Trecho sul da passarela encurtado e apoiado. Fiadas do telhado rosa aparecem no detalhe. |
| Fortaleza da Assunção | 532 → 529 | 38.963 | Muro termina no limite da bateria. Copas ficam dentro do disco e o estacionamento tem menos carros. |
| Farol do Mucuripe | 382 → 361 | 19.165 | Av. Vicente de Castro e muro contínuos, com pilhas de contêineres alinhadas dentro do pátio. |

A posição de Moacir na versão anterior do candidato foi corrigida com base na documentação do TCE Ceará e na tese da UFC. A leitura de escala é estilizada e os detalhes do remo e do cão seguem a interpretação registrada na ficha. [TCE Ceará](https://www.tce.ce.gov.br/component/jdownloads/send/265-relatorios-de-atividades-2018/3729-relatorio-de-atividades-3-trimestre-de-2018#page=2) · [Tese de Ana Amélia Rodrigues de Oliveira](https://repositorio.ufc.br/bitstream/riufc/13035/1/2015_tese_aaroliveira.pdf#page=184)

Os dez candidatos e os 30 GLBs servidos pelo painel passaram no `checar.mjs`. O validador das histórias conferiu os 121 bairros e o destino do vínculo do Farol no Cais do Porto.

### Parecer visual

As notas seguem a ordem dos critérios da auditoria inicial. A reavaliação visual dos candidatos identificou **zero defeitos críticos ou altos** nas cinco vistas. Os dez arquivos estão aptos para a aprovação visual do usuário.

| Monumento | Geo | Top | Prop | Det | Mat | Tex | Shad | Real | Otim | Apres | Média |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Igreja de Fátima | 8,0 | 7,8 | 8,0 | 8,0 | 7,5 | 8,0 | 7,6 | 7,8 | 7,4 | 8,0 | **7,81** |
| Mosteiro de São Bento | 8,0 | 7,8 | 8,0 | 8,0 | 7,7 | 7,8 | 7,5 | 7,9 | 8,2 | 8,0 | **7,89** |
| Iracema e Martim | 7,8 | 7,6 | 7,6 | 7,5 | 7,5 | 7,3 | 7,7 | 7,7 | 7,8 | 8,0 | **7,65** |
| Reitoria da UFC | 8,2 | 7,8 | 8,0 | 8,2 | 7,6 | 7,8 | 7,8 | 8,0 | 7,8 | 7,8 | **7,90** |
| Passeio Público | 8,1 | 8,0 | 8,1 | 8,1 | 7,8 | 7,6 | 7,9 | 8,0 | 8,5 | 8,3 | **8,04** |
| Estádio Presidente Vargas | 8,5 | 8,0 | 9,0 | 8,0 | 7,5 | 8,0 | 8,5 | 8,0 | 7,5 | 8,0 | **8,10** |
| Theatro José de Alencar | 8,0 | 7,8 | 8,5 | 8,5 | 7,8 | 8,0 | 8,0 | 8,0 | 7,6 | 8,0 | **8,02** |
| Dragão do Mar | 8,0 | 7,8 | 8,5 | 8,5 | 7,6 | 8,0 | 8,0 | 8,0 | 7,6 | 7,8 | **7,98** |
| Fortaleza da Assunção | 7,8 | 7,3 | 8,5 | 8,5 | 8,0 | 7,5 | 8,0 | 8,0 | 6,8 | 7,8 | **7,82** |
| Farol do Mucuripe | 7,8 | 7,8 | 8,5 | 8,0 | 7,2 | 7,2 | 7,6 | 7,8 | 7,8 | 8,0 | **7,77** |

O casario e os veículos continuam simplificados para a escala das maquetes. O Forte se aproxima do limite de tamanho, com 529 KB. Em Iracema e Martim, o rosto das figuras foi simplificado e o entorno compete com a escultura nas vistas mais abertas. Na Reitoria, o rumo noroeste confirmado faz a fachada principal ficar parcialmente de costas para as câmeras fixas da oficina.

O teste em Chromium verificou os 20 marcadores iniciais, a alternância da camada e da legenda e o clique no Mercado da Aerolândia abrindo o capítulo do Alto da Balança. Em prévia local, os dez GLBs abriram no capítulo correto, com a etiqueta ativa e sem etiquetas sobre o painel de texto. O vínculo do Mucuripe abriu o Farol no Cais do Porto. O teste usou cópias locais das versões de Leaflet e Three.js do painel, sem erros de console. [Captura do mapa](../renders/tour-verificacao/mapa-20-marcadores.png)
