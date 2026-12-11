# Ficha de Pesquisa — Mercado da Aerolândia (`mercadoAerolandia`)

## Identificação e Contexto Histórico
- **Nome oficial:** Mercado da Aerolândia (antiga metade do histórico *Mercado de Ferro* de Fortaleza)
- **Endereço:** Rodovia BR-116, nº 5823 — Aerolândia / Alto da Balança, Fortaleza – CE (CEP 60851-025)
- **Coordenadas OSM:** `-3.7685259, -38.5170066`
- **História:** Estrutura metálica pré-fabricada em ferro fundido fabricada em 1897 pelas oficinas francesas **Guillot Pelletier** (Orléans, França) para o *Mercado de Ferro* da Praça Carolina, no Centro de Fortaleza (inaugurado em 18/04/1897). Em 1938, o conjunto foi desmontado e dividido em dois pavilhões irmãos: um tornou-se o *Mercado dos Pinhões* (Praça Visconde de Pelotas) e o outro foi remontado em **12 de julho de 1938** às margens da BR-116 como **Mercado da Aerolândia**. Tombado como Patrimônio Histórico-Cultural de Fortaleza pelo Decreto nº 12.408/2008.

## Dados Reais do OpenStreetMap (`osm-resumo.json` / `osm-log.txt`)
- **Pavilhão Principal (`way/546683529`):**
  - Dimensões reais: **40,5 × 21,5 m** (`building=yes`, `amenity=marketplace`, `historic=building`)
  - Altura cadastrada: **10,2 m**
  - Rumo longitudinal: **167°** (eixo maior orientado NNO–SSE, inclinado ~12,6° para oeste em relação ao Norte)
- **Entorno imediato mapeado no OSM:**
  - `way/1128460436` — Calçadão / praça pavimentada ao redor do pavilhão e da quadra (`79,6 × 48,1 m`, rumo 75°)
  - `way/869208598` — Estacionamento público da Prefeitura de Fortaleza a oeste (`43,2 × 19,4 m`, centro `[-18.2, -9.2]`, rumo 168°)
  - `way/556191871` — Quadra poliesportiva iluminada de concreto (basquete / futsal) a leste (`42,2 × 23,8 m`, centro `[33.3, 5.4]`, rumo 170°)
  - `way/1109812743` — Pequeno anexo comercial térreo a nordeste (`12,3 × 3,8 m`, altura `3,1 m`, centro `[13.0, 17.0]`, rumo 168°)
  - `way/274801924` — Travessa Vasconcelos (asfalto) ao sul (rumo 77°), com faixas de pedestres (`way/1128460435`, `way/1128460438`)
  - `way/767885952` — Praça arborizada a noroeste (`leisure=park`)

## Elementos Arquitetônicos e Materiais (Fotos `ref-1.jpg` a `ref-4.jpg`)
1. **Estrutura Metálica *Belle Époque* em Ferro Fundido Verde-Menta / Verdigris:**
   - Pintura característica verde-menta / verdigris (`#7ba697` nas superfícies iluminadas e frontões, `#567c70` nas treliças, chapas e colunas internas, `#436258` nas venezianas e ferro sombreado; `metallic ~0.30`, `roughness ~0.46`).
   - Nave central elevada vencida por **tesouras metálicas treliçadas em arco abatido** (8 vãos longitudinais, 9 pares de pilares esbeltos), flanqueada por **duas alas laterais mais baixas** com telhado inclinado e beirais/marquises perimetrais.
   - **Colunas cilíndricas de ferro fundido com capitéis ornamentados** (folhas de acanto/coríntio estilizado, `ref-3.jpg`) e **mãos-francesas curvas com arabescos** (`ref-2.jpg`, `ref-4.jpg`).
