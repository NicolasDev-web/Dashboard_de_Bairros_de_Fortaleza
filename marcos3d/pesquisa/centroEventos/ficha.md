# Ficha de Pesquisa — Centro de Eventos do Ceará (`centroEventos`)

## 1. Identificação e Localização
- **Nome oficial:** Centro de Eventos do Ceará (CEC)
- **Bairro:** Edson Queiroz, Fortaleza — CE
- **Coordenadas centrais (OSM):** `-3.764532, -38.4804211`
- **Inauguração:** 2012 (Governo do Estado do Ceará)
- **Entorno viário real (OSM):**
  - **Oeste (`-X`):** Avenida Washington Soares (`CE-040`, `way/379337339` e `way/426138500`) e rampa aberta do **Túnel Deputado Edson Queiroz Filho** (`way/235078502`, `CE-568`).
  - **Sul (`-Y` no Blender / `+Z` no Three.js):** Rua Desembargador Manuel Sales Andrade (`way/235078505`) e trecho subterrâneo/emboque leste do Túnel Deputado Edson Queiroz Filho (`way/594331088`, `way/594331085`).
  - **Norte (`+Y` no Blender / `-Z` no Three.js):** Rua Firmino Rocha Aguiar (`way/180340471`, `CE-567`) e Túnel Olga Barroso (`way/200062174`).
  - **Leste (`+X`):** Rua Governador Manoel de Castro Filho / Av. Paisagística (`way/191660098`, `CE-403`), rotatória sudeste e borda vegetada do Parque Estadual do Cocó.

## 2. Morfologia e Dimensões Reais (OpenStreetMap)
O complexo é composto por **dois grandes pavilhões simétricos dispostos em leve chevron/paralelogramo** (rotacionados em simetria de 180° um em relação ao outro), interligados por um **bloco central mais baixo**:

1. **Pavilhão Oeste (`way/1168115616`):**
   - Centro local: `[-71.0, -6.9] m` | Dimensões envolventes: `~133 m × 266 m` (`161.7 × 258.9 m` no eixo orientado, rumo `99°`).
   - Altura cadastrada: `20.9 m` (`7` níveis equivalentes).
   - Fachada principal voltada para oeste (Av. Washington Soares), caracterizada por **cortina sinuosa/facetada de brises metálicos em alumínio expandido cor cobre/falésia** suspensa diante de pele de vidro escuro recuada, com **três grandes reentrâncias de acesso** dotadas de escadarias, rampas e totens verdes de sinalização.
2. **Pavilhão Leste (`way/1168115880`):**
   - Centro local: `[+71.0, +6.4] m` | Dimensões envolventes: `~133 m × 266 m` (`153.0 × 263.3 m`, rumo `73°`).
   - Altura cadastrada: `22.5 m` (mesma cota arquitetônica de cornija do Pavilhão Oeste, ~21,5 m reais).
   - Simétrico rotacional do Pavilhão Oeste, com fachada leste também revestida por painéis curvos/facetados de brises cor cobre sobre vidro escuro recuado e acessos recuados voltados ao estacionamento leste.
3. **Bloco Central de Interligação (`way/1168115951`) e Apoio Técnico Norte (`way/1168115788`):**
   - Centro local: `[0.0, -0.5] m` | Extensão: `~53 m × 139 m` (`height = 15.2 m`).
   - Forma o vale central entre os dois pavilhões principais. Sobre sua cobertura alojam-se **duas fileiras paralelas de torres de resfriamento cilíndricas** (~18 unidades dentro de cercamento técnico metálico).
   - Ao norte do vale central (`way/1168115788`, `height = 2.8 m`) destaca-se o **reservatório cilíndrico elevado em metal prateado** (caixa-d'água metálica).
4. **Coberturas e Empenas:**
   - Cada pavilhão possui cobertura subdividida longitudinalmente em duas naves metálicas termoacústicas claras (`#e3e6ea`), contornadas por platibanda marrom-bronze com rufo branco e marcadas no eixo central por uma **fileira ritmada de 10 lanternins/sheds técnicos retangulares** com laterais escuras e topo branco.
   - As empenas norte e sul são fechadas em painéis arquitetônicos marrom-terracota escuro (`#5b3e31`) ritmados por rasgos verticais profundos.

## 3. Escala da Miniatura e Implantação no Disco
- **Raio do terreno circular chanfrado:** `33.1 m` (dentro do pedestal `R = 34 m`), espessura `0.42 m` (`y = 0.00` a `0.42 m`) permitindo rebaixar fisicamente a trincheira aberta do **Túnel Deputado Edson Queiroz Filho** até `y = 0.06 m` sem violar `y >= 0`.
- **Escala horizontal (`K`):** `0.132` com leve deslocamento `+2.2 m` em `X` para valorizar a grande esplanada de estacionamento oeste, o eixo paisagístico de carnaúbas e a Av. Washington Soares com o túnel rebaixado.
- **Escala vertical (`Kv`):** `~0.30` (~2,27× `K`), resultando em cornijas dos pavilhões a `6.75 m`, topo dos sheds técnicos a `7.35 m`, bloco central a `4.65 m`, torres de resfriamento a `5.85 m` e caixa-d'água metálica a `6.95 m`.

## 4. Paleta de Materiais e Comportamento PBR (Sem EnvMap)
- **Brises de alumínio expandido cor cobre/falésia:** `#8c5632` e `#a26840` (`metalness: 0.32`, `roughness: 0.46`) — calibrado para brilhar sob `DirectionalLight` sem escurecer na ausência de HDRI.
- **Pele de vidro escuro recuada:** `#223645` (`metalness: 0.18`, `roughness: 0.22`).
- **Empenas arquitetônicas terracota-escuro:** `#5a3d30` (`roughness: 0.84`).
- **Cobertura metálica termoacústica clara:** `#e3e6ea` e `#cfd5dc` (`metalness: 0.18`, `roughness: 0.55`).
- **Torres de resfriamento e caixa-d'água metálica:** `#c4ccd4` (`metalness: 0.34`, `roughness: 0.38`).
- **Pavimentação:** estacionamento em concreto claro `#c2c3be`, vias asfaltadas `#4c5056`, passeios geométricos em pedra cariri `#e3d8c4`, eixo central de pedestres em piso terracota `#b85f4e` e canteiros gramados `#6a9148`.

## 5. Fontes de Referência
1. **OpenStreetMap / Overpass API:** `way/1168115616`, `way/1168115880`, `way/1168115951`, `way/1168115788`, `way/594331088`, `way/235078502`, `way/379337339` (`pesquisa/centroEventos/osm-resumo.json`).
2. **Wikimedia Commons / Wikipédia:** Fotografia aérea oficial do Centro de Eventos do Ceará (`File:Centro_de_Eventos_do_Ceará.png`, `pesquisa/centroEventos/ref-wiki-Centro_de_Eventos_do_Ceará.jpg`).
