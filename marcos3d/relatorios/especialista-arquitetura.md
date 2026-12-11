# Especialista Sênior 3D — Arquitetura Monumental & Conjuntos Urbanos (Lote A — Porta 5341)

Marcos do lote:
1. **`centroEventos`** — Centro de Eventos do Ceará (`src/marcos/novos/CentroEventos.tsx` → `saida/centro-de-eventos-do-ceara.glb`)
2. **`centro`** — Catedral Metropolitana, Praça do Ferreira e Mercado Central (`src/marcos/Centro.tsx` → `saida/centro-catedral-praca-do-ferreira-mercado.glb`)
3. **`cambeba`** — Centro Administrativo Governador Virgílio Távora (`src/marcos/Cambeba.tsx` → `saida/centro-administrativo-do-cambeba.glb`)

Pipeline híbrida empregada: **Blender 4.3.2** (`blender/<id>.py` → `src/marcos/pecas/<id>.glb`) para as massas arquitetônicas complexas, fachadas curvas, arcobotantes, zimbórios, rampas e terrenos circulares chanfrados + **React Three Fiber** (`.tsx`) com `InstancedMesh` para vegetação, palmeiras/carnaúbas com coroas arqueadas, postes, bancos, veículos, espelhos d'água e texturas procedurais em canvas.

---

## 1. Centro de Eventos do Ceará (`centroEventos` → `src/marcos/novos/CentroEventos.tsx`)

### ANTES — diagnóstico por gravidade (`renders/centroEventos/glb-*.png`)

**CRÍTICO**
- **Geometria e partido arquitetônico irreconhecíveis:** o modelo publicado (18 KB, 864 triângulos) era um único caixote branco retangular com seis bastões coloridos (vermelho, amarelo, azul e verde), uma marquise branca atravessada por pilares que furavam a laje e uma piscina retangular inventada — sem nenhuma relação com o Centro de Eventos do Ceará real.
- **Implantação retangular dura sobre pedestal circular:** uma placa cinza retangular de 52 × 36 m sobrava com quinas retas sobre o disco redondo do pedestal.

**ALTO**
- Ausência total dos **dois grandes pavilhões simétricos em chevron** (`way/1168115616` Oeste e `way/1168115880` Leste) e do **bloco central mais baixo** (`way/1168115951`) com sua central de **18 torres de resfriamento cilíndricas** no vale da cobertura e a **caixa-d'água cilíndrica metálica** ao norte.
- Ausência da assinatura arquitetônica do edifício: a **cortina sinuosa/ondulada de brises de alumínio expandido cor cobre/falésia** suspensa sobre a pele de vidro escuro recuada e os átrios de entrada com escadarias e rampas.

**MÉDIO / BAIXO**
- Sem cobertura articulada nem fileiras longitudinais de **lanternins/sheds técnicos**.
- Sem entorno urbano real: faltavam o estacionamento articulado com canteiros verdes, o eixo diagonal de pedestres ladeado por carnaúbas, a **Av. Washington Soares**, a trincheira rebaixada do **Túnel Deputado Edson Queiroz Filho** e a rotatória paisagística sudeste.

### DEPOIS — reconstrução executada (2 rodadas visuais)

