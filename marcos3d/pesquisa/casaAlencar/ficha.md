# Ficha de Pesquisa — Casa de José de Alencar (`casaAlencar`)

## 1. Identificação e Contexto Histórico
- **Nome oficial:** Casa de José de Alencar (antigo **Sítio Alagadiço Novo**)
- **Endereço:** Av. Washington Soares, 6055 — Bairro José de Alencar, Fortaleza/CE (`CEP 60830-005`)
- **Gestão:** Universidade Federal do Ceará (UFC) — equipamento cultural adquirido em 1965
- **Tombamento:** IPHAN (1964 — Conjunto Arquitetônico e Paisagístico da Casa Natal de José de Alencar e Ruínas do Primeiro Engenho a Vapor do Ceará)
- **Coordenadas centrais do sítio (OSM `way/183988544`):** `-3.8124, -38.4774` (`371,7 × 284,8 m`, `rumo = 129°`)

## 2. Edificações e Medidas Reais (OpenStreetMap)
1. **Casinha Natal de José de Alencar (1826) — `way/414829909`**
   - **Data histórica:** `1826` (nascimento do escritor José Martiniano de Alencar em 1º de maio de 1829).
   - **Planta real OSM:** `10,3 × 11,3 m` totais, composta por:
     - **Corpo principal colonial:** `~8,9 × 9,3 m`, planta quase quadrada, `1` pavimento (`height = 3,2 m` nas paredes até o beiral).
     - **Anexo / puxadinho nordeste:** `~2,8 × 4,2 m` adossado à metade posterior da parede leste.
   - **Orientação (rumo):** `6°` (fachada principal voltada para o Sul/Sul-Sudeste; porta lateral e puxadinho voltados para o Leste).
   - **Arquitetura real (verificada em `ref-wiki-Casa_de_José_de_Alencar.jpg`):**
     - Casa rural cearense singela de pedra/tijolo e cal, **sem alpendre frontal nem colunas na frente**, sem platibanda.
     - **Fachada principal (Sul):** paredes brancas lisas e espessas (`~0,45–0,50 m`), com **uma porta central retangular** de madeira escura recuada em vão profundo e **duas janelas retangulares quase quadradas** simétricas (folhas de madeira escura, vergas alinhadas à altura da verga da porta central, sem molduras salientes).
     - **Fachada lateral (Leste):** **porta estreita e alta** recuada na metade frontal da parede branca.
     - **Puxadinho / anexo traseiro-leste (Nordeste):** paredes brancas mais baixas com **dois vãos retangulares abertos** sobre meia-parede separados por pilar de alvenaria, coberto por **telhado cerâmico de meia-água** caindo para leste.
     - **Cobertura principal:** **telhado colonial de quatro águas** com cumeeira curta, telhas cerâmicas curvas tipo **capa-e-canal** em tons mesclados de terracota queimada, espigões marcados em telha-capa e **beiral saliente ondulado (beiral de bica)** lançando sombra direta sobre as paredes caiadas.
     - **Calçada perimetral:** faixa baixa de **tijoleira cerâmica avermelhada** contornando o pé das paredes da casa e do anexo.

2. **Ruínas do Primeiro Engenho a Vapor do Estado do Ceará — `way/414830427`**
   - **Planta real OSM:** `34,3 × 19,7 m`, `rumo = 7°`, situado a leste/nordeste da Casinha Natal.
   - **Caracterização:** ruínas arqueológicas de meados do séc. XIX em **alvenaria de tijolo maciço cerâmico aparente** sobre embasamento de pedra argamassada, com trechos de paredes escalonadas, arcadas plenas de tijolo, pilares e fuste remanescente da chaminé/fornalha histórica.

3. **Pavilhão Neocolonial Avarandado (Pinacoteca Floriano Teixeira / Museu Artur Ramos - UFC) — `way/1161503531`**
   - **Planta real OSM:** `39,6 × 23,3 m`, `rumo = 129°` (projeto do arq. José Liberal de Castro, década de 1960).
   - **Caracterização:** pavilhão térreo horizontal de linhas coloniais modernas, paredes caiadas de branco, cobertura cerâmica de quatro águas e alpendre perimetral com pilares quadrados brancos.

## 3. Paleta de Cores e Materiais (Extraída das Referências)
- **Paredes caiadas de branco:** `#f3f0e8` (`roughness 0.88`), rodapé com pátina sutil de cal e umidade `#ded7ca` (`roughness 0.92`).
- **Telhas coloniais capa-e-canal (mescladas):**
  - Terracota clara ensolarada: `#d78357` (`roughness 0.78`)
  - Terracota média: `#be663d` (`roughness 0.82`)
  - Terracota queimada / espigões: `#9c4b2b` (`roughness 0.85`)
- **Esquadrias de madeira colonial (portas e postigos):** jacarandá/cedro escuro `#3a261b` (`roughness 0.72`) e interior sombreado `#1c1512`.
- **Calçada e caminhos de tijoleira colonial:** `#a6593f` / `#8f4932` (`roughness 0.88`).
- **Ruínas do Engenho (tijolo maciço antigo e pedra):** tijolo `#98462e` / `#7d3824` (`roughness 0.90`), embasamento de pedra `#7a7167` (`roughness 0.93`).
- **Terreno do Sítio Alagadiço Novo:** gramado campestre `#678e46` com clareiras de terra batida areia-rosada `#c9b196` e troncos grossos de mangueiras seculares `#41352b` com copas densas `#274e1f`, `#356329` e `#487934`.

## 4. Adaptação para a Miniatura (`raio <= 33,4 m`)
- Base circular campestre harmônica (`raio = 32,8 m`) assentada sobre o pedestal oficial.
- **Casinha Natal de 1826** posicionada como protagonista central em escala generosa (`~1,55×`), com orientação fiel (`rumo = 6°`, fachada principal sul voltada para `+z`), telhado 3D com fiadas reais de telhas capa-e-canal, espigões, beiral ondulado, vãos profundos e puxadinho nordeste.
- **Ruínas do 1º Engenho a Vapor** a leste-nordeste (`+x, -z`) e **Pavilhão Neocolonial UFC** a oeste-noroeste (`-x, -z`), interligados por caminhos de tijoleira e emoldurados por mangueiras seculares frondosas (posicionadas nos quadrantes traseiros e laterais para manter a fachada da Casinha 100% visível) e carnaúbas.

## 5. Fontes
- OpenStreetMap: `way/183988544` (Sítio), `way/414829909` (Casinha Natal, 1826), `way/414830427` (1º Engenho a Vapor), `way/1161503531` (Pavilhão UFC).
- Wikimedia Commons / Wikipédia: `File:Casa_José_de_Alencar_(by_Tom_Junior).jpg` (`pesquisa/casaAlencar/ref-wiki-Casa_de_José_de_Alencar.jpg`), `https://pt.wikipedia.org/wiki/Casa_de_Jos%C3%A9_de_Alencar`.
- UFC — Casa de José de Alencar: `https://casajosedealencar.ufc.br/`.
