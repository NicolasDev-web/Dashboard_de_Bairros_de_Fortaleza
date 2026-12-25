const nf = (min: number, max = min) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: min, maximumFractionDigits: max });
export const nf0 = nf(0);
export const nf1 = nf(1);
export const nf2 = nf(2);
export const nfAte2 = nf(0, 2);

export const reais = (v: number): string => "R$ " + nf0.format(v);
export const milhares = (v: number): string =>
  v >= 1e6 ? "R$ " + nf1.format(v / 1e6) + " mi" : "R$ " + nf0.format(Math.round(v / 1e3)) + " mil";
/** minutos em texto: "44 min", "1h05" */
export const tempo = (m: number): string =>
  m < 60 ? `${nf0.format(m)} min` : `${Math.floor(m / 60)}h${String(Math.round(m % 60)).padStart(2, "0")}`;
/** número com sinal; zero sai sem sinal */
export const sinal = (v: number, f: (n: number) => string): string => {
  const t = f(Math.abs(v));
  return (/^0([,.]0+)?$/.test(t) ? "" : v > 0 ? "+" : v < 0 ? "−" : "") + t;
};
export const area = (m2: number): string => (m2 >= 10000 ? nf1.format(m2 / 10000) + " ha" : nf0.format(m2) + " m²");
export const plural = (n: number, um: string, varios = um + "s"): string => (n === 1 ? um : varios);
export const semAcento = (t: string): string => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2025-06" ou "2025-06-30" -> "jun/2025" */
export const mesAno = (iso: string): string => `${MESES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(0, 4)}`;