2. **Frontões Triangulares e Lunetas de Vitral em Raios de Sol:**
   - Frontões triangulares salientes no centro das fachadas longitudinais (Oeste e Leste) em ferro verde-menta claro, coroados por **crista/voluta rendilhada em ferro no vértice** e pináculos laterais (`ref-2.jpg`).
   - **Lunetas semicirculares de vitral em raios de sol** alternando gomos **amarelo-âmbar (`#f0a420`)** e **violeta-lavanda (`#b476c8`)**, emolduradas por anel rendilhado em "X" e raios radiais de ferro — presentes nos frontões centrais das fachadas, nas empenas de topo (Norte e Sul) e nas laterais das alas (`ref-1.jpg`, `ref-2.jpg`, `ref-4.jpg`).
3. **Clerestórios, Venezianas e Friso em "X":**
   - Duas faixas contínuas de ventilação cruzada (na nave central elevada e no contorno das alas): **venezianas horizontais metálicas** verde-escuro encimadas por **friso contínuo de quadradinhos em "X" com vidros coloridos âmbar e violeta** (`ref-1.jpg`, `ref-4.jpg`).
4. **Cobertura Metálica Ondulada:**
   - Chapas metálicas zincadas onduladas cinza-prata claro (`#c8cdd2`, `metallic ~0.34`, `roughness ~0.44`), acompanhando o perfil suavemente arqueado da nave central com lanternim/cumeeira linear e águas inclinadas nas galerias laterais e marquises.
5. **Gradil Perimetral e Interior Permeável:**
   - Base elevada em concreto/pedra cinza-claro com mureta baixa (`~0,75 m`) encimada por **gradil de ferro fundido verde-menta com barras verticais, lanças e portões de acesso com volutas** (`ref-2.jpg`, `ref-3.jpg`).
   - Interior amplo e visível através dos vãos abertos: piso cimentado cinza, **duas fileiras longitudinais de boxes comerciais gradeados** separadas por corredor central livre e **luminárias pendentes em cúpula** ao longo do eixo da cumeeira (`ref-1.jpg`).

## Estratégia da Miniatura 3D (`R <= 33.1 m`)
- **Escala:** `K ≈ 0.78` para o pavilhão protagonista (`31,6 × 16,8 m`, centrado em `(-1.2, 0.4)` no Blender com o rumo real inclinado `12,6°` CCW em relação ao eixo N–S) e `K ≈ 0.65` para o entorno ajustado ao disco circular chanfrado `R = 33,1 m`.
- **Alturas:** cumeeira da nave central em `11,2 m` (crista do frontão lateral em `~8,6 m`, cumeeira com respiro em `11,6 m`), `ALTURA_ETIQUETA = 14`.
- **Pipeline:** Blender 4.3.2 (`blender/mercadoAerolandia.py` → `src/marcos/pecas/mercadoAerolandia.glb`) para toda a arquitetura em ferro fundido, tesouras em arco, colunas com capitéis, frontões rendilhados, lunetas de vitral raiadas, venezianas, cobertura ondulada, gradil, boxes internos, anexo comercial, quadra poliesportiva e pavimento urbano; React Three Fiber (`MercadoAerolandia.tsx`) para o disco base com textura manchada, arborização tropical instanciada (árvores da praça + palmeiras), carros no estacionamento oeste e postes de iluminação pública.

## Fontes
- OpenStreetMap (`way/546683529`, `way/1128460436`, `way/869208598`, `way/556191871`, `way/1109812743`, `way/274801924`, `way/767885952`)
- Wikimedia Commons: `File:Mercado da Aerolândia 31.jpg` (`ref-1.jpg`), `File:Mercado da Aerolândia 06.jpg` (`ref-2.jpg`), `File:Mercado da Aerolândia 10.jpg` (`ref-3.jpg`), `File:Mercado da Aerolândia 30.jpg` (`ref-4.jpg`)
- Secult Ceará / Prefeitura de Fortaleza / iPatrimônio (Decreto Municipal nº 12.408/2008)
