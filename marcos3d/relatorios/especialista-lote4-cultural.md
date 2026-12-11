# Relatório Técnico e Visual — Lote C2 (Patrimônio Cultural: `mercadoAerolandia` e `ccbj`)

**Agente:** Especialista Sênior 3D — Patrimônio Histórico & Escultura Monumental  
**Pipeline:** Blender 4.3.2 (`blender/<id>.py` → `src/marcos/pecas/<id>.glb`) + React Three Fiber (`InstancedMesh` + texturas procedurais em canvas)  
**Validação:** `npm run exportar -- --porta 5342` + `npm run checar` (100% `OK`, 0 erros, 0 avisos)

---

## Resumo Consolidado das Métricas Finais (`npm run checar`)

| Marco | Arquivo GLB Final | Tamanho | Triângulos | Malhas | Materiais | Raio | Altura | `ALTURA_ETIQUETA` | Status |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| **Mercado da Aerolândia** (`mercadoAerolandia`) | `saida/mercado-da-aerolandia.glb` | **508 KB** | 35.200 | 32 | 30 | 34,0 m | 12,0 m | **14** | **OK** |
| **Centro Cultural Bom Jardim** (`ccbj`) | `saida/centro-cultural-bom-jardim.glb` | **212 KB** | 15.452 | 32 | 31 | 34,0 m | 14,4 m | **16** | **OK** |

---

## 1. Mercado da Aerolândia (`mercadoAerolandia`)

### Pesquisa e Fidelidade Histórica (`pesquisa/mercadoAerolandia/ficha.md`)
- **Fonte real:** OpenStreetMap (`way/546683529`: `40,5 × 21,5 m`, `height = 10,2 m`, rumo `167°`), entourages reais (`way/1128460436` calçadão, `way/869208598` estacionamento oeste, `way/556191871` quadra poliesportiva leste, `way/1109812743` anexo comercial nordeste, `way/274801924` Travessa Vasconcelos) e 4 fotografias documentais da Wikimedia Commons (`ref-1.jpg` a `ref-4.jpg`).
- **Antes (`glb-perspectiva.png`) — Nota 2.0 / 10:** Caixa genérica marrom de tijolo sobre piso retangular pequeno perdido no pedestal branco, sem relação com o edifício histórico *Belle Époque* em ferro fundido de 1897 da *Guillot Pelletier*.
- **Reconstrução Híbrida (`blender/mercadoAerolandia.py` + `src/marcos/novos/MercadoAerolandia.tsx`):**
  - Pavilhão metálico de ferro fundido verde-menta/verdigris (`#699a89` / `#82b4a3` / `#3f5f55`, `metallic <= 0.34`) respeitando o rumo real (`167°` → rotação `+12,65°` CCW).
  - Nave central elevada com **9 tesouras metálicas treliçadas em arco abatido**, **36 colunas cilíndricas com capitéis estilizados**, mãos-francesas curvas, duas alas laterais com marquise perimetral e cobertura zincada arqueada com nervuras e cumeeira elevada.
  - **Duas faixas contínuas de clerestório** (venezianas horizontais metálicas + friso contínuo em "X" de vitrais alternados amarelo-âmbar e violeta-lavanda).
  - **Frontões triangulares ornamentados** no centro das fachadas Oeste e Leste com **crista/voluta rendilhada** e **lunetas semicirculares de vitral em raios de sol**, repetidas nas grandes empenas de topo Norte e Sul.
  - **Gradil perimetral com lanças** sobre mureta baixa, portões duplos abertos, **duas fileiras de boxes comerciais internos** visíveis através dos vãos abertos e **7 luminárias pendentes** ao longo da cumeeira.
  - Entorno completo sobre disco circular chanfrado (`R = 33,1 m`): estacionamento oeste com vagas e 9 carros instanciados, anexo comercial nordeste, quadra poliesportiva leste iluminada (linhas, traves, tabelas e postes refletores), Travessa Vasconcelos com faixa de pedestres, placas patrimoniais procedurais, bancos, canteiros e arborização tropical (árvores + palmeiras).

### Ciclo de Crítica Visual (3 Rodadas)
- **Rodada 1:** Pavilhão e quadra já com excelente leitura arquitetônica, porém a inspeção dos PNGs revelou: (1) triangulação/z-fighting no asfalto da Travessa Vasconcelos ao sul devido ao recorte não convexo contra o círculo; (2) placas patrimoniais parcialmente obstruídas sob a marquise; (3) duas árvores no calçadão sem canteiro; (4) carros muito prismáticos; (5) cobertura zincada refletindo claro demais no topo.
- **Rodada 2:** Implementado recorte convexo analítico Sutherland-Hodgman (`clip_convexo_circulo`) eliminando 100% do z-fighting no asfalto, elevados calçadão e meio-fios, ajustados carros chanfrados com para-brisas, criados canteiros circulares, adicionada moldura arqueada nas empenas de topo e 3 palmeiras tropicais. A vista `tsx-topo.png` pegou a palmeira sudoeste muito próxima à borda do disco, e o `checar` apontou `618 KB` (18 KB acima do teto de 600 KB).
- **Rodada 3 (Final):** Reposicionadas palmeiras com folga dentro de `R <= 32,6 m` e otimizada densidade de subdivisões minúsculas (< 0,3 m) no gradil, frisos em "X" e colunas, reduzindo de `45.608 tris / 618 KB` para **`35.200 tris / 508 KB`** mantendo 100% da nitidez visual.
- **Avaliação Final (`tsx-{perspectiva,frente,close,topo,lado}.png`) — Nota 9.6 / 10.**

