# Ficha Arquitetônica e Urbana — Centro Administrativo Governador Virgílio Távora (`cambeba`)

## 1. Identificação e Contexto Histórico
- **Nome oficial:** Centro Administrativo Governador Virgílio Távora (Centro Administrativo do Cambeba).
- **Localização:** Bairro Cambeba, Fortaleza — Ceará (`-3.8122, -38.4875`).
- **Período de implantação:** Projetado e construído entre 1979 e 1982 (governo Virgílio Távora) no antigo Sítio São José do Cambeba, com expansões ao longo dos anos 1980 (como o Palácio da Justiça, inaugurado em 1986 e modernizado em 2025) e décadas seguintes (MPCE, anexos do Judiciário).
- **Partido urbanístico e arquitetônico:** Inspirado no urbanismo moderno brasileiro de campus-parque, concentra secretarias estaduais e sedes dos poderes em edifícios horizontais modernistas/brutalistas de concreto aparente, inseridos em meio à mata preservada da **ARIE do Cambeba** (Área de Relevante Interesse Ecológico, criada pelo Decreto Estadual nº 32.843/2018, ~11 ha de Mata de Tabuleiro Litorâneo e mata ciliar do **Riacho da Levada**).
- **Autoria (plano e projetos de referência):** Participação de escritórios de referência da arquitetura moderna cearense (Nasser Hissa, Reginaldo Rangel, Luiz Fiúza e equipes técnicas do Estado).

## 2. Implantação Real e Levantamento OpenStreetMap (`pesquisa/cambeba/osm.xml`)
Origem OSM adotada: `lat = -3.8122`, `lon = -38.4875` (`+X` = Leste, `+Y` = Norte em metros reais).

| Elemento / Edifício | ID OSM | Centro Real `(X, Y)` m | Dimensões Reais (m) | Rumo | Altura / Pavimentos OSM | Caracterização Arquitetônica |
|---|---|---|---|---|---|---|
| **Lote Centro Administrativo** | `way/256668617` | `(45.5, 53.6)` | `868 × 603` | `104°` | — | Campus institucional envolto pela ARIE do Cambeba (`rel/18156329`) |
| **Palácio da Justiça (TJCE)** | `way/1230696970` | `(125.2, 30.2)` | `125.2 × 55.4` | `67°` | `19,4 m` / 6 pav. | Brutalista horizontal em concreto aparente claro, pilotis, grande átrio central, esplanada e espelho d'água voltados para a Praça da Justiça |
| **SEPLAG / Cidades / IPECE / CGE** | `way/349220651` + `parts` (`1106709843..1106709855`) | `(85.7, 101.3)` | `152.1 × 53.9` | `67°` | `8,7–16,7 m` / 3 a 6 pav. | Conjunto escalonado em "Z" formado por 4 blocos articulados (3, 4, 6 e 4 pav.) ligados por 3 núcleos/passarelas de circulação vertical |
| **SEDUC** | `rel/14735281` | `(-257.2, -48.9)` | `103 × 50` | `67°` | `24,0 m` / 8 pav. | Edifício mais alto do campus; pilotis, lajes salientes em concreto aparente, brises verticais marrons/terracota e 2 pátios internos de iluminação |
| **SEMACE** | `rel/16816071` | `(-152.9, 272.6)` | `79 × 38` | `67°` | `20,7 m` / 7 pav. | Modernista horizontal em concreto aparente, pilotis, brises verticais e pátio central |
| **Seinfra / SRH** | `rel/16815904` | `(-230.5, 79.5)` | `82 × 36` | `67°` | `18,1 m` / 6 pav. | Lajes horizontais em concreto aparente, pilotis, brises verticais e 2 pátios internos |
| **Ministério Público (MPCE)** | `way/1230698988` | `(-75.4, 220.4)` | `90.1 × 75.1` | `67°` | `9,4 m` / 3 pav. | Volume amplo horizontal branco-creme com janelas em fita azul-escuras, marquise de acesso e estacionamento sombreado |
| **Centro de Convivência do Servidor** | `way/505327108` | `(-122.6, 45.5)` | `63.6 × 39.6` | `149°` | `5,7 m` / 2 pav. | Pavilhão horizontal térreo/superior com colunata aberta e amplo beiral no coração do campus |
| **Corregedoria Geral da Justiça** | `way/1230696978` | `(171.8, -64.8)` | `42.2 × 25.0` | `67°` | `12,0 m` / 4 pav. | Anexo institucional ao sul da Praça da Justiça (`way/1230696988`) |
| **CDI Poder Judiciário** | `rel/14727887` / `way/523138313` | `(227.4, -26.4)` | `69.1 × 30.6` | `157°` | `10,8 m` / 4 pav. | Bloco institucional complementar a leste do TJCE |
| **Rotatória Monumental (Escultura)** | `way/1230677744` + `220843386` | `(-285.7, 400.7)` | `Ø ~55 m` | — | Escultura alta (`ref-1.jpg`) | Rotatória de entrada na Av. Ministro José Américo com a icônica torre escultural metálica prateada em zigue-zague de losangos vazados |
| **Sistema Viário e Hidrografia** | `way/514508534`, `243510410`, `514508532`, `243510421`, `242897798`, `781397010`, `505838212` | Eixo NW–SE e N–S | — | — | — | Av. Ministro José Américo ao norte, Rua Gen. Afonso Albuquerque Lima em curva dupla + ramais, e Riacho da Levada com lagoa/brejo sul |

