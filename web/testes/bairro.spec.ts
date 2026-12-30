import type { Page } from "@playwright/test";
import { abrirFicha, expect, test } from "./base";

test("a busca do menu acha sem acento e leva à página do bairro", async ({ page }) => {
  await page.goto("/seguranca");
  await expect(page.locator("#ranking-onde li").first()).toBeAttached();
  await page.keyboard.press("/");
  const campo = page.locator(".folha-menu input");
  await expect(campo).toBeFocused();
  await campo.fill("coco");
  await expect(page.locator(".folha-bairros .busca-ir").first()).toContainText("Cocó");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/bairro/coco");
  await expect(page.locator("h1")).toHaveText("Cocó");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("no painel, a busca também mostra o bairro no mapa", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#ranking-lista li").first()).toBeAttached();
  await page.locator(".nav-bt").first().click();
  await page.locator(".folha-menu input").fill("messej");
  await page.locator(".folha-bairros a", { hasText: "ver no mapa" }).first().click();
  await expect(page.locator("#ficha h3").first()).toHaveText("Messejana");
});

test("a página do bairro traz números, história com fontes e prévia própria", async ({ page, request }) => {
  await page.goto("/bairro/messejana");
  await expect(page.locator(".b-pos")).toContainText("99º");
  await expect(page.locator(".b-capitulos article").first()).toBeVisible();
  expect(await page.locator(".b-fontes a").count()).toBeGreaterThan(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/bairro\/messejana$/);
  const og = new URL((await page.locator('meta[property="og:image"]').first().getAttribute("content"))!);
  const img = await request.get(og.pathname + og.search);
  expect(img.headers()["content-type"]).toBe("image/png");
  expect((await request.get("/bairro/nao-existe")).status()).toBe(404);
});

test("história revisada traz a fala de quem mora e termina no número de hoje", async ({ page }) => {
  await page.goto("/bairro/conjunto-palmeiras");
  await expect(page.locator(".b-fala").first()).toContainText("construído de fato por nós");
  await expect(page.locator(".b-fala footer").first()).toContainText("Wayne Tiago");
  await expect(page.locator(".b-gancho")).toContainText("R$ 1.360");
});

test("o sitemap lista os 121 bairros", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml.match(/\/bairro\//g)).toHaveLength(121);
});

test("o comparador abre pelo link, troca os lados e muda o endereço", async ({ page }) => {
  await page.goto("/comparar?a=meireles&b=bom-jardim");
  await expect(page.locator(".cmp-placa").first()).toHaveText("Meireles");
  await page.getByText("numa tabela").click();
  await expect(page.locator(".cmp thead")).toContainText("Meireles");
  await expect(page.locator(".cmp tbody tr")).toHaveCount(12);
  await page.getByRole("button", { name: "Trocar os dois de lado" }).click();
  await page.waitForURL("**/comparar?a=bom-jardim&b=meireles");
  const primeiro = page.getByRole("combobox", { name: "Primeiro bairro" });
  await primeiro.click();
  await primeiro.fill("aldeota");
  await page.getByRole("option", { name: "Aldeota" }).click();
  await page.waitForURL("**/comparar?a=aldeota&b=meireles");
  // Aldeota e Meireles ficam na mesma área de segurança: ninguém leva o destaque
  await expect(page.locator(".cmp-resumo")).toContainText("a taxa de violência é a mesma");
  await expect(page.locator(".cmp tr.violencia")).toHaveCount(2);
  await expect(page.locator(".cmp tr.violencia .melhor")).toHaveCount(0);
});

test("no celular a ficha vira folha: abre, cresce e fecha", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#b=65");
  const ficha = page.locator("#ficha");
  await expect(ficha).toHaveClass(/folha/);
  await page.locator(".folha-puxador").click();
  await expect(ficha).toHaveClass(/folha-cheia/);
  await page.locator(".ficha-fechar").click();
  await expect(ficha).not.toHaveClass(/folha/);
  await expect(page.locator("#ficha h3")).toHaveText("Escolha um bairro");
});

