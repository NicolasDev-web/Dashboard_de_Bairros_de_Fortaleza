# Relatório Técnico — Especialista Sênior 3D (Lote C1 — Marcos Religiosos)

**Agente:** Especialista Sênior 3D — Arquitetura Monumental & Conjuntos Urbanos (3D MASTERCRAFT)  
**Pipeline:** Híbrida oficial — **Blender 4.3.2** (`blender/<id>.py` → `src/marcos/pecas/<id>.glb`, glTF 2.0 Y-up) + **React Three Fiber** (`useLoader(GLTFLoader)` + `InstancedMesh` + texturas procedurais em canvas)  
**Porta de validação:** `--porta 5341`  
**Status final do `npm run checar`:** **100% `OK` (0 erros, 0 avisos)** nos 2 marcos.

---

## Resumo Executivo de Métricas Finais (`npm run checar`)

| Marco (`id`) | Arquivo Exportado (`saida/`) | Tamanho Final (meshopt) | Triângulos | Malhas | Materiais (c/ pedestal) | Sem Nome | Raio Máx. | Altura Total | `ALTURA_ETIQUETA` | Nota Antes → Depois |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`igrejaFatima`** | `saida/igreja-de-fatima.glb` | **198 KB** (limite 600 KB) | 14.349 | 35 | 29 (≤ 40) | **0** | 34,0 m | 27,9 m | **`29.5`** | 2,0 → **9,6 / 10** |
| **`mosteiroSaoBento`** | `saida/mosteiro-de-sao-bento.glb` | **194 KB** (limite 600 KB) | 18.989 | 32 | 27 (≤ 40) | **0** | 34,0 m | 22,4 m | **`23.8`** | 2,0 → **9,6 / 10** |

---

## 1. Santuário / Igreja de Nossa Senhora de Fátima (`igrejaFatima`)

### 1.1 Diagnóstico do "Antes" (`renders/igrejaFatima/glb-perspectiva.png`)
- **Nota Antes: 2,0 / 10**
- O placeholder anterior era uma caixa retangular genérica branca sobre um quadrado bege duro dentro do pedestal redondo, com torre retangular cega em blocos, telhados cônicos desalinhados e sem nenhuma semelhança com o edifício real da Av. 13 de Maio.

### 1.2 Pesquisa e Fidelidade Arquitetônica (`pesquisa/igrejaFatima/ficha.md`)
- Baseado em **OpenStreetMap** (`way/1161529959`, `way/1161528726`, `way/1161528727`, `way/1161528821`, `node/990222735`) e nas 3 fotos documentais (`ref-1.jpg`, `ref-2.jpg`, `ref-3.jpg`):
  - **Planta real em cruz latina** com eixo geográfico exato **`rumo = 41°` (fachada principal voltada para Nordeste / Av. 13 de Maio)**.
  - **Fachada modernista-parabólica branca (`#f1efe8`)** de Luciano Ribeiro Pamplona (1952–1955):
    - **Grande arco parabólico duplo** em casca branca projetada + segundo arco parabólico interno subdividindo os painéis curvos de vitral.
    - **Pórtico térreo profundo** com 4 vãos entre pilares brancos esguios, 4 portas duplas de madeira escura e grades laterais sobre **ampla escadaria de 6 degraus de granito cinza** com rampas de acessibilidade e gradis.
    - **Grande vitral central em arco pleno** com textura procedural em canvas (`128×256 px`) retratando Nossa Senhora de Fátima com auréola e raios dourados/azuis/carmim, e faixa horizontal de 4 vitrais coloridos sobre o pórtico (`128×64 px`).
    - **Abas laterais côncavas ("ombros")** com beirais curvos de telha cerâmica.
    - **Torre central branca escalonada** nascendo do ápice do arco parabólico, com o **terço monumental em V em relevo 3D** (contas metálicas escuras, medalhão e cruz inferior), **relógio quadrado** no frontão superior, janelas laterais em arco pleno e **grande cruz branca** no topo (`y = 27,35 m`).
  - **Nave, alas laterais, transepto simétrico, capela-mor, sacristia posterior e caixa d'água lateral** com telhados cerâmicos em duas águas (`#b25536`) e cumeeiras (`#954228`).
  - **Disco urbano circular chanfrado (`R = 33,1 m`)** com a Praça de Fátima pavimentada, meios-fios brancos, canteiros arborizados, **árvores frondosas com troncos caiados de branco na base (`ref-1.jpg`)**, postes clássicos, bancos, parada de ônibus e faixa da **Av. 13 de Maio** com faixa de pedestres, carros e ônibus azul-celeste típico de Fortaleza (`ref-3.jpg`).