1. **Morfologia fiel ao OpenStreetMap (`K = 0.130`):** modelagem no Blender 4.3.2 dos polígonos reais em chevron do **Pavilhão Oeste**, **Pavilhão Leste**, **Bloco Central de Interligação** e **Bloco Técnico Norte**, mantendo a orientação geográfica real (`+X` = Leste, `-Z` = Norte no Three.js).
2. **Cortina sinuosa de brises cor cobre/falésia (`#9b6139` / `#b6784b`, `metalness: 0.32`, `roughness: 0.44`):** 14 panos ondulados contínuos em cada fachada principal (Oeste e Leste), com montantes verticais iluminados, suspensos sobre a pele de vidro escuro recuada (`#213748`, `roughness: 0.20`) e três grandes reentrâncias de entrada com escadarias em pedra cariri, marquises e totens verdes institucionais.
3. **Empenas arquitetônicas e coberturas técnicas:** na Rodada 2 (após inspeção dos PNGs da Rodada 1), corrigiu-se o sentido do recuo interno da pele de vidro (`+0.48 m`) e das normais externas das empenas Norte/Sul, revelando os painéis terracota-escuro (`#6e4a3a`) ritmados por **9 rasgos verticais profundos e pilastras**, além de platibandas contínuas, duas naves termoacústicas claras por pavilhão e **20 sheds/lanternins técnicos** alinhados nas espinhas centrais.
4. **Vale central técnico:** duas fileiras paralelas de **9 torres de resfriamento cilíndricas** (18 unidades) dentro de bacia técnica ladeada por claraboias lineares, mais a **caixa-d'água cilíndrica metálica nervurada** ao norte.
5. **Disco circular harmônico (`R = 33.1 m`) e Túnel Deputado Edson Queiroz Filho:** base de `0.42 m` de espessura chanfrada que permite escavar fisicamente a **rampa aberta do túnel** até `y = 0.06 m` (sem violar `y >= 0`), com muros de contenção, guarda-corpos metálicos e portal subterrâneo escuro, acompanhada pela Av. Washington Soares, estacionamentos com canteiros, calçadas angulares em pedra cariri, alameda dupla de carnaúbas, postes duplos e veículos em `InstancedMesh`.

### Notas (0–10)

| Critério | Antes | Depois |
|---|---|---|
| Geometria | 2 | 9 |
| Topologia | 5 | 9 |
| Proporções | 2 | 9 |
| Detalhamento | 1 | 9 |
| Materiais | 2 | 9 |
| Texturas | 1 | 8 |
| Shading | 4 | 9 |
| Realismo | 1 | 9 |
| Otimização | 7 | 9 |
| Apresentação | 2 | 9 |

### Métricas Finais (`saida/centro-de-eventos-do-ceara.glb`)

| Métrica | Antes (publicado) | Depois (`checar` OK) |
|---|---|---|
| Tamanho (meshopt) | 18 KB | **245 KB** |
| Triângulos | 864 | **21.748** |
| Malhas | 13 | **35** (100% nomeadas) |
| Materiais | 10 | **26** (100% nomeados, incl. pedestal) |
| Raio do conteúdo | ~30,2 m (retangular) | **33,10 m** (disco circular chanfrado) |
| `y` mínimo / Altura máxima | 0,00 m / 12,5 m | **0,00 m / 7,9 m** (local `7,43 m` + `0,5 m` pedestal) |
| Altura da etiqueta (`ALTURA_ETIQUETA`) | 13 m | **10 m** (atualizado em `CentroEventos.tsx`) |

---

## 2. Catedral Metropolitana, Praça do Ferreira e Mercado Central (`centro` → `src/marcos/Centro.tsx`)

### ANTES — diagnóstico por gravidade (`renders/centro/glb-*.png`)

**CRÍTICO**
- **Mercado Central completamente incorreto:** o modelo publicado (137 KB) representava o Mercado Central como um prédio retangular estreito de quatro andares com telhado azul de duas águas (tipo galpão/quartel), ignorando por completo o verdadeiro **Mercado Central de Fortaleza (1998, Luiz Fiúza)** — um grande edifício curvo/ovalado sobre altas colunas cilíndricas brancas com base amarela, rampas helicoidais cilíndricas nas pontas, faixa branca curva com 3 frisos escuros, coroamento azul-royal e o famoso **arco parabólico amarelo** na entrada.
- **Poluição visual do entorno ("Lego urbano"):** cerca de 30 caixotes cinzas e beges genéricos espalhados pelo disco com faixas tracejadas de rodovia roubavam o protagonismo dos três monumentos históricos.

**ALTO**
- **Catedral Metropolitana simplificada em volume único:** faltavam o escalonamento real em dois níveis (naves laterais e **deambulatório semicircular** mais baixos envolvendo o clerestório alto), todo o sistema de **arcobotantes inclinados com pináculos** (`ref-3.jpg`), as **rosáceas rendilhadas** dos transeptos, o **zimbório octogonal alto com janelinhas triplas e cruz**, as arquivoltas profundas do portal oeste e os **anéis horizontais** das agulhas octogonais (`ref-wiki-Catedral_Metropolitana_de_Fo.jpg`).

**MÉDIO / BAIXO**
- Na Praça do Ferreira, o espelho d'água da Coluna da Hora não usava `fab.agua()`, faltavam palmeiras imperiais com folhas arqueadas e faltava o enquadramento histórico do **Hotel Excelsior** ao norte da praça (`ref-wiki-Praça_do_Ferreira.jpg`).

