# Relatório Técnico e Artístico — Especialista Sênior 3D (Patrimônio Histórico & Escultura Monumental)

**Lote B:** `casaAlencar` e `messejana`  
**Pipeline:** Híbrida Oficial — Blender 4.3.2 (`blender/<id>.py` -> `src/marcos/pecas/<id>.glb`) + React Three Fiber (`.tsx`) -> GLB Meshopt (`saida/<arquivo>.glb`)  
**Porta exclusiva utilizada:** `--porta 5342`

---

## 1. Marco `casaAlencar` — Casa de José de Alencar (Sítio Alagadiço Novo / UFC)

### 1.1 Diagnóstico ANTES (`renders/casaAlencar/glb-*.png`)
- **CRÍTICO — Geometria quebrada e telhado engolido:** `Casa_Corpo` tinha `position-y={2.25}` somado a `caixaChanfrada(..., 4.5, ...)` (cuja base já fica em `y = 0`), fazendo o bloco branco subir até `6,75 m` e engolir quase todo o `ConeGeometry` do telhado (`position-y={5.8}`), restando apenas uma pontinha marrom furando uma laje achatada e vazando na diagonal traseira.
- **CRÍTICO — Descaracterização histórica (alpendre falso):** o stub exibia um alpendre frontal fictício com laje reta, 7 colunas cilíndricas e 4 janelas azuis que **não existem** na autêntica Casinha Natal de 1826 (`way/414829909`, `ref-wiki-Casa_de_José_de_Alencar.jpg`).
- **ALTO — Implantação inadequada no pedestal:** base retangular pequena (`39 × 31 m`) rotacionada e perdida no meio do pedestal circular de `68 m` de diâmetro, com apenas 4 árvores "pirulito" (cilindro + esfera).
- **ALTO — Ausência do conjunto histórico do Sítio Alagadiço Novo:** faltavam o puxadinho/anexo nordeste da casinha (`way/414829909`), as Ruínas do 1º Engenho a Vapor do Estado do Ceará (`way/414830427`) e o Pavilhão Neocolonial Avarandado da Pinacoteca/Museu UFC (`way/1161503531`, projeto de José Liberal de Castro).

### 1.2 Reconstrução e Melhorias DEPOIS (`renders/casaAlencar/tsx-*.png`)
- **Casinha Natal de José de Alencar (1826, `way/414829909`, `rumo = 6°`):**
  - Reconstruída em Blender 4.3.2 como protagonista central com proporções coloniais rurais fiéis à fotografia documental (`ref-wiki-Casa_de_José_de_Alencar.jpg`): paredes espessas (`0,56 m`) caiadas de branco (`#f4f1e8`) com faixa sutil de pátina junto à base (`#dfd8ca`), **sem alpendre frontal falso**.
  - **Vãos profundos reais** recortados na alvenaria espessa: porta central retangular com folhas de madeira escura abertas para dentro revelando o interior sombreado, ladeada simetricamente por duas janelas quase quadradas com postigos escuros alinhadas pela verga superior da porta; porta lateral estreita na parede leste.
  - **Puxadinho / anexo nordeste** fiel à planta OSM e à foto: volume mais baixo caiado de branco com dois vãos retangulares abertos sobre meia-parede separados por pilar central e cobertura cerâmica de meia-água.
  - **Telhado colonial de quatro águas 3D:** modelado com fiadas tridimensionais sobrepostas de **telhas curvas capa-e-canal** em três tons mesclados de terracota queimada (`#d88456`, `#bf673e`, `#9c4b2b`), leito cerâmico nos canais, espigões e cumeeira com embocamento de cal e beiral ondulado saliente (`bicas`) projetando sombra direta nas fachadas.
  - **Calçada perimetral baixa de tijoleira avermelhada** (`#a85a3f`) contornando toda a casa e o puxadinho.
- **Ruínas do 1º Engenho a Vapor do Ceará (`way/414830427`):**
  - Modeladas a leste-nordeste sobre embasamento de pedra argamassada (`#7c7368`), com paredes escalonadas em tijolo maciço aparente (`#97462e`), três arcadas plenas com arquivoltas em tijolo escuro (`#783420`), base circular de tacho de cozimento e chaminé histórica troncocônica de tijolo aparente com anéis frisados.
- **Pavilhão Neocolonial Avarandado — Museu/Pinacoteca UFC (`way/1161503531`):**
  - Implantado discretamente a oeste-noroeste com alpendre de pilares quadrados brancos voltado para o pátio central, esquadrias coloniais de madeira escura e telhado de quatro águas.
