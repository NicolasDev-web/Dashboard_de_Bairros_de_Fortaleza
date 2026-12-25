import { expect, test } from "./base";

test("o tour abre pelo link, muda de capítulo e fecha com Esc", async ({ page }) => {
  await page.goto("/#b3d=10&marco=theatroJoseDeAlencar");
  await expect(page.locator("#b3d")).toHaveAttribute("open", "");
  const titulo = page.locator(".b3d-titulo"), primeiro = await titulo.innerText();
  await page.keyboard.press("ArrowRight");
  await expect(titulo).not.toHaveText(primeiro);
  await page.keyboard.press("Escape");
  await expect(page.locator("#b3d")).not.toHaveAttribute("open", "");
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("");
});

test("o texto do capítulo entra uma vez só, e o aviso espera as miniaturas", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "depende de WebGL por software");
  let soltar = () => {};
  const presa = new Promise<void>((r) => { soltar = r; });
  await page.route("**/marcos/*.glb", async (r) => { await presa; await r.continue(); });
  await page.addInitScript(() => {
    const w = window as unknown as { trocas: number }; w.trocas = 0;
    document.addEventListener("DOMContentLoaded", () => new MutationObserver((l) => {
      w.trocas += l.filter((m) => (m.target as Element).classList?.contains("b3d-titulo")).length;
    }).observe(document.getElementById("b3d")!, { childList: true, subtree: true }));
  });
  await page.goto("/#b3d=27");
  const aviso = page.locator(".b3d-aviso");
  await expect(aviso).toContainText("miniatura");
  expect(await page.evaluate(() => (window as unknown as { trocas: number }).trocas)).toBe(1);
  soltar();
  await expect(aviso).toBeHidden({ timeout: 20_000 });
  await expect(page.locator("#b3d")).not.toHaveClass(/b3d-so-texto/);
});

test("sem o three.js, a história continua", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "basta um navegador");
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, { apply: (f, eu, a) => (/webgl/.test(a[0]) ? null : Reflect.apply(f, eu, a)) }); });
  await page.goto("/#b3d=10");
  await expect(page.locator(".b3d-aviso")).toContainText("A história continua aqui");
  await expect(page.locator(".b3d-corpo p").first()).toBeVisible();
});
