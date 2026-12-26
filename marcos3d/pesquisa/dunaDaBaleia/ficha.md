# Duna da Baleia (Duna do Pôr do Sol), Sabiaguaba

Pesquisa de 25/12/2026. Para refazer: `preparar.py` (dados) → `blender/dunaDaBaleia.py` (relevo e pista) → `prova.py` (comparação).

## Dois nomes, dois lugares
| Nome | O que é | Onde |
|---|---|---|
| **Morro da Baleia** (OpenStreetMap, relação 7492985, edição de 07/01/2024) | o **campo de dunas inteiro**, 2,4 × 2,6 km de areia | centro da caixa em −3,79457, −38,42942 |
| **Duna da Baleia** (reportagens) ou **Duna do Pôr do Sol** | a **duna móvel que as pessoas sobem**, na ponta noroeste desse campo, à beira da CE-010 e quase em frente ao Complexo Gastronômico | crista em **−3,78464, −38,43896** |

A miniatura mostra a segunda. O recorte aparece marcado dentro da relação em `prova-mapa.png`.

## Origem do nome
- As comunidades da Sabiaguaba chamam de Duna da Baleia. "Duna do Pôr do Sol" veio com o turismo (O POVO, 26/03 e 09/04/2025).
- **Nenhuma fonte lida explica por que "Baleia".** A semelhança do perfil com uma baleia é só hipótese: não foi usada no modelo e não deve ir para o texto do site.

## Medidas
| O quê | Valor | Como se sabe |
|---|---|---|
| Traçado da CE-010, duas pistas | rumo ~50° em frente à duna, eixos a ~17 m um do outro | medido (OSM, 22/12/2026) |
| Limite da areia e da mata | manchas do modelo | medido (NDVI do Sentinel-2, ago–set/2026, pixel de 10 m) |
| Crista da duna | ~170 m de comprimento, rumo ~56°, a ~29 m da beira da pista | medido no Sentinel-2 de 2026; o modelo fica a 2,5 m (mediana) dela, 80% dos pontos até 4,7 m |
| Cota da CE-010 | 4,5 m | medido (Copernicus, mediana ao longo das pistas) |
| Corpo da duna atrás da crista | 24 a 40 m de altitude | medido no Copernicus, com a posição corrigida (abaixo) |
| Altura da crista sobre a pista | **~20 m, ± 4 m** | **estimativa**, por três contas que concordam (abaixo) |
| Altura máxima dentro do recorte | ~40 m, na borda sul-sudeste | medido no Copernicus; no modelo essa borda desce até o pedestal |

### Altura da frente: três contas
1. A faixa inclinada tem ~29 m de largura no satélite. A 33° (ângulo de repouso da areia), dá **19 m**.
2. Na foto de 25/12/2024, tirada do alto, os postes ocupam 53% da altura entre a base deles e o horizonte. Com postes de 10 a 14 m (suposição), a câmera estava **19 a 26 m** acima da pista.
3. O relevo do Copernicus, levado à posição de hoje, dá 24 m de altitude na crista, **19,5 m** sobre a pista.

Nenhuma reportagem nem o Plano de Manejo traz a altura desta duna.

## Relevo: o que foi feito com o dado
- **Usado:** Copernicus GLO-30 (radar TanDEM-X; o produto é de 2011 a 2015). É modelo de superfície: inclui as copas.
- **Comparado:** Terrarium z14. Mostra o mesmo corpo de 35 a 40 m, com a frente mais a leste e buracos de ruído (até −4 m). Não foi usado.
- **As duas fontes são velhas para uma duna móvel.** No Copernicus, onde hoje está a crista havia chão a ~4 m. O modelo leva o relevo da areia **110 m para o rumo 295°**. Base para isso:
  - uma segunda frente de areia, no meio da duna, andou ~60 m para oeste entre 2018 e 2026 no Sentinel-2 (~8 m por ano);
  - o Plano de Manejo (2010) fala em média de 12 m por ano nas dunas com face acima de 30 m, e mais de 35 m nas baixas.