- **Paisagismo do Sítio Alagadiço Novo:**
  - Terreno circular chanfrado (`raio = 32,8 m`) com textura procedural de gramado campestre, clareiras orgânicas de terra batida areia-rosada, caminhos de tijoleira com rótula central, bancos coloniais, pedestal com placa de bronze do tombamento IPHAN, **7 mangueiras seculares** (troncos orgânicos ramificados esculpidos no Blender + copas frondosas suaves em `InstancedMesh` + microdetalhe de mangas amarelas caídas no terreiro leste) e **5 carnaúbas cearenses** de copa globosa.
- **Ciclo de Crítica Visual (2 Rodadas + Polimento):**
  - *Rodada 1 -> Rodada 2:* substituição do leito escuro sob as telhas-capa por leito cerâmico terracota (eliminando listras escuras entre fiadas); fusão de vértices (`mergeVertices`) nas copas das mangueiras para shading orgânico aveludado; reposicionamento da mangueira frontal-direita para desobstruir 100% do puxadinho nordeste e das arcadas do Engenho; rotação e ajuste das esquadrias recuadas sob o alpendre do Pavilhão UFC; densificação da copa globosa das carnaúbas (`18` folhas palmadas em 4 níveis).

### 1.3 Tabela de Notas (0–10) — `casaAlencar`

| Critério | Antes | Depois | Evolução Principal |
| :--- | :---: | :---: | :--- |
| **Geometria** | 1,5 | **9,6** | Paredes espessas com vãos reais, telhas 3D capa-e-canal, arcadas e chaminé do engenho |
| **Topologia** | 4,0 | **9,5** | Malhas limpas sem interpenetração quebrada, 0 triângulos degenerados no Blender |
| **Proporções** | 2,0 | **9,7** | Fiel à Casinha de 1826 (`way/414829909`) e à foto real (relação parede/telhado ~1:0,94) |
| **Detalhamento** | 2,0 | **9,6** | Puxadinho com 2 vãos, espigões com cal, portas abertas para dentro, mangas caídas, placa IPHAN |
| **Materiais** | 3,5 | **9,5** | 3 tons de telha colonial, cal com rodapé patinado, tijolo de ruína, pedra e madeira escura |
| **Texturas** | 2,0 | **9,2** | Gramado campestre e terra batida areia-rosada procedurais em canvas com UV planar em metros |
| **Shading** | 3,0 | **9,6** | Normais suaves nas copas e troncos orgânicos; flat/chanfrado nítido na arquitetura |
| **Realismo** | 1,5 | **9,7** | Eliminação do alpendre falso; leitura imediata do Sítio Alagadiço Novo histórico |
| **Otimização** | 8,0 | **9,6** | `272 KB` final meshopt (`26.730` triângulos, `33` malhas, `20` materiais, `InstancedMesh`) |
| **Apresentação** | 2,0 | **9,7** | Disco circular harmônico (`r = 32,8 m`), enquadramento limpo em todas as 5 vistas |

### 1.4 Métricas Finais Validadas (`npm run checar -- --ids casaAlencar`)
- **Arquivo final:** `saida/casa-de-jose-de-alencar.glb` -> **`OK`** (0 erros, 0 avisos)
- **Tamanho:** `272 KB` (limite `600 KB`)
- **Triângulos:** `26.730`
- **Malhas:** `33` (`semNome: 0`)
- **Materiais:** `20` (limite `40`, `matSemNome: 0`)
- **Raio máximo:** `34,0 m` (conteúdo em `32,8 m`, dentro do pedestal)
- **Altura máxima:** `12,2 m` (no sistema do GLB com pedestal de `0,5 m`; topo local `11,7 m`) -> **`ALTURA_ETIQUETA = 14`** atualizada em `CasaAlencar.tsx`.

---


## 2. Marco `messejana` — Lagoa de Messejana, Estátua "Banho de Iracema" e Igreja Matriz

### 2.1 Diagnóstico ANTES (`renders/messejana/glb-*.png` e captura do usuário)
- **CRÍTICO — Escultura "Banho de Iracema" irreconhecível ("boneco-palito"):** a obra monumental de 12 m de Alexandre Rodrigues (2004) era construída com cápsulas cilíndricas e esferas verdes primitivas segurando uma bola maciça sobre um dodecaedro cinza cru, perdendo completamente a anatomia feminina, a cuia côncava e a rocha natural.
- **ALTO — Cores da Igreja Matriz e Praça destoantes da referência fotográfica (`ref-5.jpg`):** a fachada estava pintada em azul forte com telhado cinza e piso liso com apenas um losango, em vez das paredes caiadas branco-creme com pilastras/cornijas em ocre-pêssego colonial, telhado cerâmico e praça em xadrez de losangos de pedra portuguesa com carnaúbas de caule caiado de branco na base.
- **MÉDIO — Guarda-corpo do calçadão simplificado:** faltavam os painéis geométricos em X/losangos amarelo-ocre e os chapéus de concreto sobre os pilares de tijolinho (`ref-1.jpg`, `ref-2.jpg`).