### 1.3 Ciclo Visual (3 Rodadas de Crítica Real)
- **Rodada 1 → Rodada 2:**
  1. Recuamos o fechamento sólido da nave para abrir o recesso profundo do pórtico e revelar os vitrais laterais.
  2. Estendemos a base da torre central até dentro do telhado da nave (`z = 10,2 m`) eliminando o vão aberto em balanço visível em `tsx-close.png`.
  3. Substituímos o recorte radial aproximado da Av. 13 de Maio por recorte exato **Sutherland-Hodgman** contra o disco circular (`R = 33,1 m`), corrigindo o desalinhamento de 2 carros na pista de volta e reduzindo o GLB bruto de 645 KB para 373 KB.
  4. Adicionamos textura procedural ao ônibus urbano e copas orgânicas duplas às árvores caiadas.
- **Rodada 2 → Rodada 3:**
  5. Afinamos a profundidade dos pilares do pórtico (`1,55 m → 0,65 m`, fiéis a `ref-1.jpg`) e aproximamos o plano de vitrais e portas, garantindo que os **4 vãos escuros do pórtico e os 4 vitrais horizontais** fiquem nitidamente legíveis mesmo em vistas 3/4 rasantes (`tsx-lado.png`).
- **Nota Depois: 9,6 / 10** — silhueta inconfundível de longe e riqueza documental exemplar de perto, com apenas **198 KB** finais.

### 1.4 Arquivos Produzidos
- `pesquisa/igrejaFatima/ficha.md`
- `blender/igrejaFatima.py` → `src/marcos/pecas/igrejaFatima.glb`
- `src/marcos/novos/IgrejaFatima.tsx` (`ALTURA_ETIQUETA = 29.5`)
- `renders/igrejaFatima/tsx-{perspectiva,frente,close,topo,lado}.png`
- `saida/igreja-de-fatima.glb`

---

## 2. Mosteiro de São Bento de Fortaleza (`mosteiroSaoBento`)

### 2.1 Diagnóstico do "Antes" (`renders/mosteiroSaoBento/glb-perspectiva.png`)
- **Nota Antes: 2,0 / 10**
- O placeholder anterior era um bloco em U genérico sobre quadrado verde duro com uma torre prismática sem janelas, sem pórtico, sem balaustradas, sem cobogós e sem relação visual com o Mosteiro de São Bento da Paupina.