test("cada bairro tem a imagem do story, em 1080 × 1920", async ({ page, request }) => {
  const r = await request.get("/bairro/mucuripe/story.jpg");
  expect(r.headers()["content-type"]).toBe("image/jpeg");
  await page.goto("/bairro/mucuripe");
  const lados = await page.evaluate(async () => { const i = new Image(); i.src = "/bairro/mucuripe/story.jpg"; await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
  expect(lados).toEqual([1080, 1920]);
  expect((await request.get("/bairro/nao-existe/story.jpg")).status()).toBe(404);
});

/** finge um celular que compartilha arquivos (ou não) e guarda o que o site mandou */
const celularQueCompartilha = (page: Page, arquivos: boolean) => page.addInitScript((sim) => {
  const original = window.matchMedia.bind(window), w = window as unknown as { enviado: unknown[]; copiado: string[] };
  w.enviado = []; w.copiado = [];
  window.matchMedia = (q) => (q === "(pointer: coarse)" ? { ...original(q), matches: true } : original(q)) as MediaQueryList;
  Object.defineProperty(navigator, "canShare", { configurable: true, value: (d: ShareData) => !d.files || sim });
  Object.defineProperty(navigator, "share", { configurable: true, value: async (d: ShareData) => { w.enviado.push({ chaves: Object.keys(d).sort(), title: d.title, url: d.url, arquivos: d.files?.map((f) => [f.type, f.size > 50_000]) }); } });
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => { w.copiado.push(t); } } });
}, arquivos);

test("compartilhar o bairro manda só a imagem ao Instagram e copia o link", async ({ page, baseURL }) => {
  await celularQueCompartilha(page, true);
  await page.goto("/bairro/mucuripe");
  await page.getByRole("button", { name: "Compartilhar" }).click();
  const folha = page.locator(".folha-story");
  await expect(folha.locator("img.pronta")).toBeVisible();
  await folha.getByRole("button", { name: "Postar no Instagram" }).click();
  await expect(folha.locator(".story-ajuda")).toContainText("O link foi copiado");
  await expect(folha.locator(".story-ajuda li")).toHaveCount(3);
  await expect(folha.locator(".story-quadro img")).toHaveAttribute("alt", /com 1 monumento,/);
  const w = await page.evaluate(() => { const x = window as unknown as { enviado: unknown[]; copiado: string[] }; return [x.enviado, x.copiado]; });
  expect(w).toEqual([[{ chaves: ["files", "title"], title: "", arquivos: [["image/jpeg", true]] }], [`${baseURL}/bairro/mucuripe`]]);
  await page.keyboard.press("Escape");
  await expect(folha).toHaveCount(0);
});

test("onde o navegador não envia arquivos, a folha oferece baixar a imagem", async ({ page }) => {
  await celularQueCompartilha(page, false);
  await page.goto("/bairro/mucuripe");
  await page.getByRole("button", { name: "Compartilhar" }).click();
  const folha = page.locator(".folha-story");
  await expect(folha.getByRole("link", { name: "Baixar a imagem" })).toHaveAttribute("href", "/bairro/mucuripe/story.jpg");
  await expect(folha.getByRole("button", { name: "Postar no Instagram" })).toBeHidden();
});

test("sem a imagem, a folha oferece tentar de novo e o link continua", async ({ page }) => {
  await page.route("**/story.jpg", (r) => r.abort());
  await page.goto("/bairro/mucuripe");
  await page.getByRole("button", { name: "Compartilhar" }).click();
  const folha = page.locator(".folha-story");
  await expect(folha.locator(".story-aviso")).toContainText("não baixou");
  await expect(folha.getByRole("button", { name: "Copiar o link" })).toBeEnabled();
  await page.unroute("**/story.jpg");
  await folha.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(folha.locator("img.pronta")).toBeVisible();
});

test("a ficha do mapa abre a mesma folha de compartilhar", async ({ page }) => {
  const ficha = await abrirFicha(page, 65);
  await ficha.getByRole("button", { name: "Compartilhar" }).click();
  await expect(page.locator(".folha-story h2")).toHaveText("Compartilhar Messejana");
  await expect(page.locator(".folha-story img.pronta")).toBeVisible();
});