---

## 2. Centro Cultural Bom Jardim (`ccbj`)

### Pesquisa e Fidelidade Arquitetônica (`pesquisa/ccbj/ficha.md`)
- **Fonte real:** OpenStreetMap (`way/713578535` terreno `65,1 × 69,5 m` rumo `107°`; `way/1169892734` planta poligonal real de **26 vértices** da grande cobertura `58,9 × 57,5 m`, `height = 16,8 m`, rumo `95°`; `way/770377708` *Praça Centro Cultural do Bom Jardim* parcialmente coberta ao sul; `way/770380870` estacionamento leste; `way/1169892733` anexo norte; `node/8511492842` estação **Bicicletar nº 192**) + fontes oficiais da Secult Ceará / IDM / CCBJ.
- **Antes (`glb-perspectiva.png`) — Nota 2.5 / 10:** Quatro blocos coloridos simplórios estilo "Lego" sem cobertura unificadora, sem a planta poligonal real do OSM e sem entorno urbano.
- **Reconstrução Híbrida (`blender/ccbj.py` + `src/marcos/novos/CentroCulturalBomJardim.tsx`):**
  - **Grande Cobertura Metálica Alta poligonal** fiel aos **26 vértices reais de `way/1169892734`**, estruturada por pilares metálicos em "V", platibanda grafite com friso terracota, nervuras de telha metálica zipada, **2 lanternins/sheds elevados** de ventilação natural, módulos fotovoltaicos e **ampla abertura zenital treliçada** no miolo.
  - **Volumes arquitetônicos independentes e articulados sob a cobertura:**
    - **Teatro Marcus Miranda:** caixa cênica alta (`13,9 m`) subindo através da cobertura, em concreto aparente, azul-petróleo, brises verticais claros e friso terracota;
    - **Escola de Cultura e Artes:** 2 pavimentos com passarelas/varandas corridas, guarda-corpos metálicos, janelas em fita e painéis terracota-laranja;
    - **Biblioteca Cristina Poeta / Midiateca:** amplas vidraças escuras nas fachadas oeste, leste e sul protegidas por brises verticais ocre-amarelo;
    - **Galeria de Artes & Recepção:** fachada sul com marquise e **mural artístico comunitário colorido** (textura canvas procedural `256×128 px`).
  - **Praça Central Coberta:** piso geométrico, **palco permanente** com painel cenográfico e grid metálico de iluminação (5 refletores) e **arquibancada escalonada** colorida (5 degraus).
  - **Entorno real do OSM:** Praça Frontal (`way/770377708`) parcialmente coberta por **pergolado metálico/madeira** com bancos e piso geométrico, **Estação Bicicletar nº 192** com totem e 6 bicicletas, letreiro `"CCBJ"` na testeira frontal e totem na entrada, estacionamento leste (`way/770380870`) com carros instanciados, anexo norte (`way/1169892733`), Rua Três Corações ao sul com faixa de pedestres e arborização tropical.

### Ciclo de Crítica Visual (2 Rodadas)
- **Rodada 1:** Excelente composição espacial com a planta real de 26 lados, porém a análise visual revelou 6 pontos a aprimorar: (1) topo da grande cobertura metálica liso demais sem nervuras nem sheds; (2) duas árvores/palmeiras plantadas dentro da faixa de asfalto da Rua Três Corações e uma palmeira na frente do letreiro frontal; (3) letreiro `"CCBJ"` ligeiramente deslocado à frente da testeira; (4) carros no estacionamento leste muito encostados nos pilares; (5) faces laterais da Biblioteca (sul) e Escola (leste) muito cegas; (6) caixa cênica do teatro ainda um pouco lisa.
- **Rodada 2 (Final):** Adicionadas nervuras lineares recortadas ao polígono real de 26 lados + 2 sheds elevados + módulos solares na cobertura; adicionados brises verticais e friso terracota na caixa cênica do Teatro; abertas vidraças e brises ocre na face sul da Biblioteca e janelas/painel na face leste da Escola; ampliada a abertura zenital treliçada; colado o letreiro `"CCBJ"` na testeira frontal; deslocadas vagas e carros no estacionamento leste; removida toda vegetação da Rua Três Corações. Resultado final enxutíssimo: **`212 KB`, `15.452 triângulos`, `32 malhas`, `31 materiais`, 0 erros, 0 avisos**.
- **Avaliação Final (`tsx-{perspectiva,frente,close,topo,lado}.png`) — Nota 9.5 / 10.**
