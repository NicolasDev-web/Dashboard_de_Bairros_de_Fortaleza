import { expect, test } from "./base";

test("responder depressa não empilha perguntas nem repete o resultado", async ({ page }) => {
  await page.goto("/onde-morar");
  await page.locator("#avancar").click();
  await expect(page.locator(".passo-renda")).toBeVisible();
  await page.locator("#avancar").click();
  await expect(page.locator("#avancar")).toBeDisabled(); // o trajeto pede resposta
  await page.keyboard.press("1");
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press("Enter");
    await page.keyboard.press("3");
    expect(await page.locator("#passos > *").count()).toBeLessThanOrEqual(2);
  }
  await page.keyboard.press("Enter");
  await expect(page.locator("#passos .passo-kicker").last()).toContainText("10 de 10");
  await page.evaluate(() => {
    const w = window as unknown as { vezes: number };
    w.vezes = 0;
    new MutationObserver((l) => { if (l.some((m) => m.addedNodes.length)) w.vezes++; }).observe(document.getElementById("cards")!, { childList: true });
  });
  await page.keyboard.press("2");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator("#cards .card")).toHaveCount(10);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { vezes: number }).vezes)).toBe(1);
  expect(await page.evaluate(() => location.hash)).toContain("n=2222222");
});

test("link compartilhado abre o resultado, e os ajustes mudam o link", async ({ page }) => {
  await page.goto("/onde-morar#r=9000&e=50000&q=2&n=3211230&m=0&d=p_centro&dn=3");
  await expect(page.locator("#cards .card")).toHaveCount(10);
  await expect(page.locator("#res-resumo")).toContainText("Trajeto até Centro · essencial");
  const antes = await page.evaluate(() => location.hash);
  await page.locator("#ajustar").click();
  await page.locator('#ajustes [aria-label="Saúde"] button').first().click();
  await expect.poll(() => page.evaluate(() => location.hash)).not.toBe(antes);
  await page.locator("#refazer").click();
  await expect(page.locator(".passo-renda")).toBeVisible();
});
