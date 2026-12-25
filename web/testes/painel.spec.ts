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

test("o ranking desliza até a ordem nova, e a ordem está certa no fim", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#legenda")).toContainText("Índice");
  const lista = page.locator("#ranking-lista");
  await lista.scrollIntoViewIfNeeded();
  const deslizando = await page.evaluate(() => {
    document.querySelector<HTMLElement>('#ctl-indicador button[data-v="renda"]')!.click();
    return [...document.querySelectorAll("#ranking-lista li")].filter((li) => li.getAnimations().length).length;
  });
  expect(deslizando).toBeGreaterThan(3);
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("#ranking-lista li")].filter((li) => li.getAnimations().length).length)).toBe(0);
  const posicoes = await lista.locator(".rk-pos").allInnerTexts();
  expect(posicoes.slice(0, 5)).toEqual(["1", "2", "3", "4", "5"]);
});

test("de um bairro para outro a ficha não pisca: fica aberta como estava e com o foco dentro", async ({ page }) => {
  await page.goto("/#b=57");
  const ficha = page.locator("#ficha");
  await expect(ficha.locator("h3")).toHaveText("Edson Queiroz");
  await ficha.evaluate((n) => { n.querySelector<HTMLDetailsElement>(".ficha-mais")!.open = true; });
  const parecido = ficha.locator(".ficha-chips button").first(), nome = (await parecido.textContent())!;
  await expect(ficha).not.toHaveClass(/folha-fora/); // no celular, a folha só sobe quando a página chega ao mapa
  await expect(parecido).toBeVisible();
  await parecido.focus();
  await parecido.press("Enter");
  await expect(ficha.locator("h3").first()).toHaveText(nome);
  await expect(ficha).not.toHaveClass(/entrando/);
  await expect(ficha.locator("h3").first()).toBeFocused();
  expect(await ficha.evaluate((n) => n.querySelector<HTMLDetailsElement>(".ficha-mais")!.open)).toBe(true);
});

test("na evolução, as barras chegam ao lugar da medida nova", async ({ page }) => {
  await page.goto("/");
  await page.locator("#linhas").scrollIntoViewIfNeeded();
  const xs = () => page.evaluate(() => [...document.querySelectorAll("#linhas .barra-evo")].map((r) => +r.getAttribute("x")!));
  await page.waitForTimeout(400);
  const antes = await xs();
  await page.locator('#ctl-evo button[data-v="var_saneamento_pp"]').click();
  // no fim do deslize, as barras estão de novo em fila, da esquerda para a direita
  await expect.poll(async () => { const v = await xs(); return v.every((x, i) => Math.abs(x - antes[i]) < 0.5); }).toBe(true);
});
