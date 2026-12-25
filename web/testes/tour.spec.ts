import { abrirFicha, expect, test } from "./base";
import type { Page } from "@playwright/test";

const camada = (page: Page) => page.locator("#b3d");

test("o tour abre pelo link do marco, muda de capítulo e fecha com Esc", async ({ page }) => {
  await page.goto("/#b3d=10&marco=theatroJoseDeAlencar");
  await expect(camada(page)).toHaveAttribute("open", "");
  await expect(page.locator(".b3d-capa")).toBeHidden(); // o link do marco vai direto a ele
  const titulo = page.locator(".b3d-titulo"), primeiro = await titulo.innerText();
  await page.keyboard.press("ArrowRight");
  await expect(titulo).not.toHaveText(primeiro);
  await page.keyboard.press("Escape");
  await expect(camada(page)).not.toHaveAttribute("open", "");
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("");
});

test("a tela de título apresenta o bairro e leva ao primeiro capítulo", async ({ page }) => {
  await page.goto("/#b3d=27");
  await expect(page.locator(".b3d-capa-nome")).toHaveText("Papicu");
  await expect(page.locator(".b3d-capa-frase")).not.toBeEmpty();
  const comecar = page.getByRole("button", { name: "Começar" });
  await expect(comecar).toBeFocused();
  await expect(page.locator(".b3d-titulo")).toBeHidden();
  await comecar.click();
  await expect(page.locator(".b3d-capa")).toBeHidden();
  await expect(page.locator(".b3d-passo")).toHaveText(/^Capítulo 1 de/);
  await page.getByRole("button", { name: "Anterior" }).click(); // do primeiro capítulo, volta à capa
  await expect(comecar).toBeVisible();
});

test("o tour sai do mapa e devolve o foco a quem o abriu", async ({ page }) => {
  await abrirFicha(page, 57);
  const abrir = page.locator(".ficha-3d");
  await abrir.scrollIntoViewIfNeeded();
  await abrir.press("Enter");
  await expect(camada(page)).toHaveAttribute("open", "");
  await expect(camada(page)).not.toHaveClass(/b3d-voando/, { timeout: 20_000 });
  await page.keyboard.press("Escape");
  await expect(camada(page)).not.toHaveAttribute("open", "", { timeout: 15_000 });
  await expect(page.locator(".b3d-voo")).toBeHidden();
  await expect(abrir).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.classList.contains("b3d-aberto"))).toBe(false);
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
  await expect(aviso).toContainText("miniatura", { timeout: 20_000 });
  expect(await page.evaluate(() => (window as unknown as { trocas: number }).trocas)).toBe(1);
  soltar();
  await expect(aviso).toBeHidden({ timeout: 20_000 });
  await expect(camada(page)).not.toHaveClass(/b3d-so-texto/);
});

test("miniatura que falha oferece tentar de novo", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "depende de WebGL por software");
  let cortar = true;
  await page.route("**/marcos/*.glb", (r) => (cortar ? r.abort() : r.continue()));
  await page.goto("/#b3d=27");
  const aviso = page.locator(".b3d-aviso");
  await expect(aviso).toContainText("não carregou", { timeout: 20_000 });
  cortar = false;
  await aviso.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(aviso).toBeHidden({ timeout: 20_000 });
});

test("sem as ruas, a laje fica lisa e o tour funciona", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "basta um navegador");
  await page.route("**/dados/maquete/*.json", (r) => r.abort());
  await page.goto("/#b3d=10");
  await expect(page.locator(".b3d-aviso")).toBeHidden({ timeout: 25_000 });
  await expect(camada(page)).not.toHaveClass(/b3d-so-texto/);
});

test("se o three.js não baixa, a história continua e dá para tentar de novo", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "basta um navegador");
  let cortar = true;
  // o nome do pacote muda a cada build; as mensagens de erro do three.js o entregam
  await page.route("**/_next/static/chunks/*.js", async (r) => {
    const resposta = await r.fetch(), corpo = await resposta.text();
    if (cortar && corpo.includes("THREE.WebGLRenderer")) return r.abort();
    return r.fulfill({ response: resposta, body: corpo });
  });
  await page.goto("/#b3d=10");
  const aviso = page.locator(".b3d-aviso");
  await expect(aviso).toContainText("A história continua aqui", { timeout: 20_000 });
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.locator(".b3d-corpo p").first()).toBeVisible();
  cortar = false;
  await aviso.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.locator(".b3d-palco canvas")).toBeVisible({ timeout: 20_000 });
});

test("sem WebGL, a história continua", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "basta um navegador");
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, { apply: (f, eu, a) => (/webgl/.test(a[0]) ? null : Reflect.apply(f, eu, a)) }); });
  await page.goto("/#b3d=10");
  await expect(page.locator(".b3d-aviso")).toContainText("A história continua aqui");
  await expect(page.locator(".b3d-capa-nome")).toBeVisible(); // a capa não some sozinha
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.locator(".b3d-corpo p").first()).toBeVisible();
});

test("com movimento reduzido, o tour abre e fecha sem voo", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abrirFicha(page, 57);
  await page.locator(".ficha-3d").press("Enter");
  await expect(camada(page)).toHaveAttribute("open", "");
  await expect(page.locator(".b3d-voo")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(camada(page)).not.toHaveAttribute("open", "", { timeout: 1000 });
});
