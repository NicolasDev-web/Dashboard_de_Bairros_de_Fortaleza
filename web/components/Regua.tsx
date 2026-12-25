/** posição do bairro entre os 121: um risco por bairro, com a faixa que ele percorre quando os pesos mudam */
export function Regua({ pos, faixa, total = 121 }: { pos: number; faixa: [number, number]; total?: number }) {
  const x = (p: number) => ((p - 0.5) / total) * 100;
  return (
    <div className="regua" role="img" aria-label={`${pos}º de ${total}; entre ${faixa[0]}º e ${faixa[1]}º conforme os pesos`}>
      <i className="regua-faixa" style={{ left: `${((faixa[0] - 1) / total) * 100}%`, width: `${((faixa[1] - faixa[0] + 1) / total) * 100}%` }} />
      <i className="regua-pino" style={{ left: `${x(pos)}%` }} />
      <span>1º</span><span>{total}º</span>
    </div>
  );
}