- **A distância exata é suposição.** O ano da medida neste ponto não foi confirmado.
- A crista **não sai do relevo de 30 m**, que a borra: vem da beira da pista mais 33°, e foi conferida no satélite.
- Na mata foram descontados 4 m de copas (suposição). O lado do mangue foi aplainado.
- A segunda frente está na posição do satélite; o desnível de ~2,5 m é estimado pelo sombreado.

## Aparência
- **Face de avalanche:** voltada para noroeste, lisa e íngreme, desce até o acostamento e joga areia na pista (foto de 25/12/2024; O POVO, 2017 a 2025).
- **Lado do vento:** sobe suave do leste-sudeste, com ondulações.
- **Areia:** quartzosa, "amarelo-esbranquiçada" (Plano de Manejo). Tom tirado do Sentinel-2 e da foto.
- **Vegetação:** mata fechada ao sul, encosta com mata e moitas ao norte, moitas isoladas no alto (posições do NDVI). Espécies do plano: murici, guajeru, cajuí, cajueiro e salsa-de-praia. A oeste da pista, o mangue do Rio Cocó.
- **CE-010:** duas pistas de piso intertravado, canteiro de capim, postes no canteiro e carros parados dos dois lados (fotos de 25/12/2024).
- **Subida:** "tanto pelas laterais como pelo meio" (Diário do Nordeste); é íngreme (O POVO, 25/07/2023). Fica cheia no fim da tarde.

## Fora do modelo, de propósito
- Lagoas interdunares e mar: ficam a mais de 700 m, fora do recorte.
- Complexo Gastronômico: começa logo depois da borda norte.
- Placa e imagem religiosa no topo, palhas de contenção, carros e buggies na areia: citados nas reportagens, mas sem posição ou irregulares.

## Fontes
- OpenStreetMap via Overpass (base de 26/12/2026 UTC), © colaboradores, ODbL.
- Copernicus GLO-30: https://copernicus-dem-30m.s3.amazonaws.com/
- Terrarium: https://s3.amazonaws.com/elevation-tiles-prod/terrarium/
- Sentinel-2 L2A: https://sentinel-cogs.s3.us-west-2.amazonaws.com/ (cenas em `preparar.py`). Contém dados Copernicus Sentinel modificados de 2018, 2022 e 2026.
- Wikimedia Commons (só para olhar): `Por do sol na duna Sabiaguaba.jpg` e `Duna movel sabi.jpg` (25/12/2024), `O melhor lugar para se despedir do Sol.jpg` (10/09/2022).
- O POVO: https://mais.opovo.com.br/reportagens-especiais/dunas-sabiaguaba/2025/04/09/muito-mais-que-areia-identidades-e-lutas-da-sabiaguaba.html ; https://mais.opovo.com.br/reportagens-especiais/dunas-sabiaguaba/2025/03/26/quem-e-a-sabiaguaba-mae-das-aguas-e-dos-ventos-de-fortaleza.html ; https://mais.opovo.com.br/jornal/cidades/2023/07/25/ferias-duna-da-sabiaguaba-atrai-multidao-para-observar-por-do-sol.html ; https://www.opovo.com.br/noticias/fortaleza/2017/09/der-cobre-dunas-de-sabiaguaba-com-palhas-e-ameaca-ecossistema-da-regia.html
- Diário do Nordeste: https://diariodonordeste.verdesmares.com.br/verso/guia-das-sabiaguaba-por-do-sol-na-duna-passeio-no-mangue-e-restaurantes-em-meio-a-natureza-1.3226387
- Ceará Selvagem: https://cearaselvagem.com/sabiaguaba-fortaleza-ceara/
- Plano de Manejo do PNMDS e APA de Sabiaguaba (12/2010): https://urbanismoemeioambiente.fortaleza.ce.gov.br/images/urbanismo-e-meio-ambiente/planejamento/plano_de_manejo_da_sabiaguaba.pdf
