/** Abre a folha de compartilhar do aparelho; onde não existe, copia o link. Devolve o recado para o botão, se houver. */
export async function compartilhar(titulo: string, url: string): Promise<string | null> {
  // no computador, copiar o link é mais útil que a janela do sistema
  if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ title: titulo, url }); return null; }
    catch (e) { if ((e as DOMException).name === "AbortError") return null; } // a pessoa desistiu
  }
  try { await navigator.clipboard.writeText(url); return "Link copiado"; }
  catch { return "Copie o endereço da barra"; }
}
