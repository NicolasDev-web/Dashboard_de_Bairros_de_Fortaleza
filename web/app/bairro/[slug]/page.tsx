import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Compartilhar } from "@/components/Compartilhar";
import { Ir } from "@/components/Ir";
import { Menu, type Secao } from "@/components/Menu";
import { Contorno, Eixo } from "@/components/Miolo";
import { Regua } from "@/components/Regua";
import { CIDADE, eixos, paginaDo, parecidos, POR_SLUG, sintese, textoAis, textoFaixa } from "@/lib/bairro";
import { textoFato } from "@/lib/cartao";
import { BAIRROS, FORMAS } from "@/lib/dados/bairros";
import { HISTORIAS, indiceMarcos } from "@/lib/dados/historias";
import { PRACAS } from "@/lib/dados/pracas";
import { PRECOS } from "@/lib/dados/precos";
import type { Bairro } from "@/lib/dados/tipos";
import { mesAno, nf0, nf1, nfAte2, plural, reais, sinal, tempo } from "@/lib/formato";
import { contorno } from "@/lib/geo";
import { meta } from "@/lib/meta";
import { resumo } from "@/lib/resumo";
import { PONTOS, vizinhos } from "@/lib/vizinhos";
import "@/estilos/bairro.css";

type Props = { params: Promise<{ slug: string }> };
// as 121 páginas saem prontas do build; qualquer outro endereço é 404
export const dynamicParams = false;
export const generateStaticParams = () => [...POR_SLUG.keys()].map((slug) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = POR_SLUG.get((await params).slug);
  if (!p) return {};
  const m = meta({ titulo: `${p.nome}, Fortaleza: renda, segurança, preço e história`, descricao: `${p.nome}: ${sintese(p)[0].toLowerCase()}${sintese(p).slice(1)} Preço do m², ônibus, praças e a história do bairro.`, caminho: paginaDo(p) });
  // sem `images`: a prévia vem de opengraph-image.tsx
  const { images: _, ...og } = m.openGraph!;
  return { ...m, openGraph: { ...og, title: `${p.nome}, Fortaleza`, description: textoFato(p) } };
}

const forma = (p: Bairro) => FORMAS.find((f) => f.properties === p)!;
const MARCOS = indiceMarcos();
const [DE, ATE] = [mesAno(PRECOS.coleta_inicio), mesAno(PRECOS.coleta_fim)], COLETA = DE === ATE ? `em ${DE}` : `de ${DE} a ${ATE}`;

function Cartao({ p }: { p: Bairro }) {
  const r = resumo(forma(p));
  return (
    <li><Ir className="bairro-cartao" href={paginaDo(p)}><Contorno d={r.forma} /><span><b>{p.nome}</b><small>{r.pos}º no índice{r.preco ? ` · ${reais(r.preco)} o m²` : ""}</small></span></Ir></li>
  );
}

