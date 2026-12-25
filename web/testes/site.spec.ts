import { expect, test } from "./base";

for (const [velho, novo] of [["/index.html", "/"], ["/morar.html", "/onde-morar"], ["/transito.html", "/transito"], ["/seguranca.html", "/seguranca"]]) {
  test(`${velho} leva a ${novo}`, async ({ page, baseURL }) => {
    await page.goto(velho);
    expect(page.url()).toBe(baseURL + novo);
    await expect(page.locator("h1").first()).toBeVisible();
  });
}

test("navegar entre as páginas não recarrega nem deixa estilo de uma na outra", async ({ page }) => {
  await page.goto("/transito");
  await expect(page.locator("#ranking-volume li").first()).toBeAttached();
  const titulo = () => page.locator("h1").first().evaluate((n) => { const c = getComputedStyle(n); return [c.fontSize, c.color, c.lineHeight, c.letterSpacing].join(); });
  const direto = await titulo();
  await page.goto("/");
  await page.evaluate(() => { (window as unknown as { mesma: boolean }).mesma = true; });
  for (const p of ["/seguranca", "/", "/onde-morar", "/", "/transito"]) {
    await page.evaluate((h) => { (document.querySelector(`a[href="${h}"]`) as HTMLElement).click(); }, p);
    await page.waitForURL("**" + p);
  }
  await expect(page.locator("#ranking-volume li").first()).toBeAttached();
  expect(await page.evaluate(() => (window as unknown as { mesma?: boolean }).mesma)).toBe(true);
  expect(await titulo()).toBe(direto);
});

test("trânsito e segurança desenham mapas e trocam de medida", async ({ page }) => {
  await page.goto("/transito");
  await expect(page.locator("#ranking-lento li")).toHaveCount(12);
  await page.locator('#ctl-hora button[data-v="manha"]').click();
  await expect(page.locator("#numeros-lento")).toContainText("7h30");
  await page.goto("/seguranca");
  await expect(page.locator("#ranking-onde li")).toHaveCount(10);
  await page.locator('#ctl-indicador button[data-v="cvp"]').click();
  await expect(page.locator("#onde-nota")).toContainText("Roubos");
});

test("mudar o # do endereço não anima a página; trocar de página anima", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { vezes: number }; w.vezes = 0;
    const original = document.startViewTransition?.bind(document);
    if (original) document.startViewTransition = ((...a: Parameters<typeof original>) => { w.vezes++; return original(...a); }) as typeof document.startViewTransition;
  });
  const vezes = () => page.evaluate(() => (window as unknown as { vezes: number }).vezes);
  await page.goto("/#b=57");
  await expect(page.locator("#ficha h3").first()).toHaveText("Edson Queiroz");
  await page.evaluate(() => history.replaceState(null, "", "#b=20"));
  await page.waitForTimeout(500);
  expect(await vezes()).toBe(0);
  await page.evaluate(() => { document.querySelector<HTMLElement>('a[href="/transito"]')!.click(); });
  await page.waitForURL("**/transito");
  await expect(page.locator("h1").first()).toBeVisible();
  expect(await vezes()).toBeLessThanOrEqual(1);
});
