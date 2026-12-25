import { semAcento } from "./formato";

/** itens cujo nome contém o termo, sem depender de acento; quem começa com ele vem antes de quem só o contém */
export function achar<T>(lista: readonly T[], termo: string, nome: (x: T) => string): T[] {
  const t = semAcento(termo.trim()), comeca = (x: T) => Number(semAcento(nome(x)).startsWith(t));
  return lista.filter((x) => semAcento(nome(x)).includes(t)).sort((a, b) => comeca(b) - comeca(a));
}