## 3. Escala, Enquadramento e Proporções da Miniatura
- **Centro cartográfico adotado:** `X0 = -48,0 m`, `Y0 = +110,0 m` (em relação à origem OSM `[-3.8122, -38.4875]`).
- **Escala horizontal de implantação (`K`):** `K = 0,074` (`1 m` real = `0,074 m` na miniatura; todo o conjunto da rotatória noroeste até o CDI/Praça da Justiça a sudeste cabe com folga dentro do disco circular de raio `33,10 m`).
- **Escala das plantas dos edifícios:** fidelidade cartográfica `1:1` sobre `K = 0,074` (com ajuste fino `1,06×` nos menores para manter pilotis e brises legíveis sem invadir vias nem vizinhos).
- **Exagero vertical:** `~2,1×` em relação à escala horizontal (`K_V ≈ 0,195–0,21` conforme tipologia):
  - SEDUC (8 pav.): `5,05 m`
  - SEMACE (7 pav.): `4,50 m`
  - TJCE / Palácio da Justiça (6 pav. + embasamento): `4,55 m`
  - Seinfra/SRH (6 pav.): `4,00 m`
  - SEPLAG (3 a 6 pav. escalonados): `2,30 m` a `3,95 m`
  - Corregedoria / CDI (4 pav.): `2,85 m` / `2,65 m`
  - MPCE (3 pav.): `2,55 m`
  - Centro de Convivência (2 pav.): `1,75 m`
  - **Escultura Monumental da Rotatória:** topo em `~8,50 m` (destaque vertical fiel à silhueta sobre a mata em `ref-1.jpg`).

## 4. Paleta de Materiais Modernista Cearense (Calibrada sem EnvMap)
- **Concreto aparente claro (lajes, pilotis, platibandas):** `#d0cbc1` / `#beb8ad` (`roughness: 0.84`).
- **Brises-soleil verticais (terracota/bronze-marrom):** `#7a4c36` (`roughness: 0.72`, `metallic: 0.08`).
- **Brises de concreto claro (TJCE / anexos):** `#ddd8ce` (`roughness: 0.80`).
- **Alvenaria clara contemporânea (MPCE):** `#e8e5de` (`roughness: 0.82`).
- **Pele de vidro recuada:** `#253e50` (`roughness: 0.20`, `metallic: 0.18`).
- **Escultura metálica prateada da rotatória:** `#dce1e6` (`roughness: 0.30`, `metallic: 0.38`).
- **Esplanadas e Praça da Justiça (Pedra Cariri / concreto):** `#e4dbc8` e `#c2beb5`.
- **Asfalto e meio-fio:** `#464a50` e `#dbd7ce`.
- **Sombreamento de estacionamentos (carports reais):** estrutura metálica `#5f666e` + telas azul-ardósia `#365e8d`.
- **Vegetação ARIE do Cambeba:** 5 tons de verde tropical (`#2b5826`, `#386b2e`, `#477c38`, `#244c22`, `#588c42`) + palmeiras/carnaúbas (`#4d7c32`, `#3f6d29`, `#5c8c3d`).
- **Água (`fab.agua()`):** Riacho da Levada/lagoa sul, espelho d'água do TJCE e espelho d'água da rotatória.

## 5. Fontes Consultadas
- OpenStreetMap / PMF-SEFIN (dados georreferenciados em `pesquisa/cambeba/osm.xml`, `osm-resumo.json`, `osm-log.txt`).
- Wikimedia Commons (`pesquisa/cambeba/ref-1.jpg` — `File:Cambeba_04.jpg`, `ref-2.jpg` — `File:Cambeba_01.jpg`, `ref-3.jpg` — `File:Cambeba.jpg`).
- Governo do Estado do Ceará / SEMA (Decreto nº 32.843/2018 — ARIE do Cambeba e Riacho da Levada).
- Tribunal de Justiça do Estado do Ceará (TJCE) — histórico arquitetônico do Palácio da Justiça (1986 / modernização 2025).
- Docomomo Brasil / UFC — arquitetura moderna institucional cearense no Centro Administrativo Governador Virgílio Távora.
