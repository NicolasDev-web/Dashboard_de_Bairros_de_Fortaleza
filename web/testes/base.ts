import { expect, test as base, type Page } from "@playwright/test";

/** falha o teste se a página lançar erro; mapas e azulejos de fora do site ficam de fora da rede */
export const test = base.extend<{ semErros: void }>({
  semErros: [async ({ page, baseURL }, usar) => {
    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && /Falhou a parte|Não deu para ligar/.test(m.text())) erros.push(m.text()); });
    page.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(baseURL!)) erros.push(`${r.status()} ${r.url()}`); });
    await usar();
    expect(erros).toEqual([]);
  }, { auto: true }],
});
/** abre a ficha pelo link e espera a página terminar de rolar até o mapa (no celular, a folha só sobe aí) */
export async function abrirFicha(page: Page, id: number) {
  await page.goto(`/#b=${id}`);
  const ficha = page.locator("#ficha");
  await expect(ficha.locator(".ficha-3d")).toBeAttached();
  await expect(ficha).not.toHaveClass(/folha-fora/);
  await expect(ficha.locator(".ficha-3d")).toBeVisible();
  return ficha;
}
export { expect };
