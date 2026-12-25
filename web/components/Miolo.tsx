/* Peças da página do bairro e do comparador. */

/** barra de um eixo, com um risco na média da cidade */
export function Eixo({ nome, valor, cidade, v, media, violencia = false }: { nome: string; valor: string; cidade: string; v: number; media: number; violencia?: boolean }) {
  return (
    <li className={violencia ? "violencia" : undefined}>
      <div className="eixo-linha"><span>{nome}</span><b>{valor}</b></div>
      <div className="barra" aria-hidden="true"><i style={{ width: `${Math.max(1, v)}%` }} /><em style={{ left: `${media}%` }} /></div>
      <p className="ficha-miudo">cidade: {cidade}</p>
    </li>
  );
}
export const Contorno = ({ d }: { d: string }) => <svg className="contorno" viewBox="0 0 100 100" aria-hidden="true"><path d={d} /></svg>;