export default async function PaginaBairro({ params }: Props) {
  const { slug } = await params, p = POR_SLUG.get(slug);
  if (!p) notFound();
  const r = resumo(forma(p)), e = eixos(p), { capitulos: caps, gancho } = HISTORIAS[p.id] ?? { capitulos: [] }, n = MARCOS.porBairro[p.id] ?? 0, perto = vizinhos(p), px = PONTOS();
  const secoes: Secao[] = [["#numeros", "Índice e números"], ["#morar", "Morar aqui"], ["#mudou", "O que mudou"], ["#historia", "História"], ["#outros", "Outros bairros"]];
  const difPreco = r.preco ? Math.round((r.preco / PRECOS.cidade_resumo.mediana - 1) * 100) : null;
  const dado = (titulo: string, valor: string, nota: string) => <div><dt>{titulo}</dt><dd>{valor}</dd><dd className="nota">{nota}</dd></div>;
  const mudou = (titulo: string, antes: string, depois: string, dif: string, caiu: boolean) => (
    <div className="mudou"><h3>{titulo}</h3><p className="mudou-valores"><span><small>2010</small>{antes}</span><i aria-hidden="true">→</i><span><small>2022</small>{depois}</span></p><p className={caiu ? "mudou-dif caiu" : "mudou-dif"}>{dif}</p></div>
  );

  return (
    <div className="pagina-bairro">
      <a className="skip" href="#numeros">Pular para os números</a>
      <Menu secoes={secoes} sobre=".b-topo" />
      <main>
        <section className="b-topo" aria-labelledby="b-nome">
          <div className="b-topo-texto">
            <p className="b-local">Regional {p.regional} · {nf0.format(p.pop_2022)} moradores</p>
            <h1 id="b-nome" className={p.nome.length > 16 ? "longo" : undefined}>{p.nome}</h1>
            <p className="b-sintese">{sintese(p)}</p>
            <div className="b-acoes">
              <Ir className="botao botao-claro" href={`/#b3d=${p.id}`}><span className="botao-icone" aria-hidden="true">◆</span>Conhecer em 3D</Ir>
              <Ir className="botao botao-contorno-claro" href={`/#b=${p.id}`}><span className="botao-icone" aria-hidden="true">+</span>Ver no mapa</Ir>
              <Ir className="botao botao-contorno-claro" href={`/comparar?a=${r.slug}`}><span className="botao-icone" aria-hidden="true">=</span>Comparar</Ir>
              <Compartilhar titulo={`${p.nome}, Fortaleza`} bairro={{ nome: p.nome, caminho: paginaDo(p), marcos: n }} classe="botao botao-contorno-claro" />
            </div>
          </div>
          <svg className="b-cidade" viewBox={`0 0 ${px.larg} ${px.alt}`} role="img" aria-label={`Onde fica ${p.nome} em Fortaleza`}>
            <path className="cidade" d={px.cidade} /><path className="aqui" d={px.de(p.id)} />
          </svg>
        </section>

        <section className="b-secao" id="numeros" aria-labelledby="t-numeros">
          <h2 id="t-numeros">Entre os {BAIRROS.length} bairros</h2>
          <div className="b-duas">
            <div className="b-indice">
              <p className="b-pos"><b>{r.pos}º</b> <span>no índice, com nota {nf0.format(r.indice)} de 100</span></p>
              <Regua pos={r.pos} faixa={r.faixa} />
              <p className="b-nota">O índice junta renda, saneamento e segurança com o mesmo peso. {textoFaixa(r.faixa)}</p>
            </div>
            <div>
              <ul className="eixos">
                <Eixo nome="Renda" valor={`${reais(p.renda_real_2022)} por mês`} cidade={reais(CIDADE.renda)} {...e.renda} />
                <Eixo nome="Esgoto em rede" valor={`${nf0.format(p.saneamento_2022)}% das casas`} cidade={`${nf0.format(CIDADE.saneamento)}%`} {...e.saneamento} />
                <Eixo nome="Mortes violentas" valor={`${nf1.format(p.cvli_pond)} por 100 mil`} cidade={nf1.format(CIDADE.mortes)} {...e.violencia} violencia />
              </ul>
              <p className="b-nota">{textoAis(p)} Renda é a média mensal da pessoa responsável pela casa, no Censo 2022.</p>
            </div>
          </div>
        </section>

        <section className="b-secao" id="morar" aria-labelledby="t-morar">
          <h2 id="t-morar">Morar aqui</h2>
          <dl className="b-morar">
            {dado("Preço do m²", r.preco ? reais(r.preco) : "–", r.preco ? `mediana de ${nf0.format(r.anuncios)} anúncios; ${difPreco === 0 ? "igual à da cidade" : `${nf0.format(Math.abs(difPreco!))}% ${difPreco! > 0 ? "acima" : "abaixo"} da cidade`}`
              : r.anuncios ? `só ${r.anuncios} ${plural(r.anuncios, "anúncio")}, pouco para estimar` : "sem anúncios na coleta")}
            {dado("Ônibus ao Centro", r.centro == null ? "–" : tempo(r.centro), r.centro == null ? "sem rota em até 2h30" : "saindo entre 6h30 e 8h, estimativa de tabela")}
            {dado("Linhas de ônibus e metrô", nf0.format(r.linhas), r.linhas ? "com parada no bairro ou a até 300 m" : "nenhuma com parada no bairro ou a até 300 m")}
            {dado("Hospital mais perto", r.hospital == null ? "–" : `${nf1.format(r.hospital)} km`, "do centro do bairro, em linha reta")}
            {dado("Praças", nf0.format(r.pracas ?? 0), r.pracas ? `${nfAte2.format(r.pracaPorMorador!)} m² por morador; na cidade, ${nfAte2.format(PRACAS.cidade.m2_por_morador)}` : `nenhuma no cadastro de ${PRACAS.ano}`)}
            {dado("Roubos registrados", nf0.format(p.cvp), `por 100 mil, na ${p.ais} inteira`)}
          </dl>
          <p className="b-ir"><Ir href={`/#rota=${p.id}:p_centro`}>Ver o caminho de ônibus até o Centro →</Ir><Ir href="/onde-morar">Descobrir que bairros combinam com você →</Ir></p>
          <p className="b-nota">Preços de anúncios coletados {COLETA}; é o valor pedido, não o de venda.</p>
        </section>

        <section className="b-secao" id="mudou" aria-labelledby="t-mudou">
          <h2 id="t-mudou">O que mudou de 2010 a 2022</h2>
          <div className="b-duas">
            {mudou("Renda, em valores de 2022", reais(p.renda_real_2010), reais(p.renda_real_2022), `${sinal(p.var_renda_real_pct, nf0.format)}% já descontada a inflação`, p.var_renda_real_pct < 0)}
            {mudou("Casas com esgoto em rede", `${nf0.format(p.saneamento_2010)}%`, `${nf0.format(p.saneamento_2022)}%`, `${sinal(p.var_saneamento_pp, nf0.format)} pontos percentuais`, p.var_saneamento_pp < 0)}
          </div>
        </section>

        <section className="b-secao b-historia" id="historia" aria-labelledby="t-historia">
          <div className="b-historia-lado">
            <h2 id="t-historia">A história do bairro</h2>
            <Ir className="b-3d" href={`/#b3d=${p.id}`}>
              <svg viewBox="0 0 100 100" aria-hidden="true"><path className="base" d={contorno(forma(p))} /><path className="topo" d={contorno(forma(p))} /></svg>
              <span><b>Ver a história em 3D</b><small>{n ? `${n} ${plural(n, "marco")} em maquete` : "contada sobre a maquete do bairro"}</small></span>
            </Ir>
          </div>
          <div className="b-capitulos">
            {caps.map((c, i) => (
              <article key={i}>
                {c.destaque && <p className="b-destaque"><b>{c.destaque.valor}</b> {c.destaque.legenda}</p>}
                <h3>{c.titulo}</h3>
                {c.texto.map((t, k) => <p key={k}>{t}</p>)}
                {c.citacao && <blockquote className="b-fala"><p>“{c.citacao.texto}”</p><footer>{c.citacao.autor}</footer></blockquote>}
                {c.fonte.length > 0 && <p className="b-fontes">Fontes: {c.fonte.map((f, k) => <span key={k}>{k > 0 && "; "}{f.url ? <a href={f.url} target="_blank" rel="noopener">{f.nome}</a> : f.nome}</span>)}</p>}
              </article>
            ))}
            {gancho && <article className="b-gancho"><h3>O bairro hoje</h3><p>{gancho}</p></article>}
          </div>
        </section>

        <section className="b-secao" id="outros" aria-labelledby="t-outros">
          <h2 id="t-outros">Bairros parecidos</h2>
          <p className="b-nota">Os mais próximos em renda, saneamento e segurança.</p>
          <ul className="b-cartoes">{parecidos(p, 4).map((q) => <Cartao key={q.id} p={q} />)}</ul>
          <h2>Bairros vizinhos</h2>
          <ul className="b-cartoes">{perto.map((q) => <Cartao key={q.id} p={q} />)}</ul>
        </section>
      </main>
      <footer className="rodape"><p>Bairros de Fortaleza. Tudo é dado público.</p><Ir href="/#metodo">De onde vêm os números</Ir></footer>
    </div>
  );
}
