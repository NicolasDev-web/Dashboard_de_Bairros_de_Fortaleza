# Ficha de Pesquisa — Centro Cultural Bom Jardim (`ccbj`)

## Identificação e Contexto Histórico-Cultural
- **Nome oficial:** Centro Cultural Bom Jardim (CCBJ)
- **Endereço:** Rua Três Corações, nº 400 — Bom Jardim (Grande Bom Jardim), Fortaleza – CE (CEP 60540-441)
- **Coordenadas OSM:** `-3.7859455, -38.6097667`
- **Gestão e Inauguração:** Inaugurado em **dezembro de 2006**, integra a Rede Pública de Espaços e Equipamentos Culturais do Ceará (RECE / Secult Ceará), gerido pelo Instituto Dragão do Mar (IDM). É um marco de descentralização cultural em Fortaleza por implantar um grande equipamento público de formação e difusão artística no território do Grande Bom Jardim.

## Dados Reais do OpenStreetMap (`osm-resumo.json` / `osm-log.txt` / `planta.svg`)
- **Terreno do Complexo (`way/713578535`):** `65,1 × 69,5 m`, rumo `107°` (`amenity=arts_centre`, `short_name=CCBJ`, `website=https://ccbj.org.br/`)
- **Edificação Principal / Grande Cobertura (`way/1169892734`):**
  - Planta poligonal facetada/escalonada de 26 vértices: **`58,9 × 57,5 m`** (área ~3.600 m²), centro `[-4.7, 2.2]`, rumo `95°`
  - Altura cadastrada: **`16,8 m`** (`building:levels=6`, correspondente à grande cobertura alta e à caixa cênica do teatro)
- **Entorno imediato mapeado no OSM:**
  - `way/770377708` — **Praça Centro Cultural do Bom Jardim** (`15,9 × 11,7 m`, centro `[8.5, -32.2]`, rumo `106°`, `description="Praça parcialmente coberta do Centro Cultural do Bom Jardim"`)
  - `way/770380870` — **Estacionamento leste** (`26,8 × 14,8 m`, centro `[23.6, 5.8]`, rumo `20°`, `amenity=parking`)
  - `way/1169892733` — **Pequena edificação anexa norte** (`5,4 × 3,8 m`, altura `2,5 m`, centro `[-14.2, 34.1]`, rumo `114°`)
  - `node/8511492842` — **Estação Bicicletar nº 192** (`[-9.25, -31.45]`, capacidade 12 bicicletas, em frente à entrada principal na Rua Três Corações / Rua José Martins)

## Arquitetura, Partido Espacial e Identidade Visual
1. **Grande Cobertura Metálica / Praça Coberta:**
   - Partido arquitetônico estruturado sob uma **ampla cobertura metálica elevada (~14 m de altura)** com estrutura metálica aparente, criando uma grande praça pública coberta, ventilada e permeável à comunidade.
   - Sob esse grande teto protetor distribuem-se volumes arquitetônicos independentes em concreto e alvenaria ligados por passarelas, marquises e áreas livres de convivência.
2. **Equipamentos e Volumes Internos:**
   - **Teatro Marcus Miranda:** volume mais alto do conjunto (caixa cênica polivalente para ~96 lugares em formato arena ou italiana), em concreto aparente e fachada azul-petróleo com brises metálicos.
   - **Escola de Cultura e Artes:** bloco articulado de 2 pavimentos (salas de aula, estúdios e ateliês) em concreto claro, painéis terracota-laranja, passarelas de circulação com guarda-corpos e brises/cobogós.
   - **Biblioteca Cristina Poeta / Midiateca:** volume com janelas em fita de vidro escuro protegidas por brises verticais ocre-amarelo e varanda aberta para a praça central.
   - **Galeria de Artes & Recepção:** bloco frontal voltado para a Rua Três Corações com marquise acolhedora, totem institucional "CCBJ" e **mural artístico comunitário colorido** (grafite/artes visuais do Grande Bom Jardim).
   - **Praça Central e Teatro de Arena:** esplanada com piso geométrico, **palco permanente** (`6 × 4 m`) com grid de iluminação e **arquibancada escalonada** aberta.
3. **Praça Frontal Parcialmente Coberta e Entorno:**
   - Praça sul (`way/770377708`) com piso geométrico, cobertura parcial/pergolado metálico leve, bancos e canteiros arborizados.
   - Estação Bicicletar na calçada frontal, estacionamento asfaltado a leste com carros, trecho da Rua Três Corações ao sul e arborização tropical (árvores de sombra e palmeiras).

## Estratégia da Miniatura 3D (`R <= 33.1 m`)
- **Escala:** `K = 0.68` aplicada diretamente às coordenadas reais do OSM (`way/1169892734`, `way/770377708`, `way/770380870`, `way/1169892733`, `node/8511492842`), deslocando o centro `(+1.0, +2.8)` para enquadrar harmonicamente edifício, praça frontal, estacionamento e Rua Três Corações sobre o disco circular chanfrado `R = 33,1 m`.
- **Alturas:** grande cobertura metálica em `8,6–10,6 m` (com grande abertura zenital/lanternim deixando o pátio central e arena visíveis), caixa cênica do Teatro Marcus Miranda elevando-se até `13,8 m`, `ALTURA_ETIQUETA = 16`.
- **Pipeline:** Blender 4.3.2 (`blender/ccbj.py` → `src/marcos/pecas/ccbj.glb`) para toda a cobertura metálica poligonal real do OSM, estrutura de pilares/treliças, blocos arquitetônicos com janelas/brises/passarelas/guarda-corpos, palco com grid cênico, arquibancada escalonada, praça frontal parcialmente coberta, estação Bicicletar, estacionamento e Rua Três Corações; React Three Fiber (`CentroCulturalBomJardim.tsx`) para disco base manchado, mural artístico colorido e letreiro "CCBJ" em canvas procedural (`<= 256 px`), arborização tropical, palmeiras, carros e postes instanciados.

## Fontes
- OpenStreetMap (`way/713578535`, `way/1169892734`, `way/770377708`, `way/770380870`, `way/1169892733`, `node/8511492842`)
- Secretaria da Cultura do Estado do Ceará (Secult Ceará — Mapa Cultural / RECE)
- Instituto Dragão do Mar (IDM) / Portal CCBJ (`https://ccbj.org.br/`)
- Carvalho Araújo Arquitetura (referências espaciais da grande cobertura e praça coberta)