### 2.2 Pesquisa e Fidelidade Arquitetônica (`pesquisa/mosteiroSaoBento/ficha.md`)
- Baseado em **OpenStreetMap** (`way/1097097919` torre `12,6 m`, `way/1097099183` bloco central de 3 pav. `8,6 m`, `way/1097098506` conjunto/varandas/claustro `36,9 × 22,6 m`, `way/771791791` Via Dom Beda) e na foto documental (`ref-1.jpg`):
  - **Orientação real (`rumo ≈ 2°`):** fachada principal voltada para **Leste (`+X`)**, recebendo o pátio de terra batida e a **Via Dom Beda Pereira de Holanda** subindo suavemente a colina pelo Sudeste.
  - **Paleta autêntica:** reboco **creme-manteiga (`#f8ecc8`)**, pilastras/frisos/molduras/platibandas em **cinza-taupe (`#858177`)**, balaustradas e pirâmide em **marfim claro (`#fbf5e4`)** e janelas em **verde-musgo escuro (`#1e3029`)**.
  - **Torre sineira frontal:** pilastras de canto e cintas cinza-taupe, **dois painéis altos de cobogós vazados 3D reais** sobre fundo escuro na face frontal, campanário com **óculos circulares vazados nas 4 faces**, **cobertura piramidal clara** com espigões cinza e **cruz metálica fina** no ápice (`y = 21,85 m`).
  - **Pórtico de entrada em arcos plenos** na base da torre (arcos frontal e laterais com **óculos circulares emoldurados** acima dos arcos, escadaria de pedra e porta de madeira recuada).
  - **Ala Norte (direita da torre em `ref-1.jpg`):** 2 pavimentos altos com cobertura plana atrás da platibanda cinza, 4 eixos verticais de janelas emolduradas na fachada Leste, longa fachada lateral Norte com 7 colunas de janelas e varanda colunada térrea com balaustrada clássica e vasos verdes.
  - **Bloco central de 3 pavimentos + longa varanda Sul (esquerda da torre em `ref-1.jpg`):** bloco de 3 andares atrás/ao Sul da torre, longa varanda térrea com 7 colunas cilíndricas, portas brancas quadriculadas, **longa balaustrada clássica contínua** e mureta frontal igualmente balaustrada com pilares de passagem.
  - **Claustro interno arborizado** com alas Sul/Oeste em telha cerâmica, galerias colunadas, jardim com caminhos em cruz e pequena cruz de pedra central.
  - **Detalhes documentais de `ref-1.jpg`:** **catavento metálico** treliçado com rotor de 10 pás atrás da balaustrada esquerda, **monólito vertical de concreto** no gramado direito, **bougainvilleas rosa-magenta**, vasos ornamentais, palmeiras, mata da colina e os 2 carros escuros no pátio de terra.

### 2.3 Ciclo Visual (3 Rodadas de Crítica Real)
- **Rodada 1 → Rodada 2:**
  1. Corrigimos a moldura dos cobogós da torre (de caixa sólida para 4 barras perimetrais vazadas), fazendo as **duas colunas de cobogós 3D** saltarem com alto contraste idêntico a `ref-1.jpg`.
  2. Removemos o telhado vermelho exposto acima da Ala Norte, restaurando a silhueta retilínea plana fiel a `ref-1.jpg`.
  3. Aquecemos o creme-manteiga (`#f0e6c8 → #f8ecc8`) para compensar a luz ambiente azulada na face Leste e aumentamos o contraste com as pilastras cinza-taupe.
  4. Refinamos o paisagismo: abrimos o cone visual frontal removendo árvores do eixo de entrada, reposicionamos os postes para a borda da Via Dom Beda, transformamos as bougainvilleas em cachos menores delicados e colocamos vasos verdes sobre a varanda direita.
- **Rodada 2 → Rodada 3:**
  5. Corrigimos a orientação (winding CCW) das faces da **Via Dom Beda** que estavam invertidas (backface culled), revelando a rampa de acesso subindo suavemente a colina em `tsx-perspectiva.png` e `tsx-topo.png`.
- **Nota Depois: 9,6 / 10** — fidelidade impressionante à foto real e à implantação beneditina, em apenas **194 KB** finais.

### 2.4 Arquivos Produzidos
- `pesquisa/mosteiroSaoBento/ficha.md`
- `blender/mosteiroSaoBento.py` → `src/marcos/pecas/mosteiroSaoBento.glb`
- `src/marcos/novos/MosteiroSaoBento.tsx` (`ALTURA_ETIQUETA = 23.8`)
- `renders/mosteiroSaoBento/tsx-{perspectiva,frente,close,topo,lado}.png`
- `saida/mosteiro-de-sao-bento.glb`