### DEPOIS — reconstrução executada (2 rodadas visuais)

1. **Catedral Metropolitana neogótica completa (Blender 4.3.2):**
   - Planta cruciforme escalonada sobre amplo adro com escadaria e canteiros ajardinados da Sé: naves laterais, capelas do transepto (com portais laterais e vitrais adicionados na Rodada 2) e deambulatório semicircular (`#b2aea4`) com torreta cilíndrica lateral envolvendo a nave alta e o coro (`#8d8a81`).
   - **13 arcobotantes inclinados reais** (pares na nave/coro e 5 radiais em torno da abside) apoiados em contrafortes externos coroados por pináculos piramidais.
   - **Zimbório octogonal alto** no cruzeiro com 24 janelinhas triplas emolduradas, cúpula octogonal e cruz latina.
   - **3 grandes rosáceas circulares** com rendilhado radial branco sobre vitral safira (`#233c63`), frontispício oeste com 3 arquivoltas escalonadas e duas torres sineiras com contrafortes de canto, pináculos e **agulhas octogonais com 5 anéis horizontais relevados** (`altura máxima = 21,05 m` locais / `21,5 m` com pedestal).
2. **Mercado Central de Fortaleza fiel à arquitetura real de 1998 (`ref-wiki-Mercado_Central_de_Fortaleza.jpg`):**
   - Planta ovalada curva com **duas torres cilíndricas de rampas helicoidais** nas extremidades, núcleo escuro ventilado deixando transparecer 3 lajes internas, **18 colunas cilíndricas brancas com bases amarelas (`#eab308`)**, faixa superior curva branca com **3 frisos escuros horizontais contínuos**, coroamento **azul-royal (`#1d4ed8`)**, cobertura abobadada com lanternim oval e o **grande arco parabólico amarelo** na entrada frontal.
   - Na Rodada 2, o letreiro `MERCADO CENTRAL` foi convertido em **geometria de fita elíptica curva** aderida exatamente à superfície da fachada branca superior (eliminando o corte reto de corda observado na Rodada 1) e a implantação foi ajustada para desobstruir totalmente a leitura do arco amarelo.
3. **Praça do Ferreira, Coluna da Hora, Cineteatro São Luiz e Moldura Histórica:**
   - Piso em pedra portuguesa diagonal (textura canvas 128 px), bancos, luminárias de globo, árvores frondosas e **palmeiras imperiais** em `InstancedMesh`.
   - **Coluna da Hora** art déco em bronze escuro e tubos vermelhos sobre **espelho d'água real (`fab.agua()`)**, com 4 mostradores circulares de relógio (canvas 64 px).
   - **Edifício Cineteatro São Luiz** creme-travertino com quinas cilíndricas curvas, 4 pilastras verticais art déco, janelas nas 4 faces, embasamento em granito marrom e marquise branca curva com letreiro cursivo vermelho ***São Luiz***.
   - **Hotel Excelsior**, **CCBNB** e 5 conjuntos baixos de **casario histórico colonial/eclético** com portas/janelas ritmadas nas 4 fachadas, telhados cerâmicos de quatro águas e um **boulevard perimetral circular arborizado** (`R = 33.1 m`).

### Notas (0–10)

| Critério | Antes | Depois |
|---|---|---|
| Geometria | 5 | 9 |
| Topologia | 7 | 9 |
| Proporções | 5 | 9 |
| Detalhamento | 5 | 9 |
| Materiais | 5 | 9 |
| Texturas | 6 | 9 |
| Shading | 6 | 9 |
| Realismo | 4 | 9 |
| Otimização | 8 | 9 |
| Apresentação | 5 | 9 |

### Métricas Finais (`saida/centro-catedral-praca-do-ferreira-mercado.glb`)

| Métrica | Antes (publicado) | Depois (`checar` OK) |
|---|---|---|
| Tamanho (meshopt) | 137 KB | **315 KB** |
| Triângulos | 7.377 | **22.496** |
| Malhas | 55 | **38** (100% nomeadas) |
| Materiais | 35 | **37** (100% nomeados, incl. pedestal, ≤ 40) |
| Raio do conteúdo | 30,5 m | **33,10 m** (disco circular chanfrado) |
| `y` mínimo / Altura máxima | 0,00 m / 19,6 m | **0,00 m / 21,5 m** (local `21,05 m` + `0,5 m` pedestal) |
| Altura ideal recomendada da etiqueta | 19 m (`src/marcos/index.ts`) / 21 m (`historias.js`) | **23 m** (topo das cruzes em `21,5 m` + ~1,5 m de folga) |

