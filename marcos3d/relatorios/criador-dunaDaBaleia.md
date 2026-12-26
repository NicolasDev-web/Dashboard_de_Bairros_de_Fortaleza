# Criador — Duna da Baleia

Status: **concluído**, com `exportar` e `checar` aprovados. Nada foi publicado em `web/`.

## Referências
Ficha com fontes, medidas e suposições: `pesquisa/dunaDaBaleia/ficha.md`. Prova de fidelidade: `prova-mapa.png` e `prova-perfis.png`, na mesma pasta.

**Decisão principal:** a relação 7492985 do OSM é o campo de dunas inteiro. O modelo mostra a duna visitada, na ponta noroeste (recorte aprovado pelo coordenador).

## Escala
- **Recorte:** círculo real de 300 m de raio, centro em x = −985, y = 1065 (−3,78494, −38,43829).
- **K = 0,1113**, único em x e z. Norte em −z.
- **Exagero vertical: 1,6 × K.** Com 2,0 a face de avalanche (33° reais) virava parede, a 52°; com 1,6 fica a 46°.
- **Pessoas:** 3 vezes a escala da planta (1,7 m viram 0,57 m). **Carros:** 1,8 vez.
- **Copas:** ~8 m de raio real, maiores que as de verdade, para caberem no orçamento.

## O que foi modelado
1. **Forma principal:** relevo contínuo (14 mil triângulos), com a crista como aresta viva da malha.
2. **Formas secundárias:** face de avalanche, lado do vento, encosta norte com mata, segunda frente de areia, as duas pistas da CE-010, canteiro e passeio.
3. **Detalhes:** 831 copas, 296 moitas, 44 pessoas, 55 carros, 13 postes, faixas e areia sobre o acostamento.
4. **Microdetalhes:** ondulações do vento, fios de areia na face e blocos do piso (3 texturas em canvas); cor da areia por vértice, a partir do Sentinel-2.

## Borda
A areia desce até o pedestal numa queda suave, de largura variável. Nos últimos ~75 m reais do lado leste e sudeste a altura é acabamento, não dado (faixa cinza nos perfis). A pista sai reta.

## Rodadas de crítica
1. **Blockout com 360 m de raio:** a mata dominava, as pessoas sumiam e a textura mostrava repetição. Recorte de 300 m, novo centro e textura mais uniforme.
2. **Vista de noroeste:** a face tinha o mesmo tom do alto e as copas estavam grandes demais. Material próprio para a face, copas menores e pista até a borda.
3. **Face com fios fortes e exagero de 2,0:** parecia rocha. Fios quase apagados, tom mais fechado por inclinação e exagero de 1,6.
4. **Peso:** de 370 para 299 KB, com UV entre 0 e 1 (o meshopt passa a quantizar) e textura da areia menor.

## Números
**299 KB, 57.713 triângulos, 14 materiais, 23 malhas**, raio 34,0 m (o pedestal). Areia até 6,1 m, postes até 6,9 m com o pedestal. `ALTURA_ETIQUETA = 8`.

## Notas (0 a 10)
| Critério | Nota | Por quê |
|---|---|---|
| Geometria | 9 | relevo real, sem degraus do dado |
| Topologia | 8 | malha adaptativa; triângulos finos perto da crista |
| Proporções | 9 | planta medida; altura da frente estimada |
| Detalhamento | 8 | suficiente para a distância do tour |
| Materiais | 8 | areia, face, solo e piso distintos |
| Texturas | 8 | discretas; esticam um pouco nas encostas íngremes |
| Shading | 9 | crista nítida, resto suave |
| Realismo | 8 | copas simplificadas, no estilo da oficina |
| Otimização | 8 | no limite da meta de KB e perto do teto de triângulos |
| Apresentação | 9 | a melhor vista é de sudoeste-oeste (`frente` 235) |

## Checklist (item 27)
Conferidos nos renders e no `checar`: proporção, silhueta, escala, geometria, normais, shading, clipping, peças soltas, materiais, texturas, UV, nível de detalhe, desempenho, nomes e exportação. Bevels não se aplicam à areia; os carros têm chanfro. Faces duplicadas: não houve teste automático além do `dedup`/`weld` da exportação.

## Dúvidas abertas
- Por que "Baleia": nenhuma fonte lida explica.
- Altura exata da frente: ~20 m ± 4 m. Só um levantamento topográfico resolve.
- Ano em que o radar mediu este ponto e, portanto, a distância exata que a duna andou.
- A duna muda com o vento e com a retirada de areia da CE-010: a posição vale para ago–set/2026.

## Observação sobre os scripts
As vistas fixas do `render` olham do sul e mostram a duna por trás. As imagens `extra-*-235.png` foram feitas com um script temporário que troca o azimute, sem mudar `src/main.tsx`.
Para não gravar cache na pasta compartilhada, `marcos3d/node_modules` desta cópia é uma pasta real com links para cada pacote.
