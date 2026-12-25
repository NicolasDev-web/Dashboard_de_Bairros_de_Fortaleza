import { expect, test } from "./base";

test("escolher um bairro abre a ficha e mexer nos pesos não a recria", async ({ page }) => {
  await page.goto("/#b=20");
  const titulo = page.locator("#ficha h3").first();
  await expect(titulo).toBeVisible();
  await titulo.evaluate((n) => { (window as unknown as { titulo: Node }).titulo = n; });
  const indice = page.locator("#ranking-lista");
  const antes = await indice.innerText();
  await page.locator('#pesos input[data-eixo="seguranca"]').fill("0");
  await expect.poll(() => indice.innerText()).not.toBe(antes);
  expect(await titulo.evaluate((n) => n === (window as unknown as { titulo: Node }).titulo)).toBe(true);
});

test("o ranking mantém o foco do teclado", async ({ page }) => {
  await page.goto("/");
  const item = page.locator("#ranking-lista button").nth(4);
  const nome = await item.innerText();
  await item.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#ficha h3").first()).toBeVisible();
  expect(await page.evaluate(() => (document.activeElement as HTMLElement).innerText)).toBe(nome);
});

test("trocar o indicador muda a legenda", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#legenda")).toContainText("Índice"); // a página já está ligada
  await page.locator('#ctl-indicador button[data-v="saneamento"]').click();
  await expect(page.locator("#legenda")).toContainText("esgoto");
});

test("link de rota de ônibus mostra tempo e passo a passo", async ({ page }) => {
  await page.goto("/#rota=12:p_centro");
  await expect(page.locator("#tj-resultado .tj-tempo")).toContainText(/\d/);
  await expect(page.locator("#tj-resultado .tj-passos li").first()).toBeVisible();
});

test("sem rede para as rotas, o tempo continua e a página avisa", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "o WebKit do Playwright não aborta fetch do mesmo jeito");
  await page.route("**/dados/rotas/**", (r) => r.abort());
  await page.goto("/#rota=12:p_centro");
  await expect(page.locator("#tj-resultado")).toContainText("Não deu para baixar o passo a passo");
  await expect(page.locator("#tj-resultado .tj-tempo")).toContainText(/\d/);
});