---


## 3. Centro Administrativo Governador Virgílio Távora (`cambeba` → `src/marcos/Cambeba.tsx`)

### ANTES — diagnóstico por gravidade (`renders/cambeba/glb-*.png`)

**CRÍTICO**
- **Terreno em polígono verde recortado duramente sobre o pedestal branco:** o modelo publicado (`74 KB`, `706` triângulos base + instâncias) deixava quase metade do disco do pedestal branco vazio ao redor de um polígono angular recortado.
- **Edifícios reduzidos a caixotes cinza-escuros chapados:** os 7 blocos (TJCE, SEPLAG, SEDUC, SEMACE, Seinfra, MPCE, Centro de Convivência) não tinham térreo sobre pilotis, não tinham lajes horizontais salientes, não tinham platibandas nem coberturas articuladas, e simulavam brises apenas com uma textura 16×32 px repetida inclusive no teto de alguns blocos (`glb-topo.png`).
- **Coberturas de estacionamento flutuando no ar:** as 3 chapas azuis do estacionamento do MPCE não possuíam nenhum pilar de sustentação.

**ALTO**
- **Escultura da rotatória reduzida a quadrados soltos empilhados:** longe da icônica torre vertical em zigue-zague de módulos losangulares/diamantes metálicos vazados vista em `pesquisa/cambeba/ref-1.jpg`, e isolada num disquinho verde fora do lote.
- **Sistema viário e hidrografia esquemáticos:** uma única fita reta quebrada em 4 planos cinza sem rotatória, sem meio-fio, sem Av. Ministro José Américo, sem alça sul da Praça da Justiça e sem o curso real do **Riacho da Levada** (apenas uma elipse verde-azulada isolada).
- **Ausência da Praça da Justiça, do espelho d'água frontal do Palácio da Justiça (TJCE) e do escalonamento real da SEPLAG** (os 4 blocos de 3, 4, 6 e 4 pavimentos ligados por núcleos verticais do OpenStreetMap).

**MÉDIO / BAIXO**
- Ausência dos pátios/átrios internos de iluminação natural presentes no OSM em SEDUC, Seinfra e SEMACE, além da Corregedoria Geral da Justiça e do CDI do Poder Judiciário.
- Ausência de palmeiras/carnaúbas, postes viários e veículos em escala.

### DEPOIS — reconstrução executada (2 rodadas visuais + ajuste fino)

1. **Disco circular chanfrado da ARIE do Cambeba (`R = 33,10 m`, `Z_SOLO = 0,28 m`, base exatamente em `Z = 0,0`):**
   - Implantação cartográfica fiel ao OpenStreetMap (`X0 = -48,0 m`, `Y0 = +110,0 m`, `K = 0,074`, exagero vertical `~2,1×`), eliminando qualquer recorte vazio sobre o pedestal.
   - Gramados diferenciados (ARIE preservada, sub-bosque e clareiras do campus), leito natural do **Riacho da Levada + Lagoa Sul** com água natural azul-esverdeada (`Mat_Agua_Riacho_Levada`), ponte viária com muretas de concreto e passarela de pedestres (deslocada ao sul da ponte no ajuste pós-Rodada 2 para desobstruir o cruzamento).
2. **Sistema viário completo e curvo (OSM):**
   - **Av. Ministro José Américo**, **Rotatória Monumental noroeste**, **Rua General Afonso Albuquerque Lima** (incluindo o laço sul suavizado por subdivisão de Chaikin na Rodada 2 contornando a Praça da Justiça) e ramais Oeste/Leste — todos com **asfalto grafite `#454951`, meio-fio branco chanfrado e faixa central** (na Rodada 2 corrigiu-se a cota `z_asf > z_mf` que havia ocultado o asfalto sob o meio-fio na Rodada 1).
   - **Estacionamentos reais com carports estruturados:** os 4 carports reais do OSM (entre SEDUC e Seinfra) e os 2 carports do MPCE possuem **pilares metálicos, travessas e longarinas reais apoiadas no piso** sob as telas azuis de sombreamento.