### 2.2 Reconstrução e Melhorias DEPOIS (`renders/messejana/tsx-*.png`)
- **Escultura Orgânica "Banho de Iracema" (Blender 4.3.2 — `blender/messejana.py` → `src/marcos/pecas/messejana.glb`):**
  - **Rocha granítica estratificada orgânica** (`Iracema_Rocha_Granito`, `#94817a`) emergindo livre dentro da lagoa com **anel de espuma branca d'água** (`Iracema_Espuma_Banho`) ao pé da pedra.
  - **Anatomia feminina indígena contínua e suave** (`Iracema_Corpo_Bronze`, malha tubular Catmull-Rom suavizada + elipsoides integrados): Iracema sentada graciosamente voltada para o calçadão leste (`+x`), pernas dobradas juntas para o sul (`+z`), mão direita apoiada sobre a coxa/joelho, braço esquerdo erguido sustentando a **cuia côncava oca inclinada** (`Iracema_Cuia_Concava`), longos cabelos esculpidos caindo pelos ombros e costas (`Iracema_Cabelo_Longo`) e traje/flor lateral em relevo (`Iracema_Traje_Flor_Bronze`), em bronze com pátina verde-acobreada calibrada para iluminação direcional sem EnvMap.
- **Guarda-corpo, Píer, Igreja Matriz e Praça (`src/marcos/Messejana.tsx`):**
  - Guarda-corpo do calçadão reconstruído fielmente com pilares de tijolinho + chapéu de concreto, corrimão terracota e painéis geométricos amarelo-ocre.
  - Igreja Matriz de N. Sra. da Conceição repintada e refinada conforme `ref-5.jpg` (branco-creme `#f4f1ea`, pilastras e cornijas ocre-pêssego `#dfb288`, telhado cerâmico `#9e5437`, torre com relógio, tambor octogonal, flecha e cruz), praça com textura procedural em xadrez de losangos de pedra portuguesa, cruzeiro e carnaúbas com base do tronco caiada de branco, mantendo a linha de visada limpa para a estátua de Iracema.

### 2.3 Tabela de Notas (0–10) — `messejana`

| Critério | Antes | Depois | Evolução Principal |
| :--- | :---: | :---: | :--- |
| **Geometria** | 6,0 | **9,5** | Escultura orgânica suave em Blender + rocha natural + gradil real + Matriz refinada |
| **Topologia** | 7,0 | **9,4** | Malha orgânica limpa sem triângulos degenerados, normais suaves/planas corretas |
| **Proporções** | 6,5 | **9,5** | Pose fiel de Iracema (`ref-1..4`), escala legível de longe e de perto na lagoa |
| **Detalhamento** | 6,5 | **9,5** | Cuia oca inclinada, cabelos, traje, espuma d'água, losangos do gradil e da praça |
| **Materiais** | 6,5 | **9,4** | Bronze patinado, granito rosado, ocre/creme da Matriz, telha cerâmica e água |
| **Texturas** | 6,0 | **9,2** | Xadrez de pedra portuguesa da praça, relógio da torre e gramado manchado |
| **Shading** | 7,0 | **9,5** | Smooth shading orgânico na escultura e rocha; quinas chanfradas na igreja |
| **Realismo** | 5,5 | **9,6** | Fim do "boneco-palito"; fidelidade fotográfica à estátua e à Matriz de Messejana |
| **Otimização** | 8,0 | **9,4** | `274 KB` final meshopt (`35.766` tris, `84` malhas, `26` materiais, `InstancedMesh`) |
| **Apresentação** | 7,0 | **9,6** | Recorte limpo da estátua sobre a lagoa azul e enquadramento harmônico em 360° |

### 2.4 Métricas Finais Validadas (`npm run checar -- --ids messejana`)
- **Arquivo final:** `saida/lagoa-e-centro-de-messejana.glb` → **`OK`** (0 erros, 0 avisos)
- **Tamanho:** `274 KB` (antes `159 KB`; limite `600 KB`)
- **Triângulos:** `35.766`
- **Malhas:** `84` (`semNome: 0`)
- **Materiais:** `26` (limite `40`, `matSemNome: 0`)
- **Raio máximo:** `34,0 m`
- **Altura máxima:** `15,9 m` (com pedestal de `0,5 m`; `altura` recomendada da etiqueta em `historias.js` / `index.ts`: **`16`** ou **`17`**).