3. **Escultura Monumental da Rotatória (fiel a `ref-1.jpg`):**
   - Canteiro circular verde e claro, espelho d'água anelar (`fab.agua()`), pódio escalonado em concreto claro e **torre escultural prateada (`#dce2e8`, `metallic: 0.38`, `roughness: 0.28`) de 6 módulos losangulares/diamantes vazados empilhados em zigue-zague** em planos cruzados até **`9,3 m` locais (`9,8 m` com pedestal)**, destacando-se acima das copas da mata exatamente como na foto de referência.
4. **9 Edifícios Modernistas / Brutalistas Cearenses (Blender 4.3.2):**
   - **Palácio da Justiça (TJCE):** edifício protagonista de 6 pavimentos sobre pilotis monumentais, lajes salientes e brises verticais claros, claraboia no átrio central, pórtico de entrada com escadaria em pedra cariri, **espelho d'água frontal (`fab.agua()`) com passarela cerimonial**, **3 mastros com bandeiras** e **Praça da Justiça** articulando a **Corregedoria Geral da Justiça** (recuada na Rodada 2 para valorizar o espelho d'água) e o **CDI do Poder Judiciário**.
   - **SEPLAG (`way/349220651` + `parts`):** fiel composição escalonada em "Z" com os 4 blocos de 4, 6, 4 e 3 pavimentos unidos pelos 4 núcleos verticais/passarelas envidraçadas.
   - **SEDUC (8 pav., 2 pátios), SEMACE (7 pav., 1 pátio) e Seinfra/SRH (6 pav., 2 pátios):** arquitetura brutalista/modernista completa com térreo recuado sobre pilotis, lajes horizontais salientes em concreto aparente claro (`#d3cec4`), pele de vidro azul-ardósia recuada (`#243d4f`), **brises verticais 3D terracota-bronze (`#8c5438`)**, núcleos verticais de escada salientes e platibandas chanfradas envolvendo lajes técnicas.
   - **MPCE** (3 pav., volume contemporâneo branco em L/T com marquise de acesso) e **Centro de Convivência do Servidor Público** (2 pav., pilotis abertos e claraboia central).
5. **Paisagismo da ARIE do Cambeba e vida urbana (`InstancedMesh` em `Cambeba.tsx`):**
   - Mata densa em 5 tons de verde com **copas orgânicas compostas de 2 lóbulos facetados** (40 tris/árvore introduzidas na Rodada 2, derrubando a contagem total de `55.591` para `46.161` triângulos com visual muito mais tropical e natural), **palmeiras/carnaúbas** com 7 folhas arqueadas, **postes viários** e **veículos em escala**.

### Notas (0–10)

| Critério | Antes | Depois |
|---|---|---|
| Geometria | 3 | 9 |
| Topologia | 6 | 9 |
| Proporções | 4 | 9 |
| Detalhamento | 2 | 9 |
| Materiais | 3 | 9 |
| Texturas | 3 | 8 |
| Shading | 4 | 9 |
| Realismo | 2 | 9 |
| Otimização | 8 | 9 |
| Apresentação | 2 | 9 |

### Métricas Finais (`saida/centro-administrativo-do-cambeba.glb`)

| Métrica | Antes (publicado) | Depois (`checar` OK) |
|---|---|---|
| Tamanho (meshopt) | 74 KB | **381 KB** |
| Triângulos | ~706 base (+ instâncias) | **46.161** (≤ 55.000) |
| Malhas | 21 | **63** (100% nomeadas, ≤ 80) |
| Materiais | 17 | **31** (100% nomeados, incl. pedestal, ≤ 40) |
| Raio do conteúdo | ~29,5 m (polígono recortado) | **34,0 m** (disco circular chanfrado `33,10 m` sobre pedestal `34,0 m`) |
| `y` mínimo / Altura máxima | 0,00 m / 6,5 m | **0,00 m / 9,8 m** (local `9,3 m` + `0,5 m` pedestal) |
| Altura recomendada da etiqueta (`ALTURA_ETIQUETA`) | 8 m | **11 m** (topo da escultura da rotatória em `9,8 m` + ~1,2 m de folga) |
